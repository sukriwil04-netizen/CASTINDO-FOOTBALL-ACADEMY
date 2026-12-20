import React, { useState } from 'react';
import { PanelRightClose, Pipette, Plus, Sparkles } from 'lucide-react';
import type {
  AreaToolStyle,
  BoardToolMode,
  EquipmentKind,
  FormationToolStyle,
  LineToolStyle,
  PitchAppearanceConfig,
  PitchType,
  Player,
} from '../../types/database.ts';
import {
  BOARD_COLOR_PALETTE,
  TacticalFormationPresetId,
} from '../../utils/coachBoardUtils.ts';
import { EQUIPMENT_CATALOG, EquipmentSvgArtwork } from './EquipmentGlyphs.tsx';
import { PITCH_BACKGROUND_SWATCHES, PITCH_PRESETS } from './PitchBackground.tsx';
import type { ActiveDrawConfig } from './CoachBoardCanvas.tsx';

export const LINE_TOOL_ITEMS: Array<{ id: LineToolStyle; label: string }> = [
  { id: 'solid', label: 'Garis Lurus' },
  { id: 'arrow', label: 'Panah Umpan / Gerak' },
  { id: 't_stop', label: 'Garis Blok / Stop' },
  { id: 'arc', label: 'Garis Lengkung' },
  { id: 'arc_arrow', label: 'Panah Lengkung / Crossing' },
  { id: 'double_arrow', label: 'Panah Ganda (Overlap)' },
  { id: 'cross', label: 'Silang / Penanda Area' },
  { id: 'dashed', label: 'Garis Putus-Putus' },
  { id: 'dashed_arrow', label: 'Panah Putus-Putus (Lari)' },
  { id: 'dashed_t_stop', label: 'Blok Putus-Putus' },
  { id: 'dashed_arc', label: 'Lengkung Putus-Putus' },
  { id: 'dashed_arc_arrow', label: 'Panah Lengkung Putus' },
  { id: 'triple_dot_arrow', label: 'Panah Titik Rapat (Blok)' },
  { id: 'dashed_cross', label: 'Silang Putus-Putus' },
  { id: 'wavy_arrow', label: 'Panah Dribbling Bergelombang' },
  { id: 'zigzag_arrow', label: 'Panah Zig-Zag Taktik' },
  { id: 'zigzag_t_stop', label: 'Garis Zig-Zag Blok' },
];

export const AREA_TOOL_ITEMS: Array<{ id: AreaToolStyle; label: string }> = [
  { id: 'circle', label: 'Lingkaran Penuh' },
  { id: 'ellipse', label: 'Elips / Oval Penuh' },
  { id: 'rect', label: 'Persegi / Zona Kotak' },
  { id: 'polygon', label: 'Segi Lima / Poligon' },
  { id: 'dashed_circle', label: 'Lingkaran Putus-Putus' },
  { id: 'dashed_ellipse', label: 'Elips Putus-Putus' },
  { id: 'dashed_rect', label: 'Kotak Putus-Putus' },
  { id: 'dashed_polygon', label: 'Poligon Putus-Putus' },
];

