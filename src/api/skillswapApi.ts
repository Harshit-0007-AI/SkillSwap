import { createSeedState } from '../data/seedData.ts';
import {
  bookSession,
  cancelSession,
  completeSession,
  createOffer,
  submitRating,
} from '../engine/skillswapRules.ts';
import type { CreateOfferInput } from '../engine/skillswapRules.ts';
import type { AppState, Booking, Offer, Rating } from '../types/skillswap.ts';

const FALLBACK_STORAGE_KEY = 'skillswap_app_state_v2';

export type PersistenceMode = 'backend' | 'local-fallback';

export interface ApiActionResponse<T = undefined> {
  ok: boolean;
  mode: PersistenceMode;
  state?: AppState;
  data?: T;
  message: string;
  secondaryMessages?: string[];
}

function readLocalFallbackState(): AppState {
  try {
    const raw = localStorage.getItem(FALLBACK_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (
        parsed &&
        Array.isArray(parsed.members) &&
        Array.isArray(parsed.offers) &&
        Array.isArray(parsed.bookings) &&
        Array.isArray(parsed.ledger) &&
        Array.isArray(parsed.ratings)
      ) {
        return {
          ...parsed,
          rollNumber: parsed.rollNumber || '2601030145',
          nextBookingNum: parsed.nextBookingNum || 1006,
        };
      }
    }
  } catch {
    // Ignore storage parse failure
  }
  const fresh = createSeedState(Date.now(), '2601030145');
  writeLocalFallbackState(fresh);
  return fresh;
}

function writeLocalFallbackState(state: AppState): void {
  try {
    localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota failure
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const body = (await res.json()) as T;
  return { status: res.status, body };
}

export async function loadAppState(): Promise<{ state: AppState; mode: PersistenceMode }> {
  try {
    const { status, body } = await fetchJson<{ ok: boolean; state?: AppState }>('/api/state');
    if (status >= 200 && status < 300 && body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return { state: body.state, mode: 'backend' };
    }
  } catch {
    // Backend unavailable — fall back cleanly to localStorage
  }
  return { state: readLocalFallbackState(), mode: 'local-fallback' };
}

export async function apiSwitchMember(
  memberId: string,
  currentState: AppState
): Promise<ApiActionResponse> {
  try {
    const { body } = await fetchJson<{ ok: boolean; state?: AppState; message?: string }>(
      '/api/member/switch',
      {
        method: 'POST',
        body: JSON.stringify({ memberId }),
      }
    );
    if (body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return {
        ok: true,
        mode: 'backend',
        state: body.state,
        message: body.message || 'Member switched.',
      };
    }
    return {
      ok: false,
      mode: 'backend',
      message: body.message || 'Unable to switch member.',
    };
  } catch {
    const nextState: AppState = { ...currentState, activeMemberId: memberId };
    writeLocalFallbackState(nextState);
    const target = currentState.members.find((m) => m.id === memberId);
    return {
      ok: true,
      mode: 'local-fallback',
      state: nextState,
      message: `Switched to ${target?.name ?? 'member'}.`,
    };
  }
}

export async function apiUpdateRollNumber(
  rollNumber: string,
  currentState: AppState
): Promise<ApiActionResponse> {
  const trimmed = rollNumber.trim();
  if (!trimmed) {
    return {
      ok: false,
      mode: 'backend',
      message: 'Please enter a valid roll number.',
    };
  }
  try {
    const { body } = await fetchJson<{ ok: boolean; state?: AppState; message?: string }>(
      '/api/meta/roll-number',
      {
        method: 'POST',
        body: JSON.stringify({ rollNumber: trimmed }),
      }
    );
    if (body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return {
        ok: true,
        mode: 'backend',
        state: body.state,
        message: body.message || `Roll number updated to ${trimmed}.`,
      };
    }
    return {
      ok: false,
      mode: 'backend',
      message: body.message || 'Unable to update roll number.',
    };
  } catch {
    const nextState: AppState = { ...currentState, rollNumber: trimmed };
    writeLocalFallbackState(nextState);
    return {
      ok: true,
      mode: 'local-fallback',
      state: nextState,
      message: `Roll number updated to ${trimmed}.`,
    };
  }
}

export async function apiBookSession(
  learnerId: string,
  offerId: string,
  slotId: string,
  currentState: AppState
): Promise<ApiActionResponse<Booking>> {
  try {
    const { body } = await fetchJson<{
      ok: boolean;
      state?: AppState;
      booking?: Booking;
      message?: string;
      secondaryMessages?: string[];
    }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({ learnerId, offerId, slotId }),
    });

    if (body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return {
        ok: true,
        mode: 'backend',
        state: body.state,
        data: body.booking,
        message: body.message || 'Your learning session is booked! We have saved your seat.',
      };
    }
    return {
      ok: false,
      mode: 'backend',
      message: body.message || 'Booking blocked.',
      secondaryMessages: body.secondaryMessages,
    };
  } catch {
    const res = bookSession(currentState, learnerId, offerId, slotId);
    if (!res.ok) {
      return {
        ok: false,
        mode: 'local-fallback',
        message: res.message,
        secondaryMessages: res.secondaryMessages,
      };
    }
    writeLocalFallbackState(res.state);
    return {
      ok: true,
      mode: 'local-fallback',
      state: res.state,
      data: res.data,
      message: res.message,
    };
  }
}

