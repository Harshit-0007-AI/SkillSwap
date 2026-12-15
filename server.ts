import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  bookSessionDb,
  cancelSessionDb,
  completeSessionDb,
  createOfferDb,
  ensureSeeded,
  getFullState,
  resetDemoDb,
  submitRatingDb,
  switchActiveMemberDb,
  updateRollNumberDb,
} from './server/db.ts';
import type { Category, Duration, Level } from './src/types/skillswap.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  ensureSeeded();

  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      database: 'sqlite',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/state', (_req, res) => {
    try {
      const state = getFullState();
      res.json({ ok: true, state });
    } catch (err) {
      console.error('GET /api/state failed:', err);
      res.status(500).json({ ok: false, message: 'Failed to load application state.' });
    }
  });

  app.post('/api/member/switch', (req, res) => {
    const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId : '';
    const result = switchActiveMemberDb(memberId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({ ok: true, state: result.state, message: result.message });
  });

  app.post('/api/meta/roll-number', (req, res) => {
    const rollNumber = typeof req.body?.rollNumber === 'string' ? req.body.rollNumber : '';
    const result = updateRollNumberDb(rollNumber);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({ ok: true, state: result.state, message: result.message });
  });

  app.post('/api/offers', (req, res) => {
    const mentorId = typeof req.body?.mentorId === 'string' ? req.body.mentorId : '';
    const input = {
      title: typeof req.body?.title === 'string' ? req.body.title : '',
      description: typeof req.body?.description === 'string' ? req.body.description : '',
      category: req.body?.category as Category,
      level: req.body?.level as Level,
      duration: Number(req.body?.duration) as Duration,
      creditCost: Number(req.body?.creditCost),
      slotTimesIso: Array.isArray(req.body?.slotTimesIso)
        ? req.body.slotTimesIso.filter((item: unknown): item is string => typeof item === 'string')
        : [],
    };

    const result = createOfferDb(mentorId, input);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json({
      ok: true,
      state: result.state,
      offer: result.data,
      message: result.message,
    });
  });

  app.post('/api/bookings', (req, res) => {
    const learnerId = typeof req.body?.learnerId === 'string' ? req.body.learnerId : '';
    const offerId = typeof req.body?.offerId === 'string' ? req.body.offerId : '';
    const slotId = typeof req.body?.slotId === 'string' ? req.body.slotId : '';

    const result = bookSessionDb(learnerId, offerId, slotId);
    if (!result.ok) {
      const status = result.code === 'SLOT_UNAVAILABLE' ? 409 : 400;
      res.status(status).json(result);
      return;
    }
    res.status(201).json({
      ok: true,
      state: result.state,
      booking: result.data,
      message: result.message,
    });
  });

  app.post('/api/bookings/:id/cancel', (req, res) => {
    const bookingId = req.params.id;
    const learnerId = typeof req.body?.learnerId === 'string' ? req.body.learnerId : '';

    const result = cancelSessionDb(learnerId, bookingId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({
      ok: true,
      state: result.state,
      data: result.data,
      message: result.message,
    });
  });

  app.post('/api/bookings/:id/complete', (req, res) => {
    const bookingId = req.params.id;
    const mentorId = typeof req.body?.mentorId === 'string' ? req.body.mentorId : '';

    const result = completeSessionDb(mentorId, bookingId);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({
      ok: true,
      state: result.state,
      booking: result.data,
      message: result.message,
    });
  });

  app.post('/api/bookings/:id/rate', (req, res) => {
    const bookingId = req.params.id;
    const learnerId = typeof req.body?.learnerId === 'string' ? req.body.learnerId : '';
    const score = Number(req.body?.score);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment : '';

    const result = submitRatingDb(learnerId, bookingId, score, comment);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.status(201).json({
      ok: true,
      state: result.state,
      rating: result.data,
      message: result.message,
    });
  });

  app.post('/api/reset-demo', (_req, res) => {
    try {
      const state = resetDemoDb();
      res.json({
        ok: true,
        state,
        message: 'Demo data restored! All balances, offers, slots, and sessions are back to start.',
      });
    } catch (err) {
      console.error('POST /api/reset-demo failed:', err);
      res.status(500).json({ ok: false, message: 'Failed to reset demo data.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillSwap server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
