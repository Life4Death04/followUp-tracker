import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { getPendingCaptureSignalAsync } from '../../../modules/secure-capture';
import { checkForSecureCaptureWithRetry } from './secure-capture-retry';
import { SecureCaptureRouteGate } from './secure-capture-route';

export function SecureCaptureCoordinator() {
  const gate = useRef(new SecureCaptureRouteGate());
  const activeCheck = useRef<AbortController | null>(null);

  useEffect(() => {
    const checkForCapture = () => {
      activeCheck.current?.abort();
      const controller = new AbortController();
      activeCheck.current = controller;

      void checkForSecureCaptureWithRetry({
        readSignal: getPendingCaptureSignalAsync,
        signal: controller.signal,
        onSignal: (signal) => {
          if (!gate.current.shouldRoute(signal)) return;

          try {
            router.push({
              pathname: '/opportunity/new',
              params: { secureCapture: signal },
            });
          } catch {
            gate.current.release(signal);
          }
        },
      });
    };

    checkForCapture();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkForCapture();
    });
    return () => {
      activeCheck.current?.abort();
      subscription.remove();
    };
  }, []);

  return null;
}
