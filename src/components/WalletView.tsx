import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import type { AppState, LedgerType, Member } from '../types/skillswap';
import {
  STARTING_CREDITS,
  formatDateTime,
  getMemberBalance,
  getMemberLedger,
} from '../engine/skillswapRules';
import { Wallet3DCard } from './Wallet3DCard';

interface WalletViewProps {
  state: AppState;
  activeMember: Member;
  isDark: boolean;
}

export function WalletView({ state, activeMember, isDark }: WalletViewProps) {
  const memberLedger = getMemberLedger(activeMember.id, state.ledger);
  const balance = getMemberBalance(activeMember.id, state.ledger);
  const [displayedBalance, setDisplayedBalance] = useState(balance);

  // Smooth numeric balance transition when switching members or completing transactions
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

  const totalSpent = memberLedger
    .filter((e) => e.type === 'Booking')
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  const totalRefunds = memberLedger
    .filter((e) => e.type === 'Refund')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalEarned = memberLedger
    .filter((e) => e.type === 'Earning')
    .reduce((sum, e) => sum + e.amount, 0);

  function exportCsv() {
    const header = ['Date', 'Type', 'Booking ID', 'Skill Offer', 'Amount', 'Note'];
    const rows = memberLedger.map((entry) => [
      new Date(entry.createdAt).toISOString(),
      entry.type,
      entry.bookingId,
      `"${entry.offerTitle.replace(/"/g, '""')}"`,
      entry.amount > 0 ? `+${entry.amount}` : String(entry.amount),
      `"${entry.note.replace(/"/g, '""')}"`,
    ]);
    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `skillswap-ledger-${activeMember.name.toLowerCase().replace(/\s+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function renderTypeLabel(type: LedgerType) {
    if (type === 'Booking') {
      return (
        <span className="inline-flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300">
          <ArrowUpRight className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
          <span>Booking deduction</span>
        </span>
      );
    }
    if (type === 'Refund') {
      return (
        <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
          <RotateCcw className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          <span>Cancellation refund</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800 dark:text-emerald-300">
        <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        <span>Mentor earning</span>
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Credit Wallet
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Every skill you share brings you closer to learning something new.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={memberLedger.length === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-indigo-200/80 bg-white/90 px-4 py-2 text-xs font-semibold text-slate-700 transition-all hover:border-indigo-400 hover:bg-indigo-50/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-indigo-400/25 dark:bg-[#121a3d] dark:text-slate-200 dark:hover:border-cyan-400/45 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-indigo-600 dark:text-cyan-400" />
          <span>Export Ledger CSV</span>
        </button>
      </div>

      {/* Interactive 3D Metallic Credit Card + Live Reconciliation Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
        <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white/80 to-cyan-50/60 p-3 backdrop-blur-xl glass-3d-surface lg:col-span-5 dark:border-indigo-400/25 dark:from-[#0b112c]/95 dark:via-[#11193f]/90 dark:to-[#081c36]/85">
          <Wallet3DCard
            member={activeMember}
            balance={balance}
            rollNumber={state.rollNumber}
            isDark={isDark}
          />
          <p className="pb-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
            Move pointer over card for 3D metallic lighting &amp; reflections
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
          <div className="rounded-2xl border border-indigo-300/70 bg-gradient-to-br from-blue-600/10 via-indigo-600/10 to-cyan-500/10 p-5 backdrop-blur-md glass-3d-surface theme-transition sm:col-span-2 dark:border-cyan-400/30 dark:from-violet-600/20 dark:via-indigo-600/20 dark:to-cyan-500/15">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-indigo-800 dark:text-cyan-300">
              <span>Live Reconciled Balance</span>
              <span className="font-mono-tabular">
                {STARTING_CREDITS} + {totalEarned} - {totalSpent} + {totalRefunds} = {balance}
              </span>
            </div>
            <div className="mt-2 font-display text-4xl font-extrabold text-slate-950 tabular-nums dark:text-white">
              {displayedBalance} {displayedBalance === 1 ? 'credit' : 'credits'}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Always equals {STARTING_CREDITS} starting credits + sum of all ledger transactions
            </div>
          </div>

          <div className="rounded-2xl border border-blue-200/80 bg-white/85 p-4 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-blue-400/25 dark:bg-[#0d1433]/85">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Starting Grant
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-blue-700 dark:text-cyan-300">
              +{STARTING_CREDITS}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Welcome student grant
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200/80 bg-white/85 p-4 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-emerald-400/25 dark:bg-[#0d1433]/85">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Earned Teaching
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              +{totalEarned}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Added only on completion
            </div>
          </div>

          <div className="rounded-2xl border border-rose-200/80 bg-white/85 p-4 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-rose-400/25 dark:bg-[#0d1433]/85">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Spent Learning
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-rose-700 dark:text-rose-300">
              -{totalSpent}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Deducted at booking
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200/80 bg-white/85 p-4 backdrop-blur-md glass-3d-surface hover:-translate-y-0.5 dark:border-amber-400/25 dark:bg-[#0d1433]/85">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Refunds Received
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-amber-700 dark:text-amber-400">
              +{totalRefunds}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              2-hour policy refunds
            </div>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-2xl border border-indigo-200/80 bg-white/85 backdrop-blur-xl glass-3d-surface theme-transition dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
        <div className="flex flex-col gap-1 border-b border-indigo-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-indigo-400/15">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Transaction Ledger ({memberLedger.length})
          </h3>
          <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
            {STARTING_CREDITS} + {totalEarned} - {totalSpent} + {totalRefunds} = {balance} credits
          </span>
        </div>

        {memberLedger.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Wallet className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
              No transactions yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeMember.name} still has all {STARTING_CREDITS} starting credits ready to spend.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-indigo-100 bg-indigo-50/50 text-xs font-semibold text-slate-600 dark:border-indigo-400/15 dark:bg-[#080d24]/70 dark:text-slate-300">
                  <th className="px-5 py-3">Date &amp; Time</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Session</th>
                  <th className="px-5 py-3">Details</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-indigo-100/70 dark:divide-indigo-400/10">
                {memberLedger.map((entry) => (
                  <tr
                    key={entry.id}
                    className="transition-colors hover:bg-indigo-50/40 dark:hover:bg-indigo-950/35"
                  >
                    <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap dark:text-slate-300">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-xs whitespace-nowrap">
                      {renderTypeLabel(entry.type)}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {entry.offerTitle}
                      </div>
                      <div className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                        {entry.bookingId}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                      {entry.note}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-mono-tabular text-sm font-bold whitespace-nowrap ${
                        entry.amount > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : entry.amount < 0
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-500'
                      }`}
                    >
                      {entry.amount > 0 ? `+${entry.amount}` : entry.amount} cr
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
