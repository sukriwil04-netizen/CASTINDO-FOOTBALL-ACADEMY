import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Image as ImageIcon,
  Upload,
  RotateCcw,
  Link2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Crop,
  Focus,
  Eye,
  EyeOff,
  Clock,
} from 'lucide-react';
import {
  DEFAULT_PORTAL_MEDIA,
  DEFAULT_PORTAL_SLIDE_INTERVAL_SEC,
  PORTAL_MEDIA_SLOTS,
  PortalMediaOverrides,
  PortalMediaSlotKey,
  ResolvedPortalMedia,
  fetchPortalMediaConfig,
  normalizeSlideIntervalSec,
  savePortalMediaConfig,
} from '../../services/portalMedia.ts';
import {
  PHOTO_POSITION_CLASS_MAP,
  PHOTO_POSITION_PRESETS,
  PhotoPositionPreset,
  formatFileSize,
  normalizePhotoPosition,
  readFileAsDataUrl,
  validateCustomImageUrl,
} from '../../utils/imageUtils.ts';
import { formatUserErrorMessage } from '../../utils/errorFormatter.ts';
import { InteractivePhotoCropper } from '../common/InteractivePhotoCropper.tsx';

interface PortalPhotoEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  adminName?: string;
  initialSlot?: PortalMediaSlotKey;
  onSaved?: (resolved: ResolvedPortalMedia) => void;
}

const SLIDE_INTERVAL_OPTIONS = [4, 6, 8, 12];

