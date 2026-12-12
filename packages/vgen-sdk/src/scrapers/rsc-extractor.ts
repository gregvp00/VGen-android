/**
 * Pure ES2022 Next.js App Router RSC Flight payload extractor.
 *
 * Next.js App Router pages embed serialized server-component payloads inside
 * inline `<script>self.__next_f.push([1,"..."])</script>` tags.
 * This module extracts, unescapes, concatenates, and scans those payloads
 * without `eval`, `new Function`, or Node/DOM globals (100% Hermes-safe).
 */

const NEXT_F_PUSH_REGEX = /self\.__next_f\.push\(\s*\[\s*\d+\s*,\s*("(?:\\.|[^"\\])*")\s*\]\s*\)/g;
const NEXT_DATA_REGEX = /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i;

export interface RscFlightBundle {
  readonly rawChunks: readonly string[];
  readonly combinedText: string;
  readonly jsonObjects: readonly unknown[];
}

/**
 * Decodes both Next.js App Router (`self.__next_f.push`) Flight chunks and
 * Next.js Pages Router (`<script id="__NEXT_DATA__">`) JSON payloads from an HTML document.
 */
export function extractNextFlightBundle(html: string): RscFlightBundle {
  const rawChunks: string[] = [];
  const jsonObjects: unknown[] = [];

  // 1. Next.js Pages Router __NEXT_DATA__ script (used on VGen artist/service/product/catalogue pages)
  const nextDataMatch = html.match(NEXT_DATA_REGEX);
  if (nextDataMatch?.[1]) {
    try {
      const parsed = JSON.parse(nextDataMatch[1].trim()) as unknown;
      if (parsed && typeof parsed === 'object') {
        jsonObjects.push(parsed);
      }
    } catch {
      // Ignore malformed __NEXT_DATA__
    }
  }

  // 2. Next.js App Router self.__next_f.push(...) Flight chunks
  let match: RegExpExecArray | null = null;
  NEXT_F_PUSH_REGEX.lastIndex = 0;

  while ((match = NEXT_F_PUSH_REGEX.exec(html)) !== null) {
    const quotedLiteral = match[1];
    if (!quotedLiteral) continue;
    try {
      const decoded = JSON.parse(quotedLiteral) as unknown;
      if (typeof decoded === 'string') {
        rawChunks.push(decoded);
      }
    } catch {
      // Ignore malformed chunk rather than aborting entire page extraction.
    }
  }

  const combinedText = rawChunks.join('');
  jsonObjects.push(...parseFlightLines(combinedText));

  return {
    rawChunks,
    combinedText,
    jsonObjects,
  };
}

/**
 * Next.js Flight lines generally follow `<hexId>:<jsonPayload>\n` or `<hexId>:I[...]\n`.
 * We parse any JSON objects or arrays after the colon delimiter.
 */
function parseFlightLines(combinedText: string): unknown[] {
  const results: unknown[] = [];
  const lines = combinedText.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const colonIndex = trimmed.indexOf(':');
    if (colonIndex === -1) continue;

    let payload = trimmed.slice(colonIndex + 1).trim();
    if (!payload) continue;

    // Strip leading single-letter Flight tag (e.g. `I[...]`, `T...`, `E{...}`) when followed by JSON.
    if (/^[A-Z][\[{]/.test(payload)) {
      payload = payload.slice(1);
    }

    if (payload.startsWith('{') || payload.startsWith('[')) {
      try {
        results.push(JSON.parse(payload));
      } catch {
        // Chunk may be split or non-JSON text; ignore safely.
      }
    }
  }

  return results;
}

/**
 * Recursively walks parsed Flight JSON trees and collects every plain object
 * matching the caller-supplied predicate.
 */
export function findRscRecords<T = Record<string, unknown>>(
  bundle: RscFlightBundle,
  predicate: (candidate: Record<string, unknown>) => boolean,
  maxMatches = 200,
): T[] {
  const found: T[] = [];
  const visited = new Set<unknown>();

  const visit = (node: unknown, depth: number): void => {
    if (found.length >= maxMatches || depth > 28 || node === null || typeof node !== 'object') {
      return;
    }
    if (visited.has(node)) {
      return;
    }
    visited.add(node);

    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item, depth + 1);
        if (found.length >= maxMatches) return;
      }
      return;
    }

    const record = node as Record<string, unknown>;
    if (predicate(record)) {
      found.push(record as T);
      if (found.length >= maxMatches) return;
    }

    for (const value of Object.values(record)) {
      visit(value, depth + 1);
      if (found.length >= maxMatches) return;
    }
  };

  for (const root of bundle.jsonObjects) {
    visit(root, 0);
    if (found.length >= maxMatches) break;
  }

  return found;
}
