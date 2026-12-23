import React, { useRef, useState } from 'react';
import { Check, Droplet, Image as ImageIcon, X } from 'lucide-react';
import type {
  CoachBoardCategory,
  CoachBoardSport,
  PitchAppearanceConfig,
  PitchType,
  Team,
  TrainingSession,
} from '../../types/database.ts';
import { formatSessionOptionLabel, resolveTeamLabel } from '../../utils/coachBoardSessionLink.ts';
import { formatIndonesianDate } from '../../utils/formatters.ts';
import {
  BOARD_STAGE_HEIGHT,
  BOARD_STAGE_WIDTH,
  buildDefaultBoardTitle,
  compressBoardBackgroundImage,
} from '../../utils/coachBoardUtils.ts';
import {
  NEW_MODAL_PITCH_LAYOUTS,
  PITCH_BACKGROUND_SWATCHES,
  PitchLineMarkings,
} from './PitchBackground.tsx';

export interface NewBoardCreationParams {
  title: string;
  sport: CoachBoardSport;
  category: CoachBoardCategory;
  teamId: string;
  sessionId?: string;
  pitchType: PitchType;
  fieldAppearance: PitchAppearanceConfig;
}

interface NewBoardModalProps {
  isOpen: boolean;
  defaultCategory: CoachBoardCategory;
  defaultTeamId: string;
  defaultSessionId?: string;
  coachScopedTeamId: string | null;
  visibleTeams: Team[];
  sessions: TrainingSession[];
  categories: CoachBoardCategory[];
  onClose: () => void;
  onCreate: (params: NewBoardCreationParams) => void;
  onError: (msg: string) => void;
}

