import React from 'react';
import type {
  PitchAppearanceConfig,
  PitchBackgroundPreset,
  PitchType,
} from '../../types/database.ts';
import { BOARD_STAGE_HEIGHT, BOARD_STAGE_WIDTH } from '../../utils/coachBoardUtils.ts';

export const PITCH_PRESETS: Array<{
  id: PitchType;
  label: string;
  description: string;
}> = [
  { id: 'full', label: 'Lapangan Penuh', description: '11v11 / 9v9 / 7v7 penuh' },
  { id: 'half_vertical', label: 'Setengah Lapangan (Atas)', description: 'Gawang di atas, menyerang ke depan' },
  { id: 'half_left', label: 'Setengah Lapangan (Kiri)', description: 'Menyerang ke gawang kiri' },
  { id: 'half_right', label: 'Setengah Lapangan (Kanan)', description: 'Menyerang ke gawang kanan' },
  { id: 'perspective_half', label: 'Perspektif Setengah Lapangan', description: 'Sudut pandang taktik 3D' },
  { id: 'perspective_full', label: 'Perspektif Lapangan Penuh', description: 'Sudut pandang stadion penuh' },
  { id: 'penalty_box', label: 'Zona Kotak Penalti', description: 'Finishing, crossing & set piece' },
  { id: 'blank_turf', label: 'Rumput Latihan Bebas', description: 'Rondo, agility & drill tanpa garis' },
];

export const NEW_MODAL_PITCH_LAYOUTS: PitchType[] = [
  'full',
  'half_vertical',
  'half_left',
  'half_right',
  'perspective_half',
  'perspective_full',
];

export const PITCH_BACKGROUND_SWATCHES: Array<{
  id: Exclude<PitchBackgroundPreset, 'custom_color' | 'custom_image'>;
  label: string;
  base: string;
  stripeA: string;
  stripeB: string;
  lineColor: string;
}> = [
  {
    id: 'turf_dark',
    label: 'Rumput Gelap',
    base: '#1E4B19',
    stripeA: '#24581E',
    stripeB: '#1D4718',
    lineColor: '#F8FAFC',
  },
  {
    id: 'grass_bright',
    label: 'Rumput Cerah',
    base: '#2D8A21',
    stripeA: '#359B28',
    stripeB: '#287B1D',
    lineColor: '#F8FAFC',
  },
  {
    id: 'court_blue',
    label: 'Biru Lapangan',
    base: '#2E72B5',
    stripeA: '#367EC6',
    stripeB: '#2968A6',
    lineColor: '#F8FAFC',
  },
  {
    id: 'wood_tan',
    label: 'Krem / Parquet',
    base: '#C49F5D',
    stripeA: '#CCA868',
    stripeB: '#BA9452',
    lineColor: '#FFFFFF',
  },
  {
    id: 'white',
    label: 'Putih Bersih',
    base: '#ECEFF3',
    stripeA: '#F3F5F8',
    stripeB: '#E2E7EE',
    lineColor: '#1E293B',
  },
  {
    id: 'black',
    label: 'Hitam Taktik',
    base: '#0E1013',
    stripeA: '#15181D',
    stripeB: '#0B0D0F',
    lineColor: '#F8FAFC',
  },
];

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68;
}

