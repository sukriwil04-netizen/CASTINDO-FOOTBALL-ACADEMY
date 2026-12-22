import { Player } from '../types/database.ts';

export type PositionGroupKey = 'goalkeeper' | 'defender' | 'midfielder' | 'forward' | 'other';

export interface PositionGroupMeta {
  key: PositionGroupKey;
  label: string;
  shortLabel: string;
  order: number;
}

export const POSITION_GROUP_ORDER: PositionGroupKey[] = [
  'goalkeeper',
  'defender',
  'midfielder',
  'forward',
  'other',
];

export const POSITION_GROUP_META: Record<PositionGroupKey, PositionGroupMeta> = {
  goalkeeper: {
    key: 'goalkeeper',
    label: 'Penjaga Gawang (Goalkeeper)',
    shortLabel: 'Kiper',
    order: 0,
  },
  defender: {
    key: 'defender',
    label: 'Bek (Defender)',
    shortLabel: 'Bek',
    order: 1,
  },
  midfielder: {
    key: 'midfielder',
    label: 'Gelandang (Midfielder)',
    shortLabel: 'Gelandang',
    order: 2,
  },
  forward: {
    key: 'forward',
    label: 'Penyerang (Forward)',
    shortLabel: 'Penyerang',
    order: 3,
  },
  other: {
    key: 'other',
    label: 'Posisi Lainnya',
    shortLabel: 'Lainnya',
    order: 4,
  },
};

/**
 * Classifies an athlete's primaryPosition from Firestore into one of the four
 * standard CFA position groups (Goalkeeper, Defender, Midfielder, Forward).
 * Falls back to 'other' so no athlete is ever dropped from attendance lists.
 */
export function classifyPlayerPositionGroup(
  primaryPosition: string | undefined | null
): PositionGroupKey {
  const raw = (primaryPosition || '').toLowerCase().trim();
  if (!raw) return 'other';

  // Goalkeeper
  if (
    raw.includes('kiper') ||
    raw.includes('penjaga gawang') ||
    raw.includes('goalkeeper') ||
    raw.includes('goalie') ||
    /\bgk\b/.test(raw)
  ) {
    return 'goalkeeper';
  }

  // Midfielder — check defensive/attacking midfield BEFORE defender/forward
  // so "Gelandang Bertahan" and "Gelandang Serang" always map to Midfielder.
  if (
    raw.includes('gelandang') ||
    raw.includes('midfield') ||
    raw.includes('pivot') ||
    raw.includes('playmaker') ||
    /\b(cm|cdm|cam|dm|am|lm|rm)\b/.test(raw)
  ) {
    return 'midfielder';
  }

  // Defender
  if (
    raw.includes('bek') ||
    raw.includes('defender') ||
    raw.includes('center back') ||
    raw.includes('centre back') ||
    raw.includes('full back') ||
    raw.includes('wing back') ||
    raw.includes('right back') ||
    raw.includes('left back') ||
    raw.includes('stopper') ||
    raw.includes('libero') ||
    /\b(cb|rb|lb|rwb|lwb|df)\b/.test(raw)
  ) {
    return 'defender';
  }

  // Forward
  if (
    raw.includes('penyerang') ||
    raw.includes('striker') ||
    raw.includes('winger') ||
    raw.includes('forward') ||
    raw.includes('sayap') ||
    raw.includes('attacker') ||
    /\b(st|cf|lw|rw|ss|fw)\b/.test(raw)
  ) {
    return 'forward';
  }

  return 'other';
}

/**
 * Resolves numeric birth year from player.birthYear or player.birthDate.
 */
export function resolvePlayerBirthYear(player: Pick<Player, 'birthYear' | 'birthDate'>): number | null {
  if (typeof player.birthYear === 'number' && Number.isFinite(player.birthYear) && player.birthYear > 1900) {
    return player.birthYear;
  }
  const fromDate = Number.parseInt((player.birthDate || '').slice(0, 4), 10);
  if (Number.isFinite(fromDate) && fromDate > 1900) {
    return fromDate;
  }
  return null;
}

/**
 * Deduplicates players by id defensively so no athlete appears twice.
 */
export function deduplicatePlayersById(players: Player[]): Player[] {
  const seen = new Set<string>();
  const result: Player[] = [];
  for (const player of players) {
    if (!player || !player.id || seen.has(player.id)) continue;
    seen.add(player.id);
    result.push(player);
  }
  return result;
}

export interface GroupedPlayersBucket {
  key: PositionGroupKey;
  meta: PositionGroupMeta;
  players: Player[];
}

/**
 * Groups players dynamically by their primaryPosition and sorts alphabetically
 * by fullName inside each group.
 */
export function groupPlayersByPosition(
  players: Player[],
  options?: { includeEmptyCoreGroups?: boolean }
): GroupedPlayersBucket[] {
  const uniquePlayers = deduplicatePlayersById(players);
  const buckets: Record<PositionGroupKey, Player[]> = {
    goalkeeper: [],
    defender: [],
    midfielder: [],
    forward: [],
    other: [],
  };

  for (const player of uniquePlayers) {
    const groupKey = classifyPlayerPositionGroup(player.primaryPosition);
    buckets[groupKey].push(player);
  }

  for (const key of POSITION_GROUP_ORDER) {
    buckets[key].sort((a, b) =>
      (a.fullName || '').localeCompare(b.fullName || '', 'id', { sensitivity: 'base' })
    );
  }

  const includeEmptyCore = Boolean(options?.includeEmptyCoreGroups);
  return POSITION_GROUP_ORDER.filter((key) => {
    if (key === 'other') return buckets.other.length > 0;
    return includeEmptyCore || buckets[key].length > 0;
  }).map((key) => ({
    key,
    meta: POSITION_GROUP_META[key],
    players: buckets[key],
  }));
}

/**
 * Checks whether a player matches the search query across full name, nickname, or ID.
 */
export function playerMatchesAttendanceSearch(player: Player, queryText: string): boolean {
  const q = queryText.toLowerCase().trim();
  if (!q) return true;
  return (
    (player.fullName || '').toLowerCase().includes(q) ||
    (player.nickname || '').toLowerCase().includes(q) ||
    (player.id || '').toLowerCase().includes(q)
  );
}
