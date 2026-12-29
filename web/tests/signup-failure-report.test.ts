import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportSignupFailure } from '@/lib/dash-auth-api';
import { DISPOSABLE_EMAIL_MESSAGE, INVALID_EMAIL_MESSAGE, NOT_ACCEPTED_EMAIL_MESSAGE } from '@/lib/signup-email-guard';

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

describe('failed sign-up report', () => {
  const request = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
  beforeEach(() => { request.mockClear(); vi.stubGlobal('fetch', request); });
  afterEach(() => vi.unstubAllGlobals());
  const reasons = () => request.mock.calls.map(([, init]) => String(init?.body || '')).filter((body) => body.includes('signup')).map((body) => JSON.parse(body).reason);

  it.each([DISPOSABLE_EMAIL_MESSAGE, NOT_ACCEPTED_EMAIL_MESSAGE, INVALID_EMAIL_MESSAGE])('skips a refusal the server already recorded: %s', async (message) => {
    reportSignupFailure('a@example.com', { message, status: 400 });
    await settle();
    expect(reasons()).toEqual([]);
  });

  it('skips the address of a deleted account', async () => {
    reportSignupFailure('a@example.com', { message: "This email address can't be used to create a new account until 2027-03-29.", status: 400 });
    await settle();
    expect(reasons()).toEqual([]);
  });

  it('names a lost connection and keeps the code of other errors', async () => {
    reportSignupFailure('a@example.com', { message: 'Failed to fetch', status: 0 });
    reportSignupFailure('a@example.com', { message: 'Weak', code: 'weak_password', status: 422 });
    await settle();
    expect(reasons().sort()).toEqual(['network_error', 'weak_password']);
  });
});