export async function apiCancelSession(
  learnerId: string,
  bookingId: string,
  currentState: AppState
): Promise<ApiActionResponse> {
  try {
    const { body } = await fetchJson<{ ok: boolean; state?: AppState; message?: string }>(
      `/api/bookings/${encodeURIComponent(bookingId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify({ learnerId }),
      }
    );
    if (body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return {
        ok: true,
        mode: 'backend',
        state: body.state,
        message: body.message || 'Your session has been cancelled.',
      };
    }
    return {
      ok: false,
      mode: 'backend',
      message: body.message || 'Unable to cancel session.',
    };
  } catch {
    const res = cancelSession(currentState, learnerId, bookingId);
    if (!res.ok) {
      return { ok: false, mode: 'local-fallback', message: res.message };
    }
    writeLocalFallbackState(res.state);
    return {
      ok: true,
      mode: 'local-fallback',
      state: res.state,
      message: res.message,
    };
  }
}

export async function apiCompleteSession(
  mentorId: string,
  bookingId: string,
  currentState: AppState
): Promise<ApiActionResponse<Booking>> {
  try {
    const { body } = await fetchJson<{
      ok: boolean;
      state?: AppState;
      booking?: Booking;
      message?: string;
    }>(`/api/bookings/${encodeURIComponent(bookingId)}/complete`, {
      method: 'POST',
      body: JSON.stringify({ mentorId }),
    });
    if (body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return {
        ok: true,
        mode: 'backend',
        state: body.state,
        data: body.booking,
        message: body.message || 'Session completed and credits added.',
      };
    }
    return {
      ok: false,
      mode: 'backend',
      message: body.message || 'Unable to complete session.',
    };
  } catch {
    const res = completeSession(currentState, mentorId, bookingId);
    if (!res.ok) {
      return { ok: false, mode: 'local-fallback', message: res.message };
    }
    writeLocalFallbackState(res.state);
    return {
      ok: true,
      mode: 'local-fallback',
      state: res.state,
      data: res.data,
      message: res.message,
    };
  }
}

export async function apiRateSession(
  learnerId: string,
  bookingId: string,
  score: number,
  comment: string,
  currentState: AppState
): Promise<ApiActionResponse<Rating>> {
  try {
    const { body } = await fetchJson<{
      ok: boolean;
      state?: AppState;
      rating?: Rating;
      message?: string;
    }>(`/api/bookings/${encodeURIComponent(bookingId)}/rate`, {
      method: 'POST',
      body: JSON.stringify({ learnerId, score, comment }),
    });
    if (body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return {
        ok: true,
        mode: 'backend',
        state: body.state,
        data: body.rating,
        message: body.message || 'Rating submitted.',
      };
    }
    return {
      ok: false,
      mode: 'backend',
      message: body.message || 'Unable to submit rating.',
    };
  } catch {
    const res = submitRating(currentState, learnerId, bookingId, score, comment);
    if (!res.ok) {
      return { ok: false, mode: 'local-fallback', message: res.message };
    }
    writeLocalFallbackState(res.state);
    return {
      ok: true,
      mode: 'local-fallback',
      state: res.state,
      data: res.data,
      message: res.message,
    };
  }
}

export async function apiCreateOffer(
  mentorId: string,
  input: CreateOfferInput,
  currentState: AppState
): Promise<ApiActionResponse<Offer>> {
  try {
    const { body } = await fetchJson<{
      ok: boolean;
      state?: AppState;
      offer?: Offer;
      message?: string;
    }>('/api/offers', {
      method: 'POST',
      body: JSON.stringify({ mentorId, ...input }),
    });
    if (body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return {
        ok: true,
        mode: 'backend',
        state: body.state,
        data: body.offer,
        message: body.message || 'Skill offer created.',
      };
    }
    return {
      ok: false,
      mode: 'backend',
      message: body.message || 'Unable to create offer.',
    };
  } catch {
    const res = createOffer(currentState, mentorId, input);
    if (!res.ok) {
      return { ok: false, mode: 'local-fallback', message: res.message };
    }
    writeLocalFallbackState(res.state);
    return {
      ok: true,
      mode: 'local-fallback',
      state: res.state,
      data: res.data,
      message: res.message,
    };
  }
}

export async function apiResetDemo(currentRollNumber: string): Promise<ApiActionResponse> {
  try {
    const { body } = await fetchJson<{ ok: boolean; state?: AppState; message?: string }>(
      '/api/reset-demo',
      { method: 'POST' }
    );
    if (body.ok && body.state) {
      writeLocalFallbackState(body.state);
      return {
        ok: true,
        mode: 'backend',
        state: body.state,
        message:
          body.message ||
          'Demo data restored! All balances, offers, slots, and sessions are back to start.',
      };
    }
  } catch {
    // Fall through to local fallback
  }
  const fresh = createSeedState(Date.now(), currentRollNumber || '2601030145');
  writeLocalFallbackState(fresh);
  return {
    ok: true,
    mode: 'local-fallback',
    state: fresh,
    message: 'Demo data restored! All balances, offers, slots, and sessions are back to start.',
  };
}
