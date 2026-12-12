/**
 * Device linking service: opens the phone dialer and WhatsApp.
 *
 * IMPORTANT: opening an app does NOT record any contact. The user records the
 * outcome explicitly via registerFollowUp. This service only launches the app
 * and reports whether it could.
 *
 * Touches native expo-linking; NOT importable by Jest tests.
 */

import * as Linking from 'expo-linking';

export type LinkResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'unavailable' | 'error'; readonly message?: string };

/**
 * Keep digits (and a single leading '+') from a phone string so it is safe to
 * embed in tel:/wa.me URLs.
 */
function sanitizePhone(phoneNumber: string): string {
  const hasPlus = phoneNumber.trim().startsWith('+');
  const digits = phoneNumber.replace(/[^\d]/g, '');
  return hasPlus ? `+${digits}` : digits;
}

export class LinkingService {
  /** Open the system dialer for the given phone number. */
  async openDialer(phoneNumber: string): Promise<LinkResult> {
    const url = `tel:${sanitizePhone(phoneNumber)}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        return { ok: false, reason: 'unavailable' };
      }
      await Linking.openURL(url);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        reason: 'error',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Open a WhatsApp chat. Tries the `whatsapp://` scheme first (opens the app
   * directly) and falls back to the `https://wa.me/<number>` universal link.
   */
  async openWhatsApp(phoneNumber: string): Promise<LinkResult> {
    const sanitized = sanitizePhone(phoneNumber);
    // wa.me expects digits only (no '+').
    const waNumber = sanitized.replace(/^\+/, '');
    const appUrl = `whatsapp://send?phone=${waNumber}`;
    const webUrl = `https://wa.me/${waNumber}`;

    try {
      if (await Linking.canOpenURL(appUrl)) {
        await Linking.openURL(appUrl);
        return { ok: true };
      }
      // Fallback to the universal link (opens the app or the browser).
      if (await Linking.canOpenURL(webUrl)) {
        await Linking.openURL(webUrl);
        return { ok: true };
      }
      return { ok: false, reason: 'unavailable' };
    } catch (error) {
      return {
        ok: false,
        reason: 'error',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

export const linkingService = new LinkingService();
