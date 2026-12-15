import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  Star,
  X,
} from 'lucide-react';
import type { AppState, Booking, Member, Offer } from '../types/skillswap';
import {
  MAX_ACTIVE_BOOKINGS,
  formatDateTime,
  getMemberActiveBookings,
  getMemberBalance,
  getOfferRatingStats,
  validateBooking,
} from '../engine/skillswapRules';

interface BookingModalProps {
  offer: Offer;
  state: AppState;
  activeMember: Member;
  onClose: () => void;
  onConfirmBooking: (
    offerId: string,
    slotId: string
  ) => Promise<{
    ok: boolean;
    message: string;
    secondaryMessages?: string[];
    booking?: Booking;
  }>;
  onGoToSessions: () => void;
}

export function BookingModal({
  offer,
  state,
  activeMember,
  onClose,
  onConfirmBooking,
  onGoToSessions,
}: BookingModalProps) {
  const nowMs = Date.now();
  const mentor = state.members.find((m) => m.id === offer.mentorId);
  const balance = getMemberBalance(activeMember.id, state.ledger);
  const activeCount = getMemberActiveBookings(activeMember.id, state.bookings).length;
  const { averageRating, ratingCount } = getOfferRatingStats(offer.id, state.ratings);

  const sortedSlots = [...offer.slots]
    .filter((s) => new Date(s.startTime).getTime() > nowMs || s.bookedByBookingId !== null)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  const firstOpenSlot = sortedSlots.find(
    (s) => s.bookedByBookingId === null && new Date(s.startTime).getTime() > nowMs
  );

  const [selectedSlotId, setSelectedSlotId] = useState<string>(
    firstOpenSlot?.id ?? sortedSlots[0]?.id ?? ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    secondary?: string[];
  } | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  const liveValidation = selectedSlotId
    ? validateBooking(state, activeMember.id, offer.id, selectedSlotId, nowMs)
    : null;

  async function handleBookClick() {
    if (!selectedSlotId) {
      setErrorBanner({ message: 'Please choose a time slot first.' });
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const res = await onConfirmBooking(offer.id, selectedSlotId);
      if (!res.ok) {
        setErrorBanner({
          message: res.message,
          secondary: res.secondaryMessages,
        });
        return;
      }
      if (res.booking) {
        setErrorBanner(null);
        setConfirmedBooking(res.booking);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040714]/75 p-4 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-indigo-200/80 bg-white/95 p-6 shadow-2xl backdrop-blur-xl glass-3d-surface theme-transition dark:border-indigo-400/25 dark:bg-[#0d1433]/95"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {offer.category} · {offer.level} · {offer.duration} minutes
            </div>
            <h2
              id="booking-modal-title"
              className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-50"
            >
              {confirmedBooking ? 'Session Confirmed' : offer.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {confirmedBooking ? (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/50">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                    Your learning session is booked! We have saved your seat.
                  </p>
                  <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                    Your booking ID is{' '}
                    <span className="font-mono-tabular font-bold">{confirmedBooking.id}</span>.
                    Credits have been deducted from your wallet and will move to your mentor once
                    the session is completed.
                  </p>
                </div>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60 px-4 text-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500 dark:text-slate-400">Booking ID</dt>
                <dd className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {confirmedBooking.id}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500 dark:text-slate-400">Skill &amp; Mentor</dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {confirmedBooking.offerTitle} · {mentor?.name}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500 dark:text-slate-400">Scheduled Time</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {formatDateTime(confirmedBooking.startTime)} ({confirmedBooking.duration} min)
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500 dark:text-slate-400">Credits Deducted</dt>
                <dd className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  -{confirmedBooking.creditCost}{' '}
                  {confirmedBooking.creditCost === 1 ? 'credit' : 'credits'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-slate-500 dark:text-slate-400">Remaining Balance</dt>
                <dd className="font-mono-tabular font-semibold text-teal-700 dark:text-teal-400">
                  {getMemberBalance(activeMember.id, state.ledger)} credits
                </dd>
              </div>
            </dl>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Back to Marketplace
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToSessions();
                }}
                className="rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
              >
                View in My Sessions
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {offer.description}
            </p>

            {/* Mentor Summary & Cost Transparency */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-semibold ${
                    mentor?.avatarTone ?? 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {mentor?.initials ?? 'PM'}
                </span>
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Mentor: {mentor?.name}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {mentor?.major} · {mentor?.year}
                    </span>
                    {averageRating !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          {averageRating.toFixed(1)} ({ratingCount})
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-2 sm:border-t-0 sm:pt-0 sm:text-right dark:border-slate-700">
                <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-slate-50">
                  Cost: {offer.creditCost} {offer.creditCost === 1 ? 'credit' : 'credits'}
                </div>
                <div className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  Balance: {balance} cr · Active: {activeCount}/{MAX_ACTIVE_BOOKINGS}
                </div>
              </div>
            </div>

            {/* Slot Selection */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Select a 1-on-1 time slot
                </label>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  One learner per slot
                </span>
              </div>

              <div className="space-y-2">
                {sortedSlots.map((slot) => {
                  const isPast = new Date(slot.startTime).getTime() <= nowMs;
                  const isTaken = slot.bookedByBookingId !== null;
                  const isSelected = selectedSlotId === slot.id;

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => {
                        setSelectedSlotId(slot.id);
                        setErrorBanner(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/75 text-indigo-950 dark:border-cyan-400 dark:bg-indigo-950/70 dark:text-white'
                          : 'border-indigo-200/70 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-indigo-400/20 dark:bg-[#080d24] dark:text-slate-200 dark:hover:bg-indigo-950/40'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Calendar className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                        <div>
                          <div className="font-medium">{formatDateTime(slot.startTime)}</div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <Clock className="h-3 w-3" />
                            <span>{offer.duration} minutes</span>
                          </div>
                        </div>
                      </div>

                      {isTaken ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400">
                          <Lock className="h-3.5 w-3.5" />
                          <span>Taken</span>
                        </span>
                      ) : isPast ? (
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Past slot
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                          {isSelected ? 'Selected' : 'Available'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {errorBanner ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-100"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
                  <div className="space-y-1">
                    <p className="font-semibold">Booking blocked</p>
                    <p>{errorBanner.message}</p>
                    {errorBanner.secondary && errorBanner.secondary.length > 0 && (
                      <ul className="mt-1 list-disc pl-4 text-xs text-rose-800 dark:text-rose-200">
                        {errorBanner.secondary.map((msg, idx) => (
                          <li key={idx}>{msg}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            ) : liveValidation && !liveValidation.ok ? (
              <div
                role="status"
                className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-100"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                  <div>
                    <span className="font-semibold">Heads up: </span>
                    <span>{liveValidation.message}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                Booking deducts{' '}
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {offer.creditCost} {offer.creditCost === 1 ? 'credit' : 'credits'}
                </strong>{' '}
                now (leaving{' '}
                <strong className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {balance - offer.creditCost} credits
                </strong>
                ). Cancel 2+ hours before start for a full refund.
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleBookClick}
                className="rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 px-5 py-2 text-sm font-semibold text-white shadow-md transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
              >
                {isSubmitting ? 'Booking...' : `Confirm Booking (${offer.creditCost} cr)`}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