export const PitchLineMarkings: React.FC<{
  pitchType: PitchType;
  lineColor?: string;
  lineWidth?: number;
}> = ({ pitchType, lineColor = '#F8FAFC', lineWidth = 3.2 }) => {
  return (
    <g stroke={lineColor} strokeWidth={lineWidth} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* Full Horizontal Pitch */}
      {pitchType === 'full' && (
        <g>
          <rect x="65" y="42" width="870" height="478" />
          <line x1="500" y1="42" x2="500" y2="520" />
          <circle cx="500" cy="281" r="68" />
          <circle cx="500" cy="281" r="4.5" fill={lineColor} stroke="none" />
          {/* Left Box */}
          <rect x="65" y="142" width="135" height="278" />
          <rect x="65" y="216" width="48" height="130" />
          <circle cx="155" cy="281" r="4" fill={lineColor} stroke="none" />
          <path d="M 200 232 A 56 56 0 0 1 200 330" />
          <rect x="42" y="246" width="23" height="70" fill="rgba(255,255,255,0.14)" stroke={lineColor} strokeWidth={Math.max(1.8, lineWidth * 0.68)} />
          {/* Right Box */}
          <rect x="800" y="142" width="135" height="278" />
          <rect x="887" y="216" width="48" height="130" />
          <circle cx="845" cy="281" r="4" fill={lineColor} stroke="none" />
          <path d="M 800 232 A 56 56 0 0 0 800 330" />
          <rect x="935" y="246" width="23" height="70" fill="rgba(255,255,255,0.14)" stroke={lineColor} strokeWidth={Math.max(1.8, lineWidth * 0.68)} />
          {/* Corner arcs */}
          <path d="M 65 58 A 16 16 0 0 0 81 42" />
          <path d="M 919 42 A 16 16 0 0 0 935 58" />
          <path d="M 65 504 A 16 16 0 0 1 81 520" />
          <path d="M 919 520 A 16 16 0 0 1 935 504" />
        </g>
      )}

      {/* Vertical Half Pitch (Top Goal, Bottom Center Arc) */}
      {pitchType === 'half_vertical' && (
        <g>
          <rect x="115" y="45" width="770" height="474" />
          {/* Top Penalty Area & 6-yard box */}
          <rect x="260" y="45" width="480" height="175" />
          <rect x="385" y="45" width="230" height="72" />
          <circle cx="500" cy="162" r="4.5" fill={lineColor} stroke="none" />
          <path d="M 418 220 A 90 90 0 0 0 582 220" />
          {/* Top Goal Net */}
          <rect x="440" y="20" width="120" height="25" fill="rgba(255,255,255,0.14)" stroke={lineColor} strokeWidth={Math.max(1.8, lineWidth * 0.68)} />
          {/* Bottom Halfway Circle */}
          <path d="M 412 519 A 88 88 0 0 1 588 519" />
          <circle cx="500" cy="519" r="4.5" fill={lineColor} stroke="none" />
          {/* Top Corners */}
          <path d="M 115 63 A 18 18 0 0 0 133 45" />
          <path d="M 867 45 A 18 18 0 0 0 885 63" />
        </g>
      )}

      {/* Half Pitch Left */}
      {pitchType === 'half_left' && (
        <g>
          <rect x="115" y="42" width="775" height="478" />
          <path d="M 890 205 A 76 76 0 0 0 890 357" />
          <circle cx="890" cy="281" r="4.5" fill={lineColor} stroke="none" />
          <rect x="115" y="122" width="180" height="318" />
          <rect x="115" y="206" width="63" height="150" />
          <circle cx="228" cy="281" r="4.5" fill={lineColor} stroke="none" />
          <path d="M 295 225 A 68 68 0 0 1 295 337" />
          <rect
            x="87"
            y="241"
            width="28"
            height="80"
            fill="rgba(255,255,255,0.14)"
            stroke={lineColor}
            strokeWidth={Math.max(1.8, lineWidth * 0.68)}
          />
          <path d="M 115 58 A 16 16 0 0 0 131 42" />
          <path d="M 115 504 A 16 16 0 0 1 131 520" />
        </g>
      )}

      {/* Half Pitch Right */}
      {pitchType === 'half_right' && (
        <g>
          <rect x="110" y="42" width="775" height="478" />
          <path d="M 110 205 A 76 76 0 0 1 110 357" />
          <circle cx="110" cy="281" r="4.5" fill={lineColor} stroke="none" />
          <rect x="705" y="122" width="180" height="318" />
          <rect x="822" y="206" width="63" height="150" />
          <circle cx="772" cy="281" r="4.5" fill={lineColor} stroke="none" />
          <path d="M 705 225 A 68 68 0 0 0 705 337" />
          <rect
            x="885"
            y="241"
            width="28"
            height="80"
            fill="rgba(255,255,255,0.14)"
            stroke={lineColor}
            strokeWidth={Math.max(1.8, lineWidth * 0.68)}
          />
          <path d="M 869 42 A 16 16 0 0 0 885 58" />
          <path d="M 869 520 A 16 16 0 0 1 885 504" />
        </g>
      )}

      {/* Perspective Half Pitch (3D Angled Trapezoid, Goal at Top) */}
      {pitchType === 'perspective_half' && (
        <g>
          {/* Trapezoid perimeter: top (220..780, y=50), bottom (90..910, y=518) */}
          <polygon points="220,50 780,50 910,518 90,518" />
          {/* Perspective Penalty Box */}
          <polygon points="325,50 675,50 715,198 285,198" />
          {/* Perspective 6-yard Box */}
          <polygon points="415,50 585,50 598,108 402,108" />
          {/* Top Goal */}
          <polygon points="452,25 548,25 552,50 448,50" fill="rgba(255,255,255,0.14)" stroke={lineColor} strokeWidth={Math.max(1.8, lineWidth * 0.68)} />
          {/* Penalty Spot & Perspective Arc */}
          <circle cx="500" cy="148" r="4.5" fill={lineColor} stroke="none" />
          <path d="M 426 198 Q 500 242 574 198" />
          {/* Bottom Halfway Circle in perspective */}
          <path d="M 380 518 A 120 72 0 0 1 620 518" />
          <circle cx="500" cy="518" r="4.5" fill={lineColor} stroke="none" />
        </g>
      )}

      {/* Perspective Full Pitch (3D Angled Horizontal Full Field) */}
      {pitchType === 'perspective_full' && (
        <g>
          {/* Trapezoid perimeter: top (150..850, y=54), bottom (55..945, y=518) */}
          <polygon points="150,54 850,54 945,518 55,518" />
          {/* Center halfway vertical line */}
          <line x1="500" y1="54" x2="500" y2="518" />
          {/* Perspective Center Ellipse */}
          <ellipse cx="500" cy="286" rx="76" ry="60" />
          <circle cx="500" cy="286" r="4.5" fill={lineColor} stroke="none" />
          {/* Left Angled Penalty Area */}
          <polygon points="122,168 265,168 242,404 78,404" />
          <polygon points="108,228 164,228 152,344 91,344" />
          <circle cx="182" cy="286" r="4" fill={lineColor} stroke="none" />
          <path d="M 260 238 A 42 52 0 0 1 251 334" />
          <polygon points="100,254 114,254 102,318 88,318" fill="rgba(255,255,255,0.14)" stroke={lineColor} strokeWidth={Math.max(1.8, lineWidth * 0.68)} />
          {/* Right Angled Penalty Area */}
          <polygon points="735,168 878,168 922,404 758,404" />
          <polygon points="836,228 892,228 909,344 848,344" />
          <circle cx="818" cy="286" r="4" fill={lineColor} stroke="none" />
          <path d="M 740 238 A 42 52 0 0 0 749 334" />
          <polygon points="886,254 900,254 912,318 898,318" fill="rgba(255,255,255,0.14)" stroke={lineColor} strokeWidth={Math.max(1.8, lineWidth * 0.68)} />
        </g>
      )}

      {/* Penalty Box Finishing Zone (Vertical top goal) */}
      {pitchType === 'penalty_box' && (
        <g>
          <rect x="130" y="54" width="740" height="466" />
          <rect x="260" y="54" width="480" height="240" />
          <rect x="380" y="54" width="240" height="90" />
          <circle cx="500" cy="212" r="4.5" fill={lineColor} stroke="none" />
          <path d="M 418 294 A 95 95 0 0 0 582 294" />
          <rect x="440" y="26" width="120" height="28" fill="rgba(255,255,255,0.14)" stroke={lineColor} strokeWidth={Math.max(1.8, lineWidth * 0.68)} />
          <path d="M 130 74 A 20 20 0 0 0 150 54" />
          <path d="M 850 54 A 20 20 0 0 0 870 74" />
        </g>
      )}
    </g>
  );
};

