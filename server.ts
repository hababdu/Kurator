import crypto from 'crypto';
import dotenv from 'dotenv';
import 'express-async-errors';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { checkDatabaseConnection, closeDatabase, initializeDatabase, loadDatabase, saveDatabase } from './server/store.ts';
import { signSessionToken, verifySessionToken, verifyTelegramInitData } from './server/security.ts';
import { visibleDatabase } from './server/visibility.ts';
import type {
  AssignmentContentType,
  AttendanceStatus,
  BotNotification,
  PaymentStatus,
  User,
  UserRole,
} from './src/types.ts';
import { computeAllStudentAnalytics, formatUZS } from './src/utils/analytics.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DEV_AUTH_ENABLED = process.env.DEV_AUTH_ENABLED === 'true' && process.env.NODE_ENV !== 'production';
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const TELEGRAM_WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || '';
const authAttempts = new Map<string, { count: number; resetAt: number }>();

interface AuthenticatedRequest extends Request {
  authUser?: User;
}

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function signToken(userId: string): string {
  return signSessionToken(userId, SESSION_SECRET);
}

function verifyToken(token: string): string | null {
  return verifySessionToken(token, SESSION_SECRET);
}

function isSafeAttachmentUrl(url?: string): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (trimmed.length > 3_500_000) return false;
  if (trimmed.startsWith('/src/assets/images/')) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (
    /^data:(image\/(png|jpeg|jpg|webp|gif)|video\/(mp4|webm)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
}

async function verifyTelegramGroup(chatId: string): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN || !/^-100\d{5,}$/.test(chatId)) return false;
  try {
    const base = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;
    const meResponse = await fetch(`${base}/getMe`, { signal: AbortSignal.timeout(8000) });
    if (!meResponse.ok) return false;
    const me = await meResponse.json() as { ok?: boolean; result?: { id?: number } };
    if (!me.ok || !me.result?.id) return false;
    const memberResponse = await fetch(`${base}/getChatMember?chat_id=${encodeURIComponent(chatId)}&user_id=${me.result.id}`, { signal: AbortSignal.timeout(8000) });
    if (!memberResponse.ok) return false;
    const member = await memberResponse.json() as { ok?: boolean; result?: { status?: string } };
    return Boolean(member.ok && (member.result?.status === 'administrator' || member.result?.status === 'creator'));
  } catch {
    return false;
  }
}

async function dispatchTelegramMessage(chatId: string | number, text: string, replyMarkup?: Record<string, unknown>): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      signal: AbortSignal.timeout(10000),
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 4000),
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    if (!res.ok) return false;
    const result = await res.json() as { ok?: boolean };
    return result.ok === true;
  } catch {
    return false;
  }
}

