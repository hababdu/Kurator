export type UserRole = 'admin' | 'teacher' | 'student';

export type AssignmentContentType = 'matn' | 'rasm' | 'video' | 'fayl';

export type AttendanceStatus = 'present' | 'late' | 'absent';

export type PaymentStatus = 'paid' | 'upcoming' | 'overdue';

export type GroupEventType =
  | 'joined'
  | 'left'
  | 'lesson_attended'
  | 'lesson_missed'
  | 'chat_active'
  | 'assignment_submitted';

export interface User {
  id: string;
  telegramId: number;
  username: string;
  fullName: string;
  role: UserRole;
  phone?: string;
  avatarColor: string;
  specialty?: string;
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  subject: string;
  telegramChatId: string;
  telegramHandle: string;
  botConnected: boolean;
  teacherId: string;
  studentIds: string[];
  schedule: string;
  monthlyFee: number;
  createdAt: string;
}

export interface LessonAttendance {
  status: AttendanceStatus;
  activityScore: number; // 0-100
}

export interface Lesson {
  id: string;
  groupId: string;
  lessonNumber: number;
  title: string;
  topicSummary: string;
  heldAt: string;
  status: 'scheduled' | 'completed';
  attendance: Record<string, LessonAttendance>;
}

export interface Assignment {
  id: string;
  groupId: string;
  lessonId: string;
  teacherId: string;
  title: string;
  description: string;
  contentType: AssignmentContentType;
  attachmentUrl?: string;
  attachmentName?: string;
  maxPoints: number;
  deadline: string;
  createdAt: string;
}

export interface Submission {
  id: string;
  assignmentId: string;
  groupId: string;
  studentId: string;
  contentType: AssignmentContentType;
  textAnswer: string;
  attachmentUrl?: string;
  attachmentName?: string;
  submittedAt: string;
  status: 'pending' | 'graded';
  score?: number;
  teacherFeedback?: string;
  gradedAt?: string;
  gradedBy?: string;
}

export interface ChallengeEntry {
  id: string;
  groupId: string;
  studentId: string;
  note: string;
  submittedAt: string;
}

export interface ChallengeWinner {
  studentId: string;
  awardedPoints: number;
  place: number;
  awardedBy: string;
  awardedAt: string;
}

export interface Challenge {
  id: string;
  title: string;
  type: 'konkurs' | 'chelenj';
  description: string;
  rules: string;
  bonusPoints: number;
  maxWinners: number;
  groupIds: string[];
  bannerUrl?: string;
  deadline: string;
  status: 'active' | 'completed';
  createdBy: string;
  createdAt: string;
  entries: ChallengeEntry[];
  winnersByGroup: Record<string, ChallengeWinner[]>;
}

export interface GroupEvent {
  id: string;
  groupId: string;
  studentId: string;
  type: GroupEventType;
  description: string;
  deltaActivity?: number;
  timestamp: string;
}

export interface PaymentRecord {
  id: string;
  studentId: string;
  groupId: string;
  monthLabel: string;
  amount: number;
  dueDate: string;
  status: PaymentStatus;
  paidAt?: string;
  lastRemindedAt?: string;
}

export interface ReminderSettings {
  paymentDaysBefore: number[];
  overdueRepeatDays: number;
  paymentTemplate: string;
  lessonReminderMinutesBefore: number;
  lowActivityThreshold: number;
  lowMasteryThreshold: number;
  autoNotifyTeachersOnPendingGrading: boolean;
  autoNotifyStudentsOnHomework: boolean;
}

export interface BotNotification {
  id: string;
  targetRole: 'student' | 'teacher' | 'group';
  targetUserId?: string;
  groupId?: string;
  category: 'payment' | 'homework' | 'lesson' | 'challenge' | 'attendance' | 'at_risk';
  title: string;
  message: string;
  deliveredToTelegram: boolean;
  createdAt: string;
}

export interface AppDatabase {
  users: User[];
  groups: Group[];
  lessons: Lesson[];
  assignments: Assignment[];
  submissions: Submission[];
  challenges: Challenge[];
  groupEvents: GroupEvent[];
  payments: PaymentRecord[];
  reminderSettings: ReminderSettings;
  botNotifications: BotNotification[];
}

export interface StudentGroupAnalytics {
  student: User;
  group: Group;
  homeworkPoints: number;
  challengeBonusPoints: number;
  attendanceBonusPoints: number;
  totalPoints: number;
  masteryPercent: number;
  attendancePercent: number;
  activityPercent: number;
  completedLessonsCount: number;
  attendedLessonsCount: number;
  submittedAssignmentsCount: number;
  totalAssignmentsCount: number;
  groupPresence: 'active' | 'left';
  rankInGroup: number;
  totalInGroup: number;
  isAtRisk: boolean;
  riskReasons: string[];
  paymentStatus: PaymentStatus;
  latestPayment?: PaymentRecord;
  trendPoints: number[];
}
