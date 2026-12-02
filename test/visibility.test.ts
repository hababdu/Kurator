import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleDatabase } from '../server/visibility.ts';
import type { AppDatabase, User } from '../src/types.ts';

const users: User[] = [
  { id: 'admin', telegramId: 1, username: '@admin', fullName: 'Admin', role: 'admin', avatarColor: '#000', createdAt: '' },
  { id: 'teacher-1', telegramId: 2, username: '@teacher1', fullName: 'Teacher One', role: 'teacher', phone: '111', avatarColor: '#000', createdAt: '' },
  { id: 'teacher-2', telegramId: 3, username: '@teacher2', fullName: 'Teacher Two', role: 'teacher', avatarColor: '#000', createdAt: '' },
  { id: 'student-1', telegramId: 4, username: '@student1', fullName: 'Student One', role: 'student', phone: '222', avatarColor: '#000', createdAt: '' },
  { id: 'student-2', telegramId: 5, username: '@student2', fullName: 'Student Two', role: 'student', phone: '333', avatarColor: '#000', createdAt: '' },
  { id: 'student-3', telegramId: 6, username: '@student3', fullName: 'Student Three', role: 'student', avatarColor: '#000', createdAt: '' },
];
const db = {
  users,
  groups: [
    { id: 'g1', name: 'Group 1', subject: 'Math', telegramChatId: '-1001', telegramHandle: '@g1', botConnected: true, teacherId: 'teacher-1', studentIds: ['student-1', 'student-2'], schedule: '', monthlyFee: 1, createdAt: '' },
    { id: 'g2', name: 'Group 2', subject: 'English', telegramChatId: '-1002', telegramHandle: '@g2', botConnected: true, teacherId: 'teacher-2', studentIds: ['student-3'], schedule: '', monthlyFee: 1, createdAt: '' },
  ],
  lessons: [{ id: 'l1', groupId: 'g1', lessonNumber: 1, title: 'Lesson', topicSummary: '', heldAt: '', status: 'completed', attendance: {} }],
  assignments: [{ id: 'a1', groupId: 'g1', lessonId: 'l1', teacherId: 'teacher-1', title: 'Task', description: '', contentType: 'matn', maxPoints: 100, deadline: '', createdAt: '' }],
  submissions: [
    { id: 'sub1', assignmentId: 'a1', groupId: 'g1', studentId: 'student-1', contentType: 'matn', textAnswer: 'private own answer', submittedAt: '', status: 'graded', score: 90, teacherFeedback: 'private feedback' },
    { id: 'sub2', assignmentId: 'a1', groupId: 'g1', studentId: 'student-2', contentType: 'matn', textAnswer: 'secret peer answer', submittedAt: '', status: 'graded', score: 80, teacherFeedback: 'secret feedback' },
  ],
  challenges: [{ id: 'c1', title: 'Challenge', type: 'konkurs', description: '', rules: '', bonusPoints: 10, maxWinners: 1, groupIds: ['g1', 'g2'], deadline: '', status: 'active', createdBy: 'admin', createdAt: '', entries: [{ id: 'e1', groupId: 'g1', studentId: 'student-1', note: '', submittedAt: '' }, { id: 'e2', groupId: 'g2', studentId: 'student-3', note: '', submittedAt: '' }], winnersByGroup: { g1: [], g2: [] } }],
  groupEvents: [{ id: 'ev1', groupId: 'g1', studentId: 'student-1', type: 'joined', description: '', timestamp: '' }, { id: 'ev2', groupId: 'g1', studentId: 'student-2', type: 'joined', description: '', timestamp: '' }],
  payments: [{ id: 'p1', studentId: 'student-1', groupId: 'g1', monthLabel: '2026-12', amount: 100, dueDate: '', status: 'upcoming' }, { id: 'p2', studentId: 'student-2', groupId: 'g1', monthLabel: '2026-12', amount: 100, dueDate: '', status: 'upcoming' }],
  reminderSettings: { paymentDaysBefore: [3, 1, 0], overdueRepeatDays: 2, paymentTemplate: 'template', lessonReminderMinutesBefore: 60, lowActivityThreshold: 50, lowMasteryThreshold: 50, autoNotifyTeachersOnPendingGrading: true, autoNotifyStudentsOnHomework: true },
  botNotifications: [],
} as AppDatabase;

test('admin receives complete state', () => {
  const result = visibleDatabase(users[0], db);
  assert.equal(result.groups.length, 2);
  assert.equal(result.payments.length, 2);
  assert.equal(result.submissions[1].textAnswer, 'secret peer answer');
});

test('teacher receives only assigned groups and their work', () => {
  const result = visibleDatabase(users[1], db);
  assert.deepEqual(result.groups.map((group) => group.id), ['g1']);
  assert.equal(result.submissions.length, 2);
  assert.equal(result.submissions[1].textAnswer, 'secret peer answer');
  assert.equal(result.payments.length, 0);
  assert.equal(result.users.find((user) => user.id === 'student-2')?.telegramId, 0);
});

test('student receives only own payments and no classmates private submission data', () => {
  const result = visibleDatabase(users[3], db);
  assert.deepEqual(result.groups.map((group) => group.id), ['g1']);
  assert.equal(result.payments.length, 1);
  assert.equal(result.payments[0].studentId, 'student-1');
  assert.equal(result.submissions.find((item) => item.id === 'sub1')?.textAnswer, 'private own answer');
  const peer = result.submissions.find((item) => item.id === 'sub2');
  assert.equal(peer?.textAnswer, '');
  assert.equal(peer?.teacherFeedback, undefined);
  assert.equal(result.users.find((user) => user.id === 'student-2')?.telegramId, 0);
  assert.equal(result.users.find((user) => user.id === 'student-2')?.phone, undefined);
  assert.equal(result.challenges[0].groupIds.length, 1);
  assert.equal(result.challenges[0].entries.length, 1);
});
