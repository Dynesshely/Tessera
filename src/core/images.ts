/**
 * 源图片：解码、缩略图、序列化。
 * 只在本机处理，不上传任何服务器；原图 Blob 存进 IndexedDB 以便刷新/断网后恢复。
 */
export interface SourceImage {
  id: string;
  name: string;
  width: number;
  height: number;
  /** 解码后的位图（可直接 drawImage） */
  bitmap: ImageBitmap;
  /** 原图数据，用于持久化 */
  blob: Blob;
  /** 列表用缩略图（dataURL） */
  thumb: string;
}

let seq = 0;

export function nextImageId(): string {
  seq += 1;
  return `img-${Date.now().toString(36)}-${seq.toString(36)}`;
}

export function imageKey(id: string): string {
  return `img:${id}`;
}

export function makeThumb(bitmap: ImageBitmap, size = 200): string {
  const cv = document.createElement('canvas');
  const scale = Math.max(size / bitmap.width, size / bitmap.height);
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(bitmap, 0, 0, w, h);
  return cv.toDataURL('image/webp', 0.7);
}

export async function decode(blob: Blob): Promise<ImageBitmap> {
  try {
    // 尊重 EXIF 方向
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return await createImageBitmap(blob);
  }
}

export async function fromBlob(blob: Blob, name: string, id = nextImageId()): Promise<SourceImage> {
  const bitmap = await decode(blob);
  return {
    id,
    name,
    width: bitmap.width,
    height: bitmap.height,
    bitmap,
    blob,
    thumb: makeThumb(bitmap),
  };
}

export async function fromFile(file: File): Promise<SourceImage> {
  return fromBlob(file, file.name.replace(/\.[^.]+$/, '') || '图片');
}

export async function fromCanvas(cv: HTMLCanvasElement, name: string, id = nextImageId()): Promise<SourceImage> {
  const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/webp', 0.92));
  if (!blob) throw new Error('示例图编码失败');
  return fromBlob(blob, name, id);
}

export function prettySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
