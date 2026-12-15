import { useState } from 'react';
import { HelpCircle, Moon, RotateCcw, Sun } from 'lucide-react';
import type { LedgerEntry, Member } from '../types/skillswap';
import { getMemberBalance } from '../engine/skillswapRules';

interface WorkspaceToolbarProps {
  rollNumber: string;
  activeMember: Member;
  ledger: LedgerEntry[];
  isDark: boolean;
  isResetting: boolean;
  onToggleTheme: () => void;
  onResetDemo: () => void;
  onOpenGuide: () => void;
}

export function MemberOverviewBanner({
  rollNumber,
  activeMember,
  ledger,
  isDark,
  isResetting,
  onToggleTheme,
  onResetDemo,
  onOpenGuide,
}: WorkspaceToolbarProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const balance = getMemberBalance(activeMember.id, ledger);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/70 bg-white/70 px-4 py-2 backdrop-blur-md theme-transition dark:border-indigo-400/15 dark:bg-[#0b1129]/70">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-white">
            {activeMember.name}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular font-semibold text-indigo-700 dark:text-cyan-300">
            {balance} {balance === 1 ? 'credit' : 'credits'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular font-semibold text-slate-700 dark:text-violet-200">
            Roll No: {rollNumber}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-white/90 px-2.5 py-1.5 text-xs font-medium text-slate-700 theme-transition hover:border-indigo-400 hover:bg-indigo-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:border-indigo-400/20 dark:bg-[#121a3d] dark:text-slate-200 dark:hover:border-cyan-400/40 whitespace-nowrap shrink-0"
          >
            <HelpCircle className="h-3.5 w-3.5 text-indigo-600 dark:text-cyan-400" />
            <span>How Credits Work</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-white/90 px-2.5 py-1.5 text-xs font-medium text-slate-700 theme-transition hover:border-indigo-400 hover:bg-indigo-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:border-indigo-400/20 dark:bg-[#121a3d] dark:text-slate-200 dark:hover:border-cyan-400/40 whitespace-nowrap shrink-0"
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-indigo-600" />
            )}
            <span>{isDark ? 'White Studio' : '3D Space'}</span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-white/90 px-2.5 py-1.5 text-xs font-medium text-slate-700 theme-transition hover:border-indigo-400 hover:bg-indigo-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:border-indigo-400/20 dark:bg-[#121a3d] dark:text-slate-200 dark:hover:border-cyan-400/40 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300" />
              <span>Reset Demo</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs dark:border-amber-500/40 dark:bg-amber-950/60">
              <span className="font-medium text-amber-900 dark:text-amber-200">
                Restore sample data?
              </span>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => {
                  onResetDemo();
                  setConfirmReset(false);
                }}
                className="rounded bg-amber-700 px-2 py-0.5 font-medium text-white hover:bg-amber-800 disabled:opacity-50"
              >
                {isResetting ? 'Resetting...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded px-1.5 py-0.5 font-medium text-amber-900 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
