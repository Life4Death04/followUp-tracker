import { parseSecureCaptureSignal, SecureCaptureRouteGate } from './secure-capture-route';

const SIGNAL = `${'a'.repeat(64)}-101`;

describe('parseSecureCaptureSignal', () => {
  it('accepts a guarded capture signal from a route parameter', () => {
    expect(parseSecureCaptureSignal(SIGNAL)).toBe(SIGNAL);
    expect(parseSecureCaptureSignal([SIGNAL, 'ignored'])).toBe(SIGNAL);
  });

  it('rejects missing and malformed route parameters', () => {
    expect(parseSecureCaptureSignal(undefined)).toBeNull();
    expect(parseSecureCaptureSignal('secure')).toBeNull();
    expect(parseSecureCaptureSignal(`${'A'.repeat(64)}-101`)).toBeNull();
  });
});

describe('SecureCaptureRouteGate', () => {
  it('routes each capture signal once', () => {
    const gate = new SecureCaptureRouteGate();

    expect(gate.shouldRoute(SIGNAL)).toBe(true);
    expect(gate.shouldRoute(SIGNAL)).toBe(false);
    expect(gate.shouldRoute(`${'b'.repeat(64)}-202`)).toBe(true);
  });

  it('allows a failed route to be retried', () => {
    const gate = new SecureCaptureRouteGate();

    expect(gate.shouldRoute(SIGNAL)).toBe(true);
    gate.release(SIGNAL);
    expect(gate.shouldRoute(SIGNAL)).toBe(true);
  });
});
