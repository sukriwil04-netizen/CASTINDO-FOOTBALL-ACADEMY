import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  ClipboardPlus,
  Download,
  ExternalLink,
  FileText,
  Link2,
  Search,
  Trash2,
  Unlink2,
  X,
} from 'lucide-react';
import type { CoachBoard, Team, TrainingSession } from '../../types/database.ts';
import { formatTrainingDateParen } from '../../utils/coachBoardUtils.ts';
import {
  boardMatchesSearchQuery,
  resolveBoardSessionRef,
} from '../../utils/coachBoardSessionLink.ts';
import { formatIndonesianDate } from '../../utils/formatters.ts';

interface CoachBoardHomeProps {
  boards: CoachBoard[];
  sessions: TrainingSession[];
  teams: Team[];
  sessionFilterId?: string | null;
  currentUserId?: string;
  isAdmin: boolean;
  isHeadCoach: boolean;
  onOpenNewModal: () => void;
  onOpenBoard: (board: CoachBoard) => void;
  onOpenSessionDetail: (board: CoachBoard) => void;
  onClearSessionFilter?: () => void;
  onImportBoardFile: (file: File) => void;
  onDeleteBoards: (boardIds: string[]) => Promise<void>;
  onSaveBoardNotes: (board: CoachBoard, nextNotes: string) => Promise<void>;
}

