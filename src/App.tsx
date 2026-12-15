import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { AppState, Booking, Offer } from './types/skillswap';
import type { CreateOfferInput } from './engine/skillswapRules';
import {
  PersistenceMode,
  apiBookSession,
  apiCancelSession,
  apiCompleteSession,
  apiCreateOffer,
  apiRateSession,
  apiResetDemo,
  apiSwitchMember,
  loadAppState,
} from './api/skillswapApi';
import { NavTab, TopNav } from './components/TopNav';
import { MemberOverviewBanner } from './components/MemberOverviewBanner';
import { DashboardView } from './components/DashboardView';
import { MarketplaceView } from './components/MarketplaceView';
import { BookingModal } from './components/BookingModal';
import { SessionsView } from './components/SessionsView';
import { WalletView } from './components/WalletView';
import { MentorDeskView } from './components/MentorDeskView';
import { HowItWorksModal } from './components/HowItWorksModal';
import { AmbientBackdrop3D } from './components/AmbientBackdrop3D';

const THEME_STORAGE_KEY = 'skillswap_theme_v1';

interface FeedbackBanner {
  type: 'success' | 'error';
  message: string;
}

function loadInitialTheme(): boolean {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === null) return true;
    return stored === 'dark';
  } catch {
    return true;
  }
}

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [persistenceMode, setPersistenceMode] = useState<PersistenceMode>('backend');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => loadInitialTheme());
  const [banner, setBanner] = useState<FeedbackBanner | null>(null);

  useEffect(() => {
    let active = true;
    loadAppState().then(({ state: loadedState, mode }) => {
      if (!active) return;
      setState(loadedState);
      setPersistenceMode(mode);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const activeMember = useMemo(() => {
    if (!state) return null;
    return state.members.find((m) => m.id === state.activeMemberId) ?? state.members[0];
  }, [state]);

  const selectedOffer = useMemo(() => {
    if (!state || !selectedOfferId) return null;
    return state.offers.find((o) => o.id === selectedOfferId) ?? null;
  }, [state, selectedOfferId]);

  async function handleSwitchMember(memberId: string) {
    if (!state) return;
    const res = await apiSwitchMember(memberId, state);
    setPersistenceMode(res.mode);
    if (res.ok && res.state) {
      setState(res.state);
      setSelectedOfferId(null);
      const target = res.state.members.find((m) => m.id === memberId);
      setBanner({
        type: 'success',
        message: `Switched to ${target?.name ?? 'member'}. Wallet, sessions, and Mentor Desk now show ${
          target?.name.split(' ')[0] ?? 'their'
        }'s view.`,
      });
    } else {
      setBanner({ type: 'error', message: res.message });
    }
  }

  async function handleResetDemo() {
    if (!state || isResetting) return;
    setIsResetting(true);
    try {
      const res = await apiResetDemo(state.rollNumber);
      setPersistenceMode(res.mode);
      if (res.ok && res.state) {
        setState(res.state);
        setSelectedOfferId(null);
        setBanner({ type: 'success', message: res.message });
      }
    } finally {
      setIsResetting(false);
    }
  }

  function handleAttemptSelfOfferNotice(offer: Offer) {
    setBanner({
      type: 'error',
      message: `You can't book your own offer ("${offer.title}"). Switch to another demo student from the top-right menu to test booking this session.`,
    });
  }

  async function handleConfirmBooking(
    offerId: string,
    slotId: string
  ): Promise<{
    ok: boolean;
    message: string;
    secondaryMessages?: string[];
    booking?: Booking;
  }> {
    if (!state || !activeMember) {
      return { ok: false, message: 'Application is still loading.' };
    }
    const res = await apiBookSession(activeMember.id, offerId, slotId, state);
    setPersistenceMode(res.mode);
    if (!res.ok || !res.state) {
      return {
        ok: false,
        message: res.message,
        secondaryMessages: res.secondaryMessages,
      };
    }
    setState(res.state);
    setBanner({ type: 'success', message: res.message });
    return { ok: true, message: res.message, booking: res.data };
  }

  async function handleCancelSession(bookingId: string) {
    if (!state || !activeMember) return;
    const res = await apiCancelSession(activeMember.id, bookingId, state);
    setPersistenceMode(res.mode);
    if (!res.ok || !res.state) {
      setBanner({ type: 'error', message: res.message });
      return;
    }
    setState(res.state);
    setBanner({ type: 'success', message: res.message });
  }

  async function handleRateSession(bookingId: string, score: number, comment: string) {
    if (!state || !activeMember) return;
    const res = await apiRateSession(activeMember.id, bookingId, score, comment, state);
    setPersistenceMode(res.mode);
    if (!res.ok || !res.state) {
      setBanner({ type: 'error', message: res.message });
      return;
    }
    setState(res.state);
    setBanner({ type: 'success', message: res.message });
  }

  async function handleCompleteSession(bookingId: string) {
    if (!state || !activeMember) return;
    const res = await apiCompleteSession(activeMember.id, bookingId, state);
    setPersistenceMode(res.mode);
    if (!res.ok || !res.state) {
      setBanner({ type: 'error', message: res.message });
      return;
    }
    setState(res.state);
    setBanner({ type: 'success', message: res.message });
  }

  async function handleCreateOffer(
    input: CreateOfferInput
  ): Promise<{ ok: boolean; message: string }> {
    if (!state || !activeMember) {
      return { ok: false, message: 'Application is still loading.' };
    }
    const res = await apiCreateOffer(activeMember.id, input, state);
    setPersistenceMode(res.mode);
    if (!res.ok || !res.state) {
      return { ok: false, message: res.message };
    }
    setState(res.state);
    setBanner({ type: 'success', message: res.message });
    return { ok: true, message: res.message };
  }

  if (!state || !activeMember) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 dark:bg-slate-950">
        <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
          <div className="h-14 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-56 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-clip bg-[#f4f6fc] text-slate-900 theme-transition dark:bg-[#050816] dark:text-slate-100">
        {/* Persistent full-viewport animated 3D environment across all modules */}
        <AmbientBackdrop3D activeTab={activeTab} isDark={isDark} />

        <div className="relative z-10 flex min-h-screen flex-col">

      <TopNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setBanner(null);
        }}
        members={state.members}
        activeMember={activeMember}
        ledger={state.ledger}
        onSwitchMember={handleSwitchMember}
      />

      <MemberOverviewBanner
        rollNumber={state.rollNumber}
        activeMember={activeMember}
        ledger={state.ledger}
        isDark={isDark}
        isResetting={isResetting}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onResetDemo={handleResetDemo}
        onOpenGuide={() => setGuideOpen(true)}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6">
        {persistenceMode === 'local-fallback' && (
          <div
            role="status"
            className="mb-5 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <Info className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <span>
              Backend API unreachable — running in persistent browser local-storage fallback mode.
            </span>
          </div>
        )}

        {banner && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            role={banner.type === 'error' ? 'alert' : 'status'}
            className={`mb-6 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-xs backdrop-blur-md ${
              banner.type === 'success'
                ? 'border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-950/50 dark:text-emerald-100'
                : 'border-rose-200 bg-rose-50/90 text-rose-900 dark:border-rose-400/30 dark:bg-rose-950/50 dark:text-rose-100'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {banner.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
              )}
              <span className="font-medium">{banner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss notification"
              className="rounded p-1 opacity-70 transition-opacity hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'dashboard' && (
              <DashboardView
                state={state}
                activeMember={activeMember}
                isDark={isDark}
                onNavigate={(tab) => {
                  setActiveTab(tab);
                  setBanner(null);
                }}
                onSwitchMember={handleSwitchMember}
                onSelectOffer={(offer) => setSelectedOfferId(offer.id)}
                onOpenGuide={() => setGuideOpen(true)}
              />
            )}

            {activeTab === 'marketplace' && (
              <MarketplaceView
                state={state}
                activeMember={activeMember}
                onSelectOffer={(offer) => setSelectedOfferId(offer.id)}
                onAttemptSelfOfferNotice={handleAttemptSelfOfferNotice}
              />
            )}

            {activeTab === 'sessions' && (
              <SessionsView
                state={state}
                activeMember={activeMember}
                onCancelSession={handleCancelSession}
                onRateSession={handleRateSession}
                onBrowseMarketplace={() => setActiveTab('marketplace')}
              />
            )}

            {activeTab === 'wallet' && (
              <WalletView state={state} activeMember={activeMember} isDark={isDark} />
            )}

            {activeTab === 'mentor' && (
              <MentorDeskView
                state={state}
                activeMember={activeMember}
                onCreateOffer={handleCreateOffer}
                onCompleteSession={handleCompleteSession}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="border-t border-indigo-200/70 bg-white/75 py-5 backdrop-blur-md theme-transition dark:border-indigo-400/15 dark:bg-[#080d22]/80">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:text-slate-400">
          <span>
            SkillSwap — Teach One Hour. Learn One Hour. Keep every credit honest.
          </span>
          <span className="font-mono-tabular">
            Roll Number: {state.rollNumber}
          </span>
        </div>
      </footer>

      {selectedOffer && (
        <BookingModal
          offer={selectedOffer}
          state={state}
          activeMember={activeMember}
          onClose={() => setSelectedOfferId(null)}
          onConfirmBooking={handleConfirmBooking}
          onGoToSessions={() => setActiveTab('sessions')}
        />
      )}

      {guideOpen && <HowItWorksModal onClose={() => setGuideOpen(false)} />}
        </div>
      </div>
    </MotionConfig>
  );
}
