import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileJson,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Link2,
  Maximize2,
  Minimize2,
  MousePointer2,
  PanelRightOpen,
  Pause,
  Pencil,
  Pentagon,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Share2,
  SkipBack,
  SkipForward,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useData } from '../context/DataContext.tsx';
import type {
  BoardEaseType,
  BoardPoint,
  BoardToolMode,
  CoachBoard,
  CoachBoardCategory,
  CoachBoardElement,
  CoachBoardFrame,
  CoachBoardSport,
  EquipmentKind,
  PitchAppearanceConfig,
  PitchType,
  Player,
} from '../types/database.ts';
import {
  BOARD_STAGE_HEIGHT,
  BOARD_STAGE_WIDTH,
  PLAYER_TEAM_PRESETS,
  TacticalFormationPresetId,
  buildFormationPresetElements,
  cloneFrameElements,
  createBoardId,
  createEmptyFrame,
  exportCoachBoardToJson,
  exportSvgElementToPng,
  interpolateBoardElements,
} from '../utils/coachBoardUtils.ts';
import { ActiveDrawConfig, CoachBoardCanvas } from '../components/coach-board/CoachBoardCanvas.tsx';
import { CoachBoardPanels } from '../components/coach-board/CoachBoardPanels.tsx';
import { CoachBoardHome } from '../components/coach-board/CoachBoardHome.tsx';
import { NewBoardCreationParams, NewBoardModal } from '../components/coach-board/NewBoardModal.tsx';
import { SessionReferenceModal } from '../components/coach-board/SessionReferenceModal.tsx';
import {
  formatSessionOptionLabel,
  getBoardsForSessionId,
  resolveBoardSessionRef,
} from '../utils/coachBoardSessionLink.ts';
import { formatIndonesianDate } from '../utils/formatters.ts';

const BOARD_CATEGORIES: CoachBoardCategory[] = [
  'Taktik Pertandingan',
  'Drill Latihan',
  'Set Piece',
  'Transisi',
  'Formasi Tim',
];

const DEFAULT_DRAW_CONFIG: ActiveDrawConfig = {
  lineStyle: 'arrow',
  lineColor: '#FFFFFF',
  lineWidth: 3.5,
  lineOpacity: 1,
  areaStyle: 'polygon',
  areaStrokeColor: '#FFFFFF',
  areaFillColor: '#FFFFFF',
  areaOpacity: 0.35,
  formationStyle: 'squad4',
  formationLineColor: '#2563EB',
  formationOutlineColor: '#FFFFFF',
  formationFillColor: '#2563EB',
  formationOpacity: 0.95,
  freehandColor: '#FFFFFF',
  freehandWidth: 3.5,
  freehandOpacity: 1,
  textColor: '#FFFFFF',
  textBorderColor: '#FFFFFF',
  textFillColor: '#0F2744',
  textSize: 18,
  textOpacity: 1,
  equipmentKind: 'cone_orange',
};

