import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Plus,
  Send,
  Settings2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AppDatabase,
  PaymentStatus,
  StudentGroupAnalytics,
  UserRole,
} from '../types.ts';
import {
  computeAllStudentAnalytics,
  computeGroupStudentAnalytics,
  formatShortDate,
  formatTimeAgo,
  formatUZS,
} from '../utils/analytics.ts';
import {
  TgAvatar,
  TgBottomSheet,
  TgIconTile,
  TgSection,
  TgSectionHeader,
} from './TelegramUI.tsx';

export type AdminTab = 'overview' | 'groups' | 'challenges' | 'payments' | 'reminders';

export function AdminDashboard({
  db,
  activeTab,
  selectedGroupId,
  onSelectGroup,
  onOpenStudent,
  onCreateGroup,
  onUpdateGroup,
  onCreateUser,
  onCreateChallenge,
  onUpdatePayment,
  onSendReminder,
  onSaveReminderSettings,
}: {
  db: AppDatabase;
  activeTab: AdminTab;
  selectedGroupId: string;
  onSelectGroup: (groupId: string) => void;
  onOpenStudent: (analytics: StudentGroupAnalytics) => void;
  onCreateGroup: (payload: {
    name: string;
    subject: string;
    telegramHandle: string;
    telegramChatId: string;
    teacherId: string;
    studentIds: string[];
    schedule: string;
    monthlyFee: number;
  }) => Promise<void>;
  onUpdateGroup: (
    groupId: string,
    payload: { teacherId?: string; studentIds?: string[]; schedule?: string; monthlyFee?: number }
  ) => Promise<void>;
  onCreateUser: (payload: {
    fullName: string;
    username: string;
    telegramId: number;
    role: UserRole;
    phone?: string;
    specialty?: string;
    groupId?: string;
  }) => Promise<void>;
  onCreateChallenge: (payload: {
    title: string;
    type: 'konkurs' | 'chelenj';
    description: string;
    rules: string;
    bonusPoints: number;
    maxWinners: number;
    groupIds: string[];
    deadline: string;
  }) => Promise<void>;
  onUpdatePayment: (paymentId: string, status: PaymentStatus) => Promise<void>;
  onSendReminder: (payload: {
    mode: 'payment_single' | 'payment_batch' | 'at_risk_single' | 'teacher_pending' | 'group_status';
    targetUserId?: string;
    groupId?: string;
    customMessage?: string;
  }) => Promise<void>;
  onSaveReminderSettings: (payload: Partial<AppDatabase['reminderSettings']>) => Promise<void>;
}) {
  const allAnalytics = useMemo(() => computeAllStudentAnalytics(db), [db]);
  const atRiskStudents = useMemo(() => allAnalytics.filter((a) => a.isAtRisk), [allAnalytics]);
  const teachers = useMemo(() => db.users.filter((u) => u.role === 'teacher'), [db.users]);
  const students = useMemo(() => db.users.filter((u) => u.role === 'student'), [db.users]);

  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [editGroupId, setEditGroupId] = useState<string | null>(null);
  const [userSheetOpen, setUserSheetOpen] = useState(false);
  const [challengeSheetOpen, setChallengeSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Create Group form
  const [gName, setGName] = useState('');
  const [gSubject, setGSubject] = useState('');
  const [gHandle, setGHandle] = useState('');
  const [gTelegramChatId, setGTelegramChatId] = useState('');
  const [gTeacherId, setGTeacherId] = useState(teachers[0]?.id ?? '');
  const [gStudentIds, setGStudentIds] = useState<string[]>([]);
  const [gSchedule, setGSchedule] = useState('Du · Chor · Jum — 19:00');
  const [gFee, setGFee] = useState('1200000');

  // Edit Group form
  const editingGroup = db.groups.find((g) => g.id === editGroupId) ?? null;
  const [egTeacherId, setEgTeacherId] = useState('');
  const [egStudentIds, setEgStudentIds] = useState<string[]>([]);
  const [egSchedule, setEgSchedule] = useState('');
  const [egFee, setEgFee] = useState('');

  // Create User form
  const [uRole, setURole] = useState<'student' | 'teacher'>('student');
  const [uName, setUName] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uTelegramId, setUTelegramId] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uSpecialty, setUSpecialty] = useState('');
  const [uGroupId, setUGroupId] = useState(db.groups[0]?.id ?? '');

  // Create Challenge form
  const [cTitle, setCTitle] = useState('');
  const [cType, setCType] = useState<'konkurs' | 'chelenj'>('chelenj');
  const [cDesc, setCDesc] = useState('');
  const [cRules, setCRules] = useState("G'oliblar guruh ustozi tomonidan aniqlanadi.");
  const [cBonus, setCBonus] = useState('50');
  const [cMaxWinners, setCMaxWinners] = useState('2');
  const [cGroupIds, setCGroupIds] = useState<string[]>(db.groups.map((g) => g.id));
  const [cDays, setCDays] = useState('7');

  // Reminder settings form
  const [rsDaysBefore, setRsDaysBefore] = useState(
    db.reminderSettings.paymentDaysBefore.join(', ')
  );
  const [rsRepeatDays, setRsRepeatDays] = useState(String(db.reminderSettings.overdueRepeatDays));
  const [rsTemplate, setRsTemplate] = useState(db.reminderSettings.paymentTemplate);
  const [rsLowMastery, setRsLowMastery] = useState(String(db.reminderSettings.lowMasteryThreshold));
  const [rsLowActivity, setRsLowActivity] = useState(
    String(db.reminderSettings.lowActivityThreshold)
  );
  const [rsAutoTeacher, setRsAutoTeacher] = useState(
    db.reminderSettings.autoNotifyTeachersOnPendingGrading
  );
  const [rsAutoStudent, setRsAutoStudent] = useState(
    db.reminderSettings.autoNotifyStudentsOnHomework
  );

  const openEditGroup = (groupId: string) => {
    const grp = db.groups.find((g) => g.id === groupId);
    if (!grp) return;
    setEditGroupId(groupId);
    setEgTeacherId(grp.teacherId);
    setEgStudentIds(grp.studentIds);
    setEgSchedule(grp.schedule);
    setEgFee(String(grp.monthlyFee));
  };

  const openSettingsSheet = () => {
    setRsDaysBefore(db.reminderSettings.paymentDaysBefore.join(', '));
    setRsRepeatDays(String(db.reminderSettings.overdueRepeatDays));
    setRsTemplate(db.reminderSettings.paymentTemplate);
    setRsLowMastery(String(db.reminderSettings.lowMasteryThreshold));
    setRsLowActivity(String(db.reminderSettings.lowActivityThreshold));
    setRsAutoTeacher(db.reminderSettings.autoNotifyTeachersOnPendingGrading);
    setRsAutoStudent(db.reminderSettings.autoNotifyStudentsOnHomework);
    setSettingsSheetOpen(true);
  };

  const overduePayments = db.payments.filter((p) => p.status === 'overdue');
  const upcomingPayments = db.payments.filter((p) => p.status === 'upcoming');
  const pendingSubmissionsCount = db.submissions.filter((s) => s.status === 'pending').length;

  const selectedGroup = db.groups.find((g) => g.id === selectedGroupId) ?? db.groups[0] ?? null;
  const selectedGroupAnalytics = useMemo(
    () => (selectedGroup ? computeGroupStudentAnalytics(db, selectedGroup) : []),
    [db, selectedGroup]
  );

  const filteredPayments = useMemo(() => {
    const rows = db.payments.filter((p) =>
      paymentFilter === 'all' ? true : p.status === paymentFilter
    );
    return [...rows].sort((a, b) => {
      const order = { overdue: 0, upcoming: 1, paid: 2 };
      return order[a.status] - order[b.status];
    });
  }, [db.payments, paymentFilter]);

  return (
    <div className="space-y-5">
      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="tg-section p-3.5">
              <p className="text-xs text-[var(--tg-hint-color)]">Telegram guruhlar</p>
              <p className="text-2xl font-bold font-mono-num mt-1">{db.groups.length}</p>
              <p className="text-xs text-[var(--tg-hint-color)] mt-1">
                {teachers.length} ustoz biriktirilgan
              </p>
            </div>
            <div className="tg-section p-3.5">
              <p className="text-xs text-[var(--tg-hint-color)]">Jami o‘quvchilar</p>
              <p className="text-2xl font-bold font-mono-num mt-1">{students.length}</p>
              <p className="text-xs text-[var(--tg-hint-color)] mt-1">
                {pendingSubmissionsCount} ta javob tekshirishda
              </p>
            </div>
            <div className="tg-section p-3.5">
              <p className="text-xs text-[var(--tg-destructive-text-color)] font-medium">
                Past ko‘rsatkichli
              </p>
              <p className="text-2xl font-bold font-mono-num mt-1 text-[var(--tg-destructive-text-color)]">
                {atRiskStudents.length}
              </p>
              <p className="text-xs text-[var(--tg-hint-color)] mt-1">
                Alohida nazorat talab etadi
              </p>
            </div>
            <div className="tg-section p-3.5">
              <p className="text-xs text-[var(--tg-hint-color)]">To‘lov qarzdorlari</p>
              <p className="text-2xl font-bold font-mono-num mt-1 text-[var(--tg-warning-color)]">
                {overduePayments.length + upcomingPayments.length}
              </p>
              <p className="text-xs text-[var(--tg-hint-color)] mt-1">
                {overduePayments.length} kechikkan · {upcomingPayments.length} yaqin
              </p>
            </div>
          </div>

          {/* At-Risk Students List */}
          <div>
            <TgSectionHeader
              title="Statistikasi pastlab ketgan o‘quvchilar ro‘yxati"
              rightAction={
                <span className="text-xs text-[var(--tg-hint-color)]">
                  Me’yor: o‘zlashtirish ≥ {db.reminderSettings.lowMasteryThreshold}%
                </span>
              }
            />
            <TgSection>
              {atRiskStudents.length === 0 ? (
                <div className="p-5 text-center text-sm text-[var(--tg-hint-color)]">
                  Hozircha barcha o‘quvchilarning ko‘rsatkichlari me’yorida.
                </div>
              ) : (
                atRiskStudents.map((row, idx) => (
                  <div
                    key={`${row.group.id}-${row.student.id}`}
                    className={`px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--tg-surface-hover)] tg-transition ${
                      idx < atRiskStudents.length - 1 ? 'tg-row-divider' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenStudent(row)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <TgAvatar name={row.student.fullName} color={row.student.avatarColor} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{row.student.fullName}</p>
                        <p className="text-xs text-[var(--tg-hint-color)] truncate">
                          {row.group.name} · {row.riskReasons.join(' · ')}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onSendReminder({
                            mode: 'at_risk_single',
                            targetUserId: row.student.id,
                            groupId: row.group.id,
                          })
                        }
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--tg-button-color)]/12 text-[var(--tg-link-color)] text-xs font-medium hover:bg-[var(--tg-button-color)]/20 tg-transition whitespace-nowrap"
                      >
                        Eslatma
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenStudent(row)}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--tg-hint-color)]"
                        aria-label="O'quvchi tafsilotlari"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </TgSection>
          </div>

          {/* Groups Summary */}
          <div>
            <TgSectionHeader
              title="Ulangan Telegram guruhlar (Sinflar)"
              rightAction={
                <button
                  type="button"
                  onClick={() => setGroupSheetOpen(true)}
                  className="text-xs font-medium text-[var(--tg-link-color)] hover:underline"
                >
                  + Yangi guruh
                </button>
              }
            />
            <TgSection>
              {db.groups.map((grp, idx) => {
                const teacher = db.users.find((u) => u.id === grp.teacherId);
                const rows = computeGroupStudentAnalytics(db, grp);
                const avgMastery =
                  rows.length > 0
                    ? Math.round(rows.reduce((s, r) => s + r.masteryPercent, 0) / rows.length)
                    : 0;
                const riskCount = rows.filter((r) => r.isAtRisk).length;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => onSelectGroup(grp.id)}
                    className={`w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--tg-surface-hover)] tg-transition ${
                      idx < db.groups.length - 1 ? 'tg-row-divider' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <TgIconTile icon={<Users className="w-4 h-4" />} bgColor="#3390EC" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{grp.name}</p>
                        <p className="text-xs text-[var(--tg-hint-color)] truncate">
                          Ustoz: {teacher?.fullName ?? 'Biriktirilmagan'} · {grp.studentIds.length}{' '}
                          talaba · {grp.telegramHandle}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono-num font-semibold">
                        {avgMastery}% o‘zlashtirish
                      </p>
                      <p className="text-[11px] text-[var(--tg-hint-color)]">
                        {riskCount > 0 ? `${riskCount} ta diqqat talab` : 'Hammasi barqaror'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </TgSection>
          </div>
        </>
      )}

      {/* GROUPS TAB */}
      {activeTab === 'groups' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {db.groups.map((grp) => (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => onSelectGroup(grp.id)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 tg-transition ${
                    selectedGroup?.id === grp.id
                      ? 'bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)]'
                      : 'bg-[var(--tg-section-bg-color)] text-[var(--tg-text-color)] border border-[var(--tg-separator-color)]'
                  }`}
                >
                  {grp.name}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUserSheetOpen(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--tg-section-bg-color)] border border-[var(--tg-separator-color)] text-xs font-medium flex items-center gap-1.5 hover:bg-[var(--tg-surface-hover)] tg-transition whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5 text-[var(--tg-link-color)]" />
                <span>O‘quvchi/Ustoz</span>
              </button>
              <button
                type="button"
                onClick={() => setGroupSheetOpen(true)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-medium flex items-center gap-1.5 hover:opacity-95 tg-transition whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Guruh ochish</span>
              </button>
            </div>
          </div>

          {selectedGroup && (
            <>
              <TgSection className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold">{selectedGroup.name}</h3>
                    </div>
                    <p className="text-xs text-[var(--tg-hint-color)] mt-1">
                      {selectedGroup.subject} · {selectedGroup.schedule} ·{' '}
                      <span className="font-mono-num">{formatUZS(selectedGroup.monthlyFee)}</span>
                    </p>
                    <p className="text-xs text-[var(--tg-hint-color)] mt-0.5">
                      Telegram: {selectedGroup.telegramHandle} (ID:{' '}
                      <span className="font-mono-num">{selectedGroup.telegramChatId}</span>) · Ustoz:{' '}
                      {db.users.find((u) => u.id === selectedGroup.teacherId)?.fullName}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditGroup(selectedGroup.id)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-xs font-medium hover:opacity-90 tg-transition whitespace-nowrap"
                    >
                      Ustoz & Tarkibni tahrirlash
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSendReminder({ mode: 'group_status', groupId: selectedGroup.id })
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-medium flex items-center gap-1.5 hover:opacity-95 tg-transition whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Guruhga eslatma</span>
                    </button>
                  </div>
                </div>
              </TgSection>

              <div>
                <TgSectionHeader
                  title={`Guruh o‘quvchilari va reytingi (${selectedGroupAnalytics.length})`}
                  rightAction={
                    <span className="text-xs text-[var(--tg-hint-color)]">
                      Batafsil profil uchun bosing
                    </span>
                  }
                />
                <TgSection>
                  {selectedGroupAnalytics.map((row, idx) => (
                    <button
                      key={row.student.id}
                      type="button"
                      onClick={() => onOpenStudent(row)}
                      className={`w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--tg-surface-hover)] tg-transition ${
                        idx < selectedGroupAnalytics.length - 1 ? 'tg-row-divider' : ''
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
                            O‘zlashtirish {row.masteryPercent}% · Davomat {row.attendancePercent}% ·{' '}
                            {row.groupPresence === 'left' ? 'Guruhdan chiqqan' : 'Guruhda faol'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <p className="text-sm font-bold font-mono-num">{row.totalPoints} ball</p>
                          {row.isAtRisk && (
                            <p className="text-[11px] font-medium text-[var(--tg-destructive-text-color)]">
                              Past ko‘rsatkich
                            </p>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--tg-hint-color)]" />
                      </div>
                    </button>
                  ))}
                </TgSection>
              </div>
            </>
          )}
        </>
      )}

      {/* CHALLENGES TAB */}
      {activeTab === 'challenges' && (
        <>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Konkurslar va Chelenjlar</h2>
              <p className="text-xs text-[var(--tg-hint-color)]">
                Kurator e’lon qiladi, guruhda o‘qituvchi g‘oliblarni aniqlaydi
              </p>
            </div>
            <button
              type="button"
              onClick={() => setChallengeSheetOpen(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Konkurs e’lon qilish</span>
            </button>
          </div>

          <div className="space-y-3">
            {db.challenges.map((ch) => (
              <TgSection key={ch.id} className="overflow-hidden">
                {ch.bannerUrl && (
                  <img
                    src={ch.bannerUrl}
                    alt={ch.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-40 object-cover border-b border-[var(--tg-separator-color)]"
                  />
                )}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[var(--tg-link-color)] font-medium">
                        {ch.type === 'konkurs' ? 'Konkurs' : 'Chelenj'} · +{ch.bonusPoints} ball ·{' '}
                        {ch.maxWinners} nafargacha g‘olib
                      </p>
                      <h3 className="text-base font-bold mt-0.5">{ch.title}</h3>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        ch.status === 'active'
                          ? 'text-[var(--tg-success-color)]'
                          : 'text-[var(--tg-hint-color)]'
                      }`}
                    >
                      {ch.status === 'active' ? 'Faol' : 'Yakunlangan'}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--tg-text-color)]">{ch.description}</p>
                  <p className="text-xs text-[var(--tg-hint-color)]">
                    Shartlar: {ch.rules} · Muddat: {formatShortDate(ch.deadline)}
                  </p>
                  <div className="pt-2 border-t border-[var(--tg-separator-color)] space-y-1.5">
                    {ch.groupIds.map((gid) => {
                      const grp = db.groups.find((g) => g.id === gid);
                      const teacher = db.users.find((u) => u.id === grp?.teacherId);
                      const winners = ch.winnersByGroup[gid] ?? [];
                      return (
                        <div
                          key={gid}
                          className="flex items-center justify-between text-xs text-[var(--tg-hint-color)]"
                        >
                          <span>
                            {grp?.name} (Ustoz: {teacher?.fullName})
                          </span>
                          <span className="font-medium text-[var(--tg-text-color)]">
                            {winners.length > 0
                              ? `G‘oliblar: ${winners
                                  .map(
                                    (w) =>
                                      db.users.find((u) => u.id === w.studentId)?.fullName ?? ''
                                  )
                                  .join(', ')}`
                              : `${
                                  ch.entries.filter((e) => e.groupId === gid).length
                                } ishtirokchi kutilmoqda`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </TgSection>
            ))}
          </div>
        </>
      )}

      {/* PAYMENTS TAB */}
      {activeTab === 'payments' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--tg-section-bg-color)] border border-[var(--tg-separator-color)]">
              {(
                [
                  ['all', 'Barchasi'],
                  ['overdue', 'Kechikkan'],
                  ['upcoming', 'Yaqinlashmoqda'],
                  ['paid', "To'langan"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPaymentFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap tg-transition ${
                    paymentFilter === key
                      ? 'bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)]'
                      : 'text-[var(--tg-hint-color)] hover:text-[var(--tg-text-color)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openSettingsSheet}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--tg-section-bg-color)] border border-[var(--tg-separator-color)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Settings2 className="w-3.5 h-3.5 text-[var(--tg-link-color)]" />
                <span>Eslatma sozlamalari</span>
              </button>
              <button
                type="button"
                onClick={() => onSendReminder({ mode: 'payment_batch' })}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Barchaga to‘lov eslatmasi</span>
              </button>
            </div>
          </div>

          <TgSection>
            {filteredPayments.map((pay, idx) => {
              const student = db.users.find((u) => u.id === pay.studentId);
              const group = db.groups.find((g) => g.id === pay.groupId);
              return (
                <div
                  key={pay.id}
                  className={`px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    idx < filteredPayments.length - 1 ? 'tg-row-divider' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {student && (
                      <TgAvatar name={student.fullName} color={student.avatarColor} size="sm" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {student?.fullName} ·{' '}
                        <span className="font-mono-num">{formatUZS(pay.amount)}</span>
                      </p>
                      <p className="text-xs text-[var(--tg-hint-color)] truncate">
                        {group?.name} · Muddat: {formatShortDate(pay.dueDate)}
                        {pay.lastRemindedAt
                          ? ` · Eslatilgan: ${formatTimeAgo(pay.lastRemindedAt)}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {pay.status === 'paid' ? (
                      <span className="text-xs font-semibold text-[var(--tg-success-color)] flex items-center gap-1 px-2">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        To‘langan
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onSendReminder({
                              mode: 'payment_single',
                              targetUserId: pay.studentId,
                              groupId: pay.groupId,
                            })
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--tg-secondary-bg-color)] text-xs font-medium text-[var(--tg-link-color)] whitespace-nowrap"
                        >
                          Eslatish
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdatePayment(pay.id, 'paid')}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-medium whitespace-nowrap"
                        >
                          To‘landi
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </TgSection>
        </>
      )}

      {/* REMINDERS TAB */}
      {activeTab === 'reminders' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">Doimiy Telegram bot eslatmalari</h2>
              <p className="text-xs text-[var(--tg-hint-color)]">
                O‘quvchilar va o‘qituvchilarga yuborilgan avtomatik va qo‘lda bildirishnomalar
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openSettingsSheet}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--tg-section-bg-color)] border border-[var(--tg-separator-color)] text-xs font-medium whitespace-nowrap"
              >
                Qoidalarni sozlash
              </button>
              <button
                type="button"
                onClick={() => onSendReminder({ mode: 'teacher_pending' })}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Ustozlarga eslatma</span>
              </button>
            </div>
          </div>

          <TgSection>
            {db.botNotifications.map((note, idx) => (
              <div
                key={note.id}
                className={`px-3.5 py-3 flex items-start gap-3 ${
                  idx < db.botNotifications.length - 1 ? 'tg-row-divider' : ''
                }`}
              >
                <TgIconTile
                  icon={
                    note.category === 'payment' ? (
                      <CreditCard className="w-4 h-4" />
                    ) : note.category === 'challenge' ? (
                      <Trophy className="w-4 h-4" />
                    ) : note.category === 'at_risk' ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <Bot className="w-4 h-4" />
                    )
                  }
                  bgColor={
                    note.category === 'at_risk'
                      ? '#E53935'
                      : note.category === 'payment'
                        ? '#F59E0B'
                        : '#3390EC'
                  }
                />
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
            ))}
          </TgSection>
        </>
      )}

      {/* CREATE GROUP SHEET */}
      <TgBottomSheet
        open={groupSheetOpen}
        onClose={() => setGroupSheetOpen(false)}
        title="Yangi Telegram guruh (sinf) ochish"
        footer={
          <button
            type="button"
            disabled={submitting || !gName.trim() || !gTeacherId || !/^-100\d{5,}$/.test(gTelegramChatId.trim())}
            onClick={async () => {
              setSubmitting(true);
              try {
                await onCreateGroup({
                  name: gName,
                  subject: gSubject,
                  telegramHandle: gHandle,
                  telegramChatId: gTelegramChatId,
                  teacherId: gTeacherId,
                  studentIds: gStudentIds,
                  schedule: gSchedule,
                  monthlyFee: Number(gFee) || 1_000_000,
                });
                setGName('');
                setGSubject('');
                setGHandle('');
                setGTelegramChatId('');
                setGStudentIds([]);
                setGroupSheetOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Saqlanmoqda...' : 'Guruhni botga ulash'}
          </button>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Guruh nomi
            </label>
            <input
              type="text"
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              placeholder="Masalan: Python Backend #11"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none focus:ring-2 focus:ring-[var(--tg-button-color)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Yo‘nalish / Fan
            </label>
            <input
              type="text"
              value={gSubject}
              onChange={(e) => setGSubject(e.target.value)}
              placeholder="Django, PostgreSQL va API"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none focus:ring-2 focus:ring-[var(--tg-button-color)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Telegram superguruh ID (majburiy)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={gTelegramChatId}
              onChange={(e) => setGTelegramChatId(e.target.value)}
              placeholder="-1001234567890"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            />
            <p className="text-[10px] text-[var(--tg-hint-color)] mt-1">Bot guruhda administrator bo‘lishi shart. Server bot huquqini avtomatik tekshiradi.</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Telegram guruh @handle
              </label>
              <input
                type="text"
                value={gHandle}
                onChange={(e) => setGHandle(e.target.value)}
                placeholder="@kurator_py11"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Oylik to‘lov (so‘m)
              </label>
              <input
                type="number"
                value={gFee}
                onChange={(e) => setGFee(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Dars jadvali
            </label>
            <input
              type="text"
              value={gSchedule}
              onChange={(e) => setGSchedule(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Ustoz tayinlash
            </label>
            <select
              value={gTeacherId}
              onChange={(e) => setGTeacherId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} ({t.specialty || t.username})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              O‘quvchilarni biriktirish
            </label>
            <div className="max-h-36 overflow-y-auto rounded-xl bg-[var(--tg-secondary-bg-color)] divide-y divide-[var(--tg-separator-color)]">
              {students.map((st) => {
                const checked = gStudentIds.includes(st.id);
                return (
                  <label
                    key={st.id}
                    className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer"
                  >
                    <span>
                      {st.fullName} ({st.username})
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setGStudentIds((prev) =>
                          checked ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                        )
                      }
                      className="w-4 h-4 accent-[var(--tg-button-color)]"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </TgBottomSheet>

      {/* EDIT GROUP SHEET */}
      <TgBottomSheet
        open={Boolean(editingGroup)}
        onClose={() => setEditGroupId(null)}
        title={editingGroup ? `${editingGroup.name} tarkibini tahrirlash` : 'Guruhni tahrirlash'}
        footer={
          <button
            type="button"
            disabled={submitting || !editingGroup}
            onClick={async () => {
              if (!editingGroup) return;
              setSubmitting(true);
              try {
                await onUpdateGroup(editingGroup.id, {
                  teacherId: egTeacherId,
                  studentIds: egStudentIds,
                  schedule: egSchedule,
                  monthlyFee: Number(egFee) || editingGroup.monthlyFee,
                });
                setEditGroupId(null);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold"
          >
            {submitting ? 'Saqlanmoqda...' : 'O‘zgarishlarni saqlash'}
          </button>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Mas’ul ustoz
            </label>
            <select
              value={egTeacherId}
              onChange={(e) => setEgTeacherId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Jadval
              </label>
              <input
                type="text"
                value={egSchedule}
                onChange={(e) => setEgSchedule(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Oylik to‘lov
              </label>
              <input
                type="number"
                value={egFee}
                onChange={(e) => setEgFee(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Guruh o‘quvchilari
            </label>
            <div className="max-h-48 overflow-y-auto rounded-xl bg-[var(--tg-secondary-bg-color)] divide-y divide-[var(--tg-separator-color)]">
              {students.map((st) => {
                const checked = egStudentIds.includes(st.id);
                return (
                  <label
                    key={st.id}
                    className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer"
                  >
                    <span>
                      {st.fullName} ({st.username})
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setEgStudentIds((prev) =>
                          checked ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                        )
                      }
                      className="w-4 h-4 accent-[var(--tg-button-color)]"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </TgBottomSheet>

      {/* CREATE USER SHEET */}
      <TgBottomSheet
        open={userSheetOpen}
        onClose={() => setUserSheetOpen(false)}
        title="Yangi foydalanuvchi qo‘shish"
        footer={
          <button
            type="button"
            disabled={submitting || !uName.trim() || !/^\d+$/.test(uTelegramId) || !Number.isSafeInteger(Number(uTelegramId)) || Number(uTelegramId) <= 0}
            onClick={async () => {
              setSubmitting(true);
              try {
                await onCreateUser({
                  fullName: uName,
                  username: uUsername,
                  telegramId: Number(uTelegramId),
                  role: uRole,
                  phone: uPhone,
                  specialty: uRole === 'teacher' ? uSpecialty : undefined,
                  groupId: uRole === 'student' ? uGroupId : undefined,
                });
                setUName('');
                setUUsername('');
                setUTelegramId('');
                setUPhone('');
                setUserSheetOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Qo‘shilmoqda...' : 'Foydalanuvchini saqlash'}
          </button>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--tg-secondary-bg-color)]">
            <button
              type="button"
              onClick={() => setURole('student')}
              className={`py-2 rounded-lg text-xs font-semibold ${
                uRole === 'student'
                  ? 'bg-[var(--tg-section-bg-color)] shadow-sm'
                  : 'text-[var(--tg-hint-color)]'
              }`}
            >
              Talaba (O‘quvchi)
            </button>
            <button
              type="button"
              onClick={() => setURole('teacher')}
              className={`py-2 rounded-lg text-xs font-semibold ${
                uRole === 'teacher'
                  ? 'bg-[var(--tg-section-bg-color)] shadow-sm'
                  : 'text-[var(--tg-hint-color)]'
              }`}
            >
              Ustoz (O‘qituvchi)
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Ism-familiya
            </label>
            <input
              type="text"
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              placeholder="Masalan: Behruzbek Sobirov"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Telegram ID (majburiy)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              value={uTelegramId}
              onChange={(e) => setUTelegramId(e.target.value)}
              placeholder="Masalan: 123456789"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            />
            <p className="text-[10px] text-[var(--tg-hint-color)] mt-1">Foydalanuvchi botga /start, keyin /myid yuborishi kerak — shunda ID olinadi va shaxsiy eslatmalar qabul qilinadi.</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Telegram username
              </label>
              <input
                type="text"
                value={uUsername}
                onChange={(e) => setUUsername(e.target.value)}
                placeholder="@behruz_tg"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Telefon
              </label>
              <input
                type="text"
                value={uPhone}
                onChange={(e) => setUPhone(e.target.value)}
                placeholder="+998 90 ..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
              />
            </div>
          </div>
          {uRole === 'student' ? (
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Guruhga biriktirish
              </label>
              <select
                value={uGroupId}
                onChange={(e) => setUGroupId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
              >
                {db.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Mutaxassislik
              </label>
              <input
                type="text"
                value={uSpecialty}
                onChange={(e) => setUSpecialty(e.target.value)}
                placeholder="Python & Backend"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
              />
            </div>
          )}
        </div>
      </TgBottomSheet>

      {/* CREATE CHALLENGE SHEET */}
      <TgBottomSheet
        open={challengeSheetOpen}
        onClose={() => setChallengeSheetOpen(false)}
        title="Konkurs yoki chelenj e’lon qilish"
        footer={
          <button
            type="button"
            disabled={submitting || !cTitle.trim() || cGroupIds.length === 0}
            onClick={async () => {
              setSubmitting(true);
              try {
                const daysNum = Math.max(1, Number(cDays) || 7);
                await onCreateChallenge({
                  title: cTitle,
                  type: cType,
                  description: cDesc,
                  rules: cRules,
                  bonusPoints: Number(cBonus) || 50,
                  maxWinners: Number(cMaxWinners) || 2,
                  groupIds: cGroupIds,
                  deadline: new Date(Date.now() + daysNum * 86_400_000).toISOString(),
                });
                setCTitle('');
                setCDesc('');
                setChallengeSheetOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Yuborilmoqda...' : 'Guruhlarga e’lon qilish'}
          </button>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--tg-secondary-bg-color)]">
            <button
              type="button"
              onClick={() => setCType('chelenj')}
              className={`py-2 rounded-lg text-xs font-semibold ${
                cType === 'chelenj'
                  ? 'bg-[var(--tg-section-bg-color)] shadow-sm'
                  : 'text-[var(--tg-hint-color)]'
              }`}
            >
              Chelenj
            </button>
            <button
              type="button"
              onClick={() => setCType('konkurs')}
              className={`py-2 rounded-lg text-xs font-semibold ${
                cType === 'konkurs'
                  ? 'bg-[var(--tg-section-bg-color)] shadow-sm'
                  : 'text-[var(--tg-hint-color)]'
              }`}
            >
              Konkurs
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Nomi
            </label>
            <input
              type="text"
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Masalan: Mini-App tezlik marafoni"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Tavsifi
            </label>
            <textarea
              rows={2}
              value={cDesc}
              onChange={(e) => setCDesc(e.target.value)}
              placeholder="Konkurs vazifasi va maqsadi..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none resize-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Shartlar
            </label>
            <input
              type="text"
              value={cRules}
              onChange={(e) => setCRules(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Bonus ball
              </label>
              <input
                type="number"
                value={cBonus}
                onChange={(e) => setCBonus(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                G‘oliblar soni
              </label>
              <input
                type="number"
                value={cMaxWinners}
                onChange={(e) => setCMaxWinners(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Muddat (kun)
              </label>
              <input
                type="number"
                value={cDays}
                onChange={(e) => setCDays(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              Qaysi guruhlarda o‘tkaziladi
            </label>
            <div className="rounded-xl bg-[var(--tg-secondary-bg-color)] divide-y divide-[var(--tg-separator-color)]">
              {db.groups.map((grp) => {
                const checked = cGroupIds.includes(grp.id);
                return (
                  <label
                    key={grp.id}
                    className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer"
                  >
                    <span>{grp.name}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCGroupIds((prev) =>
                          checked ? prev.filter((id) => id !== grp.id) : [...prev, grp.id]
                        )
                      }
                      className="w-4 h-4 accent-[var(--tg-button-color)]"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </TgBottomSheet>

      {/* REMINDER SETTINGS SHEET */}
      <TgBottomSheet
        open={settingsSheetOpen}
        onClose={() => setSettingsSheetOpen(false)}
        title="To‘lov va avtomatik eslatma sozlamalari"
        footer={
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              try {
                const days = rsDaysBefore
                  .split(',')
                  .map((s) => Number(s.trim()))
                  .filter((n) => !Number.isNaN(n) && n >= 0);
                await onSaveReminderSettings({
                  paymentDaysBefore: days.length > 0 ? days : [3, 1, 0],
                  overdueRepeatDays: Number(rsRepeatDays) || 2,
                  paymentTemplate: rsTemplate,
                  lowMasteryThreshold: Number(rsLowMastery) || 60,
                  lowActivityThreshold: Number(rsLowActivity) || 55,
                  autoNotifyTeachersOnPendingGrading: rsAutoTeacher,
                  autoNotifyStudentsOnHomework: rsAutoStudent,
                });
                setSettingsSheetOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[46px] rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-semibold"
          >
            Sozlamalarni saqlash
          </button>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Necha kun oldin eslatish
              </label>
              <input
                type="text"
                value={rsDaysBefore}
                onChange={(e) => setRsDaysBefore(e.target.value)}
                placeholder="3, 1, 0"
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Qarzdorlik takrori (kun)
              </label>
              <input
                type="number"
                value={rsRepeatDays}
                onChange={(e) => setRsRepeatDays(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
              To‘lov eslatmasi matni ({'{ism}'}, {'{guruh}'}, {'{oy}'}, {'{summa}'})
            </label>
            <textarea
              rows={3}
              value={rsTemplate}
              onChange={(e) => setRsTemplate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-xs outline-none resize-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Past o‘zlashtirish chegarasi %
              </label>
              <input
                type="number"
                value={rsLowMastery}
                onChange={(e) => setRsLowMastery(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--tg-hint-color)] mb-1">
                Past faollik chegarasi %
              </label>
              <input
                type="number"
                value={rsLowActivity}
                onChange={(e) => setRsLowActivity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-sm font-mono-num outline-none"
              />
            </div>
          </div>
          <label className="flex items-center justify-between py-2 text-xs cursor-pointer">
            <span>Yangi vazifa yuklanganda o‘quvchilarga bot eslatmasi</span>
            <input
              type="checkbox"
              checked={rsAutoStudent}
              onChange={(e) => setRsAutoStudent(e.target.checked)}
              className="w-4 h-4 accent-[var(--tg-button-color)]"
            />
          </label>
          <label className="flex items-center justify-between py-2 text-xs cursor-pointer">
            <span>Javob topshirilganda ustozga bot eslatmasi</span>
            <input
              type="checkbox"
              checked={rsAutoTeacher}
              onChange={(e) => setRsAutoTeacher(e.target.checked)}
              className="w-4 h-4 accent-[var(--tg-button-color)]"
            />
          </label>
        </div>
      </TgBottomSheet>
    </div>
  );
}
