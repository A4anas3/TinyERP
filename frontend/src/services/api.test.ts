import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  publicApi,
  schoolApi,
  setTokens,
} from '@/services/api';
import { AppError } from '@/types/api';

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('api transport layer', () => {
  beforeEach(() => {
    clearTokens();
    vi.restoreAllMocks();
  });

  it('shares a single refresh across concurrent 401 responses and replays each once', async () => {
    setTokens({
      accessToken: 'expired-access',
      refreshToken: 'old-refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
    });

    let refreshCalls = 0;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;

      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return jsonResponse({
          accessToken: 'fresh-access',
          refreshToken: 'new-refresh',
          tokenType: 'Bearer',
          expiresIn: 900,
        });
      }

      if (authHeader === 'Bearer expired-access') {
        return jsonResponse({ code: 'UNAUTHORIZED', message: 'Expired' }, 401);
      }

      return jsonResponse({ ok: url });
    });

    const [r1, r2] = await Promise.all([
      schoolApi.get<{ ok: string }>('/api/v1/one'),
      schoolApi.get<{ ok: string }>('/api/v1/two'),
    ]);

    expect(refreshCalls).toBe(1);
    expect(getAccessToken()).toBe('fresh-access');
    expect(getRefreshToken()).toBe('new-refresh');
    expect(r1.ok).toContain('/api/v1/one');
    expect(r2.ok).toContain('/api/v1/two');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('never refreshes on 403 or public requests', async () => {
    setTokens({
      accessToken: 'valid-access',
      refreshToken: 'valid-refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return jsonResponse({ code: 'FORBIDDEN', message: 'Denied', traceId: 'tr-1' }, 403);
    });

    await expect(schoolApi.get('/api/v1/payroll')).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      traceId: 'tr-1',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    await expect(publicApi.get('/api/v1/shared-reports/tok')).rejects.toBeInstanceOf(AppError);
    const secondCallHeaders = fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>;
    expect(secondCallHeaders?.Authorization).toBeUndefined();
  });

  it('normalizes school validation errors and handles 204 empty responses', async () => {
    setTokens({
      accessToken: 'valid-access',
      refreshToken: 'valid-refresh',
      tokenType: 'Bearer',
      expiresIn: 900,
    });

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(
          {
            code: 'VALIDATION_FAILED',
            message: 'Fix fields',
            fieldErrors: [{ field: 'phone', message: 'Invalid phone' }],
            traceId: 'trace-xyz',
            alternativeSlots: ['2026-12-27T07:00:00+05:30'],
          },
          409,
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    try {
      await schoolApi.post('/api/v1/lessons', {});
      throw new Error('Expected failure');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      const appErr = err as AppError;
      expect(appErr.isConflict).toBe(true);
      expect(appErr.traceId).toBe('trace-xyz');
      expect(appErr.getFieldErrorMap()).toEqual({ phone: 'Invalid phone' });
      expect(appErr.alternativeSlots).toEqual(['2026-12-27T07:00:00+05:30']);
    }

    const delResult = await schoolApi.delete('/api/v1/report-shares/123');
    expect(delResult).toBeUndefined();
  });
});
