import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

interface SecureCaptureNativeModule {
  getPendingCaptureSignalAsync(): Promise<string | null>;
  consumePendingCaptureAsync(expectedSignal: string): Promise<string | null>;
}

const nativeModule = Platform.OS === 'android'
  ? requireOptionalNativeModule<SecureCaptureNativeModule>('SecureCapture')
  : null;

export async function getPendingCaptureSignalAsync(): Promise<string | null> {
  if (!nativeModule) return null;

  try {
    return await nativeModule.getPendingCaptureSignalAsync();
  } catch {
    return null;
  }
}

export async function consumePendingCaptureAsync(expectedSignal: string): Promise<string | null> {
  if (!nativeModule) return null;

  try {
    return await nativeModule.consumePendingCaptureAsync(expectedSignal);
  } catch {
    return null;
  }
}
