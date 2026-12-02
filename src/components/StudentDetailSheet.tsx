import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CreditCard,
  LogIn,
  LogOut,
  MessageSquare,
} from 'lucide-react';
import type { AppDatabase, StudentGroupAnalytics } from '../types.ts';
import { formatShortDate, formatTimeAgo, formatUZS } from '../utils/analytics.ts';
import {
  TgAvatar,
  TgBottomSheet,
  TgSection,
  TgSectionHeader,
  TgTrendBars,
} from './TelegramUI.tsx';

export function StudentDetailSheet({
  open,
  onClose,
  analytics,
  db,
  canManage,
  onSendReminder,
  onRecordGroupEvent,
  onMarkPaid,
}: {
  open: boolean;
  onClose: () => void;
  analytics: StudentGroupAnalytics | null;
  db: AppDatabase;
  canManage: boolean;
  onSendReminder: (mode: 'at_risk_single' | 'payment_single', studentId: string, groupId: string) => Promise<void>;
  onRecordGroupEvent: (groupId: string, studentId: string, type: 'joined' | 'left' | 'chat_active') => Promise<void>;
  onMarkPaid: (paymentId: string) => Promise<void>;
}) {
  const [busyAction, setBusyAction] = useState<string | null>(null);

  if (!analytics) return null;

  const { student, group } = analytics;
  const studentEvents = db.groupEvents
    .filter((e) => e.groupId === group.id && e.studentId === student.id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const groupLessons = db.lessons
    .filter((l) => l.groupId === group.id && l.status === 'completed')
    .sort((a, b) => a.lessonNumber - b.lessonNumber);

  const groupAssignments = db.assignments.filter((a) => a.groupId === group.id);
  const studentSubmissions = db.submissions.filter(
    (s) => s.groupId === group.id && s.studentId === student.id
  );

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <TgBottomSheet
      open={open}
      onClose={onClose}
      title="O‘quvchi profili va statistikasi"
      footer={
        canManage ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction('remind-risk', () =>
                  onSendReminder('at_risk_single', student.id, group.id)
                )
              }
              className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[var(--tg-button-color)] text-[var(--tg-button-text-color)] text-sm font-medium flex items-center justify-center gap-2 hover:opacity-95 tg-transition disabled:opacity-50"
            >
              <Bell className="w-4 h-4" />
              <span className="whitespace-nowrap">
                {busyAction === 'remind-risk' ? 'Yuborilmoqda...' : 'Bot orqali eslatma'}
              </span>
            </button>
            {analytics.latestPayment && analytics.latestPayment.status !== 'paid' && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runAction('pay', () => onMarkPaid(analytics.latestPayment!.id))
                }
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-[var(--tg-text-color)] text-sm font-medium flex items-center justify-center gap-2 hover:opacity-90 tg-transition"
              >
                <CreditCard className="w-4 h-4" />
                <span className="whitespace-nowrap">To‘lovni tasdiqlash</span>
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {/* Profile Identity */}
      <div className="flex items-center gap-3.5">
        <TgAvatar name={student.fullName} color={student.avatarColor} size="lg" />
        <div className="min-w-0 flex-1">
          <h4 className="text-lg font-semibold leading-tight truncate">{student.fullName}</h4>
          <p className="text-xs text-[var(--tg-hint-color)] mt-0.5 truncate">
            {student.username} · {group.name}
          </p>
          <p className="text-xs mt-1 font-medium">
            {analytics.groupPresence === 'active' ? (
              <span className="text-[var(--tg-success-color)]">
                Guruhda faol · #{analytics.rankInGroup}/{analytics.totalInGroup} o‘rin
              </span>
            ) : (
              <span className="text-[var(--tg-destructive-text-color)]">
                Telegram guruhdan chiqib ketgan
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Risk Warning */}
      {analytics.isAtRisk && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[var(--tg-destructive-text-color)] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-[var(--tg-destructive-text-color)]">
              Past ko‘rsatkich qayd etildi
            </p>
            <p className="text-[var(--tg-text-color)]">{analytics.riskReasons.join(' · ')}</p>
          </div>
        </div>
      )}

      {/* 4 Key Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)]">
          <p className="text-[11px] text-[var(--tg-hint-color)]">Jami ball</p>
          <p className="text-lg font-bold font-mono-num mt-0.5">{analytics.totalPoints}</p>
        </div>
        <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)]">
          <p className="text-[11px] text-[var(--tg-hint-color)]">O‘zlashtirish</p>
          <p className="text-lg font-bold font-mono-num mt-0.5">{analytics.masteryPercent}%</p>
        </div>
        <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)]">
          <p className="text-[11px] text-[var(--tg-hint-color)]">Davomat</p>
          <p className="text-lg font-bold font-mono-num mt-0.5">{analytics.attendancePercent}%</p>
        </div>
        <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)]">
          <p className="text-[11px] text-[var(--tg-hint-color)]">Faollik</p>
          <p className="text-lg font-bold font-mono-num mt-0.5">{analytics.activityPercent}%</p>
        </div>
      </div>

      {/* Lesson Trend Chart */}
      <div>
        <TgSectionHeader title="Darslar bo‘yicha faollik dinamikasi" />
        <div className="p-3 rounded-xl bg-[var(--tg-secondary-bg-color)]/60 border border-[var(--tg-separator-color)]">
          <TgTrendBars
            values={analytics.trendPoints}
            labels={groupLessons.map((l) => `${l.lessonNumber}-dars`)}
          />
        </div>
      </div>

      {/* Telegram Group Presence Controls */}
      {canManage && (
        <div>
          <TgSectionHeader title="Telegram guruh holatini qayd etish" />
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction('ev-active', () => onRecordGroupEvent(group.id, student.id, 'chat_active'))
              }
              className="min-h-[42px] px-2.5 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-xs font-medium flex items-center justify-center gap-1.5 hover:opacity-85 tg-transition"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[var(--tg-link-color)]" />
              <span>Faol (+ball)</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction('ev-join', () => onRecordGroupEvent(group.id, student.id, 'joined'))
              }
              className="min-h-[42px] px-2.5 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-xs font-medium flex items-center justify-center gap-1.5 hover:opacity-85 tg-transition"
            >
              <LogIn className="w-3.5 h-3.5 text-[var(--tg-success-color)]" />
              <span>Guruhga kirdi</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction('ev-left', () => onRecordGroupEvent(group.id, student.id, 'left'))
              }
              className="min-h-[42px] px-2.5 py-2 rounded-xl bg-[var(--tg-secondary-bg-color)] text-xs font-medium flex items-center justify-center gap-1.5 hover:opacity-85 tg-transition"
            >
              <LogOut className="w-3.5 h-3.5 text-[var(--tg-destructive-text-color)]" />
              <span>Chiqib ketdi</span>
            </button>
          </div>
        </div>
      )}

      {/* Assignments & Grades */}
      <div>
        <TgSectionHeader
          title={`Vazifalar va baholar (${analytics.submittedAssignmentsCount}/${analytics.totalAssignmentsCount})`}
        />
        <TgSection>
          {groupAssignments.length === 0 ? (
            <p className="p-3.5 text-xs text-[var(--tg-hint-color)]">Hali vazifalar yo‘q</p>
          ) : (
            groupAssignments.map((assignment, idx) => {
              const sub = studentSubmissions.find((s) => s.assignmentId === assignment.id);
              const lesson = db.lessons.find((l) => l.id === assignment.lessonId);
              return (
                <div
                  key={assignment.id}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                    idx < groupAssignments.length - 1 ? 'tg-row-divider' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{assignment.title}</p>
                    <p className="text-xs text-[var(--tg-hint-color)] truncate">
                      {lesson ? `${lesson.lessonNumber}-dars` : 'Dars'} · Muddat:{' '}
                      {formatShortDate(assignment.deadline)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono-num text-xs font-semibold">
                    {sub?.status === 'graded' ? (
                      <span className="text-[var(--tg-success-color)]">
                        {sub.score}/{assignment.maxPoints}
                      </span>
                    ) : sub ? (
                      <span className="text-[var(--tg-warning-color)]">Kutilmoqda</span>
                    ) : (
                      <span className="text-[var(--tg-destructive-text-color)]">Topshirilmagan</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </TgSection>
      </div>

      {/* Payment Summary */}
      {analytics.latestPayment && (
        <div>
          <TgSectionHeader title="To‘lov holati" />
          <TgSection>
            <div className="px-3.5 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">
                  {analytics.latestPayment.monthLabel} oyi ·{' '}
                  <span className="font-mono-num">{formatUZS(analytics.latestPayment.amount)}</span>
                </p>
                <p className="text-xs text-[var(--tg-hint-color)]">
                  Muddat: {formatShortDate(analytics.latestPayment.dueDate)}
                </p>
              </div>
              <span
                className={`text-xs font-semibold flex items-center gap-1 ${
                  analytics.latestPayment.status === 'paid'
                    ? 'text-[var(--tg-success-color)]'
                    : analytics.latestPayment.status === 'upcoming'
                      ? 'text-[var(--tg-warning-color)]'
                      : 'text-[var(--tg-destructive-text-color)]'
                }`}
              >
                {analytics.latestPayment.status === 'paid' && <CheckCircle2 className="w-3.5 h-3.5" />}
                {analytics.latestPayment.status === 'paid'
                  ? "To'langan"
                  : analytics.latestPayment.status === 'upcoming'
                    ? 'Yaqinlashmoqda'
                    : 'Kechikkan'}
              </span>
            </div>
          </TgSection>
        </div>
      )}

      {/* Telegram Group Entry/Exit & Activity History */}
      <div>
        <TgSectionHeader title="Guruhdagi kirish/chiqish va faollik tarixi" />
        <TgSection>
          {studentEvents.length === 0 ? (
            <p className="p-3.5 text-xs text-[var(--tg-hint-color)]">Hozircha voqealar yo‘q</p>
          ) : (
            studentEvents.slice(0, 8).map((ev, idx) => (
              <div
                key={ev.id}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                  idx < Math.min(studentEvents.length, 8) - 1 ? 'tg-row-divider' : ''
                }`}
              >
                <p className="text-xs text-[var(--tg-text-color)]">{ev.description}</p>
                <span className="text-[11px] text-[var(--tg-hint-color)] whitespace-nowrap shrink-0">
                  {formatTimeAgo(ev.timestamp)}
                </span>
              </div>
            ))
          )}
        </TgSection>
      </div>
    </TgBottomSheet>
  );
}
