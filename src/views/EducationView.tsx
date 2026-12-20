import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Search,
  Save,
  ChevronRight,
  Target,
  CheckSquare,
  Compass,
} from 'lucide-react';
import {
  COACHING_EDUCATION_CATEGORIES,
  COACHING_EDUCATION_MODULES,
  CoachingEducationModule,
  EducationCategoryId,
} from '../data/coachingEducation.ts';
import { EducationLearningStatus } from '../types/database.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useData } from '../context/DataContext.tsx';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';

const LEARNING_STATUS_META: Record<
  EducationLearningStatus,
  { label: string; textColor: string; bgActive: string }
> = {
  not_started: {
    label: 'Belum Mulai',
    textColor: 'text-[#475D78]',
    bgActive: 'bg-[#0F2744] text-white',
  },
  in_progress: {
    label: 'Sedang Dipelajari',
    textColor: 'text-[#1D4E89]',
    bgActive: 'bg-[#1D4E89] text-white',
  },
  completed: {
    label: 'Selesai',
    textColor: 'text-[#1D4E89]',
    bgActive: 'bg-[#1D4E89] text-white',
  },
};

export const EducationView: React.FC = () => {
  const { currentUser } = useAuth();
  const { coachEducationProgress, saveEducationProgress } = useData();

  const [selectedCategory, setSelectedCategory] = useState<'all' | EducationCategoryId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EducationLearningStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    COACHING_EDUCATION_MODULES[0]?.id || ''
  );

  // Per-user progress lookup
  const userProgressMap = useMemo(() => {
    const map = new Map<
      string,
      { status: EducationLearningStatus; notes: string; completedAt?: string; updatedAt: string }
    >();
    if (!currentUser?.id) return map;
    (coachEducationProgress || [])
      .filter((p) => p.userId === currentUser.id)
      .forEach((p) => {
        map.set(p.moduleId, {
          status: p.status,
          notes: p.notes || '',
          completedAt: p.completedAt,
          updatedAt: p.updatedAt,
        });
      });
    return map;
  }, [coachEducationProgress, currentUser?.id]);

  const progressSummary = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    COACHING_EDUCATION_MODULES.forEach((mod) => {
      const st = userProgressMap.get(mod.id)?.status || 'not_started';
      if (st === 'completed') completed++;
      else if (st === 'in_progress') inProgress++;
      else notStarted++;
    });
    const total = COACHING_EDUCATION_MODULES.length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, notStarted, pct };
  }, [userProgressMap]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COACHING_EDUCATION_MODULES.filter((mod) => {
      if (selectedCategory !== 'all' && mod.category !== selectedCategory) return false;
      const st = userProgressMap.get(mod.id)?.status || 'not_started';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (q) {
        const matches =
          mod.title.toLowerCase().includes(q) ||
          mod.summary.toLowerCase().includes(q) ||
          mod.categoryLabel.toLowerCase().includes(q) ||
          mod.ageFocus.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [selectedCategory, statusFilter, searchQuery, userProgressMap]);

  const activeModule: CoachingEducationModule | null = useMemo(() => {
    return (
      COACHING_EDUCATION_MODULES.find((m) => m.id === selectedModuleId) ||
      filteredModules[0] ||
      COACHING_EDUCATION_MODULES[0] ||
      null
    );
  }, [selectedModuleId, filteredModules]);

  const activeProgress = activeModule ? userProgressMap.get(activeModule.id) : undefined;
  const [notesDraft, setNotesDraft] = useState<string>(activeProgress?.notes || '');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  useEffect(() => {
    setNotesDraft(activeProgress?.notes || '');
    setFeedback(null);
  }, [activeModule?.id, activeProgress?.notes]);

  const handleSaveStatus = async (
    nextStatus: EducationLearningStatus,
    customNotes?: string
  ) => {
    if (!currentUser?.id || !activeModule) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      await saveEducationProgress({
        userId: currentUser.id,
        moduleId: activeModule.id,
        category: activeModule.category,
        status: nextStatus,
        notes: (customNotes !== undefined ? customNotes : notesDraft).trim(),
      });
      setFeedback({
        type: 'ok',
        msg: `Status materi "${activeModule.title}" disimpan (${LEARNING_STATUS_META[nextStatus].label}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal menyimpan progres pembelajaran.'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview Banner + Progress Summary */}
      <div className="bg-white rounded-2xl border border-[#DCE4EE] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              Castindo Coach Education Hub
            </p>
            <h2 className="font-display text-xl font-extrabold text-[#0F2744]">
              Kurikulum & Materi Pengembangan Pelatih
            </h2>
            <p className="text-xs text-[#475D78] max-w-2xl">
              Pelajari 6 pilar kurikulum kepelatihan Castindo dan catat status pembelajaran serta
              refleksi lapangan Anda secara tersinkronisasi.
            </p>
          </div>

          <div className="grid grid-cols-4 gap-3 shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] text-center">
              <div className="font-display text-lg font-extrabold text-[#0F2744] cfa-tabular">
                {progressSummary.pct}%
              </div>
              <div className="text-[10px] font-bold text-[#475D78]">Tuntas</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] text-center">
              <div className="font-display text-lg font-extrabold text-[#1D4E89] cfa-tabular">
                {progressSummary.completed}
              </div>
              <div className="text-[10px] font-bold text-[#475D78]">Selesai</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] text-center">
              <div className="font-display text-lg font-extrabold text-[#1D4E89] cfa-tabular">
                {progressSummary.inProgress}
              </div>
              <div className="text-[10px] font-bold text-[#475D78]">Diproses</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] text-center">
              <div className="font-display text-lg font-extrabold text-[#475D78] cfa-tabular">
                {progressSummary.notStarted}
              </div>
              <div className="text-[10px] font-bold text-[#475D78]">Belum</div>
            </div>
          </div>
        </div>

        <div className="mt-4 w-full h-2 rounded-full bg-[#EEF4FB] overflow-hidden">
          <div
            className="h-2 rounded-full bg-[#1D4E89] transition-all"
            style={{ width: `${progressSummary.pct}%` }}
          />
        </div>
      </div>

      {/* Category Filter Tabs & Search */}
      <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-[#0F2744] text-white'
                : 'bg-[#F5F7FA] text-[#475D78] hover:text-[#0F2744] border border-[#DCE4EE]'
            }`}
          >
            Semua Kategori ({COACHING_EDUCATION_MODULES.length})
          </button>
          {COACHING_EDUCATION_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCategory === cat.id
                  ? 'bg-[#1D4E89] text-white'
                  : 'bg-[#F5F7FA] text-[#475D78] hover:text-[#0F2744] border border-[#DCE4EE]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#DCE4EE]">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#627D98]" />
            <input
              type="text"
              placeholder="Cari judul materi, kelompok usia, atau topik..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
            />
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="font-bold text-[#475D78]">Status Belajar:</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl font-semibold text-[#0F2744]"
            >
              <option value="all">Semua Status</option>
              <option value="not_started">Belum Mulai</option>
              <option value="in_progress">Sedang Dipelajari</option>
              <option value="completed">Selesai</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Split: Module List (5 cols) + Detail Reader & Progress (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 space-y-2.5">
          {filteredModules.length > 0 ? (
            filteredModules.map((mod) => {
              const st = userProgressMap.get(mod.id)?.status || 'not_started';
              const stMeta = LEARNING_STATUS_META[st];
              const isSelected = activeModule?.id === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setSelectedModuleId(mod.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-[#EEF4FB] border-[#1D4E89]'
                      : 'bg-white border-[#DCE4EE] hover:border-[#1D4E89]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="text-[#1D4E89] truncate">{mod.categoryLabel}</span>
                    <span className={`shrink-0 ${stMeta.textColor}`}>{stMeta.label}</span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#0F2744] leading-snug">
                    {mod.title}
                  </h3>
                  <div className="flex items-center justify-between text-[11px] text-[#475D78]">
                    <span>
                      {mod.level} · {mod.ageFocus}
                    </span>
                    <span className="inline-flex items-center gap-1 cfa-tabular shrink-0">
                      <Clock className="w-3 h-3" />
                      {mod.durationMinutes} mnt
                      <ChevronRight className="w-3.5 h-3.5 text-[#1D4E89]" />
                    </span>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-8 text-center text-xs text-[#475D78]">
              Tidak ada modul materi yang sesuai filter pencarian ini.
            </div>
          )}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7">
          {activeModule ? (
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-5 sm:p-6 space-y-5">
              <div className="space-y-2 pb-4 border-b border-[#DCE4EE]">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#475D78]">
                  <span className="font-bold text-[#1D4E89]">{activeModule.categoryLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Level {activeModule.level}</span>
                  <span aria-hidden="true">·</span>
                  <span className="cfa-tabular">{activeModule.durationMinutes} menit baca</span>
                  <span aria-hidden="true">·</span>
                  <span>Target Usia: {activeModule.ageFocus}</span>
                </div>
                <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0F2744] leading-snug">
                  {activeModule.title}
                </h3>
                <p className="text-xs sm:text-[13px] text-[#475D78] leading-relaxed">
                  {activeModule.summary}
                </p>
              </div>

              {/* Learning Status Selector */}
              <div className="space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#475D78]">
                  Status Pembelajaran Anda
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {(['not_started', 'in_progress', 'completed'] as EducationLearningStatus[]).map(
                    (stKey) => {
                      const currentSt = activeProgress?.status || 'not_started';
                      const active = currentSt === stKey;
                      const meta = LEARNING_STATUS_META[stKey];
                      return (
                        <button
                          key={stKey}
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveStatus(stKey)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
                            active
                              ? meta.bgActive
                              : 'bg-[#F5F7FA] text-[#475D78] hover:bg-[#EEF4FB] border border-[#DCE4EE]'
                          }`}
                        >
                          {stKey === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          <span>{meta.label}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold ${
                    feedback.type === 'ok'
                      ? 'bg-[#EEF4FB] border-[#C7D8EC] text-[#0F2744]'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {feedback.msg}
                </div>
              )}

              {/* Structured Content Sections */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#1D4E89]" />
                    <span>Tujuan Pembelajaran</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#475D78] list-disc pl-5">
                    {activeModule.objectives.map((obj, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {obj}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#DCE4EE]">
                  <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                    <Compass className="w-4 h-4 text-[#1D4E89]" />
                    <span>Prinsip Kunci di Lapangan</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#475D78] list-disc pl-5">
                    {activeModule.keyPrinciples.map((kp, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {kp}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#DCE4EE]">
                  <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#1D4E89]" />
                    <span>Contoh Rancangan Latihan & Drill</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#475D78] list-disc pl-5">
                    {activeModule.fieldDrills.map((dr, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {dr}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#DCE4EE]">
                  <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-[#1D4E89]" />
                    <span>Checklist Evaluasi Diri Pelatih</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#475D78] list-disc pl-5">
                    {activeModule.coachChecklist.map((chk, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {chk}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Coach Reflection Notes */}
              <div className="pt-4 border-t border-[#DCE4EE] space-y-2.5">
                <label className="block text-xs font-bold text-[#0F2744]">
                  Catatan Penerapan & Refleksi Pelatih (Tersimpan ke Profil Anda)
                </label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Catat penyesuaian drill untuk kelompok usia yang Anda pegang..."
                  className="w-full p-3 text-xs bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                />
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      handleSaveStatus(activeProgress?.status || 'in_progress', notesDraft)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Menyimpan...' : 'Simpan Catatan & Progres'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
