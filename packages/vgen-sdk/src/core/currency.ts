import { COMMON_CURRENCIES } from '../config/categories';

export interface Money {
  /** Amount in minor currency units (e.g. cents for USD/EUR, yen for JPY). */
  readonly amountMinor: number;
  /** ISO 4217 uppercase currency code (e.g. 'USD', 'EUR', 'JPY'). */
  readonly currency: string;
  /** True when the displayed price represents a starting-at value (e.g. "$50+"). */
  readonly isStartingAt?: boolean;
}

const ZERO_DECIMAL_CURRENCIES = new Set([
  'JPY',
  'KRW',
  'VND',
  'CLP',
  'ISK',
  'TWD',
  'HUF',
]);

const SYMBOL_BY_CODE = new Map<string, string>(
  COMMON_CURRENCIES.map((item) => [item.code, item.symbol]),
);

export function isZeroDecimalCurrency(currency: string): boolean {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase());
}

/**
 * Normalizes a VGen price value into minor units.
 * VGen backend APIs frequently store prices as integer minor units (e.g. 5000 = $50.00),
 * whereas scraped text values may be parsed as major-unit decimals ("50.00").
 */
export function moneyFromMinor(
  amountMinor: number,
  currency = 'USD',
  isStartingAt = false,
): Money {
  return {
    amountMinor: Math.round(amountMinor),
    currency: currency.toUpperCase(),
    isStartingAt,
  };
}

export function moneyFromMajor(
  amountMajor: number,
  currency = 'USD',
  isStartingAt = false,
): Money {
  const code = currency.toUpperCase();
  const multiplier = isZeroDecimalCurrency(code) ? 1 : 100;
  return {
    amountMinor: Math.round(amountMajor * multiplier),
    currency: code,
    isStartingAt,
  };
}

export function formatMoney(money: Money | null | undefined): string {
  if (!money) return 'Contact for price';
  const code = money.currency.toUpperCase();
  const symbol = SYMBOL_BY_CODE.get(code) ?? `${code} `;
  const zeroDec = isZeroDecimalCurrency(code);
  const major = zeroDec ? money.amountMinor : money.amountMinor / 100;

  const formattedNumber = zeroDec
    ? Math.round(major).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    : major
        .toFixed(2)
        .replace(/\.00$/, '')
        .replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  return `${symbol}${formattedNumber}${money.isStartingAt ? '+' : ''}`;
}

export function parsePriceText(rawText: string, fallbackCurrency = 'USD'): Money | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const isStartingAt = trimmed.includes('+') || /^from\s+/i.test(trimmed);

  let currency = fallbackCurrency.toUpperCase();
  if (trimmed.includes('€')) currency = 'EUR';
  else if (trimmed.includes('£')) currency = 'GBP';
  else if (trimmed.includes('CA$')) currency = 'CAD';
  else if (trimmed.includes('A$')) currency = 'AUD';
  else if (trimmed.includes('¥')) currency = 'JPY';
  else if (trimmed.includes('₩')) currency = 'KRW';
  else if (trimmed.includes('$')) currency = 'USD';

  const codeMatch = trimmed.match(/\b(USD|EUR|GBP|CAD|AUD|JPY|KRW|SGD|BRL|MXN|PHP|PLN)\b/i);
  if (codeMatch?.[1]) {
    currency = codeMatch[1].toUpperCase();
  }

  const numMatch = trimmed.match(/(\d[\d,]*(?:\.\d{1,2})?)/);
  if (!numMatch?.[1]) return null;

  const numeric = Number(numMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(numeric)) return null;

  return moneyFromMajor(numeric, currency, isStartingAt);
}
