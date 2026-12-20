import { checkForSecureCaptureWithRetry, SECURE_CAPTURE_RETRY_DELAYS_MS } from './secure-capture-retry';
import { SecureCaptureRouteGate } from './secure-capture-route';

const SIGNAL = `${'a'.repeat(64)}-101`;

describe('checkForSecureCaptureWithRetry', () => {
  it('finds a capture that becomes available shortly after activation', async () => {
    const reads = [null, null, 'capture-signal'];
    const onSignal = jest.fn();
    const wait = jest.fn(async () => undefined);

    await checkForSecureCaptureWithRetry({
      readSignal: async () => reads.shift() ?? null,
      onSignal,
      signal: new AbortController().signal,
      wait,
    });

    expect(onSignal).toHaveBeenCalledWith('capture-signal');
    expect(wait).toHaveBeenNthCalledWith(1, SECURE_CAPTURE_RETRY_DELAYS_MS[0], expect.any(AbortSignal));
    expect(wait).toHaveBeenNthCalledWith(2, SECURE_CAPTURE_RETRY_DELAYS_MS[1], expect.any(AbortSignal));
  });

  it('stops after the bounded retry schedule', async () => {
    const readSignal = jest.fn(async () => null);

    await checkForSecureCaptureWithRetry({
      readSignal,
      onSignal: jest.fn(),
      signal: new AbortController().signal,
      wait: async () => undefined,
    });

    expect(readSignal).toHaveBeenCalledTimes(SECURE_CAPTURE_RETRY_DELAYS_MS.length + 1);
  });

  it('does not publish an in-flight result after cancellation', async () => {
    const controller = new AbortController();
    const onSignal = jest.fn();
    let resolveRead: ((value: string) => void) | undefined;
    const readSignal = () => new Promise<string>((resolve) => {
      resolveRead = resolve;
    });
    const check = checkForSecureCaptureWithRetry({ readSignal, onSignal, signal: controller.signal });

    controller.abort();
    resolveRead?.('capture-signal');
    await check;

    expect(onSignal).not.toHaveBeenCalled();
  });

  it('preserves route deduplication across repeated activation checks', async () => {
    const gate = new SecureCaptureRouteGate();
    const route = jest.fn();
    const onSignal = (signal: string) => {
      if (gate.shouldRoute(signal)) route(signal);
    };

    await checkForSecureCaptureWithRetry({
      readSignal: async () => SIGNAL,
      onSignal,
      signal: new AbortController().signal,
    });
    await checkForSecureCaptureWithRetry({
      readSignal: async () => SIGNAL,
      onSignal,
      signal: new AbortController().signal,
    });

    expect(route).toHaveBeenCalledTimes(1);
  });
});
