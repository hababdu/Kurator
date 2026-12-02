import { Pool } from 'pg';
import type { AppDatabase } from '../src/types.ts';


function createSeedDatabase(): AppDatabase {
  const now = Date.now();
  const day = 86_400_000;
  const isoAgo = (daysAgo: number, hoursAgo = 0) =>
    new Date(now - daysAgo * day - hoursAgo * 3_600_000).toISOString();
  const isoFuture = (daysAhead: number) =>
    new Date(now + daysAhead * day).toISOString();

  return {
    users: [
      {
        id: 'u-admin-1',
        telegramId: 100001,
        username: '@dilnoza_kurator',
        fullName: 'Dilnoza Rahimova',
        role: 'admin',
        phone: '+998 90 124 88 00',
        avatarColor: '#3390EC',
        specialty: 'Bosh Kurator',
        createdAt: isoAgo(90),
      },
      {
        id: 'u-teacher-1',
        telegramId: 200001,
        username: '@sardor_dev',
        fullName: 'Sardorbek Alimov',
        role: 'teacher',
        phone: '+998 93 412 19 20',
        avatarColor: '#31B545',
        specialty: 'Frontend & React',
        createdAt: isoAgo(75),
      },
      {
        id: 'u-teacher-2',
        telegramId: 200002,
        username: '@madina_ielts',
        fullName: 'Madina Karimova',
        role: 'teacher',
        phone: '+998 97 745 30 11',
        avatarColor: '#9C5DE0',
        specialty: 'IELTS & Academic English',
        createdAt: isoAgo(65),
      },
      {
        id: 'u-student-1',
        telegramId: 300001,
        username: '@azamat_coder',
        fullName: 'Azamat Toshmatov',
        role: 'student',
        phone: '+998 90 551 12 34',
        avatarColor: '#3390EC',
        createdAt: isoAgo(45),
      },
      {
        id: 'u-student-2',
        telegramId: 300002,
        username: '@kamola_ui',
        fullName: 'Kamola Rustamova',
        role: 'student',
        phone: '+998 91 334 77 18',
        avatarColor: '#E85D75',
        createdAt: isoAgo(45),
      },
      {
        id: 'u-student-3',
        telegramId: 300003,
        username: '@jasur_js',
        fullName: 'Jasurbek Qodirov',
        role: 'student',
        phone: '+998 94 612 09 45',
        avatarColor: '#F59E0B',
        createdAt: isoAgo(44),
      },
      {
        id: 'u-student-4',
        telegramId: 300004,
        username: '@sevara_eng',
        fullName: 'Sevara Mirzayeva',
        role: 'student',
        phone: '+998 99 802 44 10',
        avatarColor: '#0EA5E9',
        createdAt: isoAgo(40),
      },
      {
        id: 'u-student-5',
        telegramId: 300005,
        username: '@bobur_backend',
        fullName: 'Boburjon Yusupov',
        role: 'student',
        phone: '+998 90 918 55 21',
        avatarColor: '#31B545',
        createdAt: isoAgo(38),
      },
      {
        id: 'u-student-6',
        telegramId: 300006,
        username: '@mohira_study',
        fullName: 'Mohira Abdullayeva',
        role: 'student',
        phone: '+998 93 201 66 78',
        avatarColor: '#EC4899',
        createdAt: isoAgo(35),
      },
      {
        id: 'u-student-7',
        telegramId: 300007,
        username: '@umid_design',
        fullName: 'Umidjon Xolmatov',
        role: 'student',
        phone: '+998 95 400 11 92',
        avatarColor: '#6366F1',
        createdAt: isoAgo(32),
      },
      {
        id: 'u-student-8',
        telegramId: 300008,
        username: '@nodira_ielts',
        fullName: 'Nodira Ismoilova',
        role: 'student',
        phone: '+998 91 774 33 05',
        avatarColor: '#14B8A6',
        createdAt: isoAgo(30),
      },
    ],
    groups: [
      {
        id: 'g-fe-14',
        name: 'Frontend Bootcamp #14',
        subject: 'React, TypeScript va UI arxitektura',
        telegramChatId: '-1002148930412',
        telegramHandle: '@kurator_fe14',
        botConnected: true,
        teacherId: 'u-teacher-1',
        studentIds: ['u-student-1', 'u-student-2', 'u-student-3', 'u-student-5', 'u-student-7'],
        schedule: 'Du · Chor · Jum — 19:00',
        monthlyFee: 1_200_000,
        createdAt: isoAgo(45),
      },
      {
        id: 'g-ielts-22',
        name: 'IELTS Intensive #22',
        subject: 'Academic Writing & Speaking 7.5+',
        telegramChatId: '-1002194011884',
        telegramHandle: '@kurator_ielts22',
        botConnected: true,
        teacherId: 'u-teacher-2',
        studentIds: ['u-student-4', 'u-student-6', 'u-student-8'],
        schedule: 'Se · Pay · Shan — 17:30',
        monthlyFee: 950_000,
        createdAt: isoAgo(38),
      },
    ],
    lessons: [
      {
        id: 'l-fe-1',
        groupId: 'g-fe-14',
        lessonNumber: 1,
        title: 'Responsive Grid va Telegram Mini App UI',
        topicSummary: "Viewport moslashuvi, Flexbox/Grid va Telegram rang o'zgaruvchilari bilan ishlash.",
        heldAt: isoAgo(8),
        status: 'completed',
        attendance: {
          'u-student-1': { status: 'present', activityScore: 95 },
          'u-student-2': { status: 'present', activityScore: 92 },
          'u-student-3': { status: 'late', activityScore: 52 },
          'u-student-5': { status: 'present', activityScore: 84 },
          'u-student-7': { status: 'absent', activityScore: 25 },
        },
      },
      {
        id: 'l-fe-2',
        groupId: 'g-fe-14',
        lessonNumber: 2,
        title: 'React State, Hooklar va API Integratsiya',
        topicSummary: "Server bilan ma'lumot almashish, form validatsiya va xatoliklarni boshqarish.",
        heldAt: isoAgo(4),
        status: 'completed',
        attendance: {
          'u-student-1': { status: 'present', activityScore: 98 },
          'u-student-2': { status: 'present', activityScore: 90 },
          'u-student-3': { status: 'absent', activityScore: 30 },
          'u-student-5': { status: 'present', activityScore: 88 },
          'u-student-7': { status: 'absent', activityScore: 20 },
        },
      },
      {
        id: 'l-fe-3',
        groupId: 'g-fe-14',
        lessonNumber: 3,
        title: 'TypeScript Generics va Form Arxitekturasi',
        topicSummary: "Kuchli tiplashtirish va real loyiha komponentlarini ajratish.",
        heldAt: isoAgo(1),
        status: 'completed',
        attendance: {
          'u-student-1': { status: 'present', activityScore: 94 },
          'u-student-2': { status: 'present', activityScore: 96 },
          'u-student-3': { status: 'present', activityScore: 58 },
          'u-student-5': { status: 'late', activityScore: 76 },
          'u-student-7': { status: 'absent', activityScore: 15 },
        },
      },
      {
        id: 'l-ielts-1',
        groupId: 'g-ielts-22',
        lessonNumber: 1,
        title: 'Task 2 Essay Structure & Coherence',
        topicSummary: "Opinion va Discussion esselar uchun tezis va paragraf tuzish texnikasi.",
        heldAt: isoAgo(5),
        status: 'completed',
        attendance: {
          'u-student-4': { status: 'present', activityScore: 91 },
          'u-student-6': { status: 'absent', activityScore: 35 },
          'u-student-8': { status: 'present', activityScore: 89 },
        },
      },
      {
        id: 'l-ielts-2',
        groupId: 'g-ielts-22',
        lessonNumber: 2,
        title: 'Speaking Part 2 Cue Card & Fluency',
        topicSummary: "2 daqiqalik nutqni strukturalash va tabiiy bog'lovchilar ishlatish.",
        heldAt: isoAgo(2),
        status: 'completed',
        attendance: {
          'u-student-4': { status: 'present', activityScore: 94 },
          'u-student-6': { status: 'late', activityScore: 48 },
          'u-student-8': { status: 'present', activityScore: 92 },
        },
      },
    ],
    assignments: [
      {
        id: 'a-fe-1',
        groupId: 'g-fe-14',
        lessonId: 'l-fe-1',
        teacherId: 'u-teacher-1',
        title: 'Mobil kartochka wireframe va layout chizish',
        description:
          "Rasmda ko'rsatilgan 4 ustunli mobil kartochka maketini HTML/Tailwind CSS da yig'ib, skrinshot yoki havola yuboring.",
        contentType: 'rasm',
        attachmentUrl: '/src/assets/images/assignment_ui_wireframe_1796220904588.jpg',
        attachmentName: 'wireframe_maket.jpg',
        maxPoints: 100,
        deadline: isoAgo(2),
        createdAt: isoAgo(8),
      },
      {
        id: 'a-fe-2',
        groupId: 'g-fe-14',
        lessonId: 'l-fe-2',
        teacherId: 'u-teacher-1',
        title: 'API dan ro‘yxat yuklovchi React komponent',
        description:
          "Fetch orqali ma'lumot yuklaydigan, loading va error holatlarini ko'rsatadigan komponent yozing va qisqa tushuntirish bering.",
        contentType: 'matn',
        maxPoints: 100,
        deadline: isoFuture(2),
        createdAt: isoAgo(4),
      },
      {
        id: 'a-fe-3',
        groupId: 'g-fe-14',
        lessonId: 'l-fe-3',
        teacherId: 'u-teacher-1',
        title: 'TypeScript interfeyslar bo‘yicha texnik topshiriq',
        description:
          "Biriktirilgan spetsifikatsiyaga asosan User va Order tiplarini yozing.",
        contentType: 'fayl',
        attachmentName: 'ts_generics_vazifa_v3.pdf',
        maxPoints: 100,
        deadline: isoFuture(4),
        createdAt: isoAgo(1),
      },
      {
        id: 'a-ielts-1',
        groupId: 'g-ielts-22',
        lessonId: 'l-ielts-1',
        teacherId: 'u-teacher-2',
        title: 'Technology & Education — 250 so‘zlik Essay',
        description:
          "Namunaviy reja asosida Introduction, 2 ta Body paragraf va Conclusion yozing.",
        contentType: 'rasm',
        attachmentUrl: '/src/assets/images/lesson_english_speaking_1796220905731.jpg',
        attachmentName: 'ielts_essay_outline.jpg',
        maxPoints: 100,
        deadline: isoAgo(1),
        createdAt: isoAgo(5),
      },
      {
        id: 'a-ielts-2',
        groupId: 'g-ielts-22',
        lessonId: 'l-ielts-2',
        teacherId: 'u-teacher-2',
        title: 'Speaking Part 2 — 2 daqiqalik video javob',
        description:
          '"Describe a skill you learned recently" mavzusida 2 daqiqalik video yozib botga yuklang.',
        contentType: 'video',
        attachmentName: 'cue_card_namuna_video.mp4',
        maxPoints: 100,
        deadline: isoFuture(3),
        createdAt: isoAgo(2),
      },
    ],
    submissions: [
      {
        id: 'sub-1',
        assignmentId: 'a-fe-1',
        groupId: 'g-fe-14',
        studentId: 'u-student-1',
        contentType: 'rasm',
        textAnswer: 'Tailwind grid-cols-2 md:grid-cols-4 bilan to‘liq moslashuvchan qilib topshirdim.',
        attachmentUrl: '/src/assets/images/assignment_ui_wireframe_1796220904588.jpg',
        attachmentName: 'azamat_layout_result.jpg',
        submittedAt: isoAgo(5),
        status: 'graded',
        score: 96,
        teacherFeedback: "Juda toza kod va oraliq masofalar aniq bajarilgan!",
        gradedAt: isoAgo(4),
        gradedBy: 'u-teacher-1',
      },
      {
        id: 'sub-2',
        assignmentId: 'a-fe-1',
        groupId: 'g-fe-14',
        studentId: 'u-student-2',
        contentType: 'matn',
        textAnswer: 'Barcha kartochkalar va dark-mode ranglari tayyorlandi.',
        submittedAt: isoAgo(5),
        status: 'graded',
        score: 92,
        teacherFeedback: "Ajoyib! Faqat mobil kenglikda padding biroz kichikroq bo'lsa yanada qulay bo'ladi.",
        gradedAt: isoAgo(4),
        gradedBy: 'u-teacher-1',
      },
      {
        id: 'sub-3',
        assignmentId: 'a-fe-1',
        groupId: 'g-fe-14',
        studentId: 'u-student-3',
        contentType: 'matn',
        textAnswer: 'Faqat asosiy sarlavha va 2 ta kartani ulgurdim.',
        submittedAt: isoAgo(3),
        status: 'graded',
        score: 44,
        teacherFeedback: "Vazifa to'liq tugallanmagan, qayta ko'rib chiqish kerak.",
        gradedAt: isoAgo(2),
        gradedBy: 'u-teacher-1',
      },
      {
        id: 'sub-4',
        assignmentId: 'a-fe-1',
        groupId: 'g-fe-14',
        studentId: 'u-student-5',
        contentType: 'fayl',
        textAnswer: 'Zip arxivda barcha komponentlar biriktirildi.',
        attachmentName: 'bobur_card_grid.zip',
        submittedAt: isoAgo(4),
        status: 'graded',
        score: 85,
        teacherFeedback: "Yaxshi natija, semantik teglar to'g'ri tanlangan.",
        gradedAt: isoAgo(3),
        gradedBy: 'u-teacher-1',
      },
      {
        id: 'sub-5',
        assignmentId: 'a-fe-2',
        groupId: 'g-fe-14',
        studentId: 'u-student-1',
        contentType: 'matn',
        textAnswer: 'useEffect va AbortController bilan xavfsiz fetch hook yozdim.',
        submittedAt: isoAgo(1),
        status: 'graded',
        score: 94,
        teacherFeedback: "AbortController ishlatilgani juda to'g'ri yondashuv!",
        gradedAt: isoAgo(0, 10),
        gradedBy: 'u-teacher-1',
      },
      {
        id: 'sub-6',
        assignmentId: 'a-fe-2',
        groupId: 'g-fe-14',
        studentId: 'u-student-2',
        contentType: 'fayl',
        textAnswer: 'React komponent va error boundary fayllari yuklandi.',
        attachmentName: 'kamola_api_hook.tsx',
        submittedAt: isoAgo(0, 6),
        status: 'pending',
      },
      {
        id: 'sub-7',
        assignmentId: 'a-fe-2',
        groupId: 'g-fe-14',
        studentId: 'u-student-5',
        contentType: 'matn',
        textAnswer: 'Loading skeleton va qayta urinish tugmasi bilan tayyorladim.',
        submittedAt: isoAgo(0, 3),
        status: 'pending',
      },
      {
        id: 'sub-8',
        assignmentId: 'a-ielts-1',
        groupId: 'g-ielts-22',
        studentId: 'u-student-4',
        contentType: 'matn',
        textAnswer: "Technology has reshaped modern education in both positive and challenging ways...",
        submittedAt: isoAgo(2),
        status: 'graded',
        score: 88,
        teacherFeedback: "Cohesion yaxshi, 7.5 darajadagi lug'at ishlatilgan.",
        gradedAt: isoAgo(1),
        gradedBy: 'u-teacher-2',
      },
      {
        id: 'sub-9',
        assignmentId: 'a-ielts-1',
        groupId: 'g-ielts-22',
        studentId: 'u-student-6',
        contentType: 'matn',
        textAnswer: "I think technology is good for students because...",
        submittedAt: isoAgo(1),
        status: 'graded',
        score: 46,
        teacherFeedback: "So'zlar soni 160 ta, akademik uslub va misollar yetarli emas.",
        gradedAt: isoAgo(0, 12),
        gradedBy: 'u-teacher-2',
      },
      {
        id: 'sub-10',
        assignmentId: 'a-ielts-1',
        groupId: 'g-ielts-22',
        studentId: 'u-student-8',
        contentType: 'fayl',
        textAnswer: 'Essay PDF ko‘rinishida biriktirildi.',
        attachmentName: 'nodira_task2_essay.pdf',
        submittedAt: isoAgo(0, 4),
        status: 'pending',
      },
    ],
    challenges: [
      {
        id: 'ch-1',
        title: '7 kunlik Toza Kod va UI Sprint Chelenji',
        type: 'chelenj',
        description:
          "Har kuni kamida 1 ta komponent yoki mini-interfeys yaratib guruhga yuklash. Eng tartibli va kreativ 2 nafar g'olib qo'shimcha ball oladi.",
        rules:
          "1) Barcha topshiriqlar TypeScript da bo'lishi shart. 2) Har bir guruhda ustoz 2 tagacha g'olibni tanlashi mumkin.",
        bonusPoints: 50,
        maxWinners: 2,
        groupIds: ['g-fe-14'],
        bannerUrl: '/src/assets/images/challenge_coding_sprint_1796220904747.jpg',
        deadline: isoFuture(5),
        status: 'active',
        createdBy: 'u-admin-1',
        createdAt: isoAgo(6),
        entries: [
          {
            id: 'ce-1',
            groupId: 'g-fe-14',
            studentId: 'u-student-1',
            note: 'Telegram uslubidagi chat va profiling komponentini yukladim.',
            submittedAt: isoAgo(1),
          },
          {
            id: 'ce-2',
            groupId: 'g-fe-14',
            studentId: 'u-student-2',
            note: 'Animatsiyali to‘lov kartasi va dark-mode palitrasini topshirdim.',
            submittedAt: isoAgo(0, 15),
          },
        ],
        winnersByGroup: {},
      },
      {
        id: 'ch-2',
        title: 'Speaking Marathon — 3 daqiqa uzluksiz nutq',
        type: 'konkurs',
        description:
          "IELTS guruhida talaffuz, ravonlik va boy lug'at bo'yicha ochiq konkurs. G'oliblar 40 ball bilan taqdirlanadi.",
        rules: "Har bir guruhda 2 nafargacha g'olib ustoz tomonidan aniqlanadi.",
        bonusPoints: 40,
        maxWinners: 2,
        groupIds: ['g-ielts-22'],
        deadline: isoAgo(1),
        status: 'completed',
        createdBy: 'u-admin-1',
        createdAt: isoAgo(12),
        entries: [
          {
            id: 'ce-3',
            groupId: 'g-ielts-22',
            studentId: 'u-student-4',
            note: 'Part 2 & Part 3 video nutqim yuklandi.',
            submittedAt: isoAgo(3),
          },
          {
            id: 'ce-4',
            groupId: 'g-ielts-22',
            studentId: 'u-student-8',
            note: 'Audio + matnli transkripsiya biriktirildi.',
            submittedAt: isoAgo(2),
          },
        ],
        winnersByGroup: {
          'g-ielts-22': [
            {
              studentId: 'u-student-4',
              awardedPoints: 40,
              place: 1,
              awardedBy: 'u-teacher-2',
              awardedAt: isoAgo(1),
            },
            {
              studentId: 'u-student-8',
              awardedPoints: 40,
              place: 2,
              awardedBy: 'u-teacher-2',
              awardedAt: isoAgo(1),
            },
          ],
        },
      },
    ],
    groupEvents: [
      {
        id: 'ev-1',
        groupId: 'g-fe-14',
        studentId: 'u-student-1',
        type: 'joined',
        description: 'Frontend Bootcamp #14 Telegram guruhiga qo‘shildi',
        timestamp: isoAgo(45),
      },
      {
        id: 'ev-2',
        groupId: 'g-fe-14',
        studentId: 'u-student-1',
        type: 'chat_active',
        description: 'Guruh muhokamasida 14 ta savol-javobda faol qatnashdi',
        deltaActivity: 12,
        timestamp: isoAgo(2),
      },
      {
        id: 'ev-3',
        groupId: 'g-fe-14',
        studentId: 'u-student-2',
        type: 'joined',
        description: 'Frontend Bootcamp #14 Telegram guruhiga qo‘shildi',
        timestamp: isoAgo(45),
      },
      {
        id: 'ev-4',
        groupId: 'g-fe-14',
        studentId: 'u-student-3',
        type: 'lesson_missed',
        description: '2-darsda sababsiz qatnashmadi',
        timestamp: isoAgo(4),
      },
      {
        id: 'ev-5',
        groupId: 'g-fe-14',
        studentId: 'u-student-7',
        type: 'joined',
        description: 'Frontend Bootcamp #14 guruhiga qo‘shildi',
        timestamp: isoAgo(32),
      },
      {
        id: 'ev-6',
        groupId: 'g-fe-14',
        studentId: 'u-student-7',
        type: 'left',
        description: 'Telegram guruhdan chiqib ketdi (bot qayd etdi)',
        timestamp: isoAgo(1, 5),
      },
      {
        id: 'ev-7',
        groupId: 'g-ielts-22',
        studentId: 'u-student-6',
        type: 'lesson_missed',
        description: '1-darsda ishtirok etmadi, vazifa kechikdi',
        timestamp: isoAgo(5),
      },
    ],
    payments: [
      {
        id: 'pay-1',
        studentId: 'u-student-1',
        groupId: 'g-fe-14',
        monthLabel: '2026-12',
        amount: 1_200_000,
        dueDate: isoAgo(2),
        status: 'paid',
        paidAt: isoAgo(3),
      },
      {
        id: 'pay-2',
        studentId: 'u-student-2',
        groupId: 'g-fe-14',
        monthLabel: '2026-12',
        amount: 1_200_000,
        dueDate: isoAgo(1),
        status: 'paid',
        paidAt: isoAgo(2),
      },
      {
        id: 'pay-3',
        studentId: 'u-student-3',
        groupId: 'g-fe-14',
        monthLabel: '2026-12',
        amount: 1_200_000,
        dueDate: isoAgo(3),
        status: 'overdue',
        lastRemindedAt: isoAgo(1),
      },
      {
        id: 'pay-4',
        studentId: 'u-student-5',
        groupId: 'g-fe-14',
        monthLabel: '2026-12',
        amount: 1_200_000,
        dueDate: isoFuture(2),
        status: 'upcoming',
      },
      {
        id: 'pay-5',
        studentId: 'u-student-7',
        groupId: 'g-fe-14',
        monthLabel: '2026-12',
        amount: 1_200_000,
        dueDate: isoAgo(4),
        status: 'overdue',
      },
      {
        id: 'pay-6',
        studentId: 'u-student-4',
        groupId: 'g-ielts-22',
        monthLabel: '2026-12',
        amount: 950_000,
        dueDate: isoAgo(1),
        status: 'paid',
        paidAt: isoAgo(1),
      },
      {
        id: 'pay-7',
        studentId: 'u-student-6',
        groupId: 'g-ielts-22',
        monthLabel: '2026-12',
        amount: 950_000,
        dueDate: isoFuture(1),
        status: 'upcoming',
      },
      {
        id: 'pay-8',
        studentId: 'u-student-8',
        groupId: 'g-ielts-22',
        monthLabel: '2026-12',
        amount: 950_000,
        dueDate: isoAgo(2),
        status: 'paid',
        paidAt: isoAgo(2),
      },
    ],
    reminderSettings: {
      paymentDaysBefore: [3, 1, 0],
      overdueRepeatDays: 2,
      paymentTemplate:
        "Hurmatli {ism}, {guruh} guruhi uchun {oy} oylik to'lov ({summa}) muddati yaqinlashdi. Iltimos, o'z vaqtida amalga oshiring.",
      lessonReminderMinutesBefore: 60,
      lowActivityThreshold: 55,
      lowMasteryThreshold: 60,
      autoNotifyTeachersOnPendingGrading: true,
      autoNotifyStudentsOnHomework: true,
    },
    botNotifications: [
      {
        id: 'bn-1',
        targetRole: 'student',
        targetUserId: 'u-student-3',
        groupId: 'g-fe-14',
        category: 'payment',
        title: "To'lov eslatmasi yuborildi",
        message:
          "Hurmatli Jasurbek Qodirov, Frontend Bootcamp #14 guruhi uchun dekabr oyi to'lovi (1 200 000 so'm) muddati o'tdi.",
        deliveredToTelegram: true,
        createdAt: isoAgo(1),
      },
      {
        id: 'bn-2',
        targetRole: 'teacher',
        targetUserId: 'u-teacher-1',
        groupId: 'g-fe-14',
        category: 'homework',
        title: 'Tekshirilmagan vazifalar bor',
        message:
          "Sardorbek Alimov, Frontend Bootcamp #14 guruhida 2 ta yangi topshirilgan uy vazifasi baholashni kutmoqda.",
        deliveredToTelegram: true,
        createdAt: isoAgo(0, 3),
      },
      {
        id: 'bn-3',
        targetRole: 'student',
        targetUserId: 'u-student-6',
        groupId: 'g-ielts-22',
        category: 'at_risk',
        title: "Faollik va o'zlashtirish ogohlantirishi",
        message:
          "Mohira Abdullayeva, oxirgi darsdagi natijangiz 46% ni tashkil etdi. Ustoz Madina Karimova bilan qo'shimcha mashg'ulot belgilang.",
        deliveredToTelegram: true,
        createdAt: isoAgo(0, 8),
      },
    ],
  };
}

