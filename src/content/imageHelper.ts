import type { RuntimeMessage, RuntimeResponse } from '../shared/types';

export function getBestImageUrl(img: HTMLImageElement): string {
  const candidates = [
    img.currentSrc,
    img.src,
    img.getAttribute('data-src'),
    img.getAttribute('data-original'),
    img.getAttribute('data-lazy-src'),
    img.getAttribute('data-old-hires'),
  ];
  for (const url of candidates) {
    if (url && url.trim() && !url.startsWith('data:image/svg')) {
      return url.trim();
    }
  }
  return '';
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('图片解码失败'));
    el.src = src;
  });
}

function renderCompressedCanvas(
  source: HTMLImageElement,
  maxDim: number,
  maxBytes: number
): { dataUrl: string; width: number; height: number } {
  const natW = source.naturalWidth || source.width;
  const natH = source.naturalHeight || source.height;
  if (!natW || !natH) {
    throw new Error('图片尚未加载完成');
  }

  let scale = 1;
  if (Math.max(natW, natH) > maxDim) {
    scale = maxDim / Math.max(natW, natH);
  }

  let targetW = Math.max(1, Math.round(natW * scale));
  let targetH = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建 Canvas 上下文');

  let quality = 0.88;
  let dataUrl = '';

  for (let attempt = 0; attempt < 5; attempt++) {
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(source, 0, 0, targetW, targetH);

    dataUrl = canvas.toDataURL('image/jpeg', quality);
    const approxBytes = Math.floor(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
    if (approxBytes <= maxBytes) {
      return { dataUrl, width: targetW, height: targetH };
    }

    quality = Math.max(0.55, quality - 0.12);
    targetW = Math.max(320, Math.round(targetW * 0.82));
    targetH = Math.max(320, Math.round(targetH * 0.82));
  }

  return { dataUrl, width: targetW, height: targetH };
}

/**
 * Prepares a compressed JPEG data URL and its exact encoded pixel dimensions so
 * OCR.space (1MB free limit) and VLMs both work fast and accurately, bypassing CORS.
 */
export async function prepareImageForTranslation(
  img: HTMLImageElement | null,
  imageUrl: string,
  maxBytes = 860 * 1024
): Promise<{ dataUrl: string; width: number; height: number }> {
  // Fast path: try drawing directly from the DOM <img> if not CORS-tainted
  if (img && img.complete && img.naturalWidth > 0) {
    try {
      return renderCompressedCanvas(img, 1600, maxBytes);
    } catch {
      // SecurityError (tainted canvas) -> fallback to background fetch
    }
  }

  // Fallback: fetch via Background Service Worker (bypasses page CORS)
  const resp = (await chrome.runtime.sendMessage({
    type: 'FETCH_IMAGE_DATA_URL',
    imageUrl,
  } satisfies RuntimeMessage)) as RuntimeResponse<string>;

  if (!resp?.ok || !resp.data) {
    throw new Error(resp?.error || '无法读取图片数据');
  }

  const loadedImg = await loadImageElement(resp.data);
  return renderCompressedCanvas(loadedImg, 1600, maxBytes);
}
