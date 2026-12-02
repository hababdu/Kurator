import type {
  AppDatabase,
  AssignmentContentType,
  AttendanceStatus,
  PaymentStatus,
  ReminderSettings,
  User,
  UserRole,
} from '../types.ts';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Server bilan bog‘lanishda xatolik');
  }
  return data;
}

export async function createSession(payload: { initData?: string; userId?: string }): Promise<{
  token: string;
  user: User;
  telegramBotConfigured: boolean;
}> {
  const res = await apiRequest<{
    token: string;
    user: User;
    telegramBotConfigured: boolean;
  }>('/api/auth/session', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(res.token);
  return res;
}

export async function fetchAppState(): Promise<{
  currentUser: User;
  telegramBotConfigured: boolean;
  database: AppDatabase;
}> {
  return apiRequest('/api/state');
}

export async function createGroupApi(payload: {
  name: string;
  subject: string;
  telegramHandle: string;
  telegramChatId: string;
  teacherId: string;
  studentIds: string[];
  schedule: string;
  monthlyFee: number;
}): Promise<{ database: AppDatabase }> {
  return apiRequest('/api/groups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateGroupApi(
  groupId: string,
  payload: {
    teacherId?: string;
    studentIds?: string[];
    schedule?: string;
    monthlyFee?: number;
    botConnected?: boolean;
    name?: string;
    subject?: string;
  }
): Promise<{ database: AppDatabase }> {
  return apiRequest(`/api/groups/${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function createUserApi(payload: {
  fullName: string;
  username: string;
  telegramId: number;
  role: UserRole;
  phone?: string;
  specialty?: string;
  groupId?: string;
}): Promise<{ user: User; database: AppDatabase }> {
  return apiRequest('/api/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createLessonApi(payload: {
  groupId: string;
  title: string;
  topicSummary: string;
  attendance: Record<string, { status: AttendanceStatus; activityScore: number }>;
}): Promise<{ database: AppDatabase }> {
  return apiRequest('/api/lessons', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createAssignmentApi(payload: {
  groupId: string;
  lessonId: string;
  title: string;
  description: string;
  contentType: AssignmentContentType;
  attachmentUrl?: string;
  attachmentName?: string;
  maxPoints: number;
  deadline: string;
}): Promise<{ database: AppDatabase }> {
  return apiRequest('/api/assignments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitHomeworkApi(payload: {
  assignmentId: string;
  contentType: AssignmentContentType;
  textAnswer: string;
  attachmentUrl?: string;
  attachmentName?: string;
}): Promise<{ database: AppDatabase }> {
  return apiRequest('/api/submissions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function gradeSubmissionApi(
  submissionId: string,
  payload: { score: number; teacherFeedback: string }
): Promise<{ database: AppDatabase }> {
  return apiRequest(`/api/submissions/${encodeURIComponent(submissionId)}/grade`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createChallengeApi(payload: {
  title: string;
  type: 'konkurs' | 'chelenj';
  description: string;
  rules: string;
  bonusPoints: number;
  maxWinners: number;
  groupIds: string[];
  deadline: string;
  bannerUrl?: string;
}): Promise<{ database: AppDatabase }> {
  return apiRequest('/api/challenges', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function joinChallengeApi(
  challengeId: string,
  payload: { groupId: string; note: string }
): Promise<{ database: AppDatabase }> {
  return apiRequest(`/api/challenges/${encodeURIComponent(challengeId)}/entries`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function awardChallengeWinnersApi(
  challengeId: string,
  payload: { groupId: string; winnerStudentIds: string[] }
): Promise<{ database: AppDatabase }> {
  return apiRequest(`/api/challenges/${encodeURIComponent(challengeId)}/winners`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function recordGroupEventApi(payload: {
  groupId: string;
  studentId: string;
  type: 'joined' | 'left' | 'chat_active';
  description?: string;
}): Promise<{ database: AppDatabase }> {
  return apiRequest('/api/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updatePaymentStatusApi(
  paymentId: string,
  status: PaymentStatus
): Promise<{ database: AppDatabase }> {
  return apiRequest(`/api/payments/${encodeURIComponent(paymentId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function saveReminderSettingsApi(
  settings: Partial<ReminderSettings>
): Promise<{ database: AppDatabase }> {
  return apiRequest('/api/reminders/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function sendReminderApi(payload: {
  mode: 'payment_single' | 'payment_batch' | 'at_risk_single' | 'teacher_pending' | 'group_status';
  targetUserId?: string;
  groupId?: string;
  customMessage?: string;
}): Promise<{ sentCount: number; database: AppDatabase }> {
  return apiRequest('/api/reminders/send', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