export const PitchBackground: React.FC<{
  pitchType: PitchType;
  appearance?: PitchAppearanceConfig;
}> = ({ pitchType, appearance }) => {
  const stripeCount = 12;
  const stripeWidth = BOARD_STAGE_WIDTH / stripeCount;

  const linesVisible =
    appearance?.linesVisible !== undefined
      ? appearance.linesVisible
      : pitchType !== 'blank_turf';
  const fieldPattern = appearance?.fieldPattern || 'mown';
  const bgPreset = appearance?.backgroundPreset || 'turf_dark';

  const presetMeta =
    PITCH_BACKGROUND_SWATCHES.find((s) => s.id === bgPreset) || PITCH_BACKGROUND_SWATCHES[0];

  const baseColor =
    bgPreset === 'custom_color' && appearance?.backgroundColor
      ? appearance.backgroundColor
      : presetMeta.base;

  const stripeColorA =
    bgPreset === 'custom_color' ? baseColor : presetMeta.stripeA;
  const stripeColorB =
    bgPreset === 'custom_color' ? baseColor : presetMeta.stripeB;

  const lineStroke =
    bgPreset === 'custom_color'
      ? isLightHex(baseColor)
        ? '#1E293B'
        : '#F8FAFC'
      : presetMeta.lineColor;

  return (
    <g>
      <defs>
        <radialGradient id="cfa-turf-vignette" cx="50%" cy="50%" r="72%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.04)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.22)" />
        </radialGradient>
      </defs>

      {/* Base Fill */}
      <rect x="0" y="0" width={BOARD_STAGE_WIDTH} height={BOARD_STAGE_HEIGHT} fill={baseColor} />

      {/* Custom Uploaded Field Image */}
      {bgPreset === 'custom_image' && appearance?.customImageUrl && (
        <image
          href={appearance.customImageUrl}
          x="0"
          y="0"
          width={BOARD_STAGE_WIDTH}
          height={BOARD_STAGE_HEIGHT}
          preserveAspectRatio="xMidYMid slice"
        />
      )}

      {/* Mown Grass / Court Stripes */}
      {bgPreset !== 'custom_image' && fieldPattern === 'mown' && (
        <g>
          {Array.from({ length: stripeCount }).map((_, idx) => (
            <rect
              key={idx}
              x={idx * stripeWidth}
              y={0}
              width={stripeWidth}
              height={BOARD_STAGE_HEIGHT}
              fill={
                bgPreset === 'custom_color'
                  ? idx % 2 === 0
                    ? 'rgba(255,255,255,0.06)'
                    : 'rgba(0,0,0,0.06)'
                  : idx % 2 === 0
                  ? stripeColorA
                  : stripeColorB
              }
            />
          ))}
        </g>
      )}

      {/* Subtle turf texture dots on grass presets */}
      {(bgPreset === 'turf_dark' || bgPreset === 'grass_bright') && (
        <rect
          x="0"
          y="0"
          width={BOARD_STAGE_WIDTH}
          height={BOARD_STAGE_HEIGHT}
          fill="url(#cfa-turf-vignette)"
        />
      )}

      {/* Pitch Lines */}
      {linesVisible && pitchType !== 'blank_turf' && (
        <PitchLineMarkings pitchType={pitchType} lineColor={lineStroke} lineWidth={3.2} />
      )}

      {/* Blank Turf: subtle reference grid */}
      {(pitchType === 'blank_turf' || !linesVisible) && (
        <g fill={bgPreset === 'white' ? 'rgba(30,41,59,0.2)' : 'rgba(255,255,255,0.18)'}>
          {[200, 400, 600, 800].map((x) =>
            [140, 281, 422].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" />)
          )}
        </g>
      )}
    </g>
  );
};
