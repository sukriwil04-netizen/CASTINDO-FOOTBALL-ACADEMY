import type {
  BoardEaseType,
  BoardPoint,
  CoachBoardElement,
  CoachBoardFrame,
  FormationNode,
} from '../types/database.ts';

export const BOARD_STAGE_WIDTH = 1000;
export const BOARD_STAGE_HEIGHT = 562.5;

export const BOARD_COLOR_PALETTE: string[] = [
  '#FFFFFF',
  '#000000',
  '#B91C1C',
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#84CC16',
  '#16A34A',
  '#38BDF8',
  '#2563EB',
  '#1E3A8A',
  '#7E22CE',
];

export const PLAYER_TEAM_PRESETS: Array<{
  id: string;
  label: string;
  color: string;
  outlineColor: string;
}> = [
  { id: 'cfa-navy', label: 'Castindo Navy', color: '#1D4E89', outlineColor: '#FFFFFF' },
  { id: 'cfa-white', label: 'Tim B Putih', color: '#FFFFFF', outlineColor: '#0F2744' },
  { id: 'opponent-red', label: 'Lawan Merah', color: '#DC2626', outlineColor: '#FFFFFF' },
  { id: 'gk-yellow', label: 'Kiper / Netral', color: '#FACC15', outlineColor: '#111827' },
];

