import { parse, type HTMLElement } from 'node-html-parser';

export interface ParsedPageMeta {
  readonly title: string | null;
  readonly description: string | null;
  readonly ogTitle: string | null;
  readonly ogDescription: string | null;
  readonly ogImage: string | null;
  readonly canonicalUrl: string | null;
  readonly jsonLd: readonly Record<string, unknown>[];
}

export interface ParsedHtmlDocument {
  readonly root: HTMLElement;
  readonly meta: ParsedPageMeta;
}

function getMetaContent(root: HTMLElement, selector: string): string | null {
  const el = root.querySelector(selector);
  const content = el?.getAttribute('content')?.trim();
  return content && content.length > 0 ? content : null;
}

export function parseHtmlDocument(html: string): ParsedHtmlDocument {
  const root = parse(html, {
    lowerCaseTagName: true,
    comment: false,
    blockTextElements: {
      script: true,
      noscript: false,
      style: false,
      pre: true,
    },
  });

  const title = root.querySelector('title')?.text?.trim() || null;
  const description = getMetaContent(root, 'meta[name="description"]');
  const ogTitle =
    getMetaContent(root, 'meta[property="og:title"]') ??
    getMetaContent(root, 'meta[name="twitter:title"]');
  const ogDescription =
    getMetaContent(root, 'meta[property="og:description"]') ??
    getMetaContent(root, 'meta[name="twitter:description"]');
  const ogImage =
    getMetaContent(root, 'meta[property="og:image"]') ??
    getMetaContent(root, 'meta[name="twitter:image"]');
  const canonicalUrl =
    root.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() ?? null;

  const jsonLd: Record<string, unknown>[] = [];
  for (const script of root.querySelectorAll('script[type="application/ld+json"]')) {
    const raw = script.text?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') {
            jsonLd.push(item as Record<string, unknown>);
          }
        }
      } else if (parsed && typeof parsed === 'object') {
        jsonLd.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Skip malformed JSON-LD blocks
    }
  }

  return {
    root,
    meta: {
      title,
      description,
      ogTitle,
      ogDescription,
      ogImage,
      canonicalUrl,
      jsonLd,
    },
  };
}