let cachedDb: AppDatabase | null = null;
let pool: Pool | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function emptyDatabase(): AppDatabase {
  return {
    users: [], groups: [], lessons: [], assignments: [], submissions: [],
    challenges: [], groupEvents: [], payments: [],
    reminderSettings: {
      paymentDaysBefore: [3, 1, 0], overdueRepeatDays: 2,
      paymentTemplate: "Hurmatli {ism}, {guruh} guruhi uchun {oy} oylik to'lov ({summa}) muddati yaqinlashdi.",
      lessonReminderMinutesBefore: 60, lowActivityThreshold: 55,
      lowMasteryThreshold: 60, autoNotifyTeachersOnPendingGrading: true,
      autoNotifyStudentsOnHomework: true,
    },
    botNotifications: [],
  };
}

export async function initializeDatabase(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL sozlanmagan. PostgreSQL ulanishi talab qilinadi.');
  pool = new Pool({
    connectionString: databaseUrl,
    ssl: /localhost|127\.0\.0\.1/.test(databaseUrl) ? false : { rejectUnauthorized: false },
    max: Number(process.env.DB_POOL_SIZE || 5),
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
  });
  await pool.query(`CREATE TABLE IF NOT EXISTS kurator_app_state (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  const existing = await pool.query('SELECT data FROM kurator_app_state WHERE id = 1');
  if (existing.rows.length) {
    cachedDb = existing.rows[0].data as AppDatabase;
  } else {
    // Demo ma'lumotlar faqat ataylab yoqilgan lokal ishlab chiqish rejimida yaratiladi.
    const initial = process.env.DEV_DEMO_DATA === 'true' && process.env.NODE_ENV !== 'production' ? createSeedDatabase() : emptyDatabase();
    await pool.query(
      'INSERT INTO kurator_app_state (id, data) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING',
      [JSON.stringify(initial)],
    );
    const stored = await pool.query('SELECT data FROM kurator_app_state WHERE id = 1');
    cachedDb = stored.rows[0].data as AppDatabase;
  }

  // Har bir ishga tushishda bootstrap administratorlarini tekshiramiz.
  const bootstrapIds = (process.env.BOOTSTRAP_ADMIN_TELEGRAM_IDS || '')
    .split(',').map((value) => Number(value.trim())).filter((value) => Number.isSafeInteger(value) && value > 0);
  let bootstrapChanged = false;
  for (const telegramId of bootstrapIds) {
    if (!cachedDb.users.some((user) => user.telegramId === telegramId)) {
      cachedDb.users.push({
        id: `u-admin-${telegramId}`, telegramId, username: `@tg_${telegramId}`,
        fullName: `Administrator ${telegramId}`, role: 'admin', avatarColor: '#3390EC',
        createdAt: new Date().toISOString(),
      });
      bootstrapChanged = true;
    }
  }
  if (bootstrapChanged) {
    await pool.query('UPDATE kurator_app_state SET data = $1::jsonb, updated_at = NOW() WHERE id = 1', [JSON.stringify(cachedDb)]);
  }
  if (process.env.NODE_ENV === 'production' && !cachedDb.users.some((user) => user.role === 'admin')) {
    throw new Error('Administrator topilmadi. BOOTSTRAP_ADMIN_TELEGRAM_IDS ga Telegram ID kiriting.');
  }
  pool.on('error', (error) => console.error('PostgreSQL pool xatosi:', error.message));
}

export async function checkDatabaseConnection(): Promise<boolean> {
  if (!pool) return false;
  await pool.query('SELECT 1');
  return true;
}

export function loadDatabase(): AppDatabase {
  if (!cachedDb) throw new Error("Ma'lumotlar bazasi hali ishga tushirilmagan");
  return cachedDb;
}

export async function saveDatabase(db: AppDatabase): Promise<void> {
  if (!pool) throw new Error('PostgreSQL ulanishi mavjud emas');
  db.groupEvents = db.groupEvents.slice(0, 5000);
  db.botNotifications = db.botNotifications.slice(0, 500);
  cachedDb = db;
  // Yozuvlar navbat bilan bajariladi: bitta jarayondagi parallel API chaqiruvlari
  // JSONB holatini bir-birining ustidan yozib yubormaydi.
  writeQueue = writeQueue.catch(() => undefined).then(async () => {
    await pool!.query(
      `INSERT INTO kurator_app_state (id, data, updated_at) VALUES (1, $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [JSON.stringify(db)],
    );
  });
  await writeQueue;
}

export async function closeDatabase(): Promise<void> {
  await writeQueue;
  if (pool) await pool.end();
  pool = null;
}

export async function resetDatabase(): Promise<AppDatabase> {
  const seed = createSeedDatabase();
  await saveDatabase(seed);
  return seed;
}
