/**
 * Converts VGen's JSON-serialized Slate rich-text descriptions into clean plain text.
 * Falls back gracefully to returning raw text if the string is not Slate JSON.
 */
export function slateToPlainText(input: unknown): string {
  if (typeof input !== 'string') {
    if (Array.isArray(input)) {
      return extractNodesText(input).trim();
    }
    return '';
  }

  const trimmed = input.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (isSlateStructure(parsed)) {
        return extractNodesText(parsed).trim();
      }
      const extracted = extractNodesText(parsed).trim();
      if (extracted.length > 0) {
        return extracted;
      }
    } catch {
      // Not valid JSON; treat as regular text.
    }
  }

  return trimmed;
}

function isSlateStructure(value: unknown): boolean {
  if (Array.isArray(value)) {
    if (value.length === 0) return true;
    return value.every((item) => isSlateNode(item));
  }
  return isSlateNode(value);
}

function isSlateNode(value: unknown): boolean {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  return (
    typeof rec.text === 'string' ||
    Array.isArray(rec.children) ||
    typeof rec.type === 'string'
  );
}

function extractNodesText(node: unknown): string {
  if (typeof node === 'string') return node;
  if (node === null || typeof node !== 'object') return '';

  if (Array.isArray(node)) {
    return node
      .map((child) => extractNodesText(child))
      .filter((part) => part.length > 0)
      .join('\n');
  }

  const record = node as Record<string, unknown>;
  if (typeof record.text === 'string') {
    return record.text;
  }

  if (Array.isArray(record.children)) {
    const type = typeof record.type === 'string' ? record.type : '';
    if (
      type === 'bulleted-list' ||
      type === 'numbered-list' ||
      type === 'block-quote' ||
      type === 'blockquote'
    ) {
      return extractNodesText(record.children);
    }
    const inline = record.children.map((child) => extractInlineText(child)).join('');
    if (type === 'list-item' || type === 'bulleted-list-item') {
      return inline.trim() ? `• ${inline.trim()}` : '';
    }
    return inline;
  }

  return '';
}

function extractInlineText(node: unknown): string {
  if (typeof node === 'string') return node;
  if (node === null || typeof node !== 'object') return '';
  if (Array.isArray(node)) {
    return node.map((child) => extractInlineText(child)).join('');
  }
  const record = node as Record<string, unknown>;
  if (typeof record.text === 'string') {
    return record.text;
  }
  if (Array.isArray(record.children)) {
    return record.children.map((child) => extractInlineText(child)).join('');
  }
  return '';
}
