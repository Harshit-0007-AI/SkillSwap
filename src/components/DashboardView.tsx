import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  GraduationCap,
  HelpCircle,
  IdCard,
  Users,
  Wallet,
} from 'lucide-react';
import type { AppState, Member, Offer } from '../types/skillswap';
import {
  MAX_ACTIVE_BOOKINGS,
  formatDateTime,
  getMemberActiveBookings,
  getMemberBalance,
  getOfferOpenSlots,
} from '../engine/skillswapRules';
import type { NavTab } from './TopNav';
import { HeroSculpture3D } from './HeroSculpture3D';
import { SkillExchange3DScene } from './SkillExchange3DScene';

interface DashboardViewProps {
  state: AppState;
  activeMember: Member;
  isDark: boolean;
  onNavigate: (tab: NavTab) => void;
  onSwitchMember: (memberId: string) => void;
  onSelectOffer: (offer: Offer) => void;
  onOpenGuide: () => void;
}

export function DashboardView({
  state,
  activeMember,
  isDark,
  onNavigate,
  onSwitchMember,
  onSelectOffer,
  onOpenGuide,
}: DashboardViewProps) {
  const nowMs = Date.now();
  const firstName = activeMember.name.split(' ')[0];
  const balance = getMemberBalance(activeMember.id, state.ledger);
  const [displayedBalance, setDisplayedBalance] = useState(balance);
  const [cardTilt, setCardTilt] = useState({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50 });

  useEffect(() => {
    if (displayedBalance === balance) return;
    const start = displayedBalance;
    const diff = balance - start;
    const duration = 260;
    const startTs = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const p = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplayedBalance(Math.round(start + diff * eased));
      if (p < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [balance, displayedBalance]);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  const activeBookings = useMemo(
    () =>
      [...getMemberActiveBookings(activeMember.id, state.bookings)].sort(
        (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      ),
    [activeMember.id, state.bookings]
  );

  const completedLearned = state.bookings.filter(
    (b) => b.learnerId === activeMember.id && b.status === 'Completed'
  ).length;
  const completedTaught = state.bookings.filter(
    (b) => b.mentorId === activeMember.id && b.status === 'Completed'
  ).length;
  const incomingMentorBookings = state.bookings.filter(
    (b) => b.mentorId === activeMember.id && b.status === 'Booked'
  ).length;
  const myOffersCount = state.offers.filter((o) => o.mentorId === activeMember.id).length;

  const memberById = useMemo(() => {
    const map = new Map<string, Member>();
    state.members.forEach((m) => map.set(m.id, m));
    return map;
  }, [state.members]);

  const recommendedOffers = useMemo(() => {
    const bookedCategories = new Set(
      state.bookings
        .filter((b) => b.learnerId === activeMember.id)
        .map((b) => b.category)
    );
    const openCandidates = state.offers.filter(
      (o) => o.mentorId !== activeMember.id && getOfferOpenSlots(o, nowMs).length > 0
    );
    const matched = openCandidates.filter((o) => bookedCategories.has(o.category));
    if (matched.length > 0) return matched.slice(0, 3);
    return openCandidates.slice(0, 3);
  }, [state.offers, state.bookings, activeMember.id, nowMs]);

  function handleIdentityMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setCardTilt({
      rotateX: (0.5 - py) * 8,
      rotateY: (px - 0.5) * 10,
      glowX: Math.round(px * 100),
      glowY: Math.round(py * 100),
    });
  }

  function handleIdentityMouseLeave() {
    setCardTilt({ rotateX: 0, rotateY: 0, glowX: 50, glowY: 50 });
  }

  return (
    <div className="space-y-8">
      {/* Sculptural 3D Hero Environment + Roll Number Identity */}
      <section
        aria-label="SkillSwap 3D hero and examination identity"
        className="relative overflow-hidden rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-white/95 via-indigo-50/75 to-cyan-50/70 p-5 backdrop-blur-xl glass-3d-surface theme-transition sm:p-8 dark:border-indigo-400/25 dark:from-[#0b112c]/95 dark:via-[#11193f]/90 dark:to-[#0b2545]/85"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left: Exact Required Hero Copy, Dual CTAs, Member Switcher & Greeting */}
          <div className="space-y-5 lg:col-span-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-indigo-700 dark:text-cyan-300">
              <GraduationCap className="h-4 w-4" />
              <span>SkillSwap · Teach One Hour. Learn One Hour.</span>
            </div>

            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl lg:text-[2.6rem] lg:leading-[1.12] dark:text-white [text-wrap:balance]">
              Exchange Skills. Share Knowledge. Grow Together.
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              Discover new skills, teach what you know and grow together through a community powered
              by knowledge exchange.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('marketplace')}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_10px_28px_-8px_rgba(99,102,241,0.75)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-8px_rgba(34,211,238,0.75)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0"
              >
                <span>Explore Marketplace</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200/90 bg-white/85 px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-50/70 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:border-indigo-400/25 dark:bg-[#131c44]/85 dark:text-slate-100 dark:hover:border-cyan-400/50 whitespace-nowrap shrink-0"
              >
                <HelpCircle className="h-4 w-4 text-indigo-600 dark:text-cyan-400" />
                <span>How It Works</span>
              </button>
            </div>

            {/* Dynamic Greeting + Inline Demo Member Switcher */}
            <div className="rounded-2xl border border-indigo-200/70 bg-white/75 p-4 backdrop-blur-md dark:border-indigo-400/20 dark:bg-[#080d24]/70">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Welcome back, {firstName}!
                </span>
                <span className="font-mono-tabular font-semibold text-indigo-700 dark:text-cyan-300">
                  {balance} {balance === 1 ? 'credit' : 'credits'} available
                </span>
              </div>
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                <label
                  htmlFor="dashboard-member-select"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 shrink-0 dark:text-slate-300"
                >
                  <Users className="h-3.5 w-3.5 text-indigo-600 dark:text-cyan-400" />
                  <span>Active Student:</span>
                </label>
                <select
                  id="dashboard-member-select"
                  value={activeMember.id}
                  onChange={(e) => onSwitchMember(e.target.value)}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 shadow-xs transition-colors focus:border-indigo-500 focus:outline-none dark:border-indigo-400/25 dark:bg-[#121a3d] dark:text-slate-100"
                >
                  {state.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.major} · {getMemberBalance(m.id, state.ledger)} cr)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Right: Real Three.js 3D Sculptural Emblem + Floating Roll Number Glass Card (Roll Number first on mobile/tablet) */}
          <div className="flex flex-col-reverse gap-4 lg:flex-col lg:col-span-6">
            <div className="relative overflow-hidden rounded-2xl border border-indigo-200/60 bg-gradient-to-b from-indigo-100/40 via-violet-50/30 to-cyan-50/30 theme-transition dark:border-indigo-400/20 dark:from-[#0e1538]/70 dark:via-[#141744]/60 dark:to-[#091c34]/65">
              <HeroSculpture3D isDark={isDark} />
            </div>

            {/* Dedicated 3D Glassmorphic Roll Number Identity Card */}
            <div className="[perspective:1000px]">
              <div
                onMouseMove={handleIdentityMouseMove}
                onMouseLeave={handleIdentityMouseLeave}
                style={{
                  transform: `rotateX(${cardTilt.rotateX}deg) rotateY(${cardTilt.rotateY}deg)`,
                  backgroundImage: isDark
                    ? `radial-gradient(circle at ${cardTilt.glowX}% ${cardTilt.glowY}%, rgba(34, 211, 238, 0.2), rgba(139, 92, 246, 0.1) 45%, transparent 72%)`
                    : `radial-gradient(circle at ${cardTilt.glowX}% ${cardTilt.glowY}%, rgba(37, 99, 235, 0.14), rgba(16, 185, 129, 0.06) 48%, transparent 72%)`,
                }}
                className="rounded-2xl border border-indigo-200/85 bg-white/88 p-5 backdrop-blur-xl glass-3d-surface transition-transform duration-200 ease-out will-change-transform dark:border-cyan-300/30 dark:bg-[#0d1434]/88"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-cyan-300">
                    <IdCard className="h-4 w-4" />
                    <span>Student Examination Identity</span>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-violet-200/80">
                    {activeMember.name} · {balance} cr
                  </span>
                </div>

                <div className="mt-3 flex flex-col gap-1 border-t border-indigo-100 pt-3 sm:flex-row sm:items-baseline sm:justify-between dark:border-indigo-400/15">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Roll Number
                  </span>
                  <span className="font-mono-tabular text-2xl font-extrabold tracking-wider text-slate-950 sm:text-3xl dark:text-white">
                    {state.rollNumber}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live 3D Peer Skill Constellation & Time-Credit Core */}
      <SkillExchange3DScene
        state={state}
        activeMember={activeMember}
        isDark={isDark}
        onSwitchMember={onSwitchMember}
      />

      {/* 4-Column Live Statistics Strip */}
      <section aria-label="Member summary metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-cyan-200/80 bg-white/85 p-5 backdrop-blur-md glass-3d-surface hover:-translate-y-1 dark:border-cyan-400/25 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Credit Balance</span>
            <Wallet className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
            {displayedBalance}
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Every skill you share earns more credits
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-200/80 bg-white/85 p-5 backdrop-blur-md glass-3d-surface hover:-translate-y-1 dark:border-indigo-400/25 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Upcoming Learning</span>
            <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
            {activeBookings.length} / {MAX_ACTIVE_BOOKINGS}
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Maximum {MAX_ACTIVE_BOOKINGS} active bookings allowed
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-white/85 p-5 backdrop-blur-md glass-3d-surface hover:-translate-y-1 dark:border-emerald-400/25 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Completed Sessions</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
            {completedLearned + completedTaught}
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {completedLearned} learned · {completedTaught} taught
          </p>
        </div>

        <div className="rounded-2xl border border-violet-200/80 bg-white/85 p-5 backdrop-blur-md glass-3d-surface hover:-translate-y-1 dark:border-violet-400/25 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Mentor Activity</span>
            <GraduationCap className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
            {incomingMentorBookings}
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Incoming bookings across {myOffersCount} offers
          </p>
        </div>
      </section>

      {/* Quick Navigation Cards */}
      <section aria-label="Quick navigation">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Jump into a Workspace
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              tab: 'marketplace' as NavTab,
              title: 'Skill Marketplace',
              desc: 'Search 14+ peer offers, filter by category & level, and book open slots.',
              icon: Compass,
            },
            {
              tab: 'sessions' as NavTab,
              title: 'My Sessions',
              desc: 'Track upcoming classes, view your 7-day calendar, cancel or rate completed sessions.',
              icon: Calendar,
            },
            {
              tab: 'wallet' as NavTab,
              title: 'Credit Wallet',
              desc: 'Inspect your 10 starting credits, earnings, refunds, and export CSV ledger.',
              icon: Wallet,
            },
            {
              tab: 'mentor' as NavTab,
              title: 'Mentor Desk',
              desc: 'Publish new skill offers with future slots and complete sessions to earn credits.',
              icon: BookOpen,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="group flex flex-col justify-between rounded-2xl border border-indigo-200/75 bg-white/85 p-5 text-left backdrop-blur-md glass-3d-surface transition-all duration-200 hover:-translate-y-1 hover:border-indigo-400 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:border-indigo-400/20 dark:bg-[#0d1433]/85 dark:hover:border-cyan-400/45"
              >
                <div>
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/15 to-cyan-500/20 text-indigo-700 transition-transform duration-200 group-hover:scale-105 dark:from-violet-500/25 dark:to-cyan-400/25 dark:text-cyan-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 transition-transform group-hover:translate-x-0.5 dark:text-cyan-400">
                  <span>Open {item.title}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Split Row: Upcoming Learning Sessions + Recommended Skills */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-indigo-200/75 bg-white/85 p-5 backdrop-blur-md glass-3d-surface lg:col-span-6 dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Upcoming Learning Sessions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sessions')}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 dark:text-cyan-400"
            >
              Manage all
            </button>
          </div>

          {activeBookings.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-indigo-200 px-4 py-8 text-center dark:border-indigo-400/20">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No sessions yet. Your learning journey starts when you book your first skill.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('marketplace')}
                className="mt-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:opacity-95"
              >
                Browse Marketplace
              </button>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-indigo-100 dark:divide-indigo-400/15">
              {activeBookings.map((booking) => {
                const mentor = memberById.get(booking.mentorId);
                return (
                  <div key={booking.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                        {booking.id} · {formatDateTime(booking.startTime)}
                      </div>
                      <div className="truncate font-medium text-slate-900 dark:text-white">
                        {booking.offerTitle}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        Mentor: {mentor?.name} · {booking.duration} min
                      </div>
                    </div>
                    <span className="font-mono-tabular shrink-0 text-xs font-semibold text-indigo-700 dark:text-cyan-300">
                      {booking.creditCost} cr
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-indigo-200/75 bg-white/85 p-5 backdrop-blur-md glass-3d-surface lg:col-span-6 dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recommended for {firstName}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('marketplace')}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 dark:text-cyan-400"
            >
              See all skills
            </button>
          </div>

          <div className="mt-3 divide-y divide-indigo-100 dark:divide-indigo-400/15">
            {recommendedOffers.map((offer) => {
              const mentor = memberById.get(offer.mentorId);
              const openCount = getOfferOpenSlots(offer, nowMs).length;
              return (
                <div key={offer.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {offer.category} · {offer.level} · {offer.duration} min
                    </div>
                    <div className="truncate font-medium text-slate-900 dark:text-white">
                      {offer.title}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      by {mentor?.name} · {openCount} open {openCount === 1 ? 'slot' : 'slots'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectOffer(offer)}
                    className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 dark:border-indigo-400/30 dark:bg-indigo-950/60 dark:text-cyan-300 dark:hover:bg-indigo-900/60"
                  >
                    Book ({offer.creditCost} cr)
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
