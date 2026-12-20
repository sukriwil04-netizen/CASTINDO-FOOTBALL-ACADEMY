/**
 * Image processing and compression utility for CASTINDO FOOTBALL ACADEMY
 * Supports high-resolution photos up to 10MB with automated client-side canvas compression.
 */

export const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
export const MAX_PHOTO_SIZE_LABEL = '10MB';
export const MAX_FIRESTORE_PHOTO_CHARS = 300_000;
export const DEFAULT_MAX_DATA_URL_LENGTH = 250_000;

export interface CompressedImageResult {
  dataUrl: string;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateCustomImageUrl(
  rawUrl: string,
  maxDataUrlLength = MAX_FIRESTORE_PHOTO_CHARS
): { valid: boolean; normalized: string; reason?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }

  // Allow relative academy static assets (e.g., /logo.png)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    if (trimmed.length > 1000) {
      return { valid: false, normalized: trimmed, reason: 'Path gambar terlalu panjang.' };
    }
    return { valid: true, normalized: trimmed };
  }

  // Allow safe base64 data:image/* URIs bounded cleanly for Firestore rules
  if (/^data:/i.test(trimmed)) {
    if (!/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
      return {
        valid: false,
        normalized: trimmed,
        reason: 'Format Data URL gambar tidak valid atau menggunakan tipe non-gambar.',
      };
    }
    if (trimmed.length > maxDataUrlLength) {
      return {
        valid: false,
        normalized: trimmed,
        reason: 'Ukuran data foto melebihi batas maksimal penyimpanan (300 KB). Silakan unggah ulang agar terkompresi otomatis.',
      };
    }
    return { valid: true, normalized: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        normalized: trimmed,
        reason: 'URL foto harus menggunakan protokol https:// atau http:// yang valid.',
      };
    }
    if (trimmed.length > 2000) {
      return {
        valid: false,
        normalized: trimmed,
        reason: 'URL foto terlalu panjang (maksimal 2.000 karakter).',
      };
    }
    return { valid: true, normalized: trimmed };
  } catch {
    return {
      valid: false,
      normalized: trimmed,
      reason: 'Format URL foto tidak valid. Pastikan diawali https:// atau http://.',
    };
  }
}

export function isSafeImageUrl(url: string, maxDataUrlLength = MAX_FIRESTORE_PHOTO_CHARS): boolean {
  return validateCustomImageUrl(url, maxDataUrlLength).valid;
}

/**
 * Resizes and compresses an image file in the browser using HTML5 Canvas.
 * Iteratively adapts quality and dimensions so the resulting Data URL
 * always respects Firestore document/rule size limits (<= 250,000 chars by default).
 */
export async function processAndCompressImage(
  file: File,
  options: {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    maxSizeBytes?: number;
    maxDataUrlLength?: number;
  } = {}
): Promise<CompressedImageResult> {
  const {
    maxWidth = 1000,
    maxHeight = 1000,
    quality = 0.85,
    maxSizeBytes = MAX_PHOTO_SIZE_BYTES,
    maxDataUrlLength = DEFAULT_MAX_DATA_URL_LENGTH,
  } = options;

  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih bukan berkas gambar yang valid.');
  }

  if (file.size > maxSizeBytes) {
    throw new Error(
      `Ukuran file foto (${formatFileSize(file.size)}) melebihi batas maksimal ${MAX_PHOTO_SIZE_LABEL}. Silakan pilih foto dengan ukuran di bawah ${MAX_PHOTO_SIZE_LABEL}.`
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error('Gagal membaca file gambar dari perangkat Anda.'));
    };

    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) {
        reject(new Error('Gagal memuat data gambar.'));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        reject(new Error('Format file gambar tidak didukung atau berkas rusak.'));
      };

      img.onload = () => {
        try {
          let { width, height } = img;

          // Compute initial aspect ratio scaling
          if (width > maxWidth || height > maxHeight) {
            if (width > height) {
              height = Math.max(1, Math.round((height * maxWidth) / width));
              width = maxWidth;
            } else {
              width = Math.max(1, Math.round((width * maxHeight) / height));
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (dataUrl.length <= maxDataUrlLength) {
              resolve({
                dataUrl,
                originalSize: file.size,
                compressedSize: dataUrl.length,
                width: img.width,
                height: img.height,
              });
              return;
            }
            reject(
              new Error(
                'Browser tidak mendukung kompresi gambar dan ukuran foto melebihi batas database. Gunakan foto di bawah 250 KB.'
              )
            );
            return;
          }

          let targetWidth = width;
          let targetHeight = height;
          let compressedDataUrl = '';
          const qualitySteps = Array.from(
            new Set([quality, Math.min(quality, 0.72), 0.6, 0.5, 0.42])
          ).sort((a, b) => b - a);

          // Step 1: reduce JPEG quality, Step 2: step down dimensions if still over limit
          outer: for (let pass = 0; pass < 4; pass++) {
            canvas.width = targetWidth;
            canvas.height = targetHeight;
            ctx.clearRect(0, 0, targetWidth, targetHeight);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

            for (const q of qualitySteps) {
              const candidate = canvas.toDataURL('image/jpeg', q);
              compressedDataUrl = candidate;
              if (candidate.length <= maxDataUrlLength) {
                break outer;
              }
            }

            targetWidth = Math.max(280, Math.round(targetWidth * 0.78));
            targetHeight = Math.max(280, Math.round(targetHeight * 0.78));
          }

          if (!compressedDataUrl || compressedDataUrl.length > maxDataUrlLength) {
            reject(
              new Error(
                'Ukuran foto setelah kompresi masih melebihi batas penyimpanan server. Silakan pilih foto beresolusi lebih kecil.'
              )
            );
            return;
          }

          // Estimate decoded byte size of base64 JPEG
          const headerLen = 'data:image/jpeg;base64,'.length;
          const payloadLen = Math.max(0, compressedDataUrl.length - headerLen);
          const compressedBytes = Math.round((payloadLen * 3) / 4);

          resolve({
            dataUrl: compressedDataUrl,
            originalSize: file.size,
            compressedSize: compressedBytes,
            width: targetWidth,
            height: targetHeight,
          });
        } catch {
          if (dataUrl.length <= maxDataUrlLength) {
            resolve({
              dataUrl,
              originalSize: file.size,
              compressedSize: dataUrl.length,
              width: img.width,
              height: img.height,
            });
            return;
          }
          reject(
            new Error(
              'Gagal mengompresi foto dan file asli terlalu besar untuk disimpan. Gunakan foto di bawah 250 KB.'
            )
          );
        }
      };

      img.src = dataUrl;
    };

    reader.readAsDataURL(file);
  });
}

