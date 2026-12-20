import React from 'react';

interface EditorialSurfaceProps {
  children: React.ReactNode;
  tone?: 'white' | 'ice' | 'navy';
  className?: string;
}

export const EditorialSurface: React.FC<EditorialSurfaceProps> = ({
  children,
  tone = 'white',
  className = '',
}) => {
  const toneClasses =
    tone === 'navy'
      ? 'bg-[#0F2744] text-white border-[#1C3D63]'
      : tone === 'ice'
      ? 'bg-[#EEF4FB] text-[#0F2744] border-[#C7D8EC]'
      : 'bg-white text-[#0F2744] border-[#DCE4EE]';

  return (
    <div className={`rounded-2xl border ${toneClasses} ${className}`}>
      {children}
    </div>
  );
};

interface EditorialSectionHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EditorialSectionHeader: React.FC<EditorialSectionHeaderProps> = ({
  eyebrow,
  title,
  subtitle,
  action,
  className = '',
}) => {
  return (
    <div className={`flex flex-wrap items-end justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89] mb-1">
            {eyebrow}
          </p>
        )}
        <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#0F2744] leading-snug">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs sm:text-[13px] text-[#475D78] mt-0.5 leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

interface EditorialMetricTileProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  footnote?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'white' | 'ice' | 'warm' | 'navy';
  className?: string;
}

export const EditorialMetricTile: React.FC<EditorialMetricTileProps> = ({
  label,
  value,
  unit,
  footnote,
  icon,
  tone = 'white',
  className = '',
}) => {
  const toneClasses =
    tone === 'navy'
      ? 'bg-[#0F2744] text-white border-[#1C3D63]'
      : tone === 'ice' || tone === 'warm'
      ? 'bg-[#EEF4FB] text-[#0F2744] border-[#C7D8EC]'
      : 'bg-white text-[#0F2744] border-[#DCE4EE]';

  const labelColor = tone === 'navy' ? 'text-[#A6BED8]' : 'text-[#475D78]';
  const unitColor = tone === 'navy' ? 'text-[#C7DCF2]' : 'text-[#5C738E]';
  const iconBoxColor =
    tone === 'navy'
      ? 'bg-white/10 text-[#93C5FD]'
      : 'bg-[#EEF4FB] text-[#1D4E89]';

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 transition-colors hover:border-[#1D4E89]/45 ${toneClasses} ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`text-[11px] font-bold uppercase tracking-[0.12em] ${labelColor}`}>
          {label}
        </span>
        {icon && (
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconBoxColor}`}>
            {icon}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight cfa-tabular">
          {value}
        </span>
        {unit && (
          <span className={`text-xs font-bold ${unitColor}`}>
            {unit}
          </span>
        )}
      </div>
      {footnote && (
        <div className={`mt-2 text-xs leading-snug ${labelColor}`}>
          {footnote}
        </div>
      )}
    </div>
  );
};

interface PitchSchematicGraphicProps {
  className?: string;
}

/**
 * Architectural football pitch & tactical telemetry vector illustration
 * in the unified monochrome Royal Navy & Steel Blue editorial palette.
 */
export const PitchSchematicGraphic: React.FC<PitchSchematicGraphicProps> = ({
  className = '',
}) => (
  <svg
    viewBox="0 0 640 360"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="cfaPitchBg" x1="0" y1="0" x2="640" y2="360" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0F2744" />
        <stop offset="55%" stopColor="#163C6B" />
        <stop offset="100%" stopColor="#1D4E89" />
      </linearGradient>
      <linearGradient id="cfaBlueSweep" x1="420" y1="220" x2="640" y2="360" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3B74B5" stopOpacity="0.85" />
        <stop offset="100%" stopColor="#2B6CB0" stopOpacity="0.7" />
      </linearGradient>
    </defs>

    <rect width="640" height="360" rx="24" fill="url(#cfaPitchBg)" />

    {/* Asymmetric athletic tonal sweep */}
    <path d="M430 360 L640 175 L640 360 Z" fill="url(#cfaBlueSweep)" />
    <path d="M398 360 L640 147 L640 163 L416 360 Z" fill="#FFFFFF" fillOpacity="0.18" />

    {/* Crisp tactical football pitch geometry */}
    <rect x="34" y="34" width="572" height="292" rx="14" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" />
    <line x1="320" y1="34" x2="320" y2="326" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" />
    <circle cx="320" cy="180" r="52" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" />
    <circle cx="320" cy="180" r="4" fill="#93C5FD" />

    {/* Penalty box left & right */}
    <rect x="34" y="102" width="78" height="156" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="1.5" />
    <rect x="528" y="102" width="78" height="156" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="1.5" />

    {/* Player movement trajectory vectors */}
    <path
      d="M126 246 C198 206, 250 132, 342 152 C412 167, 454 118, 522 92"
      stroke="#EEF4FB"
      strokeWidth="2.5"
      strokeDasharray="6 5"
      strokeLinecap="round"
    />
    <circle cx="126" cy="246" r="6" fill="#EEF4FB" />
    <circle cx="342" cy="152" r="7" fill="#60A5FA" stroke="#FFFFFF" strokeWidth="2" />
    <circle cx="522" cy="92" r="8" fill="#FFFFFF" />
    <circle cx="522" cy="92" r="15" stroke="#93C5FD" strokeOpacity="0.7" strokeWidth="2" />

    {/* Subtle telemetry arc rings */}
    <circle cx="522" cy="92" r="34" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="1" strokeDasharray="3 4" />
  </svg>
);
