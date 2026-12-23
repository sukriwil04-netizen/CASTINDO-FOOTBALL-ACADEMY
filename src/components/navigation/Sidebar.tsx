import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  CalendarDays,
  Activity,
  ClipboardList,
  Target,
  Zap,
  TrendingUp,
  FileText,
  Award,
  Settings,
  X,
  ChevronRight,
  Edit2,
  UserCheck,
  UserPlus,
  HeartHandshake,
  LogOut,
  User,
  Trophy,
  BookOpen,
  UserCog,
  Compass,
  Presentation,
  ClipboardCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useData } from '../../context/DataContext.tsx';
import { useAppUpdate } from '../../hooks/useAppUpdate.ts';
import { UserEditModal } from '../users/UserEditModal.tsx';
import { ParentAuthModal } from '../auth/ParentAuthModal.tsx';

export type NavTab =
  | 'dashboard'
  | 'calendar'
  | 'players'
  | 'verification'
  | 'registration'
  | 'attendance'
  | 'training-load'
  | 'sessions'
  | 'events'
  | 'evaluations'
  | 'motor-tests'
  | 'ltad'
  | 'education'
  | 'coaches'
  | 'how-academy-works'
  | 'coach-board'
  | 'coach-logbook'
  | 'reports'
  | 'promotion'
  | 'parent-management'
  | 'parent-dashboard'
  | 'settings';

export type NavGroupId = 'utama' | 'kepelatihan' | 'monitoring' | 'akademi' | 'wali';

export interface NavMenuItem {
  id: NavTab;
  label: string;
  shortLabel?: string;
  icon: any;
  badge?: number;
  alert?: boolean;
}

