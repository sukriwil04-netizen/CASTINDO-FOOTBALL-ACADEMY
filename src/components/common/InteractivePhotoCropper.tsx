import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Move,
  Check,
  Loader2,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Crosshair,
} from 'lucide-react';
import {
  CompressedImageResult,
  CropTransformParams,
  computeCoverMetrics,
  exportCroppedImageToDataUrl,
  loadImageElement,
  renderCroppedFrameToContext,
} from '../../utils/imageUtils.ts';
import { formatUserErrorMessage } from '../../utils/errorFormatter.ts';

interface InteractivePhotoCropperProps {
  sourceUrl: string;
  aspectRatio: number;
  maxWidth: number;
  maxHeight: number;
  maxDataUrlLength: number;
  originalSize?: number;
  applyLabel?: string;
  onApply: (result: CompressedImageResult) => void;
  onCancel?: () => void;
}

export const InteractivePhotoCropper: React.FC<InteractivePhotoCropperProps> = ({
  sourceUrl,
  aspectRatio,
  maxWidth,
  maxHeight,
  maxDataUrlLength,
  originalSize,
  applyLabel = 'Terapkan Crop & Posisi',
  onApply,
  onCancel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(0);
  const [isLoadingImg, setIsLoadingImg] = useState(true);
  const [corsBlocked, setCorsBlocked] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasWidth = 720;
  const canvasHeight = Math.max(240, Math.round(canvasWidth / aspectRatio));

  const aspectContainerClass =
    Math.abs(aspectRatio - 16 / 9) < 0.06
      ? 'aspect-video'
      : Math.abs(aspectRatio - 1) < 0.06
      ? 'aspect-square max-w-[340px] mx-auto'
      : 'aspect-[4/3] max-w-[480px] mx-auto';

  const drawPreview = useCallback(() => {
    const canvas = canvasRef.current;
    const img = loadedImgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const params: CropTransformParams = {
      zoom,
      panX,
      panY,
      rotationDeg,
    };
    renderCroppedFrameToContext(ctx, canvas.width, canvas.height, img, params);
  }, [zoom, panX, panY, rotationDeg]);

  useEffect(() => {
    let active = true;
    setIsLoadingImg(true);
    setErrorMsg(null);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setRotationDeg(0);
    loadedImgRef.current = null;

    loadImageElement(sourceUrl)
      .then(({ img, corsBlocked: blocked }) => {
        if (!active) return;
        loadedImgRef.current = img;
        setCorsBlocked(blocked);
        setIsLoadingImg(false);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(formatUserErrorMessage(err, 'Gagal memuat foto untuk dicrop.'));
        setIsLoadingImg(false);
      });

    return () => {
      active = false;
    };
  }, [sourceUrl]);

  useEffect(() => {
    if (!isLoadingImg && loadedImgRef.current) {
      drawPreview();
    }
  }, [isLoadingImg, drawPreview]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!loadedImgRef.current || isLoadingImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: panX,
      startPanY: panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    const canvas = canvasRef.current;
    const img = loadedImgRef.current;
    if (!drag.active || !canvas || !img) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const metrics = computeCoverMetrics(
      img.naturalWidth || img.width || 1,
      img.naturalHeight || img.height || 1,
      rotationDeg,
      canvas.width,
      canvas.height,
      zoom
    );

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    const screenSlackX = (metrics.slackX / canvas.width) * rect.width;
    const screenSlackY = (metrics.slackY / canvas.height) * rect.height;

    if (screenSlackX > 1) {
      const nextX = drag.startPanX - dx / screenSlackX;
      setPanX(Math.max(-1, Math.min(1, nextX)));
    }
    if (screenSlackY > 1) {
      const nextY = drag.startPanY - dy / screenSlackY;
      setPanY(Math.max(-1, Math.min(1, nextY)));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.pointerId === e.pointerId) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    }
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
  };

  const nudgePan = (dx: number, dy: number) => {
    setPanX((prev) => Math.max(-1, Math.min(1, prev + dx)));
    setPanY((prev) => Math.max(-1, Math.min(1, prev + dy)));
  };

  const handleRotate = () => {
    setRotationDeg((prev) => (((prev + 90) % 360) as 0 | 90 | 180 | 270));
    setPanX(0);
    setPanY(0);
  };

  const handleResetTransform = () => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setRotationDeg(0);
    setErrorMsg(null);
  };

  const handleApplyCrop = async () => {
    const img = loadedImgRef.current;
    if (!img) return;

    setErrorMsg(null);
    setIsExporting(true);
    try {
      const result = await exportCroppedImageToDataUrl(img, {
        aspectRatio,
        params: { zoom, panX, panY, rotationDeg },
        maxWidth,
        maxHeight,
        maxDataUrlLength,
        originalSize,
      });
      onApply(result);
    } catch (err: any) {
      setErrorMsg(formatUserErrorMessage(err, 'Gagal memotong foto.'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Hint strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475D78]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F2744]">
          <Move className="w-3.5 h-3.5 text-[#1D4E89]" />
          <span>Geser foto di dalam bingkai untuk mengatur posisi &amp; gunakan zoom untuk memotong</span>
        </span>
        <span className="font-mono text-[11px] font-bold text-[#1D4E89] cfa-tabular">
          Zoom {Math.round(zoom * 100)}%
        </span>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[11px] font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {corsBlocked && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Foto dari URL eksternal mungkin dibatasi untuk export crop langsung oleh server asal. Jika gagal menyimpan, unggah file foto langsung dari perangkat Anda.
          </span>
        </div>
      )}

      {/* Interactive Crop Canvas Viewport */}
      <div
        className={`relative w-full rounded-2xl overflow-hidden bg-[#0F2744] border-2 border-[#1D4E89] shadow-inner ${aspectContainerClass}`}
      >
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full block touch-none select-none cursor-grab active:cursor-grabbing"
        />

        {/* Rule-of-Thirds Architectural Framing Guides */}
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
          <div className="border-r border-b border-white/25" />
          <div className="border-r border-b border-white/25" />
          <div className="border-b border-white/25" />
          <div className="border-r border-b border-white/25" />
          <div className="border-r border-b border-white/25" />
          <div className="border-b border-white/25" />
          <div className="border-r border-white/25" />
          <div className="border-r border-white/25" />
          <div />
        </div>

        {isLoadingImg && (
          <div className="absolute inset-0 bg-[#0F2744]/80 flex flex-col items-center justify-center gap-2 text-white text-xs font-semibold">
            <Loader2 className="w-6 h-6 animate-spin text-[#1D4E89]" />
            <span>Memuat area pemotongan...</span>
          </div>
        )}
      </div>

      {/* Zoom, Position Nudge, Rotate & Reset Controls */}
      <div className="bg-white rounded-2xl border border-[#DCE4EE] p-3.5 space-y-3">
        {/* Zoom Row */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
            disabled={isLoadingImg || zoom <= 1}
            className="w-8 h-8 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
            title="Perkecil (Zoom Out)"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            disabled={isLoadingImg}
            aria-label="Perbesar atau perkecil foto"
            className="flex-1 accent-[#1D4E89] cursor-pointer"
          />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
            disabled={isLoadingImg || zoom >= 3}
            className="w-8 h-8 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
            title="Perbesar (Zoom In)"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* Fine Position Nudge & Rotate Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#F0F4F8]">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#475D78] mr-1">
              Geser:
            </span>
            <button
              type="button"
              onClick={() => nudgePan(-0.2, 0)}
              disabled={isLoadingImg}
              className="w-7 h-7 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] flex items-center justify-center cursor-pointer"
              title="Geser Kiri"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => nudgePan(0, -0.2)}
              disabled={isLoadingImg}
              className="w-7 h-7 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] flex items-center justify-center cursor-pointer"
              title="Geser Atas"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPanX(0);
                setPanY(0);
              }}
              disabled={isLoadingImg}
              className="px-2 h-7 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
              title="Pusatkan Posisi Foto"
            >
              <Crosshair className="w-3 h-3 text-[#1D4E89]" />
              <span>Tengah</span>
            </button>
            <button
              type="button"
              onClick={() => nudgePan(0, 0.2)}
              disabled={isLoadingImg}
              className="w-7 h-7 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] flex items-center justify-center cursor-pointer"
              title="Geser Bawah"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => nudgePan(0.2, 0)}
              disabled={isLoadingImg}
              className="w-7 h-7 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] flex items-center justify-center cursor-pointer"
              title="Geser Kanan"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRotate}
              disabled={isLoadingImg}
              className="px-2.5 h-7 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5 text-[#1D4E89]" />
              <span>Putar 90°</span>
            </button>
            <button
              type="button"
              onClick={handleResetTransform}
              disabled={isLoadingImg}
              className="px-2.5 h-7 rounded-lg bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#475D78] border border-[#DCE4EE] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isExporting}
            className="px-4 py-2 rounded-full bg-white hover:bg-[#F5F7FA] text-[#0F2744] border border-[#DCE4EE] text-xs font-bold transition-colors cursor-pointer"
          >
            Batal
          </button>
        )}
        <button
          type="button"
          onClick={handleApplyCrop}
          disabled={isLoadingImg || isExporting}
          className="px-5 py-2 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
        >
          {isExporting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Memproses Crop...</span>
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>{applyLabel}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