export type PhotoPositionPreset =
  | 'left-top'
  | 'top'
  | 'right-top'
  | 'left'
  | 'center'
  | 'right'
  | 'left-bottom'
  | 'bottom'
  | 'right-bottom';

export const PHOTO_POSITION_PRESETS: { value: PhotoPositionPreset; label: string; shortLabel: string }[] = [
  { value: 'left-top', label: 'Kiri Atas', shortLabel: '↖' },
  { value: 'top', label: 'Tengah Atas', shortLabel: '↑' },
  { value: 'right-top', label: 'Kanan Atas', shortLabel: '↗' },
  { value: 'left', label: 'Kiri Tengah', shortLabel: '←' },
  { value: 'center', label: 'Tengah', shortLabel: '●' },
  { value: 'right', label: 'Kanan Tengah', shortLabel: '→' },
  { value: 'left-bottom', label: 'Kiri Bawah', shortLabel: '↙' },
  { value: 'bottom', label: 'Tengah Bawah', shortLabel: '↓' },
  { value: 'right-bottom', label: 'Kanan Bawah', shortLabel: '↘' },
];

export const PHOTO_POSITION_CLASS_MAP: Record<PhotoPositionPreset, string> = {
  'left-top': 'object-left-top',
  top: 'object-top',
  'right-top': 'object-right-top',
  left: 'object-left',
  center: 'object-center',
  right: 'object-right',
  'left-bottom': 'object-left-bottom',
  bottom: 'object-bottom',
  'right-bottom': 'object-right-bottom',
};

export function normalizePhotoPosition(
  raw: string | undefined | null,
  fallback: PhotoPositionPreset = 'center'
): PhotoPositionPreset {
  if (raw && raw in PHOTO_POSITION_CLASS_MAP) {
    return raw as PhotoPositionPreset;
  }
  return fallback;
}

export interface CropTransformParams {
  zoom: number;
  panX: number; // [-1, 1]
  panY: number; // [-1, 1]
  rotationDeg: 0 | 90 | 180 | 270;
}

export interface CoverMetrics {
  rotatedWidth: number;
  rotatedHeight: number;
  coverScale: number;
  drawnWidth: number;
  drawnHeight: number;
  slackX: number;
  slackY: number;
}

export function computeCoverMetrics(
  naturalWidth: number,
  naturalHeight: number,
  rotationDeg: 0 | 90 | 180 | 270,
  frameWidth: number,
  frameHeight: number,
  zoom: number
): CoverMetrics {
  const isQuarterTurn = rotationDeg === 90 || rotationDeg === 270;
  const rotatedWidth = Math.max(1, isQuarterTurn ? naturalHeight : naturalWidth);
  const rotatedHeight = Math.max(1, isQuarterTurn ? naturalWidth : naturalHeight);
  const safeZoom = Math.max(1, Math.min(3.5, zoom));
  const coverScale = Math.max(frameWidth / rotatedWidth, frameHeight / rotatedHeight);
  const drawnWidth = rotatedWidth * coverScale * safeZoom;
  const drawnHeight = rotatedHeight * coverScale * safeZoom;
  const slackX = Math.max(0, (drawnWidth - frameWidth) / 2);
  const slackY = Math.max(0, (drawnHeight - frameHeight) / 2);

  return {
    rotatedWidth,
    rotatedHeight,
    coverScale,
    drawnWidth,
    drawnHeight,
    slackX,
    slackY,
  };
}

