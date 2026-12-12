import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

/**
 * Validates that an external URL uses an explicit http(s) scheme with a non-empty host.
 * Blocks `javascript:`, `file:`, `content:`, `intent:`, `tel:`, `data:`, etc.
 */
export function sanitizeExternalHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Opens canonical VGen pages (checkout, commission request forms, login, help, VSONA)
 * inside Android Chrome Custom Tabs so cookies, reCAPTCHA, and Stripe/PayPal work safely.
 */
export async function openInVGenBrowser(url: string): Promise<void> {
  const safeUrl = sanitizeExternalHttpUrl(url);
  if (!safeUrl) return;

  try {
    await WebBrowser.openBrowserAsync(safeUrl, {
      toolbarColor: '#14151F',
      secondaryToolbarColor: '#1C1E2C',
      controlsColor: '#B8FF2E',
      enableBarCollapsing: true,
      showTitle: true,
    });
  } catch {
    const supported = await Linking.canOpenURL(safeUrl).catch(() => false);
    if (supported) {
      await Linking.openURL(safeUrl);
    }
  }
}
