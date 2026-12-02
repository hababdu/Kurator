import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  CheckCircle2,
  CreditCard,
  Trophy,
  Upload,
} from 'lucide-react';
import type {
  AppDatabase,
  Assignment,
  AssignmentContentType,
  User,
} from '../types.ts';
import {
  computeGroupStudentAnalytics,
  formatShortDate,
  formatTimeAgo,
  formatUZS,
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

export type StudentTab = 'profile' | 'homework' | 'challenges' | 'notifications';

export function StudentWorkspace({
  db,
  currentUser,
  activeTab,
  onSubmitHomework,
  onJoinChallenge,
}: {
  db: AppDatabase;
  currentUser: User;
  activeTab: StudentTab;
  onSubmitHomework: (payload: {
    assignmentId: string;
    contentType: AssignmentContentType;
    textAnswer: string;
    attachmentUrl?: string;
    attachmentName?: string;
  }) => Promise<void>;
  onJoinChallenge: (challengeId: string, payload: { groupId: string; note: string }) => Promise<void>;
}) {
  const myGroups = useMemo(
    () => db.groups.filter((g) => g.studentIds.includes(currentUser.id)),
    [db.groups, currentUser.id]
  );
  const activeGroup = myGroups[0] ?? db.groups[0] ?? null;

  const groupLeaderboard = useMemo(
    () => (activeGroup ? computeGroupStudentAnalytics(db, activeGroup) : []),
    [db, activeGroup]
  );

  const myStats = useMemo(
    () => groupLeaderboard.find((r) => r.student.id === currentUser.id) ?? null,
    [groupLeaderboard, currentUser.id]
  );

  const myAssignments = useMemo(
    () =>
      activeGroup
        ? db.assignments.filter((a) => a.groupId === activeGroup.id)
        : [],
    [db.assignments, activeGroup]
  );

  const myChallenges = useMemo(
    () =>
      activeGroup
        ? db.challenges.filter((c) => c.groupIds.includes(activeGroup.id))
        : [],
    [db.challenges, activeGroup]
  );

  const myNotifications = useMemo(
    () =>
      db.botNotifications.filter(
        (n) =>
          n.targetUserId === currentUser.id ||
          (activeGroup && n.groupId === activeGroup.id && n.targetRole === 'group')
      ),
    [db.botNotifications, currentUser.id, activeGroup]
  );

  const [hwFilter, setHwFilter] = useState<'all' | 'todo' | 'graded'>('all');
  const [submitTarget, setSubmitTarget] = useState<Assignment | null>(null);
  const [subType, setSubType] = useState<AssignmentContentType>('matn');
  const [subText, setSubText] = useState('');
  const [subUrl, setSubUrl] = useState('');
  const [subName, setSubName] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [joinTargetId, setJoinTargetId] = useState<string | null>(null);
  const [joinNote, setJoinNote] = useState('');

  const openSubmitModal = (assignment: Assignment) => {
    const existing = db.submissions.find(
      (s) => s.assignmentId === assignment.id && s.studentId === currentUser.id
    );
    setSubmitTarget(assignment);
    setSubType(existing?.contentType ?? 'matn');
    setSubText(existing?.textAnswer ?? '');
    setSubUrl(existing?.attachmentUrl ?? '');
    setSubName(existing?.attachmentName ?? '');
    setUploadError('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const res = await readFileAsSafeDataUrl(file);
      setSubUrl(res.url);
      setSubName(res.name);
      if (file.type.startsWith('image/')) setSubType('rasm');
      else if (file.type.startsWith('video/')) setSubType('video');
      else setSubType('fayl');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Fayl yuklanmadi');
    }
  };

  if (!activeGroup || !myStats) {
    return (
      <TgSection className="p-6 text-center text-sm text-[var(--tg-hint-color)]">
        Siz hozircha hech qaysi sinf guruhiga biriktirilmagansiz.
      </TgSection>
    );
  }

  const teacher = db.users.find((u) => u.id === activeGroup.teacherId);

  const filteredAssignments = myAssignments.filter((a) => {
    const sub = db.submissions.find(
      (s) => s.assignmentId === a.id && s.studentId === currentUser.id
    );
    if (hwFilter === 'todo') return !sub;
    if (hwFilter === 'graded') return sub?.status === 'graded';
    return true;
  });

  return (
    <div className="space-y-5">
      {/* PROFILE TAB */}
      {activeTab === 'profile' && (
        <>
          <TgSection className="p-4">
            <div className="flex items-center gap-3.5">
              <TgAvatar name={currentUser.fullName} color={currentUser.avatarColor} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold truncate">{currentUser.fullName}</h2>
                <p className="text-xs text-[var(--tg-hint-color)] truncate">
                  {currentUser.username} · {activeGroup.name}
                </p>
                <p className="text-xs text-[var(--tg-link-color)] mt-1 font-medium">
                  Ustoz: {teacher?.fullName}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-[var(--tg-separator-color)]">
              <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)]">
                <p className="text-xs text-[var(--tg-hint-color)]">Guruhdagi o‘rnim</p>
                <p className="text-2xl font-bold font-mono-num mt-0.5 text-[var(--tg-link-color)]">
                  #{myStats.rankInGroup}{' '}
                  <span className="text-xs font-normal text-[var(--tg-hint-color)]">
                    / {myStats.totalInGroup} talaba
                  </span>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)]">
                <p className="text-xs text-[var(--tg-hint-color)]">Yig‘ilgan jami ball</p>
                <p className="text-2xl font-bold font-mono-num mt-0.5">{myStats.totalPoints}</p>
                <p className="text-[11px] text-[var(--tg-hint-color)] mt-0.5">
                  Vazifa {myStats.homeworkPoints} · Chelenj +{myStats.challengeBonusPoints}
                </p>
              </div>
            </div>
          </TgSection>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="tg-section p-3 text-center">
              <p className="text-[11px] text-[var(--tg-hint-color)]">O‘zlashtirish</p>
              <p className="text-lg font-bold font-mono-num mt-0.5">{myStats.masteryPercent}%</p>
            </div>
            <div className="tg-section p-3 text-center">
              <p className="text-[11px] text-[var(--tg-hint-color)]">Davomat</p>
              <p className="text-lg font-bold font-mono-num mt-0.5">{myStats.attendancePercent}%</p>
            </div>
            <div className="tg-section p-3 text-center">
              <p className="text-[11px] text-[var(--tg-hint-color)]">Faollik</p>
              <p className="text-lg font-bold font-mono-num mt-0.5">{myStats.activityPercent}%</p>
            </div>
          </div>

          {myStats.latestPayment && (
            <div>
              <TgSectionHeader title="To‘lov holatim" />
              <TgSection>
                <div className="px-3.5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="w-4 h-4 text-[var(--tg-link-color)]" />
                    <div>
                      <p className="text-sm font-medium">
                        {myStats.latestPayment.monthLabel} oyi ·{' '}
                        <span className="font-mono-num">
                          {formatUZS(myStats.latestPayment.amount)}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--tg-hint-color)]">
                        Muddat: {formatShortDate(myStats.latestPayment.dueDate)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      myStats.latestPayment.status === 'paid'
                        ? 'text-[var(--tg-success-color)]'
                        : myStats.latestPayment.status === 'upcoming'
                          ? 'text-[var(--tg-warning-color)]'
                          : 'text-[var(--tg-destructive-text-color)]'
                    }`}
                  >
                    {myStats.latestPayment.status === 'paid'
                      ? 'To‘langan'
                      : myStats.latestPayment.status === 'upcoming'
                        ? 'Yaqinlashmoqda'
                        : 'Muddati o‘tgan'}
                  </span>
                </div>
              </TgSection>
            </div>
          )}

          {/* Group Leaderboard */}
          <div>
            <TgSectionHeader title={`${activeGroup.name} — Guruh reytingi`} />
            <TgSection>
              {groupLeaderboard.map((row, idx) => {
                const isMe = row.student.id === currentUser.id;
                return (
                  <div
                    key={row.student.id}
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                      idx < groupLeaderboard.length - 1 ? 'tg-row-divider' : ''
                    } ${isMe ? 'bg-[var(--tg-button-color)]/8' : ''}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 text-center text-xs font-mono-num font-bold text-[var(--tg-hint-color)]">
                        {row.rankInGroup}
                      </span>
                      <TgAvatar name={row.student.fullName} color={row.student.avatarColor} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {row.student.fullName} {isMe ? '(Siz)' : ''}
                        </p>
                        <p className="text-[11px] text-[var(--tg-hint-color)]">
                          O‘zlashtirish {row.masteryPercent}% · Davomat {row.attendancePercent}%
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold font-mono-num shrink-0">
                      {row.totalPoints} ball
                    </span>
                  </div>
                );
              })}
            </TgSection>
          </div>
        </>
      )}

      {/* HOMEWORK TAB */}
      {activeTab === 'homework' && (
        <>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--tg-section-bg-color)] border border-[var(--tg-separator-color)] w-fit">
            {(
              [
                ['all', 'Barchasi'],
                ['todo', 'Topshirilmagan'],
                ['graded', 'Baholangan'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setHwFilter(key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tg-transition ${
                  hwFilter === key
                    ? 'bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)]'
                    : 'text-[var(--tg-hint-color)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredAssignments.length === 0 ? (
              <TgSection className="p-6 text-center text-sm text-[var(--tg-hint-color)]">
                Ushbu bo‘limda vazifalar topilmadi.
              </TgSection>
            ) : (
              filteredAssignments.map((assignment) => {
                const lesson = db.lessons.find((l) => l.id === assignment.lessonId);
                const sub = db.submissions.find(
                  (s) => s.assignmentId === assignment.id && s.studentId === currentUser.id
                );
                return (
                  <TgSection key={assignment.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-[var(--tg-link-color)]">
                          {lesson ? `${lesson.lessonNumber}-dars: ${lesson.title}` : 'Dars'} ·{' '}
                          {formatContentTypeLabel(assignment.contentType)}
                        </p>
                        <h3 className="text-base font-bold mt-0.5">{assignment.title}</h3>
                      </div>
                      <span className="text-xs font-mono-num text-[var(--tg-hint-color)] shrink-0">
                        Muddat: {formatShortDate(assignment.deadline)}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--tg-text-color)]">{assignment.description}</p>

                    <TgMediaPreview
                      contentType={assignment.contentType}
                      attachmentUrl={assignment.attachmentUrl}
                      attachmentName={assignment.attachmentName}
                      title={assignment.title}
                    />

                    <div className="pt-2.5 border-t border-[var(--tg-separator-color)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      {sub?.status === 'graded' ? (
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-[var(--tg-success-color)] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Baholandi: {sub.score}/{assignment.maxPoints} ball
                          </p>
                          {sub.teacherFeedback && (
                            <p className="text-xs text-[var(--tg-hint-color)]">
                              Ustoz izohi: {sub.teacherFeedback}
                            </p>
                          )}
                        </div>
                      ) : sub ? (
                        <p className="text-xs font-medium text-[var(--tg-warning-color)]">
                          Natija yuklangan · Ustoz tekshirishini kutmoqda
                        </p>
                      ) : (
                        <p className="text-xs text-[var(--tg-hint-color)]">
                          Maksimal {assignment.maxPoints} ball
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => openSubmitModal(assignment)}
                        className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-semibold shrink-0 whitespace-nowrap"
                      >
                        {sub ? 'Javobni yangilash' : 'Natijani botga yuklash'}
                      </button>
                    </div>
                  </TgSection>
                );
              })
            )}
          </div>
        </>
      )}

      {/* CHALLENGES TAB */}
      {activeTab === 'challenges' && (
        <div className="space-y-3">
          <TgSectionHeader title="Guruhdagi konkurs va chelenjlar" />
          {myChallenges.length === 0 ? (
            <TgSection className="p-6 text-center text-sm text-[var(--tg-hint-color)]">
              Hozircha faol konkurslar yo‘q.
            </TgSection>
          ) : (
            myChallenges.map((ch) => {
              const myEntry = ch.entries.find(
                (e) => e.groupId === activeGroup.id && e.studentId === currentUser.id
              );
              const winners = ch.winnersByGroup[activeGroup.id] ?? [];
              const iWon = winners.some((w) => w.studentId === currentUser.id);
              return (
                <TgSection key={ch.id} className="overflow-hidden">
                  {ch.bannerUrl && (
                    <img
                      src={ch.bannerUrl}
                      alt={ch.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-36 object-cover border-b border-[var(--tg-separator-color)]"
                    />
                  )}
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-[var(--tg-link-color)]">
                          {ch.type === 'konkurs' ? 'Konkurs' : 'Chelenj'} · +{ch.bonusPoints} qo‘shimcha
                          ball
                        </p>
                        <h3 className="text-base font-bold mt-0.5">{ch.title}</h3>
                      </div>
                      {iWon && (
                        <span className="text-xs font-semibold text-[var(--tg-success-color)] flex items-center gap-1 shrink-0">
                          <Trophy className="w-3.5 h-3.5" />
                          G‘olib!
                        </span>
                      )}
                    </div>
                    <p className="text-sm">{ch.description}</p>
                    <p className="text-xs text-[var(--tg-hint-color)]">
                      Shartlar: {ch.rules} · Muddat: {formatShortDate(ch.deadline)}
                    </p>
                    {winners.length > 0 && (
                      <p className="text-xs font-medium text-[var(--tg-success-color)]">
                        G‘oliblar:{' '}
                        {winners
                          .map((w) => db.users.find((u) => u.id === w.studentId)?.fullName ?? '')
                          .join(', ')}
                      </p>
                    )}
                    {ch.status === 'active' && (
                      <div className="pt-2 flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--tg-hint-color)]">
                          {myEntry ? 'Ishtirok yuborilgan' : 'Qatnashish ochiq'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setJoinTargetId(ch.id);
                            setJoinNote(myEntry?.note ?? '');
                          }}
                          className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>{myEntry ? 'Natijani tahrirlash' : 'Qatnashish'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </TgSection>
              );
            })
          )}
        </div>
      )}

      {/* NOTIFICATIONS TAB */}
      {activeTab === 'notifications' && (
        <div>
          <TgSectionHeader title="Telegram bot bildirishnomalari" />
          <TgSection>
            {myNotifications.length === 0 ? (
              <p className="p-5 text-center text-sm text-[var(--tg-hint-color)]">
                Hozircha yangi eslatmalar yo‘q.
              </p>
            ) : (
              myNotifications.map((note, idx) => (
                <div
                  key={note.id}
                  className={`px-3.5 py-3 flex items-start gap-3 ${
                    idx < myNotifications.length - 1 ? 'tg-row-divider' : ''
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-[var(--tg-button-color)] text-white flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold truncate">{note.title}</p>
                      <span className="text-[11px] text-[var(--tg-hint-color)] whitespace-nowrap shrink-0">
                        {formatTimeAgo(note.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--tg-text-color)] mt-0.5 leading-relaxed">
                      {note.message}
                    </p>
                  </div>
                </div>
              ))
            )}
          </TgSection>
        </div>
      )}

      {/* SUBMIT HOMEWORK SHEET */}
      <TgBottomSheet
        open={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title="Vazifa natijasini botga yuklash"
        footer={
          <button
            type="button"
            disabled={submitting || !submitTarget || (!subText.trim() && !subUrl && !subName)}
            onClick={async () => {
              if (!submitTarget) return;
              setSubmitting(true);
              try {
                await onSubmitHomework({
                  assignmentId: submitTarget.id,
                  contentType: subType,
                  textAnswer: subText,
                  attachmentUrl: subUrl || undefined,
                  attachmentName: subName || undefined,
                });
                setSubmitTarget(null);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Yuklanmoqda...' : 'Natijani yuborish'}
          </button>
        }
      >
        {submitTarget && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--tg-hint-color)]">{submitTarget.title}</p>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[var(--tg-secondary-bg-color)]">
              {(['matn', 'rasm', 'video', 'fayl'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSubType(t)}
                  className={`py-2 rounded-lg text-xs font-semibold ${
                    subType === t
                      ? 'bg-[var(--tg-section-bg-color)] shadow-sm'
                      : 'text-[var(--tg-hint-color)]'
                  }`}
                >
                  {formatContentTypeLabel(t)}
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Javobingiz / Izoh
              </label>
              <textarea
                rows={3}
                value={subText}
                onChange={(e) => setSubText(e.target.value)}
                placeholder="Bajargan ishingiz haqida yozing..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none resize-none"
              />
            </div>
            {subType !== 'matn' && (
              <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)] space-y-2">
                <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-dashed border-[var(--tg-link-color)] text-xs font-medium text-[var(--tg-link-color)] cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{subName || `Qurilmadan ${formatContentTypeLabel(subType)} tanlash`}</span>
                  <input
                    type="file"
                    accept={
                      subType === 'rasm'
                        ? 'image/*'
                        : subType === 'video'
                          ? 'video/*'
                          : '.pdf,.doc,.docx,.zip,.txt,.tsx,.py'
                    }
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                {uploadError && (
                  <p className="text-xs text-[var(--tg-destructive-text-color)]">{uploadError}</p>
                )}
              </div>
            )}
          </div>
        )}
      </TgBottomSheet>

      {/* JOIN CHALLENGE SHEET */}
      <TgBottomSheet
        open={Boolean(joinTargetId)}
        onClose={() => setJoinTargetId(null)}
        title="Konkursda qatnashish"
        footer={
          <button
            type="button"
            disabled={submitting || !joinTargetId || !joinNote.trim()}
            onClick={async () => {
              if (!joinTargetId) return;
              setSubmitting(true);
              try {
                await onJoinChallenge(joinTargetId, {
                  groupId: activeGroup.id,
                  note: joinNote,
                });
                setJoinTargetId(null);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Yuborilmoqda...' : 'Natijani konkursga topshirish'}
          </button>
        }
      >
        <div className="space-y-3">
          <label className="block text-xs font-medium text-[var(--tg-hint-color)]">
            Bajargan ishingiz yoki havola
          </label>
          <textarea
            rows={3}
            value={joinNote}
            onChange={(e) => setJoinNote(e.target.value)}
            placeholder="Masalan: Mini-app tayyorlandi, skrinshot va kod guruhga yuklandi..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none resize-none"
          />
        </div>
      </TgBottomSheet>
    </div>
  );
}
