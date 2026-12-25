import React, { useState } from 'react';
import { X, ClipboardList, Calendar, Clock, Save, Shield } from 'lucide-react';
import {
  SessionStatus,
  TrainingFocus,
  TrainingSession,
  TrainingSessionCategory,
} from '../../types/database.ts';
import { useData } from '../../context/DataContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { getWibNowParts, normalizeDateIso } from '../../utils/academyAnalytics.ts';
import {
  PLAYER_CATEGORIES,
  formatPlayerCategoryLabel,
  getExplicitPlayerCategory,
  getSessionCategoryId,
  resolveCoachScope,
  resolveSessionCategory,
} from '../../utils/playerCategories.ts';

interface SessionFormModalProps {
  sessionToEdit?: TrainingSession | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (session: TrainingSession) => void;
}

const FOCUS_OPTIONS: TrainingFocus[] = [
  'Koordinasi & Keterampilan Gerak',
  'Dribbling',
  'Passing & Kontrol Bola',
  'Finishing',
  'Situasi 1v1',
  'Small-Sided Games (SSG)',
  'Pemahaman Taktik',
  'Permainan 7v7',
  'Transisi Menyerang & Bertahan',
  'Pemulihan & Intensitas Rendah',
];

const DEFAULT_OBJECTIVES: Record<TrainingFocus, string> = {
  'Koordinasi & Keterampilan Gerak': 'Mengembangkan kelincahan gerak kaki, keseimbangan dinamis, dan kesadaran spasial.',
  'Dribbling': 'Penguasaan sentuhan bola dekat, perubahan arah cepat, dan dribble 1v1 dengan percaya diri.',
  'Passing & Kontrol Bola': 'Akurasi umpan mendatar kaki dalam dan first touch mengarah ke ruang bebas.',
  'Finishing': 'Teknik penempatan bola ke gawang, ketenangan saat peluang, dan shooting akurat.',
  'Situasi 1v1': 'Keberanian duel 1v1 menyerang dan posisi bertahan menunda pergerakan lawan.',
  'Small-Sided Games (SSG)': 'Aplikasi keterampilan teknik dalam permainan mini intensif dengan sentuhan bola maksimal.',
  'Pemahaman Taktik': 'Pemahaman formasi dasar 2-3-1, transisi bermain, dan komunikasi antarlini.',
  'Permainan 7v7': 'Penerapan formasi 2-3-1 pada format 7v7, menjaga jarak antarpemain, dan transisi cepat.',
  'Transisi Menyerang & Bertahan': 'Reaksi cepat saat kehilangan bola dan reorganisasi lini serang saat merebut bola.',
  'Pemulihan & Intensitas Rendah': 'Regenerasi fisik, permainan santai fun game, dan pemulihan kebugaran.',
};

