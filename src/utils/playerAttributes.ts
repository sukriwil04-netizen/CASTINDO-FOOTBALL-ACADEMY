import {
  MotorTestResult,
  TechnicalTacticalEvaluation,
  TrainingLoadRecord,
} from '../types/database.ts';

export type PositionCategory =
  | 'all'
  | 'attackers'
  | 'midfielders'
  | 'defenders'
  | 'goalkeepers';

export interface PlayerAttributeMetric {
  key: 'athleticism' | 'finishing' | 'technical' | 'defending' | 'mentality' | 'passing';
  label: string;
  score: number | null;
  trend: 'up' | 'down' | null;
}

export interface PlayerAttributeProfile {
  metrics: PlayerAttributeMetric[];
  evaluationsCount: number;
  attendanceRate: number;
  hasData: boolean;
}

export function getPositionCategory(primaryPosition?: string): Exclude<PositionCategory, 'all'> {
  const pos = (primaryPosition || '').toLowerCase();
  if (pos.includes('kiper') || pos.includes('goalkeeper') || pos === 'gk') {
    return 'goalkeepers';
  }
  if (
    pos.includes('bek') ||
    pos.includes('defender') ||
    pos.includes('cb') ||
    pos.includes('rb') ||
    pos.includes('lb')
  ) {
    return 'defenders';
  }
  if (
    pos.includes('penyerang') ||
    pos.includes('striker') ||
    pos.includes('forward') ||
    pos.includes('sayap') && !pos.includes('bek')
  ) {
    return 'attackers';
  }
  return 'midfielders';
}

export function getPositionCategoryLabel(category: Exclude<PositionCategory, 'all'>): string {
  switch (category) {
    case 'goalkeepers':
      return 'Kiper';
    case 'defenders':
      return 'Bek';
    case 'midfielders':
      return 'Gelandang';
    case 'attackers':
      return 'Penyerang';
  }
}

export function getPositionShortCode(primaryPosition?: string): string {
  const pos = (primaryPosition || '').toLowerCase();
  if (pos.includes('kiper')) return 'GK';
  if (pos.includes('bek tengah')) return 'CB';
  if (pos.includes('bek sayap kanan')) return 'RB';
  if (pos.includes('bek sayap kiri')) return 'LB';
  if (pos.includes('bek')) return 'DF';
  if (pos.includes('gelandang bertahan')) return 'CDM';
  if (pos.includes('gelandang serang')) return 'CAM';
  if (pos.includes('gelandang')) return 'CM';
  if (pos.includes('penyerang sayap')) return 'WG';
  if (pos.includes('penyerang tengah')) return 'ST';
  if (pos.includes('penyerang')) return 'FW';
  return (primaryPosition || 'PLY').slice(0, 3).toUpperCase();
}

export function splitPlayerDisplayName(fullName?: string): {
  given: string;
  family: string;
} {
  const clean = (fullName || 'Atlet Akademi').trim().replace(/\s+/g, ' ');
  const parts = clean.split(' ');
  if (parts.length <= 1) {
    return { given: '', family: clean };
  }
  return {
    given: parts.slice(0, -1).join(' '),
    family: parts[parts.length - 1],
  };
}

function averageScaleTo100(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 4);
  if (valid.length === 0) return null;
  const mean = valid.reduce((sum, v) => sum + v, 0) / valid.length;
  return Math.round((mean / 4) * 100);
}

function computeEvalDomainScores(ev: TechnicalTacticalEvaluation) {
  return {
    technical: averageScaleTo100([ev.dribblingScore, ev.ballControlScore, ev.firstTouchScore]),
    finishing: averageScaleTo100([ev.finishingScore, ev.oneVsOneScore, ev.ballShieldingScore]),
    defending: averageScaleTo100([ev.defendingPositionScore, ev.transitionScore]),
    mentality: averageScaleTo100([
      ev.decisionMakingScore,
      ev.bodyOrientationScore,
      ev.understanding7v7Score,
    ]),
    passing: averageScaleTo100([
      ev.passingScore,
      ev.supportAfterPassScore,
      ev.spaceUtilizationScore,
    ]),
  };
}

