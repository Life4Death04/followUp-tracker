export const SECURE_CAPTURE_RETRY_DELAYS_MS = [150, 300, 600, 1000] as const;

type RetryOptions = {
  readSignal: () => Promise<string | null>;
  onSignal: (signal: string) => void;
  signal: AbortSignal;
  delays?: readonly number[];
  wait?: (delayMs: number, signal: AbortSignal) => Promise<void>;
};

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }

    const timeout = setTimeout(finish, delayMs);
    signal.addEventListener('abort', finish, { once: true });

    function finish() {
      clearTimeout(timeout);
      signal.removeEventListener('abort', finish);
      resolve();
    }
  });
}

export async function checkForSecureCaptureWithRetry({
  readSignal,
  onSignal,
  signal,
  delays = SECURE_CAPTURE_RETRY_DELAYS_MS,
  wait = waitForRetry,
}: RetryOptions): Promise<void> {
  for (let attempt = 0; !signal.aborted; attempt += 1) {
    const pendingSignal = await readSignal();
    if (signal.aborted) return;
    if (pendingSignal) {
      onSignal(pendingSignal);
      return;
    }

    const retryDelay = delays[attempt];
    if (retryDelay === undefined) return;
    await wait(retryDelay, signal);
  }
}
