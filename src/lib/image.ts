// Downscales a picked photo to a JPEG Blob (max 1600px wide) before upload, so phone photos stay small.
export async function prepareImage(file: File, maxWidth = 1600, quality = 0.85): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('JPG, PNG, WEBP 이미지만 올릴 수 있어요.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('이미지를 읽을 수 없어요.'));
      i.src = url;
    });
    const scale = Math.min(1, maxWidth / img.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('이미지를 처리할 수 없어요.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 처리할 수 없어요.'))), 'image/jpeg', quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function imageLabel(src: string, fallback: string) {
  if (!src) return '';
  if (src.startsWith('data:')) return fallback;
  return decodeURIComponent(src.split('/').pop() ?? fallback);
}
