import type { AppState, Booking, LedgerEntry, Member, Offer, Rating } from '../types/skillswap.ts';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function isoOffset(baseMs: number, offsetMs: number): string {
  // Snap minutes cleanly for human-friendly times while preserving exact relative offsets
  return new Date(baseMs + offsetMs).toISOString();
}

function futureDayHourIso(baseMs: number, daysAhead: number, hour24: number, minute: number = 0): string {
  const d = new Date(baseMs + daysAhead * DAY);
  d.setHours(hour24, minute, 0, 0);
  if (d.getTime() <= baseMs + 30 * MIN) {
    d.setTime(d.getTime() + DAY);
  }
  return d.toISOString();
}

export function createSeedState(nowMs: number = Date.now(), preservedRollNumber?: string): AppState {
  const members: Member[] = [
    {
      id: 'm-aman',
      name: 'Aman Verma',
      major: 'Computer Science',
      year: '2nd Year',
      bio: 'Enjoys building frontend tools, solving DSA puzzles, and learning acoustic guitar.',
      initials: 'AV',
      avatarTone: 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200',
    },
    {
      id: 'm-priya',
      name: 'Priya Nair',
      major: 'Product Design',
      year: '3rd Year',
      bio: 'Designs student apps and pitch decks; currently brushing up on Git and Figma systems.',
      initials: 'PN',
      avatarTone: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
    },
    {
      id: 'm-kabir',
      name: 'Kabir Sharma',
      major: 'Data Science',
      year: '3rd Year',
      bio: 'Loves databases, clean Python notebooks, and helping juniors ship their first projects.',
      initials: 'KS',
      avatarTone: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200',
    },
    {
      id: 'm-meera',
      name: 'Meera Joshi',
      major: 'Architecture & Visual Arts',
      year: '4th Year',
      bio: 'Sketches urban landscapes, teaches Figma workflows, and enjoys street photography.',
      initials: 'MJ',
      avatarTone: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
    },
    {
      id: 'm-rohan',
      name: 'Rohan Kulkarni',
      major: 'Mechanical Engineering',
      year: '3rd Year',
      bio: 'Plays acoustic guitar between lab sessions and helps first-years with calculus.',
      initials: 'RK',
      avatarTone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
    },
  ];

  // Shared future time slots to make overlap testing straightforward
  const tomorrow5pm = futureDayHourIso(nowMs, 1, 17, 0);
  const tomorrow6pm = futureDayHourIso(nowMs, 1, 18, 0);
  const day2At4pm = futureDayHourIso(nowMs, 2, 16, 0);
  const day2At5pm = futureDayHourIso(nowMs, 2, 17, 0);
  const day3At11am = futureDayHourIso(nowMs, 3, 11, 0);
  const day3At3pm = futureDayHourIso(nowMs, 3, 15, 0);
  const day4At6pm = futureDayHourIso(nowMs, 4, 18, 0);
  const day5At10am = futureDayHourIso(nowMs, 5, 10, 0);
  const day5At4pm = futureDayHourIso(nowMs, 5, 16, 0);
  const day6At2pm = futureDayHourIso(nowMs, 6, 14, 0);

  // Relative slots for immediate testing of 2-hour rule & post-start completion
  const started45mAgo = isoOffset(nowMs, -45 * MIN);
  const in1h10m = isoOffset(nowMs, 70 * MIN);
  const in5h15m = isoOffset(nowMs, 5 * HOUR + 15 * MIN);
  const yesterdayIso = isoOffset(nowMs, -26 * HOUR);

  const offers: Offer[] = [
    {
      id: 'off-react-hooks',
      title: 'React Hooks & State Patterns',
      description: 'Understand useState, useEffect, and custom hooks by refactoring a real component together.',
      mentorId: 'm-aman',
      category: 'Coding & Tech',
      level: 'Intermediate',
      duration: 60,
      creditCost: 3,
      createdAt: isoOffset(nowMs, -4 * DAY),
      slots: [
        { id: 'slot-rh-1', startTime: tomorrow5pm, bookedByBookingId: null },
        { id: 'slot-rh-2', startTime: day3At3pm, bookedByBookingId: null },
        { id: 'slot-rh-3', startTime: day5At4pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-git-clinic',
      title: 'Git & GitHub Branching Clinic',
      description: 'Stop fearing merge conflicts. Practice branches, pull requests, and clean commit history.',
      mentorId: 'm-kabir',
      category: 'Coding & Tech',
      level: 'Beginner',
      duration: 30,
      creditCost: 3,
      createdAt: isoOffset(nowMs, -5 * DAY),
      slots: [
        { id: 'slot-git-0', startTime: started45mAgo, bookedByBookingId: 'BK-1002' },
        { id: 'slot-git-1', startTime: tomorrow5pm, bookedByBookingId: null },
        { id: 'slot-git-2', startTime: day2At5pm, bookedByBookingId: null },
        { id: 'slot-git-3', startTime: day4At6pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-figma-auto',
      title: 'Figma Auto-Layout & Components',
      description: 'Build responsive card grids, reusable variants, and clean spacing scales in Figma.',
      mentorId: 'm-meera',
      category: 'Design & Media',
      level: 'Intermediate',
      duration: 60,
      creditCost: 3,
      createdAt: isoOffset(nowMs, -3 * DAY),
      slots: [
        { id: 'slot-fig-0', startTime: in1h10m, bookedByBookingId: 'BK-1003' },
        { id: 'slot-fig-1', startTime: tomorrow6pm, bookedByBookingId: null },
        { id: 'slot-fig-2', startTime: day3At11am, bookedByBookingId: null },
        { id: 'slot-fig-3', startTime: day6At2pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-sql-joins',
      title: 'SQL Joins & Query Tuning',
      description: 'Master INNER vs LEFT joins, GROUP BY aggregations, and indexing basics on real datasets.',
      mentorId: 'm-kabir',
      category: 'Coding & Tech',
      level: 'Intermediate',
      duration: 60,
      creditCost: 3,
      createdAt: isoOffset(nowMs, -4 * DAY),
      slots: [
        { id: 'slot-sql-0', startTime: in5h15m, bookedByBookingId: 'BK-1005' },
        { id: 'slot-sql-1', startTime: day2At4pm, bookedByBookingId: null },
        { id: 'slot-sql-2', startTime: day5At10am, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-watercolor',
      title: 'Watercolor Sketchbooking Basics',
      description: 'Learn washes, layering, and quick ink-and-wash urban sketches in one cozy session.',
      mentorId: 'm-meera',
      category: 'Music & Arts',
      level: 'Beginner',
      duration: 60,
      creditCost: 2,
      createdAt: isoOffset(nowMs, -6 * DAY),
      slots: [
        // Only slot is booked by Rohan (BK-1004), so this offer displays "Fully Booked"
        { id: 'slot-wc-1', startTime: day2At5pm, bookedByBookingId: 'BK-1004' },
      ],
    },
    {
      id: 'off-guitar-chords',
      title: 'Acoustic Guitar Chord Transitions',
      description: 'Smooth out barre chords, strumming tempo, and clean transitions between open shapes.',
      mentorId: 'm-rohan',
      category: 'Music & Arts',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      createdAt: isoOffset(nowMs, -3 * DAY),
      slots: [
        { id: 'slot-gtr-1', startTime: tomorrow5pm, bookedByBookingId: null },
        { id: 'slot-gtr-2', startTime: day2At4pm, bookedByBookingId: null },
        { id: 'slot-gtr-3', startTime: day4At6pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-linux-shell',
      title: 'Linux Terminal & Shell Basics',
      description: 'Navigate directories fast, write handy bash aliases, and use grep/awk without memorizing flags.',
      mentorId: 'm-aman',
      category: 'Coding & Tech',
      level: 'Beginner',
      duration: 30,
      creditCost: 1,
      createdAt: isoOffset(nowMs, -2 * DAY),
      slots: [
        { id: 'slot-lnx-1', startTime: tomorrow6pm, bookedByBookingId: null },
        { id: 'slot-lnx-2', startTime: day3At3pm, bookedByBookingId: null },
        { id: 'slot-lnx-3', startTime: day6At2pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-dsa-sliding',
      title: 'Competitive Coding: Sliding Window',
      description: 'Solve 4 medium array & string problems step by step with time-complexity intuition.',
      mentorId: 'm-aman',
      category: 'Academics & Math',
      level: 'Advanced',
      duration: 60,
      creditCost: 5,
      createdAt: isoOffset(nowMs, -4 * DAY),
      slots: [
        { id: 'slot-dsa-1', startTime: day2At4pm, bookedByBookingId: null },
        { id: 'slot-dsa-2', startTime: day5At4pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-pandas-clean',
      title: 'Python Pandas Data Cleaning',
      description: 'Turn messy CSV survey exports into clean, analysis-ready tables in 60 minutes.',
      mentorId: 'm-kabir',
      category: 'Coding & Tech',
      level: 'Intermediate',
      duration: 60,
      creditCost: 4,
      createdAt: isoOffset(nowMs, -5 * DAY),
      slots: [
        { id: 'slot-pan-1', startTime: tomorrow6pm, bookedByBookingId: null },
        { id: 'slot-pan-2', startTime: day3At11am, bookedByBookingId: null },
        { id: 'slot-pan-3', startTime: day5At10am, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-pitch-decks',
      title: 'Canva & Pitch Deck Storytelling',
      description: 'Structure a crisp 8-slide hackathon or startup pitch that judges actually remember.',
      mentorId: 'm-priya',
      category: 'Design & Media',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      createdAt: isoOffset(nowMs, -3 * DAY),
      slots: [
        { id: 'slot-ptc-1', startTime: tomorrow5pm, bookedByBookingId: null },
        { id: 'slot-ptc-2', startTime: day2At5pm, bookedByBookingId: null },
        { id: 'slot-ptc-3', startTime: day6At2pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-phone-photo',
      title: 'Photography Composition on Phone',
      description: 'Use natural window light, framing rules, and subtle color edits without pricey gear.',
      mentorId: 'm-meera',
      category: 'Design & Media',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      createdAt: isoOffset(nowMs, -6 * DAY),
      slots: [
        { id: 'slot-pho-0', startTime: yesterdayIso, bookedByBookingId: 'BK-1001' },
        { id: 'slot-pho-1', startTime: day3At3pm, bookedByBookingId: null },
        { id: 'slot-pho-2', startTime: day5At4pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-calculus-prep',
      title: 'Calculus & Linear Algebra Prep',
      description: 'Eigenvalues, matrix intuition, and multivariable gradients explained visually before midterms.',
      mentorId: 'm-rohan',
      category: 'Academics & Math',
      level: 'Advanced',
      duration: 60,
      creditCost: 4,
      createdAt: isoOffset(nowMs, -4 * DAY),
      slots: [
        { id: 'slot-cal-1', startTime: tomorrow6pm, bookedByBookingId: null },
        { id: 'slot-cal-2', startTime: day3At11am, bookedByBookingId: null },
        { id: 'slot-cal-3', startTime: day5At10am, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-spanish-basics',
      title: 'Conversational Spanish Basics',
      description: 'Practice everyday greetings, ordering food, and pronunciation in a relaxed 1-on-1 chat.',
      mentorId: 'm-priya',
      category: 'Languages',
      level: 'Beginner',
      duration: 30,
      creditCost: 2,
      createdAt: isoOffset(nowMs, -2 * DAY),
      slots: [
        { id: 'slot-spa-1', startTime: day2At4pm, bookedByBookingId: null },
        { id: 'slot-spa-2', startTime: day4At6pm, bookedByBookingId: null },
      ],
    },
    {
      id: 'off-resume-prep',
      title: 'Technical Resume & Mock Interview',
      description: 'Line-by-line internship resume polish plus a 25-minute behavioral and project deep dive.',
      mentorId: 'm-rohan',
      category: 'Career & Study',
      level: 'Intermediate',
      duration: 60,
      creditCost: 5,
      createdAt: isoOffset(nowMs, -3 * DAY),
      slots: [
        { id: 'slot-res-1', startTime: day3At3pm, bookedByBookingId: null },
        { id: 'slot-res-2', startTime: day6At2pm, bookedByBookingId: null },
      ],
    },
  ];

  const bookings: Booking[] = [
    {
      id: 'BK-1005',
      offerId: 'off-sql-joins',
      offerTitle: 'SQL Joins & Query Tuning',
      category: 'Coding & Tech',
      slotId: 'slot-sql-0',
      mentorId: 'm-kabir',
      learnerId: 'm-rohan',
      startTime: in5h15m,
      duration: 60,
      creditCost: 3,
      status: 'Booked',
      createdAt: isoOffset(nowMs, -3 * HOUR),
    },
    {
      id: 'BK-1004',
      offerId: 'off-watercolor',
      offerTitle: 'Watercolor Sketchbooking Basics',
      category: 'Music & Arts',
      slotId: 'slot-wc-1',
      mentorId: 'm-meera',
      learnerId: 'm-rohan',
      startTime: day2At5pm,
      duration: 60,
      creditCost: 2,
      status: 'Booked',
      createdAt: isoOffset(nowMs, -4 * HOUR),
    },
    {
      id: 'BK-1003',
      offerId: 'off-figma-auto',
      offerTitle: 'Figma Auto-Layout & Components',
      category: 'Design & Media',
      slotId: 'slot-fig-0',
      mentorId: 'm-meera',
      learnerId: 'm-priya',
      startTime: in1h10m,
      duration: 60,
      creditCost: 3,
      status: 'Booked',
      createdAt: isoOffset(nowMs, -6 * HOUR),
    },
    {
      id: 'BK-1002',
      offerId: 'off-git-clinic',
      offerTitle: 'Git & GitHub Branching Clinic',
      category: 'Coding & Tech',
      slotId: 'slot-git-0',
      mentorId: 'm-kabir',
      learnerId: 'm-priya',
      startTime: started45mAgo,
      duration: 30,
      creditCost: 3,
      status: 'Booked',
      createdAt: isoOffset(nowMs, -12 * HOUR),
    },
    {
      id: 'BK-1001',
      offerId: 'off-phone-photo',
      offerTitle: 'Photography Composition on Phone',
      category: 'Design & Media',
      slotId: 'slot-pho-0',
      mentorId: 'm-meera',
      learnerId: 'm-rohan',
      startTime: yesterdayIso,
      duration: 30,
      creditCost: 2,
      status: 'Completed',
      createdAt: isoOffset(nowMs, -40 * HOUR),
      completedAt: isoOffset(nowMs, -25 * HOUR),
    },
  ];

  // Every ledger entry strictly reconciles with STARTING_CREDITS = 10:
  // Aman: 10 (0 entries)
  // Priya: 10 - 3 - 3 = 4 (2 active bookings)
  // Kabir: 10 (0 entries; BK-1002 is still Booked, credits arrive only when completed)
  // Meera: 10 + 2 = 12 (earned from BK-1001)
  // Rohan: 10 - 2 - 2 - 3 = 3 (1 completed + 2 active bookings)
  const ledger: LedgerEntry[] = [
    {
      id: 'led-BK-1005-book',
      memberId: 'm-rohan',
      type: 'Booking',
      amount: -3,
      bookingId: 'BK-1005',
      offerTitle: 'SQL Joins & Query Tuning',
      note: 'Booked 60-min session',
      createdAt: isoOffset(nowMs, -3 * HOUR),
    },
    {
      id: 'led-BK-1004-book',
      memberId: 'm-rohan',
      type: 'Booking',
      amount: -2,
      bookingId: 'BK-1004',
      offerTitle: 'Watercolor Sketchbooking Basics',
      note: 'Booked 60-min session',
      createdAt: isoOffset(nowMs, -4 * HOUR),
    },
    {
      id: 'led-BK-1003-book',
      memberId: 'm-priya',
      type: 'Booking',
      amount: -3,
      bookingId: 'BK-1003',
      offerTitle: 'Figma Auto-Layout & Components',
      note: 'Booked 60-min session',
      createdAt: isoOffset(nowMs, -6 * HOUR),
    },
    {
      id: 'led-BK-1002-book',
      memberId: 'm-priya',
      type: 'Booking',
      amount: -3,
      bookingId: 'BK-1002',
      offerTitle: 'Git & GitHub Branching Clinic',
      note: 'Booked 30-min session',
      createdAt: isoOffset(nowMs, -12 * HOUR),
    },
    {
      id: 'led-BK-1001-earn',
      memberId: 'm-meera',
      type: 'Earning',
      amount: 2,
      bookingId: 'BK-1001',
      offerTitle: 'Photography Composition on Phone',
      note: 'Earned for teaching Photography Composition on Phone',
      createdAt: isoOffset(nowMs, -25 * HOUR),
    },
    {
      id: 'led-BK-1001-book',
      memberId: 'm-rohan',
      type: 'Booking',
      amount: -2,
      bookingId: 'BK-1001',
      offerTitle: 'Photography Composition on Phone',
      note: 'Booked 30-min session',
      createdAt: isoOffset(nowMs, -40 * HOUR),
    },
  ];

  const ratings: Rating[] = [
    {
      id: 'rat-BK-1001',
      bookingId: 'BK-1001',
      offerId: 'off-phone-photo',
      mentorId: 'm-meera',
      learnerId: 'm-rohan',
      score: 5,
      comment: 'Super practical framing tips—clicked way better photos right after class.',
      createdAt: isoOffset(nowMs, -24 * HOUR),
    },
  ];

  return {
    members,
    offers,
    bookings,
    ledger,
    ratings,
    activeMemberId: 'm-aman',
    rollNumber: preservedRollNumber || '2601030145',
    nextBookingNum: 1006,
  };
}
