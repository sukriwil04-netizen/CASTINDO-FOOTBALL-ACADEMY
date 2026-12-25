import React, { useState, useEffect, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { DataProvider } from './context/DataContext.tsx';
import { AppUpdateProvider } from './context/AppUpdateContext.tsx';
import { getDefaultNavTabForUser } from './utils/authRoleRouting.ts';
import { Sidebar, NavTab } from './components/navigation/Sidebar.tsx';
import { Header } from './components/navigation/Header.tsx';
import { LandingPageView } from './views/public/LandingPageView.tsx';
import { LoginView } from './views/public/LoginView.tsx';
import { ParentRegistrationView } from './views/public/ParentRegistrationView.tsx';
import { TermsPrivacyModal } from './views/public/TermsPrivacyModal.tsx';
import { DashboardView } from './views/DashboardView.tsx';
import { PlayersView } from './views/PlayersView.tsx';
import { AttendanceView } from './views/AttendanceView.tsx';
import { TrainingLoadView } from './views/TrainingLoadView.tsx';
import { SessionsView } from './views/SessionsView.tsx';
import { EvaluationsView } from './views/EvaluationsView.tsx';
import { MotorTestsView } from './views/MotorTestsView.tsx';
import { LtadGoalsView } from './views/LtadGoalsView.tsx';
import { PromotionReviewView } from './views/PromotionReviewView.tsx';
import { ReportsView } from './views/ReportsView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { PlayerVerificationView } from './views/PlayerVerificationView.tsx';
import { PlayerRegistrationView } from './views/PlayerRegistrationView.tsx';
import { ParentDashboardView } from './views/parent/ParentDashboardView.tsx';
import { ParentManagementView } from './views/parent/ParentManagementView.tsx';
import { PlayerFormModal } from './components/players/PlayerFormModal.tsx';
import { SessionFormModal } from './components/sessions/SessionFormModal.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { PWAStatusBanner } from './components/pwa/PWAStatusBanner.tsx';
import { AcademyCalendarView } from './views/AcademyCalendarView.tsx';
import { EventManagementView } from './views/EventManagementView.tsx';
import { EducationView } from './views/EducationView.tsx';
import { CoachDatabaseView } from './views/CoachDatabaseView.tsx';
import { HowAcademyWorksView } from './views/HowAcademyWorksView.tsx';
import { CoachBoardView } from './views/CoachBoardView.tsx';
import { CoachLogbookView } from './views/CoachLogbookView.tsx';

function MainLayout({
  publicView,
  setPublicView,
}: {
  publicView: 'landing' | 'login' | 'register';
  setPublicView: React.Dispatch<React.SetStateAction<'landing' | 'login' | 'register'>>;
}) {
  const {
    currentUser,
    isParent,
    isAdmin,
    isAuthLoading,
    isPendingCoachApproval,
    redirectAuthError,
    logout,
  } = useAuth();

  // Public views state: 'landing' | 'login' | 'register' (lifted to AppShell)
  const [loginRoleHint, setLoginRoleHint] = useState<'parent' | 'coach' | 'admin'>('parent');
  const [isPrivacyTermsOpen, setIsPrivacyTermsOpen] = useState(false);
  const [isLandingPreviewOpen, setIsLandingPreviewOpen] = useState(false);

  const initialUrlTabRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('tab') ||
          new URLSearchParams(window.location.search).get('mode')
      : null
  );
  const prevSessionRef = useRef<{ userId: string | null; role: string | null }>({
    userId: null,
    role: null,
  });

  // Authenticated tab state
  const [currentTab, setCurrentTab] = useState<NavTab>(() =>
    getDefaultNavTabForUser(currentUser, initialUrlTabRef.current)
  );

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Cross-navigation states
  const [attendanceSessionId, setAttendanceSessionId] = useState<string | null>(null);
  const [trainingLoadSessionId, setTrainingLoadSessionId] = useState<string | null>(null);
  const [coachBoardSessionId, setCoachBoardSessionId] = useState<string | null>(null);
  const [coachLogbookSessionId, setCoachLogbookSessionId] = useState<string | null>(null);
  const [selectedPlayerIdForDetail, setSelectedPlayerIdForDetail] = useState<string | null>(null);

  // Quick action modals
  const [isQuickPlayerOpen, setIsQuickPlayerOpen] = useState(false);
  const [isQuickSessionOpen, setIsQuickSessionOpen] = useState(false);

  // Surface any post-redirect role/tab mismatch directly on LoginView
  useEffect(() => {
    if (!currentUser && redirectAuthError) {
      setLoginRoleHint(redirectAuthError.tab || 'coach');
      setPublicView('login');
    }
  }, [currentUser, redirectAuthError]);

  // Role-based protection: enforce strict boundaries for Parent, Coach, and Admin
  useEffect(() => {
    if (isParent) {
      const allowedParentTabs: NavTab[] = ['parent-dashboard', 'how-academy-works', 'settings'];
      if (!allowedParentTabs.includes(currentTab)) {
        setCurrentTab('parent-dashboard');
      }
    } else if (currentUser && !isAdmin) {
      const adminOnlyTabs: NavTab[] = ['verification', 'parent-management', 'registration'];
      if (adminOnlyTabs.includes(currentTab) || currentTab === 'parent-dashboard') {
        setCurrentTab('dashboard');
      }
    }
  }, [isParent, isAdmin, currentUser, currentTab]);

  // Synchronize default portal tab ONLY when user identity or verified role transitions
  useEffect(() => {
    const nextUserId = currentUser?.id || null;
    const nextRole = currentUser?.role || null;
    const prev = prevSessionRef.current;

    if (prev.userId !== nextUserId || prev.role !== nextRole) {
      prevSessionRef.current = { userId: nextUserId, role: nextRole };
      if (!currentUser) {
        setCurrentTab('dashboard');
        setAttendanceSessionId(null);
        setTrainingLoadSessionId(null);
        setSelectedPlayerIdForDetail(null);
        setIsQuickPlayerOpen(false);
        setIsQuickSessionOpen(false);
        setIsLandingPreviewOpen(false);
      } else {
        const defaultTab = getDefaultNavTabForUser(currentUser, initialUrlTabRef.current);
        initialUrlTabRef.current = null;
        setCurrentTab(defaultTab);
        setPublicView('landing');
      }
    }
  }, [currentUser]);

  // ==========================================
  // 0. INITIAL AUTH RESTORE LOADING
  // ==========================================
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#03060d] text-slate-100 flex flex-col items-center justify-center p-6 font-sans">
        <img
          src="/logo.png"
          alt="CFA"
          className="w-12 h-14 object-contain mb-4 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
        />
        <div className="w-6 h-6 border-2 border-[#2B6CB0] border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-slate-400">
          Menghubungkan ke Firebase Cloud CFA...
        </p>
      </div>
    );
  }

  // ==========================================
  // 1. PUBLIC VISITOR INTERFACE (NO AUTHENTICATION)
  // ==========================================
  if (!currentUser) {
    if (publicView === 'login') {
      return (
        <>
          <LoginView
            initialRole={loginRoleHint}
            onBackToHome={() => setPublicView('landing')}
            onGoToRegister={() => setPublicView('register')}
            onLoginSuccess={() => {
              // Handled automatically via AuthContext currentUser state change
            }}
          />
          <TermsPrivacyModal
            isOpen={isPrivacyTermsOpen}
            onClose={() => setIsPrivacyTermsOpen(false)}
          />
        </>
      );
    }

    if (publicView === 'register') {
      return (
        <>
          <ParentRegistrationView
            onBackToHome={() => setPublicView('landing')}
            onGoToLogin={() => {
              setLoginRoleHint('parent');
              setPublicView('login');
            }}
            onOpenPrivacyTerms={() => setIsPrivacyTermsOpen(true)}
            onRegistrationComplete={() => {
              // User is created and logged in automatically in AuthContext
            }}
          />
          <TermsPrivacyModal
            isOpen={isPrivacyTermsOpen}
            onClose={() => setIsPrivacyTermsOpen(false)}
          />
        </>
      );
    }

    // Default: Public Landing Page (Requirement 1)
    return (
      <>
        <LandingPageView
          onGoToLogin={(roleHint) => {
            setLoginRoleHint(roleHint || 'parent');
            setPublicView('login');
          }}
          onGoToRegister={() => setPublicView('register')}
          onOpenPrivacyTerms={() => setIsPrivacyTermsOpen(true)}
        />
        <TermsPrivacyModal
          isOpen={isPrivacyTermsOpen}
          onClose={() => setIsPrivacyTermsOpen(false)}
        />
      </>
    );
  }

  // ==========================================
  // 1.5 PENDING COACH APPROVAL SCREEN
  // ==========================================
  if (isPendingCoachApproval) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5 text-center">
          <img
            src="/logo.png"
            alt="CFA"
            className="w-12 h-14 object-contain mx-auto drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
          />
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-bold uppercase tracking-wider">
              Tersimpan di Firebase Firestore
            </span>
            <h1 className="text-xl font-black text-white">
              Menunggu Persetujuan Administrator
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Pendaftaran akun pelatih untuk <strong className="text-white">{currentUser.name}</strong> ({currentUser.email}) sebagai{' '}
              <strong className="text-blue-300">
                {currentUser.requestedRole === 'assistant_coach' ? 'Asisten Pelatih' : 'Head Coach'}
              </strong>{' '}
              telah berhasil tersimpan di database Firebase.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 leading-relaxed">
            Halaman ini akan terbuka secara otomatis secara <strong className="text-[#93C5FD]">real-time</strong> begitu Administrator Akademi (<span className="font-mono text-amber-300">sukriwil04@gmail.com</span>) menyetujui akun Anda.
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors cursor-pointer"
          >
            Keluar / Ganti Akun Google
          </button>
        </div>
      </div>
    );
  }

  // ==========================================
  // 1.7 ADMIN LANDING PAGE LIVE PREVIEW & PHOTO EDITOR
  // ==========================================
  if (isAdmin && isLandingPreviewOpen) {
    return (
      <>
        <LandingPageView
          isPreviewMode
          onExitPreview={() => setIsLandingPreviewOpen(false)}
          onGoToLogin={() => setIsLandingPreviewOpen(false)}
          onGoToRegister={() => {
            setIsLandingPreviewOpen(false);
            setCurrentTab('registration');
          }}
          onOpenPrivacyTerms={() => setIsPrivacyTermsOpen(true)}
        />
        <TermsPrivacyModal
          isOpen={isPrivacyTermsOpen}
          onClose={() => setIsPrivacyTermsOpen(false)}
        />
      </>
    );
  }

  // ==========================================
  // 2. AUTHENTICATED APPLICATION INTERFACE
  // ==========================================

  const handleNavigateToAttendance = (sessionId: string) => {
    setAttendanceSessionId(sessionId);
    setCurrentTab('attendance');
  };

  const handleNavigateToTrainingLoad = (sessionId: string) => {
    setTrainingLoadSessionId(sessionId);
    setCurrentTab('training-load');
  };

  const handleNavigateToCoachBoard = (sessionId: string) => {
    setCoachBoardSessionId(sessionId || null);
    setCurrentTab('coach-board');
  };

  const handleNavigateToLogbook = (sessionId: string) => {
    setCoachLogbookSessionId(sessionId || null);
    setCurrentTab('coach-logbook');
  };

  const handleOpenPlayerDetail = (playerId: string) => {
    setSelectedPlayerIdForDetail(playerId);
    setCurrentTab('players');
  };

  const handleQuickAction = (action: 'add_player' | 'add_session' | 'quick_attendance') => {
    if (action === 'add_player') {
      setIsQuickPlayerOpen(true);
    } else if (action === 'add_session') {
      setIsQuickSessionOpen(true);
    } else if (action === 'quick_attendance') {
      setCurrentTab('attendance');
    }
  };

  const isCoachBoardActive = currentTab === 'coach-board' && !isParent;

  return (
    <div
      className={
        isCoachBoardActive
          ? 'h-[100dvh] overflow-hidden bg-[#F5F7FA] flex'
          : 'min-h-screen bg-[#F5F7FA] flex'
      }
    >
      {/* Sidebar Navigation */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          if (tab !== 'players') setSelectedPlayerIdForDetail(null);
        }}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Main Content Area (Full-Screen Feature Canvas without Docked Sidebar) */}
      <div
        className={
          isCoachBoardActive
            ? 'flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden'
            : 'flex-1 flex flex-col min-w-0'
        }
      >
        <Header
          currentTab={currentTab}
          onSelectTab={(tab) => {
            setCurrentTab(tab);
            if (tab !== 'players') setSelectedPlayerIdForDetail(null);
          }}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          onQuickAction={handleQuickAction}
        />

        <main
          className={
            isCoachBoardActive
              ? 'flex-1 min-h-0 p-2 sm:p-3 w-full max-w-none overflow-hidden flex flex-col'
              : 'flex-1 p-4 sm:p-6 lg:px-8 lg:py-6 max-w-[1480px] w-full mx-auto'
          }
        >
          <ErrorBoundary isInline fallbackTitle="Terjadi kendala saat memuat menu ini">
            {/* PARENT DASHBOARD ROUTE */}
            {(currentTab === 'parent-dashboard' || (isParent && currentTab === 'dashboard')) && (
              <ParentDashboardView />
            )}

            {/* COACH & ADMIN ROUTES */}
            {currentTab === 'dashboard' && !isParent && (
              <DashboardView
                onNavigate={(tab) => setCurrentTab(tab)}
                onOpenPlayerDetail={handleOpenPlayerDetail}
                onNavigateToAttendance={handleNavigateToAttendance}
              />
            )}

            {currentTab === 'parent-management' && isAdmin && (
              <ParentManagementView />
            )}

            {currentTab === 'players' && !isParent && (
              <PlayersView
                initialSelectedPlayerId={selectedPlayerIdForDetail}
                onNavigateToVerification={() => setCurrentTab('verification')}
              />
            )}

            {currentTab === 'verification' && isAdmin && (
              <PlayerVerificationView onOpenRegistrationForm={() => setCurrentTab('registration')} />
            )}

            {currentTab === 'registration' && isAdmin && (
              <PlayerRegistrationView
                onBackToApp={() =>
                  setCurrentTab('dashboard')
                }
              />
            )}

            {currentTab === 'attendance' && !isParent && (
              <AttendanceView initialSessionId={attendanceSessionId} />
            )}

            {currentTab === 'training-load' && !isParent && (
              <TrainingLoadView initialSessionId={trainingLoadSessionId} />
            )}

            {currentTab === 'sessions' && !isParent && (
              <SessionsView
                onNavigateToAttendance={handleNavigateToAttendance}
                onNavigateToTrainingLoad={handleNavigateToTrainingLoad}
                onNavigateToCoachBoard={handleNavigateToCoachBoard}
                onNavigateToLogbook={handleNavigateToLogbook}
              />
            )}

            {currentTab === 'calendar' && !isParent && (
              <AcademyCalendarView onNavigate={(tab) => setCurrentTab(tab)} />
            )}

            {currentTab === 'events' && !isParent && <EventManagementView />}

            {currentTab === 'education' && !isParent && <EducationView />}

            {currentTab === 'coaches' && !isParent && <CoachDatabaseView />}

            {currentTab === 'how-academy-works' && (
              <HowAcademyWorksView onNavigate={(tab) => setCurrentTab(tab)} />
            )}

            {currentTab === 'coach-board' && !isParent && (
              <CoachBoardView
                initialSessionId={coachBoardSessionId}
                onClearInitialSessionId={() => setCoachBoardSessionId(null)}
                onNavigateToSessions={() => setCurrentTab('sessions')}
              />
            )}

            {currentTab === 'coach-logbook' && !isParent && (
              <CoachLogbookView
                initialSessionId={coachLogbookSessionId}
                onClearInitialSessionId={() => setCoachLogbookSessionId(null)}
                onNavigateToCoachBoard={handleNavigateToCoachBoard}
                onNavigateToSessions={() => setCurrentTab('sessions')}
              />
            )}

            {currentTab === 'evaluations' && !isParent && <EvaluationsView />}

            {currentTab === 'motor-tests' && !isParent && <MotorTestsView />}

            {currentTab === 'ltad' && !isParent && <LtadGoalsView />}

            {currentTab === 'promotion' && !isParent && <PromotionReviewView />}

            {currentTab === 'reports' && !isParent && <ReportsView />}

            {currentTab === 'settings' && (
              <SettingsView onOpenLandingPreview={() => setIsLandingPreviewOpen(true)} />
            )}
          </ErrorBoundary>
        </main>
      </div>

      {/* Global Quick Modals */}
      {isAdmin && (
        <PlayerFormModal
          isOpen={isQuickPlayerOpen}
          onClose={() => setIsQuickPlayerOpen(false)}
          onSaved={() => setCurrentTab('players')}
        />
      )}

      {!isParent && (
        <SessionFormModal
          isOpen={isQuickSessionOpen}
          onClose={() => setIsQuickSessionOpen(false)}
          onSaved={() => setCurrentTab('sessions')}
        />
      )}
    </div>
  );
}

function AppShell() {
  const { isAuthLoading } = useAuth();
  const [publicView, setPublicView] = useState<'landing' | 'login' | 'register'>('landing');

  return (
    <DataProvider>
      <MainLayout publicView={publicView} setPublicView={setPublicView} />
      <PWAStatusBanner allowUpdatePrompt={!isAuthLoading} />
    </DataProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary fallbackTitle="Terjadi kendala pada tampilan aplikasi">
      <AuthProvider>
        <AppUpdateProvider>
          <AppShell />
        </AppUpdateProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
