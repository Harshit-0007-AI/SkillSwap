import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  List,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import type { AppState, Booking, BookingStatus, Member } from '../types/skillswap';
import {
  calculateRefund,
  formatDateTime,
  formatTimeOnly,
} from '../engine/skillswapRules';

interface SessionsViewProps {
  state: AppState;
  activeMember: Member;
  onCancelSession: (bookingId: string) => Promise<void>;
  onRateSession: (bookingId: string, score: number, comment: string) => Promise<void>;
  onBrowseMarketplace: () => void;
}

type StatusFilter = 'All' | BookingStatus;

function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function getLocalDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export function SessionsView({
  state,
  activeMember,
  onCancelSession,
  onRateSession,
  onBrowseMarketplace,
}: SessionsViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [ratingDrafts, setRatingDrafts] = useState<Record<string, { score: number; comment: string }>>({});

  const memberById = useMemo(() => {
    const map = new Map<string, Member>();
    state.members.forEach((m) => map.set(m.id, m));
    return map;
  }, [state.members]);

  const myBookings = useMemo(() => {
    return state.bookings
      .filter((b) => b.learnerId === activeMember.id)
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [state.bookings, activeMember.id]);

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'All') return myBookings;
    return myBookings.filter((b) => b.status === statusFilter);
  }, [myBookings, statusFilter]);

  const statusCounts = useMemo(
    () => ({
      Booked: myBookings.filter((b) => b.status === 'Booked').length,
      Completed: myBookings.filter((b) => b.status === 'Completed').length,
      Cancelled: myBookings.filter((b) => b.status === 'Cancelled').length,
    }),
    [myBookings]
  );

  const calendarDays = useMemo(() => {
    const days: Array<{ key: string; label: string; bookings: Booking[] }> = [];
    const base = new Date();
    base.setHours(0, 0, 0, 0);

    const byDay = new Map<string, Booking[]>();
    filteredBookings.forEach((b) => {
      const key = getLocalDayKey(new Date(b.startTime));
      const arr = byDay.get(key) ?? [];
      arr.push(b);
      byDay.set(key, arr);
    });

    for (let i = 0; i < 7; i++) {
      const d = new Date(base.getTime() + i * 24 * 60 * 60 * 1000);
      const key = getLocalDayKey(d);
      const label =
        i === 0
          ? 'Today'
          : i === 1
          ? 'Tomorrow'
          : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      days.push({
        key,
        label,
        bookings: byDay.get(key) ?? [],
      });
    }
    return days;
  }, [filteredBookings]);

  const nowMs = Date.now();

  function renderStatusBadge(status: BookingStatus) {
    if (status === 'Booked') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
          <Clock className="h-3.5 w-3.5" />
          <span>Booked</span>
        </span>
      );
    }
    if (status === 'Completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Completed</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
        <XCircle className="h-3.5 w-3.5" />
        <span>Cancelled</span>
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Sessions
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Track your upcoming classes, view your weekly calendar, and cancel honestly with the
            2-hour refund rule.
          </p>
        </div>

        {/* View Toggle & Status Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-indigo-200/70 bg-white/80 p-1 backdrop-blur-md theme-transition dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
            {(['All', 'Booked', 'Completed', 'Cancelled'] as StatusFilter[]).map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-indigo-200/70 bg-white/80 p-1 backdrop-blur-md theme-transition dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              aria-label="Calendar view"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Calendar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Spatial Status Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-cyan-200/80 bg-white/85 p-4 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-cyan-400/25 dark:bg-[#0d1433]/85">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Booked</div>
          <div className="mt-1 font-display text-2xl font-bold text-cyan-700 tabular-nums dark:text-cyan-300">
            {statusCounts.Booked} / 3
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-white/85 p-4 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-emerald-400/25 dark:bg-[#0d1433]/85">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed</div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
            {statusCounts.Completed}
          </div>
        </div>
        <div className="rounded-2xl border border-rose-200/80 bg-white/85 p-4 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-rose-400/25 dark:bg-[#0d1433]/85">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Cancelled</div>
          <div className="mt-1 font-display text-2xl font-bold text-rose-700 tabular-nums dark:text-rose-300">
            {statusCounts.Cancelled}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {myBookings.length === 0 ? (
        <div className="rounded-2xl border border-indigo-200/80 bg-white/85 px-6 py-14 text-center backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
          <Calendar className="mx-auto h-9 w-9 text-indigo-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            No sessions yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Your learning journey starts when you book your first skill.
          </p>
          <button
            type="button"
            onClick={onBrowseMarketplace}
            className="mt-5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-md transition-opacity hover:opacity-95"
          >
            Browse Skill Marketplace
          </button>
        </div>
      ) : filteredBookings.length === 0 && viewMode === 'list' ? (
        <div className="rounded-2xl border border-indigo-200/80 bg-white/85 px-6 py-10 text-center backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No {statusFilter.toLowerCase()} sessions for {activeMember.name.split(' ')[0]}.
          </p>
        </div>
      ) : viewMode === 'calendar' ? (
        /* 7-Day Visual Calendar Grid */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {calendarDays.map((day) => (
            <div
              key={day.key}
              className="flex flex-col rounded-2xl border border-indigo-200/75 bg-white/85 p-4 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-indigo-400/20 dark:bg-[#0d1433]/85"
            >
              <div className="flex items-center justify-between border-b border-indigo-100 pb-2.5 dark:border-indigo-400/15">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {day.label}
                </h3>
                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  {day.bookings.length} {day.bookings.length === 1 ? 'session' : 'sessions'}
                </span>
              </div>

              {day.bookings.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                  Open day
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {day.bookings.map((booking) => {
                    const mentor = memberById.get(booking.mentorId);
                    return (
                      <div
                        key={booking.id}
                        className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 text-xs dark:border-indigo-400/20 dark:bg-[#080d24]/70"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                            {formatTimeOnly(booking.startTime)}
                          </span>
                          {renderStatusBadge(booking.status)}
                        </div>
                        <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                          {booking.offerTitle}
                        </div>
                        <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                          {booking.id} · {mentor?.name} · {booking.duration}m
                        </div>
                        {booking.status === 'Booked' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(booking)}
                            className="mt-2 font-semibold text-rose-700 hover:underline dark:text-rose-400"
                          >
                            Cancel session
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        /* Detailed Spatial Session Cards */
        <div className="space-y-3">
          {filteredBookings.map((booking, idx) => {
            const mentor = memberById.get(booking.mentorId);
            const existingRating = state.ratings.find((r) => r.bookingId === booking.id);
            const draft = ratingDrafts[booking.id] ?? { score: 5, comment: '' };
            const refundPreview =
              booking.status === 'Booked'
                ? calculateRefund(booking.creditCost, booking.startTime, nowMs)
                : null;

            return (
              <motion.article
                key={booking.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.2) }}
                className="rounded-2xl border border-indigo-200/80 bg-white/85 p-5 backdrop-blur-xl glass-3d-surface transition-all duration-200 hover:-translate-y-0.5 dark:border-indigo-400/20 dark:bg-[#0d1433]/85"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-tabular font-semibold text-indigo-700 dark:text-cyan-300">
                        {booking.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{booking.category}</span>
                      <span aria-hidden="true">·</span>
                      {renderStatusBadge(booking.status)}
                    </div>

                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {booking.offerTitle}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                      <span>Mentor: {mentor?.name ?? 'Peer Mentor'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Date: {formatDateOnly(booking.startTime)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Time: {formatTimeOnly(booking.startTime)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{booking.duration} min</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular font-medium text-slate-800 dark:text-cyan-200">
                        {booking.creditCost} {booking.creditCost === 1 ? 'credit' : 'credits'}
                      </span>
                    </div>
                  </div>

                  {/* Status-Specific Actions */}
                  <div className="flex flex-col items-start gap-2 sm:items-end shrink-0">
                    {booking.status === 'Booked' && refundPreview && (
                      <>
                        <button
                          type="button"
                          disabled={busyBookingId === booking.id}
                          onClick={() => setCancelTarget(booking)}
                          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 transition-all hover:bg-rose-100 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 dark:border-rose-500/35 dark:bg-rose-950/55 dark:text-rose-200 dark:hover:bg-rose-900/60"
                        >
                          Cancel Session
                        </button>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {refundPreview.isFullRefund
                            ? `Eligible for full ${refundPreview.refundAmount}-credit refund`
                            : `Under 2h away · ${refundPreview.refundAmount}-credit (50%) refund`}
                        </span>
                      </>
                    )}

                    {booking.status === 'Cancelled' && (
                      <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        Refunded {booking.refundAmount ?? 0}{' '}
                        {(booking.refundAmount ?? 0) === 1 ? 'credit' : 'credits'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Rating Section for Completed Sessions */}
                {booking.status === 'Completed' && (
                  <div className="mt-4 border-t border-indigo-100 pt-4 dark:border-indigo-400/15">
                    {existingRating ? (
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                          <span className="font-medium">Your rating:</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-500">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`h-4 w-4 ${
                                  n <= existingRating.score
                                    ? 'fill-amber-400 text-amber-500'
                                    : 'text-slate-300 dark:text-slate-600'
                                }`}
                              />
                            ))}
                          </span>
                          <span className="font-mono-tabular text-xs font-semibold">
                            {existingRating.score}/5
                          </span>
                          {existingRating.comment && (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              — &ldquo;{existingRating.comment}&rdquo;
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Rating submitted (1 per session)
                        </span>
                      </div>
                    ) : (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setBusyBookingId(booking.id);
                          try {
                            await onRateSession(booking.id, draft.score, draft.comment);
                          } finally {
                            setBusyBookingId(null);
                          }
                        }}
                        className="flex flex-col gap-3 sm:flex-row sm:items-end"
                      >
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Rate your session with {mentor?.name.split(' ')[0]} (1–5)
                          </label>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((starValue) => {
                              const active = starValue <= draft.score;
                              return (
                                <button
                                  key={starValue}
                                  type="button"
                                  aria-label={`Rate ${starValue} out of 5`}
                                  onClick={() =>
                                    setRatingDrafts((prev) => ({
                                      ...prev,
                                      [booking.id]: { ...draft, score: starValue },
                                    }))
                                  }
                                  className="rounded p-1 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-cyan-400"
                                >
                                  <Star
                                    className={`h-5 w-5 ${
                                      active
                                        ? 'fill-amber-400 text-amber-500'
                                        : 'text-slate-300 dark:text-slate-600'
                                    }`}
                                  />
                                </button>
                              );
                            })}
                            <span className="ml-1.5 font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {draft.score}/5
                            </span>
                          </div>
                        </div>

                        <div className="flex-1">
                          <label
                            htmlFor={`rating-note-${booking.id}`}
                            className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Short feedback (optional)
                          </label>
                          <input
                            id={`rating-note-${booking.id}`}
                            type="text"
                            value={draft.comment}
                            onChange={(e) =>
                              setRatingDrafts((prev) => ({
                                ...prev,
                                [booking.id]: { ...draft, comment: e.target.value },
                              }))
                            }
                            placeholder="What helped you most?"
                            maxLength={140}
                            className="w-full rounded-xl border border-indigo-200/80 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={busyBookingId === booking.id}
                          className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          {busyBookingId === booking.id ? 'Saving...' : 'Submit Rating'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Cancellation Confirmation Modal */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040714]/70 p-4 backdrop-blur-xs"
        >
          {(() => {
            const refundInfo = calculateRefund(
              cancelTarget.creditCost,
              cancelTarget.startTime,
              Date.now()
            );
            return (
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-md rounded-2xl border border-indigo-200/80 bg-white p-6 shadow-2xl dark:border-indigo-400/25 dark:bg-[#0d1433]"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                    <h3
                      id="cancel-dialog-title"
                      className="font-display text-lg font-bold text-slate-900 dark:text-white"
                    >
                      Cancel this session?
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCancelTarget(null)}
                    aria-label="Close confirmation dialog"
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-indigo-950"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                  <p>
                    You&apos;re cancelling{' '}
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      {cancelTarget.offerTitle}
                    </strong>{' '}
                    ({cancelTarget.id}) scheduled for{' '}
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      {formatDateTime(cancelTarget.startTime)}
                    </strong>
                    .
                  </p>

                  <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/50 p-4 dark:border-indigo-400/20 dark:bg-[#080d24]">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      2-Hour Cancellation Policy
                    </div>
                    <div className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      Refund: +{refundInfo.refundAmount}{' '}
                      {refundInfo.refundAmount === 1 ? 'credit' : 'credits'}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {refundInfo.isFullRefund
                        ? `Because this session is 2 or more hours away, you receive a full 100% refund of ${cancelTarget.creditCost} credits.`
                        : `Because this session starts in less than 2 hours, you receive a 50% refund rounded down (50% of ${cancelTarget.creditCost} = ${refundInfo.refundAmount} ${
                            refundInfo.refundAmount === 1 ? 'credit' : 'credits'
                          }).`}
                    </p>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    This time slot will immediately open back up for other students.
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setCancelTarget(null)}
                    className="rounded-xl border border-indigo-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-indigo-400/25 dark:text-slate-200 dark:hover:bg-indigo-950/60"
                  >
                    Keep Booking
                  </button>
                  <button
                    type="button"
                    disabled={busyBookingId === cancelTarget.id}
                    onClick={async () => {
                      const id = cancelTarget.id;
                      setBusyBookingId(id);
                      try {
                        await onCancelSession(id);
                      } finally {
                        setBusyBookingId(null);
                        setCancelTarget(null);
                      }
                    }}
                    className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60 dark:bg-rose-600 dark:hover:bg-rose-500"
                  >
                    {busyBookingId === cancelTarget.id ? 'Cancelling...' : 'Confirm Cancellation'}
                  </button>
                </div>
              </motion.div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
