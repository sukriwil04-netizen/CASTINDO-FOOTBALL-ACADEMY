import React, { useMemo, useState } from 'react';
import {
  UserCog,
  Award,
  Plus,
  Edit3,
  Trash2,
  X,
  Save,
  Search,
  BookOpen,
  CalendarCheck,
  Briefcase,
} from 'lucide-react';
import {
  CoachCertificate,
  CoachProfile,
  CoachTrainingHistoryItem,
} from '../types/database.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useData } from '../context/DataContext.tsx';
import { calculateCoachAttendanceSummary } from '../utils/academyAnalytics.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';
import {
  COACH_ASSIGNMENT_OPTIONS,
  formatCoachAssignmentLabel,
  isLegacyCoachAssignment,
} from '../utils/playerCategories.ts';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';

const ROLE_LABELS: Record<'admin' | 'head_coach' | 'assistant_coach', string> = {
  admin: 'Administrator / Direktur Teknis',
  head_coach: 'Head Coach',
  assistant_coach: 'Assistant Coach',
};

const LICENSE_SUGGESTIONS = [
  'AFC A Diploma',
  'AFC B / PSSI B',
  'PSSI C Diploma',
  'PSSI D Nasional',
  'Grassroots / Lisensi Dasar',
];

export const CoachDatabaseView: React.FC = () => {
  const { currentUser, isAdmin, usersList, updateUser } = useAuth();
  const {
    coachProfiles,
    coachAttendances,
    teams,
    saveCoachProfile,
    deleteCoachProfile,
  } = useData();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'head_coach' | 'assistant_coach'>('all');
  const [assignmentFilter, setAssignmentFilter] = useState<string>('all_filter');
  const [selectedCoachId, setSelectedCoachId] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Merge saved /coachProfiles with approved staff from Admin users + logged-in currentUser
  // Strictly avoids exposing user PII (email/phone)
  const mergedCoaches: Array<CoachProfile & { isPersisted: boolean }> = useMemo(() => {
    const map = new Map<string, CoachProfile & { isPersisted: boolean }>();

    (coachProfiles || []).forEach((cp) => {
      if (!cp) return;
      map.set(cp.id, {
        ...cp,
        ageGroupsCoached: Array.isArray(cp.ageGroupsCoached) ? cp.ageGroupsCoached : [],
        certificates: Array.isArray(cp.certificates) ? cp.certificates : [],
        trainingHistory: Array.isArray(cp.trainingHistory) ? cp.trainingHistory : [],
        isPersisted: true,
      });
    });

    const seedFromUser = (u: {
      id: string;
      name: string;
      role: string;
      assignedTeamId?: string;
      avatarUrl?: string;
      createdAt?: string;
    }) => {
      if (u.role !== 'admin' && u.role !== 'head_coach' && u.role !== 'assistant_coach') return;
      const existing = Array.from(map.values()).find(
        (c) => c.id === u.id || c.userId === u.id
      );
      if (existing) return;

      const assignmentLabel = formatCoachAssignmentLabel(u.assignedTeamId, teams);
      const defaultAgeGroups =
        u.assignedTeamId === 'all' || !u.assignedTeamId
          ? ['Semua Kelompok (Seluruh Akademi)']
          : [assignmentLabel];

      map.set(u.id, {
        id: u.id,
        userId: u.id,
        name: u.name,
        role: u.role,
        assignedTeamId: u.assignedTeamId || 'all',
        ageGroupsCoached: defaultAgeGroups,
        licenseLevel: u.role === 'admin' ? 'Direktur Akademi' : 'Belum Diisi',
        experienceYears: 0,
        specialization: '',
        bio: '',
        avatarUrl: u.avatarUrl,
        certificates: [],
        trainingHistory: [],
        createdAt: u.createdAt || new Date().toISOString(),
        updatedAt: u.createdAt || new Date().toISOString(),
        isPersisted: false,
      });
    };

    if (currentUser) seedFromUser(currentUser);
    if (isAdmin && Array.isArray(usersList)) {
      usersList.filter((u) => u.status === 'approved').forEach(seedFromUser);
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [coachProfiles, currentUser, isAdmin, usersList, teams]);

  const filteredCoaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedCoaches.filter((c) => {
      if (roleFilter !== 'all' && c.role !== roleFilter) return false;
      if (assignmentFilter !== 'all_filter') {
        const val = (c.assignedTeamId || 'all').trim() || 'all';
        if (assignmentFilter === 'legacy') {
          if (!isLegacyCoachAssignment(val)) return false;
        } else if (val !== assignmentFilter) {
          return false;
        }
      }
      if (q) {
        const assignmentLabel = formatCoachAssignmentLabel(c.assignedTeamId, teams).toLowerCase();
        const hit =
          c.name.toLowerCase().includes(q) ||
          (c.licenseLevel || '').toLowerCase().includes(q) ||
          (c.specialization || '').toLowerCase().includes(q) ||
          assignmentLabel.includes(q) ||
          (c.ageGroupsCoached || []).some((ag) => ag.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [mergedCoaches, roleFilter, assignmentFilter, searchQuery, teams]);

  const activeCoach = useMemo(() => {
    return (
      mergedCoaches.find((c) => c.id === selectedCoachId) ||
      filteredCoaches[0] ||
      mergedCoaches[0] ||
      null
    );
  }, [mergedCoaches, filteredCoaches, selectedCoachId]);

  const activeCoachAttendance = useMemo(() => {
    if (!activeCoach) return null;
    const targetId = activeCoach.userId || activeCoach.id;
    const records = (coachAttendances || []).filter((r) => r.coachId === targetId);
    if (records.length === 0) return null;
    return calculateCoachAttendanceSummary(records);
  }, [activeCoach, coachAttendances]);

  // Modal Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoachId, setEditingCoachId] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    name: '',
    userId: '',
    role: 'head_coach' as 'admin' | 'head_coach' | 'assistant_coach',
    assignedTeamId: 'all',
    ageGroupsText: 'U-9, U-10',
    licenseLevel: 'PSSI D Nasional',
    experienceYears: 2,
    specialization: '',
    bio: '',
    certificates: [] as CoachCertificate[],
    trainingHistory: [] as CoachTrainingHistoryItem[],
  });
  const [isSaving, setIsSaving] = useState(false);

  const openAddModal = () => {
    setEditingCoachId(null);
    setFormState({
      name: '',
      userId: '',
      role: 'head_coach',
      assignedTeamId: 'all',
      ageGroupsText: 'U-9, U-10',
      licenseLevel: 'PSSI D Nasional',
      experienceYears: 1,
      specialization: '',
      bio: '',
      certificates: [],
      trainingHistory: [],
    });
    setIsModalOpen(true);
  };

  const openEditModal = (coach: CoachProfile) => {
    setEditingCoachId(coach.id);
    setFormState({
      name: coach.name,
      userId: coach.userId || coach.id,
      role: coach.role,
      assignedTeamId: coach.assignedTeamId || 'all',
      ageGroupsText: (coach.ageGroupsCoached || []).join(', '),
      licenseLevel: coach.licenseLevel || 'PSSI D Nasional',
      experienceYears: coach.experienceYears || 0,
      specialization: coach.specialization || '',
      bio: coach.bio || '',
      certificates: [...(coach.certificates || [])],
      trainingHistory: [...(coach.trainingHistory || [])],
    });
    setIsModalOpen(true);
  };

  const addCertificateRow = () => {
    setFormState((prev) => ({
      ...prev,
      certificates: [
        ...prev.certificates,
        {
          id: `cert-${Date.now()}-${prev.certificates.length}`,
          title: '',
          issuer: 'PSSI',
          year: '2026',
          credentialNumber: '',
        },
      ],
    }));
  };

  const addTrainingHistoryRow = () => {
    setFormState((prev) => ({
      ...prev,
      trainingHistory: [
        ...prev.trainingHistory,
        {
          id: `trn-${Date.now()}-${prev.trainingHistory.length}`,
          title: '',
          organizer: 'Castindo Football Academy',
          date: new Date().toISOString().slice(0, 10),
          notes: '',
        },
      ],
    }));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const ageGroupsCoached = formState.ageGroupsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanCertificates = formState.certificates.filter((c) => c.title.trim());
      const cleanHistory = formState.trainingHistory.filter((h) => h.title.trim());

      const targetId = editingCoachId || undefined;
      const nextAssignedTeamId = formState.assignedTeamId || 'all';
      const saved = await saveCoachProfile(
        {
          userId: formState.userId || editingCoachId || currentUser?.id || '',
          name: formState.name.trim(),
          role: formState.role,
          assignedTeamId: nextAssignedTeamId,
          ageGroupsCoached:
            ageGroupsCoached.length > 0
              ? ageGroupsCoached
              : [formatCoachAssignmentLabel(nextAssignedTeamId, teams)],
          licenseLevel: formState.licenseLevel.trim() || 'PSSI D',
          experienceYears: Math.max(0, Number(formState.experienceYears) || 0),
          specialization: formState.specialization.trim(),
          bio: formState.bio.trim(),
          certificates: cleanCertificates,
          trainingHistory: cleanHistory,
        },
        targetId
      );

      // Keep linked /users + /staff account assignment synchronized when Admin saves
      const linkedUserId = formState.userId || editingCoachId || '';
      if (isAdmin && linkedUserId) {
        const linkedUser = usersList.find((u) => u.id === linkedUserId);
        if (linkedUser && (linkedUser.assignedTeamId || 'all') !== nextAssignedTeamId) {
          await updateUser(linkedUserId, { assignedTeamId: nextAssignedTeamId }).catch(() => {});
        }
      }

      setSelectedCoachId(saved.id);
      setIsModalOpen(false);
      setFeedback({ type: 'ok', msg: `Profil pelatih ${saved.name} berhasil disimpan.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal menyimpan profil pelatih.'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await deleteCoachProfile(deleteTargetId);
      setFeedback({ type: 'ok', msg: 'Data profil pelatih berhasil dihapus.' });
      setSelectedCoachId('');
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: formatUserErrorMessage(err, 'Gagal menghapus profil pelatih.'),
      });
    } finally {
      setDeleteTargetId(null);
    }
  };

  const canEditActiveCoach =
    Boolean(activeCoach) &&
    (isAdmin ||
      activeCoach?.id === currentUser?.id ||
      activeCoach?.userId === currentUser?.id);

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#DCE4EE] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#627D98]" />
            <input
              type="text"
              placeholder="Cari pelatih, lisensi, spesialisasi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
            />
          </div>

          <select
            aria-label="Filter peran pelatih"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            className="px-3 py-2 text-xs font-semibold bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
          >
            <option value="all">Semua Peran ({mergedCoaches.length})</option>
            <option value="head_coach">Head Coach</option>
            <option value="assistant_coach">Assistant Coach</option>
            <option value="admin">Administrator</option>
          </select>

          <select
            aria-label="Filter kategori penugasan pelatih"
            value={assignmentFilter}
            onChange={(e) => setAssignmentFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl text-[#0F2744]"
          >
            <option value="all_filter">Semua Kategori Penugasan</option>
            {COACH_ASSIGNMENT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
            {mergedCoaches.some((c) => isLegacyCoachAssignment(c.assignedTeamId)) && (
              <option value="legacy">Tim Lama (Perlu Diperbarui)</option>
            )}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Profil Pelatih</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-[#EEF4FB] border-[#C7D8EC] text-[#0F2744]'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <span>{feedback.msg}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Main Split: Coach Cards (5 cols) + Coach Dossier (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-2.5">
          {filteredCoaches.length > 0 ? (
            filteredCoaches.map((coach) => {
              const isSelected = activeCoach?.id === coach.id;
              return (
                <button
                  key={coach.id}
                  type="button"
                  onClick={() => setSelectedCoachId(coach.id)}
                  className={`w-full p-4 rounded-2xl border text-left transition-colors cursor-pointer flex items-center gap-3.5 ${
                    isSelected
                      ? 'bg-[#EEF4FB] border-[#1D4E89]'
                      : 'bg-white border-[#DCE4EE] hover:border-[#1D4E89]/60'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-[#0F2744] text-white font-bold flex items-center justify-center text-sm shrink-0 overflow-hidden">
                    {coach.avatarUrl ? (
                      <img
                        src={coach.avatarUrl}
                        alt={coach.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (coach.name || 'P').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-extrabold text-[#0F2744] truncate">
                        {coach.name}
                      </span>
                      <span className="text-[11px] font-bold text-[#1D4E89] shrink-0">
                        {coach.licenseLevel}
                      </span>
                    </div>
                    <div className="text-xs text-[#1D4E89] font-semibold truncate">
                      {ROLE_LABELS[coach.role]}
                    </div>
                    <div className="text-[11px] text-[#475D78] truncate">
                      Penugasan: {formatCoachAssignmentLabel(coach.assignedTeamId, teams)}
                      {isLegacyCoachAssignment(coach.assignedTeamId) ? ' (Tim Lama)' : ''} ·{' '}
                      <span className="cfa-tabular">{coach.experienceYears} thn</span>
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-8 text-center text-xs text-[#475D78]">
              Tidak ada data pelatih yang sesuai pencarian.
            </div>
          )}
        </div>

        {/* Right Detail Dossier */}
        <div className="lg:col-span-7">
          {activeCoach ? (
            <div className="bg-white rounded-2xl border border-[#DCE4EE] p-5 sm:p-6 space-y-6">
              {/* Profile Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#DCE4EE]">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#0F2744] text-white font-extrabold flex items-center justify-center text-lg shrink-0 overflow-hidden">
                    {activeCoach.avatarUrl ? (
                      <img
                        src={activeCoach.avatarUrl}
                        alt={activeCoach.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (activeCoach.name || 'P').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                      {ROLE_LABELS[activeCoach.role]}
                    </p>
                    <h3 className="font-display text-xl font-extrabold text-[#0F2744]">
                      {activeCoach.name}
                    </h3>
                    <p className="text-xs text-[#475D78]">
                      Lisensi: <strong className="text-[#0F2744]">{activeCoach.licenseLevel}</strong>
                      {' · '}
                      Pengalaman:{' '}
                      <strong className="text-[#0F2744] cfa-tabular">
                        {activeCoach.experienceYears} tahun
                      </strong>
                    </p>
                  </div>
                </div>

                {canEditActiveCoach && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(activeCoach)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>
                        {activeCoach.isPersisted ? 'Edit Profil Pelatih' : 'Lengkapi Profil'}
                      </span>
                    </button>
                    {isAdmin && activeCoach.isPersisted && (
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(activeCoach.id)}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                        title="Hapus profil pelatih"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Key Attributes Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
                <div className="p-3.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE]">
                  <div className="text-[11px] font-bold text-[#475D78] flex items-center gap-1.5">
                    <UserCog className="w-3.5 h-3.5 text-[#1D4E89]" />
                    <span>Kelompok Usia Dilatih</span>
                  </div>
                  <div className="font-bold text-[#0F2744] mt-1 flex flex-wrap items-center gap-1.5">
                    <span>{formatCoachAssignmentLabel(activeCoach.assignedTeamId, teams)}</span>
                    {isLegacyCoachAssignment(activeCoach.assignedTeamId) && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                        Tim Lama
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE]">
                  <div className="text-[11px] font-bold text-[#475D78] flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#1D4E89]" />
                    <span>Spesialisasi</span>
                  </div>
                  <div className="font-bold text-[#0F2744] mt-1">
                    {activeCoach.specialization || 'Pembinaan Teknik & Taktik Usia Dini'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE]">
                  <div className="text-[11px] font-bold text-[#475D78] flex items-center gap-1.5">
                    <CalendarCheck className="w-3.5 h-3.5 text-[#1D4E89]" />
                    <span>Kehadiran Pelatih</span>
                  </div>
                  <div className="font-bold text-[#0F2744] mt-1 cfa-tabular">
                    {activeCoachAttendance
                      ? `${activeCoachAttendance.attendanceRate}% (${activeCoachAttendance.present + activeCoachAttendance.late}/${activeCoachAttendance.total} sesi)`
                      : 'Belum ada data check-in'}
                  </div>
                </div>
              </div>

              {activeCoach.bio && (
                <div className="text-xs text-[#475D78] leading-relaxed bg-[#F5F7FA] p-4 rounded-xl border border-[#DCE4EE]">
                  {activeCoach.bio}
                </div>
              )}

              {/* Certificates Section */}
              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#1D4E89]" />
                  <span>Sertifikat Kepelatihan ({activeCoach.certificates.length})</span>
                </h4>
                {activeCoach.certificates.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {activeCoach.certificates.map((cert) => (
                      <div
                        key={cert.id}
                        className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-0.5"
                      >
                        <div className="font-bold text-[#0F2744]">{cert.title}</div>
                        <div className="text-[11px] text-[#475D78]">
                          {cert.issuer} · Tahun <span className="cfa-tabular">{cert.year}</span>
                        </div>
                        {cert.credentialNumber && (
                          <div className="font-mono text-[10px] text-[#1D4E89]">
                            No: {cert.credentialNumber}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#475D78]">
                    Belum ada sertifikat yang ditambahkan ke profil pelatih ini.
                  </p>
                )}
              </div>

              {/* Training History Section */}
              <div className="space-y-2.5 pt-2 border-t border-[#DCE4EE]">
                <h4 className="font-display text-sm font-extrabold text-[#0F2744] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#1D4E89]" />
                  <span>Riwayat Pelatihan & Workshop ({activeCoach.trainingHistory.length})</span>
                </h4>
                {activeCoach.trainingHistory.length > 0 ? (
                  <div className="divide-y divide-[#DCE4EE] border border-[#DCE4EE] rounded-xl overflow-hidden text-xs">
                    {activeCoach.trainingHistory.map((item) => (
                      <div key={item.id} className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <div>
                          <div className="font-bold text-[#0F2744]">{item.title}</div>
                          <div className="text-[11px] text-[#475D78]">
                            {item.organizer}
                            {item.notes ? ` · ${item.notes}` : ''}
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-[#1D4E89] cfa-tabular shrink-0">
                          {item.date}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#475D78]">
                    Belum ada riwayat workshop atau kursus kepelatihan tercatat.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* ADD / EDIT COACH PROFILE MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#DCE4EE] w-full max-w-2xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#0F2744] text-white flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold">
                {editingCoachId ? 'Edit Profil & Sertifikasi Pelatih' : 'Tambah Profil Pelatih Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Nama Lengkap Pelatih *</label>
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Peran di Akademi</label>
                  <select
                    value={formState.role}
                    disabled={!isAdmin}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        role: e.target.value as 'admin' | 'head_coach' | 'assistant_coach',
                      })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl disabled:opacity-60"
                  >
                    <option value="head_coach">Head Coach</option>
                    <option value="assistant_coach">Assistant Coach</option>
                    <option value="admin">Administrator / Direktur</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">Lisensi Kepelatihan</label>
                  <input
                    type="text"
                    list="cfa-license-list"
                    value={formState.licenseLevel}
                    onChange={(e) => setFormState({ ...formState, licenseLevel: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                  <datalist id="cfa-license-list">
                    {LICENSE_SUGGESTIONS.map((l) => (
                      <option key={l} value={l} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">
                    Pengalaman Melatih (Tahun)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={formState.experienceYears}
                    onChange={(e) =>
                      setFormState({ ...formState, experienceYears: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">
                    Tim Penugasan
                  </label>
                  <select
                    aria-label="Tim Penugasan"
                    disabled={!isAdmin}
                    value={formState.assignedTeamId}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setFormState({
                        ...formState,
                        assignedTeamId: nextVal,
                        ageGroupsText: formatCoachAssignmentLabel(nextVal, teams),
                      });
                    }}
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl disabled:opacity-60"
                  >
                    {COACH_ASSIGNMENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {isLegacyCoachAssignment(formState.assignedTeamId) && (
                      <option value={formState.assignedTeamId}>
                        {formatCoachAssignmentLabel(formState.assignedTeamId, teams)} (Tim Lama — pilih kategori baru)
                      </option>
                    )}
                  </select>
                  {isLegacyCoachAssignment(formState.assignedTeamId) && (
                    <p className="mt-1 text-[10px] font-semibold text-amber-800">
                      Penugasan lama terdeteksi. Pilih kategori resmi baru lalu simpan.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-bold text-[#0F2744] mb-1">
                    Kelompok Usia yang Dilatih (pisahkan koma)
                  </label>
                  <input
                    type="text"
                    value={formState.ageGroupsText}
                    onChange={(e) => setFormState({ ...formState, ageGroupsText: e.target.value })}
                    placeholder="U-8, U-9, U-10"
                    className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#0F2744] mb-1">Spesialisasi Kepelatihan</label>
                <input
                  type="text"
                  value={formState.specialization}
                  onChange={(e) => setFormState({ ...formState, specialization: e.target.value })}
                  placeholder="Contoh: Pengembangan Teknik 1v1, Goalkeeper, atau Motorik Usia Dini"
                  className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-[#0F2744] mb-1">Ringkasan Profil / Bio</label>
                <textarea
                  rows={2}
                  value={formState.bio}
                  onChange={(e) => setFormState({ ...formState, bio: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE4EE] rounded-xl"
                />
              </div>

              {/* Dynamic Certificates */}
              <div className="pt-2 border-t border-[#DCE4EE] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F2744]">Daftar Sertifikat</span>
                  <button
                    type="button"
                    onClick={addCertificateRow}
                    className="text-[#1D4E89] font-bold hover:underline cursor-pointer"
                  >
                    + Tambah Sertifikat
                  </button>
                </div>
                {formState.certificates.map((cert, idx) => (
                  <div
                    key={cert.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-[#F5F7FA] rounded-xl border border-[#DCE4EE]"
                  >
                    <input
                      type="text"
                      placeholder="Nama Sertifikat *"
                      value={cert.title}
                      onChange={(e) => {
                        const next = [...formState.certificates];
                        next[idx] = { ...cert, title: e.target.value };
                        setFormState({ ...formState, certificates: next });
                      }}
                      className="sm:col-span-5 px-2.5 py-1.5 border border-[#DCE4EE] rounded-lg bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Penerbit (PSSI/AFC)"
                      value={cert.issuer}
                      onChange={(e) => {
                        const next = [...formState.certificates];
                        next[idx] = { ...cert, issuer: e.target.value };
                        setFormState({ ...formState, certificates: next });
                      }}
                      className="sm:col-span-3 px-2.5 py-1.5 border border-[#DCE4EE] rounded-lg bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Tahun"
                      value={cert.year}
                      onChange={(e) => {
                        const next = [...formState.certificates];
                        next[idx] = { ...cert, year: e.target.value };
                        setFormState({ ...formState, certificates: next });
                      }}
                      className="sm:col-span-2 px-2.5 py-1.5 border border-[#DCE4EE] rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormState({
                          ...formState,
                          certificates: formState.certificates.filter((_, i) => i !== idx),
                        })
                      }
                      className="sm:col-span-2 text-rose-600 font-bold hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>

              {/* Dynamic Training History */}
              <div className="pt-2 border-t border-[#DCE4EE] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F2744]">Riwayat Pelatihan & Workshop</span>
                  <button
                    type="button"
                    onClick={addTrainingHistoryRow}
                    className="text-[#1D4E89] font-bold hover:underline cursor-pointer"
                  >
                    + Tambah Riwayat
                  </button>
                </div>
                {formState.trainingHistory.map((item, idx) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-[#F5F7FA] rounded-xl border border-[#DCE4EE]"
                  >
                    <input
                      type="text"
                      placeholder="Judul Workshop / Kursus *"
                      value={item.title}
                      onChange={(e) => {
                        const next = [...formState.trainingHistory];
                        next[idx] = { ...item, title: e.target.value };
                        setFormState({ ...formState, trainingHistory: next });
                      }}
                      className="sm:col-span-5 px-2.5 py-1.5 border border-[#DCE4EE] rounded-lg bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Penyelenggara"
                      value={item.organizer}
                      onChange={(e) => {
                        const next = [...formState.trainingHistory];
                        next[idx] = { ...item, organizer: e.target.value };
                        setFormState({ ...formState, trainingHistory: next });
                      }}
                      className="sm:col-span-3 px-2.5 py-1.5 border border-[#DCE4EE] rounded-lg bg-white"
                    />
                    <input
                      type="date"
                      value={item.date}
                      onChange={(e) => {
                        const next = [...formState.trainingHistory];
                        next[idx] = { ...item, date: e.target.value };
                        setFormState({ ...formState, trainingHistory: next });
                      }}
                      className="sm:col-span-2 px-2 py-1.5 border border-[#DCE4EE] rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFormState({
                          ...formState,
                          trainingHistory: formState.trainingHistory.filter((_, i) => i !== idx),
                        })
                      }
                      className="sm:col-span-2 text-rose-600 font-bold hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE4EE]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#DCE4EE] font-bold text-[#475D78] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan Profil Pelatih'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        title="Hapus Profil Pelatih?"
        message="Data lisensi, sertifikat, dan riwayat pelatihan pada profil ini akan dihapus."
        confirmText="Ya, Hapus"
        cancelText="Batal"
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTargetId(null)}
        variant="danger"
      />
    </div>
  );
};
