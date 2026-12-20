import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Camera,
  Upload,
  RotateCcw,
  Link2,
  CheckCircle2,
  AlertTriangle,
  Shield,
  Image as ImageIcon,
  Loader2,
  Crop,
  Focus,
} from 'lucide-react';
import {
  DEFAULT_LANDING_MEDIA,
  LANDING_MEDIA_SLOTS,
  LandingMediaOverrides,
  LandingMediaSlotKey,
  ResolvedLandingMedia,
  fetchLandingMediaConfig,
  saveLandingMediaConfig,
} from '../../services/landingMedia.ts';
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

interface LandingPhotoEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin: boolean;
  adminName?: string;
  initialSlot?: LandingMediaSlotKey;
  onGoToAdminLogin?: () => void;
  onSaved?: (resolved: ResolvedLandingMedia) => void;
}

export const LandingPhotoEditorModal: React.FC<LandingPhotoEditorModalProps> = ({
  isOpen,
  onClose,
  isAdmin,
  adminName,
  initialSlot = 'heroPhoto',
  onGoToAdminLogin,
  onSaved,
}) => {
  const [activeSlotKey, setActiveSlotKey] = useState<LandingMediaSlotKey>(initialSlot);
  const [draftOverrides, setDraftOverrides] = useState<LandingMediaOverrides>({});
  const [urlInput, setUrlInput] = useState('');
  const [isLoadingInitial, setIsLoadingInitial] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Interactive crop & position studio state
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
        fetchLandingMediaConfig(true)
          .then((resolved) => {
            setDraftOverrides({ ...resolved.overrides });
            const currentCustom = resolved.overrides[initialSlot] || '';
            setUrlInput(currentCustom.startsWith('http') ? currentCustom : '');
          })
          .finally(() => setIsLoadingInitial(false));
      }
    }
  }, [isOpen, initialSlot, isAdmin]);

  if (!isOpen) return null;

  const activeSlot =
    LANDING_MEDIA_SLOTS.find((s) => s.key === activeSlotKey) || LANDING_MEDIA_SLOTS[0];
  const activeCustomValue = (draftOverrides[activeSlot.key] || '').trim();
  const activePreviewUrl = activeCustomValue || DEFAULT_LANDING_MEDIA[activeSlot.key];
  const activePosition: PhotoPositionPreset = normalizePhotoPosition(
    draftOverrides[activeSlot.posKey],
    activeSlot.defaultPosition
  );

  const totalUsedChars = LANDING_MEDIA_SLOTS.reduce(
    (sum, s) => sum + ((draftOverrides[s.key] || '').trim().length),
    0
  );
  const maxTotalChars = 860_000;
  const usagePct = Math.min(100, Math.round((totalUsedChars / maxTotalChars) * 100));

  const handleSelectSlot = (slotKey: LandingMediaSlotKey) => {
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

  const handleSelectPosition = (pos: PhotoPositionPreset) => {
    setErrorMsg(null);
    setDraftOverrides((prev) => ({
      ...prev,
      [activeSlot.posKey]: pos,
    }));
    const label = PHOTO_POSITION_PRESETS.find((p) => p.value === pos)?.label || pos;
    setSuccessMsg(
      `Posisi fokus "${activeSlot.label}" diatur ke ${label}. Klik Simpan Perubahan Foto untuk menerapkan.`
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
    }));
    setSuccessMsg(
      `URL untuk "${activeSlot.label}" diterapkan pada pratinjau. Anda dapat langsung mengatur posisinya atau klik Simpan.`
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
      return next;
    });
    setUrlInput('');
    setSuccessMsg(`Slot "${activeSlot.label}" dikembalikan ke foto & posisi bawaan akademi.`);
  };

  const handleSaveAll = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSaving(true);
    try {
      const resolved = await saveLandingMediaConfig(draftOverrides, adminName || 'Administrator');
      onSaved?.(resolved);
      setSuccessMsg('Semua foto & posisi halaman awal berhasil disimpan & disinkronkan!');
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
      aria-label="Editor Foto Halaman Awal Castindo"
    >
      <div className="bg-white rounded-3xl border border-[#DCE4EE] shadow-2xl w-full max-w-4xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0F2744] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1D4E89] text-white flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-base sm:text-lg text-white truncate">
                Kelola, Crop &amp; Atur Posisi Foto Beranda
              </h2>
              <p className="text-xs text-[#BCE0F0] truncate">
                Ganti foto, potong (crop &amp; zoom), dan atur posisi fokus tampilan secara persisten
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

        {/* Non-Admin Gate */}
        {!isAdmin ? (
          <div className="p-6 sm:p-8 space-y-5 text-center max-w-lg mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#EEF4FB] text-[#1D4E89] mx-auto flex items-center justify-center">
              <Shield className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-xl font-extrabold text-[#0F2744]">
                Masuk sebagai Administrator untuk Mengedit Foto
              </h3>
              <p className="text-xs sm:text-sm text-[#475D78] leading-relaxed">
                Demi keamanan identitas visual akademi, penggantian, pemotongan (crop), dan pengaturan posisi foto halaman utama hanya dapat dilakukan oleh akun <strong>Administrator Resmi</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-full bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#DCE4EE] text-xs font-bold transition-colors cursor-pointer"
              >
                Kembali ke Beranda
              </button>
              {onGoToAdminLogin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToAdminLogin();
                  }}
                  className="px-6 py-2.5 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-2"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Masuk sebagai Administrator</span>
                </button>
              )}
            </div>
          </div>
        ) : (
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
                <span className="text-xs font-semibold">Memuat konfigurasi foto dari server...</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Slot Selector List */}
                <div className="lg:col-span-5 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#475D78] px-1">
                    Pilih Posisi Foto ({LANDING_MEDIA_SLOTS.length} Slot)
                  </p>
                  <div className="space-y-2">
                    {LANDING_MEDIA_SLOTS.map((slot) => {
                      const isSelected = slot.key === activeSlot.key;
                      const hasCustom = Boolean((draftOverrides[slot.key] || '').trim());
                      const thumbUrl =
                        (draftOverrides[slot.key] || '').trim() || DEFAULT_LANDING_MEDIA[slot.key];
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
                          }`}
                        >
                          <img
                            src={thumbUrl}
                            alt={slot.label}
                            referrerPolicy="no-referrer"
                            className={`w-14 h-11 rounded-xl object-cover ${PHOTO_POSITION_CLASS_MAP[slotPos]} shrink-0 border border-[#DCE4EE]`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-xs text-[#0F2744] truncate">
                                {slot.label}
                              </span>
                              <span
                                className={`text-[10px] font-bold shrink-0 ${
                                  hasCustom ? 'text-[#1D4E89]' : 'text-[#475D78]'
                                }`}
                              >
                                {hasCustom ? 'Kustom' : 'Bawaan'}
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

                  {/* Storage Quota Summary */}
                  <div className="mt-4 p-3.5 rounded-2xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#0F2744]">
                      <span>Kapasitas Foto Kustom</span>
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
                    <p className="text-[10px] text-[#475D78]">
                      Foto hasil crop otomatis dikompresi agar cepat dimuat di HP &amp; hemat kuota server.
                    </p>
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
                    <div className="flex items-center gap-2">
                      {!isCroppingMode && (
                        <button
                          type="button"
                          onClick={handleOpenCropCurrent}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0F2744] hover:bg-[#1C3D63] text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                        >
                          <Crop className="w-3 h-3 text-[#1D4E89]" />
                          <span>Crop &amp; Zoom</span>
                        </button>
                      )}
                      {(activeCustomValue || activePosition !== activeSlot.defaultPosition) && (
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
                      {/* Preview Canvas */}
                      <div className="relative rounded-2xl overflow-hidden bg-[#0F2744] aspect-video border border-[#DCE4EE]">
                        <img
                          src={activePreviewUrl}
                          alt={activeSlot.label}
                          referrerPolicy="no-referrer"
                          className={`w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[activePosition]}`}
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.src !== DEFAULT_LANDING_MEDIA[activeSlot.key]) {
                              target.src = DEFAULT_LANDING_MEDIA[activeSlot.key];
                            }
                          }}
                        />
                        <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-[#0F2744]/85 text-white text-[11px] font-semibold backdrop-blur-xs">
                          {activeCustomValue ? 'Foto Kustom' : 'Foto Bawaan'} · Fokus:{' '}
                          {PHOTO_POSITION_PRESETS.find((p) => p.value === activePosition)?.label ||
                            'Tengah'}
                        </div>
                      </div>

                      {/* 9-Point Focal Position Selector */}
                      <div className="p-3.5 rounded-2xl bg-white border border-[#DCE4EE] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0F2744] flex items-center gap-1.5">
                            <Focus className="w-3.5 h-3.5 text-[#1D4E89]" />
                            <span>Atur Posisi Fokus Foto</span>
                          </span>
                          <span className="text-[11px] font-semibold text-[#475D78]">
                            Menjaga area wajah atau bola tidak terpotong di layar HP &amp; desktop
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
                                    ? 'bg-[#0F2744] text-white border-[#0F2744]'
                                    : 'bg-[#F5F7FA] hover:bg-[#EEF4FB] text-[#0F2744] border-[#DCE4EE]'
                                }`}
                                title={`Posisi ${preset.label}`}
                              >
                                <span>{preset.shortLabel}</span>
                                <span className="truncate">{preset.label.split(' ').pop()}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Upload from Device (Opens Cropper automatically) */}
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
                          className="w-full py-3 px-4 rounded-xl bg-[#1D4E89] hover:bg-[#1C6483] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {isReadingFile ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Membuka Foto...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-4 h-4" />
                              <span>Unggah Foto Baru &amp; Crop (JPG / PNG / WebP)</span>
                            </>
                          )}
                        </button>

                        {/* Optional HTTPS URL */}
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
                              placeholder="https://contoh-domain.com/foto-akademi.jpg"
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
                <span>Perubahan foto, crop &amp; posisi langsung tampil di halaman awal semua pengunjung.</span>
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
                  className="px-6 py-2.5 rounded-full bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  title={isCroppingMode ? 'Klik Terapkan Hasil Crop terlebih dahulu' : 'Simpan semua perubahan'}
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Simpan Perubahan Foto</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