async function configureTelegramWebhook(): Promise<void> {
  const appUrl = process.env.APP_URL;
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_WEBHOOK_SECRET || !appUrl) return;
  try {
    const parsed = new URL(appUrl);
    if (parsed.protocol !== 'https:') throw new Error('APP_URL HTTPS bo‘lishi kerak');
    const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        url: `${parsed.origin}/api/telegram/webhook`,
        secret_token: TELEGRAM_WEBHOOK_SECRET,
        allowed_updates: ['message', 'chat_member'],
      }),
    });
    const result = await response.json() as { ok?: boolean; description?: string };
    if (!response.ok || !result.ok) throw new Error(result.description || `HTTP ${response.status}`);
    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setMyCommands`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ commands: [
        { command: 'start', description: 'Kurator Assistant Mini Appni ochish' },
        { command: 'myid', description: 'Telegram ID raqamingizni olish' },
        { command: 'groupid', description: 'Telegram guruh ID sini olish' },
        { command: 'help', description: 'Bot buyruqlari' },
      ] }),
    });
    console.log('Telegram webhook va bot buyruqlari avtomatik sozlandi.');
  } catch (error) {
    console.error('Telegram webhook sozlanmadi:', error instanceof Error ? error.message : error);
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessiya tokeni topilmadi' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const userId = verifyToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Yaroqsiz yoki eskirgan sessiya' });
    return;
  }
  const db = loadDatabase();
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    res.status(401).json({ error: 'Foydalanuvchi topilmadi' });
    return;
  }
  req.authUser = user;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Bu amal uchun ruxsat mavjud emas' });
      return;
    }
    next();
  };
}

async function processScheduledPaymentReminders(): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN) return;
  const db = loadDatabase();
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dayMs = 86_400_000;
  const notifications: BotNotification[] = [];
  let changed = false;

  for (const payment of db.payments) {
    if (payment.status === 'paid') continue;
    const student = db.users.find((user) => user.id === payment.studentId);
    const group = db.groups.find((item) => item.id === payment.groupId);
    if (!student || !group) continue;
    const dueDate = new Date(payment.dueDate);
    if (Number.isNaN(dueDate.getTime())) continue;
    const dueUtc = Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), dueDate.getUTCDate());
    const daysUntilDue = Math.round((dueUtc - todayUtc) / dayMs);
    const daysOverdue = Math.max(0, Math.floor((todayUtc - dueUtc) / dayMs));
    if (daysUntilDue < 0 && payment.status !== 'overdue') {
      payment.status = 'overdue';
      changed = true;
    }
    const lastSent = payment.lastRemindedAt ? new Date(payment.lastRemindedAt) : null;
    const alreadySentToday = Boolean(lastSent && Date.UTC(lastSent.getUTCFullYear(), lastSent.getUTCMonth(), lastSent.getUTCDate()) === todayUtc);
    const isUpcomingReminder = daysUntilDue >= 0 && db.reminderSettings.paymentDaysBefore.includes(daysUntilDue);
    const repeatDays = Math.max(1, db.reminderSettings.overdueRepeatDays);
    const isOverdueReminder = daysUntilDue < 0 && daysOverdue % repeatDays === 0;
    if ((!isUpcomingReminder && !isOverdueReminder) || alreadySentToday) continue;

    const message = db.reminderSettings.paymentTemplate
      .replace('{ism}', student.fullName)
      .replace('{guruh}', group.name)
      .replace('{oy}', payment.monthLabel)
      .replace('{summa}', formatUZS(payment.amount));
    const delivered = await dispatchTelegramMessage(student.telegramId, message);
    payment.lastRemindedAt = now.toISOString();
    notifications.unshift({
      id: createId('bn'), targetRole: 'student', targetUserId: student.id,
      groupId: group.id, category: 'payment',
      title: payment.status === 'overdue' ? "Muddati o'tgan to'lov eslatmasi" : "To'lov muddati eslatmasi",
      message, deliveredToTelegram: delivered, createdAt: now.toISOString(),
    });
    changed = true;
  }

  if (notifications.length) db.botNotifications = [...notifications, ...db.botNotifications].slice(0, 200);
  if (changed) await saveDatabase(db);
}

function startPaymentReminderScheduler(): () => void {
  const run = () => processScheduledPaymentReminders().catch((error) => {
    console.error('Avtomatik to‘lov eslatmasi xatosi:', error instanceof Error ? error.message : error);
  });
  const timer = setInterval(run, 60 * 60 * 1000);
  void run();
  return () => clearInterval(timer);
}

async function createAppServer() {
  if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
    throw new Error('Production uchun kamida 32 belgili SESSION_SECRET majburiy.');
  }
  if (process.env.NODE_ENV === 'production' && !TELEGRAM_BOT_TOKEN) {
    throw new Error('Production uchun TELEGRAM_BOT_TOKEN majburiy.');
  }
  if (process.env.NODE_ENV === 'production' && !TELEGRAM_WEBHOOK_SECRET) {
    throw new Error('Production uchun TELEGRAM_WEBHOOK_SECRET majburiy.');
  }
  if (process.env.NODE_ENV === 'production' && !process.env.APP_URL) {
    throw new Error('Production uchun APP_URL majburiy.');
  }
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '5mb' }));
  app.get('/healthz', async (_req, res) => {
    try { if (!await checkDatabaseConnection()) throw new Error('DB unavailable'); res.status(200).json({ ok: true, service: 'kurator-assistant', database: 'connected' }); }
    catch { res.status(503).json({ ok: false, service: 'kurator-assistant', database: 'unavailable' }); }
  });

  // Telegram Mini App session. Local preview identity switching is disabled in production.
  app.post('/api/auth/session', (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    if (authAttempts.size > 1000) {
      for (const [key, value] of authAttempts) if (value.resetAt <= now) authAttempts.delete(key);
    }
    const attempt = authAttempts.get(ip);
    if (attempt && attempt.resetAt > now && attempt.count >= 20) {
      res.status(429).json({ error: 'Juda ko‘p urinish. 15 daqiqadan keyin qayta urinib ko‘ring.' });
      return;
    }
    if (!attempt || attempt.resetAt <= now) authAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    else attempt.count += 1;
    const db = loadDatabase();
    const { initData, userId } = req.body as { initData?: string; userId?: string };

    let resolvedUser: User | undefined;

    if (typeof initData === 'string' && initData.length > 0 && TELEGRAM_BOT_TOKEN) {
      const tgId = verifyTelegramInitData(initData, TELEGRAM_BOT_TOKEN);
      if (tgId !== null) {
        resolvedUser = db.users.find((u) => u.telegramId === tgId);
      }
      if (!resolvedUser) {
        res.status(401).json({ error: 'Telegram initData tasdiqlanmadi' });
        return;
      }
    } else if (DEV_AUTH_ENABLED && typeof userId === 'string' && userId.length > 0) {
      resolvedUser = db.users.find((u) => u.id === userId);
    } else if (DEV_AUTH_ENABLED) {
      resolvedUser = db.users.find((u) => u.role === 'admin') ?? db.users[0];
    } else {
      res.status(401).json({ error: 'Telegram Mini App orqali kiring. Demo kirish faqat lokal DEV_AUTH_ENABLED rejimida ishlaydi.' });
      return;
    }

    if (!resolvedUser) {
      res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
      return;
    }

    const token = signToken(resolvedUser.id);
    res.json({
      token,
      user: resolvedUser,
      telegramBotConfigured: Boolean(TELEGRAM_BOT_TOKEN),
    });
  });

  // Get full synchronized state
  app.get('/api/state', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    res.json({
      currentUser: req.authUser,
      telegramBotConfigured: Boolean(TELEGRAM_BOT_TOKEN),
      database: visibleDatabase(req.authUser, db),
    });
  });

  // Admin: create & connect Telegram group
  app.post('/api/groups', requireAuth, requireRoles('admin'), async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const { name, subject, telegramHandle, telegramChatId, teacherId, studentIds, schedule, monthlyFee } = req.body as {
      name?: string;
      subject?: string;
      telegramHandle?: string;
      telegramChatId?: string;
      teacherId?: string;
      studentIds?: string[];
      schedule?: string;
      monthlyFee?: number;
    };

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Guruh nomi kamida 2 ta belgidan iborat bo‘lishi kerak' });
      return;
    }
    const teacher = db.users.find((u) => u.id === teacherId && u.role === 'teacher');
    if (!teacher) {
      res.status(400).json({ error: 'Guruhga ustoz biriktirilishi shart' });
      return;
    }

    const cleanChatId = typeof telegramChatId === 'string' ? telegramChatId.trim() : '';
    if (!/^-100\d{5,}$/.test(cleanChatId)) {
      res.status(400).json({ error: 'Telegram superguruh ID raqamini kiriting (-100 bilan boshlanadi)' });
      return;
    }
    if (db.groups.some((group) => group.telegramChatId === cleanChatId)) {
      res.status(409).json({ error: 'Bu Telegram guruhi allaqachon tizimga ulangan' });
      return;
    }
    const botIsAdmin = await verifyTelegramGroup(cleanChatId);
    if (!botIsAdmin) {
      res.status(400).json({ error: 'Bot guruhda administrator emas yoki guruh ID noto‘g‘ri. Botni guruhga administrator qilib qo‘shing.' });
      return;
    }
    const validStudentIds = Array.isArray(studentIds)
      ? Array.from(new Set(studentIds)).filter((sid) => db.users.some((u) => u.id === sid && u.role === 'student'))
      : [];

    const nowIso = new Date().toISOString();
    const groupId = createId('g');
    const cleanHandle =
      telegramHandle && telegramHandle.trim()
        ? telegramHandle.trim().startsWith('@')
          ? telegramHandle.trim()
          : `@${telegramHandle.trim()}`
        : `@kurator_${groupId.replace('g-', '')}`;

    const newGroup = {
      id: groupId,
      name: name.trim().slice(0, 80),
      subject: (subject || 'Asosiy kurs').trim().slice(0, 120),
      telegramChatId: cleanChatId,
      telegramHandle: cleanHandle.slice(0, 50),
      botConnected: true,
      teacherId: teacher.id,
      studentIds: validStudentIds,
      schedule: (schedule || 'Du · Chor · Jum — 19:00').trim().slice(0, 80),
      monthlyFee: typeof monthlyFee === 'number' && monthlyFee > 0 && monthlyFee <= 100_000_000 ? Math.round(monthlyFee) : 1_000_000,
      createdAt: nowIso,
    };

    db.groups.unshift(newGroup);

    const monthLabel = nowIso.slice(0, 7);
    const dueDate = new Date(Date.now() + 3 * 86_400_000).toISOString();
    for (const sid of validStudentIds) {
      db.groupEvents.unshift({
        id: createId('ev'),
        groupId,
        studentId: sid,
        type: 'joined',
        description: `${newGroup.name} Telegram guruhiga qo‘shildi`,
        timestamp: nowIso,
      });
      db.payments.unshift({
        id: createId('pay'),
        studentId: sid,
        groupId,
        monthLabel,
        amount: newGroup.monthlyFee,
        dueDate,
        status: 'upcoming',
      });
    }

    await saveDatabase(db);
    res.status(201).json({ group: newGroup, database: visibleDatabase(req.authUser, db) });
  });

  // Admin: update group teacher / students / schedule / fee
  app.patch('/api/groups/:groupId', requireAuth, requireRoles('admin'), async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const group = db.groups.find((g) => g.id === req.params.groupId);
    if (!group) {
      res.status(404).json({ error: 'Guruh topilmadi' });
      return;
    }

    const { teacherId, studentIds, schedule, monthlyFee, botConnected, name, subject } = req.body as {
      teacherId?: string;
      studentIds?: string[];
      schedule?: string;
      monthlyFee?: number;
      botConnected?: boolean;
      name?: string;
      subject?: string;
    };

    const nowIso = new Date().toISOString();

    if (typeof name === 'string' && name.trim().length >= 2) {
      group.name = name.trim().slice(0, 80);
    }
    if (typeof subject === 'string' && subject.trim().length > 0) {
      group.subject = subject.trim().slice(0, 120);
    }
    if (typeof schedule === 'string' && schedule.trim().length > 0) {
      group.schedule = schedule.trim().slice(0, 80);
    }
    if (typeof monthlyFee === 'number' && monthlyFee > 0 && monthlyFee <= 100_000_000) {
      group.monthlyFee = Math.round(monthlyFee);
    }
    if (teacherId && db.users.some((u) => u.id === teacherId && u.role === 'teacher')) {
      group.teacherId = teacherId;
    }

    if (Array.isArray(studentIds)) {
      const nextIds = Array.from(new Set(studentIds)).filter((sid) =>
        db.users.some((u) => u.id === sid && u.role === 'student')
      );
      const added = nextIds.filter((id) => !group.studentIds.includes(id));
      const removed = group.studentIds.filter((id) => !nextIds.includes(id));

      for (const sid of added) {
        db.groupEvents.unshift({
          id: createId('ev'),
          groupId: group.id,
          studentId: sid,
          type: 'joined',
          description: `${group.name} guruhiga kurator tomonidan qo‘shildi`,
          timestamp: nowIso,
        });
        const hasPayment = db.payments.some((p) => p.groupId === group.id && p.studentId === sid);
        if (!hasPayment) {
          db.payments.unshift({
            id: createId('pay'),
            studentId: sid,
            groupId: group.id,
            monthLabel: nowIso.slice(0, 7),
            amount: group.monthlyFee,
            dueDate: new Date(Date.now() + 3 * 86_400_000).toISOString(),
            status: 'upcoming',
          });
        }
      }
      for (const sid of removed) {
        db.groupEvents.unshift({
          id: createId('ev'),
          groupId: group.id,
          studentId: sid,
          type: 'left',
          description: `${group.name} guruhidan chiqarildi`,
          timestamp: nowIso,
        });
      }
      group.studentIds = nextIds;
    }

    await saveDatabase(db);
    res.json({ group, database: visibleDatabase(req.authUser, db) });
  });

  // Admin: add new student or teacher user
  app.post('/api/users', requireAuth, requireRoles('admin'), async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const { fullName, username, telegramId, role, phone, specialty, groupId } = req.body as {
      fullName?: string;
      telegramId?: number;
      username?: string;
      role?: UserRole;
      phone?: string;
      specialty?: string;
      groupId?: string;
    };

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Ism-familiya kiritilishi shart' });
      return;
    }
    if (!Number.isSafeInteger(telegramId) || Number(telegramId) <= 0) {
      res.status(400).json({ error: 'Foydalanuvchining Telegram ID raqami kiritilishi shart' });
      return;
    }
    if (db.users.some((u) => u.telegramId === Number(telegramId))) {
      res.status(409).json({ error: 'Bu Telegram ID allaqachon ro‘yxatdan o‘tgan' });
      return;
    }
    if (role === 'student' && groupId && !db.groups.some((group) => group.id === groupId)) {
      res.status(400).json({ error: 'Tanlangan guruh topilmadi' });
      return;
    }
    if (role !== 'teacher' && role !== 'student') {
      res.status(400).json({ error: 'Faqat ustoz yoki talaba qo‘shish mumkin' });
      return;
    }

    const palette = ['#3390EC', '#31B545', '#9C5DE0', '#E85D75', '#F59E0B', '#0EA5E9', '#14B8A6'];
    const cleanUser =
      username && username.trim()
        ? username.trim().startsWith('@')
          ? username.trim()
          : `@${username.trim()}`
        : `@user_${Math.floor(1000 + Math.random() * 9000)}`;

    const nowIso = new Date().toISOString();
    const newUser: User = {
      id: createId(role === 'teacher' ? 'u-teacher' : 'u-student'),
      telegramId: Number(telegramId),
      username: cleanUser.slice(0, 40),
      fullName: fullName.trim().slice(0, 80),
      role,
      phone: phone?.trim().slice(0, 30),
      specialty: specialty?.trim().slice(0, 80),
      avatarColor: palette[db.users.length % palette.length],
      createdAt: nowIso,
    };

    db.users.push(newUser);

    if (role === 'student' && groupId) {
      const targetGroup = db.groups.find((g) => g.id === groupId);
      if (targetGroup && !targetGroup.studentIds.includes(newUser.id)) {
        targetGroup.studentIds.push(newUser.id);
        db.groupEvents.unshift({
          id: createId('ev'),
          groupId: targetGroup.id,
          studentId: newUser.id,
          type: 'joined',
          description: `${targetGroup.name} Telegram guruhiga qo‘shildi`,
          timestamp: nowIso,
        });
        db.payments.unshift({
          id: createId('pay'),
          studentId: newUser.id,
          groupId: targetGroup.id,
          monthLabel: nowIso.slice(0, 7),
          amount: targetGroup.monthlyFee,
          dueDate: new Date(Date.now() + 5 * 86_400_000).toISOString(),
          status: 'upcoming',
        });
      }
    }

    await saveDatabase(db);
    res.status(201).json({ user: newUser, database: visibleDatabase(req.authUser, db) });
  });

  // Teacher/Admin: create lesson + attendance + activity
  app.post('/api/lessons', requireAuth, requireRoles('admin', 'teacher'), async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const { groupId, title, topicSummary, attendance } = req.body as {
      groupId?: string;
      title?: string;
      topicSummary?: string;
      attendance?: Record<string, { status: AttendanceStatus; activityScore: number }>;
    };

    const group = db.groups.find((g) => g.id === groupId);
    if (!group) {
      res.status(404).json({ error: 'Guruh topilmadi' });
      return;
    }
    if (req.authUser?.role === 'teacher' && group.teacherId !== req.authUser.id) {
      res.status(403).json({ error: 'Siz faqat o‘zingizga biriktirilgan guruhda dars yarata olasiz' });
      return;
    }
    if (!title || typeof title !== 'string' || title.trim().length < 2) {
      res.status(400).json({ error: 'Dars mavzusi kiritilishi shart' });
      return;
    }

    const groupLessons = db.lessons.filter((l) => l.groupId === group.id);
    const nextNum =
      groupLessons.length > 0 ? Math.max(...groupLessons.map((l) => l.lessonNumber)) + 1 : 1;
    const nowIso = new Date().toISOString();

    const sanitizedAttendance: Record<string, { status: AttendanceStatus; activityScore: number }> = {};
    for (const sid of group.studentIds) {
      const entry = attendance?.[sid];
      const st: AttendanceStatus =
        entry?.status === 'present' || entry?.status === 'late' || entry?.status === 'absent'
          ? entry.status
          : 'present';
      const score =
        typeof entry?.activityScore === 'number'
          ? Math.max(0, Math.min(100, Math.round(entry.activityScore)))
          : st === 'present'
            ? 85
            : st === 'late'
              ? 60
              : 20;
      sanitizedAttendance[sid] = { status: st, activityScore: score };

      db.groupEvents.unshift({
        id: createId('ev'),
        groupId: group.id,
        studentId: sid,
        type: st === 'absent' ? 'lesson_missed' : 'lesson_attended',
        description:
          st === 'absent'
            ? `${nextNum}-dars (${title.trim()}) qoldirildi`
            : `${nextNum}-darsda qatnashdi (faollik ${score}%)`,
        timestamp: nowIso,
      });
    }

    const newLesson = {
      id: createId('l'),
      groupId: group.id,
      lessonNumber: nextNum,
      title: title.trim().slice(0, 100),
      topicSummary: (topicSummary || '').trim().slice(0, 300),
      heldAt: nowIso,
      status: 'completed' as const,
      attendance: sanitizedAttendance,
    };

    db.lessons.push(newLesson);

    const botText = `${group.name} guruhida ${nextNum}-dars yakunlandi: "${newLesson.title}". Vazifalar bo'limidan topshiriqni tekshiring.`;
    const delivered = await dispatchTelegramMessage(group.telegramChatId, botText);
    db.botNotifications.unshift({
      id: createId('bn'),
      targetRole: 'group',
      groupId: group.id,
      category: 'lesson',
      title: `${nextNum}-dars yakunlandi`,
      message: botText,
      deliveredToTelegram: delivered,
      createdAt: nowIso,
    });

    await saveDatabase(db);
    res.status(201).json({ lesson: newLesson, database: visibleDatabase(req.authUser, db) });
  });

  // Teacher/Admin: create assignment linked to a lesson (matn, rasm, video, fayl)
  app.post('/api/assignments', requireAuth, requireRoles('admin', 'teacher'), async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const {
      groupId,
      lessonId,
      title,
      description,
      contentType,
      attachmentUrl,
      attachmentName,
      maxPoints,
      deadline,
    } = req.body as {
      groupId?: string;
      lessonId?: string;
      title?: string;
      description?: string;
      contentType?: AssignmentContentType;
      attachmentUrl?: string;
      attachmentName?: string;
      maxPoints?: number;
      deadline?: string;
    };

    const group = db.groups.find((g) => g.id === groupId);
    if (!group) {
      res.status(404).json({ error: 'Guruh topilmadi' });
      return;
    }
    if (req.authUser?.role === 'teacher' && group.teacherId !== req.authUser.id) {
      res.status(403).json({ error: 'Siz faqat o‘zingizning guruhingizga vazifa yuklay olasiz' });
      return;
    }
    const lesson = db.lessons.find((l) => l.id === lessonId && l.groupId === group.id);
    if (!lesson) {
      res.status(400).json({ error: 'Har bir vazifa alohida darsga bog‘lanishi shart' });
      return;
    }
    if (!title || typeof title !== 'string' || title.trim().length < 2) {
      res.status(400).json({ error: 'Vazifa sarlavhasi kiritilishi shart' });
      return;
    }
    if (!isSafeAttachmentUrl(attachmentUrl)) {
      res.status(400).json({ error: 'Yuklangan fayl yoki havola formati ruxsat etilmagan' });
      return;
    }
    const deadlineDate = deadline ? new Date(deadline) : new Date(Date.now() + 3 * 86_400_000);
    if (Number.isNaN(deadlineDate.getTime())) {
      res.status(400).json({ error: 'Vazifa muddati noto‘g‘ri formatda' });
      return;
    }

    const validType: AssignmentContentType =
      contentType === 'matn' ||
      contentType === 'rasm' ||
      contentType === 'video' ||
      contentType === 'fayl'
        ? contentType
        : 'matn';

    const nowIso = new Date().toISOString();
    const newAssignment = {
      id: createId('a'),
      groupId: group.id,
      lessonId: lesson.id,
      teacherId: req.authUser!.id,
      title: title.trim().slice(0, 120),
      description: (description || '').trim().slice(0, 800),
      contentType: validType,
      attachmentUrl: attachmentUrl?.trim(),
      attachmentName: attachmentName?.trim().slice(0, 120),
      maxPoints:
        typeof maxPoints === 'number' && maxPoints >= 10 && maxPoints <= 500
          ? Math.round(maxPoints)
          : 100,
      deadline: deadlineDate.toISOString(),
      createdAt: nowIso,
    };

    db.assignments.unshift(newAssignment);

    if (db.reminderSettings.autoNotifyStudentsOnHomework) {
      const msg = `${group.name} · ${lesson.lessonNumber}-dars uchun yangi vazifa (${validType}): "${newAssignment.title}".`;
      const delivered = await dispatchTelegramMessage(group.telegramChatId, msg);
      db.botNotifications.unshift({
        id: createId('bn'),
        targetRole: 'group',
        groupId: group.id,
        category: 'homework',
        title: 'Yangi uy vazifasi yuklandi',
        message: msg,
        deliveredToTelegram: delivered,
        createdAt: nowIso,
      });
    }

    await saveDatabase(db);
    res.status(201).json({ assignment: newAssignment, database: visibleDatabase(req.authUser, db) });
  });

  // Student (or Admin): submit homework back to bot/mini app
  app.post('/api/submissions', requireAuth, requireRoles('student'), async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const { assignmentId, contentType, textAnswer, attachmentUrl, attachmentName } = req.body as {
      assignmentId?: string;
      contentType?: AssignmentContentType;
      textAnswer?: string;
      attachmentUrl?: string;
      attachmentName?: string;
    };

    const assignment = db.assignments.find((a) => a.id === assignmentId);
    if (!assignment) {
      res.status(404).json({ error: 'Vazifa topilmadi' });
      return;
    }
    const group = db.groups.find((g) => g.id === assignment.groupId);
    if (!group) {
      res.status(404).json({ error: 'Guruh topilmadi' });
      return;
    }
    const caller = req.authUser!;
    if (caller.role === 'student' && !group.studentIds.includes(caller.id)) {
      res.status(403).json({ error: 'Siz ushbu guruh a’zosi emassiz' });
      return;
    }
    if (!isSafeAttachmentUrl(attachmentUrl)) {
      res.status(400).json({ error: 'Biriktirilgan fayl formati xavfsiz emas' });
      return;
    }
    if (!textAnswer?.trim() && !attachmentUrl && !attachmentName) {
      res.status(400).json({ error: 'Vazifa javobi yoki fayl kiritilishi shart' });
      return;
    }

    const validType: AssignmentContentType =
      contentType === 'matn' ||
      contentType === 'rasm' ||
      contentType === 'video' ||
      contentType === 'fayl'
        ? contentType
        : 'matn';

    const nowIso = new Date().toISOString();
    const existing = db.submissions.find(
      (s) => s.assignmentId === assignment.id && s.studentId === caller.id
    );

    if (existing) {
      existing.contentType = validType;
      existing.textAnswer = (textAnswer || '').trim().slice(0, 1200);
      existing.attachmentUrl = attachmentUrl?.trim();
      existing.attachmentName = attachmentName?.trim().slice(0, 120);
      existing.submittedAt = nowIso;
      existing.status = 'pending';
      existing.score = undefined;
      existing.teacherFeedback = undefined;
    } else {
      db.submissions.unshift({
        id: createId('sub'),
        assignmentId: assignment.id,
        groupId: group.id,
        studentId: caller.id,
        contentType: validType,
        textAnswer: (textAnswer || '').trim().slice(0, 1200),
        attachmentUrl: attachmentUrl?.trim(),
        attachmentName: attachmentName?.trim().slice(0, 120),
        submittedAt: nowIso,
        status: 'pending',
      });
    }

    db.groupEvents.unshift({
      id: createId('ev'),
      groupId: group.id,
      studentId: caller.id,
      type: 'assignment_submitted',
      description: `"${assignment.title}" vazifasini botga yukladi`,
      deltaActivity: 6,
      timestamp: nowIso,
    });

    if (db.reminderSettings.autoNotifyTeachersOnPendingGrading) {
      const teacher = db.users.find((u) => u.id === group.teacherId);
      if (teacher) {
        const msg = `${caller.fullName} "${assignment.title}" vazifasini topshirdi. Tekshirish kutilmoqda.`;
        const delivered = await dispatchTelegramMessage(teacher.telegramId, msg);
        db.botNotifications.unshift({
          id: createId('bn'),
          targetRole: 'teacher',
          targetUserId: teacher.id,
          groupId: group.id,
          category: 'homework',
          title: 'Yangi javob topshirildi',
          message: msg,
          deliveredToTelegram: delivered,
          createdAt: nowIso,
        });
      }
    }

    await saveDatabase(db);
    res.status(201).json({ database: visibleDatabase(req.authUser, db) });
  });

  // Teacher / Admin: grade a submission
  app.post(
    '/api/submissions/:submissionId/grade',
    requireAuth,
    requireRoles('admin', 'teacher'),
    async (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const submission = db.submissions.find((s) => s.id === req.params.submissionId);
      if (!submission) {
        res.status(404).json({ error: 'Topshiriq javobi topilmadi' });
        return;
      }
      const group = db.groups.find((g) => g.id === submission.groupId);
      if (!group) {
        res.status(404).json({ error: 'Guruh topilmadi' });
        return;
      }
      if (req.authUser?.role === 'teacher' && group.teacherId !== req.authUser.id) {
        res.status(403).json({ error: 'Faqat o‘z guruhingizdagi vazifalarni baholay olasiz' });
        return;
      }
      const assignment = db.assignments.find((a) => a.id === submission.assignmentId);
      const maxPts = assignment?.maxPoints ?? 100;

      const { score, teacherFeedback } = req.body as {
        score?: number;
        teacherFeedback?: string;
      };
      if (typeof score !== 'number' || Number.isNaN(score) || score < 0 || score > maxPts) {
        res.status(400).json({ error: `Ball 0 dan ${maxPts} gacha bo‘lishi kerak` });
        return;
      }

      const nowIso = new Date().toISOString();
      submission.status = 'graded';
      submission.score = Math.round(score);
      submission.teacherFeedback = (teacherFeedback || '').trim().slice(0, 600);
      submission.gradedAt = nowIso;
      submission.gradedBy = req.authUser!.id;

      const student = db.users.find((u) => u.id === submission.studentId);
      if (student && assignment) {
        const msg = `${student.fullName}, "${assignment.title}" vazifangiz ${submission.score}/${maxPts} ball bilan baholandi.`;
        const delivered = await dispatchTelegramMessage(student.telegramId, msg);
        db.botNotifications.unshift({
          id: createId('bn'),
          targetRole: 'student',
          targetUserId: student.id,
          groupId: group.id,
          category: 'homework',
          title: 'Vazifa baholandi',
          message: msg,
          deliveredToTelegram: delivered,
          createdAt: nowIso,
        });
      }

      await saveDatabase(db);
      res.json({ submission, database: visibleDatabase(req.authUser, db) });
    }
  );

  // Admin: create contest or challenge
  app.post('/api/challenges', requireAuth, requireRoles('admin'), async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const { title, type, description, rules, bonusPoints, maxWinners, groupIds, deadline, bannerUrl } =
      req.body as {
        title?: string;
        type?: 'konkurs' | 'chelenj';
        description?: string;
        rules?: string;
        bonusPoints?: number;
        maxWinners?: number;
        groupIds?: string[];
        deadline?: string;
        bannerUrl?: string;
      };

    if (!title || typeof title !== 'string' || title.trim().length < 2) {
      res.status(400).json({ error: 'Konkurs yoki chelenj nomi kiritilishi shart' });
      return;
    }
    if (type !== 'konkurs' && type !== 'chelenj') {
      res.status(400).json({ error: 'Konkurs turi noto‘g‘ri' });
      return;
    }
    const deadlineDate = deadline ? new Date(deadline) : new Date(Date.now() + 7 * 86_400_000);
    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      res.status(400).json({ error: 'Konkurs muddati kelajakdagi sana bo‘lishi kerak' });
      return;
    }
    const validGroupIds = Array.isArray(groupIds)
      ? Array.from(new Set(groupIds)).filter((gid) => db.groups.some((g) => g.id === gid))
      : [];
    if (validGroupIds.length === 0) {
      res.status(400).json({ error: 'Kamida bitta guruh tanlanishi kerak' });
      return;
    }
    if (!isSafeAttachmentUrl(bannerUrl)) {
      res.status(400).json({ error: 'Banner havolasi xavfsiz emas' });
      return;
    }

    const nowIso = new Date().toISOString();
    const newChallenge = {
      id: createId('ch'),
      title: title.trim().slice(0, 120),
      type: type === 'konkurs' ? ('konkurs' as const) : ('chelenj' as const),
      description: (description || '').trim().slice(0, 600),
      rules: (rules || "Guruh ustozi shartlar asosida g'oliblarni aniqlaydi.").trim().slice(0, 400),
      bonusPoints:
        typeof bonusPoints === 'number' && bonusPoints >= 5 && bonusPoints <= 500
          ? Math.round(bonusPoints)
          : 50,
      maxWinners:
        typeof maxWinners === 'number' && maxWinners >= 1 && maxWinners <= 10
          ? Math.round(maxWinners)
          : 2,
      groupIds: validGroupIds,
      bannerUrl: bannerUrl?.trim(),
      deadline: deadlineDate.toISOString(),
      status: 'active' as const,
      createdBy: req.authUser!.id,
      createdAt: nowIso,
      entries: [],
      winnersByGroup: {},
    };

    db.challenges.unshift(newChallenge);

    for (const gid of validGroupIds) {
      const grp = db.groups.find((g) => g.id === gid);
      if (grp) {
        const msg = `Yangi ${newChallenge.type}: "${newChallenge.title}"! G'oliblar +${newChallenge.bonusPoints} qo'shimcha ball oladi (${newChallenge.maxWinners} nafargacha g'olib).`;
        const delivered = await dispatchTelegramMessage(grp.telegramChatId, msg);
        db.botNotifications.unshift({
          id: createId('bn'),
          targetRole: 'group',
          groupId: grp.id,
          category: 'challenge',
          title: `Yangi ${newChallenge.type} e'lon qilindi`,
          message: msg,
          deliveredToTelegram: delivered,
          createdAt: nowIso,
        });
      }
    }

    await saveDatabase(db);
    res.status(201).json({ challenge: newChallenge, database: visibleDatabase(req.authUser, db) });
  });

  // Student: submit entry to a challenge
  app.post('/api/challenges/:challengeId/entries', requireAuth, requireRoles('student'), async (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const challenge = db.challenges.find((c) => c.id === req.params.challengeId);
    if (!challenge) {
      res.status(404).json({ error: 'Konkurs topilmadi' });
      return;
    }
    const { groupId, note } = req.body as { groupId?: string; note?: string };
    const group = db.groups.find((g) => g.id === groupId && challenge.groupIds.includes(g.id));
    if (!group) {
      res.status(400).json({ error: 'Guruh ushbu konkursga biriktirilmagan' });
      return;
    }
    const caller = req.authUser!;
    if (!group.studentIds.includes(caller.id)) {
      res.status(403).json({ error: 'Siz ushbu guruh a’zosi emassiz' });
      return;
    }
    if (new Date(challenge.deadline).getTime() < Date.now() || challenge.status !== 'active') {
      res.status(400).json({ error: 'Ushbu konkursda qatnashish muddati tugagan' });
      return;
    }

    const nowIso = new Date().toISOString();
    const existing = challenge.entries.find(
      (e) => e.groupId === group.id && e.studentId === caller.id
    );
    if (existing) {
      existing.note = (note || 'Qatnashish tasdiqlandi').trim().slice(0, 400);
      existing.submittedAt = nowIso;
    } else {
      challenge.entries.push({
        id: createId('ce'),
        groupId: group.id,
        studentId: caller.id,
        note: (note || 'Qatnashish tasdiqlandi').trim().slice(0, 400),
        submittedAt: nowIso,
      });
    }

    await saveDatabase(db);
    const safeChallenge = visibleDatabase(req.authUser, db).challenges.find((item) => item.id === challenge.id);
    res.json({ challenge: safeChallenge, database: visibleDatabase(req.authUser, db) });
  });

  // Teacher (or Admin): pick 1 or multiple winners for their group in a challenge
  app.post(
    '/api/challenges/:challengeId/winners',
    requireAuth,
    requireRoles('admin', 'teacher'),
    async (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const challenge = db.challenges.find((c) => c.id === req.params.challengeId);
      if (!challenge) {
        res.status(404).json({ error: 'Konkurs topilmadi' });
        return;
      }
      const { groupId, winnerStudentIds } = req.body as {
        groupId?: string;
        winnerStudentIds?: string[];
      };
      const group = db.groups.find((g) => g.id === groupId && challenge.groupIds.includes(g.id));
      if (!group) {
        res.status(400).json({ error: 'Guruh topilmadi' });
        return;
      }
      if (req.authUser?.role === 'teacher' && group.teacherId !== req.authUser.id) {
        res.status(403).json({ error: 'Faqat o‘z guruhingizda g‘oliblarni aniqlay olasiz' });
        return;
      }
      if (!Array.isArray(winnerStudentIds) || winnerStudentIds.length === 0) {
        res.status(400).json({ error: 'Kamida 1 ta g‘olib tanlang' });
        return;
      }

      const uniqueWinners = Array.from(new Set(winnerStudentIds))
        .filter((sid) => group.studentIds.includes(sid))
        .slice(0, challenge.maxWinners);

      if (uniqueWinners.length === 0) {
        res.status(400).json({ error: 'Tanlangan o‘quvchilar ushbu guruhda topilmadi' });
        return;
      }

      const nowIso = new Date().toISOString();
      challenge.winnersByGroup[group.id] = uniqueWinners.map((sid, idx) => ({
        studentId: sid,
        awardedPoints: challenge.bonusPoints,
        place: idx + 1,
        awardedBy: req.authUser!.id,
        awardedAt: nowIso,
      }));

      // Mark challenge completed if every assigned group has winners
      const allCompleted = challenge.groupIds.every(
        (gid) => (challenge.winnersByGroup[gid]?.length ?? 0) > 0
      );
      if (allCompleted) {
        challenge.status = 'completed';
      }

      const winnerNames = uniqueWinners
        .map((sid) => db.users.find((u) => u.id === sid)?.fullName)
        .filter(Boolean)
        .join(', ');

      const msg = `"${challenge.title}" g‘oliblari (${group.name}): ${winnerNames}. Har biriga +${challenge.bonusPoints} qo‘shimcha ball berildi!`;
      const delivered = await dispatchTelegramMessage(group.telegramChatId, msg);
      db.botNotifications.unshift({
        id: createId('bn'),
        targetRole: 'group',
        groupId: group.id,
        category: 'challenge',
        title: "Konkurs g'oliblari e'lon qilindi",
        message: msg,
        deliveredToTelegram: delivered,
        createdAt: nowIso,
      });

      await saveDatabase(db);
      const safeChallenge = visibleDatabase(req.authUser, db).challenges.find((item) => item.id === challenge.id);
      res.json({ challenge: safeChallenge, database: visibleDatabase(req.authUser, db) });
    }
  );

  // Admin/Teacher: manually record a group membership or activity correction (joined, left, chat_active)
  app.post(
    '/api/events',
    requireAuth,
    requireRoles('admin', 'teacher'),
    async (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const { groupId, studentId, type, description } = req.body as {
        groupId?: string;
        studentId?: string;
        type?: 'joined' | 'left' | 'chat_active';
        description?: string;
      };

      const group = db.groups.find((g) => g.id === groupId);
      const student = db.users.find((u) => u.id === studentId && u.role === 'student');
      if (!group || !student) {
        res.status(404).json({ error: 'Guruh yoki o‘quvchi topilmadi' });
        return;
      }
      if (type !== 'joined' && type !== 'left' && type !== 'chat_active') {
        res.status(400).json({ error: 'Noto‘g‘ri hodisa turi' });
        return;
      }
      if (req.authUser?.role === 'teacher' && group.teacherId !== req.authUser.id) {
        res.status(403).json({ error: 'Faqat o‘zingizga biriktirilgan guruhdagi hodisalarni qayd eta olasiz' });
        return;
      }

      const nowIso = new Date().toISOString();
      if (type === 'left') {
        group.studentIds = group.studentIds.filter((id) => id !== student.id);
        db.groupEvents.unshift({
          id: createId('ev'),
          groupId: group.id,
          studentId: student.id,
          type: 'left',
          description: description?.trim().slice(0, 180) || `${group.name} Telegram guruhidan chiqib ketdi`,
          timestamp: nowIso,
        });
      } else if (type === 'joined') {
        if (!group.studentIds.includes(student.id)) {
          group.studentIds.push(student.id);
        }
        db.groupEvents.unshift({
          id: createId('ev'),
          groupId: group.id,
          studentId: student.id,
          type: 'joined',
          description: description?.trim().slice(0, 180) || `${group.name} Telegram guruhiga qayta qo‘shildi`,
          timestamp: nowIso,
        });
      } else {
        db.groupEvents.unshift({
          id: createId('ev'),
          groupId: group.id,
          studentId: student.id,
          type: 'chat_active',
          description: description?.trim().slice(0, 180) || 'Telegram guruh muhokamasida faol qatnashdi',
          deltaActivity: 8,
          timestamp: nowIso,
        });
      }

      await saveDatabase(db);
      res.json({ database: visibleDatabase(req.authUser, db) });
    }
  );

  // Admin: update payment status
  app.patch(
    '/api/payments/:paymentId',
    requireAuth,
    requireRoles('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const payment = db.payments.find((p) => p.id === req.params.paymentId);
      if (!payment) {
        res.status(404).json({ error: 'To‘lov yozuvi topilmadi' });
        return;
      }
      const { status } = req.body as { status?: PaymentStatus };
      if (status !== 'paid' && status !== 'upcoming' && status !== 'overdue') {
        res.status(400).json({ error: 'Noto‘g‘ri to‘lov holati' });
        return;
      }
      payment.status = status;
      payment.paidAt = status === 'paid' ? new Date().toISOString() : undefined;

      await saveDatabase(db);
      res.json({ payment, database: visibleDatabase(req.authUser, db) });
    }
  );

  // Admin: save reminder settings
  app.put(
    '/api/reminders/settings',
    requireAuth,
    requireRoles('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const body = req.body as Partial<typeof db.reminderSettings>;

      if (Array.isArray(body.paymentDaysBefore)) {
        db.reminderSettings.paymentDaysBefore = body.paymentDaysBefore
          .map((n) => Number(n))
          .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 30);
      }
      if (typeof body.overdueRepeatDays === 'number' && body.overdueRepeatDays >= 1) {
        db.reminderSettings.overdueRepeatDays = Math.min(14, Math.round(body.overdueRepeatDays));
      }
      if (typeof body.paymentTemplate === 'string' && body.paymentTemplate.trim().length > 5) {
        db.reminderSettings.paymentTemplate = body.paymentTemplate.trim().slice(0, 500);
      }
      if (
        typeof body.lessonReminderMinutesBefore === 'number' &&
        body.lessonReminderMinutesBefore >= 5
      ) {
        db.reminderSettings.lessonReminderMinutesBefore = Math.min(
          1440,
          Math.round(body.lessonReminderMinutesBefore)
        );
      }
      if (typeof body.lowActivityThreshold === 'number') {
        db.reminderSettings.lowActivityThreshold = Math.max(
          10,
          Math.min(95, Math.round(body.lowActivityThreshold))
        );
      }
      if (typeof body.lowMasteryThreshold === 'number') {
        db.reminderSettings.lowMasteryThreshold = Math.max(
          10,
          Math.min(95, Math.round(body.lowMasteryThreshold))
        );
      }
      if (typeof body.autoNotifyTeachersOnPendingGrading === 'boolean') {
        db.reminderSettings.autoNotifyTeachersOnPendingGrading =
          body.autoNotifyTeachersOnPendingGrading;
      }
      if (typeof body.autoNotifyStudentsOnHomework === 'boolean') {
        db.reminderSettings.autoNotifyStudentsOnHomework = body.autoNotifyStudentsOnHomework;
      }

      await saveDatabase(db);
      res.json({ reminderSettings: db.reminderSettings, database: visibleDatabase(req.authUser, db) });
    }
  );

  // Admin/Teacher: send manual or automated reminders
  app.post(
    '/api/reminders/send',
    requireAuth,
    requireRoles('admin', 'teacher'),
    async (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const { mode, targetUserId, groupId, customMessage } = req.body as {
        mode: 'payment_single' | 'payment_batch' | 'at_risk_single' | 'teacher_pending' | 'group_status';
        targetUserId?: string;
        groupId?: string;
        customMessage?: string;
      };

      const caller = req.authUser!;
      const allowedGroupIds = new Set(db.groups.filter((group) => caller.role === 'admin' || group.teacherId === caller.id).map((group) => group.id));
      const nowIso = new Date().toISOString();
      const createdNotifications: BotNotification[] = [];

      if (mode === 'payment_single' && targetUserId) {
        const student = db.users.find((u) => u.id === targetUserId);
        const payment = db.payments.find(
          (p) => p.studentId === targetUserId && (!groupId || p.groupId === groupId) && allowedGroupIds.has(p.groupId) && p.status !== 'paid'
        );
        const group = db.groups.find((g) => g.id === (payment?.groupId ?? groupId));
        if (student && group && group.studentIds.includes(student.id)) {
          const rendered = db.reminderSettings.paymentTemplate
            .replace('{ism}', student.fullName)
            .replace('{guruh}', group.name)
            .replace('{oy}', payment?.monthLabel ?? nowIso.slice(0, 7))
            .replace('{summa}', formatUZS(payment?.amount ?? group.monthlyFee));
          const msg = customMessage?.trim() || rendered;
          const delivered = await dispatchTelegramMessage(student.telegramId, msg);
          if (payment) payment.lastRemindedAt = nowIso;
          createdNotifications.push({
            id: createId('bn'),
            targetRole: 'student',
            targetUserId: student.id,
            groupId: group.id,
            category: 'payment',
            title: "To'lov eslatmasi yuborildi",
            message: msg,
            deliveredToTelegram: delivered,
            createdAt: nowIso,
          });
        }
      } else if (mode === 'payment_batch') {
        const unpaid = db.payments.filter((p) => allowedGroupIds.has(p.groupId) && (p.status === 'overdue' || p.status === 'upcoming'));
        for (const pay of unpaid) {
          const student = db.users.find((u) => u.id === pay.studentId);
          const group = db.groups.find((g) => g.id === pay.groupId);
          if (!student || !group) continue;
          const msg = db.reminderSettings.paymentTemplate
            .replace('{ism}', student.fullName)
            .replace('{guruh}', group.name)
            .replace('{oy}', pay.monthLabel)
            .replace('{summa}', formatUZS(pay.amount));
          const delivered = await dispatchTelegramMessage(student.telegramId, msg);
          pay.lastRemindedAt = nowIso;
          createdNotifications.push({
            id: createId('bn'),
            targetRole: 'student',
            targetUserId: student.id,
            groupId: group.id,
            category: 'payment',
            title: pay.status === 'overdue' ? "Muddati o'tgan to'lov eslatmasi" : "Yaqinlashayotgan to'lov eslatmasi",
            message: msg,
            deliveredToTelegram: delivered,
            createdAt: nowIso,
          });
        }
      } else if (mode === 'at_risk_single' && targetUserId) {
        const analytics = computeAllStudentAnalytics(db).find(
          (a) => a.student.id === targetUserId && allowedGroupIds.has(a.group.id) && (!groupId || a.group.id === groupId)
        );
        if (analytics) {
          const msg =
            customMessage?.trim() ||
            `Hurmatli ${analytics.student.fullName}, ${analytics.group.name} guruhidagi ko'rsatkichlaringiz pasaygan (${analytics.riskReasons.join(', ')}). Iltimos, dars va vazifalarga faolroq qatnashing.`;
          const delivered = await dispatchTelegramMessage(analytics.student.telegramId, msg);
          createdNotifications.push({
            id: createId('bn'),
            targetRole: 'student',
            targetUserId: analytics.student.id,
            groupId: analytics.group.id,
            category: 'at_risk',
            title: "O'quvchiga individual ogohlantirish",
            message: msg,
            deliveredToTelegram: delivered,
            createdAt: nowIso,
          });
        }
      } else if (mode === 'teacher_pending') {
        for (const group of db.groups.filter((item) => allowedGroupIds.has(item.id))) {
          const pendingCount = db.submissions.filter(
            (s) => s.groupId === group.id && s.status === 'pending'
          ).length;
          if (pendingCount > 0) {
            const teacher = db.users.find((u) => u.id === group.teacherId);
            if (!teacher) continue;
            const msg = `${teacher.fullName}, ${group.name} guruhida ${pendingCount} ta tekshirilmagan vazifa javobi mavjud.`;
            const delivered = await dispatchTelegramMessage(teacher.telegramId, msg);
            createdNotifications.push({
              id: createId('bn'),
              targetRole: 'teacher',
              targetUserId: teacher.id,
              groupId: group.id,
              category: 'homework',
              title: 'Ustozga tekshirish eslatmasi',
              message: msg,
              deliveredToTelegram: delivered,
              createdAt: nowIso,
            });
          }
        }
      } else if (mode === 'group_status' && groupId) {
        const group = db.groups.find((g) => g.id === groupId);
        if (group && allowedGroupIds.has(group.id)) {
          const msg =
            customMessage?.trim() ||
            `${group.name}: Navbatdagi dars jadvali (${group.schedule}). Barcha topshiriqlarni o'z vaqtida yuklashni unutmang.`;
          const delivered = await dispatchTelegramMessage(group.telegramChatId, msg);
          createdNotifications.push({
            id: createId('bn'),
            targetRole: 'group',
            groupId: group.id,
            category: 'lesson',
            title: `${group.name} guruhiga umumiy eslatma`,
            message: msg,
            deliveredToTelegram: delivered,
            createdAt: nowIso,
          });
        }
      }

      if (createdNotifications.length > 0) {
        db.botNotifications = [...createdNotifications, ...db.botNotifications].slice(0, 80);
        await saveDatabase(db);
      }

      res.json({ sentCount: createdNotifications.length, database: visibleDatabase(req.authUser, db) });
    }
  );

  // Real Telegram Bot Webhook for incoming group join/leave & commands
  app.post('/api/telegram/webhook', async (req: Request, res: Response) => {
    if (TELEGRAM_WEBHOOK_SECRET) {
      const incomingSecret = req.headers['x-telegram-bot-api-secret-token'];
      if (incomingSecret !== TELEGRAM_WEBHOOK_SECRET) {
        res.status(403).json({ error: 'Invalid webhook secret' });
        return;
      }
    }

    const db = loadDatabase();
    const update = req.body as {
      chat_member?: {
        chat?: { id?: number };
        old_chat_member?: { status?: string; is_member?: boolean };
        new_chat_member?: { status?: string; is_member?: boolean; user?: { id?: number; username?: string; first_name?: string } };
      };
      message?: {
        chat?: { id?: number; title?: string; username?: string; type?: string };
        from?: { id?: number; username?: string; first_name?: string; last_name?: string };
        text?: string;
        new_chat_members?: Array<{ id?: number; username?: string; first_name?: string }>;
        left_chat_member?: { id?: number; username?: string; first_name?: string };
      };
    };

    const msg = update?.message;
    const membership = update?.chat_member;
    const chatId = msg?.chat?.id ?? membership?.chat?.id;
    if (chatId === undefined || chatId === null) {
      res.json({ ok: true });
      return;
    }

    const chatIdStr = String(chatId);
    const group = db.groups.find((g) => g.telegramChatId === chatIdStr);
    const nowIso = new Date().toISOString();

    if (group && membership?.new_chat_member?.user?.id) {
      const member = membership.new_chat_member;
      const student = db.users.find((user) => user.telegramId === member.user?.id && user.role === 'student');
      if (student) {
        const oldStatus = membership.old_chat_member?.status || 'left';
        const newStatus = member.status || 'left';
        const isNowMember = ['member', 'administrator', 'creator'].includes(newStatus) || (newStatus === 'restricted' && member.is_member === true);
        const wasMember = ['member', 'administrator', 'creator'].includes(oldStatus) || (oldStatus === 'restricted' && membership.old_chat_member?.is_member === true);
        if (isNowMember && !wasMember && !group.studentIds.includes(student.id)) {
          group.studentIds.push(student.id);
          db.groupEvents.unshift({ id: createId('ev'), groupId: group.id, studentId: student.id, type: 'joined', description: `${group.name} Telegram guruhiga kirdi`, timestamp: nowIso });
          await saveDatabase(db);
        } else if (!isNowMember && wasMember && group.studentIds.includes(student.id)) {
          group.studentIds = group.studentIds.filter((id) => id !== student.id);
          db.groupEvents.unshift({ id: createId('ev'), groupId: group.id, studentId: student.id, type: 'left', description: `${group.name} Telegram guruhidan chiqdi`, timestamp: nowIso });
          await saveDatabase(db);
        }
      }
    }

    if (!msg) { res.json({ ok: true }); return; }

    if (group && Array.isArray(msg.new_chat_members)) {
      for (const member of msg.new_chat_members) {
        const student = db.users.find((u) => u.telegramId === member.id && u.role === 'student');
        if (student && !group.studentIds.includes(student.id)) {
          group.studentIds.push(student.id);
          db.groupEvents.unshift({
            id: createId('ev'), groupId: group.id, studentId: student.id,
            type: 'joined', description: `${group.name} Telegram guruhiga kirdi`, timestamp: nowIso,
          });
        }
      }
      await saveDatabase(db);
    }

    if (group && msg.left_chat_member?.id) {
      const student = db.users.find((u) => u.telegramId === msg.left_chat_member?.id);
      if (student && group.studentIds.includes(student.id)) {
        group.studentIds = group.studentIds.filter((id) => id !== student.id);
        db.groupEvents.unshift({
          id: createId('ev'), groupId: group.id, studentId: student.id,
          type: 'left', description: `${group.name} Telegram guruhidan chiqib ketdi`, timestamp: nowIso,
        });
        await saveDatabase(db);
      }
    }

    if (group && msg.from?.id && msg.text && !msg.text.startsWith('/')) {
      const student = db.users.find((u) => u.telegramId === msg.from?.id && u.role === 'student');
      const lastActivity = student ? db.groupEvents.find((event) =>
        event.groupId === group.id && event.studentId === student.id && event.type === 'chat_active'
      ) : undefined;
      const lastActivityAt = lastActivity ? new Date(lastActivity.timestamp).getTime() : 0;
      if (student && (!lastActivityAt || Date.now() - lastActivityAt >= 15 * 60 * 1000)) {
        db.groupEvents.unshift({
          id: createId('ev'), groupId: group.id, studentId: student.id,
          type: 'chat_active', description: 'Telegram guruhda faol xabar yozdi',
          deltaActivity: 4, timestamp: nowIso,
        });
        await saveDatabase(db);
      }
    }

    if (msg.chat?.id && msg.text) {
      const command = msg.text.trim().split(/\s+/, 1)[0].split('@')[0].toLowerCase();
      const senderId = msg.from?.id;
      const appUrl = process.env.APP_URL || '';
      const canLaunchMiniApp = Boolean(appUrl && msg.chat?.type === 'private');
      if (command === '/start') {
        await dispatchTelegramMessage(
          msg.chat.id,
          `Assalomu alaykum! Kurator Assistant botiga xush kelibsiz.${canLaunchMiniApp ? '\nMini App ilovasini ochish uchun pastdagi tugmani bosing.' : ''}`,
          canLaunchMiniApp ? { inline_keyboard: [[{ text: 'Kurator Assistantni ochish', web_app: { url: appUrl } }]] } : undefined,
        );
      } else if (command === '/myid' && senderId) {
        await dispatchTelegramMessage(msg.chat.id, `Sizning Telegram ID raqamingiz: ${senderId}`);
      } else if (command === '/groupid' && msg.chat?.id) {
        await dispatchTelegramMessage(msg.chat.id, `Guruh ID: ${msg.chat.id}\nNomi: ${msg.chat.title || 'Noma’lum'}`);
      } else if (command === '/help') {
        await dispatchTelegramMessage(msg.chat.id, 'Buyruqlar:\n/start — Mini Appni ochish\n/myid — Telegram ID ni olish\n/groupid — guruh ID sini olish\n/help — yordam');
      }
    }

    res.json({ ok: true });
  });

  // Central error handler for both synchronous and async Express routes.
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) { next(error); return; }
    console.error('API xatosi:', error instanceof Error ? error.message : error);
    res.status(500).json({ error: 'Serverda kutilmagan xatolik yuz berdi. Keyinroq qayta urinib ko‘ring.' });
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kurator Assistant server running on port ${PORT}`);
  });
  const stopPaymentScheduler = startPaymentReminderScheduler();
  void configureTelegramWebhook();
  const shutdown = () => server.close(async () => {
    stopPaymentScheduler();
    await closeDatabase();
    process.exit(0);
  });
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

initializeDatabase().then(createAppServer).catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
