import React, { useState } from 'react';
import { Archive, ArrowRight, Edit, RotateCcw, Trash2, User as UserIcon } from 'lucide-react';
import { Player, Team } from '../../types/database.ts';
import { calculateAge, formatIndonesianDate } from '../../utils/formatters.ts';
import {
  PlayerAttributeProfile,
  getPositionCategory,
  getPositionCategoryLabel,
  getPositionShortCode,
  splitPlayerDisplayName,
} from '../../utils/playerAttributes.ts';
import { resolvePlayerCategory } from '../../utils/playerCategories.ts';

interface PlayerPortraitProps {
  player: Player;
  className?: string;
  size?: 'list' | 'spotlight';
  isSelected?: boolean;
}

const PlayerPortrait: React.FC<PlayerPortraitProps> = ({
  player,
  className = '',
  size = 'list',
  isSelected = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (player.nickname || player.fullName || 'A').charAt(0).toUpperCase();

  if (player.photoUrl && !imgFailed) {
    return (
      <img
        src={player.photoUrl}
        alt={player.fullName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`object-cover object-top ${className}`}
      />
    );
  }

  const jerseyText =
    player.jerseyNumber !== undefined && player.jerseyNumber !== null
      ? `#${player.jerseyNumber}`
      : initial;

  return (
    <div
      className={`flex flex-col items-center justify-center select-none ${
        size === 'spotlight'
          ? 'bg-gradient-to-b from-white/14 to-white/4 text-white border border-white/15'
          : isSelected
          ? 'bg-white/12 text-white border border-white/15'
          : 'bg-gradient-to-br from-[#EEF4FB] to-[#D9E9F2] text-[#0F2744] border border-[#C7D8EC]'
      } ${className}`}
    >
      <UserIcon
        className={size === 'spotlight' ? 'w-12 h-12 opacity-80 mb-1' : 'w-6 h-6 opacity-75'}
      />
      <span
        className={`font-display font-black tracking-tight cfa-tabular ${
          size === 'spotlight' ? 'text-lg opacity-90' : 'text-[11px] opacity-80 mt-0.5'
        }`}
      >
        {jerseyText}
      </span>
    </div>
  );
};

interface PlayerSquadListCardProps {
  player: Player;
  team?: Team;
  isSelected: boolean;
  onSelect: () => void;
  onOpenDetail: () => void;
}

export const PlayerSquadListCard: React.FC<PlayerSquadListCardProps> = ({
  player,
  team,
  isSelected,
  onSelect,
  onOpenDetail,
}) => {
  const age = calculateAge(player.birthDate);
  const { given, family } = splitPlayerDisplayName(player.fullName);
  const posCode = getPositionShortCode(player.primaryPosition);
  const teamShortLabel =
    team?.code === 'TIM_B'
      ? 'Tim B'
      : team?.code === 'TIM_A'
      ? 'Tim A'
      : team?.name || 'Tim B';
  const displayJersey =
    player.jerseyNumber !== undefined && player.jerseyNumber !== null
      ? String(player.jerseyNumber)
      : '—';
  const resolvedCat = resolvePlayerCategory(player);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      onClick={onSelect}
      onDoubleClick={onOpenDetail}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group relative rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4 border transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4E89] ${
        isSelected
          ? 'bg-gradient-to-br from-[#0F2C45] via-[#175B7A] to-[#1D4E89] border-[#175B7A] text-white shadow-lg'
          : 'bg-white border-[#DCE4EE] hover:border-[#1D4E89]/60 text-[#0F2744] shadow-2xs'
      }`}
    >
      <div className="flex items-center gap-4">
        {/* Left Athlete Portrait */}
        <div
          className={`w-16 h-20 sm:w-20 sm:h-24 rounded-xl overflow-hidden shrink-0 ${
            isSelected ? 'bg-white/10' : 'bg-[#EEF4FB]'
          }`}
        >
          <PlayerPortrait
            player={player}
            size="list"
            isSelected={isSelected}
            className="w-full h-full rounded-xl"
          />
        </div>

        {/* Center Identity + 3-Column Metadata */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {given && (
                <p
                  className={`text-xs sm:text-[13px] font-medium leading-tight truncate ${
                    isSelected ? 'text-[#C7DCF2]' : 'text-[#475D78]'
                  }`}
                >
                  {given}
                </p>
              )}
              <h3
                className={`font-display text-base sm:text-lg font-extrabold leading-tight truncate ${
                  isSelected ? 'text-white' : 'text-[#0F2744]'
                }`}
              >
                {family}
              </h3>
              <div className="mt-1 flex items-center gap-1.5">
                <span
                  title={`${resolvedCat.meta.label} · ${resolvedCat.meta.description}`}
                  className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide border ${
                    isSelected
                      ? `${resolvedCat.meta.onDarkBg} ${resolvedCat.meta.onDarkText} ${resolvedCat.meta.onDarkBorder}`
                      : `${resolvedCat.meta.badgeBg} ${resolvedCat.meta.badgeText} ${resolvedCat.meta.badgeBorder}`
                  }`}
                >
                  {resolvedCat.meta.label}
                </span>
              </div>
            </div>

            {/* Outlined Jersey Number (matching CoachPro squad card) */}
            <span
              aria-label={
                player.jerseyNumber !== undefined
                  ? `Nomor punggung ${player.jerseyNumber}`
                  : 'Tanpa nomor punggung'
              }
              style={{
                WebkitTextStroke: isSelected
                  ? '1.4px rgba(255, 255, 255, 0.5)'
                  : '1.4px #CBD5E1',
                color: 'transparent',
              }}
              className="font-display text-3xl sm:text-4xl font-black leading-none select-none shrink-0 cfa-tabular pr-0.5"
            >
              {displayJersey}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-4 mt-3">
            <div className="min-w-0">
              <span
                className={`block text-[9px] font-bold uppercase tracking-[0.12em] ${
                  isSelected ? 'text-white/65' : 'text-[#829AB1]'
                }`}
              >
                Usia
              </span>
              <span
                className={`block text-xs font-semibold mt-0.5 cfa-tabular truncate ${
                  isSelected ? 'text-white' : 'text-[#0F2744]'
                }`}
              >
                {age.years > 0 ? `${age.years} thn` : player.birthYear}
              </span>
            </div>

            <div className="min-w-0">
              <span
                className={`block text-[9px] font-bold uppercase tracking-[0.12em] ${
                  isSelected ? 'text-white/65' : 'text-[#829AB1]'
                }`}
              >
                Tim
              </span>
              <span
                className={`block text-xs font-semibold mt-0.5 truncate ${
                  isSelected ? 'text-white' : 'text-[#0F2744]'
                }`}
              >
                {teamShortLabel}
              </span>
            </div>

            <div className="min-w-0">
              <span
                className={`block text-[9px] font-bold uppercase tracking-[0.12em] ${
                  isSelected ? 'text-white/65' : 'text-[#829AB1]'
                }`}
              >
                Posisi
              </span>
              <span
                title={player.primaryPosition}
                className={`block text-xs font-bold mt-0.5 truncate ${
                  isSelected ? 'text-white' : 'text-[#0F2744]'
                }`}
              >
                {posCode}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface PlayerSpotlightCardProps {
  player: Player;
  team?: Team;
  profile: PlayerAttributeProfile;
  canManagePlayers: boolean;
  onOpenDetail: (player: Player) => void;
  onEdit: (player: Player) => void;
  onArchive: (player: Player) => void;
  onDelete: (player: Player) => void;
}

