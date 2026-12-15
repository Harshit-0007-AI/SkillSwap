# SkillSwap — Peer Skill Exchange & Time-Credit Platform

**Tagline:** Teach One Hour. Learn One Hour.  
**Student Roll Number:** `2601030145`

SkillSwap is a full-stack peer-to-peer skill exchange platform where students teach skills they know and spend earned time credits to learn from other students—without money.

## Architecture & Database

- **Frontend:** React 19 + TypeScript + Tailwind CSS v4 + Lucide Icons + Motion
- **Backend:** Express (`server.ts`) exposing REST API endpoints under `/api/*` with server-side rule enforcement
- **Database:** Persistent SQLite (`node:sqlite` in `server/db.ts`) with 7 normalized tables (`members`, `offers`, `time_slots`, `bookings`, `wallet_balances`, `ledger_entries`, `ratings`) plus `app_meta`, parameterized SQL statements, and atomic `BEGIN IMMEDIATE` transactions
- **Offline Static Fallback:** Automatic `localStorage` fallback in `src/api/skillswapApi.ts` if deployed to a static host without Node.js

## Implemented Modules

1. **Dashboard:** Roll Number `2601030145` glassmorphic identity card, personalized greeting, member switcher, live balance, upcoming sessions, completed counts, mentor activity, quick navigation cards, and category-based recommendations.
2. **Skill Marketplace:** 14 seeded peer offers, live search by title/mentor, category & level filters, credit cost & rating sorting, `Fully Booked` handling, and self-booking protection.
3. **Credit Wallet:** 10 starting credits per member, live reconciled balance (`Starting + Earnings + Refunds - Bookings`), full transaction ledger (`Booking deduction`, `Cancellation refund`, `Mentor earning`), and CSV export.
4. **Session Booking:** 1-learner-per-slot reservations over the next 7 days, unique booking IDs (`BK-XXXX`), immediate credit deduction, and all 5 booking blocks (insufficient credits, taken/past slot, max 3 active bookings, overlapping time, own offer).
5. **My Sessions:** List and 7-day Calendar views, status filters, strict `Booked -> Completed / Cancelled` transitions, 2-hour cancellation refund policy (`>= 2h`: 100% refund; `< 2h`: 50% rounded down + slot release), and one-time 1–5 rating per completed session.
6. **Mentor Desk:** Validated offer creation form, published offers with expandable slot inspection, incoming bookings sorted by start time, post-start-time completion crediting, and Top Campus Mentors leaderboard.

## Environment Variables

Copy `.env.example` to `.env` if needed:

- `PORT` — HTTP port (defaults to `3000`)
- `DB_PATH` — Relative path for the SQLite file (defaults to `data/skillswap.sqlite`)

## Running Locally & Deploying

```bash
# Install dependencies
npm install

# Run full-stack dev server (Express + Vite + SQLite)
npm run dev

# Build frontend and run production server
npm run build
npm start
```

### Deployment Notes
- **Full-Stack Hosting (Render / Railway / Cloud Run / VPS):** Build with `npm run build` and start with `npm start` (`node server.ts` on port `3000` / `$PORT`). Ensure persistent disk storage if preserving `data/skillswap.sqlite` across restarts.
- **Static Hosting (Vercel / Netlify):** Static builds (`npm run build` publishing `dist/`) open without sign-in and automatically activate the clearly labeled browser `localStorage` fallback.
