import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Sparkles } from 'lucide-react';
import type { LedgerEntry, Member } from '../types/skillswap';
import { getMemberBalance } from '../engine/skillswapRules';

export type NavTab = 'dashboard' | 'marketplace' | 'sessions' | 'wallet' | 'mentor';

interface TopNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  members: Member[];
  activeMember: Member;
  ledger: LedgerEntry[];
  onSwitchMember: (memberId: string) => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'dashboard', label: 'Overview' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'sessions', label: 'My Sessions' },
  { id: 'mentor', label: 'Mentor Desk' },
];

export function TopNav({
  activeTab,
  onSelectTab,
  members,
  activeMember,
  ledger,
  onSwitchMember,
}: TopNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [menuOpen]);

  const activeBalance = getMemberBalance(activeMember.id, ledger);

  return (
    <header className="sticky top-0 z-30 pt-3 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl rounded-2xl border border-indigo-200/80 bg-white/82 backdrop-blur-xl glass-3d-surface theme-transition dark:border-indigo-400/20 dark:bg-[#0c122d]/85">
        <div className="flex items-center justify-between gap-2 sm:gap-4 px-3 py-2.5 sm:px-5">
          {/* Zone 1: Brand Wordmark with subtle sculptural cube emblem */}
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="group flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 text-white shadow-[0_6px_18px_-4px_rgba(99,102,241,0.65)] transition-transform duration-200 group-hover:scale-105"
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              Skill<span className="text-indigo-600 dark:text-cyan-400">Swap</span>
            </span>
          </button>

          {/* Zone 2: Floating Glass Navigation Links */}
          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 dark:bg-[#070b1e]/75 dark:border dark:border-indigo-400/15">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-white dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="top-nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 shadow-[0_6px_18px_-4px_rgba(99,102,241,0.65)]"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Demo Member Switcher */}
          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="listbox"
              className="flex items-center gap-2.5 rounded-xl border border-indigo-200/80 bg-white/90 px-3 py-1.5 text-sm font-medium text-slate-900 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:border-indigo-400/25 dark:bg-[#131b42]/90 dark:text-slate-100 dark:hover:border-cyan-400/50 whitespace-nowrap shrink-0"
            >
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs font-semibold ${activeMember.avatarTone}`}
              >
                {activeMember.initials}
              </span>
              <span className="max-w-[110px] truncate sm:max-w-none">{activeMember.name}</span>
              <span className="font-mono-tabular text-xs font-semibold text-indigo-700 dark:text-cyan-300">
                {activeBalance} cr
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  role="listbox"
                  aria-label="Switch demo member"
                  className="absolute right-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-indigo-200/80 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl theme-transition dark:border-indigo-400/25 dark:bg-[#0d1433]/95"
                >
                  <div className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-violet-200/80">
                    Switch demo student to test learner &amp; mentor views
                  </div>
                  <div className="space-y-0.5">
                    {members.map((member) => {
                      const balance = getMemberBalance(member.id, ledger);
                      const selected = member.id === activeMember.id;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            onSwitchMember(member.id);
                            setMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors ${
                            selected
                              ? 'bg-indigo-50 text-indigo-950 dark:bg-violet-600/25 dark:text-white'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-indigo-950/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${member.avatarTone}`}
                            >
                              {member.initials}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-medium">{member.name}</div>
                              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {member.major} · {member.year}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 pl-2">
                            <span className="font-mono-tabular text-xs font-semibold text-indigo-700 dark:text-cyan-300">
                              {balance} cr
                            </span>
                            {selected && <Check className="h-4 w-4 text-indigo-600 dark:text-cyan-400" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Mobile & Tablet compact navigation strip */}
        <nav
          aria-label="Mobile navigation"
          className="flex lg:hidden border-t border-indigo-100 px-2 dark:border-indigo-400/15 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex-1 px-3 py-2.5 text-center text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  isActive
                    ? 'border-indigo-600 text-indigo-700 dark:border-cyan-400 dark:text-cyan-300'
                    : 'border-transparent text-slate-600 dark:text-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
