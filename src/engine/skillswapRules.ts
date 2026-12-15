import type {
  ActionResult,
  AppState,
  Booking,
  Category,
  Duration,
  LedgerEntry,
  Level,
  Offer,
  Rating,
  TimeSlot,
  ValidationErrorCode,
} from '../types/skillswap.ts';

export const STARTING_CREDITS = 10;
export const MAX_ACTIVE_BOOKINGS = 3;
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const CATEGORIES: Category[] = [
  'Coding & Tech',
  'Design & Media',
  'Music & Arts',
  'Academics & Math',
  'Languages',
  'Career & Study',
];

export const LEVELS: Level[] = ['Beginner', 'Intermediate', 'Advanced'];

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatTimeOnly(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Single source of truth for a member's balance.
 * Always equals STARTING_CREDITS + sum(member's ledger entries).
 */
export function getMemberBalance(memberId: string, ledger: LedgerEntry[]): number {
  const delta = ledger
    .filter((entry) => entry.memberId === memberId)
    .reduce((sum, entry) => sum + entry.amount, 0);
  return STARTING_CREDITS + delta;
}

export function getMemberLedger(memberId: string, ledger: LedgerEntry[]): LedgerEntry[] {
  return ledger
    .filter((entry) => entry.memberId === memberId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getMemberActiveBookings(memberId: string, bookings: Booking[]): Booking[] {
  return bookings.filter((b) => b.learnerId === memberId && b.status === 'Booked');
}

export function getOfferOpenSlots(offer: Offer, nowMs: number = Date.now()): TimeSlot[] {
  return offer.slots
    .filter(
      (slot) => slot.bookedByBookingId === null && new Date(slot.startTime).getTime() > nowMs
    )
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
}

export function getOfferRatingStats(
  offerId: string,
  ratings: Rating[]
): { averageRating: number | null; ratingCount: number } {
  const offerRatings = ratings.filter((r) => r.offerId === offerId);
  if (offerRatings.length === 0) {
    return { averageRating: null, ratingCount: 0 };
  }
  const total = offerRatings.reduce((sum, r) => sum + r.score, 0);
  return {
    averageRating: Math.round((total / offerRatings.length) * 10) / 10,
    ratingCount: offerRatings.length,
  };
}

export interface BookingValidationResult {
  ok: boolean;
  code?: ValidationErrorCode;
  message?: string;
  secondaryMessages?: string[];
}

/**
 * Enforces all 5 strict booking blocks:
 * 1. Cannot book own offer
 * 2. Slot must exist, be unbooked, and be in the future
 * 3. Learner must have enough credits
 * 4. Learner must have fewer than 3 active bookings
 * 5. Learner must not have an overlapping Booked session
 */
export function validateBooking(
  state: AppState,
  learnerId: string,
  offerId: string,
  slotId: string,
  nowMs: number = Date.now()
): BookingValidationResult {
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'This skill offer could not be found.',
    };
  }

  const slot = offer.slots.find((s) => s.id === slotId);
  const failures: Array<{ code: ValidationErrorCode; message: string }> = [];

  // 1. Self-booking check
  if (offer.mentorId === learnerId) {
    failures.push({
      code: 'OFFER_OWN',
      message:
        "You can't book your own skill offer. Browse skills taught by other students or switch members to test booking this offer.",
    });
  }

  // 2. Slot availability & future check
  if (!slot || slot.bookedByBookingId !== null || new Date(slot.startTime).getTime() <= nowMs) {
    failures.push({
      code: 'SLOT_UNAVAILABLE',
      message:
        'This time slot is no longer available or has already passed. Please select another open time.',
    });
  }

  // 3. Max 3 active bookings check
  const activeBookings = getMemberActiveBookings(learnerId, state.bookings);
  if (activeBookings.length >= MAX_ACTIVE_BOOKINGS) {
    failures.push({
      code: 'BOOKING_LIMIT',
      message: `You already have ${MAX_ACTIVE_BOOKINGS} active bookings, which is the maximum allowed at one time. Complete or cancel an existing session before booking another.`,
    });
  }

  // 4. Credits check
  const balance = getMemberBalance(learnerId, state.ledger);
  if (balance < offer.creditCost) {
    failures.push({
      code: 'INSUFFICIENT_CREDITS',
      message: `You don't have enough credits for this session yet (costs ${offer.creditCost} ${
        offer.creditCost === 1 ? 'credit' : 'credits'
      }, you have ${balance}). Try teaching a skill to earn more.`,
    });
  }

  // 5. Overlapping time check
  if (slot) {
    const slotStart = new Date(slot.startTime).getTime();
    const slotEnd = slotStart + offer.duration * 60 * 1000;

    const overlappingLearnerBooking = activeBookings.find((b) => {
      const bStart = new Date(b.startTime).getTime();
      const bEnd = bStart + b.duration * 60 * 1000;
      return bStart < slotEnd && slotStart < bEnd;
    });

    if (overlappingLearnerBooking) {
      failures.push({
        code: 'TIME_OVERLAP',
        message: `You already have another session booked at an overlapping time (${
          overlappingLearnerBooking.offerTitle
        } at ${formatDateTime(overlappingLearnerBooking.startTime)}). Please pick a different time slot.`,
      });
    } else {
      // Also prevent booking as a learner during a time you're already scheduled to teach
      const overlappingTeachingBooking = state.bookings.find((b) => {
        if (b.mentorId !== learnerId || b.status !== 'Booked') return false;
        const bStart = new Date(b.startTime).getTime();
        const bEnd = bStart + b.duration * 60 * 1000;
        return bStart < slotEnd && slotStart < bEnd;
      });

      if (overlappingTeachingBooking) {
        failures.push({
          code: 'TIME_OVERLAP',
          message: `You're already scheduled to teach "${overlappingTeachingBooking.offerTitle}" at ${formatDateTime(
            overlappingTeachingBooking.startTime
          )}. Please pick a non-overlapping slot.`,
        });
      }
    }
  }

  if (failures.length > 0) {
    return {
      ok: false,
      code: failures[0].code,
      message: failures[0].message,
      secondaryMessages: failures.slice(1).map((f) => f.message),
    };
  }

  return { ok: true };
}

export function bookSession(
  state: AppState,
  learnerId: string,
  offerId: string,
  slotId: string,
  nowMs: number = Date.now()
): ActionResult<Booking> {
  const validation = validateBooking(state, learnerId, offerId, slotId, nowMs);
  if (!validation.ok) {
    return {
      ok: false,
      code: validation.code || 'INVALID_INPUT',
      message: validation.message || 'Unable to book this session.',
      secondaryMessages: validation.secondaryMessages,
    };
  }

  const offer = state.offers.find((o) => o.id === offerId)!;
  const slot = offer.slots.find((s) => s.id === slotId)!;
  const bookingId = `BK-${state.nextBookingNum}`;
  const nowIso = new Date(nowMs).toISOString();

  const newBooking: Booking = {
    id: bookingId,
    offerId: offer.id,
    offerTitle: offer.title,
    category: offer.category,
    slotId: slot.id,
    mentorId: offer.mentorId,
    learnerId,
    startTime: slot.startTime,
    duration: offer.duration,
    creditCost: offer.creditCost,
    status: 'Booked',
    createdAt: nowIso,
  };

  const newLedgerEntry: LedgerEntry = {
    id: `led-${bookingId}-book`,
    memberId: learnerId,
    type: 'Booking',
    amount: -offer.creditCost,
    bookingId,
    offerTitle: offer.title,
    note: `Booked ${offer.duration}-min session`,
    createdAt: nowIso,
  };

  const updatedOffers = state.offers.map((o) =>
    o.id === offerId
      ? {
          ...o,
          slots: o.slots.map((s) =>
            s.id === slotId ? { ...s, bookedByBookingId: bookingId } : s
          ),
        }
      : o
  );

  const nextState: AppState = {
    ...state,
    offers: updatedOffers,
    bookings: [newBooking, ...state.bookings],
    ledger: [newLedgerEntry, ...state.ledger],
    nextBookingNum: state.nextBookingNum + 1,
  };

  return {
    ok: true,
    state: nextState,
    data: newBooking,
    message: `Your learning session is booked! We have saved your seat (${bookingId}).`,
  };
}

export function calculateRefund(
  creditCost: number,
  startTimeIso: string,
  nowMs: number = Date.now()
): { refundAmount: number; isFullRefund: boolean; msUntilStart: number } {
  const msUntilStart = new Date(startTimeIso).getTime() - nowMs;
  const isFullRefund = msUntilStart >= TWO_HOURS_MS;
  const refundAmount = isFullRefund ? creditCost : Math.floor(creditCost * 0.5);
  return { refundAmount, isFullRefund, msUntilStart };
}

export function cancelSession(
  state: AppState,
  learnerId: string,
  bookingId: string,
  nowMs: number = Date.now()
): ActionResult<{ booking: Booking; refundAmount: number; isFullRefund: boolean }> {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking || booking.learnerId !== learnerId) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Session booking not found for this member.',
    };
  }

  if (booking.status !== 'Booked') {
    return {
      ok: false,
      code: 'INVALID_STATE',
      message:
        booking.status === 'Completed'
          ? 'Completed sessions cannot be cancelled.'
          : 'This session has already been cancelled.',
    };
  }

  const { refundAmount, isFullRefund } = calculateRefund(
    booking.creditCost,
    booking.startTime,
    nowMs
  );
  const nowIso = new Date(nowMs).toISOString();

  const updatedBooking: Booking = {
    ...booking,
    status: 'Cancelled',
    cancelledAt: nowIso,
    refundAmount,
  };

  const refundLedgerEntry: LedgerEntry = {
    id: `led-${booking.id}-refund`,
    memberId: learnerId,
    type: 'Refund',
    amount: refundAmount,
    bookingId: booking.id,
    offerTitle: booking.offerTitle,
    note: isFullRefund
      ? 'Full refund (cancelled 2+ hours before start)'
      : '50% refund rounded down (cancelled under 2 hours before start)',
    createdAt: nowIso,
  };

  // Free the slot so other learners can book it again
  const updatedOffers = state.offers.map((o) =>
    o.id === booking.offerId
      ? {
          ...o,
          slots: o.slots.map((s) =>
            s.id === booking.slotId && s.bookedByBookingId === booking.id
              ? { ...s, bookedByBookingId: null }
              : s
          ),
        }
      : o
  );

  const nextState: AppState = {
    ...state,
    offers: updatedOffers,
    bookings: state.bookings.map((b) => (b.id === bookingId ? updatedBooking : b)),
    ledger: [refundLedgerEntry, ...state.ledger],
  };

  const creditWord = refundAmount === 1 ? 'credit' : 'credits';
  return {
    ok: true,
    state: nextState,
    data: { booking: updatedBooking, refundAmount, isFullRefund },
    message: isFullRefund
      ? `Your session has been cancelled. Your eligible ${refundAmount} ${creditWord} (100% full refund) have been returned.`
      : `Your session has been cancelled within 2 hours of start. Your eligible ${refundAmount} ${creditWord} (50% rounded down) have been returned.`,
  };
}

