export interface CategoryDefinition {
  readonly slug: string;
  readonly label: string;
  readonly accentColor: string;
}

export const COMMISSION_CATEGORIES: readonly CategoryDefinition[] = [
  { slug: 'illustrations', label: 'Illustrations', accentColor: '#F472B6' },
  { slug: '2d-avatars', label: '2D Avatars', accentColor: '#C084FC' },
  { slug: '3d-models', label: '3D Models', accentColor: '#34D399' },
  { slug: 'emotes-badges', label: 'Emotes + Badges', accentColor: '#818CF8' },
  { slug: 'stream-assets', label: 'Stream Assets', accentColor: '#E879F9' },
  { slug: 'branding-graphics', label: 'Branding + Graphics', accentColor: '#FBBF24' },
  { slug: 'animation-videos', label: 'Animation + Videos', accentColor: '#FB7185' },
  { slug: 'music-audio', label: 'Music + Audio', accentColor: '#38BDF8' },
  { slug: 'writing', label: 'Writing', accentColor: '#A78BFA' },
  { slug: 'physical-goods', label: 'Physical Goods', accentColor: '#FDBA74' },
  { slug: 'advice', label: 'Advice', accentColor: '#2DD4BF' },
  { slug: 'misc', label: 'Misc', accentColor: '#94A3B8' },
] as const;

export const SHOP_CATEGORIES: readonly CategoryDefinition[] = [
  { slug: 'original-designs', label: 'Original Designs', accentColor: '#F472B6' },
  { slug: '2d-avatars', label: '2D Avatars', accentColor: '#C084FC' },
  { slug: '3d-models', label: '3D Models', accentColor: '#34D399' },
  { slug: 'emotes-badges', label: 'Emotes + Badges', accentColor: '#818CF8' },
  { slug: 'stream-assets', label: 'Stream Assets', accentColor: '#E879F9' },
  { slug: 'graphic-templates', label: 'Graphic Templates', accentColor: '#FBBF24' },
  { slug: 'brushes-bases', label: 'Brushes + Bases', accentColor: '#FB923C' },
  { slug: 'educational', label: 'Educational', accentColor: '#38BDF8' },
  { slug: 'graphics-assets', label: 'Graphics + Assets', accentColor: '#A78BFA' },
  { slug: 'music-audio', label: 'Music + Audio', accentColor: '#60A5FA' },
  { slug: 'device-themes', label: 'Device Themes', accentColor: '#F472B6' },
  { slug: 'indie-games', label: 'Indie Games', accentColor: '#4ADE80' },
  { slug: 'reading', label: 'Reading', accentColor: '#C4B5FD' },
  { slug: 'bots-software', label: 'Bots + Software', accentColor: '#22D3EE' },
  { slug: 'misc', label: 'Misc', accentColor: '#94A3B8' },
] as const;

export const POPULAR_DISCOVERY_TAGS: readonly string[] = [
  'oc',
  'fanart',
  'vtuber',
  'illustration',
  'ych',
  'chibi',
  'furry',
  'live2d rigging',
  'vtuber model art',
  'pngtuber',
  '3d model',
  'surprise me',
  'emotes',
  'anime',
] as const;

export interface CurrencyOption {
  readonly code: string;
  readonly symbol: string;
  readonly label: string;
  readonly zeroDecimal?: boolean;
}

export const COMMON_CURRENCIES: readonly CurrencyOption[] = [
  { code: 'USD', symbol: '$', label: 'US Dollar' },
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'GBP', symbol: '£', label: 'British Pound' },
  { code: 'CAD', symbol: 'CA$', label: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', label: 'Australian Dollar' },
  { code: 'JPY', symbol: '¥', label: 'Japanese Yen', zeroDecimal: true },
  { code: 'KRW', symbol: '₩', label: 'South Korean Won', zeroDecimal: true },
  { code: 'SGD', symbol: 'S$', label: 'Singapore Dollar' },
  { code: 'BRL', symbol: 'R$', label: 'Brazilian Real' },
  { code: 'MXN', symbol: 'MX$', label: 'Mexican Peso' },
  { code: 'PHP', symbol: '₱', label: 'Philippine Peso' },
  { code: 'PLN', symbol: 'zł', label: 'Polish Zloty' },
] as const;