export function renderCroppedFrameToContext(
  ctx: CanvasRenderingContext2D,
  frameWidth: number,
  frameHeight: number,
  img: HTMLImageElement,
  params: CropTransformParams
): CoverMetrics {
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const metrics = computeCoverMetrics(
    natW,
    natH,
    params.rotationDeg,
    frameWidth,
    frameHeight,
    params.zoom
  );

  const clampedPanX = Math.max(-1, Math.min(1, params.panX));
  const clampedPanY = Math.max(-1, Math.min(1, params.panY));
  const translateX = -clampedPanX * metrics.slackX;
  const translateY = -clampedPanY * metrics.slackY;

  ctx.clearRect(0, 0, frameWidth, frameHeight);
  ctx.save();
  ctx.translate(frameWidth / 2 + translateX, frameHeight / 2 + translateY);
  ctx.rotate((params.rotationDeg * Math.PI) / 180);

  const scale = metrics.coverScale * Math.max(1, Math.min(3.5, params.zoom));
  const drawNatW = natW * scale;
  const drawNatH = natH * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -drawNatW / 2, -drawNatH / 2, drawNatW, drawNatH);
  ctx.restore();

  return metrics;
}

export function readFileAsDataUrl(
  file: File,
  maxSizeBytes = MAX_PHOTO_SIZE_BYTES
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('File yang dipilih bukan berkas gambar yang valid.'));
  }
  if (file.size > maxSizeBytes) {
    return Promise.reject(
      new Error(
        `Ukuran file foto (${formatFileSize(file.size)}) melebihi batas maksimal ${MAX_PHOTO_SIZE_LABEL}.`
      )
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar dari perangkat Anda.'));
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string' && result.startsWith('data:image/')) {
        resolve(result);
      } else {
        reject(new Error('Gagal memuat pratinjau data gambar.'));
      }
    };
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(
  src: string
): Promise<{ img: HTMLImageElement; corsBlocked: boolean }> {
  const isRemoteHttp = /^https?:\/\//i.test(src);

  const attempt = (withAnonymousCors: boolean): Promise<{ img: HTMLImageElement; corsBlocked: boolean }> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      if (withAnonymousCors) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve({ img, corsBlocked: !withAnonymousCors && isRemoteHttp });
      img.onerror = () => reject(new Error('Gagal memuat sumber gambar.'));
      img.src = src;
    });

  if (isRemoteHttp) {
    return attempt(true).catch(() => attempt(false));
  }
  return attempt(false);
}

export async function exportCroppedImageToDataUrl(
  img: HTMLImageElement,
  options: {
    aspectRatio: number;
    params: CropTransformParams;
    maxWidth?: number;
    maxHeight?: number;
    maxDataUrlLength?: number;
    originalSize?: number;
  }
): Promise<CompressedImageResult> {
  const {
    aspectRatio,
    params,
    maxWidth = 1200,
    maxHeight = 900,
    maxDataUrlLength = DEFAULT_MAX_DATA_URL_LENGTH,
    originalSize = 0,
  } = options;

  let targetWidth = maxWidth;
  let targetHeight = Math.round(targetWidth / aspectRatio);
  if (targetHeight > maxHeight) {
    targetHeight = maxHeight;
    targetWidth = Math.round(targetHeight * aspectRatio);
  }
  targetWidth = Math.max(160, targetWidth);
  targetHeight = Math.max(160, targetHeight);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan Canvas untuk memotong foto.');
  }

  const qualitySteps = [0.86, 0.74, 0.62, 0.5, 0.4];
  let outDataUrl = '';

  try {
    outer: for (let pass = 0; pass < 4; pass++) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      renderCroppedFrameToContext(ctx, targetWidth, targetHeight, img, params);

      for (const q of qualitySteps) {
        const candidate = canvas.toDataURL('image/jpeg', q);
        outDataUrl = candidate;
        if (candidate.length <= maxDataUrlLength) {
          break outer;
        }
      }

      targetWidth = Math.max(240, Math.round(targetWidth * 0.78));
      targetHeight = Math.max(180, Math.round(targetHeight * 0.78));
    }
  } catch (err: any) {
    if (err && (err.name === 'SecurityError' || /tainted|cross-origin/i.test(String(err.message)))) {
      throw new Error(
        'Sumber URL eksternal ini membatasi pemotongan langsung (CORS). Unggah file dari perangkat Anda untuk memotong foto, atau atur Posisi Fokus di bawah.'
      );
    }
    throw new Error('Gagal memproses hasil crop foto.');
  }

  if (!outDataUrl || outDataUrl.length > maxDataUrlLength) {
    throw new Error(
      'Hasil foto setelah dipotong masih melebihi batas ukuran penyimpanan server. Coba perkecil dimensi atau gunakan gambar lain.'
    );
  }

  const headerLen = 'data:image/jpeg;base64,'.length;
  const payloadLen = Math.max(0, outDataUrl.length - headerLen);
  const compressedBytes = Math.round((payloadLen * 3) / 4);

  return {
    dataUrl: outDataUrl,
    originalSize: originalSize || compressedBytes,
    compressedSize: compressedBytes,
    width: targetWidth,
    height: targetHeight,
  };
}