export interface NavMenuGroup {
  id: NavGroupId;
  label: string;
  shortLabel: string;
  items: NavMenuItem[];
}

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  isOpen,
  onClose,
}) => {
  const { currentUser, switchRole, logout } = useAuth();
  const {
    activePlayers,
    sessions,
    academyEvents,
    coachProfiles,
    coachBoards,
    coachLogbooks,
    promotionReviews,
    pendingRegistrationsCount,
    pendingLinkRequestsCount,
    pendingIdentityRequestsCount,
  } = useData();
  const {
    currentVersion,
    clientBuildFingerprint,
    isUpdateAvailable,
    isUpdating,
  } = useAppUpdate();
  const [isEditUserOpen, setIsEditUserOpen] = useState(false);
  const [isParentAuthOpen, setIsParentAuthOpen] = useState(false);

  const isParent = currentUser?.role === 'parent';
  const isAdmin = currentUser?.role === 'admin';
  const pendingParentRequests = pendingLinkRequestsCount + pendingIdentityRequestsCount;

  // Grouped menu architecture so options stay clean and never overwhelm users
  const menuGroups: NavMenuGroup[] = useMemo(() => {
    if (isParent) {
      return [
        {
          id: 'wali',
          label: 'Portal Orang Tua & Jadwal',
          shortLabel: 'Portal Wali',
          items: [
            { id: 'parent-dashboard' as NavTab, label: 'Dashboard & Jadwal Anak', icon: LayoutDashboard },
            { id: 'how-academy-works' as NavTab, label: 'How Academy Works', icon: Compass },
            { id: 'settings' as NavTab, label: 'Pengaturan Akun', icon: Settings },
          ],
        },
      ];
    }

    const utamaItems: NavMenuItem[] = [
      {
        id: 'dashboard' as NavTab,
        label: isAdmin ? 'Dashboard Admin & Pelatih' : 'Dashboard Kepelatihan',
        icon: LayoutDashboard,
      },
      { id: 'calendar' as NavTab, label: 'Kalender Akademi', icon: CalendarDays },
      {
        id: 'sessions' as NavTab,
        label: 'Jadwal & Sesi Latihan',
        icon: ClipboardList,
        badge: sessions.length,
      },
      { id: 'attendance' as NavTab, label: 'Presensi Kehadiran', icon: CalendarCheck },
    ];

    const kepelatihanItems: NavMenuItem[] = [
      {
        id: 'coach-board' as NavTab,
        label: 'Coach Board (Papan Taktik)',
        icon: Presentation,
        badge: coachBoards.length > 0 ? coachBoards.length : undefined,
      },
      {
        id: 'coach-logbook' as NavTab,
        label: 'Coach Logbook',
        icon: ClipboardCheck,
        badge: coachLogbooks.length > 0 ? coachLogbooks.length : undefined,
        alert: coachLogbooks.some((lb) => lb.status === 'Perlu revisi' || (isAdmin && lb.status === 'Menunggu evaluasi')),
      },
      {
        id: 'events' as NavTab,
        label: 'Event Management',
        icon: Trophy,
        badge: academyEvents.length > 0 ? academyEvents.length : undefined,
      },
      { id: 'education' as NavTab, label: 'Coach Education', icon: BookOpen },
      {
        id: 'coaches' as NavTab,
        label: 'Database Pelatih',
        icon: UserCog,
        badge: coachProfiles.length > 0 ? coachProfiles.length : undefined,
      },
    ];

    const monitoringItems: NavMenuItem[] = [
      {
        id: 'players' as NavTab,
        label: 'Database Pemain',
        icon: Users,
        badge: activePlayers.length,
      },
      { id: 'training-load' as NavTab, label: 'Beban Latihan (Load)', icon: Activity },
      { id: 'evaluations' as NavTab, label: 'Evaluasi Teknik & Taktik', icon: Target },
      { id: 'motor-tests' as NavTab, label: 'Tes Fisik & Motorik', icon: Zap },
      { id: 'ltad' as NavTab, label: 'LTAD & Target Individu', icon: TrendingUp },
      { id: 'reports' as NavTab, label: 'Laporan Perkembangan', icon: FileText },
      {
        id: 'promotion' as NavTab,
        label: 'Evaluasi Promosi Tim A',
        icon: Award,
        alert: promotionReviews.length > 0,
      },
    ];

    const akademiItems: NavMenuItem[] = isAdmin
      ? [
          {
            id: 'verification' as NavTab,
            label: 'Verifikasi Data Pemain',
            icon: UserCheck,
            badge: pendingRegistrationsCount > 0 ? pendingRegistrationsCount : undefined,
            alert: pendingRegistrationsCount > 0,
          },
          {
            id: 'parent-management' as NavTab,
            label: 'Portal Orang Tua / Wali',
            icon: HeartHandshake,
            badge: pendingParentRequests > 0 ? pendingParentRequests : undefined,
            alert: pendingParentRequests > 0,
          },
          { id: 'registration' as NavTab, label: 'Pendaftaran Atlet Baru', icon: UserPlus },
          { id: 'how-academy-works' as NavTab, label: 'How Academy Works', icon: Compass },
          { id: 'settings' as NavTab, label: 'Pengaturan Akademi', icon: Settings },
        ]
      : [
          { id: 'how-academy-works' as NavTab, label: 'How Academy Works', icon: Compass },
          { id: 'settings' as NavTab, label: 'Profil Saya', icon: Settings },
        ];

    return [
      { id: 'utama', label: 'Utama & Jadwal', shortLabel: 'Utama', items: utamaItems },
      {
        id: 'kepelatihan',
        label: 'Taktik & Kepelatihan',
        shortLabel: 'Taktik',
        items: kepelatihanItems,
      },
      {
        id: 'monitoring',
        label: 'Monitoring & LTAD',
        shortLabel: 'Monitoring',
        items: monitoringItems,
      },
      { id: 'akademi', label: 'Akademi & Akses', shortLabel: 'Akademi', items: akademiItems },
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

  const activeGroupId: NavGroupId = useMemo(() => {
    const found = menuGroups.find((g) => g.items.some((i) => i.id === currentTab));
    return found?.id || menuGroups[0]?.id || 'utama';
  }, [menuGroups, currentTab]);

  const [expandedGroupId, setExpandedGroupId] = useState<NavGroupId>(activeGroupId);

  useEffect(() => {
    setExpandedGroupId(activeGroupId);
  }, [activeGroupId]);

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    onClose();
  };

  return (
    <>
      {/* Full-Screen Drawer Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0A1B30]/65 backdrop-blur-xs print:hidden"
          onClick={onClose}
        />
      )}

      {/* Slide-over Grouped Navigation Drawer (On-Demand, Non-Scrolling Menu) */}
      <aside
        aria-hidden={!isOpen}
        className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col w-[356px] max-w-[92vw] bg-[#0F2744] text-white border-r border-[#1C3D63] shadow-2xl transition-transform duration-300 ease-in-out print:hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {/* Compact Academy Brand Header (Full Non-Truncated ISDN + Castindo Titles) */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0A1B30]/80 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/isdn-logo.png"
              alt="ISDN"
              className="h-5 w-auto object-contain shrink-0"
            />
            <span className="h-5 w-px bg-white/20 shrink-0" aria-hidden="true" />
            <img
              src="/logo.png"
              alt="Castindo Football Academy"
              className="w-7 h-7 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display font-extrabold text-[11px] tracking-wide uppercase text-white leading-tight whitespace-nowrap">
                ISDN TRAINING MONITORING
              </div>
              <div className="text-[10px] font-semibold text-[#C7DCF2] tracking-wider leading-tight whitespace-nowrap">
                CASTINDO FOOTBALL ACADEMY
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#C7DCF2] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Tutup navigasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Non-Scrolling Grouped Tab Menu: All 4 Groups Always Visible + Active Group Items */}
        <nav className="flex-1 px-3 py-2.5 flex flex-col gap-2.5 min-h-0" aria-label="Menu fitur terkelompok">
          {!isParent && (
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0A1B30]/80 border border-white/10 shrink-0">
              {menuGroups.map((group) => {
                const isGroupSelected = expandedGroupId === group.id;
                const groupAlert = group.items.some((i) => i.alert);
                const hasActive = group.items.some((i) => i.id === currentTab);

                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setExpandedGroupId(group.id)}
                    className={`relative px-1.5 py-1.5 rounded-lg text-[11px] font-bold text-center transition-colors cursor-pointer truncate ${
                      isGroupSelected
                        ? 'bg-[#1D4E89] text-white shadow-xs'
                        : hasActive
                        ? 'bg-white/10 text-white'
                        : 'text-[#A6BED8] hover:text-white hover:bg-white/[0.06]'
                    }`}
                    title={group.label}
                  >
                    <span className="truncate">{group.shortLabel}</span>
                    {groupAlert && (
                      <span
                        className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#F47721]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {(() => {
            const activeGroup =
              menuGroups.find((g) => g.id === expandedGroupId) || menuGroups[0];
            if (!activeGroup) return null;

            return (
              <div className="rounded-2xl bg-[#0A1B30]/55 border border-white/10 p-2 flex flex-col gap-1">
                <div className="flex items-center justify-between px-2 py-1 border-b border-white/10 mb-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#C7DCF2]">
                    {activeGroup.label}
                  </span>
                  <span className="text-[10px] font-mono text-[#A6BED8]">
                    {activeGroup.items.length} menu
                  </span>
                </div>

                <div className="space-y-0.5">
                  {activeGroup.items.map((item) => {
                    const isActive = currentTab === item.id;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition-colors group cursor-pointer ${
                          isActive
                            ? 'bg-[#EEF4FB] text-[#0F2744] font-bold'
                            : 'text-[#DCE4EE] font-medium hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 transition-colors ${
                              isActive ? 'text-[#1D4E89]' : 'text-[#A6BED8] group-hover:text-white'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          {item.badge !== undefined && item.badge > 0 && (
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full cfa-tabular ${
                                item.alert
                                  ? 'bg-[#F47721] text-white'
                                  : isActive
                                  ? 'bg-[#0F2744] text-white'
                                  : 'bg-white/10 text-[#C7DCF2]'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                          {isActive && <ChevronRight className="w-3.5 h-3.5 text-[#1D4E89]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </nav>

        {/* Compact User Identity & Role Switcher */}
        <div className="p-3 border-t border-white/10 bg-[#0A1B30]/80 shrink-0">
          <div
            onClick={() => setIsEditUserOpen(true)}
            className="flex items-center justify-between p-2 -m-1 rounded-xl hover:bg-white/10 transition-colors cursor-pointer group mb-2.5"
            title="Klik untuk mengedit profil pelatih / pengguna"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {currentUser?.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser?.name}
                  className="w-8 h-8 rounded-full border border-[#1D4E89] object-cover shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#1D4E89] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  {currentUser?.name ? currentUser.name.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white truncate">
                  {currentUser?.name || 'Pelatih'}
                </div>
                <div className="text-[10px] text-[#C7DCF2] truncate">
                  {currentUser?.role === 'admin'
                    ? 'Administrator'
                    : currentUser?.role === 'head_coach'
                    ? 'Head Coach'
                    : currentUser?.role === 'assistant_coach'
                    ? 'Assistant Coach'
                    : 'Orang Tua / Wali Murid'}
                </div>
              </div>
            </div>

            <div className="p-1.5 rounded-lg text-[#A6BED8] group-hover:text-white group-hover:bg-white/10 transition-colors">
              <Edit2 className="w-3.5 h-3.5" />
            </div>
          </div>

          <div className="pt-2.5 border-t border-white/10">
            {isAdmin && (
              <div className="mb-2.5">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[10px] text-[#A6BED8] uppercase tracking-wider font-bold">
                    Simulasi Akses Peran
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsEditUserOpen(true)}
                    className="text-[10px] text-[#C7DCF2] hover:text-white font-bold underline cursor-pointer"
                  >
                    Kelola
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={() => switchRole('admin')}
                    className={`px-1 py-1 rounded-lg text-center truncate cursor-pointer ${
                      currentUser?.role === 'admin'
                        ? 'bg-[#1D4E89] text-white font-bold'
                        : 'bg-white/10 text-[#DCE4EE] hover:bg-white/15'
                    }`}
                    title="Admin"
                  >
                    Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => switchRole('head_coach')}
                    className={`px-1 py-1 rounded-lg text-center truncate cursor-pointer ${
                      currentUser?.role === 'head_coach'
                        ? 'bg-[#1D4E89] text-white font-bold'
                        : 'bg-white/10 text-[#DCE4EE] hover:bg-white/15'
                    }`}
                    title="Head Coach"
                  >
                    Head
                  </button>
                  <button
                    type="button"
                    onClick={() => switchRole('assistant_coach')}
                    className={`px-1 py-1 rounded-lg text-center truncate cursor-pointer ${
                      currentUser?.role === 'assistant_coach'
                        ? 'bg-[#1D4E89] text-white font-bold'
                        : 'bg-white/10 text-[#DCE4EE] hover:bg-white/15'
                    }`}
                    title="Assistant Coach"
                  >
                    Asisten
                  </button>
                  <button
                    type="button"
                    onClick={() => switchRole('parent')}
                    className={`px-1 py-1 rounded-lg text-center truncate cursor-pointer ${
                      currentUser?.role === 'parent'
                        ? 'bg-[#1D4E89] text-white font-bold'
                        : 'bg-white/10 text-[#DCE4EE] hover:bg-white/15'
                    }`}
                    title="Orang Tua / Wali"
                  >
                    Wali
                  </button>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsEditUserOpen(true)}
                className="flex-1 py-1.5 px-2.5 bg-white/10 hover:bg-white/15 text-[#EEF4FB] rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors border border-white/10 cursor-pointer"
              >
                <Edit2 className="w-3 h-3" />
                <span>Edit Profil</span>
              </button>
              <button
                type="button"
                onClick={logout}
                className="flex-1 py-1.5 px-2.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors border border-rose-400/25 cursor-pointer"
                title="Keluar dari sistem"
              >
                <LogOut className="w-3 h-3" />
                <span>Keluar</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleNavClick('settings')}
              className="mt-2 w-full flex items-center justify-between px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] text-[10px] text-[#A6BED8] hover:text-white transition-colors cursor-pointer"
              title="Lihat detail versi dan status pembaruan website"
            >
              <span className="inline-flex items-center gap-1.5 font-mono truncate">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isUpdating
                      ? 'bg-sky-400 animate-pulse'
                      : isUpdateAvailable
                      ? 'bg-[#F47721]'
                      : 'bg-emerald-400'
                  }`}
                />
                <span>
                  v{currentVersion}
                  {clientBuildFingerprint ? ` · #${clientBuildFingerprint.slice(0, 6)}` : ''}
                </span>
              </span>
              <span
                className={`font-semibold shrink-0 ml-2 ${
                  isUpdating
                    ? 'text-sky-300'
                    : isUpdateAvailable
                    ? 'text-[#FDBA74]'
                    : 'text-emerald-300'
                }`}
              >
                {isUpdating
                  ? 'Memperbarui...'
                  : isUpdateAvailable
                  ? 'Update tersedia'
                  : 'Versi terbaru'}
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* User Edit Modal */}
      <UserEditModal
        isOpen={isEditUserOpen}
        onClose={() => setIsEditUserOpen(false)}
      />

      {/* Parent Auth Modal */}
      <ParentAuthModal
        isOpen={isParentAuthOpen}
        onClose={() => setIsParentAuthOpen(false)}
        onSuccess={() => {
          setIsParentAuthOpen(false);
          onSelectTab('parent-dashboard');
        }}
      />
    </>
  );
};