function LineToolIconSvg({ style }: { style: LineToolStyle }) {
  return (
    <svg viewBox="0 0 36 28" className="w-7 h-5">
      {style === 'solid' && <line x1="5" y1="14" x2="31" y2="14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />}
      {style === 'arrow' && (
        <g stroke="currentColor" fill="currentColor">
          <line x1="5" y1="14" x2="26" y2="14" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="32,14 24,9.5 24,18.5" />
        </g>
      )}
      {style === 't_stop' && (
        <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <line x1="5" y1="14" x2="29" y2="14" />
          <line x1="29" y1="8" x2="29" y2="20" />
        </g>
      )}
      {style === 'arc' && (
        <path d="M 6 20 Q 18 4 30 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      )}
      {style === 'arc_arrow' && (
        <g stroke="currentColor" fill="currentColor">
          <path d="M 6 20 Q 17 5 28 16" fill="none" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="32,19 29,12 24,17" />
        </g>
      )}
      {style === 'double_arrow' && (
        <g stroke="currentColor" fill="currentColor">
          <line x1="5" y1="11.5" x2="24" y2="11.5" strokeWidth="2" />
          <line x1="5" y1="16.5" x2="24" y2="16.5" strokeWidth="2" />
          <polygon points="32,14 23,8.5 23,19.5" />
        </g>
      )}
      {style === 'cross' && (
        <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <line x1="8" y1="6" x2="28" y2="22" />
          <line x1="8" y1="22" x2="28" y2="6" />
        </g>
      )}
      {style === 'dashed' && (
        <line x1="5" y1="14" x2="31" y2="14" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 3" strokeLinecap="round" />
      )}
      {style === 'dashed_arrow' && (
        <g stroke="currentColor" fill="currentColor">
          <line x1="5" y1="14" x2="25" y2="14" strokeWidth="2.5" strokeDasharray="4 3" strokeLinecap="round" />
          <polygon points="32,14 24,9.5 24,18.5" />
        </g>
      )}
      {style === 'dashed_t_stop' && (
        <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <line x1="5" y1="14" x2="28" y2="14" strokeDasharray="4 3" />
          <line x1="29" y1="8" x2="29" y2="20" />
        </g>
      )}
      {style === 'dashed_arc' && (
        <path d="M 6 20 Q 18 4 30 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 3" strokeLinecap="round" />
      )}
      {style === 'dashed_arc_arrow' && (
        <g stroke="currentColor" fill="currentColor">
          <path d="M 6 20 Q 17 5 28 16" fill="none" strokeWidth="2.5" strokeDasharray="4 3" strokeLinecap="round" />
          <polygon points="32,19 29,12 24,17" />
        </g>
      )}
      {style === 'triple_dot_arrow' && (
        <g stroke="currentColor" fill="currentColor">
          <line x1="5" y1="10" x2="23" y2="10" strokeWidth="2" strokeDasharray="2 3" />
          <line x1="5" y1="14" x2="23" y2="14" strokeWidth="2" strokeDasharray="2 3" />
          <line x1="5" y1="18" x2="23" y2="18" strokeWidth="2" strokeDasharray="2 3" />
          <polygon points="32,14 23,8 23,20" />
        </g>
      )}
      {style === 'dashed_cross' && (
        <g stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 3" strokeLinecap="round">
          <line x1="8" y1="6" x2="28" y2="22" />
          <line x1="8" y1="22" x2="28" y2="6" />
        </g>
      )}
      {style === 'wavy_arrow' && (
        <g stroke="currentColor" fill="currentColor">
          <path d="M 5 14 Q 9 8 13 14 T 21 14 T 26 14" fill="none" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="32,14 25,10 25,18" />
        </g>
      )}
      {style === 'zigzag_arrow' && (
        <g stroke="currentColor" fill="currentColor">
          <polyline points="6,7 11,20 19,10 26,18" fill="none" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="31,21 28,13 22,18" />
        </g>
      )}
      {style === 'zigzag_t_stop' && (
        <g stroke="currentColor" fill="none" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <polyline points="6,7 11,20 19,10 27,18" />
          <line x1="24" y1="21" x2="30" y2="15" />
        </g>
      )}
    </svg>
  );
}

function AreaToolIconSvg({ style }: { style: AreaToolStyle }) {
  const dash = style.startsWith('dashed') ? '3.5 2.5' : undefined;
  return (
    <svg viewBox="0 0 32 28" className="w-6 h-5">
      {(style === 'circle' || style === 'dashed_circle') && (
        <circle cx="16" cy="14" r="10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeDasharray={dash} />
      )}
      {(style === 'ellipse' || style === 'dashed_ellipse') && (
        <ellipse cx="16" cy="14" rx="11" ry="7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeDasharray={dash} />
      )}
      {(style === 'rect' || style === 'dashed_rect') && (
        <rect x="6" y="6.5" width="20" height="15" rx="3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeDasharray={dash} />
      )}
      {(style === 'polygon' || style === 'dashed_polygon') && (
        <polygon points="16,4 26,11.5 22,23 10,23 6,11.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeDasharray={dash} strokeLinejoin="round" />
      )}
    </svg>
  );
}

function ColorPaletteSection({
  activeColor,
  opacity,
  allowTransparent = true,
  onChangeColor,
  onChangeOpacity,
  strokeWidth,
  onChangeStrokeWidth,
}: {
  activeColor: string;
  opacity: number;
  allowTransparent?: boolean;
  onChangeColor: (c: string) => void;
  onChangeOpacity: (o: number) => void;
  strokeWidth?: number;
  onChangeStrokeWidth?: (w: number) => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-7 gap-1.5">
        {BOARD_COLOR_PALETTE.map((hex) => {
          const isSelected = activeColor.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              onClick={() => onChangeColor(hex)}
              aria-label={`Pilih warna ${hex}`}
              className={`h-7 rounded-md border transition-transform cursor-pointer ${
                isSelected
                  ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/70 scale-105'
                  : 'border-white/25 hover:border-white/60'
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}

        {allowTransparent && (
          <button
            type="button"
            onClick={() => onChangeColor('transparent')}
            aria-label="Tanpa warna (transparan)"
            title="Tanpa warna / Transparan"
            className={`h-7 rounded-md border relative overflow-hidden bg-white cursor-pointer ${
              activeColor === 'transparent'
                ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]/70'
                : 'border-white/30'
            }`}
          >
            <svg viewBox="0 0 28 28" className="w-full h-full">
              <rect x="0" y="0" width="14" height="14" fill="#E2E8F0" />
              <rect x="14" y="14" width="14" height="14" fill="#E2E8F0" />
              <line x1="2" y1="26" x2="26" y2="2" stroke="#EF4444" strokeWidth="3.2" />
            </svg>
          </button>
        )}

        <label
          title="Pilih warna kustom"
          className={`h-7 rounded-md border border-white/25 hover:border-white/60 bg-white/10 flex items-center justify-center cursor-pointer ${
            !BOARD_COLOR_PALETTE.includes(activeColor) && activeColor !== 'transparent'
              ? 'ring-2 ring-[#38BDF8]'
              : ''
          }`}
        >
          <Plus className="w-3.5 h-3.5 text-white" />
          <input
            type="color"
            value={activeColor === 'transparent' ? '#2563EB' : activeColor}
            onChange={(e) => onChangeColor(e.target.value)}
            className="sr-only"
          />
        </label>
      </div>

      {/* Opacity Slider */}
      <div className="flex items-center gap-2 pt-1">
        <Pipette className="w-3.5 h-3.5 text-[#C7DCF2] shrink-0" />
        <input
          type="range"
          min={0.15}
          max={1}
          step={0.05}
          value={opacity}
          onChange={(e) => onChangeOpacity(Number(e.target.value))}
          aria-label="Transparansi warna"
          className="w-full accent-[#38BDF8] cursor-pointer h-2 bg-white/15 rounded-lg"
        />
        <span className="text-[10px] font-mono text-[#C7DCF2] w-8 text-right cfa-tabular">
          {Math.round(opacity * 100)}%
        </span>
      </div>

      {strokeWidth !== undefined && onChangeStrokeWidth && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <span className="text-[11px] text-[#C7DCF2]">Ketebalan</span>
          <div className="flex items-center gap-1">
            {[2, 3.5, 5, 7].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onChangeStrokeWidth(w)}
                className={`px-2 py-0.5 text-[10px] rounded font-mono cursor-pointer ${
                  strokeWidth === w
                    ? 'bg-[#1D4E89] text-white font-bold ring-1 ring-[#38BDF8]'
                    : 'bg-white/10 text-[#C7DCF2] hover:bg-white/20'
                }`}
              >
                {w}px
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface CoachBoardPanelsProps {
  toolMode: BoardToolMode;
  pitchType: PitchType;
  fieldAppearance: PitchAppearanceConfig;
  drawConfig: ActiveDrawConfig;
  players: Player[];
  onClosePanel: () => void;
  onUpdateConfig: (patch: Partial<ActiveDrawConfig>) => void;
  onChangePitchType: (pitch: PitchType) => void;
  onUpdateFieldAppearance: (patch: Partial<PitchAppearanceConfig>) => void;
  onSpawnEquipment: (kind: EquipmentKind) => void;
  onApplyPreset: (presetId: TacticalFormationPresetId) => void;
  onSpawnNamedPlayer: (player: Player) => void;
}

export const CoachBoardPanels: React.FC<CoachBoardPanelsProps> = ({
  toolMode,
  pitchType,
  fieldAppearance,
  drawConfig,
  players,
  onClosePanel,
  onUpdateConfig,
  onChangePitchType,
  onUpdateFieldAppearance,
  onSpawnEquipment,
  onApplyPreset,
  onSpawnNamedPlayer,
}) => {
  const [areaColorTarget, setAreaColorTarget] = useState<'line' | 'fill'>('line');
  const [formationColorTarget, setFormationColorTarget] = useState<'line' | 'outline' | 'fill'>('line');
  const [textColorTarget, setTextColorTarget] = useState<'letters' | 'outline' | 'fill'>('letters');

  const panelTitle =
    toolMode === 'lines'
      ? 'Lines'
      : toolMode === 'areas'
      ? 'Areas'
      : toolMode === 'formations'
      ? 'Formations'
      : toolMode === 'freehand'
      ? 'Freehand'
      : toolMode === 'text'
      ? 'Text'
      : toolMode === 'equipment'
      ? 'Equipment'
      : toolMode === 'pitch'
      ? 'Lapangan & Skuad'
      : 'Alat Taktik';

  return (
    <div className="w-full lg:w-[258px] h-full min-h-0 bg-[#071426]/95 backdrop-blur-md text-white border border-[#264C78] rounded-xl p-3 shadow-2xl flex flex-col overflow-hidden">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10 shrink-0">
        <h3 className="text-xs sm:text-sm font-bold tracking-tight text-white">{panelTitle}</h3>
        <button
          type="button"
          onClick={onClosePanel}
          className="p-1 rounded-lg text-[#C7DCF2] hover:text-white hover:bg-white/10 cursor-pointer"
          title="Sembunyikan panel properti"
          aria-label="Sembunyikan panel properti"
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-3">
        {/* LINES PANEL */}
        {toolMode === 'lines' && (
          <>
            <div>
              <p className="text-[11px] font-medium text-[#A6BED8] mb-2">Tools</p>
              <div className="grid grid-cols-5 gap-1.5">
                {LINE_TOOL_ITEMS.map((item) => {
                  const active = drawConfig.lineStyle === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateConfig({ lineStyle: item.id })}
                      title={item.label}
                      aria-label={item.label}
                      className={`h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1D4E89] text-white ring-1 ring-[#38BDF8]'
                          : 'bg-white/5 text-[#C7DCF2] hover:bg-white/15 hover:text-white'
                      }`}
                    >
                      <LineToolIconSvg style={item.id} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-medium text-slate-400 mb-2">Colors</p>
              <ColorPaletteSection
                activeColor={drawConfig.lineColor}
                opacity={drawConfig.lineOpacity}
                allowTransparent={false}
                onChangeColor={(c) => onUpdateConfig({ lineColor: c })}
                onChangeOpacity={(o) => onUpdateConfig({ lineOpacity: o })}
                strokeWidth={drawConfig.lineWidth}
                onChangeStrokeWidth={(w) => onUpdateConfig({ lineWidth: w })}
              />
            </div>
          </>
        )}

        {/* AREAS PANEL */}
        {toolMode === 'areas' && (
          <>
            <div>
              <p className="text-[11px] font-medium text-slate-400 mb-2">Tools</p>
              <div className="grid grid-cols-5 gap-1.5">
                {AREA_TOOL_ITEMS.map((item) => {
                  const active = drawConfig.areaStyle === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateConfig({ areaStyle: item.id })}
                      title={item.label}
                      aria-label={item.label}
                      className={`h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1D4E89] text-white ring-1 ring-[#38BDF8]'
                          : 'bg-white/5 text-[#C7DCF2] hover:bg-white/15 hover:text-white'
                      }`}
                    >
                      <AreaToolIconSvg style={item.id} />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] font-medium text-[#A6BED8]">Colors</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAreaColorTarget('line')}
                  title="Warna Garis Tepi"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    areaColorTarget === 'line'
                      ? 'border-[#38BDF8] bg-[#1D4E89]/40'
                      : 'border-white/20 bg-white/5'
                  }`}
                >
                  <span className="w-5 h-0.5 bg-white -rotate-45 block" />
                </button>
                <button
                  type="button"
                  onClick={() => setAreaColorTarget('fill')}
                  title="Warna Isi Area"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    areaColorTarget === 'fill'
                      ? 'border-[#38BDF8] bg-[#1D4E89]/40'
                      : 'border-white/20 bg-white/5'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-xs block border border-white/40"
                    style={{
                      backgroundColor:
                        drawConfig.areaFillColor === 'transparent'
                          ? 'transparent'
                          : drawConfig.areaFillColor,
                    }}
                  />
                </button>
              </div>
              <p className="text-[11px] font-semibold text-white">
                {areaColorTarget === 'line' ? 'Line' : 'Fill'}
              </p>
              <ColorPaletteSection
                activeColor={
                  areaColorTarget === 'line' ? drawConfig.areaStrokeColor : drawConfig.areaFillColor
                }
                opacity={drawConfig.areaOpacity}
                onChangeColor={(c) =>
                  onUpdateConfig(
                    areaColorTarget === 'line' ? { areaStrokeColor: c } : { areaFillColor: c }
                  )
                }
                onChangeOpacity={(o) => onUpdateConfig({ areaOpacity: o })}
              />
            </div>
          </>
        )}

        {/* FORMATIONS PANEL */}
        {toolMode === 'formations' && (
          <>
            <div>
              <p className="text-[11px] font-medium text-slate-400 mb-2">Tools</p>
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: 'squad4' as FormationToolStyle, label: 'Unit 4 Pemain' },
                    { id: 'triangle3' as FormationToolStyle, label: 'Segitiga 3 Pemain' },
                  ] as const
                ).map((item) => {
                  const active = drawConfig.formationStyle === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateConfig({ formationStyle: item.id })}
                      title={item.label}
                      className={`w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer ${
                        active
                          ? 'bg-[#1D4E89] text-white ring-1 ring-[#38BDF8]'
                          : 'bg-white/5 text-[#C7DCF2] hover:bg-white/15'
                      }`}
                    >
                      {item.id === 'squad4' ? (
                        <svg viewBox="0 0 32 32" className="w-7 h-7">
                          <polygon points="8,8 24,8 24,24 8,24" fill="none" stroke="currentColor" strokeWidth="2" />
                          <circle cx="8" cy="8" r="3" fill="currentColor" />
                          <circle cx="24" cy="8" r="3" fill="currentColor" />
                          <circle cx="24" cy="24" r="3" fill="currentColor" />
                          <circle cx="8" cy="24" r="3" fill="currentColor" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 32 32" className="w-7 h-7">
                          <polygon points="16,6 26,24 6,24" fill="none" stroke="currentColor" strokeWidth="2" />
                          <circle cx="16" cy="6" r="3" fill="currentColor" />
                          <circle cx="26" cy="24" r="3" fill="currentColor" />
                          <circle cx="6" cy="24" r="3" fill="currentColor" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-[#A6BED8] mt-1.5">
                Klik area lapangan untuk menaruh unit, lalu seret tiap titik pemain.
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="text-[11px] font-medium text-[#A6BED8]">Colors</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormationColorTarget('line')}
                  title="Warna Garis Penghubung"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    formationColorTarget === 'line'
                      ? 'border-[#38BDF8] bg-[#1D4E89]/40'
                      : 'border-white/20 bg-white/5'
                  }`}
                >
                  <span className="w-5 h-0.5 bg-white -rotate-45 block" />
                </button>
                <button
                  type="button"
                  onClick={() => setFormationColorTarget('outline')}
                  title="Warna Outline Pemain"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    formationColorTarget === 'outline'
                      ? 'border-[#38BDF8] bg-[#1D4E89]/40'
                      : 'border-white/20 bg-white/5'
                  }`}
                >
                  <span className="w-4 h-4 rounded-xs border-2 border-white block" />
                </button>
                <button
                  type="button"
                  onClick={() => setFormationColorTarget('fill')}
                  title="Warna Utama Pemain"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    formationColorTarget === 'fill'
                      ? 'border-[#38BDF8] bg-[#1D4E89]/40'
                      : 'border-white/20 bg-white/5'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-xs block"
                    style={{ backgroundColor: drawConfig.formationFillColor }}
                  />
                </button>
              </div>
              <p className="text-[11px] font-semibold text-white">
                {formationColorTarget === 'line'
                  ? 'Line color'
                  : formationColorTarget === 'outline'
                  ? 'Outline color'
                  : 'Main color'}
              </p>
              <ColorPaletteSection
                activeColor={
                  formationColorTarget === 'line'
                    ? drawConfig.formationLineColor
                    : formationColorTarget === 'outline'
                    ? drawConfig.formationOutlineColor
                    : drawConfig.formationFillColor
                }
                opacity={drawConfig.formationOpacity}
                onChangeColor={(c) =>
                  onUpdateConfig(
                    formationColorTarget === 'line'
                      ? { formationLineColor: c }
                      : formationColorTarget === 'outline'
                      ? { formationOutlineColor: c }
                      : { formationFillColor: c }
                  )
                }
                onChangeOpacity={(o) => onUpdateConfig({ formationOpacity: o })}
              />
            </div>

            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <p className="text-[11px] font-medium text-slate-400">Template Formasi Castindo</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: '7v7_231', label: '7v7 · 2-3-1' },
                    { id: '7v7_321', label: '7v7 · 3-2-1' },
                    { id: '9v9_332', label: '9v9 · 3-3-2' },
                    { id: 'rondo_4v2', label: 'Drill Rondo 4v2' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-[#1D4E89] text-[11px] font-semibold text-left flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 text-[#38BDF8] shrink-0" />
                    <span className="truncate">{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* FREEHAND PANEL */}
        {toolMode === 'freehand' && (
          <div>
            <p className="text-[11px] font-medium text-slate-400 mb-2">Colors</p>
            <ColorPaletteSection
              activeColor={drawConfig.freehandColor}
              opacity={drawConfig.freehandOpacity}
              allowTransparent={false}
              onChangeColor={(c) => onUpdateConfig({ freehandColor: c })}
              onChangeOpacity={(o) => onUpdateConfig({ freehandOpacity: o })}
              strokeWidth={drawConfig.freehandWidth}
              onChangeStrokeWidth={(w) => onUpdateConfig({ freehandWidth: w })}
            />
          </div>
        )}

        {/* TEXT PANEL */}
        {toolMode === 'text' && (
          <>
            <div className="space-y-2.5">
              <p className="text-[11px] font-medium text-slate-400">Colors</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTextColorTarget('letters')}
                  title="Warna Huruf"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    textColorTarget === 'letters'
                      ? 'border-[#38BDF8] bg-white text-slate-900'
                      : 'border-white/20 bg-white/5 text-white'
                  }`}
                >
                  <span className="w-5 h-0.5 bg-current -rotate-45 block" />
                </button>
                <button
                  type="button"
                  onClick={() => setTextColorTarget('outline')}
                  title="Warna Garis Kotak"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    textColorTarget === 'outline'
                      ? 'border-[#38BDF8] bg-black'
                      : 'border-white/20 bg-white/5'
                  }`}
                >
                  <span className="w-4 h-4 rounded-xs border-2 border-white block" />
                </button>
                <button
                  type="button"
                  onClick={() => setTextColorTarget('fill')}
                  title="Latar Kotak Teks"
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer ${
                    textColorTarget === 'fill'
                      ? 'border-[#38BDF8] bg-[#1D4E89]'
                      : 'border-white/20 bg-white/5'
                  }`}
                >
                  <span className="text-xs font-bold">✦</span>
                </button>
              </div>
              <p className="text-[11px] font-semibold text-white">
                {textColorTarget === 'letters'
                  ? 'Letters'
                  : textColorTarget === 'outline'
                  ? 'Border'
                  : 'Background'}
              </p>
              <ColorPaletteSection
                activeColor={
                  textColorTarget === 'letters'
                    ? drawConfig.textColor
                    : textColorTarget === 'outline'
                    ? drawConfig.textBorderColor
                    : drawConfig.textFillColor
                }
                opacity={drawConfig.textOpacity}
                onChangeColor={(c) =>
                  onUpdateConfig(
                    textColorTarget === 'letters'
                      ? { textColor: c }
                      : textColorTarget === 'outline'
                      ? { textBorderColor: c }
                      : { textFillColor: c }
                  )
                }
                onChangeOpacity={(o) => onUpdateConfig({ textOpacity: o })}
              />
            </div>

            <div className="pt-2 border-t border-white/10 flex items-center justify-between">
              <span className="text-[11px] text-[#C7DCF2]">Ukuran Teks</span>
              <div className="flex items-center gap-1">
                {[14, 18, 24, 30].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onUpdateConfig({ textSize: sz })}
                    className={`px-2 py-0.5 text-[10px] rounded font-mono cursor-pointer ${
                      drawConfig.textSize === sz
                        ? 'bg-[#1D4E89] text-white font-bold ring-1 ring-[#38BDF8]'
                        : 'bg-white/10 text-[#C7DCF2] hover:bg-white/20'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* EQUIPMENT PANEL (All 60 items, 5 columns) */}
        {toolMode === 'equipment' && (
          <div className="grid grid-cols-5 gap-1.5">
            {EQUIPMENT_CATALOG.map((item) => {
              const active = drawConfig.equipmentKind === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onUpdateConfig({ equipmentKind: item.id });
                    onSpawnEquipment(item.id);
                  }}
                  title={item.label}
                  aria-label={item.label}
                  className={`h-11 rounded-xl flex items-center justify-center p-1 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1D4E89] ring-1 ring-[#38BDF8]'
                      : 'bg-white/5 hover:bg-white/15'
                  }`}
                >
                  <svg viewBox="-18 -18 36 36" className="w-8 h-8">
                    <EquipmentSvgArtwork kind={item.id} />
                  </svg>
                </button>
              );
            })}
          </div>
        )}

        {/* PITCH & SQUAD PANEL */}
        {toolMode === 'pitch' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[#A6BED8]">Jenis Lapangan</p>
              <div className="space-y-1.5">
                {PITCH_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangePitchType(p.id)}
                    className={`w-full px-3 py-2 rounded-xl text-left border transition-colors cursor-pointer ${
                      pitchType === p.id
                        ? 'bg-[#1D4E89] border-[#38BDF8] text-white'
                        : 'bg-white/5 border-white/10 text-[#DCE4EE] hover:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold">{p.label}</div>
                    <div className="text-[10px] text-[#C7DCF2]">{p.description}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <p className="text-[11px] font-medium text-[#A6BED8]">Tampilan Lapangan</p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFieldAppearance({ linesVisible: fieldAppearance.linesVisible === false })
                  }
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    fieldAppearance.linesVisible !== false
                      ? 'bg-[#1D4E89] border-[#38BDF8] text-white'
                      : 'bg-white/5 border-white/10 text-[#C7DCF2]'
                  }`}
                >
                  Garis: {fieldAppearance.linesVisible !== false ? 'Tampil' : 'Tersembunyi'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateFieldAppearance({
                      fieldPattern: fieldAppearance.fieldPattern === 'flat' ? 'mown' : 'flat',
                    })
                  }
                  className="px-2 py-1.5 rounded-lg text-[11px] font-semibold border bg-white/5 border-white/10 text-[#DCE4EE] hover:bg-white/10 cursor-pointer"
                >
                  Pola: {fieldAppearance.fieldPattern === 'flat' ? 'Flat' : 'Mown'}
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {PITCH_BACKGROUND_SWATCHES.map((sw) => {
                  const active = (fieldAppearance.backgroundPreset || 'turf_dark') === sw.id;
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() =>
                        onUpdateFieldAppearance({ backgroundPreset: sw.id, backgroundColor: sw.base })
                      }
                      title={sw.label}
                      className={`h-7 rounded-md border cursor-pointer ${
                        active ? 'ring-2 ring-[#38BDF8] border-white' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: sw.base }}
                    />
                  );
                })}
              </div>
            </div>

            {players.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <p className="text-[11px] font-medium text-slate-400">
                  Masukkan Pemain Skuad Castindo
                </p>
                <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                  {players.slice(0, 22).map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => onSpawnNamedPlayer(pl)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-[#1D4E89] text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="text-[11px] font-semibold truncate">
                        {pl.nickname || pl.fullName}
                      </span>
                      <span className="text-[10px] font-mono text-slate-300 shrink-0">
                        #{pl.jerseyNumber || '-'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