export const CoachBoardHome: React.FC<CoachBoardHomeProps> = ({
  boards,
  sessions,
  teams,
  sessionFilterId,
  currentUserId,
  isAdmin,
  isHeadCoach,
  onOpenNewModal,
  onOpenBoard,
  onOpenSessionDetail,
  onClearSessionFilter,
  onImportBoardFile,
  onDeleteBoards,
  onSaveBoardNotes,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [linkFilter, setLinkFilter] = useState<'all' | 'linked' | 'standalone'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [focusedBoardId, setFocusedBoardId] = useState<string | null>(null);
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const [notesModalBoard, setNotesModalBoard] = useState<CoachBoard | null>(null);
  const [notesDraft, setNotesDraft] = useState<string>('');
  const [isSavingNotes, setIsSavingNotes] = useState<boolean>(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const filteredSessionObj = useMemo(
    () => (sessionFilterId ? sessions.find((s) => s.id === sessionFilterId) || null : null),
    [sessions, sessionFilterId]
  );

  const linkCounts = useMemo(() => {
    let linked = 0;
    let standalone = 0;
    for (const b of boards) {
      if ((b.sessionId || '').trim()) linked += 1;
      else standalone += 1;
    }
    return { all: boards.length, linked, standalone };
  }, [boards]);

  const sortedAndFilteredBoards = useMemo(() => {
    const sorted = [...boards].sort((a, b) => {
      const da = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const db = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return db - da;
    });
    return sorted.filter((b) => {
      if (sessionFilterId && (b.sessionId || '').trim() !== sessionFilterId) return false;
      const hasSession = Boolean((b.sessionId || '').trim());
      if (linkFilter === 'linked' && !hasSession) return false;
      if (linkFilter === 'standalone' && hasSession) return false;
      return boardMatchesSearchQuery(b, searchQuery, sessions, teams);
    });
  }, [boards, searchQuery, linkFilter, sessionFilterId, sessions, teams]);

  const canDeleteBoard = (board: CoachBoard) =>
    isAdmin || isHeadCoach || (currentUserId ? board.coachId === currentUserId : false);

  const deletableSelectedIds = selectedIds.filter((id) => {
    const found = boards.find((b) => b.id === id);
    return found ? canDeleteBoard(found) : false;
  });

  const targetBoardForOpen = useMemo(() => {
    if (selectedIds.length > 0) {
      return boards.find((b) => b.id === selectedIds[0]) || null;
    }
    if (focusedBoardId) {
      return boards.find((b) => b.id === focusedBoardId) || null;
    }
    return null;
  }, [boards, selectedIds, focusedBoardId]);

  const toggleSelect = (boardId: string) => {
    setSelectedIds((prev) =>
      prev.includes(boardId) ? prev.filter((id) => id !== boardId) : [...prev, boardId]
    );
    setFocusedBoardId(boardId);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteIds || confirmDeleteIds.length === 0) return;
    setIsDeleting(true);
    try {
      await onDeleteBoards(confirmDeleteIds);
      setSelectedIds((prev) => prev.filter((id) => !confirmDeleteIds.includes(id)));
      if (focusedBoardId && confirmDeleteIds.includes(focusedBoardId)) {
        setFocusedBoardId(null);
      }
      setConfirmDeleteIds(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenNotesModal = (board: CoachBoard) => {
    setNotesModalBoard(board);
    setNotesDraft(board.notes || '');
  };

  const handleSubmitNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notesModalBoard) return;
    setIsSavingNotes(true);
    try {
      await onSaveBoardNotes(notesModalBoard, notesDraft);
      setNotesModalBoard(null);
    } finally {
      setIsSavingNotes(false);
    }
  };

  const canEditNotes = (board: CoachBoard) =>
    isAdmin || (currentUserId ? board.coachId === currentUserId : false);

  return (
    <div className="flex-1 min-h-0 h-full rounded-2xl bg-[#0F2744] border border-[#1C3D63] shadow-xl flex flex-col overflow-hidden text-white">
      {/* Top Action Toolbar matching Castindo Navy palette */}
      <div className="px-3.5 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5 bg-[#0F2744] shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenNewModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1D4E89] hover:bg-[#2463AE] border border-[#3B74B5] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors shadow-xs"
          >
            <ClipboardPlus className="w-4 h-4" />
            <span>New</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0A1B30] hover:bg-[#163459] border border-[#2B5280] text-[#EEF4FB] text-xs sm:text-sm font-bold cursor-pointer transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Import</span>
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBoardFile(file);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={deletableSelectedIds.length === 0}
            onClick={() => setConfirmDeleteIds(deletableSelectedIds)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0A1B30] hover:bg-rose-600 disabled:bg-[#0A1B30]/50 disabled:text-white/45 border border-[#2B5280] text-white text-xs sm:text-sm font-bold cursor-pointer disabled:cursor-not-allowed transition-colors shadow-xs"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete{deletableSelectedIds.length > 0 ? ` (${deletableSelectedIds.length})` : ''}</span>
          </button>

          <button
            type="button"
            disabled={!targetBoardForOpen}
            onClick={() => targetBoardForOpen && onOpenBoard(targetBoardForOpen)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1D4E89] hover:bg-[#2463AE] disabled:bg-[#1D4E89]/40 disabled:text-white/50 border border-[#3B74B5]/70 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:cursor-not-allowed transition-colors shadow-xs"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Open</span>
          </button>
        </div>
      </div>

      {/* Search Bar & Session Link Filter */}
      <div className="px-4 sm:px-5 py-2.5 bg-[#0A1B30] border-y border-[#1C3D63] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-3 flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#A6BED8] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search trainings, sessionId, fokus, atau pelatih..."
            aria-label="Search for trainings"
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-white placeholder-[#8BA7C7] focus:outline-hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Bersihkan pencarian"
              className="p-1 rounded hover:bg-white/10 text-[#A6BED8] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {sessionFilterId && (
            <button
              type="button"
              onClick={onClearSessionFilter}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1D4E89] border border-[#38BDF8] text-white text-[11px] font-bold cursor-pointer"
            >
              <Link2 className="w-3 h-3" />
              <span>
                Sesi: {filteredSessionObj ? filteredSessionObj.focus : sessionFilterId}
              </span>
              <X className="w-3 h-3" />
            </button>
          )}

          {(
            [
              { id: 'all', label: `Semua (${linkCounts.all})` },
              { id: 'linked', label: `Terhubung (${linkCounts.linked})` },
              { id: 'standalone', label: `Mandiri (${linkCounts.standalone})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setLinkFilter(f.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                linkFilter === f.id
                  ? 'bg-[#1D4E89] border-[#38BDF8] text-white'
                  : 'bg-[#0F2744] border-[#1C3D63] text-[#A6BED8] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Trainings List (Internal container scroll only, zero page scroll) */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-[#0A1B30] divide-y divide-[#1C3D63]/70">
        {sortedAndFilteredBoards.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#163459] border border-[#2B5280] flex items-center justify-center text-[#7DD3FC] mb-3">
              <FileText className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-white">
              {searchQuery ? 'Tidak ada materi latihan yang cocok' : 'Belum ada papan latihan tersimpan'}
            </p>
            <p className="text-xs text-[#A6BED8] mt-1 max-w-sm">
              {searchQuery
                ? 'Coba kata kunci lain atau bersihkan pencarian.'
                : 'Klik tombol New di pojok kiri atas untuk membuat taktik atau sesi latihan baru.'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={onOpenNewModal}
                className="mt-4 px-4 py-2 rounded-lg bg-[#1D4E89] hover:bg-[#2463AE] border border-[#3B74B5] text-xs font-bold text-white cursor-pointer"
              >
                + Buat Papan Baru
              </button>
            )}
          </div>
        ) : (
          sortedAndFilteredBoards.map((board) => {
            const isChecked = selectedIds.includes(board.id);
            const isFocused = focusedBoardId === board.id;
            const sessionRef = resolveBoardSessionRef(board, sessions, teams);
            return (
              <div
                key={board.id}
                onClick={() => setFocusedBoardId(board.id)}
                onDoubleClick={() => onOpenBoard(board)}
                className={`px-3.5 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                  isFocused || isChecked ? 'bg-white/[0.06]' : 'hover:bg-white/[0.035]'
                }`}
              >
                <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    aria-label={`Pilih ${board.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(board.id);
                    }}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      isChecked
                        ? 'bg-[#1D4E89] border-[#38BDF8] text-white'
                        : 'bg-[#163459] border-[#2B5280] hover:border-[#38BDF8]'
                    }`}
                  >
                    {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-[#C7DCF2] font-mono shrink-0 cfa-tabular">
                        {formatTrainingDateParen(board.updatedAt || board.createdAt)}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {board.title}
                      </span>
                      {sessionRef.status === 'linked' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold shrink-0">
                          <Link2 className="w-2.5 h-2.5" />
                          <span>Terhubung Sesi</span>
                        </span>
                      )}
                      {sessionRef.status === 'missing_session' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold shrink-0">
                          <Unlink2 className="w-2.5 h-2.5" />
                          <span>Sesi Perlu Diperiksa</span>
                        </span>
                      )}
                      {sessionRef.status === 'standalone' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[#C7DCF2] text-[10px] font-semibold shrink-0">
                          <span>Mandiri</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#A6BED8]">
                      {sessionRef.session ? (
                        <>
                          <span>
                            Sesi: <strong className="text-[#E2E8F0]">{sessionRef.session.focus}</strong>
                          </span>
                          <span>
                            Tgl: <strong className="text-[#E2E8F0]">{formatIndonesianDate(sessionRef.session.date)}</strong>
                          </span>
                          <span>
                            Tim: <strong className="text-[#E2E8F0]">{sessionRef.teamLabel}</strong>
                          </span>
                          <span>
                            Pelatih: <strong className="text-[#E2E8F0]">{sessionRef.session.coachName}</strong>
                          </span>
                        </>
                      ) : (
                        <>
                          <span>Tim: <strong className="text-[#E2E8F0]">{sessionRef.teamLabel}</strong></span>
                          <span>Pelatih: <strong className="text-[#E2E8F0]">{board.coachName}</strong></span>
                          <span>Kategori: <strong className="text-[#E2E8F0]">{board.category}</strong></span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 sm:gap-4 shrink-0 pl-8 sm:pl-0">
                  {sessionRef.status !== 'standalone' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenSessionDetail(board);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Detail Sesi</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenNotesModal(board);
                    }}
                    className="text-xs sm:text-sm font-semibold text-[#7DD3FC] hover:text-white cursor-pointer"
                  >
                    Notes
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenBoard(board);
                    }}
                    className="text-xs sm:text-sm font-semibold text-[#7DD3FC] hover:text-white cursor-pointer"
                  >
                    Open
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Inline Notes Modal */}
      {notesModalBoard && (
        <div className="fixed inset-0 z-50 bg-[#071426]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitNotes}
            className="w-full max-w-md bg-[#0F2744] text-white rounded-2xl border border-[#1C3D63] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#1C3D63] pb-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-white truncate">
                  Notes · {notesModalBoard.title}
                </h3>
                <p className="text-[11px] text-[#A6BED8] mt-0.5">
                  Pelatih: {notesModalBoard.coachName} · {notesModalBoard.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotesModalBoard(null)}
                className="p-1.5 rounded-lg text-[#A6BED8] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              rows={5}
              maxLength={1000}
              readOnly={!canEditNotes(notesModalBoard)}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder={
                canEditNotes(notesModalBoard)
                  ? 'Tuliskan catatan taktik, poin evaluasi, atau fokus latihan...'
                  : 'Belum ada catatan pada papan latihan ini.'
              }
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl bg-[#071426] border border-[#1C3D63] text-white placeholder-[#7C98B6] focus:outline-hidden focus:border-[#38BDF8]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNotesModalBoard(null)}
                className="px-4 py-2 text-xs font-bold rounded-lg border border-white/20 text-[#DCE4EE] hover:bg-white/5 cursor-pointer"
              >
                Tutup
              </button>
              {canEditNotes(notesModalBoard) && (
                <button
                  type="submit"
                  disabled={isSavingNotes}
                  className="px-5 py-2 text-xs font-bold rounded-lg bg-[#1D4E89] hover:bg-[#2463AE] text-white cursor-pointer disabled:opacity-50"
                >
                  {isSavingNotes ? 'Menyimpan...' : 'Simpan Notes'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Inline Delete Confirmation Modal */}
      {confirmDeleteIds && confirmDeleteIds.length > 0 && (
        <div className="fixed inset-0 z-50 bg-[#071426]/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#0F2744] text-white rounded-2xl border border-[#1C3D63] p-5 shadow-2xl space-y-4">
            <h3 className="text-sm sm:text-base font-bold text-white">
              Hapus {confirmDeleteIds.length} Papan Latihan?
            </h3>
            <p className="text-xs text-[#C7DCF2]">
              Data papan taktik yang dihapus akan dihilangkan secara permanen dari database Firebase Firestore akademi.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteIds(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-lg border border-white/20 text-[#DCE4EE] hover:bg-white/5 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
