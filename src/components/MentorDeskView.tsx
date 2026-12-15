import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Lock,
  Plus,
  Sparkles,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  AppState,
  BookingStatus,
  Category,
  Duration,
  Level,
  Member,
} from '../types/skillswap';
import {
  CATEGORIES,
  LEVELS,
  formatDateTime,
  getOfferOpenSlots,
  getOfferRatingStats,
} from '../engine/skillswapRules';
import type { CreateOfferInput } from '../engine/skillswapRules';

interface MentorDeskViewProps {
  state: AppState;
  activeMember: Member;
  onCreateOffer: (input: CreateOfferInput) => Promise<{ ok: boolean; message: string }>;
  onCompleteSession: (bookingId: string) => Promise<void>;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function MentorDeskView({
  state,
  activeMember,
  onCreateOffer,
  onCompleteSession,
}: MentorDeskViewProps) {
  const nowMs = Date.now();
  const defaultSlotDate = new Date(nowMs + 24 * 60 * 60 * 1000);
  defaultSlotDate.setHours(17, 0, 0, 0);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category>('Coding & Tech');
  const [level, setLevel] = useState<Level>('Beginner');
  const [duration, setDuration] = useState<Duration>(60);
  const [creditCost, setCreditCost] = useState<number>(2);
  const [slotInput, setSlotInput] = useState<string>(toLocalDateTimeInputValue(defaultSlotDate));
  const [slotList, setSlotList] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [expandedOfferIds, setExpandedOfferIds] = useState<Record<string, boolean>>({});

  const memberById = useMemo(() => {
    const map = new Map<string, Member>();
    state.members.forEach((m) => map.set(m.id, m));
    return map;
  }, [state.members]);

  // Mentor's incoming bookings sorted by start time
  const mentorBookings = useMemo(() => {
    return state.bookings
      .filter((b) => b.mentorId === activeMember.id)
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [state.bookings, activeMember.id]);

  const myOffers = useMemo(() => {
    return state.offers.filter((o) => o.mentorId === activeMember.id);
  }, [state.offers, activeMember.id]);

  const earningsSummary = useMemo(() => {
    const earned = state.ledger
      .filter((e) => e.memberId === activeMember.id && e.type === 'Earning')
      .reduce((s, e) => s + e.amount, 0);
    const pendingCredits = mentorBookings
      .filter((b) => b.status === 'Booked')
      .reduce((s, b) => s + b.creditCost, 0);
    const completedCount = mentorBookings.filter((b) => b.status === 'Completed').length;
    return { earned, pendingCredits, completedCount };
  }, [state.ledger, activeMember.id, mentorBookings]);

  // Top Mentors leaderboard by completed sessions
  const mentorLeaderboard = useMemo(() => {
    return state.members
      .map((member) => {
        const completedCount = state.bookings.filter(
          (b) => b.mentorId === member.id && b.status === 'Completed'
        ).length;
        const mentorRatings = state.ratings.filter((r) => r.mentorId === member.id);
        const avg =
          mentorRatings.length > 0
            ? Math.round(
                (mentorRatings.reduce((s, r) => s + r.score, 0) / mentorRatings.length) * 10
              ) / 10
            : null;
        return { member, completedCount, avg, ratingCount: mentorRatings.length };
      })
      .sort((a, b) => {
        if (b.completedCount !== a.completedCount) return b.completedCount - a.completedCount;
        return (b.avg ?? 0) - (a.avg ?? 0);
      });
  }, [state.members, state.bookings, state.ratings]);

  function addSlotFromInput() {
    setFormError(null);
    if (!slotInput) {
      setFormError('Please select a date and time before adding a slot.');
      return;
    }
    const parsed = new Date(slotInput);
    if (Number.isNaN(parsed.getTime())) {
      setFormError('Invalid date or time selected.');
      return;
    }
    const iso = parsed.toISOString();
    if (parsed.getTime() <= Date.now()) {
      setFormError('Time slots must be in the future.');
      return;
    }
    if (parsed.getTime() > Date.now() + 7 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000) {
      setFormError('Please pick time slots within the next 7 days.');
      return;
    }
    if (slotList.includes(iso)) {
      setFormError('That time slot is already in your list.');
      return;
    }
    setSlotList((prev) =>
      [...prev, iso].sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
    );
  }

  function addPresetSlot(daysAhead: number, hour24: number) {
    setFormError(null);
    const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
    d.setHours(hour24, 0, 0, 0);
    const iso = d.toISOString();
    if (!slotList.includes(iso)) {
      setSlotList((prev) =>
        [...prev, iso].sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
      );
    }
  }

  function removeSlot(iso: string) {
    setSlotList((prev) => prev.filter((item) => item !== iso));
  }

  async function handleSubmitOffer(e: React.FormEvent) {
    e.preventDefault();
    if (isCreating) return;
    setFormError(null);
    setFormSuccess(null);

    setIsCreating(true);
    try {
      const res = await onCreateOffer({
        title,
        description,
        category,
        level,
        duration,
        creditCost,
        slotTimesIso: slotList,
      });

      if (!res.ok) {
        setFormError(res.message);
        return;
      }

      setFormSuccess(res.message);
      setTitle('');
      setDescription('');
      setSlotList([]);
    } finally {
      setIsCreating(false);
    }
  }

  function renderBookingStatus(status: BookingStatus) {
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
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Mentor Desk
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Have a skill worth sharing? Create an offer and help another student learn something new.
        </p>
      </div>

      {/* Mentor Earnings & Teaching Overview Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-200/80 bg-white/85 p-5 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-emerald-400/25 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Credits Earned Teaching</span>
            <Coins className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
            +{earningsSummary.earned} cr
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Across {earningsSummary.completedCount} completed sessions
          </p>
        </div>

        <div className="rounded-2xl border border-cyan-200/80 bg-white/85 p-5 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-cyan-400/25 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pending on Completion</span>
            <Clock className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
            +{earningsSummary.pendingCredits} cr
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Released to your wallet once completed
          </p>
        </div>

        <div className="rounded-2xl border border-violet-200/80 bg-white/85 p-5 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-violet-400/25 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Published Skill Offers</span>
            <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
            {myOffers.length}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active listings in Marketplace
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Bookings on Your Offers + Your Offers */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-indigo-200/80 bg-white/85 p-5 backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Bookings on Your Offers
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sorted by start time · Credits arrive in your wallet only after you mark a
                  session Completed
                </p>
              </div>
            </div>

            {mentorBookings.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-indigo-200 px-4 py-8 text-center dark:border-indigo-400/20">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No student bookings on your offers yet
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Create a skill offer or add open slots so peers can schedule a session with you.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-indigo-100 dark:divide-indigo-400/15">
                {mentorBookings.map((booking) => {
                  const learner = memberById.get(booking.learnerId);
                  const hasStarted = nowMs >= new Date(booking.startTime).getTime();

                  return (
                    <div
                      key={booking.id}
                      className="flex flex-col gap-3 py-4 first:pt-2 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono-tabular font-semibold text-indigo-700 dark:text-cyan-300">
                            {booking.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          {renderBookingStatus(booking.status)}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                            +{booking.creditCost} cr
                          </span>
                        </div>
                        <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {booking.offerTitle}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          Learner: <strong>{learner?.name ?? 'Student'}</strong> (
                          {learner?.major ?? 'Student'}) · {formatDateTime(booking.startTime)} (
                          {booking.duration} min)
                        </div>
                      </div>

                      <div className="shrink-0">
                        {booking.status === 'Booked' ? (
                          <div className="flex flex-col items-start gap-1 sm:items-end">
                            <button
                              type="button"
                              disabled={completingId === booking.id}
                              onClick={async () => {
                                setCompletingId(booking.id);
                                try {
                                  await onCompleteSession(booking.id);
                                } finally {
                                  setCompletingId(null);
                                }
                              }}
                              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 ${
                                hasStarted
                                  ? 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                                  : 'border border-indigo-200 bg-indigo-50/70 text-slate-700 hover:bg-indigo-100 dark:border-indigo-400/25 dark:bg-[#131c44] dark:text-slate-300 dark:hover:bg-indigo-900/60'
                              }`}
                            >
                              {completingId === booking.id
                                ? 'Completing...'
                                : `Mark Completed (+${booking.creditCost} cr)`}
                            </button>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {hasStarted
                                ? 'Session has started — ready to complete'
                                : 'Completes after start time'}
                            </span>
                          </div>
                        ) : booking.status === 'Completed' ? (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            Credits added
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Slot reopened
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Your Published Offers with Expandable Slot Inspection */}
          <section className="rounded-2xl border border-indigo-200/80 bg-white/85 p-5 backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Your Published Offers ({myOffers.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any offer to inspect its scheduled time slots
            </p>
            <div className="mt-4 divide-y divide-indigo-100 dark:divide-indigo-400/15">
              {myOffers.map((offer) => {
                const openSlots = getOfferOpenSlots(offer, nowMs);
                const { averageRating, ratingCount } = getOfferRatingStats(offer.id, state.ratings);
                const isExpanded = Boolean(expandedOfferIds[offer.id]);
                const sortedSlots = [...offer.slots].sort(
                  (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
                );

                return (
                  <div key={offer.id} className="py-3.5 first:pt-1 last:pb-1">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedOfferIds((prev) => ({ ...prev, [offer.id]: !isExpanded }))
                      }
                      aria-expanded={isExpanded}
                      className="flex w-full flex-col gap-2 text-left sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {offer.category} · {offer.level} · {offer.duration} min
                        </div>
                        <div className="font-medium text-slate-900 dark:text-white">
                          {offer.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums dark:text-slate-300">
                        <span className="font-mono-tabular font-semibold text-indigo-700 dark:text-cyan-300">
                          {offer.creditCost} cr
                        </span>
                        <span>
                          {openSlots.length === 0 ? 'Fully Booked' : `${openSlots.length} open`}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 text-amber-500" />
                          {averageRating !== null ? `${averageRating} (${ratingCount})` : 'New'}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 dark:border-indigo-400/15 dark:bg-[#080d24]/70">
                        <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Time Slots ({sortedSlots.length})
                        </div>
                        <ul className="space-y-1.5 text-xs">
                          {sortedSlots.map((slot) => {
                            const isBooked = slot.bookedByBookingId !== null;
                            const isPast = new Date(slot.startTime).getTime() <= nowMs;
                            return (
                              <li
                                key={slot.id}
                                className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300"
                              >
                                <span>{formatDateTime(slot.startTime)}</span>
                                {isBooked ? (
                                  <span className="inline-flex items-center gap-1 font-mono-tabular font-medium text-cyan-700 dark:text-cyan-300">
                                    <Lock className="h-3 w-3" />
                                    Booked ({slot.bookedByBookingId})
                                  </span>
                                ) : isPast ? (
                                  <span className="text-slate-400">Past</span>
                                ) : (
                                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                    Open
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Top Mentors Leaderboard */}
          <section className="rounded-2xl border border-indigo-200/80 bg-white/85 p-5 backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-indigo-600 dark:text-cyan-400" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Top Campus Mentors
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Ranked by completed teaching sessions and learner ratings
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-indigo-100 text-xs text-slate-500 dark:border-indigo-400/15 dark:text-slate-400">
                    <th className="py-2 pr-3">Mentor</th>
                    <th className="py-2 px-3 text-right">Completed</th>
                    <th className="py-2 pl-3 text-right">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-100/70 dark:divide-indigo-400/10">
                  {mentorLeaderboard.map((row, idx) => (
                    <tr key={row.member.id}>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-tabular text-[11px] font-bold ${
                              idx === 0
                                ? 'bg-gradient-to-br from-emerald-500 to-cyan-500 text-white shadow-xs'
                                : idx === 1
                                ? 'bg-gradient-to-br from-slate-300 to-slate-500 text-slate-950 shadow-xs'
                                : idx === 2
                                ? 'bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-600 dark:bg-indigo-950/70 dark:text-slate-300'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <div>
                            <div className="font-medium text-slate-900 dark:text-white">
                              {row.member.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {row.member.major}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {row.completedCount}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                        {row.avg !== null ? `${row.avg.toFixed(1)} (${row.ratingCount})` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Column: Create New Offer Form */}
        <div className="lg:col-span-5">
          <section className="rounded-2xl border border-indigo-200/80 bg-white/85 p-5 backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Create a New Skill Offer
              </h3>
              <span className="font-mono-tabular text-xs font-semibold text-indigo-700 dark:text-cyan-300">
                {category}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Publish a 30- or 60-minute 1-on-1 session and earn 1 to 5 credits once completed.
            </p>

            <form onSubmit={handleSubmitOffer} className="mt-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-100"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
                  <span>{formError}</span>
                </div>
              )}

              {formSuccess && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/50 dark:text-emerald-100"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <span>{formSuccess}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="offer-title"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Skill Title
                </label>
                <input
                  id="offer-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Tailwind CSS Grid & Flexbox Workshop"
                  maxLength={80}
                  className="w-full rounded-xl border border-indigo-200/80 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="offer-description"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  What will a student learn?
                </label>
                <textarea
                  id="offer-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Briefly describe what you'll cover together in this 1-on-1 session."
                  maxLength={220}
                  className="w-full rounded-xl border border-indigo-200/80 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="offer-category"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Category
                  </label>
                  <select
                    id="offer-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Category)}
                    className="w-full rounded-xl border border-indigo-200/80 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="offer-level"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Level
                  </label>
                  <select
                    id="offer-level"
                    value={level}
                    onChange={(e) => setLevel(e.target.value as Level)}
                    className="w-full rounded-xl border border-indigo-200/80 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
                  >
                    {LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="offer-duration"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Duration
                  </label>
                  <select
                    id="offer-duration"
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value) as Duration)}
                    className="w-full rounded-xl border border-indigo-200/80 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
                  >
                    <option value={30}>30 minutes</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="offer-cost"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Credit Cost (1–5)
                  </label>
                  <select
                    id="offer-cost"
                    value={creditCost}
                    onChange={(e) => setCreditCost(Number(e.target.value))}
                    className="w-full rounded-xl border border-indigo-200/80 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
                  >
                    {[1, 2, 3, 4, 5].map((c) => (
                      <option key={c} value={c}>
                        {c} {c === 1 ? 'credit' : 'credits'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Time Slots Builder */}
              <div className="border-t border-indigo-100 pt-4 dark:border-indigo-400/15">
                <label
                  htmlFor="offer-slot-picker"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Available Time Slots (next 7 days)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="offer-slot-picker"
                    type="datetime-local"
                    value={slotInput}
                    onChange={(e) => setSlotInput(e.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-indigo-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-900 theme-transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={addSlotFromInput}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-2 text-xs font-semibold text-indigo-800 theme-transition hover:bg-indigo-100 dark:border-indigo-400/25 dark:bg-[#131c44] dark:text-cyan-300 dark:hover:bg-indigo-900/60 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Slot</span>
                  </button>
                </div>

                {/* Quick Presets */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Quick add:
                  </span>
                  <button
                    type="button"
                    onClick={() => addPresetSlot(1, 17)}
                    className="rounded-lg border border-indigo-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-indigo-50 dark:border-indigo-400/20 dark:text-slate-300 dark:hover:bg-indigo-950"
                  >
                    Tomorrow 5 PM
                  </button>
                  <button
                    type="button"
                    onClick={() => addPresetSlot(2, 16)}
                    className="rounded-lg border border-indigo-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-indigo-50 dark:border-indigo-400/20 dark:text-slate-300 dark:hover:bg-indigo-950"
                  >
                    In 2 days 4 PM
                  </button>
                  <button
                    type="button"
                    onClick={() => addPresetSlot(4, 18)}
                    className="rounded-lg border border-indigo-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-indigo-50 dark:border-indigo-400/20 dark:text-slate-300 dark:hover:bg-indigo-950"
                  >
                    In 4 days 6 PM
                  </button>
                </div>

                {slotList.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {slotList.map((iso) => (
                      <li
                        key={iso}
                        className="flex items-center justify-between rounded-xl border border-indigo-200/70 bg-indigo-50/40 px-3 py-2 text-xs text-slate-800 dark:border-indigo-400/20 dark:bg-[#080d24] dark:text-slate-200"
                      >
                        <span className="inline-flex items-center gap-2">
                          <CalendarPlus className="h-3.5 w-3.5 text-indigo-600 dark:text-cyan-400" />
                          <span>{formatDateTime(iso)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeSlot(iso)}
                          aria-label={`Remove slot ${formatDateTime(iso)}`}
                          className="rounded p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    No slots added yet. Add at least one future time slot to publish.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isCreating}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_22px_-6px_rgba(99,102,241,0.65)] transition-all hover:opacity-95 active:scale-[0.985] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
              >
                {isCreating ? 'Publishing...' : 'Publish Skill Offer'}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