export const SessionFormModal: React.FC<SessionFormModalProps> = ({
  sessionToEdit,
  isOpen,
  onClose,
  onSaved,
}) => {
  const { teams, activePlayers, selectedTeamId, createSession, updateSession } = useData();
  const { currentUser, isAdmin, isCoach, logout } = useAuth();

  const coachScope = resolveCoachScope(currentUser);
  const coachAssignedTeamId = !isAdmin && isCoach ? coachScope.legacyTeamId : null;
  const coachAssignedCategory = !isAdmin && isCoach ? coachScope.category : null;

  const isEditing = Boolean(sessionToEdit);

  const defaultTeamId =
    coachAssignedTeamId || (selectedTeamId && selectedTeamId !== 'all' ? selectedTeamId : 'all');

  const initialResolvedCategory = resolveSessionCategory(sessionToEdit);

  const [date, setDate] = useState(
    normalizeDateIso(sessionToEdit?.date) || getWibNowParts().dateIso
  );
  const [time, setTime] = useState(sessionToEdit?.time || '16:00 - 17:15');
  const [teamId, setTeamId] = useState(sessionToEdit?.teamId || defaultTeamId);
  const [sessionCategory, setSessionCategory] = useState<TrainingSessionCategory>(
    coachAssignedCategory || initialResolvedCategory?.category || 'ALL'
  );
  const [coachName, setCoachName] = useState(
    sessionToEdit?.coachName || currentUser?.name || 'Coach Wildan'
  );
  const [focus, setFocus] = useState<TrainingFocus>(
    sessionToEdit?.focus || 'Dribbling'
  );
  const [objective, setObjective] = useState(
    sessionToEdit?.objective || DEFAULT_OBJECTIVES['Dribbling']
  );
  const [drillDescription, setDrillDescription] = useState(
    sessionToEdit?.drillDescription || ''
  );
  const [plannedDurationMinutes, setPlannedDurationMinutes] = useState(
    sessionToEdit?.plannedDurationMinutes || 75
  );
  const [actualDurationMinutes, setActualDurationMinutes] = useState(
    sessionToEdit?.actualDurationMinutes || 75
  );
  const [equipment, setEquipment] = useState(
    sessionToEdit?.equipment || 'Bola (15), Marker (30)'
  );
  const [location, setLocation] = useState(
    sessionToEdit?.location || 'Lapangan Utama Castindo'
  );
  const [evaluationNotes, setEvaluationNotes] = useState(
    sessionToEdit?.evaluationNotes || ''
  );
  const [status, setStatus] = useState<SessionStatus>(
    sessionToEdit?.status || 'scheduled'
  );

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Synchronize state when opening modal or changing sessionToEdit
  React.useEffect(() => {
    if (isOpen) {
      const todayStr = getWibNowParts().dateIso;
      if (sessionToEdit) {
        const resolved = resolveSessionCategory(sessionToEdit);
        setDate(normalizeDateIso(sessionToEdit.date) || todayStr);
        setTime(sessionToEdit.time || '16:00 - 17:15');
        setTeamId(coachAssignedTeamId || sessionToEdit.teamId || defaultTeamId);
        setSessionCategory(coachAssignedCategory || resolved?.category || 'ALL');
        setCoachName(sessionToEdit.coachName || currentUser?.name || 'Coach CFA');
        setFocus(sessionToEdit.focus || 'Dribbling');
        setObjective(sessionToEdit.objective || DEFAULT_OBJECTIVES[sessionToEdit.focus || 'Dribbling']);
        setDrillDescription(sessionToEdit.drillDescription || '');
        setPlannedDurationMinutes(sessionToEdit.plannedDurationMinutes || 75);
        setActualDurationMinutes(sessionToEdit.actualDurationMinutes || 75);
        setEquipment(sessionToEdit.equipment || 'Bola (15), Marker (30)');
        setLocation(sessionToEdit.location || 'Lapangan Utama Castindo');
        setEvaluationNotes(sessionToEdit.evaluationNotes || '');
        setStatus(sessionToEdit.status || 'scheduled');
      } else {
        setDate(todayStr);
        setTime('16:00 - 17:15');
        setTeamId(defaultTeamId);
        setSessionCategory(coachAssignedCategory || 'ALL');
        setCoachName(currentUser?.name || 'Coach CFA');
        setFocus('Dribbling');
        setObjective(DEFAULT_OBJECTIVES['Dribbling']);
        setDrillDescription('1. Rondo pemanasan (15m). 2. Slalom dribble zig-zag 5 cone (25m). 3. SSG 3v3 gerbang mini (30m).');
        setPlannedDurationMinutes(75);
        setActualDurationMinutes(75);
        setEquipment('Bola (15), Marker (30)');
        setLocation('Lapangan Utama Castindo');
        setEvaluationNotes('');
        setStatus('scheduled');
      }
      setError(null);
    }
  }, [isOpen, sessionToEdit, currentUser, coachAssignedTeamId, coachAssignedCategory, defaultTeamId]);

  const categoryPlayerCount = React.useMemo(() => {
    if (sessionCategory === 'ALL') return activePlayers.length;
    return activePlayers.filter((p) => getExplicitPlayerCategory(p) === sessionCategory).length;
  }, [activePlayers, sessionCategory]);

  const uncategorizedCount = React.useMemo(
    () => activePlayers.filter((p) => getExplicitPlayerCategory(p) === null).length,
    [activePlayers]
  );

  const legacyTeamLabel = React.useMemo(() => {
    if (!sessionToEdit || resolveSessionCategory(sessionToEdit)) return null;
    if (!sessionToEdit.teamId || sessionToEdit.teamId === 'all') return 'Semua Kelompok Tim';
    return teams.find((t) => t.id === sessionToEdit.teamId)?.name || sessionToEdit.teamId;
  }, [sessionToEdit, teams]);

  if (!isOpen) return null;

  const handleFocusChange = (newFocus: TrainingFocus) => {
    setFocus(newFocus);
    // If objective is currently empty or matches any default objective, update to new focus objective
    const isCurrentDefault = Object.values(DEFAULT_OBJECTIVES).includes(objective.trim());
    if (!objective.trim() || isCurrentDefault) {
      setObjective(DEFAULT_OBJECTIVES[newFocus] || `Pembinaan keterampilan materi ${newFocus}`);
    }
  };

  const handleApplyPresetTemplate = (type: 'dribble' | 'passing' | 'game7v7') => {
    if (type === 'dribble') {
      setFocus('Dribbling');
      setObjective(DEFAULT_OBJECTIVES['Dribbling']);
      setDrillDescription('1. Rondo pemanasan (15m). 2. Slalom dribble zig-zag 5 cone (25m). 3. SSG 3v3 gerbang mini (30m).');
      setEquipment('Bola (15), Marker (25)');
    } else if (type === 'passing') {
      setFocus('Passing & Kontrol Bola');
      setObjective(DEFAULT_OBJECTIVES['Passing & Kontrol Bola']);
      setDrillDescription('1. Kelincahan gerak kaki (15m). 2. Passing 2 sentuhan berpasangan 6m (25m). 3. Game 4v4 + netral (30m).');
      setEquipment('Bola (15), Marker (20)');
    } else if (type === 'game7v7') {
      setFocus('Permainan 7v7');
      setObjective(DEFAULT_OBJECTIVES['Permainan 7v7']);
      setDrillDescription('1. Pemanasan fun tag (10m). 2. Rotasi build-up 7v0 (20m). 3. Internal game 7v7 (40m).');
      setEquipment('Bola (15), Marker (30)');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) {
      setError('Tanggal sesi wajib diisi.');
      return;
    }

    const finalObjective = objective.trim() || DEFAULT_OBJECTIVES[focus] || `Pembinaan fokus ${focus} usia dini`;
    const finalCoach = coachName.trim() || currentUser?.name || 'Coach CFA';

    setIsSubmitting(true);
    setError(null);

    try {
      const resolvedTeamId =
        coachAssignedTeamId ||
        (isEditing && sessionToEdit?.teamId ? sessionToEdit.teamId : 'all');

      const finalCategory = coachAssignedCategory || sessionCategory;
      const payload: Partial<TrainingSession> = {
        date: normalizeDateIso(date) || getWibNowParts().dateIso,
        time: time.trim() || '16:00 - 17:15',
        teamId: resolvedTeamId,
        playerCategory: finalCategory,
        playerCategoryId: getSessionCategoryId(finalCategory),
        coachName: finalCoach,
        focus,
        objective: finalObjective,
        drillDescription: drillDescription.trim(),
        plannedDurationMinutes: Number(plannedDurationMinutes) || 75,
        actualDurationMinutes: Number(actualDurationMinutes) || 75,
        equipment: equipment.trim() || 'Bola (15), Marker (30)',
        location: location.trim() || 'Lapangan Utama Castindo',
        evaluationNotes: evaluationNotes.trim(),
        status,
      };

      let result: TrainingSession;
      if (isEditing && sessionToEdit) {
        result = await updateSession(sessionToEdit.id, payload);
      } else {
        result = await createSession(payload);
      }

      if (onSaved) onSaved(result);
      onClose();
    } catch (err: any) {
      console.error('Error saving session:', err);
      setError(err.message || 'Gagal menyimpan sesi latihan');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden my-6">
        {/* Header */}
        <div className="px-6 py-4 bg-[#15365E] text-white flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <ClipboardList className="w-5 h-5 text-[#93C5FD]" />
            <div>
              <h2 className="text-base font-bold">
                {isEditing ? `Edit Sesi: ${sessionToEdit?.id}` : 'Buat Sesi Latihan Baru'}
              </h2>
              <p className="text-xs text-[#DCE8F8]">
                Format Pembinaan 7v7 • Frekuensi 3 Sesi Per Minggu
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-[#DCE8F8] hover:bg-[#0F2744]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Template Quick Actions */}
        {!isEditing && (
          <div className="px-6 py-2.5 bg-[#EEF4FB]/70 border-b border-[#C7D8EC] flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#0F2744]">Template Cepat 7v7:</span>
            <button
              type="button"
              onClick={() => handleApplyPresetTemplate('dribble')}
              className="px-2 py-1 bg-white hover:bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC] rounded font-medium shadow-2xs"
            >
              + Sesi Dribble & 1v1
            </button>
            <button
              type="button"
              onClick={() => handleApplyPresetTemplate('passing')}
              className="px-2 py-1 bg-white hover:bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC] rounded font-medium shadow-2xs"
            >
              + Sesi Passing & Kontrol
            </button>
            <button
              type="button"
              onClick={() => handleApplyPresetTemplate('game7v7')}
              className="px-2 py-1 bg-white hover:bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC] rounded font-medium shadow-2xs"
            >
              + Sesi Game 7v7
            </button>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-medium">{error}</span>
              {(error.toLowerCase().includes('autentikasi') || error.toLowerCase().includes('login') || error.toLowerCase().includes('unauthorized')) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    logout();
                  }}
                  className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-md text-xs whitespace-nowrap self-start sm:self-auto cursor-pointer"
                >
                  Login Ulang
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Tanggal Sesi *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Waktu Sesi</label>
              <input
                type="text"
                placeholder="16:00 - 17:15"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">
                Kategori Kelompok Pemain *
              </label>
              <select
                aria-label="Kategori Kelompok Pemain"
                disabled={Boolean(coachAssignedCategory)}
                value={coachAssignedCategory || sessionCategory}
                onChange={(e) => setSessionCategory(e.target.value as TrainingSessionCategory)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden font-semibold bg-white disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {!coachAssignedCategory && (
                  <option value="ALL">Semua Kelompok (Seluruh Akademi)</option>
                )}
                {PLAYER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatPlayerCategoryLabel(cat)}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-[#475D78] mt-1 leading-snug">
                {(coachAssignedCategory || sessionCategory) === 'ALL'
                  ? `Menampilkan seluruh ${categoryPlayerCount} atlet aktif saat presensi.`
                  : `${categoryPlayerCount} atlet terdaftar di kategori ${formatPlayerCategoryLabel((coachAssignedCategory || sessionCategory) as any)} (ID: ${getSessionCategoryId(coachAssignedCategory || sessionCategory)}).`}
              </p>
            </div>
          </div>

          {(legacyTeamLabel || (sessionCategory !== 'ALL' && uncategorizedCount > 0)) && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] space-y-0.5">
              {legacyTeamLabel && (
                <p>
                  Jadwal lama sebelumnya menggunakan tim <strong>{legacyTeamLabel}</strong>. Memilih kategori akan menghubungkan presensi secara otomatis tanpa menghapus riwayat lama.
                </p>
              )}
              {sessionCategory !== 'ALL' && uncategorizedCount > 0 && (
                <p>
                  Catatan: terdapat <strong>{uncategorizedCount} atlet aktif</strong> yang belum memiliki kategori di profil pemain sehingga tidak dimasukkan otomatis ke {sessionCategory}.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Fokus Latihan (Kurikulum) *</label>
              <select
                value={focus}
                onChange={(e) => handleFocusChange(e.target.value as TrainingFocus)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden font-medium"
              >
                {FOCUS_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Pelatih Penanggung Jawab</label>
              <input
                type="text"
                required
                value={coachName}
                onChange={(e) => setCoachName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Tujuan Sesi (Objectives) *</label>
            <input
              type="text"
              required
              placeholder="Contoh: Mengembangkan kontrol bola dekat dan passing mendatar akurat di bawah tekanan 1v1..."
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
            />
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Materi & Deskripsi Aktivitas Drill</label>
            <textarea
              rows={3}
              placeholder="1. Pemanasan koordinasi (15m)... 2. Drill teknis berpasangan (25m)... 3. Game 7v7 bersyarat (30m)..."
              value={drillDescription}
              onChange={(e) => setDrillDescription(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden font-mono text-[11px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Durasi Rencana (Menit)</label>
              <input
                type="number"
                min="15"
                max="180"
                value={plannedDurationMinutes}
                onChange={(e) => setPlannedDurationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Durasi Aktual (Menit)</label>
              <input
                type="number"
                min="0"
                max="180"
                value={actualDurationMinutes}
                onChange={(e) => setActualDurationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Status Sesi</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as SessionStatus)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden font-bold"
              >
                <option value="scheduled">Terjadwal (Scheduled)</option>
                <option value="completed">Selesai (Completed)</option>
                <option value="cancelled">Dibatalkan (Cancelled)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Lokasi / Lapangan Latihan</label>
              <input
                type="text"
                placeholder="Contoh: Lapangan Utama Castindo"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Peralatan Latihan (Bola & Marker)</label>
              <input
                type="text"
                placeholder="Contoh: Bola (15), Marker (30)"
                value={equipment}
                onChange={(e) => setEquipment(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Catatan Evaluasi Sesi oleh Pelatih</label>
            <textarea
              rows={2}
              placeholder="Contoh: Anak-anak sangat antusias. Transisi bertahan perlu diperkuat di sesi berikutnya..."
              value={evaluationNotes}
              onChange={(e) => setEvaluationNotes(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
            />
          </div>

          <div className="pt-3 border-t border-gray-200 flex justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center space-x-1.5 px-4 py-2 bg-[#1D4E89] text-white rounded-lg font-bold hover:bg-[#0F2744] shadow-xs disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Sesi Latihan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