export const PortalPhotoEditorModal: React.FC<PortalPhotoEditorModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  adminName,
  initialSlot = 'photo1',
  onSaved,
}) => {
  const [activeSlotKey, setActiveSlotKey] = useState<PortalMediaSlotKey>(initialSlot);
  const [draftOverrides, setDraftOverrides] = useState<PortalMediaOverrides>({});
  const [urlInput, setUrlInput] = useState('');
  const [isLoadingInitial, setIsLoadingInitial] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [isCroppingMode, setIsCroppingMode] = useState(false);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropOriginalSize, setCropOriginalSize] = useState<number | undefined>(undefined);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveSlotKey(initialSlot);
      setErrorMsg(null);
      setSuccessMsg(null);
      setIsCroppingMode(false);
      setCropSourceUrl(null);
      setCropOriginalSize(undefined);
      if (isAdmin) {
        setIsLoadingInitial(true);
        fetchPortalMediaConfig(true)
          .then((resolved) => {
            setDraftOverrides({
              ...resolved.overrides,
              enabled1: resolved.enabled.photo1,
              enabled2: resolved.enabled.photo2,
              enabled3: resolved.enabled.photo3,
              enabled4: resolved.enabled.photo4,
              slideIntervalSec: resolved.slideIntervalSec,
            });
            const currentCustom = resolved.overrides[initialSlot] || '';
            setUrlInput(currentCustom.startsWith('http') ? currentCustom : '');
          })
          .finally(() => setIsLoadingInitial(false));
      }
    }
  }, [isOpen, initialSlot, isAdmin]);

  if (!isOpen) return null;

  const activeSlot =
    PORTAL_MEDIA_SLOTS.find((s) => s.key === activeSlotKey) || PORTAL_MEDIA_SLOTS[0];
  const activeCustomValue = (draftOverrides[activeSlot.key] || '').trim();
  const activePreviewUrl = activeCustomValue || DEFAULT_PORTAL_MEDIA[activeSlot.key];
  const activePosition: PhotoPositionPreset = normalizePhotoPosition(
    draftOverrides[activeSlot.posKey],
    activeSlot.defaultPosition
  );
  const activeEnabled =
    typeof draftOverrides[activeSlot.enabledKey] === 'boolean'
      ? Boolean(draftOverrides[activeSlot.enabledKey])
      : true;

  const activeCount = PORTAL_MEDIA_SLOTS.filter((s) =>
    typeof draftOverrides[s.enabledKey] === 'boolean'
      ? Boolean(draftOverrides[s.enabledKey])
      : true
  ).length;

  const slideIntervalSec = normalizeSlideIntervalSec(
    draftOverrides.slideIntervalSec ?? DEFAULT_PORTAL_SLIDE_INTERVAL_SEC
  );

  const totalUsedChars = PORTAL_MEDIA_SLOTS.reduce(
    (sum, s) => sum + (draftOverrides[s.key] || '').trim().length,
    0
  );
  const maxTotalChars = 860_000;
  const usagePct = Math.min(100, Math.round((totalUsedChars / maxTotalChars) * 100));

  const handleSelectSlot = (slotKey: PortalMediaSlotKey) => {
    setActiveSlotKey(slotKey);
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsCroppingMode(false);
    setCropSourceUrl(null);
    setCropOriginalSize(undefined);
    const val = (draftOverrides[slotKey] || '').trim();
    setUrlInput(val.startsWith('http') ? val : '');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsReadingFile(true);
    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      setCropSourceUrl(rawDataUrl);
      setCropOriginalSize(file.size);
      setIsCroppingMode(true);
    } catch (err: any) {
      setErrorMsg(formatUserErrorMessage(err));
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleOpenCropCurrent = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setCropSourceUrl(activePreviewUrl);
    setCropOriginalSize(undefined);
    setIsCroppingMode(true);
  };

  const handleToggleSlotEnabled = () => {
    setErrorMsg(null);
    const nextState = !activeEnabled;
    setDraftOverrides((prev) => ({
      ...prev,
      [activeSlot.enabledKey]: nextState,
    }));
    setSuccessMsg(
      nextState
        ? `"${activeSlot.label}" diaktifkan untuk ditampilkan di background portal.`
        : `"${activeSlot.label}" disembunyikan dari slideshow background portal.`
    );
  };

  const handleOnlyUseThisSlide = () => {
    setErrorMsg(null);
    setDraftOverrides((prev) => ({
      ...prev,
      enabled1: activeSlot.key === 'photo1',
      enabled2: activeSlot.key === 'photo2',
      enabled3: activeSlot.key === 'photo3',
      enabled4: activeSlot.key === 'photo4',
    }));
    setSuccessMsg(
      `Hanya "${activeSlot.label}" yang diaktifkan sebagai foto tunggal background portal. Klik Simpan Perubahan untuk menerapkan.`
    );
  };

  const handleSelectPosition = (pos: PhotoPositionPreset) => {
    setErrorMsg(null);
    setDraftOverrides((prev) => ({
      ...prev,
      [activeSlot.posKey]: pos,
    }));
    const label = PHOTO_POSITION_PRESETS.find((p) => p.value === pos)?.label || pos;
    setSuccessMsg(
      `Posisi fokus "${activeSlot.label}" diatur ke ${label}. Klik Simpan Perubahan untuk menerapkan.`
    );
  };

  const handleApplyUrl = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setErrorMsg('Masukkan URL foto yang diawali https:// terlebih dahulu.');
      return;
    }
    if (!trimmed.startsWith('https://')) {
      setErrorMsg('URL foto publik wajib menggunakan protokol aman https://.');
      return;
    }

    const validation = validateCustomImageUrl(trimmed, activeSlot.maxDataUrlChars);
    if (!validation.valid) {
      setErrorMsg(validation.reason || 'URL foto tidak valid.');
      return;
    }

    setDraftOverrides((prev) => ({
      ...prev,
      [activeSlot.key]: validation.normalized,
      [activeSlot.enabledKey]: true,
    }));
    setSuccessMsg(
      `URL untuk "${activeSlot.label}" diterapkan pada pratinjau. Klik Simpan Perubahan untuk memublikasikan.`
    );
  };

  const handleResetSlot = () => {
    setErrorMsg(null);
    setIsCroppingMode(false);
    setCropSourceUrl(null);
    setDraftOverrides((prev) => {
      const next = { ...prev };
      delete next[activeSlot.key];
      delete next[activeSlot.posKey];
      next[activeSlot.enabledKey] = true;
      return next;
    });
    setUrlInput('');
    setSuccessMsg(`Slot "${activeSlot.label}" dikembalikan ke foto bawaan akademi.`);
  };

  const handleSaveAll = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      const resolved = await savePortalMediaConfig(draftOverrides, adminName || 'Administrator');
      onSaved?.(resolved);
      setSuccessMsg('Foto background portal login berhasil disimpan & disinkronkan!');
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(formatUserErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F2744]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Editor Foto Background Portal Login"
    >
      <div className="bg-white rounded-3xl border border-[#DCE4EE] shadow-2xl w-full max-w-4xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-950 text-white flex items-center justify-between gap-4 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1D4E89] text-white flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-base sm:text-lg text-white truncate">
                Kelola Foto Background Portal Login
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Atur 1 hingga 4 foto latar halaman Masuk ke Portal CFA (crop, posisi fokus &amp; pergantian slide)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[84vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#1D4E89] shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {isLoadingInitial ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#475D78]">
              <Loader2 className="w-6 h-6 animate-spin text-[#1D4E89]" />
              <span className="text-xs font-semibold">Memuat konfigurasi background portal...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Slide List */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#475D78]">
                    Daftar Foto Portal ({activeCount}/4 Aktif)
                  </p>
                </div>

                <div className="space-y-2">
                  {PORTAL_MEDIA_SLOTS.map((slot) => {
                    const isSelected = slot.key === activeSlot.key;
                    const hasCustom = Boolean((draftOverrides[slot.key] || '').trim());
                    const isSlotEnabled =
                      typeof draftOverrides[slot.enabledKey] === 'boolean'
                        ? Boolean(draftOverrides[slot.enabledKey])
                        : true;
                    const thumbUrl =
                      (draftOverrides[slot.key] || '').trim() || DEFAULT_PORTAL_MEDIA[slot.key];
                    const slotPos = normalizePhotoPosition(
                      draftOverrides[slot.posKey],
                      slot.defaultPosition
                    );

                    return (
                      <button
                        key={slot.key}
                        type="button"
                        onClick={() => handleSelectSlot(slot.key)}
                        className={`w-full p-2.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#EEF4FB] border-[#1D4E89] ring-2 ring-[#1D4E89]/20'
                            : 'bg-[#F5F7FA] hover:bg-white border-[#DCE4EE]'
                        } ${!isSlotEnabled ? 'opacity-65' : ''}`}
                      >
                        <img
                          src={thumbUrl}
                          alt={slot.label}
                          referrerPolicy="no-referrer"
                          className={`w-14 h-10 rounded-xl object-cover ${PHOTO_POSITION_CLASS_MAP[slotPos]} shrink-0 border border-[#DCE4EE]`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs text-[#0F2744] truncate">
                              {slot.label}
                            </span>
                            <span
                              className={`text-[10px] font-bold shrink-0 ${
                                !isSlotEnabled
                                  ? 'text-slate-400'
                                  : hasCustom
                                  ? 'text-[#1D4E89]'
                                  : 'text-[#475D78]'
                              }`}
                            >
                              {!isSlotEnabled ? 'Nonaktif' : hasCustom ? 'Kustom' : 'Bawaan'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#475D78] truncate mt-0.5">
                            {slot.sectionLabel}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Slideshow Speed Controls */}
                <div className="p-3.5 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#0F2744]">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#1D4E89]" />
                      <span>Kecepatan Ganti Slide</span>
                    </span>
                    <span className="text-[#1D4E89]">{slideIntervalSec} detik</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SLIDE_INTERVAL_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          setDraftOverrides((prev) => ({
                            ...prev,
                            slideIntervalSec: sec,
                          }))
                        }
                        className={`py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                          slideIntervalSec === sec
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-[#EEF4FB] text-[#0F2744] border-[#DCE4EE]'
                        }`}
                      >
                        {sec}d
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-[#475D78]">
                    Jika lebih dari 1 foto aktif, background portal berganti otomatis dengan transisi halus.
                  </p>
                </div>

                {/* Storage Quota */}
                <div className="p-3.5 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#0F2744]">
                    <span>Kapasitas Foto Background Portal</span>
                    <span className="cfa-tabular text-[#1D4E89]">{usagePct}% terpakai</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#DCE4EE] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        usagePct > 85 ? 'bg-[#1D4E89]' : 'bg-[#1D4E89]'
                      }`}
                      style={{ width: `${usagePct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Right Active Slot Editor */}
              <div className="lg:col-span-7 bg-[#F5F7FA] rounded-2xl border border-[#DCE4EE] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                      {activeSlot.sectionLabel}
                    </span>
                    <h3 className="font-display font-extrabold text-base text-[#0F2744]">
                      {activeSlot.label}
                    </h3>
                    <p className="text-[11px] text-[#475D78]">{activeSlot.aspectHint}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleSlotEnabled}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer shrink-0 ${
                        activeEnabled
                          ? 'bg-[#EEF4FB] hover:bg-[#EEF4FB] text-[#0F2744] border-[#C7D8EC]'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-300'
                      }`}
                    >
                      {activeEnabled ? (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>Aktif</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>Disembunyikan</span>
                        </>
                      )}
                    </button>

                    {!isCroppingMode && (
                      <button
                        type="button"
                        onClick={handleOpenCropCurrent}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0F2744] hover:bg-[#1C3D63] text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                      >
                        <Crop className="w-3 h-3 text-[#93C5FD]" />
                        <span>Crop &amp; Zoom</span>
                      </button>
                    )}

                    {(activeCustomValue ||
                      activePosition !== activeSlot.defaultPosition ||
                      !activeEnabled) && (
                      <button
                        type="button"
                        onClick={handleResetSlot}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                {isCroppingMode && cropSourceUrl ? (
                  <InteractivePhotoCropper
                    sourceUrl={cropSourceUrl}
                    aspectRatio={activeSlot.aspectRatio}
                    maxWidth={activeSlot.maxWidth}
                    maxHeight={activeSlot.maxHeight}
                    maxDataUrlLength={activeSlot.maxDataUrlChars - 5000}
                    originalSize={cropOriginalSize}
                    applyLabel="Terapkan Hasil Crop"
                    onApply={(compressed) => {
                      setDraftOverrides((prev) => ({
                        ...prev,
                        [activeSlot.key]: compressed.dataUrl,
                        [activeSlot.posKey]: 'center',
                        [activeSlot.enabledKey]: true,
                      }));
                      setUrlInput('');
                      setIsCroppingMode(false);
                      setCropSourceUrl(null);
                      setSuccessMsg(
                        `Foto "${activeSlot.label}" berhasil dicrop & dioptimalkan (${formatFileSize(compressed.compressedSize)}). Klik Simpan untuk memublikasikan.`
                      );
                    }}
                    onCancel={() => {
                      setIsCroppingMode(false);
                      setCropSourceUrl(null);
                    }}
                  />
                ) : (
                  <>
                    {/* Live Portal Background Preview with miniature login card overlay */}
                    <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video border border-[#DCE4EE]">
                      <img
                        src={activePreviewUrl}
                        alt={activeSlot.label}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[activePosition]} ${
                          activeEnabled ? 'opacity-100' : 'opacity-30 grayscale'
                        }`}
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (target.src !== DEFAULT_PORTAL_MEDIA[activeSlot.key]) {
                            target.src = DEFAULT_PORTAL_MEDIA[activeSlot.key];
                          }
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/65 via-slate-950/45 to-slate-950/85 pointer-events-none flex flex-col items-center justify-center p-4">
                        <div className="w-28 sm:w-36 rounded-xl bg-slate-900/90 border border-slate-700/80 p-2.5 shadow-xl text-center space-y-1.5 backdrop-blur-xs">
                          <div className="w-4 h-4 rounded-md bg-white mx-auto" />
                          <div className="h-1.5 w-16 bg-white/80 rounded-full mx-auto" />
                          <div className="h-4 w-full bg-white/95 rounded-md" />
                        </div>
                      </div>
                      <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-slate-950/85 text-white text-[11px] font-semibold backdrop-blur-xs">
                        {activeEnabled ? (activeCustomValue ? 'Foto Kustom' : 'Foto Bawaan') : 'Nonaktif'} · Fokus:{' '}
                        {PHOTO_POSITION_PRESETS.find((p) => p.value === activePosition)?.label || 'Tengah'}
                      </div>
                      {activeCount > 1 && activeEnabled && (
                        <button
                          type="button"
                          onClick={handleOnlyUseThisSlide}
                          className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-white/90 hover:bg-white text-slate-900 text-[10px] font-bold shadow-sm transition-colors cursor-pointer"
                        >
                          Jadikan 1 Foto Tunggal
                        </button>
                      )}
                    </div>

                    {/* 9-Point Focal Position Selector */}
                    <div className="p-3.5 rounded-2xl bg-white border border-[#DCE4EE] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F2744] flex items-center gap-1.5">
                          <Focus className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>Atur Posisi Fokus Foto</span>
                        </span>
                        <span className="text-[11px] font-semibold text-[#475D78]">
                          Menyesuaikan titik fokus di layar HP, tablet &amp; desktop
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 max-w-xs">
                        {PHOTO_POSITION_PRESETS.map((preset) => {
                          const selected = preset.value === activePosition;
                          return (
                            <button
                              key={preset.value}
                              type="button"
                              onClick={() => handleSelectPosition(preset.value)}
                              className={`px-2 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                                selected
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border-[#DCE4EE]'
                              }`}
                            >
                              <span>{preset.shortLabel}</span>
                              <span className="truncate">{preset.label.split(' ').pop()}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Upload + URL */}
                    <div className="space-y-3 pt-1">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isReadingFile || isSaving}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-3 px-4 rounded-xl bg-[#1D4E89] hover:bg-[#0F2744] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isReadingFile ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Membuka Foto...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-4 h-4" />
                            <span>Unggah Foto Background Baru &amp; Crop (JPG / PNG / WebP)</span>
                          </>
                        )}
                      </button>

                      <div className="pt-2 border-t border-[#DCE4EE]">
                        <label className="text-[11px] font-bold text-[#0F2744] flex items-center gap-1.5 mb-1.5">
                          <Link2 className="w-3.5 h-3.5 text-[#1D4E89]" />
                          <span>Atau Gunakan URL Foto Publik (HTTPS)</span>
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="url"
                            value={urlInput}
                            onChange={(e) => setUrlInput(e.target.value)}
                            placeholder="https://contoh-domain.com/foto-portal.jpg"
                            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-[#DCE4EE] text-xs text-[#0F2744] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
                          />
                          <button
                            type="button"
                            onClick={handleApplyUrl}
                            className="px-4 py-2 rounded-xl bg-white hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] text-xs font-bold transition-colors cursor-pointer shrink-0"
                          >
                            Terapkan
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Footer Save Bar */}
          <div className="pt-4 border-t border-[#DCE4EE] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] text-[#475D78]">
              <ImageIcon className="w-4 h-4 text-[#1D4E89] shrink-0" />
              <span>
                Perubahan langsung tampil pada background halaman Masuk ke Portal CFA untuk semua perangkat.
              </span>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-full bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] text-xs font-bold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSaving || isLoadingInitial || isReadingFile || isCroppingMode}
                onClick={handleSaveAll}
                className="px-6 py-2.5 rounded-full bg-[#1D4E89] hover:bg-[#1D4E89] text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Simpan Background Portal</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
