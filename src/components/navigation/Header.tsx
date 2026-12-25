import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  Search,
  Plus,
  RefreshCw,
  Calendar,
  LogOut,
  AlertCircle,
  WifiOff,
  ChevronDown,
  LayoutDashboard,
  CalendarDays,
  CalendarCheck,
  ClipboardList,
  Presentation,
  Trophy,
  BookOpen,
  UserCog,
  Users,
  Activity,
  Target,
  Zap,
  TrendingUp,
  FileText,
  Award,
  UserCheck,
  HeartHandshake,
  UserPlus,
  Compass,
  Settings,
  ClipboardCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useData } from '../../context/DataContext.tsx';
import { NavGroupId, NavMenuGroup, NavTab } from './Sidebar.tsx';
import { PWAInstallButton } from '../pwa/PWAInstallButton.tsx';
import {
  formatPlayerCategoryLabel,
  resolveCoachScope,
} from '../../utils/playerCategories.ts';

interface HeaderProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSidebar: () => void;
  onQuickAction: (action: 'add_player' | 'add_session' | 'quick_attendance') => void;
}

const TAB_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard Utama',
    subtitle: 'Ringkasan operasional pelatih, jadwal hari ini, presensi, dan beban latihan tim',
  },
  calendar: {
    title: 'Kalender Akademi',
    subtitle: 'Agenda terintegrasi latihan rutin, pertandingan resmi, dan kegiatan akademi',
  },
  players: {
    title: 'Database Pemain',
    subtitle: 'Manajemen data pemain Tim B & Tim A usia dini (2016–2017)',
  },
  verification: {
    title: 'Verifikasi Data Pemain',
    subtitle: 'Tinjau, validasi, dan setujui pengajuan pendaftaran mandiri calon pemain',
  },
  registration: {
    title: 'Isi Data Pemain (Pendaftaran Mandiri)',
    subtitle: 'Formulir online pengisian data pemain mandiri Castindo Football Academy',
  },
  attendance: {
    title: 'Presensi Pelatih & Pemain',
    subtitle: 'Pencatatan kehadiran harian/bulanan terpisah untuk pelatih dan pemain',
  },
  'training-load': {
    title: 'Monitoring Training Load',
    subtitle: 'Pemantauan Session-RPE skala 1–10 dan akumulasi beban latihan (AU)',
  },
  sessions: {
    title: 'Manajemen Sesi Latihan',
    subtitle: 'Rencana 3 sesi mingguan, lokasi lapangan, fokus teknis, bola & marker',
  },
  events: {
    title: 'Event & Match Management',
    subtitle: 'Jadwal pertandingan, hasil skor, statistik tim, evaluasi laga, dan agenda akademi',
  },
  evaluations: {
    title: 'Evaluasi Teknik & Taktik',
    subtitle: 'Observasi perkembangan 1–4 untuk penguasaan 1v1, passing, dan 7v7',
  },
  'motor-tests': {
    title: 'Tes Motorik & Fisik',
    subtitle: 'Hasil pengukuran kelincahan, akselerasi, dan keseimbangan berbasis marker',
  },
  ltad: {
    title: 'LTAD & Target Individu',
    subtitle: 'Kerangka Long-Term Athlete Development siklus peninjauan 4–8 minggu',
  },
  education: {
    title: 'Coach Education Hub',
    subtitle: 'Kurikulum kepelatihan LTAD, metodologi latihan, taktik, dan materi lisensi',
  },
  coaches: {
    title: 'Database Pelatih',
    subtitle: 'Profil staf kepelatihan, kelompok usia binaan, lisensi, sertifikat, dan riwayat',
  },
  'how-academy-works': {
    title: 'How Academy Works',
    subtitle: 'Filosofi bermain, kurikulum, metodologi, sistem usia, dan kriteria promosi Tim A',
  },
  'coach-board': {
    title: 'Coach Board (Papan Taktik)',
    subtitle: 'Kanvas taktik interaktif, gambar formasi, peralatan latihan, dan animasi keyframe',
  },
  'coach-logbook': {
    title: 'Coach Logbook Digital',
    subtitle: 'Catatan realisasi lapangan manual, referensi Coach Board, evaluasi sesi, dan review admin',
  },
  reports: {
    title: 'Laporan Perkembangan',
    subtitle: 'Rapor evaluasi komprehensif siap cetak dan ekspor CSV',
  },
  promotion: {
    title: 'Evaluasi Kesiapan Promosi Tim A',
    subtitle: 'Dokumentasi bukti performa dan keputusan staf pelatih',
  },
  'parent-dashboard': {
    title: 'Portal Orang Tua / Wali Murid',
    subtitle: 'Kalender akademi, jadwal latihan, kehadiran, dan rapor performa sepak bola ananda',
  },
  'parent-management': {
    title: 'Manajemen Portal Orang Tua & Wali',
    subtitle: 'Verifikasi tautan akun anak, kode undangan, dan riwayat audit perubahan data',
  },
  settings: {
    title: 'Pengaturan & Struktur Akademi',
    subtitle: 'Manajemen pengguna, tim, pencadangan data, dan kurikulum',
  },
};

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  onOpenSidebar,
  onQuickAction,
}) => {
  const {
    currentUser,
    isAdmin,
    isCoach,
    isParent,
    canManagePlayers,
    canManageSessions,
    logout,
    isRolePreviewActive,
    resetRolePreview,
  } = useAuth();
  const {
    teams,
    selectedTeamId,
    setSelectedTeamId,
    searchQuery,
    setSearchQuery,
    syncStatus,
    lastSyncedAt,
    isSaving,
    refreshData,
    activePlayers,
    sessions,
    coachBoards,
    coachLogbooks,
    academyEvents,
    coachProfiles,
    promotionReviews,
    pendingRegistrationsCount,
    pendingLinkRequestsCount,
    pendingIdentityRequestsCount,
  } = useData();

  const [openGroupDropdown, setOpenGroupDropdown] = useState<NavGroupId | null>(null);
  const navContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navContainerRef.current && !navContainerRef.current.contains(e.target as Node)) {
        setOpenGroupDropdown(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenGroupDropdown(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const coachScope = resolveCoachScope(currentUser);
  const coachScopedTeamId = !isAdmin && isCoach ? coachScope.legacyTeamId : null;
  const coachScopedCategory = !isAdmin && isCoach ? coachScope.category : null;
  const visibleTeams = teams.filter((t) => !coachScopedTeamId || t.id === coachScopedTeamId);
  const pendingParentRequests = pendingLinkRequestsCount + pendingIdentityRequestsCount;

  const groupedNav: NavMenuGroup[] = useMemo(() => {
    if (isParent) {
      return [
        {
          id: 'wali',
          label: 'Portal Wali',
          shortLabel: 'Portal Wali',
          items: [
            { id: 'parent-dashboard', label: 'Beranda & Jadwal', icon: LayoutDashboard },
            { id: 'how-academy-works', label: 'How Academy Works', icon: Compass },
            { id: 'settings', label: 'Pengaturan Akun', icon: Settings },
          ],
        },
      ];
    }

    return [
      {
        id: 'utama',
        label: 'Utama & Jadwal',
        shortLabel: 'Utama',
        items: [
          { id: 'dashboard', label: 'Dashboard Utama', icon: LayoutDashboard },
          { id: 'calendar', label: 'Kalender Akademi', icon: CalendarDays },
          { id: 'sessions', label: 'Jadwal & Sesi Latihan', icon: ClipboardList, badge: sessions.length },
          { id: 'attendance', label: 'Presensi Kehadiran', icon: CalendarCheck },
        ],
      },
      {
        id: 'kepelatihan',
        label: 'Taktik & Event',
        shortLabel: 'Taktik',
        items: [
          {
            id: 'coach-board',
            label: 'Coach Board (Papan Taktik)',
            icon: Presentation,
            badge: coachBoards.length > 0 ? coachBoards.length : undefined,
          },
          {
            id: 'coach-logbook',
            label: 'Coach Logbook',
            icon: ClipboardCheck,
            badge: coachLogbooks.length > 0 ? coachLogbooks.length : undefined,
            alert: coachLogbooks.some((lb) => lb.status === 'Perlu revisi' || (isAdmin && lb.status === 'Menunggu evaluasi')),
          },
          {
            id: 'events',
            label: 'Event Management',
            icon: Trophy,
            badge: academyEvents.length > 0 ? academyEvents.length : undefined,
          },
          { id: 'education', label: 'Coach Education', icon: BookOpen },
          {
            id: 'coaches',
            label: 'Database Pelatih',
            icon: UserCog,
            badge: coachProfiles.length > 0 ? coachProfiles.length : undefined,
          },
        ],
      },
      {
        id: 'monitoring',
        label: 'Monitoring & LTAD',
        shortLabel: 'Monitoring',
        items: [
          { id: 'players', label: 'Database Pemain', icon: Users, badge: activePlayers.length },
          { id: 'training-load', label: 'Beban Latihan (Load)', icon: Activity },
          { id: 'evaluations', label: 'Evaluasi Teknik & Taktik', icon: Target },
          { id: 'motor-tests', label: 'Tes Fisik & Motorik', icon: Zap },
          { id: 'ltad', label: 'LTAD & Target Individu', icon: TrendingUp },
          { id: 'reports', label: 'Laporan Perkembangan', icon: FileText },
          {
            id: 'promotion',
            label: 'Evaluasi Promosi Tim A',
            icon: Award,
            alert: promotionReviews.length > 0,
          },
        ],
      },
      {
        id: 'akademi',
        label: 'Akademi & Akses',
        shortLabel: 'Akademi',
        items: isAdmin
          ? [
              {
                id: 'verification',
                label: 'Verifikasi Data Pemain',
                icon: UserCheck,
                badge: pendingRegistrationsCount > 0 ? pendingRegistrationsCount : undefined,
                alert: pendingRegistrationsCount > 0,
              },
              {
                id: 'parent-management',
                label: 'Portal Orang Tua / Wali',
                icon: HeartHandshake,
                badge: pendingParentRequests > 0 ? pendingParentRequests : undefined,
                alert: pendingParentRequests > 0,
              },
              { id: 'registration', label: 'Pendaftaran Atlet Baru', icon: UserPlus },
              { id: 'how-academy-works', label: 'How Academy Works', icon: Compass },
              { id: 'settings', label: 'Pengaturan Akademi', icon: Settings },
            ]
          : [
              { id: 'how-academy-works', label: 'How Academy Works', icon: Compass },
              { id: 'settings', label: 'Profil Saya', icon: Settings },
            ],
      },
    ];
  }, [
    isParent,
    isAdmin,
    sessions.length,
    coachBoards.length,
    coachLogbooks,
    academyEvents.length,
    coachProfiles.length,
    activePlayers.length,
    promotionReviews.length,
    pendingRegistrationsCount,
    pendingParentRequests,
  ]);

  const tabInfo = TAB_TITLES[currentTab] || { title: 'ISDN TRAINING MONITORING', subtitle: '' };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DCE4EE] print:hidden">
      {/* Tier 1: Menu Trigger, Full ISDN + Castindo Brand Lockup & Global Controls */}
      <div className="flex items-center justify-between gap-3 px-3.5 sm:px-6 lg:px-8 py-2 border-b border-[#EEF2F7]">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#EEF4FB] hover:bg-[#DCE9F8] border border-[#C7D8EC] text-[#0F2744] text-xs font-bold cursor-pointer shrink-0 transition-colors whitespace-nowrap"
            aria-label="Buka navigasi fitur"
            title="Buka semua kelompok fitur"
          >
            <Menu className="w-4 h-4" />
            <span className="hidden sm:inline">Menu</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <img
              src="/isdn-logo-light.png"
              alt="ISDN"
              className="h-6 sm:h-7 w-auto object-contain shrink-0"
            />
            <span className="h-6 w-px bg-[#D9E2EC] shrink-0" aria-hidden="true" />
            <img
              src="/logo.png"
              alt="Castindo Football Academy"
              className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0"
            />
          </div>

          <div className="hidden sm:block min-w-0">
            <div className="font-display font-black text-xs sm:text-sm text-[#0F2744] tracking-tight uppercase whitespace-nowrap leading-tight">
              ISDN TRAINING MONITORING
            </div>
            <div className="text-[10px] font-semibold text-[#64748B] tracking-wide whitespace-nowrap leading-tight">
              CASTINDO FOOTBALL ACADEMY
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton variant="header" />

          {isRolePreviewActive && (
            <button
              type="button"
              onClick={resetRolePreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#EEF4FB] hover:bg-[#E1ECF9] border border-[#1D4E89]/40 text-[#0F2744] text-[11px] font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Keluar dari pratinjau peran dan kembali ke akses penuh Administrator"
            >
              <span>Kembali ke Admin</span>
            </button>
          )}

          {/* Global Player Search (Staff & Admin Only) */}
          {!isParent && (
            <div className="relative hidden 2xl:block w-44">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#627D98]" />
              <input
                type="text"
                placeholder="Cari pemain / ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F5F7FA] hover:bg-[#EEF4FB]/60 focus:bg-white border border-[#DCE4EE] rounded-full text-[#0F2744] placeholder-[#627D98] focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] focus:border-transparent transition-colors"
              />
            </div>
          )}

          {/* Centralized Database Real-Time Sync Indicator */}
          {isSaving ? (
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#EEF4FB] border border-[#1D4E89]/40 text-[#0F2744] text-xs font-semibold rounded-full whitespace-nowrap shrink-0"
              title="Menyimpan perubahan ke server database pusat..."
            >
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#1D4E89]" />
              <span className="hidden md:inline">Menyimpan...</span>
            </div>
          ) : syncStatus === 'syncing' ? (
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] text-xs font-semibold rounded-full whitespace-nowrap shrink-0"
              title="Menyinkronkan data terbaru dengan server pusat..."
            >
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#1D4E89]" />
              <span className="hidden md:inline">Sinkronisasi...</span>
            </div>
          ) : syncStatus === 'connected' ? (
            <button
              type="button"
              onClick={() => refreshData()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#EEF4FB] hover:bg-[#E1ECF9] border border-[#C7D8EC] text-[#0F2744] text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={
                lastSyncedAt
                  ? `Database Pusat Terhubung (Real-time). Terakhir diperbarui ${lastSyncedAt.toLocaleTimeString('id-ID')}. Klik untuk muat ulang.`
                  : 'Database Pusat Terhubung (Real-time). Klik untuk muat ulang.'
              }
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#1D4E89] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#1D4E89]"></span>
              </span>
              <span className="text-[11px] font-semibold text-[#1D4E89] hidden sm:inline">Terhubung</span>
            </button>
          ) : syncStatus === 'offline' ? (
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F5F7FA] border border-[#DCE4EE] text-[#475D78] text-xs font-medium rounded-full whitespace-nowrap shrink-0"
              title="Perangkat sedang tidak terhubung ke jaringan internet"
            >
              <WifiOff className="w-3.5 h-3.5 text-[#627D98]" />
              <span className="hidden sm:inline">Offline</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => refreshData()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Koneksi ke database pusat terputus. Klik untuk mencoba kembali."
            >
              <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
          )}

          {/* Team / Category Scope Filter (Staff & Admin Only) */}
          {!isParent && coachScopedCategory ? (
            <span
              className="px-3 py-1.5 text-xs font-extrabold bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC] rounded-full whitespace-nowrap shrink-0"
              title={`Kategori Penugasan: ${coachScope.categoryId}`}
            >
              {formatPlayerCategoryLabel(coachScopedCategory)}
            </span>
          ) : (
            !isParent && (
              <select
                value={coachScopedTeamId || selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                disabled={Boolean(coachScopedTeamId)}
                aria-label="Filter tim aktif"
                className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-[#EEF4FB] text-[#0F2744] border border-[#C7D8EC] rounded-full focus:outline-hidden focus:ring-2 focus:ring-[#1D4E89] cursor-pointer max-w-28 sm:max-w-44 disabled:opacity-80"
              >
                {!coachScopedTeamId && <option value="all">Semua Tim</option>}
                {visibleTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )
          )}

          {/* Quick Action Primary */}
          {currentTab === 'players' && canManagePlayers && (
            <button
              type="button"
              onClick={() => onQuickAction('add_player')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#163C6B] rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tambah Pemain</span>
            </button>
          )}

          {currentTab === 'sessions' && canManageSessions && (
            <button
              type="button"
              onClick={() => onQuickAction('add_session')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#163C6B] rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Buat Sesi Latihan</span>
            </button>
          )}

          {currentTab === 'attendance' && canManageSessions && (
            <button
              type="button"
              onClick={() => onQuickAction('quick_attendance')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#163C6B] rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Isi Presensi Sesi</span>
            </button>
          )}

          {/* Logout */}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#0F2744] hover:text-rose-700 bg-[#F5F7FA] hover:bg-rose-50 rounded-full border border-[#DCE4EE] hover:border-rose-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Keluar dari sistem"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>

      {/* Tier 2: Active Feature Title & Grouped Quick Navigation Tabs */}
      <div className="flex items-center justify-between gap-4 px-3.5 sm:px-6 lg:px-8 py-1.5 bg-[#F8FAFC]">
        <div className="min-w-0 flex items-center gap-2">
          <h1 className="font-display text-xs sm:text-sm font-extrabold text-[#0F2744] tracking-tight truncate">
            {tabInfo.title}
          </h1>
          {tabInfo.subtitle && (
            <span className="text-[11px] text-[#64748B] hidden md:inline truncate">
              · {tabInfo.subtitle}
            </span>
          )}
        </div>

        {/* Compact 4-Group Navigation Dropdowns (Desktop lg+) */}
        <div ref={navContainerRef} className="hidden lg:flex items-center gap-1 shrink-0">
          {isParent ? (
            <div className="flex items-center gap-1 bg-white p-0.5 rounded-full border border-[#DCE4EE]">
              {groupedNav[0]?.items.map((item) => {
                const active = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0F2744] text-white'
                        : 'text-[#475D78] hover:text-[#0F2744] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-1 bg-white p-0.5 rounded-full border border-[#DCE4EE]">
              {groupedNav.map((group) => {
                const isGroupActive = group.items.some((i) => i.id === currentTab);
                const isDropdownOpen = openGroupDropdown === group.id;
                const hasAlert = group.items.some((i) => i.alert);

                return (
                  <div key={group.id} className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenGroupDropdown((prev) => (prev === group.id ? null : group.id))
                      }
                      aria-expanded={isDropdownOpen}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isGroupActive || isDropdownOpen
                          ? 'bg-[#0F2744] text-white'
                          : 'text-[#475D78] hover:text-[#0F2744] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <span>{group.shortLabel}</span>
                      {hasAlert && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F47721] shrink-0" />
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          isDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isDropdownOpen && (
                      <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white border border-[#DCE4EE] shadow-xl p-1.5 z-50">
                        <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#627D98] border-b border-[#DCE4EE]/70 mb-1">
                          {group.label}
                        </div>
                        <div className="space-y-0.5">
                          {group.items.map((item) => {
                            const active = currentTab === item.id;
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  onSelectTab(item.id);
                                  setOpenGroupDropdown(null);
                                }}
                                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#EEF4FB] text-[#0F2744] font-bold'
                                    : 'text-[#334E68] hover:bg-[#F5F7FA] hover:text-[#0F2744] font-medium'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <Icon
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      active ? 'text-[#1D4E89]' : 'text-[#627D98]'
                                    }`}
                                  />
                                  <span className="truncate">{item.label}</span>
                                </span>
                                {item.badge !== undefined && item.badge > 0 && (
                                  <span
                                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full cfa-tabular shrink-0 ml-2 ${
                                      item.alert
                                        ? 'bg-[#F47721] text-white'
                                        : 'bg-[#EEF4FB] text-[#1D4E89]'
                                    }`}
                                  >
                                    {item.badge}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