export const NewBoardModal: React.FC<NewBoardModalProps> = ({
  isOpen,
  defaultCategory,
  defaultTeamId,
  defaultSessionId,
  coachScopedTeamId,
  visibleTeams,
  sessions,
  categories,
  onClose,
  onCreate,
  onError,
}) => {
  const [title, setTitle] = useState<string>('');
  const [sport, setSport] = useState<CoachBoardSport>('Football');
  const [category, setCategory] = useState<CoachBoardCategory>(defaultCategory);
  const [teamId, setTeamId] = useState<string>(coachScopedTeamId || defaultTeamId || 'all');
  const [sessionId, setSessionId] = useState<string>(defaultSessionId || '');
  const [pitchType, setPitchType] = useState<PitchType>('full');
  const [linesVisible, setLinesVisible] = useState<boolean>(true);
  const [fieldPattern, setFieldPattern] = useState<'mown' | 'flat'>('mown');
  const [backgroundPreset, setBackgroundPreset] =
    useState<NonNullable<PitchAppearanceConfig['backgroundPreset']>>('turf_dark');
  const [customColor, setCustomColor] = useState<string>('#1E4B19');
  const [customImageUrl, setCustomImageUrl] = useState<string>('');
  const [isUploadingBg, setIsUploadingBg] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setSessionId(defaultSessionId || '');
      if (defaultSessionId) {
        const linked = sessions.find((s) => s.id === defaultSessionId);
        if (linked && !coachScopedTeamId && linked.teamId) {
          setTeamId(linked.teamId);
        }
      }
    }
  }, [isOpen, defaultSessionId, sessions, coachScopedTeamId]);

  const sortedSessions = React.useMemo(
    () => [...sessions].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [sessions]
  );

  const selectedSession = React.useMemo(
    () => (sessionId ? sessions.find((s) => s.id === sessionId) || null : null),
    [sessions, sessionId]
  );

  if (!isOpen) return null;

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBg(true);
    try {
      const compressed = await compressBoardBackgroundImage(file);
      setCustomImageUrl(compressed);
      setBackgroundPreset('custom_image');
    } catch (err: any) {
      onError(err?.message || 'Gagal memuat gambar lapangan kustom');
    } finally {
      setIsUploadingBg(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTitle =
      title.trim() ||
      (selectedSession ? `${selectedSession.focus} (${selectedSession.date})` : buildDefaultBoardTitle(sport));
    onCreate({
      title: resolvedTitle,
      sport,
      category,
      teamId: coachScopedTeamId || teamId || selectedSession?.teamId || 'all',
      sessionId: sessionId.trim() || undefined,
      pitchType,
      fieldAppearance: {
        linesVisible,
        fieldPattern,
        backgroundPreset,
        backgroundColor: customColor,
        customImageUrl: backgroundPreset === 'custom_image' ? customImageUrl : '',
      },
    });
    setTitle('');
    setSessionId('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071426]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[660px] max-h-[94dvh] bg-[#0F2744] text-white rounded-2xl border border-[#1C3D63] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="relative px-5 py-3.5 border-b border-[#1C3D63] flex items-center justify-center shrink-0">
          <h3 className="text-sm sm:text-base font-bold tracking-tight text-white">New</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="absolute right-4 p-1.5 rounded-lg text-[#A6BED8] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {/* Title + Sport */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-[#C7DCF2] mb-1.5">Title</label>
              <input
                type="text"
                autoFocus
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={buildDefaultBoardTitle(sport)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg bg-[#071426] border border-[#1C3D63] text-white placeholder-[#7C98B6] focus:outline-hidden focus:border-[#38BDF8]"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-[#C7DCF2] mb-1.5">Sport</label>
              <select
                value={sport}
                onChange={(e) => setSport(e.target.value as CoachBoardSport)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg bg-[#071426] border border-[#1C3D63] text-white focus:outline-hidden focus:border-[#38BDF8] cursor-pointer"
              >
                <option value="Football">Football</option>
                <option value="Futsal">Futsal</option>
                <option value="Mini Soccer">Mini Soccer</option>
              </select>
            </div>
          </div>

          {/* Field Layout Selector + Custom Field Import */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-white">Field</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingBg}
                className="text-xs font-semibold text-[#7DD3FC] hover:text-white cursor-pointer disabled:opacity-50"
              >
                {isUploadingBg ? 'Memuat gambar...' : '+ Import custom sport field'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageFileChange}
                className="sr-only"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {NEW_MODAL_PITCH_LAYOUTS.map((layoutId) => {
                const isSelected = pitchType === layoutId;
                return (
                  <button
                    key={layoutId}
                    type="button"
                    onClick={() => setPitchType(layoutId)}
                    aria-label={`Pilih lapangan ${layoutId}`}
                    className={`aspect-[16/10] rounded-lg p-1.5 transition-all cursor-pointer flex items-center justify-center ${
                      isSelected
                        ? 'bg-[#163459] border-2 border-[#38BDF8] shadow-md'
                        : 'bg-[#0A1B30] border border-[#1C3D63] hover:border-[#3B74B5]'
                    }`}
                  >
                    <svg
                      viewBox={`0 0 ${BOARD_STAGE_WIDTH} ${BOARD_STAGE_HEIGHT}`}
                      className="w-full h-full"
                    >
                      <PitchLineMarkings pitchType={layoutId} lineColor="#F1F5F9" lineWidth={11} />
                    </svg>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Field Appearance */}
          <div className="space-y-3 pt-1">
            <h4 className="text-xs sm:text-sm font-bold text-white">Field appearance</h4>

            {/* Lines + Field pattern */}
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2.5 text-xs">
              <div className="flex items-center gap-3">
                <span className="text-[#A6BED8] font-medium">Lines</span>
                {(
                  [
                    { val: true, label: 'Shown' },
                    { val: false, label: 'Hidden' },
                  ] as const
                ).map((opt) => {
                  const active = linesVisible === opt.val;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setLinesVisible(opt.val)}
                      className="inline-flex items-center gap-2 text-white cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                          active ? 'border-[#38BDF8] bg-[#1D4E89]' : 'border-[#476A94] bg-transparent'
                        }`}
                      >
                        {active && <span className="w-2 h-2 rounded-full bg-white" />}
                      </span>
                      <span className={active ? 'font-semibold text-white' : 'text-[#C7DCF2]'}>
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[#A6BED8] font-medium">Field pattern</span>
                {(
                  [
                    { val: 'mown' as const, label: 'Mown' },
                    { val: 'flat' as const, label: 'Flat' },
                  ] as const
                ).map((opt) => {
                  const active = fieldPattern === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setFieldPattern(opt.val)}
                      className="inline-flex items-center gap-2 text-white cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                          active ? 'border-[#38BDF8] bg-[#1D4E89]' : 'border-[#476A94] bg-transparent'
                        }`}
                      >
                        {active && <span className="w-2 h-2 rounded-full bg-white" />}
                      </span>
                      <span className={active ? 'font-semibold text-white' : 'text-[#C7DCF2]'}>
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Background Swatches */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs text-[#A6BED8] font-medium mr-1">Background</span>

              {PITCH_BACKGROUND_SWATCHES.map((sw) => {
                const active = backgroundPreset === sw.id;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => {
                      setBackgroundPreset(sw.id);
                      setCustomColor(sw.base);
                    }}
                    title={sw.label}
                    aria-label={sw.label}
                    className={`w-9 h-9 rounded-lg overflow-hidden relative cursor-pointer transition-transform ${
                      active
                        ? 'ring-2 ring-[#38BDF8] ring-offset-2 ring-offset-[#0F2744] scale-105'
                        : 'border border-white/20 hover:border-white/50'
                    }`}
                    style={{ backgroundColor: sw.base }}
                  >
                    {fieldPattern === 'mown' && (
                      <div className="absolute inset-0 grid grid-cols-4 opacity-50">
                        <span style={{ backgroundColor: sw.stripeA }} />
                        <span style={{ backgroundColor: sw.stripeB }} />
                        <span style={{ backgroundColor: sw.stripeA }} />
                        <span style={{ backgroundColor: sw.stripeB }} />
                      </div>
                    )}
                  </button>
                );
              })}

              {/* Custom Color Swatch (Droplet) */}
              <label
                title="Pilih warna kustom"
                className={`w-9 h-9 rounded-lg bg-[#163459] hover:bg-[#1D4E89] flex items-center justify-center cursor-pointer ${
                  backgroundPreset === 'custom_color'
                    ? 'ring-2 ring-[#38BDF8] ring-offset-2 ring-offset-[#0F2744]'
                    : 'border border-[#2B5280]'
                }`}
              >
                <Droplet
                  className="w-4 h-4"
                  style={{
                    color: backgroundPreset === 'custom_color' ? customColor : '#FFFFFF',
                    fill: backgroundPreset === 'custom_color' ? customColor : '#FFFFFF',
                  }}
                />
                <input
                  type="color"
                  value={customColor}
                  onChange={(e) => {
                    setCustomColor(e.target.value);
                    setBackgroundPreset('custom_color');
                  }}
                  className="sr-only"
                />
              </label>

              {/* Custom Image Upload Swatch */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Unggah gambar lapangan kustom"
                aria-label="Unggah gambar lapangan kustom"
                className={`w-9 h-9 rounded-lg bg-[#163459] hover:bg-[#1D4E89] flex items-center justify-center cursor-pointer overflow-hidden relative ${
                  backgroundPreset === 'custom_image'
                    ? 'ring-2 ring-[#38BDF8] ring-offset-2 ring-offset-[#0F2744]'
                    : 'border border-[#2B5280]'
                }`}
              >
                {backgroundPreset === 'custom_image' && customImageUrl ? (
                  <img src={customImageUrl} alt="Custom field" className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-white" />
                )}
              </button>
            </div>
          </div>

          {/* Optional Training Session Link */}
          <div className="space-y-2 pt-2 border-t border-[#1C3D63]">
            <label className="block text-[11px] font-bold text-[#C7DCF2]">
              Hubungkan ke Sesi Latihan (Opsional)
            </label>
            <select
              value={sessionId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSessionId(nextId);
                const found = sessions.find((s) => s.id === nextId);
                if (found) {
                  if (!coachScopedTeamId && found.teamId) {
                    setTeamId(found.teamId);
                  }
                  if (!title.trim()) {
                    setTitle(`${found.focus} — ${found.date}`);
                  }
                }
              }}
              className="w-full px-2.5 py-2 text-xs rounded-lg bg-[#071426] border border-[#1C3D63] text-white focus:outline-hidden focus:border-[#38BDF8] cursor-pointer"
            >
              <option value="">Mandiri (belum terhubung ke jadwal sesi)</option>
              {sortedSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatSessionOptionLabel(s, visibleTeams)}
                </option>
              ))}
            </select>

            {selectedSession && (
              <div className="p-2.5 rounded-xl bg-[#071426]/90 border border-[#2B5280] text-[11px] text-[#C7DCF2] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <div>
                  <span className="text-[#7C98B6]">Tanggal:</span>{' '}
                  <strong className="text-white">{formatIndonesianDate(selectedSession.date)}</strong>
                </div>
                <div>
                  <span className="text-[#7C98B6]">Waktu:</span>{' '}
                  <strong className="text-white">{selectedSession.time || '—'}</strong>
                </div>
                <div>
                  <span className="text-[#7C98B6]">Tim:</span>{' '}
                  <strong className="text-white">{resolveTeamLabel(selectedSession.teamId, visibleTeams)}</strong>
                </div>
                <div>
                  <span className="text-[#7C98B6]">Pelatih:</span>{' '}
                  <strong className="text-white">{selectedSession.coachName || '—'}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#7C98B6]">Lokasi:</span>{' '}
                  <strong className="text-white">{selectedSession.location || 'Lapangan Utama Castindo'}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Compact Academy Category & Team Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#1C3D63]">
            <div>
              <label className="block text-[11px] font-medium text-[#A6BED8] mb-1">
                Kategori Materi
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CoachBoardCategory)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[#071426] border border-[#1C3D63] text-white focus:outline-hidden focus:border-[#38BDF8]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#A6BED8] mb-1">
                Kelompok Tim
              </label>
              <select
                value={coachScopedTeamId || teamId}
                disabled={Boolean(coachScopedTeamId)}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[#071426] border border-[#1C3D63] text-white focus:outline-hidden focus:border-[#38BDF8] disabled:opacity-70"
              >
                {!coachScopedTeamId && <option value="all">Semua Tim</option>}
                {visibleTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#1C3D63] flex items-center justify-end gap-2.5 bg-[#0A1B30] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-lg border border-white/25 text-xs sm:text-sm font-semibold text-white hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-7 py-2 rounded-lg bg-[#1D4E89] hover:bg-[#2463AE] border border-[#3B74B5] text-xs sm:text-sm font-bold text-white cursor-pointer flex items-center gap-1.5 shadow"
          >
            <Check className="w-4 h-4 hidden sm:inline" />
            <span>Create</span>
          </button>
        </div>
      </form>
    </div>
  );
};