export function completeSession(
  state: AppState,
  mentorId: string,
  bookingId: string,
  nowMs: number = Date.now()
): ActionResult<Booking> {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking || booking.mentorId !== mentorId) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Session booking not found on your Mentor Desk.',
    };
  }

  if (booking.status === 'Cancelled') {
    return {
      ok: false,
      code: 'INVALID_STATE',
      message: 'Cancelled sessions cannot be marked as completed.',
    };
  }

  if (booking.status === 'Completed') {
    return {
      ok: false,
      code: 'INVALID_STATE',
      message: 'This session has already been marked as completed.',
    };
  }

  const startMs = new Date(booking.startTime).getTime();
  if (nowMs < startMs) {
    return {
      ok: false,
      code: 'NOT_STARTED',
      message: `This session hasn't started yet. You can mark it completed after ${formatDateTime(
        booking.startTime
      )}.`,
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const updatedBooking: Booking = {
    ...booking,
    status: 'Completed',
    completedAt: nowIso,
  };

  const earningEntry: LedgerEntry = {
    id: `led-${booking.id}-earn`,
    memberId: mentorId,
    type: 'Earning',
    amount: booking.creditCost,
    bookingId: booking.id,
    offerTitle: booking.offerTitle,
    note: `Earned for teaching ${booking.offerTitle}`,
    createdAt: nowIso,
  };

  const nextState: AppState = {
    ...state,
    bookings: state.bookings.map((b) => (b.id === bookingId ? updatedBooking : b)),
    ledger: [earningEntry, ...state.ledger],
  };

  const creditWord = booking.creditCost === 1 ? 'credit has' : 'credits have';
  return {
    ok: true,
    state: nextState,
    data: updatedBooking,
    message: `Great work! Your teaching session is complete and ${booking.creditCost} ${creditWord} been added to your wallet.`,
  };
}

export function submitRating(
  state: AppState,
  learnerId: string,
  bookingId: string,
  score: number,
  comment: string,
  nowMs: number = Date.now()
): ActionResult<Rating> {
  const booking = state.bookings.find((b) => b.id === bookingId);
  if (!booking || booking.learnerId !== learnerId) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Session booking not found.',
    };
  }

  if (booking.status !== 'Completed') {
    return {
      ok: false,
      code: 'INVALID_STATE',
      message: 'You can only rate a session after your mentor marks it as completed.',
    };
  }

  const alreadyRated = state.ratings.some((r) => r.bookingId === bookingId);
  if (alreadyRated) {
    return {
      ok: false,
      code: 'ALREADY_RATED',
      message: 'You have already rated this session. Each completed session can be rated once.',
    };
  }

  if (!Number.isInteger(score) || score < 1 || score > 5) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Please choose a star rating from 1 to 5.',
    };
  }

  const newRating: Rating = {
    id: `rat-${bookingId}`,
    bookingId,
    offerId: booking.offerId,
    mentorId: booking.mentorId,
    learnerId,
    score,
    comment: comment.trim(),
    createdAt: new Date(nowMs).toISOString(),
  };

  const nextState: AppState = {
    ...state,
    ratings: [newRating, ...state.ratings],
  };

  return {
    ok: true,
    state: nextState,
    data: newRating,
    message: 'Thanks for sharing your experience. Your feedback helps other students choose their mentors.',
  };
}

