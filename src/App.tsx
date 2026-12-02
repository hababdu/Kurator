import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  LayoutDashboard,
  Moon,
  Sun,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { AdminDashboard, type AdminTab } from './components/AdminDashboard.tsx';
import { StudentDetailSheet } from './components/StudentDetailSheet.tsx';
import { StudentWorkspace, type StudentTab } from './components/StudentWorkspace.tsx';
import { TeacherWorkspace, type TeacherTab } from './components/TeacherWorkspace.tsx';
import { TgAvatar, TgBottomSheet, TgSection } from './components/TelegramUI.tsx';
import type {
  AppDatabase,
  AssignmentContentType,
  AttendanceStatus,
  PaymentStatus,
  StudentGroupAnalytics,
  User,
  UserRole,
} from './types.ts';
import {
  awardChallengeWinnersApi,
  createAssignmentApi,
  createChallengeApi,
  createGroupApi,
  createLessonApi,
  createSession,
  createUserApi,
  fetchAppState,
  gradeSubmissionApi,
  joinChallengeApi,
  saveReminderSettingsApi,
  sendReminderApi,
  recordGroupEventApi,
  submitHomeworkApi,
  updateGroupApi,
  updatePaymentStatusApi,
} from './utils/api.ts';
import { computeGroupStudentAnalytics } from './utils/analytics.ts';
import { getTelegramWebApp, syncTelegramTheme, triggerHaptic } from './utils/telegram.ts';

function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Kurator (Admin)';
    case 'teacher':
      return 'Ustoz';
    case 'student':
      return 'Talaba';
  }
}

