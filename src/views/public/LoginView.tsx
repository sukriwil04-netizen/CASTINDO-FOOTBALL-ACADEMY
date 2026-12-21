import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  Shield,
  HelpCircle,
  AlertCircle,
  CheckCircle2,
  User,
  Cloud,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useData } from '../../context/DataContext.tsx';
import { getPreferredRoleForLoginTab } from '../../utils/authRoleRouting.ts';
import { formatUserErrorMessage } from '../../utils/errorFormatter.ts';
import {
  DEFAULT_PORTAL_MEDIA,
  ResolvedPortalMedia,
  fetchPortalMediaConfig,
  getInitialPortalMedia,
  subscribePortalMediaUpdates,
} from '../../services/portalMedia.ts';
import { PHOTO_POSITION_CLASS_MAP } from '../../utils/imageUtils.ts';

interface LoginViewProps {
  initialRole?: 'parent' | 'coach' | 'admin';
  onGoToRegister: () => void;
  onBackToHome: () => void;
  onLoginSuccess: (userRole: string) => void;
}

const GoogleLogo = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const LoginView: React.FC<LoginViewProps> = ({
  initialRole = 'parent',
  onGoToRegister,
  onBackToHome,
  onLoginSuccess,
}) => {
  const {
    loginWithGoogle,
    registerCoach,
    redirectAuthError,
    clearRedirectAuthError,
  } = useAuth();
  const { teams } = useData();

  const [activeTab, setActiveTab] = useState<'parent' | 'coach' | 'admin'>(initialRole);
  const [coachMode, setCoachMode] = useState<'login' | 'register'>('login');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Portal login background photos (appConfig/portalMedia)
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [portalMedia, setPortalMedia] = useState<ResolvedPortalMedia>(() => getInitialPortalMedia());
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  // Coach registration fields
  const [coachName, setCoachName] = useState('');
  const [coachRole, setCoachRole] = useState<'head_coach' | 'assistant_coach'>('head_coach');
  const [coachTeamId, setCoachTeamId] = useState('all');
  const [coachPhone, setCoachPhone] = useState('');

  useEffect(() => {
    let isMounted = true;
    fetchPortalMediaConfig().then((resolved) => {
      if (isMounted) setPortalMedia(resolved);
    });
    const unsubscribe = subscribePortalMediaUpdates((updated) => {
      if (isMounted) setPortalMedia(updated);
    });
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const activeSlides = portalMedia.activeSlides;

  useEffect(() => {
    setActiveSlideIndex(0);
  }, [activeSlides.length]);

  useEffect(() => {
    if (prefersReducedMotion || activeSlides.length <= 1) return;
    const intervalMs = Math.max(4000, portalMedia.slideIntervalSec * 1000);
    const id = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % activeSlides.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, activeSlides.length, portalMedia.slideIntervalSec]);

  useEffect(() => {
    setActiveTab(initialRole);
  }, [initialRole]);

  useEffect(() => {
    if (redirectAuthError) {
      if (redirectAuthError.tab) {
        setActiveTab(redirectAuthError.tab);
      }
      setErrorMessage(redirectAuthError.message);
      setStatusNotice(null);
    }
  }, [redirectAuthError]);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setStatusNotice(null);
    clearRedirectAuthError();
    setIsLoading(true);
    try {
      const preferredRole = getPreferredRoleForLoginTab(activeTab);
      const user = await loginWithGoogle({
        ...(preferredRole ? { preferredRole } : {}),
        loginTab: activeTab,
      });

      onLoginSuccess(user.role);
    } catch (err: any) {
      setErrorMessage(
        formatUserErrorMessage(
          err,
          'Autentikasi Google gagal. Silakan periksa koneksi internet dan coba lagi.'
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setErrorMessage(null);
    clearRedirectAuthError();
    setStatusNotice('Mengarahkan ke halaman login Google...');
    setIsLoading(true);
    try {
      const preferredRole = getPreferredRoleForLoginTab(activeTab);
      await loginWithGoogle({
        ...(preferredRole ? { preferredRole } : {}),
        loginTab: activeTab,
        useRedirect: true,
      });
    } catch (err: any) {
      if (err?.message && !String(err.message).includes('Mengarahkan')) {
        setErrorMessage(formatUserErrorMessage(err, 'Gagal memulai login redirect Google.'));
        setStatusNotice(null);
      }
      setIsLoading(false);
    }
  };

  const handleCoachRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusNotice(null);

    const trimmedName = coachName.trim();
    if (!trimmedName) {
      setErrorMessage('Silakan masukkan nama lengkap & gelar pelatih Anda.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await registerCoach({
        name: trimmedName,
        role: coachRole,
        assignedTeamId: coachTeamId,
        phone: coachPhone.trim(),
      });

      if (res.isPendingApproval) {
        setStatusNotice(
          'Pendaftaran akun pelatih berhasil tersimpan di Firebase Firestore! Menunggu konfirmasi Administrator.'
        );
      } else {
        setStatusNotice('Akun pelatih berhasil diaktifkan dan tersimpan di Firebase!');
      }

      onLoginSuccess(res.user.role);
    } catch (err: any) {
      setErrorMessage(formatUserErrorMessage(err, 'Pendaftaran pelatih gagal. Silakan coba kembali.'));
    } finally {
      setIsLoading(false);
    }
  };

  const currentSlideIndex =
    activeSlides.length > 0 ? activeSlideIndex % activeSlides.length : 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative font-sans overflow-hidden">
      {/* Dynamic Portal Photo Background Slideshow */}
      {activeSlides.length > 0 && (
        <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
          {activeSlides.map((slide, idx) => {
            const isCurrent = idx === currentSlideIndex;
            return (
              <motion.img
                key={slide.key}
                src={slide.url}
                alt=""
                referrerPolicy="no-referrer"
                loading={idx === 0 ? 'eager' : 'lazy'}
                initial={false}
                animate={{
                  opacity: isCurrent ? 1 : 0,
                  scale: prefersReducedMotion ? 1 : isCurrent ? 1.03 : 1.06,
                }}
                transition={{
                  opacity: { duration: prefersReducedMotion ? 0 : 1.35, ease: [0.4, 0, 0.2, 1] },
                  scale: {
                    duration: prefersReducedMotion ? 0 : portalMedia.slideIntervalSec + 1.5,
                    ease: 'easeOut',
                  },
                }}
                onError={(e) => {
                  const target = e.currentTarget;
                  if (target.src !== DEFAULT_PORTAL_MEDIA[slide.key]) {
                    target.src = DEFAULT_PORTAL_MEDIA[slide.key];
                  }
                }}
                className={`absolute inset-0 w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[slide.position]}`}
              />
            );
          })}
          {/* Readability gradient scrim so photos show richly while text stays razor-sharp */}
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/55 to-slate-950/88" />
        </div>
      )}

      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-emerald-500/12 blur-[120px] rounded-full pointer-events-none z-0" />

      {/* Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-8 relative z-10">
        <button
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 mb-4 px-3.5 py-1.5 rounded-full bg-slate-950/55 hover:bg-slate-950/80 border border-white/10 backdrop-blur-xs text-xs font-semibold text-slate-200 hover:text-emerald-400 transition-colors cursor-pointer"
        >
          ← Kembali ke Halaman Awal
        </button>

        <div className="flex items-center justify-center gap-4 mb-3">
          <img
            src="/isdn-logo.png"
            alt="ISDN TRAINING MONITORING"
            className="h-9 sm:h-11 w-auto object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]"
          />
          <span className="h-9 w-px bg-white/25" aria-hidden="true" />
          <img
            src="/logo.png"
            alt="Castindo Football Academy"
            className="w-12 h-14 object-contain shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
          />
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight uppercase drop-shadow-[0_2px_12px_rgba(2,6,23,0.9)]">
          ISDN TRAINING MONITORING
        </h2>
        <p className="text-xs sm:text-sm text-slate-200/90 mt-1 drop-shadow-[0_2px_8px_rgba(2,6,23,0.9)]">
          CASTINDO FOOTBALL ACADEMY · Sinkronisasi Firebase Real-Time
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-2xl">
          {/* Role Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 rounded-xl mb-6 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setActiveTab('parent');
                setCoachMode('login');
                setErrorMessage(null);
                setStatusNotice(null);
                clearRedirectAuthError();
              }}
              className={`py-2 px-1 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'parent'
                  ? 'bg-emerald-500 text-slate-950 shadow-md font-extrabold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Wali Murid</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('coach');
                setErrorMessage(null);
                setStatusNotice(null);
                clearRedirectAuthError();
              }}
              className={`py-2 px-1 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'coach'
                  ? 'bg-blue-600 text-white shadow-md font-extrabold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Pelatih</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('admin');
                setCoachMode('login');
                setErrorMessage(null);
                setStatusNotice(null);
                clearRedirectAuthError();
              }}
              className={`py-2 px-1 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-md shadow-amber-500/20 font-extrabold'
                  : 'text-slate-400 hover:text-amber-400'
              }`}
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Admin</span>
            </button>
          </div>

          {/* Description banner */}
          <div className="mb-6 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-xs text-slate-400">
            {activeTab === 'admin' ? (
              <div>
                <strong className="text-amber-400 flex items-center gap-1.5 font-bold mb-1">
                  <Shield className="w-3.5 h-3.5 text-amber-400" />
                  Administrator Portal CFA
                </strong>
                <p className="text-slate-300 leading-relaxed">
                  Selamat datang di portal administrator CASTINDO Football Academy. Silakan masuk menggunakan akun Google yang telah terdaftar dan memiliki izin akses Administrator.
                </p>
              </div>
            ) : activeTab === 'parent' ? (
              <div>
                <strong className="text-emerald-400 block font-bold mb-1">
                  Portal Orang Tua / Wali Murid:
                </strong>
                <p className="text-slate-300 leading-relaxed">
                  Masuk dengan akun Google yang terhubung saat pendaftaran atlet untuk memantau presensi dan rapor performa fisik dari HP maupun Laptop secara real-time.
                </p>
              </div>
            ) : coachMode === 'register' ? (
              <div>
                <strong className="text-blue-400 block font-bold mb-1">
                  Pendaftaran Staf Pelatih (Firebase Cloud):
                </strong>
                <p className="text-slate-300 leading-relaxed">
                  Lengkapi profil di bawah lalu hubungkan akun Google Anda. Akun tersimpan otomatis ke Firebase Firestore (langsung aktif bila sudah diundang Admin, atau menunggu verifikasi Admin).
                </p>
              </div>
            ) : (
              <div>
                <strong className="text-blue-400 block font-bold mb-1">
                  Portal Staf Pelatih CFA:
                </strong>
                <p className="text-slate-300 leading-relaxed">
                  Masuk menggunakan akun Google pelatih terdaftar untuk mencatat sesi latihan, presensi, training load, dan hasil tes fisik dari perangkat mana saja.
                </p>
              </div>
            )}
          </div>

          {statusNotice && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-800/80 text-emerald-200 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-emerald-200 leading-relaxed">{statusNotice}</p>
            </div>
          )}

          {errorMessage && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-950/60 border border-red-800/80 text-red-200 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold text-white">Perhatian Autentikasi</p>
                <p className="text-red-300 mt-0.5 leading-relaxed">{errorMessage}</p>
              </div>
            </div>
          )}

          {activeTab === 'coach' && coachMode === 'register' ? (
            /* COACH REGISTRATION FORM WITH GOOGLE + FIREBASE */
            <form onSubmit={handleCoachRegisterSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nama Lengkap & Gelar Pelatih <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={coachName}
                  onChange={(e) => setCoachName(e.target.value)}
                  placeholder="contoh: Coach Hendra Wijaya, S.Pd"
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700/80 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Jabatan Pelatih
                  </label>
                  <select
                    value={coachRole}
                    onChange={(e) => setCoachRole(e.target.value as any)}
                    className="w-full px-2.5 py-2.5 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500 transition-colors"
                  >
                    <option value="head_coach">Pelatih Kepala (Head Coach)</option>
                    <option value="assistant_coach">Asisten Pelatih</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Tim Penugasan
                  </label>
                  <select
                    value={coachTeamId}
                    onChange={(e) => setCoachTeamId(e.target.value)}
                    className="w-full px-2.5 py-2.5 bg-slate-950 border border-slate-700/80 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500 transition-colors"
                  >
                    <option value="all">Semua Kelompok Tim (Akademi)</option>
                    {(teams && teams.length > 0
                      ? teams.filter((t) => t.active !== false)
                      : [
                          { id: 'team-b', name: 'Castindo Tim B (U-8/U-9)' },
                          { id: 'team-a', name: 'Castindo Tim A (U-9/U-10)' },
                          { id: 'team-u11-u12', name: 'Castindo Tim U-11/U-12' },
                        ]
                    ).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  No. WhatsApp / Telepon
                </label>
                <input
                  type="tel"
                  value={coachPhone}
                  onChange={(e) => setCoachPhone(e.target.value)}
                  placeholder="contoh: 08123456789"
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700/80 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl font-bold text-sm bg-white hover:bg-slate-100 text-slate-900 shadow-lg flex items-center justify-center gap-2.5 transition-all mt-4 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                    <span>Menyimpan ke Firebase...</span>
                  </>
                ) : (
                  <>
                    <GoogleLogo />
                    <span>Daftar & Hubungkan Google ke Firebase</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCoachMode('login');
                    setErrorMessage(null);
                    setStatusNotice(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Sudah memiliki akun pelatih? Masuk ke portal
                </button>
              </div>
            </form>
          ) : (
            /* GOOGLE FIREBASE LOGIN (PARENT, COACH, ADMIN) */
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoading}
                className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm shadow-lg flex items-center justify-center gap-3 transition-all cursor-pointer disabled:opacity-60 ${
                  activeTab === 'admin'
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-amber-500/20 font-black'
                    : 'bg-white hover:bg-slate-100 text-slate-900 shadow-emerald-500/10'
                }`}
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                    <span>Menghubungkan Firebase Auth...</span>
                  </>
                ) : (
                  <>
                    <GoogleLogo />
                    <span>
                      {activeTab === 'admin'
                        ? 'Masuk dengan Google'
                        : activeTab === 'coach'
                        ? 'Masuk Pelatih dengan Akun Google'
                        : 'Masuk Wali Murid dengan Akun Google'}
                    </span>
                  </>
                )}
              </button>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/70 flex items-start gap-2.5 text-[11px] text-slate-400">
                <Cloud className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Seluruh akun pengguna, profil atlet, dan catatan latihan tersimpan aman di <strong className="text-slate-200">Firebase Firestore</strong> dan tersinkronisasi otomatis antar HP dan Laptop.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleGoogleRedirectSignIn}
                  disabled={isLoading}
                  className="text-[11px] text-slate-400 hover:text-white underline underline-offset-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Pop-up diblokir di HP/Safari? Gunakan Mode Redirect
                </button>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Butuh bantuan akses akun?</span>
                </button>
              </div>
            </div>
          )}

          {/* Footer Register Callout */}
          <div className="mt-6 pt-4 border-t border-slate-800 text-center text-xs text-slate-400">
            {activeTab === 'admin' ? (
              <p className="text-slate-400">
                Akses Administrator hanya diberikan kepada akun Google yang telah didaftarkan dan memiliki izin akses resmi oleh Super Administrator CFA.
              </p>
            ) : activeTab === 'parent' ? (
              <>
                Belum mendaftarkan anak Anda?{' '}
                <button
                  type="button"
                  onClick={onGoToRegister}
                  className="font-bold text-emerald-400 hover:text-emerald-300 underline underline-offset-2 ml-1 cursor-pointer"
                >
                  Daftar Akun Wali & Atlet Baru
                </button>
              </>
            ) : coachMode === 'login' ? (
              <>
                Belum memiliki akun pelatih?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setCoachMode('register');
                    setErrorMessage(null);
                    setStatusNotice(null);
                  }}
                  className="font-bold text-blue-400 hover:text-blue-300 underline underline-offset-2 ml-1 cursor-pointer"
                >
                  Daftar Akun Pelatih Baru
                </button>
              </>
            ) : (
              <>
                Sudah terdaftar sebagai pelatih?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setCoachMode('login');
                    setErrorMessage(null);
                    setStatusNotice(null);
                  }}
                  className="font-bold text-blue-400 hover:text-blue-300 underline underline-offset-2 ml-1 cursor-pointer"
                >
                  Masuk ke Portal
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Help Modal */}
      {isHelpOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full p-6 text-slate-200 space-y-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white">Panduan Akses Portal CFA</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Aplikasi menggunakan autentikasi Google resmi yang terhubung dengan Firebase sehingga Anda tidak perlu menghafal kata sandi terpisah dan data selalu sama di HP maupun Laptop.
            </p>
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs space-y-1">
              <p className="font-semibold text-white">Bantuan Aktivasi Akun:</p>
              <p className="text-slate-300 leading-relaxed">
                Hubungi Super Administrator atau pengurus resmi Castindo Football Academy untuk pendaftaran maupun pemulihan izin akses akun Google Anda.
              </p>
            </div>
            <button
              onClick={() => setIsHelpOpen(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-colors cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
