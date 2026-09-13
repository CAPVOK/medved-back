import {
  enterRequestContext,
  getRequestContext,
  getRequestId,
  runWithRequestContext,
} from './request-context.js';

describe('request context', () => {
  it('exposes the context inside runWithRequestContext', () => {
    runWithRequestContext({ requestId: 'req-42' }, () => {
      expect(getRequestId()).toBe('req-42');
      expect(getRequestContext()).toEqual({ requestId: 'req-42' });
    });
  });

  it('returns undefined outside any context', () => {
    expect(getRequestId()).toBeUndefined();
    expect(getRequestContext()).toBeUndefined();
  });

  it('keeps the context across async boundaries', async () => {
    await runWithRequestContext({ requestId: 'req-async' }, async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(getRequestId()).toBe('req-async');
    });
  });

  it('isolates concurrent contexts', async () => {
    const seen: Array<string | undefined> = [];

    await Promise.all([
      runWithRequestContext({ requestId: 'a' }, async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        seen.push(getRequestId());
      }),
      runWithRequestContext({ requestId: 'b' }, async () => {
        await new Promise((resolve) => setTimeout(resolve, 1));
        seen.push(getRequestId());
      }),
    ]);

    expect(seen.toSorted()).toEqual(['a', 'b']);
  });

  it('enterRequestContext sets the context for the current async branch', async () => {
    await new Promise<void>((resolve) => {
      enterRequestContext({ requestId: 'entered' });
      setTimeout(() => {
        expect(getRequestId()).toBe('entered');
        resolve();
      }, 5);
    });
  });
});