function EaseCurveIcon({ ease }: { ease: BoardEaseType }) {
  return (
    <svg viewBox="0 0 22 18" className="w-4 h-4 shrink-0">
      <line x1="2" y1="16" x2="20" y2="16" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
      <line x1="2" y1="2" x2="2" y2="16" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
      {ease === 'linear' && (
        <line x1="3" y1="15" x2="19" y2="3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
      {ease === 'ease-in-out' && (
        <path d="M 3 15 C 10 15, 12 3, 19 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
      {ease === 'ease-out' && (
        <path d="M 3 15 Q 6 3 19 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}

interface CoachBoardViewProps {
  initialSessionId?: string | null;
  onClearInitialSessionId?: () => void;
  onNavigateToSessions?: (sessionId: string) => void;
}

export const CoachBoardView: React.FC<CoachBoardViewProps> = ({
  initialSessionId,
  onClearInitialSessionId,
  onNavigateToSessions,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const {
    teams,
    sessions,
    selectedTeamId,
    activePlayers,
    coachBoards,
    saveCoachBoard,
    deleteCoachBoard,
  } = useData();

  const coachScopedTeamId =
    !isAdmin &&
    currentUser?.assignedTeamId?.trim() &&
    currentUser.assignedTeamId.trim() !== 'all'
      ? currentUser.assignedTeamId.trim()
      : null;

  const visibleTeams = useMemo(
    () => teams.filter((t) => t.active !== false && (!coachScopedTeamId || t.id === coachScopedTeamId)),
    [teams, coachScopedTeamId]
  );

  const scopedPlayers = useMemo(() => {
    const activeTeamFilter = coachScopedTeamId || selectedTeamId;
    if (!activeTeamFilter || activeTeamFilter === 'all') return activePlayers;
    return activePlayers.filter((p) => p.teamId === activeTeamFilter);
  }, [activePlayers, coachScopedTeamId, selectedTeamId]);

const DEFAULT_FIELD_APPEARANCE: PitchAppearanceConfig = {
  linesVisible: true,
  fieldPattern: 'mown',
  backgroundPreset: 'turf_dark',
  backgroundColor: '#1E4B19',
  customImageUrl: '',
};

  // Board screen mode ('home' trainings list vs 'editor' tactical pitch)
  const [screenMode, setScreenMode] = useState<'home' | 'editor'>('home');

  // Board document state
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [boardTitle, setBoardTitle] = useState<string>('Papan Taktik Baru');
  const [boardSport, setBoardSport] = useState<CoachBoardSport>('Football');
  const [boardCategory, setBoardCategory] = useState<CoachBoardCategory>('Taktik Pertandingan');
  const [boardTeamId, setBoardTeamId] = useState<string>(coachScopedTeamId || selectedTeamId || 'all');
  const [boardSessionId, setBoardSessionId] = useState<string>('');
  const [boardNotes, setBoardNotes] = useState<string>('');
  const [pitchType, setPitchType] = useState<PitchType>('full');
  const [fieldAppearance, setFieldAppearance] = useState<PitchAppearanceConfig>(
    DEFAULT_FIELD_APPEARANCE
  );
  const [sessionFilterId, setSessionFilterId] = useState<string | null>(initialSessionId || null);
  const [sessionDetailBoard, setSessionDetailBoard] = useState<CoachBoard | null>(null);

  // Keyframe animation state
  const [frames, setFrames] = useState<CoachBoardFrame[]>(() => [createEmptyFrame(1.0)]);
  const [currentFrameIdx, setCurrentFrameIdx] = useState<number>(0);
  const [undoStack, setUndoStack] = useState<CoachBoardElement[][]>([]);

  // Tool & UI state
  const [toolMode, setToolMode] = useState<BoardToolMode>('select');
  const [isPanelOpen, setIsPanelOpen] = useState<boolean>(true);
  const [drawConfig, setDrawConfig] = useState<ActiveDrawConfig>(DEFAULT_DRAW_CONFIG);
  const [activeTokenPresetIdx, setActiveTokenPresetIdx] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackElements, setPlaybackElements] = useState<CoachBoardElement[] | null>(null);
  const [playbackDisplayIdx, setPlaybackDisplayIdx] = useState<number>(0);

  // Modals & notifications (no window.alert/confirm/prompt)
  const [isPresentMode, setIsPresentMode] = useState<boolean>(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState<boolean>(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState<boolean>(false);
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingTextDraft, setEditingTextDraft] = useState<string>('');
  const [libraryFilterCategory, setLibraryFilterCategory] = useState<string>('all');
  const [confirmDeleteBoardId, setConfirmDeleteBoardId] = useState<string | null>(null);
  const [confirmClearFrame, setConfirmClearFrame] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [isSubmittingSave, setIsSubmittingSave] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const tokenSpawnOffsetRef = useRef<number>(0);

  const safeFrameIdx = Math.min(currentFrameIdx, Math.max(0, frames.length - 1));
  const currentFrame = frames[safeFrameIdx] || frames[0];
  const activeElements = isPlaying && playbackElements ? playbackElements : currentFrame.elements;
  const activeTeamPreset = PLAYER_TEAM_PRESETS[activeTokenPresetIdx] || PLAYER_TEAM_PRESETS[0];

  const notify = (text: string, tone: 'success' | 'error' = 'success') => {
    setStatusMessage({ text, tone });
  };

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(null), 3600);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  useEffect(() => {
    if (coachScopedTeamId) {
      setBoardTeamId(coachScopedTeamId);
    }
  }, [coachScopedTeamId]);

  useEffect(() => {
    if (initialSessionId) {
      setSessionFilterId(initialSessionId);
      setScreenMode('home');
    }
  }, [initialSessionId]);

  const activeBoardSessionRef = useMemo(
    () => resolveBoardSessionRef({ sessionId: boardSessionId, teamId: boardTeamId }, sessions, teams),
    [boardSessionId, boardTeamId, sessions, teams]
  );

  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [sessions]
  );

  // Playback engine (requestAnimationFrame interpolating keyframes)
  useEffect(() => {
    if (!isPlaying) {
      setPlaybackElements(null);
      return;
    }

    if (frames.length < 2) {
      setIsPlaying(false);
      return;
    }

    let rafId = 0;
    let startIdx = Math.min(safeFrameIdx, frames.length - 2);
    let segmentStartTs = performance.now();

    const tick = (now: number) => {
      const fromFrame = frames[startIdx];
      const toFrame = frames[startIdx + 1];
      if (!fromFrame || !toFrame) {
        setIsPlaying(false);
        return;
      }

      const durMs = Math.max(300, (fromFrame.durationSec || 1.0) * 1000);
      const rawProgress = Math.min(1, (now - segmentStartTs) / durMs);

      setPlaybackDisplayIdx(startIdx);
      setPlaybackElements(
        interpolateBoardElements(fromFrame.elements, toFrame.elements, rawProgress, fromFrame.ease)
      );

      if (rawProgress >= 1) {
        if (startIdx + 1 < frames.length - 1) {
          startIdx += 1;
          segmentStartTs = now;
          rafId = requestAnimationFrame(tick);
        } else {
          setCurrentFrameIdx(frames.length - 1);
          setPlaybackDisplayIdx(frames.length - 1);
          setIsPlaying(false);
          setPlaybackElements(null);
        }
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, frames, safeFrameIdx]);

  const updateCurrentFrameElements = (nextElements: CoachBoardElement[], recordUndo = true) => {
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-24), cloneFrameElements(currentFrame.elements)]);
    }
    setFrames((prev) =>
      prev.map((f, idx) => (idx === safeFrameIdx ? { ...f, elements: nextElements } : f))
    );
  };

  const handleUndo = () => {
    if (isPlaying || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setFrames((prev) =>
      prev.map((f, idx) => (idx === safeFrameIdx ? { ...f, elements: previous } : f))
    );
    setSelectedId(null);
  };

  const handleSelectTool = (mode: BoardToolMode) => {
    if (isPlaying) setIsPlaying(false);
    setToolMode(mode);
    if (mode !== 'select') {
      setIsPanelOpen(true);
    }
  };

  const spawnPlayerToken = (
    opts: { variant: 'jersey' | 'circle'; number?: number; label?: string },
    atPoint?: BoardPoint
  ) => {
    if (isPlaying) setIsPlaying(false);
    const offset = (tokenSpawnOffsetRef.current % 7) * 26;
    tokenSpawnOffsetRef.current += 1;
    const pt = atPoint || {
      x: Math.round((BOARD_STAGE_WIDTH * 0.42 + offset - 60) * 10) / 10,
      y: Math.round((BOARD_STAGE_HEIGHT * 0.48 + ((tokenSpawnOffsetRef.current % 3) - 1) * 28) * 10) / 10,
    };

    const newPlayer: Extract<CoachBoardElement, { kind: 'player' }> = {
      id: createBoardId('pl'),
      kind: 'player',
      variant: opts.variant,
      x: pt.x,
      y: pt.y,
      number: opts.number,
      label: opts.label,
      color: activeTeamPreset.color,
      outlineColor: activeTeamPreset.outlineColor,
      scale: 1,
      opacity: 1,
    };

    updateCurrentFrameElements([...currentFrame.elements, newPlayer]);
    setSelectedId(newPlayer.id);
    setToolMode('select');
  };

  const handleDropTokenFromDock = (payload: string, pt: BoardPoint) => {
    try {
      const parsed = JSON.parse(payload);
      spawnPlayerToken(
        {
          variant: parsed.variant === 'jersey' ? 'jersey' : 'circle',
          number: typeof parsed.number === 'number' ? parsed.number : undefined,
        },
        pt
      );
    } catch {
      // Ignore malformed drop payload
    }
  };

  const handleSpawnNamedPlayer = (pl: Player) => {
    const num = pl.jerseyNumber ? Number(pl.jerseyNumber) : undefined;
    spawnPlayerToken({
      variant: 'jersey',
      number: Number.isFinite(num) ? num : undefined,
      label: pl.nickname || pl.fullName.split(' ')[0],
    });
  };

  const handleSpawnEquipment = (kind: EquipmentKind) => {
    if (isPlaying) setIsPlaying(false);
    const offset = (tokenSpawnOffsetRef.current % 6) * 24;
    tokenSpawnOffsetRef.current += 1;
    const newEq: Extract<CoachBoardElement, { kind: 'equipment' }> = {
      id: createBoardId('eq'),
      kind: 'equipment',
      equipment: kind,
      x: BOARD_STAGE_WIDTH * 0.5 + offset - 50,
      y: BOARD_STAGE_HEIGHT * 0.52,
      scale: 1,
      rotation: 0,
      opacity: 1,
    };
    updateCurrentFrameElements([...currentFrame.elements, newEq]);
    setSelectedId(newEq.id);
  };

  const handleApplyPreset = (presetId: TacticalFormationPresetId) => {
    if (isPlaying) setIsPlaying(false);
    const presetElements = buildFormationPresetElements(presetId);
    updateCurrentFrameElements([...currentFrame.elements, ...presetElements]);
    setSelectedId(null);
    setToolMode('select');
    notify('Formasi taktik ditambahkan ke frame aktif');
  };

  const handleRequestTextEdit = (id: string) => {
    const target = currentFrame.elements.find((e) => e.id === id);
    if (!target || target.kind !== 'text') return;
    setEditingTextId(id);
    setEditingTextDraft(target.text || '');
  };

  const handleCommitTextEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTextId) return;
    const trimmed = editingTextDraft.trim() || 'Catatan Taktik';
    updateCurrentFrameElements(
      currentFrame.elements.map((el) =>
        el.id === editingTextId && el.kind === 'text' ? { ...el, text: trimmed } : el
      )
    );
    setEditingTextId(null);
    setEditingTextDraft('');
    setToolMode('select');
  };

  const handleDeleteSelectedOrFrame = () => {
    if (isPlaying) return;
    if (selectedId) {
      updateCurrentFrameElements(currentFrame.elements.filter((el) => el.id !== selectedId));
      setSelectedId(null);
      return;
    }
    if (currentFrame.elements.length > 0) {
      setConfirmClearFrame(true);
    }
  };

  // Keyframe operations
  const handleAddFrame = () => {
    if (isPlaying) setIsPlaying(false);
    const cloned: CoachBoardFrame = {
      id: createBoardId('frm'),
      durationSec: currentFrame.durationSec || 1.0,
      ease: currentFrame.ease || 'ease-in-out',
      elements: cloneFrameElements(currentFrame.elements),
    };
    const nextFrames = [
      ...frames.slice(0, safeFrameIdx + 1),
      cloned,
      ...frames.slice(safeFrameIdx + 1),
    ];
    setFrames(nextFrames);
    setCurrentFrameIdx(safeFrameIdx + 1);
    setUndoStack([]);
    setSelectedId(null);
  };

  const handleRemoveFrame = (idx: number) => {
    if (frames.length <= 1 || isPlaying) return;
    const next = frames.filter((_, i) => i !== idx);
    setFrames(next);
    setCurrentFrameIdx(Math.max(0, Math.min(safeFrameIdx, next.length - 1)));
    setUndoStack([]);
  };

  const handleStepDuration = (delta: number) => {
    const nextVal = Math.max(0.5, Math.min(5.0, Math.round(((currentFrame.durationSec || 1) + delta) * 10) / 10));
    setFrames((prev) =>
      prev.map((f, idx) => (idx === safeFrameIdx ? { ...f, durationSec: nextVal } : f))
    );
  };

  const handleChangeEase = (ease: BoardEaseType) => {
    setFrames((prev) => prev.map((f, idx) => (idx === safeFrameIdx ? { ...f, ease } : f)));
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (frames.length < 2) {
      notify('Tambahkan minimal 2 frame (+) untuk memutar animasi taktik', 'error');
      return;
    }
    setSelectedId(null);
    if (safeFrameIdx >= frames.length - 1) {
      setCurrentFrameIdx(0);
    }
    setIsPlaying(true);
  };

  const handleCreateFromNewModal = (params: NewBoardCreationParams) => {
    setIsPlaying(false);
    setActiveBoardId(null);
    setBoardTitle(params.title);
    setBoardSport(params.sport);
    setBoardCategory(params.category);
    setBoardTeamId(params.teamId);
    setBoardSessionId(params.sessionId || '');
    setBoardNotes('');
    setPitchType(params.pitchType);
    setFieldAppearance(params.fieldAppearance);
    setFrames([createEmptyFrame(1.0)]);
    setCurrentFrameIdx(0);
    setSelectedId(null);
    setUndoStack([]);
    setIsNewModalOpen(false);
    setScreenMode('editor');
  };

  const handleLoadSavedBoard = (board: CoachBoard) => {
    setIsPlaying(false);
    setActiveBoardId(board.id);
    setBoardTitle(board.title);
    setBoardSport(board.sport || 'Football');
    setBoardCategory(board.category);
    setBoardTeamId(board.teamId);
    setBoardSessionId(board.sessionId || '');
    setBoardNotes(board.notes || '');
    setPitchType(board.pitchType || 'full');
    setFieldAppearance(board.fieldAppearance || DEFAULT_FIELD_APPEARANCE);
    setFrames(
      board.frames && board.frames.length > 0
        ? board.frames.map((f) => ({ ...f, elements: cloneFrameElements(f.elements || []) }))
        : [createEmptyFrame(1.0)]
    );
    setCurrentFrameIdx(0);
    setSelectedId(null);
    setUndoStack([]);
    setIsLibraryOpen(false);
    setScreenMode('editor');
    notify(`Papan "${board.title}" berhasil dimuat`);
  };

  const handleImportBoardFile = async (file: File) => {
    if (!currentUser) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.frames)) {
        throw new Error('Format file Coach Board JSON tidak valid');
      }
      const importedTitle =
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : file.name.replace(/\.json$/i, '') || 'Papan Impor';
      const saved = await saveCoachBoard({
        title: importedTitle,
        sport: parsed.sport || 'Football',
        category: parsed.category || 'Taktik Pertandingan',
        teamId: coachScopedTeamId || parsed.teamId || boardTeamId || 'all',
        pitchType: parsed.pitchType || 'full',
        fieldAppearance: parsed.fieldAppearance || DEFAULT_FIELD_APPEARANCE,
        coachId: currentUser.id,
        coachName: currentUser.name || 'Pelatih CFA',
        notes: typeof parsed.notes === 'string' ? parsed.notes : '',
        frames: parsed.frames.slice(0, 25),
      });
      notify(`Papan "${saved.title}" berhasil diimpor ke daftar latihan`);
    } catch (err: any) {
      notify(err?.message || 'Gagal mengimpor file JSON Coach Board', 'error');
    }
  };

  const handleDeleteBoardsBulk = async (boardIds: string[]) => {
    for (const id of boardIds) {
      await deleteCoachBoard(id);
      if (activeBoardId === id) {
        setActiveBoardId(null);
      }
    }
    notify(`${boardIds.length} papan latihan berhasil dihapus`);
  };

  const handleSaveBoardNotes = async (board: CoachBoard, nextNotes: string) => {
    await saveCoachBoard(
      {
        ...board,
        notes: nextNotes.trim(),
      },
      board.id
    );
    if (activeBoardId === board.id) {
      setBoardNotes(nextNotes.trim());
    }
    notify(`Catatan untuk "${board.title}" disimpan`);
  };

  const handleExportJson = () => {
    const safeName = (boardTitle || 'castindo-coach-board')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-');
    exportCoachBoardToJson(
      {
        title: boardTitle,
        sport: boardSport,
        category: boardCategory,
        teamId: boardTeamId,
        pitchType,
        fieldAppearance,
        notes: boardNotes,
        frames,
      },
      `${safeName}.json`
    );
    notify('File taktik JSON berhasil diekspor');
  };

  const handleSaveBoardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setIsSubmittingSave(true);
    try {
      const saved = await saveCoachBoard(
        {
          title: boardTitle.trim() || 'Papan Taktik Castindo',
          sport: boardSport,
          category: boardCategory,
          teamId: coachScopedTeamId || boardTeamId || 'all',
          sessionId: boardSessionId.trim(),
          pitchType,
          fieldAppearance,
          coachId: currentUser.id,
          coachName: currentUser.name || 'Pelatih CFA',
          notes: boardNotes.trim(),
          frames,
        },
        activeBoardId || undefined
      );
      setActiveBoardId(saved.id);
      setIsSaveModalOpen(false);
      notify('Papan taktik berhasil disimpan ke Firebase Firestore');
    } catch (err: any) {
      notify(err?.message || 'Gagal menyimpan papan taktik', 'error');
    } finally {
      setIsSubmittingSave(false);
    }
  };

  const handleExportPng = async () => {
    if (!svgRef.current) return;
    const prevSel = selectedId;
    setSelectedId(null);
    // Allow React a frame to clear selection outlines before serializing SVG
    window.setTimeout(async () => {
      try {
        if (svgRef.current) {
          const safeName = (boardTitle || 'castindo-coach-board')
            .toLowerCase()
            .replace(/[^a-z0-9]+/gi, '-');
          await exportSvgElementToPng(svgRef.current, `${safeName}-step-${safeFrameIdx + 1}`);
          notify('Gambar papan taktik berhasil diekspor (PNG)');
        }
      } catch (err: any) {
        notify(err?.message || 'Gagal mengekspor gambar PNG', 'error');
      } finally {
        setSelectedId(prevSel);
      }
    }, 60);
  };

  // Selected element quick mutators
  const selectedElement = !isPlaying
    ? currentFrame.elements.find((e) => e.id === selectedId)
    : undefined;

  const patchSelectedElement = (updater: (el: CoachBoardElement) => CoachBoardElement) => {
    if (!selectedElement) return;
    updateCurrentFrameElements(
      currentFrame.elements.map((el) => (el.id === selectedElement.id ? updater(el) : el))
    );
  };

  const duplicateSelectedElement = () => {
    if (!selectedElement) return;
    let copy: CoachBoardElement;
    if (selectedElement.kind === 'line' || selectedElement.kind === 'freehand') {
      copy = {
        ...selectedElement,
        id: createBoardId(selectedElement.kind.slice(0, 2)),
        points: selectedElement.points.map((p) => ({ x: p.x + 24, y: p.y + 24 })),
      };
    } else if (selectedElement.kind === 'formation') {
      copy = {
        ...selectedElement,
        id: createBoardId('fm'),
        nodes: selectedElement.nodes.map((n) => ({
          ...n,
          id: createBoardId('nd'),
          x: n.x + 24,
          y: n.y + 24,
        })),
      };
    } else {
      copy = {
        ...selectedElement,
        id: createBoardId(selectedElement.kind.slice(0, 2)),
        x: selectedElement.x + 26,
        y: selectedElement.y + 26,
      };
    }
    updateCurrentFrameElements([...currentFrame.elements, copy]);
    setSelectedId(copy.id);
  };

  const filteredSavedBoards = useMemo(() => {
    if (libraryFilterCategory === 'all') return coachBoards;
    return coachBoards.filter((b) => b.category === libraryFilterCategory);
  }, [coachBoards, libraryFilterCategory]);

  const topTools: Array<{
    id: BoardToolMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'select', label: 'Pilih & Pindah (Select)', icon: <MousePointer2 className="w-4 h-4" /> },
    { id: 'lines', label: 'Garis & Panah (Lines)', icon: <ArrowUpRight className="w-4 h-4" /> },
    { id: 'areas', label: 'Zona & Area (Areas)', icon: <Pentagon className="w-4 h-4" /> },
    { id: 'formations', label: 'Formasi Terhubung (Formations)', icon: <Share2 className="w-4 h-4" /> },
    { id: 'freehand', label: 'Gambar Bebas (Freehand)', icon: <Pencil className="w-4 h-4" /> },
    { id: 'text', label: 'Teks Taktik (Text)', icon: <Type className="w-4 h-4" /> },
    {
      id: 'equipment',
      label: 'Peralatan Latihan (Equipment)',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 4h5l3 14h-11l3-14z" />
          <path d="M5 18h14" />
          <path d="M8.5 11h7" />
        </svg>
      ),
    },
    { id: 'pitch', label: 'Jenis Lapangan & Skuad (Pitch)', icon: <ImageIcon className="w-4 h-4" /> },
  ];

  const isHeadCoach = currentUser?.role === 'head_coach';

  return (
    <div
      className={
        isPresentMode && screenMode === 'editor'
          ? 'fixed inset-0 z-50 bg-[#071426] p-2 sm:p-3 flex flex-col gap-2 h-[100dvh] overflow-hidden'
          : 'flex-1 min-h-0 h-full flex flex-col gap-2 overflow-hidden relative'
      }
    >
      {/* Non-shifting Floating Feedback Toast */}
      {statusMessage && (
        <div
          className={`absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 shadow-xl ${
            statusMessage.tone === 'error'
              ? 'bg-rose-950/95 border-rose-500/40 text-rose-100'
              : 'bg-[#0F2744]/95 border-[#38BDF8]/50 text-[#EEF4FB]'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="p-0.5 hover:opacity-80 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* START SCREEN: TRAININGS LIST */}
      {screenMode === 'home' && (
        <CoachBoardHome
          boards={coachBoards}
          sessions={sessions}
          teams={teams}
          sessionFilterId={sessionFilterId}
          currentUserId={currentUser?.id}
          isAdmin={isAdmin}
          isHeadCoach={isHeadCoach}
          onOpenNewModal={() => setIsNewModalOpen(true)}
          onOpenBoard={handleLoadSavedBoard}
          onOpenSessionDetail={(board) => setSessionDetailBoard(board)}
          onClearSessionFilter={() => {
            setSessionFilterId(null);
            onClearInitialSessionId?.();
          }}
          onImportBoardFile={handleImportBoardFile}
          onDeleteBoards={handleDeleteBoardsBulk}
          onSaveBoardNotes={handleSaveBoardNotes}
        />
      )}

      {/* EDITOR SCREEN: TACTICAL PITCH WORKSPACE */}
      {screenMode === 'editor' && (
        <>
          {/* Compact Single-Line Academy Header Bar */}
          {!isPresentMode && (
            <div className="shrink-0 bg-white rounded-xl border border-[#DCE4EE] px-3 py-1.5 flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setScreenMode('home');
                  }}
                  title="Kembali ke Daftar Latihan"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F5F7FA] hover:bg-[#E1ECF9] text-[#0F2744] border border-[#DCE4EE] text-xs font-bold cursor-pointer shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Daftar</span>
                </button>
                <div className="w-7 h-7 rounded-lg bg-[#EEF4FB] border border-[#C7D8EC] text-[#1D4E89] flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex items-baseline gap-2 truncate">
                  <h2 className="font-display text-xs sm:text-sm font-extrabold text-[#0F2744] truncate">
                    {boardTitle}
                  </h2>
                  <span className="hidden sm:inline text-xs text-[#475D78] whitespace-nowrap shrink-0">
                    · {boardSport} · {boardCategory}
                    {activeBoardId ? ' · Tersimpan' : ''}
                  </span>
                </div>
                {activeBoardSessionRef.status !== 'standalone' && (
                  <button
                    type="button"
                    onClick={() =>
                      setSessionDetailBoard({
                        id: activeBoardId || 'preview',
                        title: boardTitle,
                        category: boardCategory,
                        teamId: boardTeamId,
                        sessionId: boardSessionId,
                        pitchType,
                        coachId: currentUser?.id || '',
                        coachName: currentUser?.name || '',
                        frames,
                        createdAt: '',
                        updatedAt: '',
                      })
                    }
                    className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                      activeBoardSessionRef.status === 'linked'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                    }`}
                    title="Lihat detail sesi latihan terhubung"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>
                      {activeBoardSessionRef.session
                        ? `${activeBoardSessionRef.session.focus} · ${formatIndonesianDate(activeBoardSessionRef.session.date)}`
                        : `ID: ${activeBoardSessionRef.sessionId}`}
                    </span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportJson}
                  title="Ekspor JSON untuk dibagikan atau diimpor ulang"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-lg bg-[#F5F7FA] hover:bg-[#E1ECF9] text-[#0F2744] border border-[#DCE4EE] cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#1D4E89]" />
                  <span className="hidden md:inline">Ekspor</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLibraryOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-lg bg-[#EEF4FB] hover:bg-[#E1ECF9] text-[#0F2744] border border-[#C7D8EC] cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#1D4E89]" />
                  <span>Koleksi ({coachBoards.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#1D4E89] hover:bg-[#163C6B] text-white cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          )}

          {/* Main Tactical Pitch Workspace (Castindo Navy Studio Frame + Turf Pitch inside) */}
          <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden border border-[#1C3D63] bg-gradient-to-br from-[#0A1B30] via-[#0F2744] to-[#071426] p-2 sm:p-2.5 shadow-xl flex flex-col gap-2">
            {/* TOP TOOLBAR */}
            <div className="shrink-0 flex items-center justify-between gap-1.5 overflow-x-auto pb-0.5">
              <div className="flex items-center gap-1.5 shrink-0">
                {/* Back to List Arrow */}
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setIsPresentMode(false);
                    setScreenMode('home');
                  }}
                  title="Kembali ke Daftar Latihan"
                  aria-label="Kembali ke Daftar Latihan"
                  className="h-8 sm:h-9 px-2.5 rounded-xl bg-[#071426]/90 text-white border border-[#264C78] hover:bg-[#163459] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                {/* Undo */}
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={isPlaying || undoStack.length === 0}
                  title="Batalkan aksi terakhir (Undo)"
                  aria-label="Batalkan aksi terakhir"
                  className="h-8 sm:h-9 px-2.5 rounded-xl bg-[#071426]/90 text-white border border-[#264C78] hover:bg-[#163459] disabled:opacity-40 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <Undo2 className="w-4 h-4" />
                </button>

            {/* Primary Drawing Tool Cluster */}
            <div
              className="flex items-center gap-0.5 sm:gap-1 p-1 rounded-xl bg-[#071426]/90 border border-[#264C78] shrink-0"
              role="toolbar"
              aria-label="Alat gambar taktik"
            >
              {topTools.map((tool) => {
                const active = toolMode === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => handleSelectTool(tool.id)}
                    title={tool.label}
                    aria-label={tool.label}
                    className={`w-8 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#1D4E89] text-white ring-1 ring-[#38BDF8]'
                        : 'text-[#C7DCF2] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {tool.icon}
                  </button>
                );
              })}
            </div>

            {/* Trash / Delete */}
            <button
              type="button"
              onClick={handleDeleteSelectedOrFrame}
              disabled={isPlaying || (!selectedId && currentFrame.elements.length === 0)}
              title={selectedId ? 'Hapus objek terpilih' : 'Bersihkan frame aktif'}
              aria-label={selectedId ? 'Hapus objek terpilih' : 'Bersihkan frame aktif'}
              className="h-8 sm:h-9 px-2.5 rounded-xl bg-[#071426]/90 text-[#DCE4EE] hover:text-rose-300 border border-[#264C78] hover:bg-rose-950/60 disabled:opacity-40 flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>

            {/* File Actions Cluster: New, Save, Export, Present */}
            <div className="flex items-center gap-0.5 sm:gap-1 p-1 rounded-xl bg-[#071426]/90 border border-[#264C78] shrink-0">
              <button
                type="button"
                onClick={() => setIsNewModalOpen(true)}
                title="Papan Baru / Template Formasi"
                aria-label="Papan Baru atau Template Formasi"
                className="w-8 h-7 rounded-lg text-[#C7DCF2] hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(true)}
                title="Simpan ke Database Akademi"
                aria-label="Simpan ke Database Akademi"
                className="w-8 h-7 rounded-lg text-[#C7DCF2] hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <Save className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleExportPng}
                title="Unduh Gambar PNG"
                aria-label="Unduh Gambar PNG"
                className="w-8 h-7 rounded-lg text-[#C7DCF2] hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPresentMode((v) => !v)}
                title={isPresentMode ? 'Keluar Mode Presentasi' : 'Mode Presentasi Layar Penuh'}
                aria-label={isPresentMode ? 'Keluar Mode Presentasi' : 'Mode Presentasi Layar Penuh'}
                className={`w-8 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                  isPresentMode
                    ? 'bg-[#1D4E89] text-white ring-1 ring-[#38BDF8]'
                    : 'text-[#C7DCF2] hover:bg-white/10 hover:text-white'
                }`}
              >
                {isPresentMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Right Panel Toggle */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isPresentMode && (
              <button
                type="button"
                onClick={() => setIsLibraryOpen(true)}
                className="h-8 sm:h-9 px-2.5 rounded-xl bg-[#071426]/90 text-xs font-bold text-white border border-[#264C78] hover:bg-[#163459] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-4 h-4 text-[#38BDF8]" />
                <span>Papan ({coachBoards.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!isPanelOpen && toolMode === 'select') {
                  setToolMode('lines');
                }
                setIsPanelOpen((v) => !v);
              }}
              title={isPanelOpen ? 'Tutup Panel Alat' : 'Buka Panel Alat'}
              aria-label={isPanelOpen ? 'Tutup Panel Alat' : 'Buka Panel Alat'}
              className={`h-8 sm:h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                isPanelOpen
                  ? 'bg-[#1D4E89] border-[#38BDF8] text-white'
                  : 'bg-[#071426]/90 border-[#264C78] text-[#DCE4EE] hover:bg-[#163459]'
              }`}
            >
              <PanelRightOpen className="w-4 h-4" />
              <span className="hidden sm:inline">Properti</span>
            </button>
          </div>
        </div>

        {/* MIDDLE WORKSPACE: LEFT PLAYER DOCK + CENTER PITCH CANVAS + RIGHT TOOL PANEL */}
        <div className="relative flex-1 min-h-0 flex flex-row items-stretch gap-2 overflow-hidden">
          {/* LEFT PLAYER TOKENS DOCK */}
          <div className="bg-[#071426]/92 border border-[#264C78] rounded-xl p-1.5 flex flex-col items-center justify-between gap-1 overflow-y-auto w-[46px] sm:w-[50px] shrink-0 h-full min-h-0">
            {/* Team Jersey Color Selector Dots */}
            <div
              className="grid grid-cols-2 gap-1 pb-1 border-b border-white/15 shrink-0"
              title="Pilih warna tim token pemain"
            >
              {PLAYER_TEAM_PRESETS.map((preset, idx) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setActiveTokenPresetIdx(idx)}
                  title={`Warna Token: ${preset.label}`}
                  aria-label={`Warna Token ${preset.label}`}
                  className={`w-3.5 h-3.5 rounded-full border transition-transform cursor-pointer ${
                    activeTokenPresetIdx === idx
                      ? 'ring-2 ring-[#38BDF8] scale-110 border-white'
                      : 'border-white/40 hover:scale-105'
                  }`}
                  style={{ backgroundColor: preset.color }}
                />
              ))}
            </div>

            {/* Jersey Token */}
            <button
              type="button"
              draggable
              onDragStart={(e) =>
                e.dataTransfer.setData(
                  'application/x-cfa-board-token',
                  JSON.stringify({ variant: 'jersey', number: 9 })
                )
              }
              onClick={() => spawnPlayerToken({ variant: 'jersey', number: 9 })}
              title="Tambah Token Jersey Pemain (Klik atau Seret ke Lapangan)"
              aria-label="Tambah Token Jersey Pemain"
              className="w-7 h-7 rounded-lg hover:bg-white/15 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <svg viewBox="-18 -16 36 32" className="w-6 h-6">
                <path
                  d="M -8,-12 L -3.5,-12 Q 0,-8 3.5,-12 L 8,-12 L 15,-5.5 L 11.5,1 L 8.5,-1 L 8.5,12.5 L -8.5,12.5 L -8.5,-1 L -11.5,1 L -15,-5.5 Z"
                  fill={activeTeamPreset.color}
                  stroke="#FFFFFF"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <text
                  x="0"
                  y="5"
                  textAnchor="middle"
                  fill={activeTeamPreset.color === '#FFFFFF' || activeTeamPreset.color === '#FACC15' ? '#0F2744' : '#FFFFFF'}
                  fontSize="10"
                  fontWeight="800"
                >
                  9
                </text>
              </svg>
            </button>

            {/* Blank Circle Token */}
            <button
              type="button"
              draggable
              onDragStart={(e) =>
                e.dataTransfer.setData(
                  'application/x-cfa-board-token',
                  JSON.stringify({ variant: 'circle' })
                )
              }
              onClick={() => spawnPlayerToken({ variant: 'circle' })}
              title="Tambah Token Lingkaran Pemain"
              aria-label="Tambah Token Lingkaran Pemain"
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <span
                className="w-5 h-5 rounded-full border-2 block"
                style={{ backgroundColor: activeTeamPreset.color, borderColor: '#FFFFFF' }}
              />
            </button>

            {/* Numbered 1–11 Player Tokens */}
            {Array.from({ length: 11 }, (_, idx) => idx + 1).map((num) => (
              <button
                key={num}
                type="button"
                draggable
                onDragStart={(e) =>
                  e.dataTransfer.setData(
                    'application/x-cfa-board-token',
                    JSON.stringify({ variant: 'circle', number: num })
                  )
                }
                onClick={() => spawnPlayerToken({ variant: 'circle', number: num })}
                title={`Pemain #${num} (Klik atau Seret ke Lapangan)`}
                aria-label={`Tambah Pemain Nomor ${num}`}
                className="w-6 h-6 sm:w-[26px] sm:h-[26px] rounded-full border text-[11px] font-extrabold flex items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-110"
                style={{
                  backgroundColor: num === 1 ? '#FACC15' : activeTeamPreset.color,
                  borderColor: '#FFFFFF',
                  color:
                    num === 1 || activeTeamPreset.color === '#FFFFFF' || activeTeamPreset.color === '#FACC15'
                      ? '#0F2744'
                      : '#FFFFFF',
                }}
              >
                {num}
              </button>
            ))}
          </div>

          {/* CENTER TACTICAL PITCH CANVAS (Auto-fitted inside remaining viewport via container query dimensions) */}
          <div className="flex-1 min-w-0 min-h-0 h-full flex items-center justify-center relative [container-type:size]">
            {/* Non-shifting Floating Quick Inspector Overlay when an object is selected */}
            {selectedElement && (
              <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-20 max-w-[96%] bg-[#071426]/92 backdrop-blur-md border border-[#264C78] rounded-xl px-2.5 py-1.5 flex flex-wrap items-center gap-2 text-xs text-white shadow-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#7DD3FC]">
                  {selectedElement.kind === 'player'
                    ? 'Pemain'
                    : selectedElement.kind === 'equipment'
                    ? 'Alat'
                    : selectedElement.kind === 'line'
                    ? 'Garis'
                    : selectedElement.kind === 'area'
                    ? 'Area'
                    : selectedElement.kind === 'formation'
                    ? 'Formasi'
                    : selectedElement.kind === 'text'
                    ? 'Teks'
                    : 'Coretan'}
                </span>

                {selectedElement.kind === 'player' && (
                  <>
                    <label className="flex items-center gap-1 text-[11px] text-slate-300">
                      <span>#</span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={selectedElement.number ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          patchSelectedElement((el) =>
                            el.kind === 'player'
                              ? { ...el, number: raw ? Math.max(1, Math.min(99, Number(raw))) : undefined }
                              : el
                          );
                        }}
                        className="w-10 px-1 py-0.5 rounded bg-white/10 border border-white/20 text-white text-[11px] text-center"
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="Nama..."
                      value={selectedElement.label || ''}
                      onChange={(e) =>
                        patchSelectedElement((el) =>
                          el.kind === 'player' ? { ...el, label: e.target.value } : el
                        )
                      }
                      className="w-24 px-1.5 py-0.5 rounded bg-white/10 border border-white/20 text-white text-[11px] placeholder-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchSelectedElement((el) =>
                          el.kind === 'player'
                            ? { ...el, variant: el.variant === 'jersey' ? 'circle' : 'jersey' }
                            : el
                        )
                      }
                      className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
                    >
                      {selectedElement.variant === 'jersey' ? 'Bulat' : 'Jersey'}
                    </button>
                    <div className="flex items-center gap-1">
                      {PLAYER_TEAM_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            patchSelectedElement((el) =>
                              el.kind === 'player'
                                ? { ...el, color: p.color, outlineColor: p.outlineColor }
                                : el
                            )
                          }
                          title={p.label}
                          className="w-4 h-4 rounded-full border border-white/50 cursor-pointer"
                          style={{ backgroundColor: p.color }}
                        />
                      ))}
                    </div>
                  </>
                )}

                {selectedElement.kind === 'equipment' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        patchSelectedElement((el) =>
                          el.kind === 'equipment' ? { ...el, rotation: (el.rotation - 45) % 360 } : el
                        )
                      }
                      className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 flex items-center gap-1 text-[11px] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> <span>-45°</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchSelectedElement((el) =>
                          el.kind === 'equipment' ? { ...el, rotation: (el.rotation + 45) % 360 } : el
                        )
                      }
                      className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 flex items-center gap-1 text-[11px] cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" /> <span>+45°</span>
                    </button>
                  </>
                )}

                {(selectedElement.kind === 'equipment' || selectedElement.kind === 'player') && (
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        patchSelectedElement((el) =>
                          el.kind === 'equipment' || el.kind === 'player'
                            ? { ...el, scale: Math.max(0.65, Math.round(((el.scale || 1) - 0.15) * 100) / 100) }
                            : el
                        )
                      }
                      className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                      title="Perkecil"
                    >
                      <ZoomOut className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchSelectedElement((el) =>
                          el.kind === 'equipment' || el.kind === 'player'
                            ? { ...el, scale: Math.min(2.2, Math.round(((el.scale || 1) + 0.15) * 100) / 100) }
                            : el
                        )
                      }
                      className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                      title="Perbesar"
                    >
                      <ZoomIn className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {selectedElement.kind === 'text' && (
                  <button
                    type="button"
                    onClick={() => handleRequestTextEdit(selectedElement.id)}
                    className="px-2 py-0.5 rounded bg-[#1D4E89] hover:bg-[#2463AE] font-bold text-[11px] cursor-pointer"
                  >
                    Edit Teks
                  </button>
                )}

                <div className="flex items-center gap-1 border-l border-white/15 pl-1.5">
                  <button
                    type="button"
                    onClick={duplicateSelectedElement}
                    title="Duplikat"
                    className="p-1 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelectedOrFrame}
                    title="Hapus"
                    className="p-1 rounded bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    title="Tutup seleksi"
                    className="p-1 rounded hover:bg-white/10 text-slate-300 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            <div className="aspect-video w-[min(100cqw,calc(100cqh*16/9))] h-[min(100cqh,calc(100cqw*9/16))] rounded-xl overflow-hidden shadow-2xl border border-white/15 bg-[#1C4217]">
              <CoachBoardCanvas
                svgRef={svgRef}
                pitchType={pitchType}
                fieldAppearance={fieldAppearance}
                elements={activeElements}
                selectedId={selectedId}
                toolMode={toolMode}
                drawConfig={drawConfig}
                isPlaying={isPlaying}
                onSelectElement={setSelectedId}
                onUpdateElements={(next) => updateCurrentFrameElements(next)}
                onRequestTextEdit={handleRequestTextEdit}
                onDropTokenFromDock={handleDropTokenFromDock}
              />
            </div>
          </div>

          {/* RIGHT CONTEXTUAL PROPERTY PANEL (Side column on desktop, slide-in overlay on mobile/tablet so page never scrolls) */}
          {isPanelOpen && toolMode !== 'select' && (
            <div className="lg:static absolute right-0 top-0 bottom-0 z-20 w-[252px] lg:w-auto h-full min-h-0 shrink-0">
              <CoachBoardPanels
                toolMode={toolMode}
                pitchType={pitchType}
                fieldAppearance={fieldAppearance}
                drawConfig={drawConfig}
                players={scopedPlayers}
                onClosePanel={() => setIsPanelOpen(false)}
                onUpdateConfig={(patch) => setDrawConfig((prev) => ({ ...prev, ...patch }))}
                onChangePitchType={(p) => setPitchType(p)}
                onUpdateFieldAppearance={(patch) =>
                  setFieldAppearance((prev) => ({ ...prev, ...patch }))
                }
                onSpawnEquipment={handleSpawnEquipment}
                onApplyPreset={handleApplyPreset}
                onSpawnNamedPlayer={handleSpawnNamedPlayer}
              />
            </div>
          )}
        </div>

        {/* BOTTOM KEYFRAME ANIMATION BAR */}
        <div className="shrink-0 flex items-center gap-2 overflow-x-auto pb-0.5">
          {/* Transport Controls: Play/Pause, Prev, Next */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#071426]/92 border border-[#264C78] text-white shrink-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              title={isPlaying ? 'Jeda Animasi' : 'Putar Animasi Taktik'}
              aria-label={isPlaying ? 'Jeda Animasi' : 'Putar Animasi Taktik'}
              className={`w-8 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                isPlaying
                  ? 'bg-[#F47721] text-white'
                  : 'hover:bg-[#1D4E89] text-white'
              }`}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCurrentFrameIdx((i) => Math.max(0, i - 1));
                setSelectedId(null);
              }}
              disabled={safeFrameIdx === 0}
              title="Langkah Sebelumnya"
              aria-label="Langkah Sebelumnya"
              className="w-7 h-7 rounded-lg hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCurrentFrameIdx((i) => Math.min(frames.length - 1, i + 1));
                setSelectedId(null);
              }}
              disabled={safeFrameIdx >= frames.length - 1}
              title="Langkah Berikutnya"
              aria-label="Langkah Berikutnya"
              className="w-7 h-7 rounded-lg hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Step Duration, Ease Curve & Add Frame */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#071426]/92 border border-[#264C78] text-white shrink-0">
            {/* Duration Stepper */}
            <div className="flex items-center gap-1 pl-1.5 pr-1">
              <span className="text-xs font-mono font-bold cfa-tabular min-w-[24px]">
                {(currentFrame.durationSec || 1.0).toFixed(1).replace('.', ',')}
              </span>
              <div className="flex flex-col leading-none">
                <button
                  type="button"
                  onClick={() => handleStepDuration(0.5)}
                  aria-label="Tambah durasi langkah"
                  className="text-[#C7DCF2] hover:text-white cursor-pointer"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepDuration(-0.5)}
                  aria-label="Kurangi durasi langkah"
                  className="text-[#C7DCF2] hover:text-white cursor-pointer"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Ease Selector */}
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-white/5 border border-white/10">
              <EaseCurveIcon ease={currentFrame.ease || 'ease-in-out'} />
              <select
                value={currentFrame.ease || 'ease-in-out'}
                onChange={(e) => handleChangeEase(e.target.value as BoardEaseType)}
                aria-label="Kurva transisi animasi"
                className="bg-transparent text-[11px] font-semibold text-white focus:outline-hidden cursor-pointer pr-1"
              >
                <option value="ease-in-out" className="bg-[#0F2744] text-white">Smooth</option>
                <option value="linear" className="bg-[#0F2744] text-white">Linear</option>
                <option value="ease-out" className="bg-[#0F2744] text-white">Cepat</option>
              </select>
            </div>

            {/* Add Keyframe Button */}
            <button
              type="button"
              onClick={handleAddFrame}
              title="Tambah Langkah Animasi Baru (Duplikasi posisi frame saat ini)"
              aria-label="Tambah Langkah Animasi Baru"
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer text-white"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Clickable Keyframe Timeline Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            {frames.map((frm, idx) => {
              const active = isPlaying ? playbackDisplayIdx === idx : safeFrameIdx === idx;
              return (
                <div
                  key={frm.id}
                  className={`group relative flex items-center rounded-xl transition-colors shrink-0 ${
                    active
                      ? 'bg-[#1D4E89] text-white ring-1 ring-[#38BDF8] shadow-md'
                      : 'bg-[#071426]/92 text-[#DCE4EE] border border-[#264C78] hover:bg-[#163459]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentFrameIdx(idx);
                      setSelectedId(null);
                      setUndoStack([]);
                    }}
                    className="px-2.5 py-0.5 flex flex-col items-center leading-tight cursor-pointer min-w-[40px]"
                  >
                    <span className="text-[11px] font-extrabold">{idx + 1}</span>
                    <span className="text-[9px] opacity-90 font-mono">
                      {(frm.durationSec || 1.0).toFixed(1).replace('.', ',')}
                    </span>
                  </button>
                  {frames.length > 1 && !isPlaying && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveFrame(idx);
                      }}
                      aria-label={`Hapus frame ${idx + 1}`}
                      className="hidden group-hover:flex absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white items-center justify-center cursor-pointer shadow"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
        </>
      )}

      {/* Inline Text Label Edit Modal */}
      {editingTextId && (
        <div className="fixed inset-0 z-50 bg-[#0A1B30]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCommitTextEdit}
            className="w-full max-w-sm bg-white rounded-2xl border border-[#DCE4EE] p-5 shadow-2xl space-y-4"
          >
            <h3 className="font-display text-sm font-extrabold text-[#0F2744]">
              Edit Teks Taktik di Lapangan
            </h3>
            <input
              type="text"
              autoFocus
              maxLength={80}
              value={editingTextDraft}
              onChange={(e) => setEditingTextDraft(e.target.value)}
              placeholder="Contoh: Pressing Zona Tinggi"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#DCE4EE] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingTextId(null)}
                className="px-3.5 py-2 text-xs font-bold rounded-xl bg-[#F5F7FA] text-[#475D78] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold rounded-xl bg-[#1D4E89] text-white cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Terapkan</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inline Confirm Clear Frame Modal */}
      {confirmClearFrame && (
        <div className="fixed inset-0 z-50 bg-[#0A1B30]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-[#DCE4EE] p-5 shadow-2xl space-y-4">
            <h3 className="font-display text-sm font-extrabold text-[#0F2744]">
              Bersihkan Seluruh Elemen di Frame {safeFrameIdx + 1}?
            </h3>
            <p className="text-xs text-[#475D78]">
              Semua pemain, garis, dan peralatan di langkah ini akan dihapus. Anda masih dapat memakai tombol Undo setelahnya.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearFrame(false)}
                className="px-3.5 py-2 text-xs font-bold rounded-xl bg-[#F5F7FA] text-[#475D78] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  updateCurrentFrameElements([]);
                  setSelectedId(null);
                  setConfirmClearFrame(false);
                }}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-rose-600 text-white cursor-pointer"
              >
                Bersihkan Frame
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Board Modal (Matching Reference Dialog with Title, Sport, 6 Visual Pitches, & Field Appearance) */}
      <NewBoardModal
        isOpen={isNewModalOpen}
        defaultCategory={boardCategory}
        defaultTeamId={boardTeamId}
        defaultSessionId={sessionFilterId || undefined}
        coachScopedTeamId={coachScopedTeamId}
        visibleTeams={visibleTeams}
        sessions={sessions}
        categories={BOARD_CATEGORIES}
        onClose={() => setIsNewModalOpen(false)}
        onCreate={handleCreateFromNewModal}
        onError={(msg) => notify(msg, 'error')}
      />

      {/* Save Tactical Board Modal */}
      {isSaveModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0A1B30]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBoardSubmit}
            className="w-full max-w-md bg-white rounded-2xl border border-[#DCE4EE] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-[#0F2744]">
                {activeBoardId ? 'Perbarui Papan Taktik' : 'Simpan Papan Taktik ke Database'}
              </h3>
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(false)}
                className="p-1 rounded-lg text-[#627D98] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#0F2744] mb-1">
                  Judul Sesi / Taktik
                </label>
                <input
                  type="text"
                  required
                  value={boardTitle}
                  onChange={(e) => setBoardTitle(e.target.value)}
                  placeholder="Contoh: Build-up dari Bawah Tim A"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE4EE] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0F2744] mb-1">Kategori</label>
                  <select
                    value={boardCategory}
                    onChange={(e) => setBoardCategory(e.target.value as CoachBoardCategory)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE4EE] bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
                  >
                    {BOARD_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F2744] mb-1">Kelompok Tim</label>
                  <select
                    value={coachScopedTeamId || boardTeamId}
                    disabled={Boolean(coachScopedTeamId)}
                    onChange={(e) => setBoardTeamId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE4EE] bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] disabled:opacity-75"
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

              <div>
                <label className="block text-xs font-bold text-[#0F2744] mb-1">
                  Hubungkan ke Sesi Latihan (Opsional)
                </label>
                <select
                  value={boardSessionId}
                  onChange={(e) => setBoardSessionId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE4EE] bg-white focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
                >
                  <option value="">Mandiri (belum terhubung ke jadwal sesi)</option>
                  {sortedSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {formatSessionOptionLabel(s, visibleTeams)}
                    </option>
                  ))}
                </select>
                {activeBoardSessionRef.session && (
                  <p className="text-[11px] text-emerald-700 mt-1">
                    Terhubung: {formatIndonesianDate(activeBoardSessionRef.session.date)} ·{' '}
                    {activeBoardSessionRef.session.time} · {activeBoardSessionRef.session.coachName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F2744] mb-1">
                  Catatan Kepelatihan (Opsional)
                </label>
                <textarea
                  rows={3}
                  value={boardNotes}
                  onChange={(e) => setBoardNotes(e.target.value)}
                  placeholder="Instruksi kunci, pressing trigger, atau rotasi posisi pemain..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DCE4EE] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#DCE4EE]">
              {activeBoardId ? (
                <button
                  type="button"
                  onClick={() => setActiveBoardId(null)}
                  className="text-xs font-bold text-[#1D4E89] hover:underline cursor-pointer"
                >
                  Simpan Sebagai Salinan Baru
                </button>
              ) : (
                <span className="text-[11px] text-[#627D98]">{frames.length} langkah animasi</span>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bg-[#F5F7FA] text-[#475D78] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSave}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingSave ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Saved Tactical Boards Library Modal */}
      {isLibraryOpen && (
        <div className="fixed inset-0 z-50 bg-[#0A1B30]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#DCE4EE] p-5 shadow-2xl flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE4EE]">
              <div>
                <h3 className="font-display text-base font-extrabold text-[#0F2744]">
                  Koleksi Papan Taktik Akademi
                </h3>
                <p className="text-xs text-[#475D78]">
                  Tersinkronisasi otomatis dengan database Firebase Firestore
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLibraryOpen(false)}
                className="p-1.5 rounded-lg text-[#627D98] hover:bg-[#F5F7FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 py-3 border-b border-[#DCE4EE]">
              {['all', ...BOARD_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setLibraryFilterCategory(cat)}
                  className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                    libraryFilterCategory === cat
                      ? 'bg-[#1D4E89] text-white'
                      : 'bg-[#F5F7FA] text-[#475D78] hover:bg-[#EEF4FB]'
                  }`}
                >
                  {cat === 'all' ? 'Semua Kategori' : cat}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
              {filteredSavedBoards.length === 0 ? (
                <div className="text-center py-10 px-4">
                  <p className="text-sm font-bold text-[#0F2744]">Belum ada papan taktik tersimpan</p>
                  <p className="text-xs text-[#627D98] mt-1">
                    Rancang taktik atau drill di kanvas lalu klik Simpan Papan untuk menyimpannya.
                  </p>
                </div>
              ) : (
                filteredSavedBoards.map((board) => {
                  const isDeleting = confirmDeleteBoardId === board.id;
                  return (
                    <div
                      key={board.id}
                      className="p-3.5 rounded-xl border border-[#DCE4EE] hover:border-[#1D4E89] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-extrabold text-[#0F2744] truncate">
                            {board.title}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#EEF4FB] text-[#1D4E89]">
                            {board.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#475D78] mt-0.5">
                          Pelatih: {board.coachName} · {board.frames?.length || 1} frame · Diperbarui{' '}
                          {new Date(board.updatedAt || board.createdAt).toLocaleDateString('id-ID')}
                        </p>
                        {board.notes && (
                          <p className="text-xs text-[#334E68] mt-1 line-clamp-1">{board.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isDeleting ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteCoachBoard(board.id);
                                if (activeBoardId === board.id) setActiveBoardId(null);
                                setConfirmDeleteBoardId(null);
                                notify('Papan taktik dihapus');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBoardId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleLoadSavedBoard(board)}
                              className="px-3 py-1.5 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold cursor-pointer"
                            >
                              Buka Papan
                            </button>
                            {(isAdmin || board.coachId === currentUser?.id) && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBoardId(board.id)}
                                title="Hapus papan tersimpan"
                                className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Read-Only Live Session Reference Detail Modal */}
      {sessionDetailBoard && (() => {
        const ref = resolveBoardSessionRef(sessionDetailBoard, sessions, teams);
        const count = ref.sessionId
          ? getBoardsForSessionId(coachBoards, ref.sessionId).length
          : 0;
        return (
          <SessionReferenceModal
            session={ref.session}
            missingSessionId={ref.status === 'missing_session' ? ref.sessionId : null}
            teams={teams}
            linkedBoardsCount={count}
            onClose={() => setSessionDetailBoard(null)}
            onNavigateToSessions={onNavigateToSessions}
          />
        );
      })()}
    </div>
  );
};
