export function normalizeImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }
  return trimmed;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

export async function fetchImageAsDataUrl(imageUrl: string): Promise<string> {
  const url = normalizeImageUrl(imageUrl);
  if (url.startsWith('data:image/')) {
    return url;
  }

  const resp = await fetch(url, {
    method: 'GET',
    credentials: 'omit',
  });

  if (!resp.ok) {
    throw new Error(`无法下载目标图片 (${resp.status})，站点可能开启了防盗链`);
  }

  const contentType = resp.headers.get('content-type') || 'image/jpeg';
  const mime = contentType.split(';')[0].trim();
  if (!mime.startsWith('image/')) {
    throw new Error(`返回内容不是有效图片 (${mime})`);
  }

  const buffer = await resp.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  return `data:${mime};base64,${base64}`;
}