export const PlayerSpotlightCard: React.FC<PlayerSpotlightCardProps> = ({
  player,
  team,
  profile,
  canManagePlayers,
  onOpenDetail,
  onEdit,
  onArchive,
  onDelete,
}) => {
  const age = calculateAge(player.birthDate);
  const category = getPositionCategory(player.primaryPosition);
  const categoryLabel = getPositionCategoryLabel(category).toUpperCase();
  const posCode = getPositionShortCode(player.primaryPosition);
  const { given, family } = splitPlayerDisplayName(player.fullName);
  const resolvedCat = resolvePlayerCategory(player);

  const getBarToneClass = (score: number | null) => {
    if (score === null) return 'bg-[#DCE4EE]';
    if (score >= 75) return 'bg-gradient-to-r from-[#1D4E89] to-[#FBBF24]';
    if (score >= 55) return 'bg-gradient-to-r from-[#1D4E89] to-[#6366F1]';
    return 'bg-gradient-to-r from-[#EF4444] to-[#FB7185]';
  };

  return (
    <article className="rounded-3xl overflow-hidden bg-white border border-[#DCE4EE] shadow-xl">
      {/* Top Deep-Gradient Header Block */}
      <div className="relative bg-gradient-to-br from-[#0B2239] via-[#155675] to-[#1D4E89] text-white px-5 pt-5 pb-0 sm:px-6 sm:pt-5 overflow-hidden">
        {/* Subtle geometric sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/6 blur-2xl"
        />

        <div className="relative flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5">
          {/* Tall Portrait Flush to Bottom Header Edge */}
          <div className="w-28 h-36 sm:w-34 sm:h-44 rounded-t-2xl overflow-hidden shrink-0 self-center sm:self-end shadow-lg">
            <PlayerPortrait
              player={player}
              size="spotlight"
              className="w-full h-full rounded-t-2xl"
            />
          </div>

          {/* Right Athlete Headline & Metadata Grid */}
          <div className="flex-1 min-w-0 pb-4 sm:pb-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.16em] text-[#C7DCF2]">
                  {categoryLabel}
                </span>
                <span
                  title={`${resolvedCat.meta.label} (Kelahiran ${resolvedCat.meta.birthYearLabel}) — ${resolvedCat.meta.description}`}
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wider border ${resolvedCat.meta.onDarkBg} ${resolvedCat.meta.onDarkText} ${resolvedCat.meta.onDarkBorder}`}
                >
                  {resolvedCat.meta.label}
                </span>
              </div>
              {player.jerseyNumber !== undefined && player.jerseyNumber !== null && (
                <span className="font-mono text-xs font-bold text-[#1D4E89] cfa-tabular bg-white/90 px-1.5 py-0.5 rounded-md">
                  #{player.jerseyNumber}
                </span>
              )}
            </div>

            <div className="mt-1">
              {given && (
                <p className="font-display text-base sm:text-lg font-medium text-white/90 leading-tight">
                  {given}
                </p>
              )}
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight [text-wrap:balance]">
                {family}
              </h2>
            </div>

            <p className="text-[11px] font-mono text-white/75 mt-1 truncate">
              {player.id} · "{player.nickname}" · {team?.name || 'Tim B'}
            </p>

            <div className="border-t border-white/20 my-3" />

            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-white/65">
                  Usia
                </span>
                <span className="block text-sm font-bold text-white mt-0.5 cfa-tabular">
                  {age.years > 0 ? `${age.years} thn` : player.birthYear}
                </span>
              </div>
              <div>
                <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-white/65">
                  Kaki Dominan
                </span>
                <span className="block text-sm font-bold text-white mt-0.5 truncate">
                  {player.dominantFoot}
                </span>
              </div>
              <div>
                <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-white/65">
                  Posisi
                </span>
                <span
                  title={player.primaryPosition}
                  className="block text-sm font-bold text-white mt-0.5 truncate"
                >
                  {posCode}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Clean White Performance Attributes Panel */}
      <div className="p-4 sm:p-5 bg-white space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475D78]">
          <span className="font-bold text-[#0F2744]">Ringkasan Atribut &amp; Evaluasi</span>
          <span className="cfa-tabular">
            {profile.evaluationsCount} observasi · Kehadiran {profile.attendanceRate}% ·{' '}
            {player.status === 'active' ? 'Aktif' : 'Arsip'}
          </span>
        </div>

        <div className="space-y-2.5">
          {profile.metrics.map((metric) => {
            const widthPct = metric.score !== null ? Math.max(4, Math.min(100, metric.score)) : 0;
            return (
              <div key={metric.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px]">
                  <span className="font-semibold text-[#0F2744]">{metric.label}</span>
                  <div className="flex items-center gap-1.5 cfa-tabular shrink-0">
                    {metric.trend === 'up' && (
                      <span
                        aria-label="Meningkat dibanding evaluasi sebelumnya"
                        className="text-[10px] text-[#16A34A] leading-none"
                      >
                        ▲
                      </span>
                    )}
                    {metric.trend === 'down' && (
                      <span
                        aria-label="Menurun dibanding evaluasi sebelumnya"
                        className="text-[10px] text-[#E11D48] leading-none"
                      >
                        ▼
                      </span>
                    )}
                    <span
                      className={`font-display text-sm font-extrabold ${
                        metric.score !== null ? 'text-[#0F2744]' : 'text-[#A6BED8]'
                      }`}
                    >
                      {metric.score !== null ? metric.score : '—'}
                    </span>
                  </div>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[#EEF4FB] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${getBarToneClass(
                      metric.score
                    )}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {!profile.hasData && (
          <p className="text-[11px] text-[#627D98] leading-relaxed">
            Belum ada catatan observasi atau kehadiran untuk atlet ini. Skor atribut akan terisi
            otomatis setelah evaluasi dan presensi dicatat.
          </p>
        )}

        {/* Target & Action Footer */}
        {player.individualTarget && (
          <div className="pt-3 border-t border-[#E2E8F0] text-xs text-[#475D78]">
            <span className="font-bold text-[#0F2744]">Target Fokus:</span>{' '}
            <span>{player.individualTarget}</span>
          </div>
        )}

        <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-[#627D98]">
            Bergabung {formatIndonesianDate(player.joinDate)}
          </span>

          <div className="flex items-center gap-1.5">
            {canManagePlayers && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(player)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[#DCE4EE] text-[#1D4E89] hover:bg-[#EEF4FB] transition-colors cursor-pointer"
                  title="Edit Pemain"
                >
                  <Edit className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onArchive(player)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[#DCE4EE] text-[#D97706] hover:bg-amber-50 transition-colors cursor-pointer"
                  title={player.status === 'active' ? 'Arsipkan Pemain' : 'Pulihkan Pemain'}
                >
                  {player.status === 'active' ? (
                    <Archive className="w-4 h-4" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(player)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[#DCE4EE] text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  title="Hapus Permanen"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onOpenDetail(player)}
              className="min-h-[38px] px-4 py-2 rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Lihat Rapor Lengkap</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
