import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { getPendingCaptureSignalAsync } from '../../../modules/secure-capture';
import { SecureCaptureRouteGate } from './secure-capture-route';

export function SecureCaptureCoordinator() {
  const checking = useRef(false);
  const gate = useRef(new SecureCaptureRouteGate());

  useEffect(() => {
    const checkForCapture = async () => {
      if (checking.current) return;
      checking.current = true;

      try {
        const signal = await getPendingCaptureSignalAsync();
        if (!gate.current.shouldRoute(signal)) return;

        try {
          router.push({
            pathname: '/opportunity/new',
            params: { secureCapture: signal },
          });
        } catch {
          gate.current.release(signal);
        }
      } finally {
        checking.current = false;
      }
    };

    void checkForCapture();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkForCapture();
    });
    return () => subscription.remove();
  }, []);

  return null;
}
