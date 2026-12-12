const SECURE_CAPTURE_SIGNAL_PATTERN = /^[0-9a-f]{64}-[0-9]+$/;

export type SecureCaptureSignal = string & { readonly __secureCaptureSignal: unique symbol };

export function parseSecureCaptureSignal(value: string | string[] | undefined): SecureCaptureSignal | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && SECURE_CAPTURE_SIGNAL_PATTERN.test(candidate)
    ? candidate as SecureCaptureSignal
    : null;
}

export class SecureCaptureRouteGate {
  private lastRoutedSignal: SecureCaptureSignal | null = null;

  shouldRoute(value: string | null): value is SecureCaptureSignal {
    const signal = parseSecureCaptureSignal(value ?? undefined);
    if (!signal || signal === this.lastRoutedSignal) return false;
    this.lastRoutedSignal = signal;
    return true;
  }

  release(value: string): void {
    if (value === this.lastRoutedSignal) this.lastRoutedSignal = null;
  }
}
