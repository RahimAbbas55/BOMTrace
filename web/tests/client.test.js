import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, onUnauthorized, request, tokenStore } from '../src/api/client';

function reply(status, body) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
  });
}

beforeEach(() => {
  localStorage.clear();
  global.fetch = vi.fn();
  onUnauthorized(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('request', () => {
  it('sends the stored token and a JSON body', async () => {
    tokenStore.set('abc');
    fetch.mockReturnValue(reply(200, { ok: true }));

    const data = await request('/items', { method: 'POST', body: { name: 'x' } });

    expect(data).toEqual({ ok: true });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toMatch(/\/items$/);
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('Bearer abc');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(options.body).toBe('{"name":"x"}');
  });

  it('sends no Authorization header without a token', async () => {
    fetch.mockReturnValue(reply(200, {}));

    await request('/health');

    expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('builds the query string and leaves out empty values', async () => {
    fetch.mockReturnValue(reply(200, {}));

    await request('/items', { query: { search: 'bolt', status: '', page: 2, none: undefined } });

    expect(fetch.mock.calls[0][0]).toMatch(/\/items\?search=bolt&page=2$/);
  });

  it('returns null for a 204 answer', async () => {
    fetch.mockReturnValue(reply(204));

    expect(await request('/bom-lines/1', { method: 'DELETE' })).toBeNull();
  });

  it('throws an ApiError with the status and the server message', async () => {
    fetch.mockReturnValue(reply(409, { status: 'error', message: 'Item number already exists' }));

    await expect(request('/items')).rejects.toMatchObject({
      status: 409,
      message: 'Item number already exists',
    });
    await expect(request('/items')).rejects.toBeInstanceOf(ApiError);
  });

  it('explains a network failure in plain words', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(request('/items')).rejects.toMatchObject({
      status: 0,
      message: 'Cannot reach the server, try again later',
    });
  });

  it('calls the unauthorized handler when a stored token is refused', async () => {
    const handler = vi.fn();
    onUnauthorized(handler);
    tokenStore.set('stale');
    fetch.mockReturnValue(reply(401, { message: 'Invalid or expired token' }));

    await expect(request('/items')).rejects.toBeInstanceOf(ApiError);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not log out because of a wrong password on the login call', async () => {
    const handler = vi.fn();
    onUnauthorized(handler);
    tokenStore.set('old');
    fetch.mockReturnValue(reply(401, { message: 'Invalid email or password' }));

    await expect(request('/auth/login', { method: 'POST', body: {} })).rejects.toBeInstanceOf(ApiError);

    expect(handler).not.toHaveBeenCalled();
  });
});