import type { AppDatabase, User } from '../src/types.ts';

/** Restrict the synchronized client state to the caller's role and group membership. */
export function visibleDatabase(user: User | undefined, db: AppDatabase): AppDatabase {
  if (!user) throw new Error('Autentifikatsiya talab qilinadi');
  if (user.role === 'admin') return db;

  const visibleGroups = db.groups.filter((group) =>
    user.role === 'teacher' ? group.teacherId === user.id : group.studentIds.includes(user.id)
  );
  const groupIds = new Set(visibleGroups.map((group) => group.id));
  const visibleUserIds = new Set<string>([user.id]);
  for (const group of visibleGroups) {
    visibleUserIds.add(group.teacherId);
    for (const studentId of group.studentIds) visibleUserIds.add(studentId);
  }
  const visibleChallenges = db.challenges.filter((challenge) =>
    challenge.groupIds.some((groupId) => groupIds.has(groupId))
  ).map((challenge) => ({
    ...challenge,
    groupIds: challenge.groupIds.filter((groupId) => groupIds.has(groupId)),
    entries: challenge.entries.filter((entry) => groupIds.has(entry.groupId)),
    winnersByGroup: Object.fromEntries(Object.entries(challenge.winnersByGroup)
      .filter(([groupId]) => groupIds.has(groupId))),
  }));

  return {
    ...db,
    users: db.users.filter((item) => visibleUserIds.has(item.id)).map((item) =>
      item.id === user.id ? item : {
        ...item,
        telegramId: 0,
        phone: user.role === 'student' ? undefined : item.phone,
      }
    ),
    groups: visibleGroups,
    lessons: db.lessons.filter((item) => groupIds.has(item.groupId)),
    assignments: db.assignments.filter((item) => groupIds.has(item.groupId)),
    // Students can see leaderboard scores, but not classmates' submitted text/files or teacher feedback.
    submissions: db.submissions.filter((item) => groupIds.has(item.groupId)).map((item) =>
      user.role === 'teacher' || item.studentId === user.id ? item : {
        ...item,
        textAnswer: '', attachmentUrl: undefined, attachmentName: undefined,
        teacherFeedback: undefined, gradedBy: undefined,
      }
    ),
    challenges: visibleChallenges,
    groupEvents: db.groupEvents.filter((item) => groupIds.has(item.groupId) &&
      (user.role === 'teacher' || item.studentId === user.id)
    ),
    payments: user.role === 'student'
      ? db.payments.filter((item) => item.studentId === user.id)
      : [],
    botNotifications: db.botNotifications.filter((item) =>
      item.targetUserId === user.id || (item.groupId ? groupIds.has(item.groupId) : false)
    ),
  };
}
