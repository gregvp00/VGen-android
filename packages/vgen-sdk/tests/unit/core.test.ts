import { describe, expect, it } from 'vitest';
import {
  formatMoney,
  isBotChallengeHtml,
  isVideoMediaUrl,
  moneyFromMajor,
  moneyFromMinor,
  parsePriceText,
} from '../../src/index';
import { extractMediaList } from '../../src/mappers/entities';
import { extractYouTubeId, resolveVGenMediaUrl, toMediaAsset } from '../../src/mappers/media';
import { slateToPlainText } from '../../src/mappers/slate';
import { extractNextFlightBundle, findRscRecords } from '../../src/scrapers/rsc-extractor';

describe('currency utilities', () => {
  it('formats standard and zero-decimal currencies cleanly', () => {
    expect(formatMoney(moneyFromMinor(5000, 'USD'))).toBe('$50');
    expect(formatMoney(moneyFromMinor(9150, 'EUR', true))).toBe('€91.50+');
    expect(formatMoney(moneyFromMinor(12000, 'JPY'))).toBe('¥12,000');
    expect(formatMoney(moneyFromMajor(45.5, 'GBP'))).toBe('£45.50');
  });

  it('parses price text from scraped cards', () => {
    expect(parsePriceText('€90.98+')).toEqual({
      amountMinor: 9098,
      currency: 'EUR',
      isStartingAt: true,
    });
    expect(parsePriceText('From $120')).toEqual({
      amountMinor: 12000,
      currency: 'USD',
      isStartingAt: true,
    });
  });
});

describe('slateToPlainText', () => {
  it('extracts paragraphs and bullet items from Slate JSON', () => {
    const raw = JSON.stringify([
      { type: 'paragraph', children: [{ text: 'Full-body cel shaded illustration.' }] },
      { type: 'list-item', children: [{ text: 'High-res PNG included' }] },
      { type: 'list-item', children: [{ text: 'Commercial rights optional' }] },
    ]);
    expect(slateToPlainText(raw)).toBe(
      'Full-body cel shaded illustration.\n• High-res PNG included\n• Commercial rights optional',
    );
  });

  it('passes through non-JSON plain strings untouched', () => {
    expect(slateToPlainText('Simple commission description')).toBe(
      'Simple commission description',
    );
    expect(slateToPlainText('[YCH] Chibi Icon')).toBe('[YCH] Chibi Icon');
  });

  it('returns empty string for empty Slate JSON documents instead of raw JSON', () => {
    expect(slateToPlainText('[{"type":"paragraph","children":[]}]')).toBe('');
    expect(slateToPlainText('[{"type":"paragraph","children":[{"text":"   "}]}]')).toBe('');
    expect(slateToPlainText('[]')).toBe('');
  });
});

describe('Next.js RSC Flight extractor', () => {
  it('decodes self.__next_f.push chunks and locates nested entity records', () => {
    const payload = `1:{"serviceID":"svc-12345678","serviceName":"Chibi Icon","basePrice":3500,"currency":"USD"}\n`;
    const html = `<html><body><script>self.__next_f.push([1,${JSON.stringify(payload)}])</script></body></html>`;

    const bundle = extractNextFlightBundle(html);
    expect(bundle.rawChunks).toHaveLength(1);
    const records = findRscRecords(bundle, (rec) => rec.serviceID === 'svc-12345678');
    expect(records).toHaveLength(1);
    expect(records[0]?.serviceName).toBe('Chibi Icon');
  });
});

describe('media & bot challenge helpers', () => {
  it('resolves VGen storage keys and YouTube preview links', () => {
    expect(resolveVGenMediaUrl('/uploads/abc/avatars/me.webp')).toBe(
      'https://storage.vgen.co/uploads/abc/avatars/me.webp',
    );
    expect(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    const yt = toMediaAsset('https://youtu.be/dQw4w9WgXcQ');
    expect(yt?.kind).toBe('youtube');
    expect(yt?.thumbnailUrl).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(resolveVGenMediaUrl('javascript:alert(1)')).toBeNull();
    expect(resolveVGenMediaUrl('file:///etc/passwd')).toBeNull();
    expect(resolveVGenMediaUrl('http://storage.vgen.co/uploads/a.png')).toBe(
      'https://storage.vgen.co/uploads/a.png',
    );
  });

  it('detects VGen WebM / ANIMATED_IMAGE assets and extracts colourPalette dominant color', () => {
    expect(isVideoMediaUrl('https://storage.vgen.co/uploads/abc/services/emote.webm')).toBe(true);
    expect(isVideoMediaUrl('https://storage.vgen.co/uploads/abc/services/clip.webm?v=2')).toBe(true);
    expect(isVideoMediaUrl('https://storage.vgen.co/uploads/abc/services/still.webp')).toBe(false);

    const media = extractMediaList([
      {
        type: 'ANIMATED_IMAGE',
        url: 'https://storage.vgen.co/uploads/abc/services/emote.webm',
        dimensions: { width: 560, height: 448 },
        colourPalette: [
          [174, 113, 145],
          [30, 20, 25],
        ],
      },
    ]);
    expect(media).toHaveLength(1);
    expect(media[0]).toMatchObject({
      kind: 'video',
      width: 560,
      height: 448,
      dominantColor: 'rgb(174, 113, 145)',
    });
  });

  it('flags Cloudflare / human verification interstitials without false positives on normal pages', () => {
    expect(
      isBotChallengeHtml(403, '<html><title>Just a moment...</title><body>cf-browser-verification</body></html>'),
    ).toBe(true);
    expect(
      isBotChallengeHtml(200, '<html><head><script src="https://www.recaptcha.net/recaptcha/api.js"></script></head><body>VGen</body></html>'),
    ).toBe(false);
  });
});
