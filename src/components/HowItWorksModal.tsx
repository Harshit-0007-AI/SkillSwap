import { motion } from 'motion/react';
import { X } from 'lucide-react';

interface HowItWorksModalProps {
  onClose: () => void;
}

export function HowItWorksModal({ onClose }: HowItWorksModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040714]/75 p-4 backdrop-blur-xs"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-indigo-200/80 bg-white/95 p-6 shadow-2xl backdrop-blur-xl glass-3d-surface theme-transition dark:border-indigo-400/25 dark:bg-[#0d1433]/95"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="guide-modal-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-slate-50"
            >
              How SkillSwap Works
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Teach one hour. Learn one hour. Keep every credit honest.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ol className="mt-5 space-y-4 text-sm text-slate-600 dark:text-slate-300">
          <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="font-display font-semibold text-slate-900 dark:text-slate-100">
              01. Everyone starts with 10 credits
            </div>
            <p className="mt-1 text-xs leading-relaxed">
              Every student begins with 10 time credits. Session prices range from 1 to 5 credits,
              and your wallet balance always matches your complete transaction ledger.
            </p>
          </li>

          <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="font-display font-semibold text-slate-900 dark:text-slate-100">
              02. Fair 1-on-1 booking rules
            </div>
            <p className="mt-1 text-xs leading-relaxed">
              Each time slot holds one learner. You can hold up to 3 active bookings at once,
              cannot double-book overlapping times, and cannot book your own skill offers.
            </p>
          </li>

          <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="font-display font-semibold text-slate-900 dark:text-slate-100">
              03. The 2-hour cancellation rule
            </div>
            <p className="mt-1 text-xs leading-relaxed">
              Plans change—cancel at least 2 hours before start time for a 100% credit refund.
              Cancel within 2 hours of start time for a 50% refund (rounded down). Cancelling
              immediately reopens the slot.
            </p>
          </li>

          <li className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="font-display font-semibold text-slate-900 dark:text-slate-100">
              04. Teach to earn, rate once completed
            </div>
            <p className="mt-1 text-xs leading-relaxed">
              Mentors receive credits only after marking a session Completed (which unlocks once
              the start time has passed). Learners can then leave one 1–5 star rating.
            </p>
          </li>
        </ol>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
          >
            Got it
          </button>
        </div>
      </motion.div>
    </div>
  );
}
