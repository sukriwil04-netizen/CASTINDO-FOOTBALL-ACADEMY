import React, { useState } from 'react';
import {
  Settings,
  Users,
  Shield,
  Database,
  Download,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Edit2,
  Plus,
  User as UserIcon,
  AlertCircle,
  RefreshCw,
  Camera,
  Eye,
  UserPlus,
  Trash2,
} from 'lucide-react';
import { useData } from '../context/DataContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { MASTER_ADMIN_EMAIL } from '../services/firestoreDb.ts';
import { User, Team, MotorTest } from '../types/database.ts';
import { formatIndonesianDate } from '../utils/formatters.ts';
import { UserEditModal } from '../components/users/UserEditModal.tsx';
import { AdminCreateAccountModal } from '../components/users/AdminCreateAccountModal.tsx';
import { TeamEditModal } from '../components/settings/TeamEditModal.tsx';
import { MotorTestEditModal } from '../components/settings/MotorTestEditModal.tsx';
import { BackupRestoreModal } from '../components/database/BackupRestoreModal.tsx';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';
import { PWAInstallButton } from '../components/pwa/PWAInstallButton.tsx';
import { AppUpdateManagementCard } from '../components/settings/AppUpdateManagementCard.tsx';
import { LandingPhotoEditorModal } from '../components/landing/LandingPhotoEditorModal.tsx';
import { PortalPhotoEditorModal } from '../components/settings/PortalPhotoEditorModal.tsx';
import {
  LANDING_MEDIA_SLOTS,
  LandingMediaSlotKey,
  ResolvedLandingMedia,
  fetchLandingMediaConfig,
  getInitialLandingMedia,
  subscribeLandingMediaUpdates,
} from '../services/landingMedia.ts';
import {
  PORTAL_MEDIA_SLOTS,
  PortalMediaSlotKey,
  ResolvedPortalMedia,
  fetchPortalMediaConfig,
  getInitialPortalMedia,
  subscribePortalMediaUpdates,
} from '../services/portalMedia.ts';
import { PHOTO_POSITION_CLASS_MAP } from '../utils/imageUtils.ts';
import { formatUserErrorMessage } from '../utils/errorFormatter.ts';
import {
  COACH_ASSIGNMENT_OPTIONS,
  formatCoachAssignmentLabel,
  isLegacyCoachAssignment,
} from '../utils/playerCategories.ts';