export function createBoardId(prefix = 'el'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function clampBoardCoord(x: number, y: number): BoardPoint {
  return {
    x: Math.max(12, Math.min(BOARD_STAGE_WIDTH - 12, Math.round(x * 10) / 10)),
    y: Math.max(12, Math.min(BOARD_STAGE_HEIGHT - 12, Math.round(y * 10) / 10)),
  };
}

export function applyBoardEase(t: number, ease: BoardEaseType): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (ease === 'linear') return clamped;
  if (ease === 'ease-out') {
    return 1 - Math.pow(1 - clamped, 3);
  }
  // ease-in-out cubic
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function interpolateBoardElements(
  fromElements: CoachBoardElement[],
  toElements: CoachBoardElement[],
  rawProgress: number,
  ease: BoardEaseType = 'ease-in-out'
): CoachBoardElement[] {
  const t = applyBoardEase(rawProgress, ease);
  const fromMap = new Map(fromElements.map((el) => [el.id, el]));

  return toElements.map((target) => {
    const source = fromMap.get(target.id);
    if (!source || source.kind !== target.kind) {
      return target;
    }

    if (target.kind === 'player' && source.kind === 'player') {
      return {
        ...target,
        x: lerp(source.x, target.x, t),
        y: lerp(source.y, target.y, t),
        scale: lerp(source.scale ?? 1, target.scale ?? 1, t),
      };
    }

    if (target.kind === 'equipment' && source.kind === 'equipment') {
      return {
        ...target,
        x: lerp(source.x, target.x, t),
        y: lerp(source.y, target.y, t),
        scale: lerp(source.scale, target.scale, t),
        rotation: lerp(source.rotation, target.rotation, t),
      };
    }

    if (target.kind === 'text' && source.kind === 'text') {
      return {
        ...target,
        x: lerp(source.x, target.x, t),
        y: lerp(source.y, target.y, t),
      };
    }

    if (target.kind === 'area' && source.kind === 'area') {
      return {
        ...target,
        x: lerp(source.x, target.x, t),
        y: lerp(source.y, target.y, t),
        width: lerp(source.width, target.width, t),
        height: lerp(source.height, target.height, t),
        rotation: lerp(source.rotation ?? 0, target.rotation ?? 0, t),
      };
    }

    if (
      target.kind === 'line' &&
      source.kind === 'line' &&
      source.points.length === target.points.length
    ) {
      return {
        ...target,
        points: target.points.map((pt, idx) => ({
          x: lerp(source.points[idx].x, pt.x, t),
          y: lerp(source.points[idx].y, pt.y, t),
        })),
      };
    }

    if (
      target.kind === 'formation' &&
      source.kind === 'formation' &&
      source.nodes.length === target.nodes.length
    ) {
      return {
        ...target,
        nodes: target.nodes.map((node, idx): FormationNode => ({
          ...node,
          x: lerp(source.nodes[idx].x, node.x, t),
          y: lerp(source.nodes[idx].y, node.y, t),
        })),
      };
    }

    return target;
  });
}

export function cloneFrameElements(elements: CoachBoardElement[]): CoachBoardElement[] {
  return elements.map((el) => {
    if (el.kind === 'line' || el.kind === 'freehand') {
      return { ...el, points: el.points.map((p) => ({ ...p })) };
    }
    if (el.kind === 'formation') {
      return { ...el, nodes: el.nodes.map((n) => ({ ...n })) };
    }
    return { ...el };
  });
}

export function createEmptyFrame(durationSec = 1.0): CoachBoardFrame {
  return {
    id: createBoardId('frm'),
    durationSec,
    ease: 'ease-in-out',
    elements: [],
  };
}

export type TacticalFormationPresetId = '7v7_231' | '7v7_321' | '9v9_332' | 'rondo_4v2';

export function buildFormationPresetElements(
  preset: TacticalFormationPresetId
): CoachBoardElement[] {
  if (preset === '7v7_231') {
    const coords: Array<{ x: number; y: number; num: number }> = [
      { x: 215, y: 281, num: 1 },
      { x: 350, y: 185, num: 4 },
      { x: 350, y: 377, num: 5 },
      { x: 525, y: 120, num: 7 },
      { x: 515, y: 281, num: 8 },
      { x: 525, y: 442, num: 11 },
      { x: 695, y: 281, num: 9 },
    ];
    return [
      ...coords.map((c) => ({
        id: createBoardId('pl'),
        kind: 'player' as const,
        variant: 'circle' as const,
        x: c.x,
        y: c.y,
        number: c.num,
        color: c.num === 1 ? '#FACC15' : '#1D4E89',
        outlineColor: '#FFFFFF',
        scale: 1,
        opacity: 1,
      })),
      {
        id: createBoardId('eq'),
        kind: 'equipment',
        equipment: 'ball_classic',
        x: 545,
        y: 281,
        scale: 1,
        rotation: 0,
        opacity: 1,
      },
    ];
  }

  if (preset === '7v7_321') {
    const coords = [
      { x: 215, y: 281, num: 1 },
      { x: 360, y: 135, num: 2 },
      { x: 345, y: 281, num: 4 },
      { x: 360, y: 427, num: 3 },
      { x: 530, y: 205, num: 6 },
      { x: 530, y: 357, num: 8 },
      { x: 690, y: 281, num: 9 },
    ];
    return coords.map((c) => ({
      id: createBoardId('pl'),
      kind: 'player' as const,
      variant: 'circle' as const,
      x: c.x,
      y: c.y,
      number: c.num,
      color: c.num === 1 ? '#FACC15' : '#1D4E89',
      outlineColor: '#FFFFFF',
      scale: 1,
      opacity: 1,
    }));
  }

  if (preset === '9v9_332') {
    const coords = [
      { x: 180, y: 281, num: 1 },
      { x: 325, y: 145, num: 2 },
      { x: 310, y: 281, num: 4 },
      { x: 325, y: 417, num: 3 },
      { x: 495, y: 140, num: 7 },
      { x: 480, y: 281, num: 8 },
      { x: 495, y: 422, num: 11 },
      { x: 660, y: 215, num: 9 },
      { x: 660, y: 347, num: 10 },
    ];
    return coords.map((c) => ({
      id: createBoardId('pl'),
      kind: 'player' as const,
      variant: 'jersey' as const,
      x: c.x,
      y: c.y,
      number: c.num,
      color: c.num === 1 ? '#FACC15' : '#1D4E89',
      outlineColor: '#FFFFFF',
      scale: 1,
      opacity: 1,
    }));
  }

  // rondo_4v2
  return [
    {
      id: createBoardId('area'),
      kind: 'area',
      style: 'dashed_rect',
      x: 340,
      y: 140,
      width: 320,
      height: 280,
      rotation: 0,
      strokeColor: '#FACC15',
      fillColor: 'transparent',
      strokeWidth: 3,
      opacity: 0.9,
    },
    { id: createBoardId('eq'), kind: 'equipment', equipment: 'cone_orange', x: 340, y: 140, scale: 0.9, rotation: 0, opacity: 1 },
    { id: createBoardId('eq'), kind: 'equipment', equipment: 'cone_orange', x: 660, y: 140, scale: 0.9, rotation: 0, opacity: 1 },
    { id: createBoardId('eq'), kind: 'equipment', equipment: 'cone_orange', x: 340, y: 420, scale: 0.9, rotation: 0, opacity: 1 },
    { id: createBoardId('eq'), kind: 'equipment', equipment: 'cone_orange', x: 660, y: 420, scale: 0.9, rotation: 0, opacity: 1 },
    { id: createBoardId('pl'), kind: 'player', variant: 'circle', x: 500, y: 130, number: 6, color: '#2563EB', outlineColor: '#FFFFFF', scale: 1, opacity: 1 },
    { id: createBoardId('pl'), kind: 'player', variant: 'circle', x: 670, y: 280, number: 7, color: '#2563EB', outlineColor: '#FFFFFF', scale: 1, opacity: 1 },
    { id: createBoardId('pl'), kind: 'player', variant: 'circle', x: 500, y: 430, number: 8, color: '#2563EB', outlineColor: '#FFFFFF', scale: 1, opacity: 1 },
    { id: createBoardId('pl'), kind: 'player', variant: 'circle', x: 330, y: 280, number: 11, color: '#2563EB', outlineColor: '#FFFFFF', scale: 1, opacity: 1 },
    { id: createBoardId('pl'), kind: 'player', variant: 'circle', x: 465, y: 245, number: 4, color: '#EF4444', outlineColor: '#FFFFFF', scale: 1, opacity: 1 },
    { id: createBoardId('pl'), kind: 'player', variant: 'circle', x: 535, y: 315, number: 5, color: '#EF4444', outlineColor: '#FFFFFF', scale: 1, opacity: 1 },
    { id: createBoardId('eq'), kind: 'equipment', equipment: 'ball_classic', x: 472, y: 158, scale: 0.95, rotation: 0, opacity: 1 },
  ];
}

export async function exportSvgElementToPng(
  svgElement: SVGSVGElement,
  filename: string
): Promise<void> {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(BOARD_STAGE_WIDTH * 2));
  clone.setAttribute('height', String(BOARD_STAGE_HEIGHT * 2));

  const svgData = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Gagal merender SVG ke PNG'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = BOARD_STAGE_WIDTH * 2;
    canvas.height = BOARD_STAGE_HEIGHT * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context tidak tersedia');

    ctx.fillStyle = '#1E4618';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function formatTrainingDateParen(isoOrTimestamp?: string): string {
  if (!isoOrTimestamp) return '(Baru)';
  const parsed = new Date(isoOrTimestamp);
  if (Number.isNaN(parsed.getTime())) return '(Baru)';
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  return `(${dd}.${mm}.${yyyy})`;
}

export function buildDefaultBoardTitle(sport = 'Football'): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${sport} - ${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export async function compressBoardBackgroundImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar lapangan'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Format gambar tidak valid'));
    image.src = dataUrl;
  });

  const maxW = 1000;
  const maxH = 562;
  const scale = Math.min(1, maxW / img.width, maxH / img.height);
  const targetW = Math.max(120, Math.round(img.width * scale));
  const targetH = Math.max(80, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let compressed = canvas.toDataURL('image/jpeg', 0.72);
  if (compressed.length > 220000) {
    compressed = canvas.toDataURL('image/jpeg', 0.5);
  }
  return compressed;
}

export function exportCoachBoardToJson(boardPayload: Record<string, unknown>, filename: string): void {
  const json = JSON.stringify(boardPayload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.json') ? filename : `${filename}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    URL.revokeObjectURL(url);
  }
}

