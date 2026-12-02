# Kurator Assistant

Telegram Mini App for curator, teacher and student workflows. React + TypeScript + Vite frontend, Express API and PostgreSQL persistence.

## Talablar
- Node.js 20.19+ yoki 22.12+
- PostgreSQL 14+ (Neon yoki Render PostgreSQL mos)
- Telegram BotFather token

## Lokal ishga tushirish
1. `npm install --include=dev`
2. `.env.example` nusxasini `.env` qiling va `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `SESSION_SECRET` qiymatlarini kiriting.
3. Birinchi administrator Telegram ID sini `BOOTSTRAP_ADMIN_TELEGRAM_IDS` ga kiriting.
4. `npm run dev`

Lokal brauzerda Telegramsiz demo ko‘rish kerak bo‘lsa, faqat lokal `.env` faylida `DEV_AUTH_ENABLED=true` va `DEV_DEMO_DATA=true` ni yoqing. Production muhitida bu qiymatlar `false` bo‘lishi shart.

## Build va ishga tushirish
- `npm run typecheck` — TypeScript tekshiruvi
- `npm run build` — frontend build
- `npm start` — Express + Vite production build
- `GET /healthz` — PostgreSQL bilan birga readiness tekshiruvi

## Render sozlamalari
- Build command: `npm install --include=dev && npm run build`
- Start command: `npm start`
- `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `SESSION_SECRET`, `APP_URL`, `BOOTSTRAP_ADMIN_TELEGRAM_IDS` environment variables kerak.
- `NODE_ENV=production`
- Health check path: `/healthz`

## Telegram webhook
Server `APP_URL` va `TELEGRAM_WEBHOOK_SECRET` orqali webhookni ishga tushganda avtomatik sozlaydi (`/api/telegram/webhook`). Botni tegishli Telegram guruhlariga administrator sifatida qo‘shing; `chat_member` yangilanishlari shu orqali qabul qilinadi. Botdagi `/start`, `/myid`, `/groupid` va `/help` buyruqlari mavjud.

## Ma'lumotlar va xavfsizlik
- Ilova holati PostgreSQL JSONB jadvalida saqlanadi; lokal JSON faylga fallback yo‘q. Hozirgi holat bitta server instance uchun mo‘ljallangan; Render’da bitta instance ishlating.
- Telegram initData imzosi va 24 soatlik `auth_date` tekshiriladi. Sessiyalar 7 kundan keyin yaroqsiz bo‘ladi.
- Productionda Telegram initData talab qilinadi; `userId` orqali rol almashtirish faqat lokal DEV rejimida yoqiladi.
- Telegram xabari haqiqatan yetkazilgan deb faqat Telegram API muvaffaqiyatli javob berganida belgilanadi. Guruh qo‘shishda server botning administrator huquqini tekshiradi.
- Oylik to‘lov eslatmalari har soatda tekshiriladi; belgilangan muddatdan oldin va kechikkan to‘lovlar uchun eslatmalar avtomatik yuboriladi. Eslatmalar uchun bitta server instance ishlashi kerak.
- Har bir yangi foydalanuvchi uchun Telegram ID kiritilishi shart. Foydalanuvchi botda `/myid` buyrug‘i orqali ID sini olishi mumkin.