interface SettingsViewProps {
  onOpenLandingPreview?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onOpenLandingPreview }) => {
  const {
    teams,
    motorTests,
    database,
    resetData,
    restoreAllData,
    getRecoverySnapshotInfo,
    isLoading,
  } = useData();

  const {
    currentUser,
    switchRole,
    usersList,
    staffInvitesList,
    approveCoachUser,
    rejectCoachUser,
    deleteStaffInvite,
    updateUser,
    reloadUsers,
  } = useAuth();
  const [coachActionId, setCoachActionId] = useState<string | null>(null);
  const [updatingAssignmentUserId, setUpdatingAssignmentUserId] = useState<string | null>(null);

  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<User | null>(null);
  const [isCreateAccountModalOpen, setIsCreateAccountModalOpen] = useState(false);
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'admin' | 'coach' | 'parent'>('all');
  const [inviteToRevoke, setInviteToRevoke] = useState<User | null>(null);
  const [isRevokingInvite, setIsRevokingInvite] = useState(false);

  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [teamToEdit, setTeamToEdit] = useState<Team | null>(null);

  const [isMotorModalOpen, setIsMotorModalOpen] = useState(false);
  const [motorTestToEdit, setMotorTestToEdit] = useState<MotorTest | null>(null);

  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isResetLoading, setIsResetLoading] = useState(false);
  const [isRestoreAllConfirmOpen, setIsRestoreAllConfirmOpen] = useState(false);
  const [isRestoreAllLoading, setIsRestoreAllLoading] = useState(false);
  const [snapshotInfo, setSnapshotInfo] = useState<{
    hasSnapshot: boolean;
    playersCount: number;
    registrationsCount: number;
    usersCount: number;
    lastSaved: string | null;
    samplePlayerNames: string[];
  } | null>(null);
  const [isLoadingSnapshot, setIsLoadingSnapshot] = useState(false);

  const [landingMedia, setLandingMedia] = useState<ResolvedLandingMedia>(() => getInitialLandingMedia());
  const [isLandingPhotoModalOpen, setIsLandingPhotoModalOpen] = useState(false);
  const [landingPhotoInitialSlot, setLandingPhotoInitialSlot] =
    useState<LandingMediaSlotKey>('heroPhoto');

  const [portalMedia, setPortalMedia] = useState<ResolvedPortalMedia>(() => getInitialPortalMedia());
  const [isPortalPhotoModalOpen, setIsPortalPhotoModalOpen] = useState(false);
  const [portalPhotoInitialSlot, setPortalPhotoInitialSlot] =
    useState<PortalMediaSlotKey>('photo1');

  React.useEffect(() => {
    let mounted = true;
    fetchLandingMediaConfig().then((res) => {
      if (mounted) setLandingMedia(res);
    });
    const unsubLanding = subscribeLandingMediaUpdates((updated) => {
      if (mounted) setLandingMedia(updated);
    });

    fetchPortalMediaConfig().then((res) => {
      if (mounted) setPortalMedia(res);
    });
    const unsubPortal = subscribePortalMediaUpdates((updated) => {
      if (mounted) setPortalMedia(updated);
    });

    return () => {
      mounted = false;
      unsubLanding();
      unsubPortal();
    };
  }, []);

  const handleDownloadBackup = () => {
    const jsonStr = JSON.stringify(database, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `castindo_academy_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExecuteReset = async () => {
    setIsResetLoading(true);
    setErrorMessage(null);
    try {
      await resetData();
      setIsResetConfirmOpen(false);
      setMessage('Basis data telah berhasil dikosongkan dan siap untuk data nyata.');
      setTimeout(() => setMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(`Gagal mengosongkan data: ${formatUserErrorMessage(err)}`);
    } finally {
      setIsResetLoading(false);
    }
  };

  const handleOpenRestoreConfirm = async () => {
    setIsLoadingSnapshot(true);
    setIsRestoreAllConfirmOpen(true);
    try {
      const info = await getRecoverySnapshotInfo();
      setSnapshotInfo(info);
    } catch {
      setSnapshotInfo(null);
    } finally {
      setIsLoadingSnapshot(false);
    }
  };

  const handleExecuteRestoreAll = async () => {
    setIsRestoreAllLoading(true);
    setErrorMessage(null);
    try {
      const res = await restoreAllData();
      await reloadUsers();
      setIsRestoreAllConfirmOpen(false);
      if (res?.success) {
        setMessage(
          `Riwayat data berhasil dipulihkan! (${res?.restoredPlayersCount || 0} Atlet, ${res?.restoredUsersCount || 0} Akun Pengguna / Wali Murid).`
        );
      } else {
        setMessage(res?.message || 'Belum ada riwayat data yang tersimpan sebelumnya untuk dipulihkan.');
      }
      setTimeout(() => setMessage(null), 5000);
    } catch (err: any) {
      setErrorMessage(`Gagal memulihkan data: ${formatUserErrorMessage(err)}`);
    } finally {
      setIsRestoreAllLoading(false);
    }
  };

  const isAdmin = currentUser?.role === 'admin';
  const isCoach = currentUser?.role === 'head_coach' || currentUser?.role === 'assistant_coach';

  return (
    <div className="space-y-6 text-xs">
      {message && (
        <div className="p-3 bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] font-bold rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#1D4E89] shrink-0" />
            <span>{message}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-[11px] font-semibold text-[#0F2744] hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}
      {errorMessage && (
        <div className="p-3 bg-rose-100 border border-rose-300 text-rose-900 font-bold rounded-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-[11px] font-semibold text-rose-800 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Profil Akun Pengguna Aktif (Untuk Semua Pengguna) */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center space-x-2">
            <Shield className="w-5 h-5 text-[#1D4E89]" />
            <div>
              <h3 className="font-bold text-sm text-gray-900">
                Profil Akun Saya
              </h3>
              <p className="text-[11px] text-gray-500">
                Informasi identitas akun yang sedang aktif digunakan
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setUserToEdit(currentUser);
              setIsUserModalOpen(true);
            }}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#1D4E89] hover:bg-[#0F2744] text-white font-bold rounded-lg transition-colors shadow-2xs"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit Profil Saya</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-3 bg-[#EEF4FB]/60 rounded-xl border border-[#C7D8EC]">
          <div className="flex items-center space-x-3.5">
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser?.name}
                className="w-12 h-12 rounded-full object-cover border-2 border-[#1D4E89] shadow-xs"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[#0F2744] border-2 border-[#1D4E89] text-white flex items-center justify-center font-black text-base shadow-xs">
                {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : <UserIcon className="w-6 h-6 text-[#DCE8F8]" />}
              </div>
            )}
            <div>
              <h4 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                <span>{currentUser?.name}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#1D4E89] text-white text-[10px] font-bold">
                  {currentUser?.role === 'admin'
                    ? 'Administrator'
                    : currentUser?.role === 'head_coach'
                    ? 'Head Coach'
                    : currentUser?.role === 'assistant_coach'
                    ? 'Assistant Coach'
                    : 'Wali Murid'}
                </span>
              </h4>
              <p className="text-gray-600 text-xs mt-0.5">{currentUser?.email}</p>
              {currentUser?.phone && (
                <p className="text-gray-500 text-[11px]">Kontak: {currentUser.phone}</p>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="text-[10px] text-gray-500 uppercase tracking-wider block font-semibold">
              Penugasan Tim:
            </span>
            <span className="font-bold text-xs text-[#0F2744]">
              {formatCoachAssignmentLabel(currentUser?.assignedTeamId, teams)}
            </span>
          </div>
        </div>

        {/* Matriks Pembatas Akses Peran */}
        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
          <div className="font-bold text-gray-800 text-xs flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[#1D4E89]" />
            <span>Pembatas Hak Akses (Administrator • Pelatih • Orang Tua)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
            <div className={`p-2.5 rounded-lg border ${isAdmin ? 'bg-[#EEF4FB] border-[#C7D8EC] text-[#0F2744]' : 'bg-white border-gray-200 text-gray-600'}`}>
              <p className="font-bold text-[#0F2744]">1. Administrator</p>
              <p className="mt-0.5 leading-relaxed">
                Kontrol penuh: kelola akun staf & persetujuan pelatih, verifikasi pendaftaran, tautan wali & kode undangan, CRUD atlet & tim, kontak wali (PII), serta cadangan/reset data.
              </p>
            </div>
            <div className={`p-2.5 rounded-lg border ${isCoach ? 'bg-blue-50 border-blue-300 text-blue-950' : 'bg-white border-gray-200 text-gray-600'}`}>
              <p className="font-bold text-blue-900">2. Pelatih (Head & Asisten)</p>
              <p className="mt-0.5 leading-relaxed">
                Akses kepelatihan: jadwal sesi, presensi, training load, evaluasi teknik, tes fisik, target LTAD & promosi Tim A (Head Coach). Kontak wali, verifikasi & kelola user dibatasi.
              </p>
            </div>
            <div className={`p-2.5 rounded-lg border ${currentUser?.role === 'parent' ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-white border-gray-200 text-gray-600'}`}>
              <p className="font-bold text-amber-900">3. Orang Tua / Wali Murid</p>
              <p className="mt-0.5 leading-relaxed">
                Akses privat keluarga: hanya melihat profil, kehadiran, beban latihan & rapor terpublikasi milik anak sendiri yang sudah tertaut serta profil akun pribadi.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Instalasi Aplikasi PWA & Panduan Lintas Perangkat (Untuk Semua Pengguna) */}
      <PWAInstallButton variant="card" />

      {/* Sistem Pembaruan Aplikasi Otomatis & Pengelolaan Versi */}
      <AppUpdateManagementCard
        isAdmin={isAdmin}
        onStatusMessage={(msg) => {
          setMessage(msg);
          setTimeout(() => setMessage(null), 5000);
        }}
      />

      {/* Manajemen Foto Halaman Awal (KHUSUS ADMINISTRATOR) */}
      {isAdmin && (
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center space-x-2">
              <Camera className="w-5 h-5 text-[#1D4E89]" />
              <div>
                <h3 className="font-bold text-sm text-gray-900">
                  Foto Halaman Awal &amp; Pratinjau Beranda (Admin)
                </h3>
                <p className="text-[11px] text-gray-500">
                  Edit atau ganti 5 foto utama di halaman publik setelah opening motion secara real-time
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenLandingPreview && (
                <button
                  type="button"
                  onClick={onOpenLandingPreview}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#EEF4FB] hover:bg-[#E1ECF9] text-[#0F2744] font-bold rounded-lg transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#1D4E89]" />
                  <span>Pratinjau Beranda</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLandingPhotoInitialSlot('heroPhoto');
                  setIsLandingPhotoModalOpen(true);
                }}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#1D4E89] hover:bg-[#163C6B] text-white font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Kelola &amp; Ganti Foto</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {LANDING_MEDIA_SLOTS.map((slot) => {
              const hasCustom = Boolean((landingMedia.overrides[slot.key] || '').trim());
              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => {
                    setLandingPhotoInitialSlot(slot.key);
                    setIsLandingPhotoModalOpen(true);
                  }}
                  className="group relative rounded-xl overflow-hidden border border-gray-200 bg-gray-100 text-left hover:border-[#1D4E89] transition-colors cursor-pointer"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden">
                    <img
                      src={landingMedia.values[slot.key]}
                      alt={slot.label}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[landingMedia.positions[slot.key]]} group-hover:scale-105 transition-transform duration-300`}
                    />
                  </div>
                  <div className="p-2 bg-white">
                    <p className="font-bold text-[11px] text-gray-900 truncate">{slot.label}</p>
                    <p className="text-[10px] text-gray-500">
                      {hasCustom ? 'Foto Kustom Aktif' : 'Foto Bawaan'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Foto Background Portal Login - KHUSUS ADMINISTRATOR */}
      {isAdmin && (
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center space-x-2">
              <Camera className="w-5 h-5 text-[#1D4E89]" />
              <div>
                <h3 className="font-bold text-sm text-gray-900">
                  Foto Background Portal Login (Admin)
                </h3>
                <p className="text-[11px] text-gray-500">
                  Ganti atau atur hingga 4 foto latar halaman Masuk ke Portal CFA (berganti otomatis tiap {portalMedia.slideIntervalSec} detik)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setPortalPhotoInitialSlot('photo1');
                setIsPortalPhotoModalOpen(true);
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-[#1D4E89] hover:bg-[#0F2744] text-white font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Kelola Background Portal</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {PORTAL_MEDIA_SLOTS.map((slot) => {
              const hasCustom = Boolean((portalMedia.overrides[slot.key] || '').trim());
              const isEnabled = portalMedia.enabled[slot.key];
              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => {
                    setPortalPhotoInitialSlot(slot.key);
                    setIsPortalPhotoModalOpen(true);
                  }}
                  className={`group relative rounded-xl overflow-hidden border border-gray-200 bg-gray-100 text-left hover:border-[#1D4E89] transition-colors cursor-pointer ${
                    !isEnabled ? 'opacity-60' : ''
                  }`}
                >
                  <div className="aspect-[16/9] w-full overflow-hidden bg-slate-900">
                    <img
                      src={portalMedia.values[slot.key]}
                      alt={slot.label}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[portalMedia.positions[slot.key]]} group-hover:scale-105 transition-transform duration-300`}
                    />
                  </div>
                  <div className="p-2 bg-white">
                    <p className="font-bold text-[11px] text-gray-900 truncate">{slot.label}</p>
                    <p className="text-[10px] text-gray-500">
                      {!isEnabled ? 'Disembunyikan' : hasCustom ? 'Foto Kustom Aktif' : 'Foto Bawaan'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Role Management & RBAC - KHUSUS ADMINISTRATOR */}
      {isAdmin && (
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center space-x-2">
              <Users className="w-5 h-5 text-[#1D4E89]" />
              <div>
                <h3 className="font-bold text-sm text-gray-900">
                  Manajemen Akun & Hak Akses (Admin)
                </h3>
                <p className="text-[11px] text-gray-500">
                  Buat dan kelola akun Admin, Coach, dan Wali Murid akademi
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsCreateAccountModalOpen(true)}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-[#1D4E89] hover:bg-[#0F2744] text-white font-bold rounded-lg transition-colors shadow-2xs cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Buat Akun Baru</span>
            </button>
          </div>

          {(() => {
            const pendingCoaches = usersList.filter(
              (u) =>
                u.role === 'parent' &&
                u.status === 'pending' &&
                (u.requestedRole === 'head_coach' || u.requestedRole === 'assistant_coach')
            );
            if (pendingCoaches.length === 0) return null;
            return (
              <div className="p-4 bg-blue-50/80 border border-blue-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-950 text-xs flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-blue-600" />
                    Permintaan Akun Pelatih Baru ({pendingCoaches.length} Menunggu Persetujuan)
                  </span>
                </div>
                <div className="space-y-2">
                  {pendingCoaches.map((coach) => (
                    <div
                      key={coach.id}
                      className="p-3 bg-white rounded-xl border border-blue-100 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-gray-900 text-xs">
                          {coach.name}{' '}
                          <span className="ml-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px]">
                            Pengajuan: {coach.requestedRole === 'assistant_coach' ? 'Assistant Coach' : 'Head Coach'}
                          </span>
                        </p>
                        <p className="text-[11px] text-gray-500">
                          {coach.email} {coach.phone ? `• WA: ${coach.phone}` : ''} • Penugasan:{' '}
                          {formatCoachAssignmentLabel(coach.assignedTeamId, teams)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={coachActionId === coach.id}
                          onClick={async () => {
                            setCoachActionId(coach.id);
                            try {
                              await approveCoachUser(
                                coach.id,
                                coach.requestedRole === 'assistant_coach' ? 'assistant_coach' : 'head_coach'
                              );
                              setMessage(`Akun pelatih "${coach.name}" telah disetujui dan langsung aktif di Firebase!`);
                              setTimeout(() => setMessage(null), 4000);
                            } catch (err: any) {
                              setErrorMessage(`Gagal menyetujui pelatih: ${formatUserErrorMessage(err)}`);
                            } finally {
                              setCoachActionId(null);
                            }
                          }}
                          className="px-3 py-1.5 bg-[#1D4E89] hover:bg-[#0F2744] text-white rounded-lg font-bold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {coachActionId === coach.id ? 'Memproses...' : 'Setujui Pelatih'}
                        </button>
                        <button
                          type="button"
                          disabled={coachActionId === coach.id}
                          onClick={async () => {
                            setCoachActionId(coach.id);
                            setErrorMessage(null);
                            try {
                              await rejectCoachUser(coach.id);
                              setMessage(`Pengajuan pelatih "${coach.name}" ditolak.`);
                              setTimeout(() => setMessage(null), 4000);
                            } catch (err: any) {
                              setErrorMessage(`Gagal menolak: ${formatUserErrorMessage(err)}`);
                            } finally {
                              setCoachActionId(null);
                            }
                          }}
                          className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Role Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: 'Semua', count: usersList.length },
                {
                  key: 'admin',
                  label: 'Admin',
                  count: usersList.filter((u) => u.role === 'admin').length,
                },
                {
                  key: 'coach',
                  label: 'Coach',
                  count: usersList.filter(
                    (u) => u.role === 'head_coach' || u.role === 'assistant_coach'
                  ).length,
                },
                {
                  key: 'parent',
                  label: 'Wali',
                  count: usersList.filter((u) => u.role === 'parent').length,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setUserRoleFilter(tab.key)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  userRoleFilter === tab.key
                    ? 'bg-[#1D4E89] text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          <div className="divide-y divide-gray-100">
            {usersList
              .filter((user) => {
                if (userRoleFilter === 'admin') return user.role === 'admin';
                if (userRoleFilter === 'coach')
                  return user.role === 'head_coach' || user.role === 'assistant_coach';
                if (userRoleFilter === 'parent') return user.role === 'parent';
                return true;
              })
              .map((user) => {
              const isActive = currentUser?.id === user.id;
              return (
                <div
                  key={user.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-gray-50 px-2 rounded-lg"
                >
                  <div className="flex items-center space-x-3">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name}
                        className="w-10 h-10 rounded-full object-cover border-2 border-[#1D4E89]"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#1D4E89] border-2 border-[#1D4E89] text-white flex items-center justify-center font-bold text-sm">
                        {(user.name || 'U').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="font-bold text-gray-900 text-sm flex items-center gap-2">
                        <span>{user.name}</span>
                        {isActive && (
                          <span className="px-2 py-0.2 rounded-full bg-[#EEF4FB] text-[#0F2744] text-[10px] font-bold">
                            Pengguna Aktif
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-500">
                        {user.email} • Jabatan:{' '}
                        <strong className="text-[#0F2744] uppercase">
                          {user.role === 'admin'
                            ? 'Administrator'
                            : user.role === 'head_coach'
                            ? 'Head Coach'
                            : user.role === 'assistant_coach'
                            ? 'Assistant Coach'
                            : 'Wali Murid'}
                        </strong>
                        {user.role !== 'parent' ? (
                          <span>
                            {' '}• Penugasan:{' '}
                            <strong className="text-[#0F2744]">
                              {formatCoachAssignmentLabel(user.assignedTeamId, teams)}
                            </strong>
                            {isLegacyCoachAssignment(user.assignedTeamId) && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                Tim Lama
                              </span>
                            )}
                          </span>
                        ) : (
                          <span>
                            {' '}• Anak Tertaut: {user.linkedPlayerIds?.length || 0}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(user.role === 'head_coach' || user.role === 'assistant_coach') && (
                      <select
                        aria-label={`Tim penugasan ${user.name}`}
                        disabled={updatingAssignmentUserId === user.id}
                        value={user.assignedTeamId || 'all'}
                        onChange={async (e) => {
                          const nextAssignment = e.target.value;
                          setUpdatingAssignmentUserId(user.id);
                          setErrorMessage(null);
                          try {
                            await updateUser(user.id, { assignedTeamId: nextAssignment });
                            setMessage(
                              `Penugasan "${user.name}" berhasil diperbarui ke ${formatCoachAssignmentLabel(nextAssignment, teams)}.`
                            );
                            setTimeout(() => setMessage(null), 4000);
                          } catch (err: any) {
                            setErrorMessage(
                              `Gagal memperbarui penugasan: ${formatUserErrorMessage(err)}`
                            );
                          } finally {
                            setUpdatingAssignmentUserId(null);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#0F2744] bg-[#F5F7FA] border border-[#DCE4EE] focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden cursor-pointer disabled:opacity-60"
                      >
                        {COACH_ASSIGNMENT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                        {isLegacyCoachAssignment(user.assignedTeamId) && (
                          <option value={user.assignedTeamId}>
                            {formatCoachAssignmentLabel(user.assignedTeamId, teams)} (Tim Lama)
                          </option>
                        )}
                      </select>
                    )}
                    <button
                      onClick={() => {
                        setUserToEdit(user);
                        setIsUserModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 rounded-lg font-semibold text-xs text-gray-700 bg-gray-100 hover:bg-gray-200 border border-gray-300 flex items-center gap-1"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit Profil</span>
                    </button>

                    <button
                      onClick={() => switchRole(user.role)}
                      className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-colors ${
                        isActive
                          ? 'bg-[#1D4E89] text-white shadow-2xs'
                          : 'bg-[#EEF4FB] text-[#0F2744] hover:bg-[#EEF4FB] border border-[#C7D8EC]'
                      }`}
                    >
                      {isActive ? 'Peran Aktif' : 'Pratinjau Peran'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {staffInvitesList.length > 0 && (
            <div className="pt-3 border-t border-gray-100 space-y-2">
              <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                Akun Menunggu Login Google Pertama ({staffInvitesList.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {staffInvitesList.map((inv) => {
                  const roleLabel =
                    inv.role === 'admin'
                      ? 'Administrator'
                      : inv.role === 'head_coach'
                      ? 'Head Coach'
                      : inv.role === 'assistant_coach'
                      ? 'Assistant Coach'
                      : 'Wali Murid';
                  const badgeStyle =
                    inv.role === 'admin'
                      ? 'bg-[#0F2744] text-white'
                      : inv.role === 'parent'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC]';
                  const teamLabel = formatCoachAssignmentLabel(inv.assignedTeamId, teams);
                  return (
                    <div
                      key={inv.id}
                      className="p-3 bg-[#EEF4FB]/40 border border-[#C7D8EC] rounded-xl flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                          <p className="font-bold text-gray-900 text-xs truncate">{inv.name}</p>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badgeStyle}`}
                          >
                            {roleLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-600 truncate">{inv.email}</p>
                        <p className="text-[10px] text-gray-500 mt-0.5">
                          {inv.role === 'parent'
                            ? `${inv.relationship || 'Wali'}${
                                inv.phone ? ` • ${inv.phone}` : ''
                              } • ${inv.linkedPlayerIds?.length || 0} anak tertaut`
                            : `Tim: ${teamLabel}${inv.phone ? ` • ${inv.phone}` : ''}`}
                        </p>
                      </div>
                      {(inv.role !== 'admin' ||
                        (currentUser?.email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL) && (
                        <button
                          type="button"
                          onClick={() => setInviteToRevoke(inv)}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer"
                          title="Batalkan Undangan"
                          aria-label={`Batalkan undangan ${inv.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Academy Teams & Structure */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center space-x-2">
            <Users className="w-5 h-5 text-[#1D4E89]" />
            <div>
              <h3 className="font-bold text-sm text-gray-900">
                Struktur Tim & Kelompok Usia Akademi
              </h3>
              <p className="text-[11px] text-gray-500">
                {isAdmin
                  ? 'Konfigurasi kelompok umur, format 7v7, dan frekuensi latihan'
                  : 'Referensi pembagian kelompok usia dan format pertandingan'}
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              onClick={() => {
                setTeamToEdit(null);
                setIsTeamModalOpen(true);
              }}
              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-[#1D4E89] hover:bg-[#0F2744] text-white font-bold rounded-lg transition-colors shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Tambah Tim</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {teams.map((t) => (
            <div key={t.id} className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2 relative">
              <div className="flex justify-between items-center">
                <span className="font-bold text-gray-900 text-sm">{t.name}</span>
                <div className="flex items-center space-x-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#EEF4FB] text-[#0F2744]">
                    {t.format}
                  </span>
                  {isAdmin && (
                    <button
                      onClick={() => {
                        setTeamToEdit(t);
                        setIsTeamModalOpen(true);
                      }}
                      className="p-1 text-gray-500 hover:text-[#1D4E89] hover:bg-white rounded transition-colors"
                      title="Edit Tim"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="text-gray-600">
                Kelompok Umur: <strong>{t.ageGroup}</strong> ({t.code})
              </div>
              <div className="text-gray-600">
                Frekuensi: <strong>{t.weeklySessionsCount} sesi per minggu</strong>
              </div>
              <p className="text-gray-500 text-[11px] leading-relaxed pt-1 border-t border-gray-200/60">
                {t.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Protocols for Motor Tests */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center space-x-2">
            <Zap className="w-5 h-5 text-[#1D4E89]" />
            <div>
              <h3 className="font-bold text-sm text-gray-900">
                Protokol Tes Motorik & Fisik Terdaftar
              </h3>
              <p className="text-[11px] text-gray-500">
                {isAdmin
                  ? 'Daftar instrumen pengukuran menggunakan bola dan marker (Section 11)'
                  : 'Pedoman protokol tes fisik dan motorik yang digunakan dalam evaluasi'}
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              onClick={() => {
                setMotorTestToEdit(null);
                setIsMotorModalOpen(true);
              }}
              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-[#1D4E89] hover:bg-[#0F2744] text-white font-bold rounded-lg transition-colors shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Tambah Instrumen Tes</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {motorTests.map((t) => (
            <div key={t.id} className="p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="font-bold text-gray-900">{t.name}</span>
                <div className="flex items-center space-x-1.5">
                  <span className="text-[10px] bg-white px-1.5 py-0.5 rounded border text-gray-600 font-semibold">
                    {t.unit}
                  </span>
                  {isAdmin && (
                    <button
                      onClick={() => {
                        setMotorTestToEdit(t);
                        setIsMotorModalOpen(true);
                      }}
                      className="p-1 text-gray-500 hover:text-[#1D4E89] hover:bg-white rounded transition-colors"
                      title="Edit Instrumen Tes"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <span className="text-[10px] text-[#1D4E89] font-semibold block">{t.category}</span>
              <p className="text-[11px] text-gray-600 leading-tight">{t.objective}</p>
              <div className="text-[10px] text-gray-400">Alat: {t.equipment}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Data Management & Persistence - KHUSUS ADMINISTRATOR */}
      {isAdmin && (
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-2xs space-y-4">
          <div className="flex items-center space-x-2 border-b border-gray-100 pb-3">
            <Database className="w-5 h-5 text-[#1D4E89]" />
            <div>
              <h3 className="font-bold text-sm text-gray-900">
                Pencadangan & Pengelolaan Basis Data Persisten (Admin)
              </h3>
              <p className="text-[11px] text-gray-500">
                Semua data akun, pemain, dan latihan disimpan secara permanen dan real-time di Firebase Firestore
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleOpenRestoreConfirm}
              disabled={isLoading || isRestoreAllLoading}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-[#EEF4FB] hover:bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC] rounded-lg font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              title="Pulihkan riwayat data atlet dan pendaftaran yang sebelumnya pernah terdaftar di aplikasi"
            >
              <RotateCcw className="w-4 h-4 text-[#1D4E89]" />
              <span>Pulihkan Riwayat Data Terdaftar</span>
            </button>

            <button
              onClick={() => setIsBackupModalOpen(true)}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-[#1D4E89] hover:bg-[#0F2744] text-white rounded-lg font-bold shadow-xs transition-colors"
            >
              <Upload className="w-4 h-4 text-[#DCE8F8]" />
              <span>Masukkan / Unggah Cadangan Data (.JSON)</span>
            </button>

            <button
              onClick={handleDownloadBackup}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg font-bold border border-gray-300 transition-colors"
            >
              <Download className="w-4 h-4 text-[#1D4E89]" />
              <span>Unduh Cadangan Lengkap (.JSON)</span>
            </button>

            <button
              onClick={() => setIsResetConfirmOpen(true)}
              disabled={isLoading || isResetLoading}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 rounded-lg font-bold border border-rose-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4 text-rose-600" />
              <span>Kosongkan Seluruh Data Aplikasi</span>
            </button>
          </div>
        </div>
      )}

      {/* Confirm Restore All Modal */}
      <ConfirmModal
        isOpen={isRestoreAllConfirmOpen}
        title="Pulihkan Riwayat Data Sebelumnya?"
        message={
          <div className="space-y-2.5">
            <p className="font-semibold text-gray-800">
              Apakah Anda ingin memulihkan riwayat data yang sebelumnya pernah terdaftar di aplikasi ini?
            </p>
            {isLoadingSnapshot ? (
              <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 flex items-center justify-center gap-2 text-gray-600 text-[11px]">
                <RefreshCw className="w-4 h-4 animate-spin text-[#1D4E89]" />
                <span>Memeriksa riwayat data tersimpan...</span>
              </div>
            ) : snapshotInfo && snapshotInfo.hasSnapshot && snapshotInfo.playersCount > 0 ? (
              <div className="p-2.5 bg-[#EEF4FB] rounded-lg border border-[#C7D8EC] text-[#0F2744] text-[11px] space-y-1">
                <p className="font-bold flex items-center gap-1.5 text-[#0F2744]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1D4E89]" />
                  Riwayat data sebelumnya yang akan dipulihkan:
                </p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>{snapshotInfo.playersCount} data atlet/pemain yang pernah terdaftar</li>
                  <li>{snapshotInfo.usersCount} akun pengguna (wali murid & pelatih)</li>
                  {snapshotInfo.registrationsCount > 0 && (
                    <li>{snapshotInfo.registrationsCount} berkas formulir pendaftaran resmi</li>
                  )}
                  {snapshotInfo.lastSaved && (
                    <li className="text-[#0F2744]">
                      Tersimpan pada: {formatIndonesianDate(snapshotInfo.lastSaved, 'full')}
                    </li>
                  )}
                </ul>
                {snapshotInfo.samplePlayerNames.length > 0 && (
                  <p className="text-[10px] text-[#1D4E89] pt-1 border-t border-[#C7D8EC]/60">
                    Contoh atlet: {snapshotInfo.samplePlayerNames.join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 text-[11px] space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Belum Ada Riwayat Data Terdaftar
                </p>
                <p className="text-amber-800 leading-relaxed">
                  Belum ada riwayat pemain yang pernah tersimpan sebelumnya. Sistem akan otomatis mencadangkan titik pemulihan (*snapshot*) setiap kali ada pemain baru yang didaftarkan.
                </p>
              </div>
            )}
            <p className="text-gray-500 text-[11px]">
              Data riwayat akan disinkronkan kembali ke database server tanpa menimpa akun Administrator resmi Anda.
            </p>
          </div>
        }
        confirmText={
          snapshotInfo && snapshotInfo.hasSnapshot && snapshotInfo.playersCount > 0
            ? 'Ya, Pulihkan Riwayat Data'
            : 'Tutup'
        }
        cancelText="Batal"
        variant={snapshotInfo && snapshotInfo.hasSnapshot && snapshotInfo.playersCount > 0 ? 'primary' : 'warning'}
        isLoading={isRestoreAllLoading}
        onConfirm={
          snapshotInfo && snapshotInfo.hasSnapshot && snapshotInfo.playersCount > 0
            ? handleExecuteRestoreAll
            : async () => setIsRestoreAllConfirmOpen(false)
        }
        onClose={() => setIsRestoreAllConfirmOpen(false)}
      />

      {/* Confirm Reset Modal */}
      <ConfirmModal
        isOpen={isResetConfirmOpen}
        title="Kosongkan Seluruh Data Aplikasi?"
        message={
          <div className="space-y-2">
            <p className="font-bold text-rose-800">
              PERINGATAN: Seluruh data pemain, formulir pendaftaran orang tua, dan catatan sesi latihan akan dihapus bersih dari database server.
            </p>
            <p className="text-gray-500 text-[11px]">
              Akun Administrator Utama tetap aman. Anda dapat memasukkan kembali berkas cadangan (.JSON) kapan saja.
            </p>
          </div>
        }
        confirmText="Ya, Kosongkan Semua Data"
        cancelText="Batal"
        variant="danger"
        isLoading={isResetLoading}
        onConfirm={handleExecuteReset}
        onClose={() => setIsResetConfirmOpen(false)}
      />

      {/* Modals */}
      <BackupRestoreModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        onSuccess={() => setMessage('Data cadangan berhasil dipulihkan ke aplikasi!')}
      />

      <ConfirmModal
        isOpen={Boolean(inviteToRevoke)}
        title="Batalkan Undangan Akun?"
        message={`Undangan untuk "${inviteToRevoke?.name}" (${inviteToRevoke?.email}) akan dihapus dan email tersebut tidak akan otomatis memperoleh peran khusus saat login.`}
        confirmText="Ya, Batalkan"
        cancelText="Kembali"
        variant="danger"
        isLoading={isRevokingInvite}
        onConfirm={async () => {
          if (!inviteToRevoke) return;
          setIsRevokingInvite(true);
          try {
            await deleteStaffInvite(inviteToRevoke.id);
            setMessage(`Undangan akun "${inviteToRevoke.name}" berhasil dibatalkan.`);
            setTimeout(() => setMessage(null), 4000);
          } catch (err: any) {
            setErrorMessage(`Gagal membatalkan undangan: ${formatUserErrorMessage(err)}`);
          } finally {
            setIsRevokingInvite(false);
            setInviteToRevoke(null);
          }
        }}
        onClose={() => setInviteToRevoke(null)}
      />

      <AdminCreateAccountModal
        isOpen={isCreateAccountModalOpen}
        onClose={() => setIsCreateAccountModalOpen(false)}
        onSuccess={(msg) => {
          setMessage(msg);
          setTimeout(() => setMessage(null), 5000);
        }}
      />

      <UserEditModal
        isOpen={isUserModalOpen}
        onClose={() => {
          setIsUserModalOpen(false);
          setUserToEdit(null);
        }}
        targetUser={userToEdit}
      />

      <TeamEditModal
        isOpen={isTeamModalOpen}
        onClose={() => {
          setIsTeamModalOpen(false);
          setTeamToEdit(null);
        }}
        teamToEdit={teamToEdit}
      />

      <MotorTestEditModal
        isOpen={isMotorModalOpen}
        onClose={() => {
          setIsMotorModalOpen(false);
          setMotorTestToEdit(null);
        }}
        testToEdit={motorTestToEdit}
      />

      <LandingPhotoEditorModal
        isOpen={isLandingPhotoModalOpen}
        onClose={() => setIsLandingPhotoModalOpen(false)}
        isAdmin={isAdmin}
        adminName={currentUser?.name}
        initialSlot={landingPhotoInitialSlot}
        onSaved={(resolved) => {
          setLandingMedia(resolved);
          setMessage('Foto halaman awal berhasil diperbarui untuk seluruh pengunjung!');
          setTimeout(() => setMessage(null), 5000);
        }}
      />

      <PortalPhotoEditorModal
        isOpen={isPortalPhotoModalOpen}
        onClose={() => setIsPortalPhotoModalOpen(false)}
        isAdmin={isAdmin}
        adminName={currentUser?.name}
        initialSlot={portalPhotoInitialSlot}
        onSaved={(resolved) => {
          setPortalMedia(resolved);
          setMessage('Foto background portal login berhasil diperbarui!');
          setTimeout(() => setMessage(null), 5000);
        }}
      />
    </div>
  );
};