function computeTrend(latest: number | null, previous: number | null): 'up' | 'down' | null {
  if (latest === null || previous === null) return null;
  const diff = latest - previous;
  if (diff >= 3) return 'up';
  if (diff <= -3) return 'down';
  return null;
}

export function computePlayerAttributeProfile(params: {
  playerId: string;
  evaluations: TechnicalTacticalEvaluation[];
  motorTestResults: MotorTestResult[];
  trainingLoads: TrainingLoadRecord[];
  attendanceStats: {
    totalSessions: number;
    percentage: number;
  };
}): PlayerAttributeProfile {
  const { playerId, evaluations, motorTestResults, trainingLoads, attendanceStats } = params;

  const playerEvals = evaluations
    .filter((e) => e && e.playerId === playerId)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const latestEval = playerEvals[0] || null;
  const prevEval = playerEvals[1] || null;

  const latestDomains = latestEval ? computeEvalDomainScores(latestEval) : null;
  const prevDomains = prevEval ? computeEvalDomainScores(prevEval) : null;

  const playerTestsCount = motorTestResults.filter((r) => r && r.playerId === playerId).length;
  const playerLoads = trainingLoads.filter(
    (l) => l && l.playerId === playerId && typeof l.trainingLoad === 'number' && l.trainingLoad > 0
  );

  // Atletik & Fisik: grounded strictly in real attendance rate + logged motor tests / load participation
  let athleticismScore: number | null = null;
  if (attendanceStats.totalSessions > 0 || playerTestsCount > 0 || playerLoads.length > 0) {
    const attPart = attendanceStats.totalSessions > 0 ? attendanceStats.percentage : 0;
    const testBonus = Math.min(playerTestsCount * 4, 12);
    const loadConsistency = playerLoads.length > 0 ? Math.min(8, playerLoads.length * 2) : 0;
    const base =
      attendanceStats.totalSessions > 0
        ? Math.round(attPart * 0.8 + testBonus + loadConsistency)
        : Math.min(100, 50 + testBonus + loadConsistency * 2);
    athleticismScore = Math.max(0, Math.min(100, base));
  }

  const metrics: PlayerAttributeMetric[] = [
    {
      key: 'athleticism',
      label: 'Atletik & Fisik',
      score: athleticismScore,
      trend: null,
    },
    {
      key: 'finishing',
      label: 'Penyelesaian & 1v1',
      score: latestDomains?.finishing ?? null,
      trend: computeTrend(latestDomains?.finishing ?? null, prevDomains?.finishing ?? null),
    },
    {
      key: 'technical',
      label: 'Kemampuan Teknik',
      score: latestDomains?.technical ?? null,
      trend: computeTrend(latestDomains?.technical ?? null, prevDomains?.technical ?? null),
    },
    {
      key: 'defending',
      label: 'Prinsip Bertahan',
      score: latestDomains?.defending ?? null,
      trend: computeTrend(latestDomains?.defending ?? null, prevDomains?.defending ?? null),
    },
    {
      key: 'mentality',
      label: 'Mentalitas & Taktik',
      score: latestDomains?.mentality ?? null,
      trend: computeTrend(latestDomains?.mentality ?? null, prevDomains?.mentality ?? null),
    },
    {
      key: 'passing',
      label: 'Passing & Visi Ruang',
      score: latestDomains?.passing ?? null,
      trend: computeTrend(latestDomains?.passing ?? null, prevDomains?.passing ?? null),
    },
  ];

  return {
    metrics,
    evaluationsCount: playerEvals.length,
    attendanceRate: attendanceStats.percentage,
    hasData: metrics.some((m) => m.score !== null),
  };
}
