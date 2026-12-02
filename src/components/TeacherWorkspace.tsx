import React, { useMemo, useState } from 'react';
import {
  Award,
  ChevronRight,
  Plus,
  Upload,
} from 'lucide-react';
import type {
  AppDatabase,
  AssignmentContentType,
  AttendanceStatus,
  StudentGroupAnalytics,
  Submission,
  User,
} from '../types.ts';
import {
  computeGroupStudentAnalytics,
  formatShortDate,
  formatTimeAgo,
} from '../utils/analytics.ts';
import {
  TgAvatar,
  TgBottomSheet,
  TgMediaPreview,
  TgSection,
  TgSectionHeader,
  formatContentTypeLabel,
  readFileAsSafeDataUrl,
} from './TelegramUI.tsx';

export type TeacherTab = 'lessons' | 'assignments' | 'challenges' | 'students';

export function TeacherWorkspace({
  db,
  currentUser,
  activeTab,
  selectedGroupId,
  onSelectGroup,
  onOpenStudent,
  onCreateLesson,
  onCreateAssignment,
  onGradeSubmission,
  onAwardWinners,
}: {
  db: AppDatabase;
  currentUser: User;
  activeTab: TeacherTab;
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  onOpenStudent: (analytics: StudentGroupAnalytics) => void;
  onCreateLesson: (payload: {
    groupId: string;
    title: string;
    topicSummary: string;
    attendance: Record<string, { status: AttendanceStatus; activityScore: number }>;
  }) => Promise<void>;
  onCreateAssignment: (payload: {
    groupId: string;
    lessonId: string;
    title: string;
    description: string;
    contentType: AssignmentContentType;
    attachmentUrl?: string;
    attachmentName?: string;
    maxPoints: number;
    deadline: string;
  }) => Promise<void>;
  onGradeSubmission: (
    submissionId: string,
    payload: { score: number; teacherFeedback: string }
  ) => Promise<void>;
  onAwardWinners: (
    challengeId: string,
    payload: { groupId: string; winnerStudentIds: string[] }
  ) => Promise<void>;
}) {
  const myGroups = useMemo(
    () => db.groups.filter((g) => g.teacherId === currentUser.id),
    [db.groups, currentUser.id]
  );
  const activeGroup = myGroups.find((g) => g.id === selectedGroupId) ?? myGroups[0] ?? null;

  const groupLessons = useMemo(
    () =>
      activeGroup
        ? db.lessons
            .filter((l) => l.groupId === activeGroup.id)
            .sort((a, b) => b.lessonNumber - a.lessonNumber)
        : [],
    [db.lessons, activeGroup]
  );

  const groupAssignments = useMemo(
    () =>
      activeGroup
        ? db.assignments.filter((a) => a.groupId === activeGroup.id)
        : [],
    [db.assignments, activeGroup]
  );

  const groupSubmissions = useMemo(
    () =>
      activeGroup
        ? db.submissions.filter((s) => s.groupId === activeGroup.id)
        : [],
    [db.submissions, activeGroup]
  );

  const pendingSubmissions = useMemo(
    () => groupSubmissions.filter((s) => s.status === 'pending'),
    [groupSubmissions]
  );

  const groupAnalytics = useMemo(
    () => (activeGroup ? computeGroupStudentAnalytics(db, activeGroup) : []),
    [db, activeGroup]
  );

  const groupChallenges = useMemo(
    () =>
      activeGroup
        ? db.challenges.filter((c) => c.groupIds.includes(activeGroup.id))
        : [],
    [db.challenges, activeGroup]
  );

  // Modals & states
  const [assignmentFilter, setAssignmentFilter] = useState<'pending' | 'all'>('pending');
  const [lessonSheetOpen, setLessonSheetOpen] = useState(false);
  const [assignmentSheetOpen, setAssignmentSheetOpen] = useState(false);
  const [gradingSub, setGradingSub] = useState<Submission | null>(null);
  const [winnerChallengeId, setWinnerChallengeId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Lesson form
  const [lTitle, setLTitle] = useState('');
  const [lSummary, setLSummary] = useState('');
  const [lAttendance, setLAttendance] = useState<
    Record<string, { status: AttendanceStatus; activityScore: number }>
  >({});

  // Assignment form
  const [aLessonId, setALessonId] = useState('');
  const [aTitle, setATitle] = useState('');
  const [aDesc, setADesc] = useState('');
  const [aType, setAType] = useState<AssignmentContentType>('matn');
  const [aUrl, setAUrl] = useState('');
  const [aName, setAName] = useState('');
  const [aMaxPts, setAMaxPts] = useState('100');
  const [aDays, setADays] = useState('3');

  // Grading form
  const [gScore, setGScore] = useState('90');
  const [gFeedback, setGFeedback] = useState('');

  // Winner picker
  const [selectedWinners, setSelectedWinners] = useState<string[]>([]);
  const activeWinnerChallenge = db.challenges.find((c) => c.id === winnerChallengeId) ?? null;

  const openLessonSheet = () => {
    if (!activeGroup) return;
    const initAtt: Record<string, { status: AttendanceStatus; activityScore: number }> = {};
    for (const sid of activeGroup.studentIds) {
      initAtt[sid] = { status: 'present', activityScore: 85 };
    }
    setLAttendance(initAtt);
    setLTitle('');
    setLSummary('');
    setLessonSheetOpen(true);
  };

  const openAssignmentSheet = (lessonId?: string) => {
    setALessonId(lessonId ?? groupLessons[0]?.id ?? '');
    setATitle('');
    setADesc('');
    setAType('matn');
    setAUrl('');
    setAName('');
    setUploadError('');
    setAssignmentSheetOpen(true);
  };

  const openGradingSheet = (sub: Submission) => {
    setGradingSub(sub);
    setGScore(String(sub.score ?? 88));
    setGFeedback(sub.teacherFeedback ?? '');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const res = await readFileAsSafeDataUrl(file);
      setAUrl(res.url);
      setAName(res.name);
      if (file.type.startsWith('image/')) setAType('rasm');
      else if (file.type.startsWith('video/')) setAType('video');
      else setAType('fayl');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Fayl yuklanmadi');
    }
  };

  if (myGroups.length === 0) {
    return (
      <TgSection className="p-6 text-center">
        <p className="text-sm font-medium">Sizga hali birorta Telegram guruh biriktirilmagan.</p>
        <p className="text-xs text-[var(--tg-hint-color)] mt-1">
          Kurator sizni guruhga ustoz sifatida tayinlaganidan so‘ng darslar shu yerda ko‘rinadi.
        </p>
      </TgSection>
    );
  }

  return (
    <div className="space-y-5">
      {/* Group Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {myGroups.map((grp) => (
            <button
              key={grp.id}
              type="button"
              onClick={() => onSelectGroup(grp.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 tg-transition ${
                activeGroup?.id === grp.id
                  ? 'bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)]'
                  : 'bg-[var(--tg-section-bg-color)] text-[var(--tg-text-color)] border border-[var(--tg-separator-color)]'
              }`}
            >
              {grp.name}
            </button>
          ))}
        </div>
        {activeTab === 'lessons' && (
          <button
            type="button"
            onClick={openLessonSheet}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Dars va davomat kiritish</span>
          </button>
        )}
        {activeTab === 'assignments' && (
          <button
            type="button"
            onClick={() => openAssignmentSheet()}
            disabled={groupLessons.length === 0}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Vazifa yuklash</span>
          </button>
        )}
      </div>

      {/* LESSONS TAB */}
      {activeTab === 'lessons' && activeGroup && (
        <div className="space-y-3">
          <TgSectionHeader
            title={`${activeGroup.name} — O‘tilgan darslar (${groupLessons.length})`}
            rightAction={
              <span className="text-xs text-[var(--tg-hint-color)]">{activeGroup.schedule}</span>
            }
          />
          {groupLessons.map((lesson) => {
            const linkedAssignments = groupAssignments.filter((a) => a.lessonId === lesson.id);
            const entries = Object.values(lesson.attendance);
            const presentCnt = entries.filter((e) => e.status !== 'absent').length;
            const avgAct =
              entries.length > 0
                ? Math.round(entries.reduce((s, e) => s + e.activityScore, 0) / entries.length)
                : 0;
            return (
              <TgSection key={lesson.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[var(--tg-link-color)]">
                      {lesson.lessonNumber}-dars · {formatShortDate(lesson.heldAt)}
                    </p>
                    <h3 className="text-base font-bold mt-0.5">{lesson.title}</h3>
                    {lesson.topicSummary && (
                      <p className="text-xs text-[var(--tg-hint-color)] mt-1">
                        {lesson.topicSummary}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openAssignmentSheet(lesson.id)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--tg-secondary-bg-color)] text-xs font-medium text-[var(--tg-link-color)] whitespace-nowrap shrink-0"
                  >
                    + Vazifa bog‘lash
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--tg-separator-color)] text-xs text-[var(--tg-hint-color)]">
                  <span>
                    Qatnashdi:{' '}
                    <strong className="text-[var(--tg-text-color)] font-mono-num">
                      {presentCnt}/{entries.length}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    O‘rtacha faollik:{' '}
                    <strong className="text-[var(--tg-text-color)] font-mono-num">{avgAct}%</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Bog‘langan vazifalar:{' '}
                    <strong className="text-[var(--tg-text-color)] font-mono-num">
                      {linkedAssignments.length}
                    </strong>
                  </span>
                </div>
              </TgSection>
            );
          })}
        </div>
      )}

      {/* ASSIGNMENTS & GRADING TAB */}
      {activeTab === 'assignments' && activeGroup && (
        <>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--tg-section-bg-color)] border border-[var(--tg-separator-color)] w-fit">
            <button
              type="button"
              onClick={() => setAssignmentFilter('pending')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tg-transition ${
                assignmentFilter === 'pending'
                  ? 'bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)]'
                  : 'text-[var(--tg-hint-color)]'
              }`}
            >
              Tekshirish kutilmoqda ({pendingSubmissions.length})
            </button>
            <button
              type="button"
              onClick={() => setAssignmentFilter('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tg-transition ${
                assignmentFilter === 'all'
                  ? 'bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)]'
                  : 'text-[var(--tg-hint-color)]'
              }`}
            >
              Barcha vazifalar ({groupAssignments.length})
            </button>
          </div>

          {assignmentFilter === 'pending' ? (
            <div className="space-y-3">
              {pendingSubmissions.length === 0 ? (
                <TgSection className="p-6 text-center text-sm text-[var(--tg-hint-color)]">
                  Barcha topshirilgan vazifalar tekshirib bo‘lingan.
                </TgSection>
              ) : (
                pendingSubmissions.map((sub) => {
                  const student = db.users.find((u) => u.id === sub.studentId);
                  const assignment = groupAssignments.find((a) => a.id === sub.assignmentId);
                  const lesson = db.lessons.find((l) => l.id === assignment?.lessonId);
                  return (
                    <TgSection key={sub.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {student && (
                            <TgAvatar name={student.fullName} color={student.avatarColor} size="sm" />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{student?.fullName}</p>
                            <p className="text-xs text-[var(--tg-hint-color)] truncate">
                              {lesson ? `${lesson.lessonNumber}-dars` : 'Dars'} ·{' '}
                              {assignment?.title} · {formatTimeAgo(sub.submittedAt)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openGradingSheet(sub)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-semibold shrink-0 whitespace-nowrap"
                        >
                          Baholash
                        </button>
                      </div>
                      {sub.textAnswer && (
                        <p className="text-sm text-[var(--tg-text-color)] bg-[var(--tg-secondary-bg-color)]/70 p-3 rounded-xl">
                          {sub.textAnswer}
                        </p>
                      )}
                      <TgMediaPreview
                        contentType={sub.contentType}
                        attachmentUrl={sub.attachmentUrl}
                        attachmentName={sub.attachmentName}
                        title={assignment?.title || 'Talaba javobi'}
                      />
                    </TgSection>
                  );
                })
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {groupAssignments.map((assignment) => {
                const lesson = db.lessons.find((l) => l.id === assignment.lessonId);
                const subs = groupSubmissions.filter((s) => s.assignmentId === assignment.id);
                const gradedCnt = subs.filter((s) => s.status === 'graded').length;
                return (
                  <TgSection key={assignment.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-[var(--tg-link-color)]">
                          {lesson ? `${lesson.lessonNumber}-dars` : 'Dars'} ·{' '}
                          {formatContentTypeLabel(assignment.contentType)} · Maks{' '}
                          <span className="font-mono-num">{assignment.maxPoints}</span> ball
                        </p>
                        <h3 className="text-base font-bold mt-0.5">{assignment.title}</h3>
                      </div>
                      <span className="text-xs text-[var(--tg-hint-color)] font-mono-num shrink-0">
                        {gradedCnt}/{subs.length} baholandi
                      </span>
                    </div>
                    <p className="text-xs text-[var(--tg-text-color)]">{assignment.description}</p>
                    <TgMediaPreview
                      contentType={assignment.contentType}
                      attachmentUrl={assignment.attachmentUrl}
                      attachmentName={assignment.attachmentName}
                      title={assignment.title}
                    />
                    {subs.length > 0 && (
                      <div className="pt-2 border-t border-[var(--tg-separator-color)] space-y-1.5">
                        {subs.map((s) => {
                          const st = db.users.find((u) => u.id === s.studentId);
                          return (
                            <div
                              key={s.id}
                              className="flex items-center justify-between text-xs py-1"
                            >
                              <span>{st?.fullName}</span>
                              <button
                                type="button"
                                onClick={() => openGradingSheet(s)}
                                className="font-mono-num font-semibold text-[var(--tg-link-color)] hover:underline"
                              >
                                {s.status === 'graded'
                                  ? `${s.score}/${assignment.maxPoints} ball (Tahrirlash)`
                                  : 'Baholash'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </TgSection>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* CHALLENGES TAB */}
      {activeTab === 'challenges' && activeGroup && (
        <div className="space-y-3">
          <TgSectionHeader title={`${activeGroup.name} — Konkurs va chelenjlar`} />
          {groupChallenges.length === 0 ? (
            <TgSection className="p-6 text-center text-sm text-[var(--tg-hint-color)]">
              Hozircha ushbu guruhda konkurs yoki chelenj yo‘q.
            </TgSection>
          ) : (
            groupChallenges.map((ch) => {
              const entries = ch.entries.filter((e) => e.groupId === activeGroup.id);
              const winners = ch.winnersByGroup[activeGroup.id] ?? [];
              return (
                <TgSection key={ch.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[var(--tg-link-color)]">
                        {ch.type === 'konkurs' ? 'Konkurs' : 'Chelenj'} · +{ch.bonusPoints} ball ·{' '}
                        {ch.maxWinners} nafargacha g‘olib
                      </p>
                      <h3 className="text-base font-bold mt-0.5">{ch.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setWinnerChallengeId(ch.id);
                        setSelectedWinners(winners.map((w) => w.studentId));
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>{winners.length > 0 ? 'G‘oliblar tahriri' : 'G‘olib tanlash'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-[var(--tg-text-color)]">{ch.description}</p>
                  <p className="text-xs text-[var(--tg-hint-color)]">Shart: {ch.rules}</p>

                  {entries.length > 0 && (
                    <div className="pt-2 border-t border-[var(--tg-separator-color)] space-y-1.5">
                      <p className="text-xs font-semibold text-[var(--tg-hint-color)]">
                        Qatnashgan talabalar ({entries.length}):
                      </p>
                      {entries.map((ent) => {
                        const st = db.users.find((u) => u.id === ent.studentId);
                        const isWinner = winners.some((w) => w.studentId === ent.studentId);
                        return (
                          <div
                            key={ent.id}
                            className="text-xs flex items-center justify-between gap-2 py-1"
                          >
                            <span className="truncate">
                              <strong>{st?.fullName}</strong>: {ent.note}
                            </span>
                            {isWinner && (
                              <span className="text-[var(--tg-success-color)] font-semibold shrink-0">
                                G‘olib (+{ch.bonusPoints})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </TgSection>
              );
            })
          )}
        </div>
      )}

      {/* STUDENTS TAB */}
      {activeTab === 'students' && activeGroup && (
        <div>
          <TgSectionHeader title={`${activeGroup.name} — O‘quvchilar statistikasi`} />
          <TgSection>
            {groupAnalytics.map((row, idx) => (
              <button
                key={row.student.id}
                type="button"
                onClick={() => onOpenStudent(row)}
                className={`w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--tg-surface-hover)] tg-transition ${
                  idx < groupAnalytics.length - 1 ? 'tg-row-divider' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-5 text-center text-xs font-mono-num font-bold text-[var(--tg-hint-color)] shrink-0">
                    {row.rankInGroup}
                  </span>
                  <TgAvatar name={row.student.fullName} color={row.student.avatarColor} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{row.student.fullName}</p>
                    <p className="text-xs text-[var(--tg-hint-color)] truncate">
                      O‘zlashtirish {row.masteryPercent}% · Davomat {row.attendancePercent}% ·
                      Faollik {row.activityPercent}%
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold font-mono-num">{row.totalPoints}</span>
                  <ChevronRight className="w-4 h-4 text-[var(--tg-hint-color)]" />
                </div>
              </button>
            ))}
          </TgSection>
        </div>
      )}

      {/* CREATE LESSON SHEET */}
      <TgBottomSheet
        open={lessonSheetOpen}
        onClose={() => setLessonSheetOpen(false)}
        title="Yangi dars va davomatni qayd etish"
        footer={
          <button
            type="button"
            disabled={submitting || !lTitle.trim() || !activeGroup}
            onClick={async () => {
              if (!activeGroup) return;
              setSubmitting(true);
              try {
                await onCreateLesson({
                  groupId: activeGroup.id,
                  title: lTitle,
                  topicSummary: lSummary,
                  attendance: lAttendance,
                });
                setLessonSheetOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Saqlanmoqda...' : 'Darsni yakunlash va saqlash'}
          </button>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Dars mavzusi
            </label>
            <input
              type="text"
              value={lTitle}
              onChange={(e) => setLTitle(e.target.value)}
              placeholder="Masalan: React Router va Autentifikatsiya"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Qisqa konspekt
            </label>
            <textarea
              rows={2}
              value={lSummary}
              onChange={(e) => setLSummary(e.target.value)}
              placeholder="Darsda ko‘rilgan asosiy tushunchalar..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none resize-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1.5">
              Davomat va darsdagi faollik (%)
            </label>
            <div className="space-y-2">
              {activeGroup?.studentIds.map((sid) => {
                const st = db.users.find((u) => u.id === sid);
                const rec = lAttendance[sid] ?? { status: 'present' as const, activityScore: 85 };
                return (
                  <div
                    key={sid}
                    className="p-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <span className="text-xs font-semibold truncate">{st?.fullName}</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={rec.status}
                        onChange={(e) =>
                          setLAttendance((prev) => ({
                            ...prev,
                            [sid]: {
                              ...rec,
                              status: e.target.value as AttendanceStatus,
                              activityScore:
                                e.target.value === 'absent'
                                  ? 20
                                  : e.target.value === 'late'
                                    ? 60
                                    : 90,
                            },
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-[var(--tg-section-bg-color)] text-xs outline-none"
                      >
                        <option value="present">Keldi</option>
                        <option value="late">Kechikdi</option>
                        <option value="absent">Kelmadi</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={rec.activityScore}
                        onChange={(e) =>
                          setLAttendance((prev) => ({
                            ...prev,
                            [sid]: { ...rec, activityScore: Number(e.target.value) || 0 },
                          }))
                        }
                        className="w-16 px-2 py-1 rounded-lg bg-[var(--tg-section-bg-color)] text-xs font-mono-num text-center outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </TgBottomSheet>

      {/* CREATE ASSIGNMENT SHEET */}
      <TgBottomSheet
        open={assignmentSheetOpen}
        onClose={() => setAssignmentSheetOpen(false)}
        title="Darsga bog‘langan vazifa yuklash"
        footer={
          <button
            type="button"
            disabled={submitting || !aTitle.trim() || !aLessonId || !activeGroup}
            onClick={async () => {
              if (!activeGroup) return;
              setSubmitting(true);
              try {
                const daysNum = Math.max(1, Number(aDays) || 3);
                await onCreateAssignment({
                  groupId: activeGroup.id,
                  lessonId: aLessonId,
                  title: aTitle,
                  description: aDesc,
                  contentType: aType,
                  attachmentUrl: aUrl || undefined,
                  attachmentName: aName || undefined,
                  maxPoints: Number(aMaxPts) || 100,
                  deadline: new Date(Date.now() + daysNum * 86_400_000).toISOString(),
                });
                setAssignmentSheetOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Yuklanmoqda...' : 'Vazifani botga yuborish'}
          </button>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Qaysi darsga bog‘lanadi
            </label>
            <select
              value={aLessonId}
              onChange={(e) => setALessonId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            >
              {groupLessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.lessonNumber}-dars: {l.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Vazifa turi
            </label>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[var(--tg-secondary-bg-color)]">
              {(['matn', 'rasm', 'video', 'fayl'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setAType(t)}
                  className={`py-2 rounded-lg text-xs font-semibold ${
                    aType === t
                      ? 'bg-[var(--tg-section-bg-color)] shadow-sm'
                      : 'text-[var(--tg-hint-color)]'
                  }`}
                >
                  {formatContentTypeLabel(t)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Vazifa sarlavhasi
            </label>
            <input
              type="text"
              value={aTitle}
              onChange={(e) => setATitle(e.target.value)}
              placeholder="Masalan: Login sahifasi validatsiyasi"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Topshiriq matni / ko‘rsatmalar
            </label>
            <textarea
              rows={3}
              value={aDesc}
              onChange={(e) => setADesc(e.target.value)}
              placeholder="Talaba nimani bajarishi va qay tarzda yuklashi kerak..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none resize-none"
            />
          </div>
          {aType !== 'matn' && (
            <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)] space-y-2">
              <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-dashed border-[var(--tg-link-color)] text-xs font-medium text-[var(--tg-link-color)] cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{aName || `Qurilmadan ${formatContentTypeLabel(aType)} yuklash`}</span>
                <input
                  type="file"
                  accept={
                    aType === 'rasm'
                      ? 'image/*'
                      : aType === 'video'
                        ? 'video/*'
                        : '.pdf,.doc,.docx,.zip,.txt,.tsx,.py'
                  }
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={aUrl.startsWith('data:') ? '' : aUrl}
                onChange={(e) => setAUrl(e.target.value)}
                placeholder="Yoki tashqi havola (https://...)"
                className="w-full px-3 py-2 rounded-lg bg-[var(--tg-section-bg-color)] text-xs outline-none"
              />
              {uploadError && (
                <p className="text-xs text-[var(--tg-destructive-text-color)]">{uploadError}</p>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Maksimal ball
              </label>
              <input
                type="number"
                value={aMaxPts}
                onChange={(e) => setAMaxPts(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Muddat (kun)
              </label>
              <input
                type="number"
                value={aDays}
                onChange={(e) => setADays(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
          </div>
        </div>
      </TgBottomSheet>

      {/* GRADE SUBMISSION SHEET */}
      <TgBottomSheet
        open={Boolean(gradingSub)}
        onClose={() => setGradingSub(null)}
        title="Talaba vazifasini baholash"
        footer={
          <button
            type="button"
            disabled={submitting || !gradingSub}
            onClick={async () => {
              if (!gradingSub) return;
              setSubmitting(true);
              try {
                await onGradeSubmission(gradingSub.id, {
                  score: Number(gScore) || 0,
                  teacherFeedback: gFeedback,
                });
                setGradingSub(null);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold"
          >
            {submitting ? 'Saqlanmoqda...' : 'Bahoni saqlash va yuborish'}
          </button>
        }
      >
        {gradingSub && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)] text-xs space-y-1">
              <p className="font-semibold">
                {db.users.find((u) => u.id === gradingSub.studentId)?.fullName}
              </p>
              <p>{gradingSub.textAnswer || 'Fayl biriktirilgan'}</p>
            </div>
            <TgMediaPreview
              contentType={gradingSub.contentType}
              attachmentUrl={gradingSub.attachmentUrl}
              attachmentName={gradingSub.attachmentName}
              title="Talaba javobi"
            />
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Ball (0 – {groupAssignments.find((a) => a.id === gradingSub.assignmentId)?.maxPoints ?? 100})
              </label>
              <input
                type="number"
                min={0}
                max={groupAssignments.find((a) => a.id === gradingSub.assignmentId)?.maxPoints ?? 100}
                value={gScore}
                onChange={(e) => setGScore(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-base font-bold font-mono-num outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Ustoz izohi
              </label>
              <textarea
                rows={3}
                value={gFeedback}
                onChange={(e) => setGFeedback(e.target.value)}
                placeholder="Yaxshi bajarilgan jihatlar va tuzatishlar..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none resize-none"
              />
            </div>
          </div>
        )}
      </TgBottomSheet>

      {/* PICK CHALLENGE WINNERS SHEET */}
      <TgBottomSheet
        open={Boolean(activeWinnerChallenge && activeGroup)}
        onClose={() => setWinnerChallengeId(null)}
        title="Konkurs g‘oliblarini tanlash"
        footer={
          <button
            type="button"
            disabled={submitting || selectedWinners.length === 0 || !activeWinnerChallenge || !activeGroup}
            onClick={async () => {
              if (!activeWinnerChallenge || !activeGroup) return;
              setSubmitting(true);
              try {
                await onAwardWinners(activeWinnerChallenge.id, {
                  groupId: activeGroup.id,
                  winnerStudentIds: selectedWinners,
                });
                setWinnerChallengeId(null);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold disabled:opacity-50"
          >
            {submitting
              ? 'Saqlanmoqda...'
              : `${selectedWinners.length} nafar g‘olibga +${activeWinnerChallenge?.bonusPoints ?? 0} ball berish`}
          </button>
        }
      >
        {activeWinnerChallenge && activeGroup && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--tg-hint-color)]">
              Shartlarga ko‘ra ushbu guruhda{' '}
              <strong className="text-[var(--tg-text-color)]">
                {activeWinnerChallenge.maxWinners} nafargacha
              </strong>{' '}
              g‘olib tanlash mumkin.
            </p>
            <div className="rounded-xl bg-[var(--tg-secondary-bg-color)] divide-y divide-[var(--tg-separator-color)]">
              {activeGroup.studentIds.map((sid) => {
                const st = db.users.find((u) => u.id === sid);
                const checked = selectedWinners.includes(sid);
                const entry = activeWinnerChallenge.entries.find(
                  (e) => e.groupId === activeGroup.id && e.studentId === sid
                );
                return (
                  <label
                    key={sid}
                    className="flex items-center justify-between px-3 py-2.5 text-xs cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold">{st?.fullName}</p>
                      <p className="text-[11px] text-[var(--tg-hint-color)] truncate">
                        {entry ? entry.note : 'Ishtirok izohi yozilmagan'}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedWinners((prev) => {
                          if (checked) return prev.filter((id) => id !== sid);
                          if (prev.length >= activeWinnerChallenge.maxWinners) return prev;
                          return [...prev, sid];
                        });
                      }}
                      className="w-4 h-4 accent-[var(--tg-button-color)] shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </TgBottomSheet>
    </div>
  );
}
