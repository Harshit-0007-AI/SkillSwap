import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Search,
  X,
} from 'lucide-react';
import type {
  AppState,
  Category,
  Level,
  Member,
  Offer,
} from '../types/skillswap';
import {
  CATEGORIES,
  LEVELS,
  getOfferOpenSlots,
  getOfferRatingStats,
} from '../engine/skillswapRules';
import { SkillCard3D } from './SkillCard3D';

export type SortOption = 'default' | 'cost-asc' | 'cost-desc' | 'rating-desc';

interface MarketplaceViewProps {
  state: AppState;
  activeMember: Member;
  onSelectOffer: (offer: Offer) => void;
  onAttemptSelfOfferNotice: (offer: Offer) => void;
}

export function MarketplaceView({
  state,
  activeMember,
  onSelectOffer,
  onAttemptSelfOfferNotice,
}: MarketplaceViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<Category | 'All'>('All');
  const [selectedLevel, setSelectedLevel] = useState<Level | 'All'>('All');
  const [sortBy, setSortBy] = useState<SortOption>('default');

  const nowMs = Date.now();

  const memberById = useMemo(() => {
    const map = new Map<string, Member>();
    state.members.forEach((m) => map.set(m.id, m));
    return map;
  }, [state.members]);

  // Personalized recommendations based on categories the active member has booked before
  const suggestedOffers = useMemo(() => {
    const bookedCategories = new Set(
      state.bookings
        .filter((b) => b.learnerId === activeMember.id)
        .map((b) => b.category)
    );

    const candidates = state.offers.filter((offer) => {
      if (offer.mentorId === activeMember.id) return false;
      const openSlots = getOfferOpenSlots(offer, nowMs);
      return openSlots.length > 0;
    });

    if (bookedCategories.size > 0) {
      const matching = candidates.filter((o) => bookedCategories.has(o.category));
      if (matching.length > 0) return matching.slice(0, 3);
    }

    return candidates
      .filter((o) => o.level === 'Beginner' || o.creditCost <= 3)
      .slice(0, 3);
  }, [state.offers, state.bookings, activeMember.id, nowMs]);

  const filteredOffers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = state.offers.filter((offer) => {
      if (selectedCategory !== 'All' && offer.category !== selectedCategory) return false;
      if (selectedLevel !== 'All' && offer.level !== selectedLevel) return false;

      if (q) {
        const mentor = memberById.get(offer.mentorId);
        const mentorName = mentor ? mentor.name.toLowerCase() : '';
        const matchesTitle = offer.title.toLowerCase().includes(q);
        const matchesMentor = mentorName.includes(q);
        const matchesDesc = offer.description.toLowerCase().includes(q);
        if (!matchesTitle && !matchesMentor && !matchesDesc) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'cost-asc') {
        return a.creditCost - b.creditCost || a.title.localeCompare(b.title);
      }
      if (sortBy === 'cost-desc') {
        return b.creditCost - a.creditCost || a.title.localeCompare(b.title);
      }
      if (sortBy === 'rating-desc') {
        const ra = getOfferRatingStats(a.id, state.ratings);
        const rb = getOfferRatingStats(b.id, state.ratings);
        const scoreA = ra.averageRating ?? -1;
        const scoreB = rb.averageRating ?? -1;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return rb.ratingCount - ra.ratingCount;
      }
      return 0;
    });
  }, [
    state.offers,
    state.ratings,
    searchQuery,
    selectedCategory,
    selectedLevel,
    sortBy,
    memberById,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCategory !== 'All' ||
    selectedLevel !== 'All' ||
    sortBy !== 'default';

  function resetFilters() {
    setSearchQuery('');
    setSelectedCategory('All');
    setSelectedLevel('All');
    setSortBy('default');
  }

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Skill Marketplace
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Discover something new. Someone around you might already know exactly what you want to
            learn.
          </p>
        </div>
        <div className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
          Showing {filteredOffers.length} of {state.offers.length} peer skills
        </div>
      </div>

      {/* Personalized Suggestions Strip */}
      {suggestedOffers.length > 0 && !hasActiveFilters && (
        <section
          aria-label="Suggested skills for you"
          className="rounded-2xl border border-indigo-200/80 bg-white/85 p-5 backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Picked for {activeMember.name.split(' ')[0]}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Open peer sessions tailored to your recent learning interests
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {suggestedOffers.map((offer) => {
              const mentor = memberById.get(offer.mentorId);
              const openCount = getOfferOpenSlots(offer, nowMs).length;
              return (
                <button
                  key={offer.id}
                  type="button"
                  onClick={() => onSelectOffer(offer)}
                  className="flex flex-col justify-between rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-50/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 dark:border-indigo-400/20 dark:bg-[#131b42]/70 dark:hover:border-cyan-400/45 dark:hover:bg-[#182352]"
                >
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {offer.category} · {offer.level}
                    </div>
                    <div className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {offer.title}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>by {mentor?.name ?? 'Peer Mentor'}</span>
                    <span className="font-mono-tabular font-semibold text-indigo-700 dark:text-cyan-300">
                      {offer.creditCost} cr · {openCount} open
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Search, Filters & Sort Bar */}
      <div className="rounded-2xl border border-indigo-200/80 bg-white/85 p-4 backdrop-blur-xl glass-3d-surface theme-transition dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Search Input */}
          <div className="md:col-span-5">
            <label htmlFor="marketplace-search" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Search skill or mentor
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="marketplace-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Try React, Guitar, Kabir, Figma..."
                className="w-full rounded-xl border border-indigo-200/80 bg-slate-50/80 py-2 pl-9 pr-8 text-sm text-slate-900 theme-transition placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Category Filter */}
          <div className="md:col-span-3">
            <label htmlFor="marketplace-category" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Category
            </label>
            <select
              id="marketplace-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as Category | 'All')}
              className="w-full rounded-xl border border-indigo-200/80 bg-slate-50/80 px-3 py-2 text-sm text-slate-900 theme-transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Level Filter */}
          <div className="md:col-span-2">
            <label htmlFor="marketplace-level" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Level
            </label>
            <select
              id="marketplace-level"
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value as Level | 'All')}
              className="w-full rounded-xl border border-indigo-200/80 bg-slate-50/80 px-3 py-2 text-sm text-slate-900 theme-transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
            >
              <option value="All">All Levels</option>
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          {/* Sort */}
          <div className="md:col-span-2">
            <label htmlFor="marketplace-sort" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Sort by
            </label>
            <select
              id="marketplace-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full rounded-xl border border-indigo-200/80 bg-slate-50/80 px-3 py-2 text-sm text-slate-900 theme-transition focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-indigo-400/25 dark:bg-[#080d24] dark:text-slate-100"
            >
              <option value="default">Featured</option>
              <option value="cost-asc">Credits: Low to High</option>
              <option value="cost-desc">Credits: High to Low</option>
              <option value="rating-desc">Highest Rated</option>
            </select>
          </div>
        </div>

        {/* Interactive Level Quick-Filter Tabs */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-indigo-100 pt-3 dark:border-indigo-400/15">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1 dark:bg-[#080d24]">
            {(['All', ...LEVELS] as const).map((lvl) => {
              const active = selectedLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedLevel(lvl)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {lvl === 'All' ? 'All Levels' : lvl}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:text-indigo-800 dark:text-cyan-400 dark:hover:text-cyan-300"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>Clear search &amp; filters</span>
            </button>
          )}
        </div>
      </div>

      {/* 3D Offer Cards Grid */}
      {filteredOffers.length === 0 ? (
        <div className="rounded-2xl border border-indigo-200/80 bg-white/85 px-6 py-12 text-center backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85">
          <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            No matching skill offers found
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Try clearing one of your filters or searching for another topic.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-95"
          >
            Show all skills
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredOffers.map((offer, idx) => {
            const mentor = memberById.get(offer.mentorId);
            const openSlots = getOfferOpenSlots(offer, nowMs);
            const isFullyBooked = openSlots.length === 0;
            const isOwnOffer = offer.mentorId === activeMember.id;
            const { averageRating, ratingCount } = getOfferRatingStats(offer.id, state.ratings);

            return (
              <SkillCard3D
                key={offer.id}
                offer={offer}
                mentor={mentor}
                openSlotsCount={openSlots.length}
                isFullyBooked={isFullyBooked}
                isOwnOffer={isOwnOffer}
                averageRating={averageRating}
                ratingCount={ratingCount}
                index={idx}
                onSelectOffer={onSelectOffer}
                onAttemptSelfOfferNotice={onAttemptSelfOfferNotice}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
