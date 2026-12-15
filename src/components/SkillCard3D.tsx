import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Clock, Lock, Star, UserCheck } from 'lucide-react';
import type { Category, Member, Offer } from '../types/skillswap';

interface SkillCard3DProps {
  offer: Offer;
  mentor: Member | undefined;
  openSlotsCount: number;
  isFullyBooked: boolean;
  isOwnOffer: boolean;
  averageRating: number | null;
  ratingCount: number;
  index: number;
  onSelectOffer: (offer: Offer) => void;
  onAttemptSelfOfferNotice: (offer: Offer) => void;
}

function Category3DArtwork({ category, hovered }: { category: Category; hovered: boolean }) {
  const depthShift = hovered ? 'translateZ(26px)' : 'translateZ(14px)';

  if (category === 'Coding & Tech') {
    return (
      <div className="relative h-14 w-14 preserve-3d">
        <div
          style={{ transform: `rotateX(22deg) rotateY(-24deg) ${depthShift}` }}
          className="absolute inset-1 rounded-xl border border-cyan-300/60 bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 shadow-[0_12px_24px_-6px_rgba(6,182,212,0.55)] transition-transform duration-300 flex items-center justify-center font-mono-tabular text-xs font-bold text-white"
        >
          &lt;/&gt;
        </div>
        <div
          style={{ transform: 'translateZ(4px) translate(8px, 8px)' }}
          className="absolute inset-2 rounded-xl border border-indigo-400/30 bg-indigo-950/50"
        />
      </div>
    );
  }

  if (category === 'Design & Media') {
    return (
      <div className="relative h-14 w-14 preserve-3d">
        <div
          style={{ transform: `rotateX(16deg) rotateY(22deg) ${depthShift}` }}
          className="absolute inset-1.5 rounded-2xl border border-violet-300/60 bg-gradient-to-tr from-fuchsia-600 via-violet-500 to-cyan-400 shadow-[0_12px_24px_-6px_rgba(139,92,246,0.55)] transition-transform duration-300 flex items-center justify-center"
        >
          <span className="h-5 w-5 rounded-full border-2 border-white/90 bg-white/25" />
        </div>
        <div
          style={{ transform: 'translateZ(4px) translate(-6px, 7px)' }}
          className="absolute inset-2.5 rounded-xl border border-cyan-300/40 bg-cyan-400/20 backdrop-blur-xs"
        />
      </div>
    );
  }

  if (category === 'Music & Arts') {
    return (
      <div className="relative h-14 w-14 preserve-3d">
        <div
          style={{ transform: `rotateX(24deg) rotateY(-14deg) ${depthShift}` }}
          className="absolute inset-1 rounded-full border-2 border-cyan-300/70 bg-gradient-to-br from-violet-700 via-indigo-700 to-cyan-500 shadow-[0_12px_24px_-6px_rgba(99,102,241,0.55)] transition-transform duration-300 flex items-center justify-center"
        >
          <span className="h-3.5 w-3.5 rounded-full bg-white shadow-inner" />
        </div>
      </div>
    );
  }

  if (category === 'Academics & Math') {
    return (
      <div className="relative h-14 w-14 preserve-3d">
        <div
          style={{ transform: `rotateX(18deg) rotateY(18deg) rotateZ(45deg) ${depthShift}` }}
          className="absolute inset-2.5 rounded-lg border border-emerald-200/75 bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-[0_12px_24px_-6px_rgba(16,185,129,0.55)] transition-transform duration-300 flex items-center justify-center"
        >
          <span className="-rotate-45 font-mono-tabular text-xs font-bold text-white">∑</span>
        </div>
      </div>
    );
  }

  if (category === 'Languages') {
    return (
      <div className="relative h-14 w-14 preserve-3d">
        <div
          style={{ transform: `rotateX(14deg) rotateY(-18deg) ${depthShift}` }}
          className="absolute left-1 top-1 h-9 w-9 rounded-2xl rounded-bl-sm border border-rose-200/70 bg-gradient-to-br from-rose-500 via-orange-500 to-amber-500 shadow-lg transition-transform duration-300 flex items-center justify-center text-xs font-bold text-white"
        >
          A
        </div>
        <div
          style={{ transform: 'translateZ(8px) translate(16px, 16px)' }}
          className="h-8 w-8 rounded-2xl rounded-br-sm border border-cyan-200/70 bg-gradient-to-br from-cyan-500 to-blue-600 shadow-md flex items-center justify-center text-[11px] font-bold text-white"
        >
          Ñ
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-14 w-14 preserve-3d">
      <div
        style={{ transform: `rotateX(20deg) rotateY(-20deg) ${depthShift}` }}
        className="absolute inset-1.5 rounded-xl border border-cyan-300/60 bg-gradient-to-br from-slate-800 via-blue-700 to-emerald-500 shadow-[0_12px_24px_-6px_rgba(37,99,235,0.55)] transition-transform duration-300 flex items-center justify-center font-display text-xs font-bold text-white"
      >
        PRO
      </div>
    </div>
  );
}

export function SkillCard3D({
  offer,
  mentor,
  openSlotsCount,
  isFullyBooked,
  isOwnOffer,
  averageRating,
  ratingCount,
  index,
  onSelectOffer,
  onAttemptSelfOfferNotice,
}: SkillCard3DProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, lx: 50, ly: 50, hovered: false });

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  function handleMouseMove(e: React.MouseEvent<HTMLElement>) {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 9,
      lx: Math.round(px * 100),
      ly: Math.round(py * 100),
      hovered: true,
    });
  }

  function handleMouseLeave() {
    setTilt({ rx: 0, ry: 0, lx: 50, ly: 50, hovered: false });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: Math.min(index * 0.035, 0.25), ease: [0.16, 1, 0.3, 1] }}
      className="[perspective:1100px]"
    >
      <article
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${
            tilt.hovered ? '-4px' : '0px'
          })`,
          backgroundImage: tilt.hovered
            ? `radial-gradient(circle at ${tilt.lx}% ${tilt.ly}%, rgba(34, 211, 238, 0.14), rgba(139, 92, 246, 0.06) 40%, transparent 72%)`
            : undefined,
        }}
        className="flex h-full flex-col justify-between rounded-2xl border border-indigo-200/80 bg-white/85 p-5 backdrop-blur-xl glass-3d-surface preserve-3d transition-all duration-200 ease-out hover:border-indigo-400/70 dark:border-indigo-400/20 dark:bg-[#0d1433]/85 dark:hover:border-cyan-400/45"
      >
        <div>
          {/* Top 3D Sculpture Diorama + Metadata */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span>{offer.category}</span>
                <span aria-hidden="true">·</span>
                <span>{offer.level}</span>
                <span aria-hidden="true">·</span>
                <span>{offer.duration} min</span>
              </div>

              {isOwnOffer && (
                <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-cyan-300">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Your offer</span>
                </div>
              )}

              <h3 className="mt-2 font-display text-lg font-bold leading-snug text-slate-900 dark:text-white">
                {offer.title}
              </h3>
            </div>

            <Category3DArtwork category={offer.category} hovered={tilt.hovered} />
          </div>

          <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {offer.description}
          </p>

          {/* Mentor & Rating Row */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-semibold shadow-xs ${
                  mentor?.avatarTone ?? 'bg-slate-100 text-slate-700'
                }`}
              >
                {mentor?.initials ?? 'PM'}
              </span>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                  {mentor?.name ?? 'Peer Mentor'}
                </div>
                <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {mentor?.major ?? 'Student'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 text-xs font-medium text-slate-700 tabular-nums shrink-0 dark:text-slate-200">
              <Star
                className={`h-3.5 w-3.5 ${
                  averageRating !== null
                    ? 'fill-amber-400 text-amber-500'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
              {averageRating !== null ? (
                <span>
                  {averageRating.toFixed(1)} ({ratingCount})
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">New</span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Action Strip */}
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-indigo-100 pt-4 dark:border-indigo-400/15">
          <div>
            <div className="font-mono-tabular text-base font-bold text-slate-900 dark:text-white">
              {offer.creditCost} {offer.creditCost === 1 ? 'credit' : 'credits'}
            </div>
            <div
              className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${
                isFullyBooked
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {isFullyBooked ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>Fully Booked</span>
                </>
              ) : (
                <>
                  <Clock className="h-3.5 w-3.5 text-indigo-600 dark:text-cyan-400" />
                  <span className="tabular-nums">
                    {openSlotsCount} open {openSlotsCount === 1 ? 'slot' : 'slots'}
                  </span>
                </>
              )}
            </div>
          </div>

          {isFullyBooked ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400 whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Fully Booked</span>
            </button>
          ) : isOwnOffer ? (
            <button
              type="button"
              onClick={() => onAttemptSelfOfferNotice(offer)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-semibold text-indigo-800 transition-all hover:bg-indigo-100 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:border-indigo-400/30 dark:bg-indigo-950/60 dark:text-cyan-200 dark:hover:bg-indigo-900/60 whitespace-nowrap shrink-0"
            >
              <span>Your Offer</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectOffer(offer)}
              className="rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(99,102,241,0.65)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_24px_-6px_rgba(34,211,238,0.65)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0"
            >
              View Slots &amp; Book
            </button>
          )}
        </div>
      </article>
    </motion.div>
  );
}
