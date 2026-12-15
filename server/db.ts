import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createSeedState } from '../src/data/seedData.ts';
import {
  STARTING_CREDITS,
  bookSession,
  cancelSession,
  completeSession,
  createOffer,
  getMemberBalance,
  submitRating,
} from '../src/engine/skillswapRules.ts';
import type {
  ActionResult,
  AppState,
  Booking,
  Category,
  Duration,
  LedgerEntry,
  LedgerType,
  Level,
  Member,
  Offer,
  Rating,
  TimeSlot,
} from '../src/types/skillswap.ts';
import type { CreateOfferInput } from '../src/engine/skillswapRules.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const configuredDbPath = process.env.DB_PATH
  ? path.resolve(process.cwd(), process.env.DB_PATH)
  : path.resolve(DATA_DIR, 'skillswap.sqlite');

// Ensure database path remains confined inside workspace directory
const SAFE_DB_PATH = configuredDbPath.startsWith(process.cwd() + path.sep)
  ? configuredDbPath
  : path.resolve(DATA_DIR, 'skillswap.sqlite');

fs.mkdirSync(path.dirname(SAFE_DB_PATH), { recursive: true });

const db = new DatabaseSync(SAFE_DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    major TEXT NOT NULL,
    year TEXT NOT NULL,
    bio TEXT NOT NULL,
    initials TEXT NOT NULL,
    avatar_tone TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS offers (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    mentor_id TEXT NOT NULL,
    category TEXT NOT NULL,
    level TEXT NOT NULL,
    duration INTEGER NOT NULL,
    credit_cost INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (mentor_id) REFERENCES members(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS time_slots (
    id TEXT PRIMARY KEY,
    offer_id TEXT NOT NULL,
    start_time TEXT NOT NULL,
    booked_by_booking_id TEXT,
    FOREIGN KEY (offer_id) REFERENCES offers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    offer_id TEXT NOT NULL,
    offer_title TEXT NOT NULL,
    category TEXT NOT NULL,
    slot_id TEXT NOT NULL,
    mentor_id TEXT NOT NULL,
    learner_id TEXT NOT NULL,
    start_time TEXT NOT NULL,
    duration INTEGER NOT NULL,
    credit_cost INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    completed_at TEXT,
    cancelled_at TEXT,
    refund_amount INTEGER,
    FOREIGN KEY (offer_id) REFERENCES offers(id),
    FOREIGN KEY (mentor_id) REFERENCES members(id),
    FOREIGN KEY (learner_id) REFERENCES members(id)
  );

  CREATE TABLE IF NOT EXISTS wallet_balances (
    member_id TEXT PRIMARY KEY,
    balance INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ledger_entries (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL,
    type TEXT NOT NULL,
    amount INTEGER NOT NULL,
    booking_id TEXT NOT NULL,
    offer_title TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ratings (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE,
    offer_id TEXT NOT NULL,
    mentor_id TEXT NOT NULL,
    learner_id TEXT NOT NULL,
    score INTEGER NOT NULL,
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (booking_id) REFERENCES bookings(id),
    FOREIGN KEY (offer_id) REFERENCES offers(id)
  );

  CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function writeFullStateToDb(state: AppState): void {
  db.exec('DELETE FROM ratings;');
  db.exec('DELETE FROM ledger_entries;');
  db.exec('DELETE FROM wallet_balances;');
  db.exec('DELETE FROM bookings;');
  db.exec('DELETE FROM time_slots;');
  db.exec('DELETE FROM offers;');
  db.exec('DELETE FROM members;');
  db.exec('DELETE FROM app_meta;');

  const insertMember = db.prepare(
    'INSERT INTO members (id, name, major, year, bio, initials, avatar_tone) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertWallet = db.prepare(
    'INSERT INTO wallet_balances (member_id, balance, updated_at) VALUES (?, ?, ?)'
  );
  const nowIso = new Date().toISOString();

  for (const m of state.members) {
    insertMember.run(m.id, m.name, m.major, m.year, m.bio, m.initials, m.avatarTone);
    const reconciled = getMemberBalance(m.id, state.ledger);
    insertWallet.run(m.id, reconciled, nowIso);
  }

  const insertOffer = db.prepare(
    'INSERT INTO offers (id, title, description, mentor_id, category, level, duration, credit_cost, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const insertSlot = db.prepare(
    'INSERT INTO time_slots (id, offer_id, start_time, booked_by_booking_id) VALUES (?, ?, ?, ?)'
  );

  for (const o of state.offers) {
    insertOffer.run(
      o.id,
      o.title,
      o.description,
      o.mentorId,
      o.category,
      o.level,
      o.duration,
      o.creditCost,
      o.createdAt
    );
    for (const s of o.slots) {
      insertSlot.run(s.id, o.id, s.startTime, s.bookedByBookingId);
    }
  }

  const insertBooking = db.prepare(
    `INSERT INTO bookings (
      id, offer_id, offer_title, category, slot_id, mentor_id, learner_id,
      start_time, duration, credit_cost, status, created_at, completed_at, cancelled_at, refund_amount
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const b of state.bookings) {
    insertBooking.run(
      b.id,
      b.offerId,
      b.offerTitle,
      b.category,
      b.slotId,
      b.mentorId,
      b.learnerId,
      b.startTime,
      b.duration,
      b.creditCost,
      b.status,
      b.createdAt,
      b.completedAt ?? null,
      b.cancelledAt ?? null,
      b.refundAmount ?? null
    );
  }

  const insertLedger = db.prepare(
    'INSERT INTO ledger_entries (id, member_id, type, amount, booking_id, offer_title, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );

  for (const l of state.ledger) {
    insertLedger.run(
      l.id,
      l.memberId,
      l.type,
      l.amount,
      l.bookingId,
      l.offerTitle,
      l.note,
      l.createdAt
    );
  }

  const insertRating = db.prepare(
    'INSERT INTO ratings (id, booking_id, offer_id, mentor_id, learner_id, score, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );

  for (const r of state.ratings) {
    insertRating.run(
      r.id,
      r.bookingId,
      r.offerId,
      r.mentorId,
      r.learnerId,
      r.score,
      r.comment,
      r.createdAt
    );
  }

  const insertMeta = db.prepare('INSERT INTO app_meta (key, value) VALUES (?, ?)');
  insertMeta.run('active_member_id', state.activeMemberId);
  insertMeta.run('roll_number', state.rollNumber);
  insertMeta.run('next_booking_num', String(state.nextBookingNum));
}

function readFullStateFromDb(): AppState {
  const memberRows = db
    .prepare('SELECT id, name, major, year, bio, initials, avatar_tone FROM members')
    .all() as Array<{
    id: string;
    name: string;
    major: string;
    year: string;
    bio: string;
    initials: string;
    avatar_tone: string;
  }>;

  const members: Member[] = memberRows.map((r) => ({
    id: r.id,
    name: r.name,
    major: r.major,
    year: r.year,
    bio: r.bio,
    initials: r.initials,
    avatarTone: r.avatar_tone,
  }));

  const slotRows = db
    .prepare('SELECT id, offer_id, start_time, booked_by_booking_id FROM time_slots ORDER BY start_time ASC')
    .all() as Array<{
    id: string;
    offer_id: string;
    start_time: string;
    booked_by_booking_id: string | null;
  }>;

  const slotsByOffer = new Map<string, TimeSlot[]>();
  for (const s of slotRows) {
    const arr = slotsByOffer.get(s.offer_id) ?? [];
    arr.push({
      id: s.id,
      startTime: s.start_time,
      bookedByBookingId: s.booked_by_booking_id,
    });
    slotsByOffer.set(s.offer_id, arr);
  }

  const offerRows = db
    .prepare(
      'SELECT id, title, description, mentor_id, category, level, duration, credit_cost, created_at FROM offers ORDER BY rowid ASC'
    )
    .all() as Array<{
    id: string;
    title: string;
    description: string;
    mentor_id: string;
    category: string;
    level: string;
    duration: number;
    credit_cost: number;
    created_at: string;
  }>;

  const offers: Offer[] = offerRows.map((o) => ({
    id: o.id,
    title: o.title,
    description: o.description,
    mentorId: o.mentor_id,
    category: o.category as Category,
    level: o.level as Level,
    duration: o.duration as Duration,
    creditCost: o.credit_cost,
    slots: slotsByOffer.get(o.id) ?? [],
    createdAt: o.created_at,
  }));

  const bookingRows = db
    .prepare(
      `SELECT id, offer_id, offer_title, category, slot_id, mentor_id, learner_id,
              start_time, duration, credit_cost, status, created_at, completed_at, cancelled_at, refund_amount
       FROM bookings ORDER BY created_at DESC`
    )
    .all() as Array<{
    id: string;
    offer_id: string;
    offer_title: string;
    category: string;
    slot_id: string;
    mentor_id: string;
    learner_id: string;
    start_time: string;
    duration: number;
    credit_cost: number;
    status: string;
    created_at: string;
    completed_at: string | null;
    cancelled_at: string | null;
    refund_amount: number | null;
  }>;

  const bookings: Booking[] = bookingRows.map((b) => ({
    id: b.id,
    offerId: b.offer_id,
    offerTitle: b.offer_title,
    category: b.category as Category,
    slotId: b.slot_id,
    mentorId: b.mentor_id,
    learnerId: b.learner_id,
    startTime: b.start_time,
    duration: b.duration as Duration,
    creditCost: b.credit_cost,
    status: b.status as Booking['status'],
    createdAt: b.created_at,
    completedAt: b.completed_at ?? undefined,
    cancelledAt: b.cancelled_at ?? undefined,
    refundAmount: b.refund_amount ?? undefined,
  }));

  const ledgerRows = db
    .prepare(
      'SELECT id, member_id, type, amount, booking_id, offer_title, note, created_at FROM ledger_entries ORDER BY created_at DESC'
    )
    .all() as Array<{
    id: string;
    member_id: string;
    type: string;
    amount: number;
    booking_id: string;
    offer_title: string;
    note: string;
    created_at: string;
  }>;

  const ledger: LedgerEntry[] = ledgerRows.map((l) => ({
    id: l.id,
    memberId: l.member_id,
    type: l.type as LedgerType,
    amount: l.amount,
    bookingId: l.booking_id,
    offerTitle: l.offer_title,
    note: l.note,
    createdAt: l.created_at,
  }));

  const ratingRows = db
    .prepare(
      'SELECT id, booking_id, offer_id, mentor_id, learner_id, score, comment, created_at FROM ratings ORDER BY created_at DESC'
    )
    .all() as Array<{
    id: string;
    booking_id: string;
    offer_id: string;
    mentor_id: string;
    learner_id: string;
    score: number;
    comment: string;
    created_at: string;
  }>;

  const ratings: Rating[] = ratingRows.map((r) => ({
    id: r.id,
    bookingId: r.booking_id,
    offerId: r.offer_id,
    mentorId: r.mentor_id,
    learnerId: r.learner_id,
    score: r.score,
    comment: r.comment,
    createdAt: r.created_at,
  }));

  const metaRows = db.prepare('SELECT key, value FROM app_meta').all() as Array<{
    key: string;
    value: string;
  }>;
  const metaMap = new Map(metaRows.map((m) => [m.key, m.value]));

  return {
    members,
    offers,
    bookings,
    ledger,
    ratings,
    activeMemberId: metaMap.get('active_member_id') || members[0]?.id || 'm-aman',
    rollNumber: metaMap.get('roll_number') || '2601030145',
    nextBookingNum: Number(metaMap.get('next_booking_num') || '1006'),
  };
}

function syncMemberWalletInDb(memberId: string, ledger: LedgerEntry[]): void {
  const reconciled = STARTING_CREDITS + ledger
    .filter((e) => e.memberId === memberId)
    .reduce((sum, e) => sum + e.amount, 0);
  db.prepare('UPDATE wallet_balances SET balance = ?, updated_at = ? WHERE member_id = ?').run(
    reconciled,
    new Date().toISOString(),
    memberId
  );
}

export function ensureSeeded(): void {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM members').get() as { count: number };
  if (countRow.count === 0) {
    runInTransaction(() => {
      const seed = createSeedState(Date.now(), '2601030145');
      writeFullStateToDb(seed);
    });
  }
}

export function getFullState(): AppState {
  ensureSeeded();
  return readFullStateFromDb();
}

export function switchActiveMemberDb(memberId: string): ActionResult<AppState> {
  ensureSeeded();
  return runInTransaction(() => {
    const exists = db.prepare('SELECT id, name FROM members WHERE id = ?').get(memberId) as
      | { id: string; name: string }
      | undefined;
    if (!exists) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Selected demo member was not found.',
      };
    }
    db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
      'active_member_id',
      memberId
    );
    const nextState = readFullStateFromDb();
    return {
      ok: true,
      state: nextState,
      data: nextState,
      message: `Switched to ${exists.name}.`,
    };
  });
}

export function updateRollNumberDb(rollNumber: string): ActionResult<AppState> {
  ensureSeeded();
  const trimmed = rollNumber.trim();
  if (!trimmed || trimmed.length > 32) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Please enter a valid roll number (1–32 characters).',
    };
  }
  return runInTransaction(() => {
    db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
      'roll_number',
      trimmed
    );
    const nextState = readFullStateFromDb();
    return {
      ok: true,
      state: nextState,
      data: nextState,
      message: `Roll number updated to ${trimmed}.`,
    };
  });
}

export function resetDemoDb(): AppState {
  return runInTransaction(() => {
    const currentRollRow = db
      .prepare('SELECT value FROM app_meta WHERE key = ?')
      .get('roll_number') as { value: string } | undefined;
    const roll = currentRollRow?.value || '2601030145';
    const seed = createSeedState(Date.now(), roll);
    writeFullStateToDb(seed);
    return readFullStateFromDb();
  });
}

export function createOfferDb(mentorId: string, input: CreateOfferInput): ActionResult<Offer> {
  ensureSeeded();
  return runInTransaction(() => {
    const state = readFullStateFromDb();
    const res = createOffer(state, mentorId, input, Date.now());
    if (!res.ok) return res;

    const offer = res.data;
    db.prepare(
      'INSERT INTO offers (id, title, description, mentor_id, category, level, duration, credit_cost, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      offer.id,
      offer.title,
      offer.description,
      offer.mentorId,
      offer.category,
      offer.level,
      offer.duration,
      offer.creditCost,
      offer.createdAt
    );

    const insertSlot = db.prepare(
      'INSERT INTO time_slots (id, offer_id, start_time, booked_by_booking_id) VALUES (?, ?, ?, ?)'
    );
    for (const slot of offer.slots) {
      insertSlot.run(slot.id, offer.id, slot.startTime, null);
    }

    const updatedState = readFullStateFromDb();
    return { ...res, state: updatedState };
  });
}

export function bookSessionDb(
  learnerId: string,
  offerId: string,
  slotId: string
): ActionResult<Booking> {
  ensureSeeded();
  return runInTransaction(() => {
    const state = readFullStateFromDb();
    const res = bookSession(state, learnerId, offerId, slotId, Date.now());
    if (!res.ok) return res;

    const booking = res.data;
    const ledgerEntry = res.state.ledger[0];

    db.prepare(
      `INSERT INTO bookings (
        id, offer_id, offer_title, category, slot_id, mentor_id, learner_id,
        start_time, duration, credit_cost, status, created_at, completed_at, cancelled_at, refund_amount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL)`
    ).run(
      booking.id,
      booking.offerId,
      booking.offerTitle,
      booking.category,
      booking.slotId,
      booking.mentorId,
      booking.learnerId,
      booking.startTime,
      booking.duration,
      booking.creditCost,
      booking.status,
      booking.createdAt
    );

    const slotClaim = db.prepare(
      'UPDATE time_slots SET booked_by_booking_id = ? WHERE id = ? AND offer_id = ? AND booked_by_booking_id IS NULL'
    ).run(booking.id, slotId, offerId);
    if (slotClaim.changes !== 1) {
      throw new Error('Concurrent slot reservation detected. Slot is no longer available.');
    }

    db.prepare(
      'INSERT INTO ledger_entries (id, member_id, type, amount, booking_id, offer_title, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      ledgerEntry.id,
      ledgerEntry.memberId,
      ledgerEntry.type,
      ledgerEntry.amount,
      ledgerEntry.bookingId,
      ledgerEntry.offerTitle,
      ledgerEntry.note,
      ledgerEntry.createdAt
    );

    db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
      'next_booking_num',
      String(res.state.nextBookingNum)
    );

    syncMemberWalletInDb(learnerId, res.state.ledger);
    const updatedState = readFullStateFromDb();
    return { ...res, state: updatedState };
  });
}

export function cancelSessionDb(
  learnerId: string,
  bookingId: string
): ActionResult<{ booking: Booking; refundAmount: number; isFullRefund: boolean }> {
  ensureSeeded();
  return runInTransaction(() => {
    const state = readFullStateFromDb();
    const res = cancelSession(state, learnerId, bookingId, Date.now());
    if (!res.ok) return res;

    const { booking, refundAmount } = res.data;
    const refundEntry = res.state.ledger[0];

    db.prepare(
      'UPDATE bookings SET status = ?, cancelled_at = ?, refund_amount = ? WHERE id = ?'
    ).run('Cancelled', booking.cancelledAt ?? new Date().toISOString(), refundAmount, booking.id);

    const slotRelease = db.prepare(
      'UPDATE time_slots SET booked_by_booking_id = NULL WHERE id = ? AND booked_by_booking_id = ?'
    ).run(booking.slotId, booking.id);
    if (slotRelease.changes !== 1) {
      throw new Error('Slot release failed during cancellation.');
    }

    db.prepare(
      'INSERT INTO ledger_entries (id, member_id, type, amount, booking_id, offer_title, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      refundEntry.id,
      refundEntry.memberId,
      refundEntry.type,
      refundEntry.amount,
      refundEntry.bookingId,
      refundEntry.offerTitle,
      refundEntry.note,
      refundEntry.createdAt
    );

    syncMemberWalletInDb(learnerId, res.state.ledger);
    const updatedState = readFullStateFromDb();
    return { ...res, state: updatedState };
  });
}

export function completeSessionDb(mentorId: string, bookingId: string): ActionResult<Booking> {
  ensureSeeded();
  return runInTransaction(() => {
    const state = readFullStateFromDb();
    const res = completeSession(state, mentorId, bookingId, Date.now());
    if (!res.ok) return res;

    const booking = res.data;
    const earningEntry = res.state.ledger[0];

    db.prepare('UPDATE bookings SET status = ?, completed_at = ? WHERE id = ?').run(
      'Completed',
      booking.completedAt ?? new Date().toISOString(),
      booking.id
    );

    db.prepare(
      'INSERT INTO ledger_entries (id, member_id, type, amount, booking_id, offer_title, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      earningEntry.id,
      earningEntry.memberId,
      earningEntry.type,
      earningEntry.amount,
      earningEntry.bookingId,
      earningEntry.offerTitle,
      earningEntry.note,
      earningEntry.createdAt
    );

    syncMemberWalletInDb(mentorId, res.state.ledger);
    const updatedState = readFullStateFromDb();
    return { ...res, state: updatedState };
  });
}

export function submitRatingDb(
  learnerId: string,
  bookingId: string,
  score: number,
  comment: string
): ActionResult<Rating> {
  ensureSeeded();
  return runInTransaction(() => {
    const state = readFullStateFromDb();
    const res = submitRating(state, learnerId, bookingId, score, comment, Date.now());
    if (!res.ok) return res;

    const rating = res.data;
    db.prepare(
      'INSERT INTO ratings (id, booking_id, offer_id, mentor_id, learner_id, score, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      rating.id,
      rating.bookingId,
      rating.offerId,
      rating.mentorId,
      rating.learnerId,
      rating.score,
      rating.comment,
      rating.createdAt
    );

    const updatedState = readFullStateFromDb();
    return { ...res, state: updatedState };
  });
}
