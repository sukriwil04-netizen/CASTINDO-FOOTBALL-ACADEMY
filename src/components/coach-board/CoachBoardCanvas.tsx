import React, { useRef, useState } from 'react';
import type {
  AreaToolStyle,
  BoardPoint,
  BoardToolMode,
  CoachBoardElement,
  EquipmentKind,
  FormationToolStyle,
  LineToolStyle,
  PitchAppearanceConfig,
  PitchType,
} from '../../types/database.ts';
import {
  BOARD_STAGE_HEIGHT,
  BOARD_STAGE_WIDTH,
  clampBoardCoord,
  createBoardId,
} from '../../utils/coachBoardUtils.ts';
import { EquipmentSvgArtwork } from './EquipmentGlyphs.tsx';
import { PitchBackground } from './PitchBackground.tsx';

export interface ActiveDrawConfig {
  lineStyle: LineToolStyle;
  lineColor: string;
  lineWidth: number;
  lineOpacity: number;
  areaStyle: AreaToolStyle;
  areaStrokeColor: string;
  areaFillColor: string;
  areaOpacity: number;
  formationStyle: FormationToolStyle;
  formationLineColor: string;
  formationOutlineColor: string;
  formationFillColor: string;
  formationOpacity: number;
  freehandColor: string;
  freehandWidth: number;
  freehandOpacity: number;
  textColor: string;
  textBorderColor: string;
  textFillColor: string;
  textSize: number;
  textOpacity: number;
  equipmentKind: EquipmentKind;
}

interface CoachBoardCanvasProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
  pitchType: PitchType;
  fieldAppearance?: PitchAppearanceConfig;
  elements: CoachBoardElement[];
  selectedId: string | null;
  toolMode: BoardToolMode;
  drawConfig: ActiveDrawConfig;
  isPlaying: boolean;
  onSelectElement: (id: string | null) => void;
  onUpdateElements: (nextElements: CoachBoardElement[]) => void;
  onRequestTextEdit: (id: string) => void;
  onDropTokenFromDock?: (payload: string, point: BoardPoint) => void;
}

type DragSession =
  | { kind: 'move'; elementId: string; startPt: BoardPoint; snapshot: CoachBoardElement }
  | { kind: 'formation_node'; elementId: string; nodeId: string; startPt: BoardPoint }
  | { kind: 'line_handle'; elementId: string; pointIndex: 0 | 1 }
  | { kind: 'area_resize'; elementId: string; origin: BoardPoint }
  | { kind: 'draw_line'; element: Extract<CoachBoardElement, { kind: 'line' }> }
  | { kind: 'draw_area'; origin: BoardPoint; element: Extract<CoachBoardElement, { kind: 'area' }> }
  | { kind: 'draw_freehand'; element: Extract<CoachBoardElement, { kind: 'freehand' }> };

function buildArrowHeadPoints(tip: BoardPoint, angleRad: number, size = 14): string {
  const left = {
    x: tip.x - size * Math.cos(angleRad - Math.PI / 6),
    y: tip.y - size * Math.sin(angleRad - Math.PI / 6),
  };
  const right = {
    x: tip.x - size * Math.cos(angleRad + Math.PI / 6),
    y: tip.y - size * Math.sin(angleRad + Math.PI / 6),
  };
  return `${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`;
}

function buildTStopPoints(end: BoardPoint, angleRad: number, halfLen = 11): string {
  const perp = angleRad + Math.PI / 2;
  const x1 = end.x + halfLen * Math.cos(perp);
  const y1 = end.y + halfLen * Math.sin(perp);
  const x2 = end.x - halfLen * Math.cos(perp);
  const y2 = end.y - halfLen * Math.sin(perp);
  return `${x1},${y1} ${x2},${y2}`;
}

