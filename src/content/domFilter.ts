const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'CODE',
  'PRE',
  'SVG',
  'CANVAS',
  'IFRAME',
  'AUDIO',
  'VIDEO',
  'META',
  'LINK',
  'HEAD',
  'TITLE',
]);

export function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.id === 'crosslens-shadow-host') return true;
  if (el.classList.contains('crosslens-bi-inline')) return true;
  if (el.closest('#crosslens-shadow-host, .crosslens-bi-inline, [contenteditable="true"]')) {
    return true;
  }
  return false;
}

/**
 * Filter out pure numbers, prices, timestamps, punctuation, and tiny non-meaningful symbols.
 */
export function shouldTranslateText(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;

  // Contains CJK characters? Even 1 CJK character can be meaningful (e.g. "件", "红")
  const hasCjk = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(text);
  if (hasCjk) return true;

  // Must have at least 2 letters (Latin / Cyrillic / Arabic / Thai / etc.)
  const letters = text.match(/[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u0E00-\u0E7F]/g);
  if (!letters || letters.length < 2) return false;

  // Skip pure URLs or emails
  if (/^(https?:\/\/|www\.|mailto:)/i.test(text)) return false;

  // Skip pure measurement/SKU-like tokens such as "US$19.99", "XL", "300ml", "SKU-12345"
  if (/^[A-Z]{1,3}[-_#]?\d+[\d.\-xX*]*$/i.test(text)) return false;
  if (/^[\d.,\s$€£¥₹%+\-/:]+(cm|mm|m|kg|g|oz|lb|ml|l|pcs|usd|cny|eur|gbp|jpy)?$/i.test(text)) {
    return false;
  }

  return true;
}