export default function App() {
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    const tg = getTelegramWebApp();
    return tg?.colorScheme === 'dark' ? 'dark' : 'light';
  });

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [db, setDb] = useState<AppDatabase | null>(null);

  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [teacherTab, setTeacherTab] = useState<TeacherTab>('lessons');
  const [studentTab, setStudentTab] = useState<StudentTab>('profile');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('g-fe-14');

  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [inspectStudent, setInspectStudent] = useState<StudentGroupAnalytics | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    syncTelegramTheme(themeMode);
  }, [themeMode]);

  const initSession = useCallback(async (userId?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const tg = getTelegramWebApp();
      const session = await createSession(
        !userId && tg?.initData ? { initData: tg.initData } : { userId }
      );
      const state = await fetchAppState();
      setCurrentUser(state.currentUser);
      setDb(state.database);
      if (state.database.groups.length > 0) {
        const defaultGroup =
          session.user.role === 'teacher'
            ? state.database.groups.find((g) => g.teacherId === session.user.id) ??
              state.database.groups[0]
            : state.database.groups[0];
        setSelectedGroupId(defaultGroup.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ilovani yuklashda xatolik yuz berdi');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void initSession();
  }, [initSession]);

  const handleSwitchAccount = async (userId: string) => {
    triggerHaptic('light');
    setAccountSheetOpen(false);
    await initSession(userId);
    showToast('Profil almashtirildi');
  };

  // Sync inspected student when db updates
  const activeInspectedStudent = useMemo(() => {
    if (!inspectStudent || !db) return null;
    const grp = db.groups.find((g) => g.id === inspectStudent.group.id);
    if (!grp) return null;
    return (
      computeGroupStudentAnalytics(db, grp).find(
        (row) => row.student.id === inspectStudent.student.id
      ) ?? inspectStudent
    );
  }, [inspectStudent, db]);

  const navItems = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'admin') {
      return [
        { id: 'overview', label: 'Asosiy', icon: LayoutDashboard },
        { id: 'groups', label: 'Guruhlar', icon: Users },
        { id: 'challenges', label: 'Konkurs', icon: Trophy },
        { id: 'payments', label: 'To‘lov', icon: CreditCard },
        { id: 'reminders', label: 'Bot', icon: Bell },
      ] as const;
    }
    if (currentUser.role === 'teacher') {
      return [
        { id: 'lessons', label: 'Darslar', icon: BookOpen },
        { id: 'assignments', label: 'Vazifalar', icon: ClipboardCheck },
        { id: 'challenges', label: 'Konkurs', icon: Award },
        { id: 'students', label: 'O‘quvchilar', icon: Users },
      ] as const;
    }
    return [
      { id: 'profile', label: 'Profil', icon: UserCheck },
      { id: 'homework', label: 'Vazifalar', icon: ClipboardCheck },
      { id: 'challenges', label: 'Chelenj', icon: Trophy },
      { id: 'notifications', label: 'Xabarlar', icon: Bell },
    ] as const;
  }, [currentUser]);

  const currentTabId =
    currentUser?.role === 'admin'
      ? adminTab
      : currentUser?.role === 'teacher'
        ? teacherTab
        : studentTab;

  const setTabId = (id: string) => {
    triggerHaptic('light');
    if (currentUser?.role === 'admin') setAdminTab(id as AdminTab);
    else if (currentUser?.role === 'teacher') setTeacherTab(id as TeacherTab);
    else setStudentTab(id as StudentTab);
  };

  if (loading && !db) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--tg-secondary-bg-color)] text-[var(--tg-text-color)] p-6">
        <div className="tg-section p-6 max-w-sm w-full text-center space-y-2">
          <div className="w-10 h-10 rounded-full border-2 border-[var(--tg-button-color)] border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-medium">Kurator Assistant yuklanmoqda...</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !db || !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--tg-secondary-bg-color)] text-[var(--tg-text-color)] p-6">
        <div className="tg-section p-6 max-w-sm w-full text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--tg-destructive-text-color)]">
            {errorMsg || 'Ma’lumotlarni yuklab bo‘lmadi'}
          </p>
          <button
            type="button"
            onClick={() => void initSession()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-xs font-semibold"
          >
            Qayta urinish
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--tg-secondary-bg-color)] text-[var(--tg-text-color)] flex flex-col">
      {/* Top Telegram Header Bar (Contract: compact 52px, single-line controls) */}
      <header className="sticky top-0 z-30 h-[54px] bg-[var(--tg-header-bg-color)] backdrop-blur-md border-b border-[var(--tg-separator-color)]">
        <div className="max-w-7xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <span className="text-base font-bold tracking-tight whitespace-nowrap shrink-0">
            Kurator Assistant
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setThemeMode((m) => (m === 'light' ? 'dark' : 'light'));
              }}
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[var(--tg-surface-hover)] text-[var(--tg-hint-color)] tg-transition"
              aria-label="Telegram mavzusini almashtirish"
              title={themeMode === 'light' ? 'Tun rejimi' : 'Kun rejimi'}
            >
              {themeMode === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setAccountSheetOpen(true)}
              className="min-h-[40px] pl-1.5 pr-3 py-1 rounded-full bg-[var(--tg-secondary-bg-color)] border border-[var(--tg-separator-color)] flex items-center gap-2 hover:opacity-90 tg-transition whitespace-nowrap shrink-0"
            >
              <TgAvatar name={currentUser.fullName} color={currentUser.avatarColor} size="sm" />
              <span className="text-xs font-semibold truncate max-w-[120px]">
                {getRoleLabel(currentUser.role)}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[var(--tg-text-color)] text-[var(--tg-bg-color)] text-xs font-medium shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Main Content Layout: Desktop Sidebar + Main Stage | Mobile Single-Column + Bottom Tab Bar */}
      <div className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-4 pt-4 pb-24 lg:pb-8 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-5 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block sticky top-[70px] space-y-4">
          <TgSection className="p-3.5 space-y-3">
            <div className="flex items-center gap-3">
              <TgAvatar name={currentUser.fullName} color={currentUser.avatarColor} />
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{currentUser.fullName}</p>
                <p className="text-xs text-[var(--tg-hint-color)] truncate">
                  {currentUser.username} · {getRoleLabel(currentUser.role)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAccountSheetOpen(true)}
              className="w-full min-h-[38px] rounded-xl bg-[var(--tg-secondary-bg-color)] text-xs font-medium text-[var(--tg-link-color)] hover:opacity-90 tg-transition"
            >
              Rolni / Profilni almashtirish
            </button>
          </TgSection>

          <TgSection className="p-1.5 space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTabId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTabId(item.id)}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium tg-transition ${
                    isActive
                      ? 'bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)]'
                      : 'text-[var(--tg-text-color)] hover:bg-[var(--tg-surface-hover)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </TgSection>
        </aside>

        {/* Active Role Workspace */}
        <main className="min-w-0">
          {currentUser.role === 'admin' && (
            <AdminDashboard
              db={db}
              activeTab={adminTab}
              selectedGroupId={selectedGroupId}
              onSelectGroup={(gid) => {
                setSelectedGroupId(gid);
                if (adminTab === 'overview') setAdminTab('groups');
              }}
              onOpenStudent={(row) => setInspectStudent(row)}
              onCreateGroup={async (payload) => {
                const res = await createGroupApi(payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Yangi Telegram guruh qo‘shildi');
              }}
              onUpdateGroup={async (gid, payload) => {
                const res = await updateGroupApi(gid, payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Guruh ma’lumotlari yangilandi');
              }}
              onCreateUser={async (payload) => {
                const res = await createUserApi(payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast(`${res.user.fullName} ro‘yxatga qo‘shildi`);
              }}
              onCreateChallenge={async (payload) => {
                const res = await createChallengeApi(payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Konkurs barcha tanlangan guruhlarga e’lon qilindi');
              }}
              onUpdatePayment={async (pid, status) => {
                const res = await updatePaymentStatusApi(pid, status);
                setDb(res.database);
                triggerHaptic('success');
                showToast("To'lov holati yangilandi");
              }}
              onSendReminder={async (payload) => {
                const res = await sendReminderApi(payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast(`${res.sentCount} ta Telegram bot eslatmasi yuborildi`);
              }}
              onSaveReminderSettings={async (settings) => {
                const res = await saveReminderSettingsApi(settings);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Eslatma qoidalari saqlandi');
              }}
            />
          )}

          {currentUser.role === 'teacher' && (
            <TeacherWorkspace
              db={db}
              currentUser={currentUser}
              activeTab={teacherTab}
              selectedGroupId={selectedGroupId}
              onSelectGroup={setSelectedGroupId}
              onOpenStudent={(row) => setInspectStudent(row)}
              onCreateLesson={async (payload) => {
                const res = await createLessonApi(payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Dars va davomat saqlandi');
              }}
              onCreateAssignment={async (payload) => {
                const res = await createAssignmentApi(payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Vazifa yuklandi va guruhga yuborildi');
              }}
              onGradeSubmission={async (subId, payload) => {
                const res = await gradeSubmissionApi(subId, payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Baho saqlandi va talabaga yuborildi');
              }}
              onAwardWinners={async (chId, payload) => {
                const res = await awardChallengeWinnersApi(chId, payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast("Konkurs g'oliblariga qo'shimcha ball berildi");
              }}
            />
          )}

          {currentUser.role === 'student' && (
            <StudentWorkspace
              db={db}
              currentUser={currentUser}
              activeTab={studentTab}
              onSubmitHomework={async (payload) => {
                const res = await submitHomeworkApi(payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Vazifa natijasi botga yuklandi');
              }}
              onJoinChallenge={async (chId, payload) => {
                const res = await joinChallengeApi(chId, payload);
                setDb(res.database);
                triggerHaptic('success');
                showToast('Konkursda ishtirokingiz qayd etildi');
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Compact 58px height, within 15% sticky viewport cap) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[58px] bg-[var(--tg-header-bg-color)] backdrop-blur-md border-t border-[var(--tg-separator-color)]"
        aria-label="Asosiy menyu"
      >
        <div
          className="h-full grid items-center"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTabId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTabId(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 tg-transition ${
                  isActive ? 'text-[var(--tg-link-color)]' : 'text-[var(--tg-hint-color)]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium whitespace-nowrap truncate max-w-[72px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Student Detail Inspector Sheet */}
      <StudentDetailSheet
        open={Boolean(activeInspectedStudent)}
        onClose={() => setInspectStudent(null)}
        analytics={activeInspectedStudent}
        db={db}
        canManage={currentUser.role === 'admin' || currentUser.role === 'teacher'}
        onSendReminder={async (mode, studentId, groupId) => {
          const res = await sendReminderApi({ mode, targetUserId: studentId, groupId });
          setDb(res.database);
          triggerHaptic('success');
          showToast('O‘quvchiga Telegram bot eslatmasi yuborildi');
        }}
        onRecordGroupEvent={async (groupId, studentId, type) => {
          const res = await recordGroupEventApi({ groupId, studentId, type });
          setDb(res.database);
          triggerHaptic('success');
          showToast('Guruh faollik jurnali yangilandi');
        }}
        onMarkPaid={async (paymentId) => {
          const res = await updatePaymentStatusApi(paymentId, 'paid');
          setDb(res.database);
          triggerHaptic('success');
          showToast("To'lov tasdiqlandi");
        }}
      />

      {/* Role & Account Switcher Sheet */}
      <TgBottomSheet
        open={accountSheetOpen}
        onClose={() => setAccountSheetOpen(false)}
        title={getTelegramWebApp()?.initData ? "Profil ma’lumotlari" : "Demo profil tanlash"}
      >
        <p className="text-xs text-[var(--tg-hint-color)]">
          {getTelegramWebApp()?.initData ? 'Kirish Telegram akkauntingiz orqali tasdiqlangan.' : 'Lokal demo rejimida rollarni sinash uchun profil tanlang.'}
        </p>
        {getTelegramWebApp()?.initData ? (
          <TgSection className="p-3.5 flex items-center gap-3">
            <TgAvatar name={currentUser.fullName} color={currentUser.avatarColor} />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{currentUser.fullName}</p>
              <p className="text-xs text-[var(--tg-hint-color)]">{getRoleLabel(currentUser.role)} · {currentUser.username}</p>
              <p className="text-[10px] text-[var(--tg-hint-color)] mt-1">Hisob Telegram profilingiz orqali tasdiqlangan.</p>
            </div>
          </TgSection>
        ) : (
          (['admin', 'teacher', 'student'] as const).map((role) => {
            const usersInRole = db.users.filter((u) => u.role === role);
            return (
              <div key={role} className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--tg-section-header-text-color)]">{getRoleLabel(role)}</p>
                <TgSection>
                  {usersInRole.map((u, idx) => {
                    const selected = u.id === currentUser.id;
                    return (
                      <button key={u.id} type="button" onClick={() => void handleSwitchAccount(u.id)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--tg-surface-hover)] tg-transition ${idx < usersInRole.length - 1 ? 'tg-row-divider' : ''}`}>
                        <div className="flex items-center gap-3 min-w-0">
                          <TgAvatar name={u.fullName} color={u.avatarColor} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{u.fullName}</p>
                            <p className="text-xs text-[var(--tg-hint-color)] truncate">{u.username}{u.specialty ? ` · ${u.specialty}` : ''}</p>
                          </div>
                        </div>
                        {selected && <span className="text-xs font-semibold text-[var(--tg-link-color)] shrink-0">Faol</span>}
                      </button>
                    );
                  })}
                </TgSection>
              </div>
            );
          })
        )}
      </TgBottomSheet>
    </div>
  );
}