function buildWavyPath(p1: BoardPoint, p2: BoardPoint, waves = 6): string {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const amp = Math.min(11, Math.max(5, len * 0.05));
  const steps = Math.max(14, waves * 4);
  const parts: string[] = [`M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const wave = Math.sin(t * Math.PI * waves * 2) * amp * (t > 0.88 ? (1 - t) / 0.12 : 1);
    const x = p1.x + dx * t + nx * wave;
    const y = p1.y + dy * t + ny * wave;
    parts.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return parts.join(' ');
}

function buildZigzagPoints(p1: BoardPoint, p2: BoardPoint, segments = 6): BoardPoint[] {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const amp = Math.min(16, Math.max(7, len * 0.09));
  const pts: BoardPoint[] = [p1];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const dir = i % 2 === 1 ? 1 : -1;
    pts.push({
      x: p1.x + dx * t + nx * amp * dir,
      y: p1.y + dy * t + ny * amp * dir,
    });
  }
  pts.push(p2);
  return pts;
}

function renderLineArtwork(el: Extract<CoachBoardElement, { kind: 'line' }>) {
  const p1 = el.points[0] || { x: 100, y: 100 };
  const p2 = el.points[1] || { x: 220, y: 100 };
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy) || 1;
  const angle = Math.atan2(dy, dx);
  const color = el.strokeColor;
  const sw = el.strokeWidth || 3.5;

  if (el.style === 'cross' || el.style === 'dashed_cross') {
    const minX = Math.min(p1.x, p2.x);
    const maxX = Math.max(p1.x, p2.x);
    const minY = Math.min(p1.y, p2.y);
    const maxY = Math.max(p1.y, p2.y);
    const dash = el.style === 'dashed_cross' ? '8 6' : undefined;
    return (
      <g stroke={color} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round">
        <line x1={minX} y1={minY} x2={maxX} y2={maxY} />
        <line x1={minX} y1={maxY} x2={maxX} y2={minY} />
      </g>
    );
  }

  if (el.style === 'arc' || el.style === 'arc_arrow' || el.style === 'dashed_arc' || el.style === 'dashed_arc_arrow') {
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    const nx = -dy / len;
    const ny = dx / len;
    const curveLift = Math.min(90, len * 0.38);
    const ctrl = { x: midX + nx * curveLift, y: midY + ny * curveLift };
    const endTangentAngle = Math.atan2(p2.y - ctrl.y, p2.x - ctrl.x);
    const isDashed = el.style.startsWith('dashed');
    const hasArrow = el.style.endsWith('arrow');
    const shortenedEnd = hasArrow
      ? {
          x: p2.x - Math.cos(endTangentAngle) * 10,
          y: p2.y - Math.sin(endTangentAngle) * 10,
        }
      : p2;

    return (
      <g>
        <path
          d={`M ${p1.x} ${p1.y} Q ${ctrl.x} ${ctrl.y} ${shortenedEnd.x} ${shortenedEnd.y}`}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeDasharray={isDashed ? '8 6' : undefined}
          strokeLinecap="round"
        />
        {hasArrow && (
          <polygon points={buildArrowHeadPoints(p2, endTangentAngle, 12 + sw)} fill={color} />
        )}
      </g>
    );
  }

  if (el.style === 'double_arrow') {
    const offset = sw * 1.15 + 1.8;
    const nx = (-dy / len) * offset;
    const ny = (dx / len) * offset;
    const back = { x: p2.x - Math.cos(angle) * 11, y: p2.y - Math.sin(angle) * 11 };
    return (
      <g>
        <line x1={p1.x + nx} y1={p1.y + ny} x2={back.x + nx} y2={back.y + ny} stroke={color} strokeWidth={Math.max(2, sw * 0.7)} strokeLinecap="round" />
        <line x1={p1.x - nx} y1={p1.y - ny} x2={back.x - nx} y2={back.y - ny} stroke={color} strokeWidth={Math.max(2, sw * 0.7)} strokeLinecap="round" />
        <polygon points={buildArrowHeadPoints(p2, angle, 15 + sw)} fill={color} />
      </g>
    );
  }

  if (el.style === 'triple_dot_arrow') {
    const back = { x: p2.x - Math.cos(angle) * 11, y: p2.y - Math.sin(angle) * 11 };
    const offset = sw + 1.5;
    const nx = (-dy / len) * offset;
    const ny = (dx / len) * offset;
    return (
      <g>
        <line x1={p1.x + nx} y1={p1.y + ny} x2={back.x + nx} y2={back.y + ny} stroke={color} strokeWidth={Math.max(2, sw * 0.58)} strokeDasharray="3 5" strokeLinecap="round" />
        <line x1={p1.x} y1={p1.y} x2={back.x} y2={back.y} stroke={color} strokeWidth={Math.max(2, sw * 0.58)} strokeDasharray="3 5" strokeLinecap="round" />
        <line x1={p1.x - nx} y1={p1.y - ny} x2={back.x - nx} y2={back.y - ny} stroke={color} strokeWidth={Math.max(2, sw * 0.58)} strokeDasharray="3 5" strokeLinecap="round" />
        <polygon points={buildArrowHeadPoints(p2, angle, 15 + sw)} fill={color} />
      </g>
    );
  }

  if (el.style === 'wavy_arrow') {
    const back = { x: p2.x - Math.cos(angle) * 9, y: p2.y - Math.sin(angle) * 9 };
    const waves = Math.max(3, Math.round(len / 34));
    return (
      <g>
        <path
          d={buildWavyPath(p1, back, waves)}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
        />
        <polygon points={buildArrowHeadPoints(p2, angle, 12 + sw)} fill={color} />
      </g>
    );
  }

  if (el.style === 'zigzag_arrow' || el.style === 'zigzag_t_stop') {
    const pts = buildZigzagPoints(p1, p2, Math.max(4, Math.min(8, Math.round(len / 38))));
    const prev = pts[pts.length - 2] || p1;
    const endAngle = Math.atan2(p2.y - prev.y, p2.x - prev.x);
    const polyPts = pts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    return (
      <g>
        <polyline
          points={polyPts}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {el.style === 'zigzag_arrow' ? (
          <polygon points={buildArrowHeadPoints(p2, endAngle, 12 + sw)} fill={color} />
        ) : (
          <polyline
            points={buildTStopPoints(p2, endAngle, 10 + sw)}
            fill="none"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
          />
        )}
      </g>
    );
  }

  const isDashed =
    el.style === 'dashed' || el.style === 'dashed_arrow' || el.style === 'dashed_t_stop';
  const hasArrow = el.style === 'arrow' || el.style === 'dashed_arrow';
  const hasTStop = el.style === 't_stop' || el.style === 'dashed_t_stop';
  const lineEnd = hasArrow
    ? { x: p2.x - Math.cos(angle) * 10, y: p2.y - Math.sin(angle) * 10 }
    : p2;

  return (
    <g>
      <line
        x1={p1.x}
        y1={p1.y}
        x2={lineEnd.x}
        y2={lineEnd.y}
        stroke={color}
        strokeWidth={sw}
        strokeDasharray={isDashed ? '10 7' : undefined}
        strokeLinecap="round"
      />
      {hasArrow && <polygon points={buildArrowHeadPoints(p2, angle, 12 + sw)} fill={color} />}
      {hasTStop && (
        <polyline
          points={buildTStopPoints(p2, angle, 10 + sw)}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

function buildPentagonPoints(x: number, y: number, w: number, h: number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const pts: string[] = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    pts.push(`${(cx + rx * Math.cos(a)).toFixed(1)},${(cy + ry * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export const CoachBoardCanvas: React.FC<CoachBoardCanvasProps> = ({
  svgRef,
  pitchType,
  fieldAppearance,
  elements,
  selectedId,
  toolMode,
  drawConfig,
  isPlaying,
  onSelectElement,
  onUpdateElements,
  onRequestTextEdit,
  onDropTokenFromDock,
}) => {
  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const elementsRef = useRef(elements);
  elementsRef.current = elements;

  const getSvgCoords = (clientX: number, clientY: number): BoardPoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 500, y: 281 };
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 500, y: 281 };
    const rawX = ((clientX - rect.left) / rect.width) * BOARD_STAGE_WIDTH;
    const rawY = ((clientY - rect.top) / rect.height) * BOARD_STAGE_HEIGHT;
    return clampBoardCoord(rawX, rawY);
  };

  const commitUpsertElement = (updated: CoachBoardElement) => {
    const exists = elementsRef.current.some((e) => e.id === updated.id);
    if (exists) {
      onUpdateElements(elementsRef.current.map((e) => (e.id === updated.id ? updated : e)));
    } else {
      onUpdateElements([...elementsRef.current, updated]);
    }
  };

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isPlaying) return;
    if (e.target !== svgRef.current && (e.target as HTMLElement)?.dataset?.boardBg !== 'true') {
      return;
    }

    const pt = getSvgCoords(e.clientX, e.clientY);

    if (toolMode === 'select') {
      onSelectElement(null);
      return;
    }

    if (toolMode === 'lines') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const newLine: Extract<CoachBoardElement, { kind: 'line' }> = {
        id: createBoardId('ln'),
        kind: 'line',
        style: drawConfig.lineStyle,
        points: [pt, { x: pt.x + 2, y: pt.y + 2 }],
        strokeColor: drawConfig.lineColor,
        strokeWidth: drawConfig.lineWidth,
        opacity: drawConfig.lineOpacity,
      };
      onUpdateElements([...elementsRef.current, newLine]);
      onSelectElement(newLine.id);
      setDragSession({ kind: 'draw_line', element: newLine });
      return;
    }

    if (toolMode === 'areas') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const newArea: Extract<CoachBoardElement, { kind: 'area' }> = {
        id: createBoardId('ar'),
        kind: 'area',
        style: drawConfig.areaStyle,
        x: pt.x,
        y: pt.y,
        width: 10,
        height: 10,
        rotation: 0,
        strokeColor: drawConfig.areaStrokeColor,
        fillColor: drawConfig.areaFillColor,
        strokeWidth: 3,
        opacity: drawConfig.areaOpacity,
      };
      onUpdateElements([...elementsRef.current, newArea]);
      onSelectElement(newArea.id);
      setDragSession({ kind: 'draw_area', origin: pt, element: newArea });
      return;
    }

    if (toolMode === 'freehand') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const newFree: Extract<CoachBoardElement, { kind: 'freehand' }> = {
        id: createBoardId('fh'),
        kind: 'freehand',
        points: [pt],
        strokeColor: drawConfig.freehandColor,
        strokeWidth: drawConfig.freehandWidth,
        opacity: drawConfig.freehandOpacity,
      };
      onUpdateElements([...elementsRef.current, newFree]);
      onSelectElement(newFree.id);
      setDragSession({ kind: 'draw_freehand', element: newFree });
      return;
    }

    if (toolMode === 'formations') {
      const nodes =
        drawConfig.formationStyle === 'triangle3'
          ? [
              { id: createBoardId('nd'), ...clampBoardCoord(pt.x, pt.y - 52) },
              { id: createBoardId('nd'), ...clampBoardCoord(pt.x - 58, pt.y + 42) },
              { id: createBoardId('nd'), ...clampBoardCoord(pt.x + 58, pt.y + 42) },
            ]
          : [
              { id: createBoardId('nd'), ...clampBoardCoord(pt.x - 56, pt.y - 46) },
              { id: createBoardId('nd'), ...clampBoardCoord(pt.x + 56, pt.y - 46) },
              { id: createBoardId('nd'), ...clampBoardCoord(pt.x + 56, pt.y + 46) },
              { id: createBoardId('nd'), ...clampBoardCoord(pt.x - 56, pt.y + 46) },
            ];
      const newFormation: Extract<CoachBoardElement, { kind: 'formation' }> = {
        id: createBoardId('fm'),
        kind: 'formation',
        style: drawConfig.formationStyle,
        nodes,
        lineColor: drawConfig.formationLineColor,
        outlineColor: drawConfig.formationOutlineColor,
        fillColor: drawConfig.formationFillColor,
        opacity: drawConfig.formationOpacity,
      };
      onUpdateElements([...elementsRef.current, newFormation]);
      onSelectElement(newFormation.id);
      return;
    }

    if (toolMode === 'text') {
      const newText: Extract<CoachBoardElement, { kind: 'text' }> = {
        id: createBoardId('tx'),
        kind: 'text',
        x: pt.x,
        y: pt.y,
        text: 'Catatan Taktik',
        fontSize: drawConfig.textSize,
        textColor: drawConfig.textColor,
        borderColor: drawConfig.textBorderColor,
        fillColor: drawConfig.textFillColor,
        opacity: drawConfig.textOpacity,
      };
      onUpdateElements([...elementsRef.current, newText]);
      onSelectElement(newText.id);
      onRequestTextEdit(newText.id);
      return;
    }

    if (toolMode === 'equipment') {
      const newEq: Extract<CoachBoardElement, { kind: 'equipment' }> = {
        id: createBoardId('eq'),
        kind: 'equipment',
        equipment: drawConfig.equipmentKind,
        x: pt.x,
        y: pt.y,
        scale: 1,
        rotation: 0,
        opacity: 1,
      };
      onUpdateElements([...elementsRef.current, newEq]);
      onSelectElement(newEq.id);
    }
  };

  const handleElementPointerDown = (
    e: React.PointerEvent,
    el: CoachBoardElement
  ) => {
    if (isPlaying) return;
    // Allow drawing directly over areas/formations if in drawing modes
    if (toolMode !== 'select' && toolMode !== 'equipment' && toolMode !== 'formations') {
      return;
    }
    e.stopPropagation();
    svgRef.current?.setPointerCapture?.(e.pointerId);
    onSelectElement(el.id);
    const startPt = getSvgCoords(e.clientX, e.clientY);
    setDragSession({ kind: 'move', elementId: el.id, startPt, snapshot: el });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragSession || isPlaying) return;
    const pt = getSvgCoords(e.clientX, e.clientY);

    if (dragSession.kind === 'draw_line') {
      const updated = {
        ...dragSession.element,
        points: [dragSession.element.points[0], pt],
      };
      commitUpsertElement(updated);
      return;
    }

    if (dragSession.kind === 'draw_area') {
      const { origin, element } = dragSession;
      let w = Math.abs(pt.x - origin.x);
      let h = Math.abs(pt.y - origin.y);
      if (element.style === 'circle' || element.style === 'dashed_circle') {
        const d = Math.max(w, h);
        w = d;
        h = d;
      }
      const x = pt.x >= origin.x ? origin.x : origin.x - w;
      const y = pt.y >= origin.y ? origin.y : origin.y - h;
      commitUpsertElement({ ...element, x, y, width: Math.max(18, w), height: Math.max(18, h) });
      return;
    }

    if (dragSession.kind === 'draw_freehand') {
      const curr = elementsRef.current.find((el) => el.id === dragSession.element.id);
      if (!curr || curr.kind !== 'freehand') return;
      const last = curr.points[curr.points.length - 1];
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 3) return;
      const nextPts = [...curr.points, pt];
      commitUpsertElement({ ...curr, points: nextPts });
      return;
    }

    if (dragSession.kind === 'formation_node') {
      const curr = elementsRef.current.find((el) => el.id === dragSession.elementId);
      if (!curr || curr.kind !== 'formation') return;
      commitUpsertElement({
        ...curr,
        nodes: curr.nodes.map((n) => (n.id === dragSession.nodeId ? { ...n, x: pt.x, y: pt.y } : n)),
      });
      return;
    }

    if (dragSession.kind === 'line_handle') {
      const curr = elementsRef.current.find((el) => el.id === dragSession.elementId);
      if (!curr || curr.kind !== 'line') return;
      const nextPts = [...curr.points];
      nextPts[dragSession.pointIndex] = pt;
      commitUpsertElement({ ...curr, points: nextPts });
      return;
    }

    if (dragSession.kind === 'area_resize') {
      const curr = elementsRef.current.find((el) => el.id === dragSession.elementId);
      if (!curr || curr.kind !== 'area') return;
      let w = Math.max(24, pt.x - dragSession.origin.x);
      let h = Math.max(24, pt.y - dragSession.origin.y);
      if (curr.style === 'circle' || curr.style === 'dashed_circle') {
        const d = Math.max(w, h);
        w = d;
        h = d;
      }
      commitUpsertElement({ ...curr, width: w, height: h });
      return;
    }

    if (dragSession.kind === 'move') {
      const dx = pt.x - dragSession.startPt.x;
      const dy = pt.y - dragSession.startPt.y;
      const snap = dragSession.snapshot;

      if (snap.kind === 'player' || snap.kind === 'equipment' || snap.kind === 'text') {
        const clamped = clampBoardCoord(snap.x + dx, snap.y + dy);
        commitUpsertElement({ ...snap, x: clamped.x, y: clamped.y });
      } else if (snap.kind === 'area') {
        const clamped = clampBoardCoord(snap.x + dx, snap.y + dy);
        commitUpsertElement({ ...snap, x: clamped.x, y: clamped.y });
      } else if (snap.kind === 'line' || snap.kind === 'freehand') {
        commitUpsertElement({
          ...snap,
          points: snap.points.map((p) => clampBoardCoord(p.x + dx, p.y + dy)),
        });
      } else if (snap.kind === 'formation') {
        commitUpsertElement({
          ...snap,
          nodes: snap.nodes.map((n) => ({ ...n, ...clampBoardCoord(n.x + dx, n.y + dy) })),
        });
      }
    }
  };

  const handlePointerUp = () => {
    if (!dragSession) return;
    if (dragSession.kind === 'draw_line') {
      const curr = elementsRef.current.find((el) => el.id === dragSession.element.id);
      if (curr && curr.kind === 'line' && curr.points.length >= 2) {
        const dist = Math.hypot(
          curr.points[1].x - curr.points[0].x,
          curr.points[1].y - curr.points[0].y
        );
        if (dist < 14) {
          // Give click-without-drag a crisp default arrow length
          commitUpsertElement({
            ...curr,
            points: [
              curr.points[0],
              clampBoardCoord(curr.points[0].x + 110, curr.points[0].y),
            ],
          });
        }
      }
    } else if (dragSession.kind === 'draw_area') {
      const curr = elementsRef.current.find((el) => el.id === dragSession.element.id);
      if (curr && curr.kind === 'area' && curr.width < 22 && curr.height < 22) {
        commitUpsertElement({ ...curr, width: 120, height: 120 });
      }
    }
    setDragSession(null);
  };

  const handleDragOver = (e: React.DragEvent<SVGSVGElement>) => {
    if (e.dataTransfer.types.includes('application/x-cfa-board-token')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDrop = (e: React.DragEvent<SVGSVGElement>) => {
    const raw = e.dataTransfer.getData('application/x-cfa-board-token');
    if (!raw || !onDropTokenFromDock) return;
    e.preventDefault();
    const pt = getSvgCoords(e.clientX, e.clientY);
    onDropTokenFromDock(raw, pt);
  };

  const selectedEl = !isPlaying ? elements.find((e) => e.id === selectedId) : undefined;

  // Render ordering: Areas first (behind), Formations, Lines/Freehand, Equipment, Players, Text on top
  const layerWeight = (kind: CoachBoardElement['kind']): number => {
    if (kind === 'area') return 0;
    if (kind === 'formation') return 1;
    if (kind === 'line' || kind === 'freehand') return 2;
    if (kind === 'equipment') return 3;
    if (kind === 'player') return 4;
    return 5;
  };
  const sortedElements = [...elements].sort((a, b) => layerWeight(a.kind) - layerWeight(b.kind));

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${BOARD_STAGE_WIDTH} ${BOARD_STAGE_HEIGHT}`}
      className="w-full h-full block select-none touch-none rounded-xl"
      style={{
        cursor:
          toolMode === 'select'
            ? dragSession
              ? 'grabbing'
              : 'default'
            : toolMode === 'text'
            ? 'text'
            : 'crosshair',
      }}
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Background Pitch */}
      <g data-board-bg="true" pointerEvents="none">
        <PitchBackground pitchType={pitchType} appearance={fieldAppearance} />
      </g>
      <rect
        data-board-bg="true"
        x="0"
        y="0"
        width={BOARD_STAGE_WIDTH}
        height={BOARD_STAGE_HEIGHT}
        fill="transparent"
      />

      {/* Board Elements */}
      {sortedElements.map((el) => {
        const isSelected = !isPlaying && el.id === selectedId;

        if (el.kind === 'area') {
          const isDashed = el.style.startsWith('dashed');
          const dash = isDashed ? '9 6' : undefined;
          const fill = el.fillColor === 'transparent' ? 'none' : el.fillColor;
          const stroke = el.strokeColor === 'transparent' ? 'none' : el.strokeColor;
          const cx = el.x + el.width / 2;
          const cy = el.y + el.height / 2;

          return (
            <g
              key={el.id}
              opacity={el.opacity}
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => handleElementPointerDown(e, el)}
            >
              {(el.style === 'circle' || el.style === 'dashed_circle') && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={Math.max(el.width, el.height) / 2}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={el.strokeWidth}
                  strokeDasharray={dash}
                />
              )}
              {(el.style === 'ellipse' || el.style === 'dashed_ellipse') && (
                <ellipse
                  cx={cx}
                  cy={cy}
                  rx={el.width / 2}
                  ry={el.height / 2}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={el.strokeWidth}
                  strokeDasharray={dash}
                />
              )}
              {(el.style === 'rect' || el.style === 'dashed_rect') && (
                <rect
                  x={el.x}
                  y={el.y}
                  width={el.width}
                  height={el.height}
                  rx="6"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={el.strokeWidth}
                  strokeDasharray={dash}
                />
              )}
              {(el.style === 'polygon' || el.style === 'dashed_polygon') && (
                <polygon
                  points={buildPentagonPoints(el.x, el.y, el.width, el.height)}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={el.strokeWidth}
                  strokeDasharray={dash}
                  strokeLinejoin="round"
                />
              )}
              {isSelected && (
                <rect
                  x={el.x - 4}
                  y={el.y - 4}
                  width={el.width + 8}
                  height={el.height + 8}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  pointerEvents="none"
                />
              )}
            </g>
          );
        }

        if (el.kind === 'formation') {
          const polyPts = el.nodes.map((n) => `${n.x},${n.y}`).join(' ');
          return (
            <g
              key={el.id}
              opacity={el.opacity}
              onPointerDown={(e) => handleElementPointerDown(e, el)}
            >
              <polygon
                points={polyPts}
                fill={el.fillColor === 'transparent' ? 'none' : `${el.fillColor}24`}
                stroke={el.lineColor === 'transparent' ? 'none' : el.lineColor}
                strokeWidth="3"
                strokeLinejoin="round"
                className="cursor-grab active:cursor-grabbing"
              />
              {el.nodes.map((node) => (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer"
                  onPointerDown={(e) => {
                    if (isPlaying) return;
                    e.stopPropagation();
                    svgRef.current?.setPointerCapture?.(e.pointerId);
                    onSelectElement(el.id);
                    setDragSession({
                      kind: 'formation_node',
                      elementId: el.id,
                      nodeId: node.id,
                      startPt: { x: node.x, y: node.y },
                    });
                  }}
                >
                  <circle
                    cx="0"
                    cy="0"
                    r="13"
                    fill={el.fillColor === 'transparent' ? '#2563EB' : el.fillColor}
                    stroke={el.outlineColor === 'transparent' ? '#FFFFFF' : el.outlineColor}
                    strokeWidth="2.5"
                  />
                  {isSelected && (
                    <circle cx="0" cy="0" r="17" fill="none" stroke="#38BDF8" strokeWidth="1.5" strokeDasharray="3 2" />
                  )}
                </g>
              ))}
            </g>
          );
        }

        if (el.kind === 'line') {
          const p1 = el.points[0] || { x: 0, y: 0 };
          const p2 = el.points[1] || { x: 0, y: 0 };
          return (
            <g
              key={el.id}
              opacity={el.opacity}
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => handleElementPointerDown(e, el)}
            >
              {/* Wider invisible hit target */}
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="transparent"
                strokeWidth="22"
              />
              {renderLineArtwork(el)}
              {isSelected && (
                <>
                  <circle cx={p1.x} cy={p1.y} r="7" fill="#38BDF8" stroke="#0F172A" strokeWidth="1.5" pointerEvents="none" />
                  <circle cx={p2.x} cy={p2.y} r="7" fill="#38BDF8" stroke="#0F172A" strokeWidth="1.5" pointerEvents="none" />
                </>
              )}
            </g>
          );
        }

        if (el.kind === 'freehand') {
          const d = el.points
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ');
          return (
            <g
              key={el.id}
              opacity={el.opacity}
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => handleElementPointerDown(e, el)}
            >
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth="18"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={d}
                fill="none"
                stroke={isSelected ? '#38BDF8' : el.strokeColor}
                strokeWidth={el.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        }

        if (el.kind === 'equipment') {
          const scale = el.scale || 1;
          return (
            <g
              key={el.id}
              transform={`translate(${el.x}, ${el.y}) rotate(${el.rotation || 0}) scale(${scale})`}
              opacity={el.opacity}
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => handleElementPointerDown(e, el)}
            >
              <circle cx="0" cy="0" r="19" fill="transparent" />
              <EquipmentSvgArtwork kind={el.equipment} />
              {isSelected && (
                <circle
                  cx="0"
                  cy="0"
                  r="20"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                />
              )}
            </g>
          );
        }

        if (el.kind === 'player') {
          const sc = el.scale || 1;
          const isDarkText =
            el.color.toUpperCase() === '#FFFFFF' || el.color.toUpperCase() === '#FACC15';
          const numFill = isDarkText ? '#0F2744' : '#FFFFFF';
          return (
            <g
              key={el.id}
              transform={`translate(${el.x}, ${el.y}) scale(${sc})`}
              opacity={el.opacity ?? 1}
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => handleElementPointerDown(e, el)}
            >
              {/* Soft turf drop shadow */}
              <ellipse cx="0" cy="14" rx="13" ry="5" fill="rgba(0,0,0,0.35)" />
              {el.variant === 'jersey' ? (
                <g>
                  <path
                    d="M -9,-13 L -4,-13 Q 0,-9 4,-13 L 9,-13 L 17,-6 L 13,1 L 10,-1 L 10,14 L -10,14 L -10,-1 L -13,1 L -17,-6 Z"
                    fill={el.color}
                    stroke={el.outlineColor}
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  {el.number !== undefined && (
                    <text
                      x="0"
                      y="6"
                      textAnchor="middle"
                      fill={numFill}
                      fontSize="12"
                      fontWeight="800"
                      fontFamily="sans-serif"
                    >
                      {el.number}
                    </text>
                  )}
                </g>
              ) : (
                <g>
                  <circle
                    cx="0"
                    cy="0"
                    r="15"
                    fill={el.color}
                    stroke={el.outlineColor}
                    strokeWidth="2.4"
                  />
                  {el.number !== undefined && (
                    <text
                      x="0"
                      y="5"
                      textAnchor="middle"
                      fill={numFill}
                      fontSize="13.5"
                      fontWeight="800"
                      fontFamily="sans-serif"
                    >
                      {el.number}
                    </text>
                  )}
                </g>
              )}
              {el.label && (
                <g transform="translate(0, 24)">
                  <rect
                    x={-Math.max(24, el.label.length * 4 + 8)}
                    y="-8"
                    width={Math.max(48, el.label.length * 8 + 16)}
                    height="15"
                    rx="4"
                    fill="rgba(15, 23, 42, 0.85)"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="sans-serif"
                  >
                    {el.label}
                  </text>
                </g>
              )}
              {isSelected && (
                <circle
                  cx="0"
                  cy="0"
                  r="20"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
              )}
            </g>
          );
        }

        // Text element
        const estWidth = Math.max(84, (el.text?.length || 6) * (el.fontSize * 0.62) + 22);
        const estHeight = el.fontSize + 16;
        return (
          <g
            key={el.id}
            transform={`translate(${el.x}, ${el.y})`}
            opacity={el.opacity}
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => handleElementPointerDown(e, el)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (!isPlaying) onRequestTextEdit(el.id);
            }}
          >
            <rect
              x={-estWidth / 2}
              y={-estHeight / 2}
              width={estWidth}
              height={estHeight}
              rx="6"
              fill={el.fillColor === 'transparent' ? 'rgba(0,0,0,0.01)' : el.fillColor}
              stroke={el.borderColor === 'transparent' ? 'none' : el.borderColor}
              strokeWidth="1.8"
            />
            <text
              x="0"
              y={el.fontSize * 0.35}
              textAnchor="middle"
              fill={el.textColor === 'transparent' ? '#FFFFFF' : el.textColor}
              fontSize={el.fontSize}
              fontWeight="700"
              fontFamily="sans-serif"
            >
              {el.text || 'Teks'}
            </text>
            {isSelected && (
              <rect
                x={-estWidth / 2 - 4}
                y={-estHeight / 2 - 4}
                width={estWidth + 8}
                height={estHeight + 8}
                rx="8"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
            )}
          </g>
        );
      })}

      {/* Interactive Endpoint / Resize Handles on Selected Element */}
      {selectedEl?.kind === 'line' && (
        <g>
          {[0, 1].map((idx) => {
            const pt = selectedEl.points[idx as 0 | 1];
            if (!pt) return null;
            return (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r="8"
                fill="#FFFFFF"
                stroke="#16A34A"
                strokeWidth="2.5"
                className="cursor-move"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  svgRef.current?.setPointerCapture?.(e.pointerId);
                  setDragSession({
                    kind: 'line_handle',
                    elementId: selectedEl.id,
                    pointIndex: idx as 0 | 1,
                  });
                }}
              />
            );
          })}
        </g>
      )}

      {selectedEl?.kind === 'area' && (
        <rect
          x={selectedEl.x + selectedEl.width - 7}
          y={selectedEl.y + selectedEl.height - 7}
          width="14"
          height="14"
          rx="3"
          fill="#FFFFFF"
          stroke="#16A34A"
          strokeWidth="2.5"
          className="cursor-nwse-resize"
          onPointerDown={(e) => {
            e.stopPropagation();
            svgRef.current?.setPointerCapture?.(e.pointerId);
            setDragSession({
              kind: 'area_resize',
              elementId: selectedEl.id,
              origin: { x: selectedEl.x, y: selectedEl.y },
            });
          }}
        />
      )}
    </svg>
  );
};
