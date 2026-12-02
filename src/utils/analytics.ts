import type { AppDatabase, Group, StudentGroupAnalytics, User } from '../types.ts';

export function computeGroupStudentAnalytics(
  db: AppDatabase,
  group: Group
): StudentGroupAnalytics[] {
  const groupLessons = db.lessons
    .filter((l) => l.groupId === group.id)
    .sort((a, b) => a.lessonNumber - b.lessonNumber);
  const completedLessons = groupLessons.filter((l) => l.status === 'completed');
  const groupAssignments = db.assignments.filter((a) => a.groupId === group.id);
  const groupChallenges = db.challenges.filter((c) => c.groupIds.includes(group.id));

  const studentIdsSet = new Set<string>(group.studentIds);
  // Also include students who had join/leave events in this group so departed students stay auditable
  for (const ev of db.groupEvents) {
    if (ev.groupId === group.id) {
      studentIdsSet.add(ev.studentId);
    }
  }

  const students = Array.from(studentIdsSet)
    .map((id) => db.users.find((u) => u.id === id && u.role === 'student'))
    .filter((u): u is User => Boolean(u));

  const rawRows = students.map((student) => {
    const isCurrentlyInGroup = group.studentIds.includes(student.id);
    const studentEvents = db.groupEvents
      .filter((e) => e.groupId === group.id && e.studentId === student.id)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    const lastMembershipEvent = [...studentEvents]
      .reverse()
      .find((e) => e.type === 'joined' || e.type === 'left');

    const groupPresence: 'active' | 'left' =
      lastMembershipEvent?.type === 'left' || !isCurrentlyInGroup ? 'left' : 'active';

    // Attendance & lesson activity
    let presentCount = 0;
    let lateCount = 0;
    let activitySum = 0;
    let recordedLessons = 0;
    const trendPoints: number[] = [];

    for (const lesson of completedLessons) {
      const record = lesson.attendance[student.id];
      if (record) {
        recordedLessons++;
        if (record.status === 'present') presentCount += 1;
        else if (record.status === 'late') lateCount += 0.5;
        activitySum += record.activityScore;
        trendPoints.push(record.activityScore);
      }
    }

    const attendancePercent =
      recordedLessons > 0
        ? Math.round(((presentCount + lateCount) / recordedLessons) * 100)
        : 100;

    // Chat activity bonus
    const chatActivityDeltas = studentEvents
      .filter((e) => e.type === 'chat_active')
      .reduce((acc, e) => acc + (e.deltaActivity ?? 4), 0);

    const baseActivity = recordedLessons > 0 ? activitySum / recordedLessons : 70;
    const activityPercent = Math.min(100, Math.max(0, Math.round(baseActivity + Math.min(12, chatActivityDeltas * 0.5))));

    // Homework mastery & points
    const studentSubmissions = db.submissions.filter(
      (s) => s.groupId === group.id && s.studentId === student.id
    );
    const gradedSubmissions = studentSubmissions.filter(
      (s) => s.status === 'graded' && typeof s.score === 'number'
    );

    let earnedHomeworkPoints = 0;
    let possibleHomeworkPoints = 0;

    for (const assignment of groupAssignments) {
      const sub = studentSubmissions.find((s) => s.assignmentId === assignment.id);
      if (sub && sub.status === 'graded' && typeof sub.score === 'number') {
        earnedHomeworkPoints += sub.score;
        possibleHomeworkPoints += assignment.maxPoints;
      } else if (!sub && new Date(assignment.deadline).getTime() < Date.now()) {
        // Missed past-deadline homework impacts mastery
        possibleHomeworkPoints += assignment.maxPoints;
      }
    }

    const masteryPercent =
      possibleHomeworkPoints > 0
        ? Math.round((earnedHomeworkPoints / possibleHomeworkPoints) * 100)
        : gradedSubmissions.length > 0
          ? Math.round(
              (gradedSubmissions.reduce((sum, s) => sum + (s.score ?? 0), 0) /
                (gradedSubmissions.length * 100)) *
                100
            )
          : 75;

    // Challenge bonus points
    let challengeBonusPoints = 0;
    for (const ch of groupChallenges) {
      const winners = ch.winnersByGroup[group.id] ?? [];
      for (const w of winners) {
        if (w.studentId === student.id) {
          challengeBonusPoints += w.awardedPoints;
        }
      }
    }

    const attendanceBonusPoints = Math.round(presentCount * 10 + lateCount * 5);
    const totalPoints = earnedHomeworkPoints + challengeBonusPoints + attendanceBonusPoints;

    // Risk evaluation
    const riskReasons: string[] = [];
    if (groupPresence === 'left') {
      riskReasons.push("Guruhdan chiqib ketgan");
    }
    if (masteryPercent < db.reminderSettings.lowMasteryThreshold) {
      riskReasons.push(`O'zlashtirish ${masteryPercent}% (me'yor ${db.reminderSettings.lowMasteryThreshold}%)`);
    }
    if (attendancePercent < 70) {
      riskReasons.push(`Davomat ${attendancePercent}% (< 70%)`);
    }
    if (activityPercent < db.reminderSettings.lowActivityThreshold) {
      riskReasons.push(`Faollik ${activityPercent}% (< ${db.reminderSettings.lowActivityThreshold}%)`);
    }

    const studentPayments = db.payments
      .filter((p) => p.groupId === group.id && p.studentId === student.id)
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
    const latestPayment = studentPayments[0];
    const paymentStatus = latestPayment?.status ?? 'paid';

    return {
      student,
      group,
      homeworkPoints: earnedHomeworkPoints,
      challengeBonusPoints,
      attendanceBonusPoints,
      totalPoints,
      masteryPercent,
      attendancePercent,
      activityPercent,
      completedLessonsCount: completedLessons.length,
      attendedLessonsCount: Math.round(presentCount + lateCount),
      submittedAssignmentsCount: studentSubmissions.length,
      totalAssignmentsCount: groupAssignments.length,
      groupPresence,
      rankInGroup: 1,
      totalInGroup: students.length,
      isAtRisk: riskReasons.length > 0,
      riskReasons,
      paymentStatus,
      latestPayment,
      trendPoints: trendPoints.length > 0 ? trendPoints : [activityPercent],
    };
  });

  // Sort by totalPoints descending to assign group rank
  const sorted = [...rawRows].sort((a, b) => {
    if (a.groupPresence !== b.groupPresence) {
      return a.groupPresence === 'active' ? -1 : 1;
    }
    return b.totalPoints - a.totalPoints;
  });

  return sorted.map((row, idx) => ({
    ...row,
    rankInGroup: idx + 1,
    totalInGroup: sorted.length,
  }));
}

export function computeAllStudentAnalytics(db: AppDatabase): StudentGroupAnalytics[] {
  return db.groups.flatMap((group) => computeGroupStudentAnalytics(db, group));
}

export function formatUZS(amount: number): string {
  return `${amount.toLocaleString('uz-UZ').replace(/,/g, ' ')} so'm`;
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${date.getFullYear()}`;
}

export function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Hozirgina";
  if (mins < 60) return `${mins} daq oldin`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} soat oldin`;
  const days = Math.floor(hours / 24);
  return `${days} kun oldin`;
}