export interface CreateOfferInput {
  title: string;
  description: string;
  category: Category;
  level: Level;
  duration: Duration;
  creditCost: number;
  slotTimesIso: string[];
}

export function createOffer(
  state: AppState,
  mentorId: string,
  input: CreateOfferInput,
  nowMs: number = Date.now()
): ActionResult<Offer> {
  const title = input.title.trim();
  const description = input.description.trim();

  if (title.length < 3) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Please enter a clear skill title (at least 3 characters).',
    };
  }

  if (description.length < 10) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Please add a short description (at least 10 characters) so students know what to expect.',
    };
  }

  if (!CATEGORIES.includes(input.category)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Please choose a valid category.',
    };
  }

  if (!LEVELS.includes(input.level)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Please choose a valid skill level.',
    };
  }

  if (input.duration !== 30 && input.duration !== 60) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Session duration must be 30 or 60 minutes.',
    };
  }

  if (!Number.isInteger(input.creditCost) || input.creditCost < 1 || input.creditCost > 5) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Credit cost must be a whole number between 1 and 5 credits.',
    };
  }

  if (!input.slotTimesIso || input.slotTimesIso.length === 0) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Please add at least one upcoming time slot over the next 7 days.',
    };
  }

  const uniqueTimes = new Set<number>();
  const validatedSlots: TimeSlot[] = [];
  const offerId = `offer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  for (let i = 0; i < input.slotTimesIso.length; i++) {
    const raw = input.slotTimesIso[i];
    const parsedMs = new Date(raw).getTime();
    if (Number.isNaN(parsedMs)) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'One of your time slots has an invalid date or time.',
      };
    }
    if (parsedMs <= nowMs) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'All time slots must be in the future.',
      };
    }
    if (parsedMs > nowMs + SEVEN_DAYS_MS + 60 * 60 * 1000) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Time slots should be scheduled within the next 7 days.',
      };
    }
    if (uniqueTimes.has(parsedMs)) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Duplicate time slots are not allowed. Please pick distinct times.',
      };
    }
    uniqueTimes.add(parsedMs);
    validatedSlots.push({
      id: `${offerId}-slot-${i + 1}`,
      startTime: new Date(parsedMs).toISOString(),
      bookedByBookingId: null,
    });
  }

  validatedSlots.sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

  const newOffer: Offer = {
    id: offerId,
    title,
    description,
    mentorId,
    category: input.category,
    level: input.level,
    duration: input.duration,
    creditCost: input.creditCost,
    slots: validatedSlots,
    createdAt: new Date(nowMs).toISOString(),
  };

  const nextState: AppState = {
    ...state,
    offers: [newOffer, ...state.offers],
  };

  return {
    ok: true,
    state: nextState,
    data: newOffer,
    message: `Your skill offer "${title}" is now live in the Marketplace with ${validatedSlots.length} open ${
      validatedSlots.length === 1 ? 'slot' : 'slots'
    }!`,
  };
}
