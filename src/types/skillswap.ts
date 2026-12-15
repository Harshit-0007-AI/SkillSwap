export type Category =
  | 'Coding & Tech'
  | 'Design & Media'
  | 'Music & Arts'
  | 'Academics & Math'
  | 'Languages'
  | 'Career & Study';

export type Level = 'Beginner' | 'Intermediate' | 'Advanced';

export type Duration = 30 | 60;

export type BookingStatus = 'Booked' | 'Completed' | 'Cancelled';

export type LedgerType = 'Booking' | 'Refund' | 'Earning';

export interface Member {
  id: string;
  name: string;
  major: string;
  year: string;
  bio: string;
  initials: string;
  avatarTone: string;
}

export interface TimeSlot {
  id: string;
  startTime: string; // ISO string
  bookedByBookingId: string | null;
}

export interface Offer {
  id: string;
  title: string;
  description: string;
  mentorId: string;
  category: Category;
  level: Level;
  duration: Duration;
  creditCost: number; // 1..5
  slots: TimeSlot[];
  createdAt: string;
}

export interface Booking {
  id: string; // e.g. BK-1001
  offerId: string;
  offerTitle: string;
  category: Category;
  slotId: string;
  mentorId: string;
  learnerId: string;
  startTime: string; // ISO string
  duration: Duration;
  creditCost: number;
  status: BookingStatus;
  createdAt: string;
  completedAt?: string;
  cancelledAt?: string;
  refundAmount?: number;
}

export interface LedgerEntry {
  id: string;
  memberId: string;
  type: LedgerType;
  amount: number; // negative for Booking, positive for Refund/Earning
  bookingId: string;
  offerTitle: string;
  note: string;
  createdAt: string;
}

export interface Rating {
  id: string;
  bookingId: string;
  offerId: string;
  mentorId: string;
  learnerId: string;
  score: number; // 1..5
  comment: string;
  createdAt: string;
}

export interface AppState {
  members: Member[];
  offers: Offer[];
  bookings: Booking[];
  ledger: LedgerEntry[];
  ratings: Rating[];
  activeMemberId: string;
  rollNumber: string;
  nextBookingNum: number;
}

export type ValidationErrorCode =
  | 'OFFER_OWN'
  | 'SLOT_UNAVAILABLE'
  | 'BOOKING_LIMIT'
  | 'INSUFFICIENT_CREDITS'
  | 'TIME_OVERLAP'
  | 'INVALID_STATE'
  | 'INVALID_INPUT'
  | 'NOT_STARTED'
  | 'ALREADY_RATED';

export type ActionResult<T = AppState> =
  | { ok: true; state: AppState; data: T; message: string }
  | { ok: false; code: ValidationErrorCode; message: string; secondaryMessages?: string[] };
