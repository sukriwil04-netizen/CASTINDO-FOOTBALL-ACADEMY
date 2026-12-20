import React, { useState, useEffect } from 'react';
import {
  Activity,
  ChevronRight,
  Shield,
  ArrowRight,
  Lock,
  CheckCircle2,
  Calendar,
  TrendingUp,
  Users,
  ArrowLeft,
  LogIn,
  UserPlus,
  HeartPulse,
  ClipboardCheck,
  Dumbbell,
} from 'lucide-react';
import { calculateAgeGroup } from '../../utils/ageGroup.ts';
import { PWAInstallButton } from '../../components/pwa/PWAInstallButton.tsx';
import {
  ResolvedLandingMedia,
  DEFAULT_LANDING_MEDIA,
  fetchLandingMediaConfig,
  getInitialLandingMedia,
  subscribeLandingMediaUpdates,
} from '../../services/landingMedia.ts';
import { PHOTO_POSITION_CLASS_MAP } from '../../utils/imageUtils.ts';

interface LandingPageViewProps {
  onGoToLogin: (initialRole?: 'parent' | 'coach' | 'admin') => void;
  onGoToRegister: () => void;
  onOpenPrivacyTerms: () => void;
  isPreviewMode?: boolean;
  onExitPreview?: () => void;
}

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  onGoToLogin,
  onGoToRegister,
  onOpenPrivacyTerms,
  isPreviewMode = false,
  onExitPreview,
}) => {
  const [calcDate, setCalcDate] = useState('2016-05-12');
  const calcResult = calculateAgeGroup(calcDate);
  const [selectedPillar, setSelectedPillar] = useState<'teknik' | 'taktik' | 'fisik'>('teknik');
  const [media, setMedia] = useState<ResolvedLandingMedia>(() => getInitialLandingMedia());

  useEffect(() => {
    let isMounted = true;
    fetchLandingMediaConfig().then((resolved) => {
      if (isMounted) setMedia(resolved);
    });
    const unsubscribe = subscribeLandingMediaUpdates((updated) => {
      if (isMounted) setMedia(updated);
    });
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const pillarDescriptions: Record<'teknik' | 'taktik' | 'fisik', { title: string; detail: string }> = {
    teknik: {
      title: 'Selasa & Kamis, 16:00 WIB',
      detail: 'Ball Mastery, First Touch & Teknik Dasar — Tim A & Tim B',
    },
    taktik: {
      title: 'Jumat & Akhir Pekan',
      detail: 'Permainan Terarah 7v7, Transisi & Pengambilan Keputusan',
    },
    fisik: {
      title: 'Evaluasi Berkala LTAD',
      detail: 'Protokol Sprint, Kelincahan, Beban Session-RPE & Pemulihan',
    },
  };

  return (
    <div className="min-h-screen bg-[#F5F8FA] text-[#0F2744] flex flex-col font-sans selection:bg-[#159A88] selection:text-white">
      {/* Admin Preview Top Strip */}
      {isPreviewMode && onExitPreview && (
        <div className="bg-[#0B2239] text-white px-4 py-2.5 border-b border-white/10">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Shield className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span>Mode Pratinjau Halaman Awal (Administrator)</span>
            </div>
            <button
              type="button"
              onClick={onExitPreview}
              className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Portal</span>
            </button>
          </div>
        </div>
      )}

      {/* 1. CLEAN WHITE TOP NAVIGATION BAR (Matches Reference Layout) */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Transparent ISDN Logo + Vertical Hairline + Castindo Academy Logo & Name */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <img
              src="/isdn-logo-light.png"
              alt="ISDN"
              className="h-5 sm:h-8 w-auto object-contain shrink-0"
            />
            <span className="h-6 sm:h-7 w-px bg-[#D9E2EC] shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <img
                src="/logo.png"
                alt="Castindo Football Academy"
                className="w-7 h-7 sm:w-9 sm:h-9 object-contain shrink-0"
              />
              <div className="min-w-0 hidden xs:block sm:block">
                <span className="font-display font-extrabold tracking-tight text-[11px] sm:text-base text-[#0F2744] whitespace-nowrap block leading-tight truncate uppercase">
                  ISDN TRAINING MONITORING
                </span>
                <span className="text-[9px] sm:text-[11px] font-medium text-[#64748B] whitespace-nowrap block leading-tight truncate">
                  CASTINDO FOOTBALL ACADEMY
                </span>
              </div>
            </div>
          </div>

          {/* Zone 2: Center Clean Text Nav Links */}
          <nav className="hidden lg:flex items-center gap-8 text-sm font-medium text-[#1E3A5F]">
            <button
              type="button"
              onClick={() => scrollToSection('beranda')}
              className="hover:text-[#0F2744] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('fitur')}
              className="hover:text-[#0F2744] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Fitur
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('kalkulator')}
              className="hover:text-[#0F2744] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Kelompok Umur
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('tentang')}
              className="hover:text-[#0F2744] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Tentang
            </button>
          </nav>

          {/* Zone 3: Right Actions (Teal Install, Outlined Login, Solid Navy Daftar) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="navbar" />

            <button
              type="button"
              onClick={() => onGoToLogin('parent')}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold rounded-xl border-[1.5px] border-[#0F2744] bg-white hover:bg-[#F1F5F9] text-[#0F2744] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Login</span>
            </button>

            <button
              type="button"
              onClick={onGoToRegister}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-[#0F2744] hover:bg-[#16365D] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>Daftar</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. OCEAN NAVY-TO-TEAL ATMOSPHERIC HERO (Matches Reference Layout) */}
      <section
        id="beranda"
        aria-label="Beranda Utama ISDN TRAINING MONITORING"
        className="relative overflow-hidden bg-[#0B2239] text-white"
      >
        {/* Replaceable Hero Background Photo (Managed from Admin Settings -> Media Landing) */}
        <img
          src={media.values.heroPhoto}
          alt="Atlet muda Castindo Football Academy berlatih di lapangan"
          referrerPolicy="no-referrer"
          onError={(e) => {
            const img = e.currentTarget;
            if (img.src !== DEFAULT_LANDING_MEDIA.heroPhoto) {
              img.src = DEFAULT_LANDING_MEDIA.heroPhoto;
            }
          }}
          className={`absolute inset-0 w-full h-full object-cover opacity-50 ${PHOTO_POSITION_CLASS_MAP[media.positions.heroPhoto]}`}
        />
        {/* Deep Ocean Navy-to-Teal Atmospheric Scrim keeping hero photo visible & text crisp */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#0B2239]/88 via-[#0F3554]/78 to-[#175B6C]/74 pointer-events-none"
        />

        {/* Subtle Large Translucent Decorative Spheres matching reference layout */}
        <div
          aria-hidden="true"
          className="absolute -bottom-36 -left-24 w-[420px] h-[420px] rounded-full bg-white/[0.045] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -top-28 -right-16 w-[480px] h-[480px] rounded-full bg-white/[0.045] pointer-events-none"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: High-Impact Headline, Subtitle, Login & Daftar */}
            <div className="lg:col-span-6 space-y-6">
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-black tracking-tight text-white leading-[1.08] text-balance">
                Pantau Prestasi, Jaga Perkembangan Atlet Muda
              </h1>

              <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-xl font-normal">
                ISDN TRAINING MONITORING — Castindo Football Academy membantu pelatih, wali murid, dan pengurus memantau jadwal latihan, beban fisik, dan perkembangan atlet dalam satu tempat.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onGoToLogin('parent')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-[#F1F5F9] text-[#0F2744] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>Login</span>
                </button>

                <button
                  type="button"
                  onClick={onGoToRegister}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>Daftar</span>
                </button>

                <button
                  type="button"
                  onClick={() => onGoToLogin('coach')}
                  className="text-xs sm:text-sm font-semibold text-white/80 hover:text-white underline underline-offset-4 ml-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Portal Pelatih &amp; Admin
                </button>
              </div>
            </div>

            {/* Right Column: Translucent Glass 3-Row Monitoring Summary Panel */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl bg-white/[0.06] border border-white/15 p-5 sm:p-6 backdrop-blur-sm space-y-3.5">
                {/* Row 1: Wellness & Beban Session-RPE */}
                <div className="rounded-2xl bg-white/[0.08] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0 text-white">
                        <HeartPulse className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          Wellness &amp; Kebugaran Atlet
                        </p>
                        <p className="text-xs text-white/75 truncate">
                          Pemantauan Session-RPE &amp; pemulihan latihan
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-white/90 cfa-tabular shrink-0">
                      RPE 1–10
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full w-4/5 rounded-full bg-[#38BDF8]/70" />
                  </div>
                </div>

                {/* Row 2: Beban Latihan & Tes Motorik */}
                <div className="rounded-2xl bg-white/[0.08] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0 text-white">
                        <Dumbbell className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          Beban Latihan &amp; Tes Fisik
                        </p>
                        <p className="text-xs text-white/75 truncate">
                          7+ protokol sprint, kelincahan &amp; evaluasi 7v7
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-white/90 cfa-tabular shrink-0">
                      U-7 – U-16
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full w-[86%] rounded-full bg-[#2DD4BF]/70" />
                  </div>
                </div>

                {/* Row 3: Kehadiran & Pengingat Jadwal */}
                <div className="rounded-2xl bg-white/[0.08] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0 text-white">
                        <ClipboardCheck className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          Kehadiran &amp; Jadwal Latihan
                        </p>
                        <p className="text-xs text-white/75 truncate">
                          Pengingat latihan hari ini terhubung ke Portal Wali
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-white/90 cfa-tabular shrink-0">
                      3x / Mgg
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full w-[92%] rounded-full bg-white/60" />
                  </div>
                </div>
              </div>

              <p className="text-center text-xs text-white/70 mt-3.5 font-medium">
                Sinkronisasi real-time · Portal Pelatih, Wali Murid &amp; Administrator
              </p>
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-10">
        {/* 3. CURRICULUM PILLARS & NEXT AGENDA */}
        <section id="fitur" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#159A88]">
              Kurikulum Pembinaan
            </p>

            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F2744] leading-tight">
              Ritme pembinaan tepat untuk setiap fase usia.
            </h2>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedPillar('teknik')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  selectedPillar === 'teknik'
                    ? 'bg-[#0F2744] text-white border-[#0F2744]'
                    : 'bg-white text-[#0F2744] border-[#DCE4EE] hover:bg-[#EEF4FB]'
                }`}
              >
                <Activity className="w-3.5 h-3.5 text-[#159A88]" />
                <span>Teknik</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPillar('taktik')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  selectedPillar === 'taktik'
                    ? 'bg-[#0F2744] text-white border-[#0F2744]'
                    : 'bg-white text-[#0F2744] border-[#DCE4EE] hover:bg-[#EEF4FB]'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>Taktik 7v7</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPillar('fisik')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  selectedPillar === 'fisik'
                    ? 'bg-[#0F2744] text-white border-[#0F2744]'
                    : 'bg-white text-[#0F2744] border-[#DCE4EE] hover:bg-[#EEF4FB]'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>Fisik &amp; LTAD</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white border border-[#DCE4EE] p-5 sm:p-6 flex items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#159A88]">
                  <Calendar className="w-4 h-4 shrink-0" />
                  <span>Agenda Latihan</span>
                </div>
                <p className="font-display text-lg sm:text-xl font-extrabold text-[#0F2744] leading-snug">
                  {pillarDescriptions[selectedPillar].title}
                </p>
                <p className="text-xs text-[#475D78] truncate">
                  {pillarDescriptions[selectedPillar].detail}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onGoToLogin('parent')}
                className="w-11 h-11 rounded-xl bg-[#0F2744] hover:bg-[#1D4E89] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                aria-label="Masuk untuk melihat jadwal lengkap"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </section>

        {/* 4. TWO PHOTOGRAPHIC FEATURE CARDS */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="relative overflow-hidden rounded-3xl aspect-[16/10] sm:aspect-[4/3] bg-[#0B2239] border border-[#DCE4EE] group">
            <img
              src={media.values.programTrainPhoto}
              alt="Sesi latihan teknik dan koordinasi Castindo Football Academy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (img.src !== DEFAULT_LANDING_MEDIA.programTrainPhoto) {
                  img.src = DEFAULT_LANDING_MEDIA.programTrainPhoto;
                }
              }}
              className={`absolute inset-0 w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[media.positions.programTrainPhoto]} transition-transform duration-500 group-hover:scale-[1.03]`}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239]/85 via-[#0B2239]/40 to-transparent pointer-events-none" />

            <div className="relative z-10 h-full p-6 sm:p-8 flex flex-col justify-between">
              <div className="max-w-xs space-y-2.5">
                <div className="w-7 h-1 rounded-full bg-[#38BDF8]" />
                <h3 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-white leading-[1.12]">
                  Latih teknik sesuai fase usia.
                </h3>
                <p className="text-xs text-white/85 leading-relaxed">
                  Kurikulum berjenjang dari U-7 hingga U-16 dengan evaluasi 7v7 terukur.
                </p>
              </div>

              <button
                type="button"
                onClick={() => scrollToSection('kalkulator')}
                className="w-10 h-10 rounded-xl bg-white hover:bg-[#EEF4FB] text-[#0F2744] flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Buka kalkulator kelompok umur"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl aspect-[16/10] sm:aspect-[4/3] bg-[#0B2239] border border-[#DCE4EE] group">
            <img
              src={media.values.programRecoveryPhoto}
              alt="Pemulihan fisik dan pencegahan kelelahan atlet muda"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (img.src !== DEFAULT_LANDING_MEDIA.programRecoveryPhoto) {
                  img.src = DEFAULT_LANDING_MEDIA.programRecoveryPhoto;
                }
              }}
              className={`absolute inset-0 w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[media.positions.programRecoveryPhoto]} transition-transform duration-500 group-hover:scale-[1.03]`}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239]/85 via-[#0B2239]/40 to-transparent pointer-events-none" />

            <div className="relative z-10 h-full p-6 sm:p-8 flex flex-col justify-between">
              <div className="max-w-xs space-y-2.5">
                <div className="w-7 h-1 rounded-full bg-[#159A88]" />
                <h3 className="font-display text-2xl sm:text-[1.75rem] font-extrabold text-white leading-[1.12]">
                  Pulih optimal agar terus melaju.
                </h3>
                <p className="text-xs text-white/85 leading-relaxed">
                  Pemantauan Session-RPE dan rasio kebugaran menjaga atlet bebas kelelahan berlebih.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onGoToLogin('parent')}
                className="w-10 h-10 rounded-xl bg-white hover:bg-[#EEF4FB] text-[#0F2744] flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Masuk ke portal pemantauan orang tua"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* 5. ECOSYSTEM PORTAL CARD + LTAD PATHWAY CARD */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 rounded-3xl bg-gradient-to-br from-[#0B2239] to-[#13425B] text-white p-6 sm:p-8 border border-[#1C3D63]">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center h-full">
              <div className="sm:col-span-7 space-y-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7DD3FC]">
                  Ekosistem Akademi
                </p>

                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-[1.12]">
                  Pilih jalur pembinaan terbaik.
                </h3>

                <div className="divide-y divide-white/15 pt-1">
                  <button
                    type="button"
                    onClick={() => onGoToLogin('parent')}
                    className="w-full py-3.5 flex items-center justify-between text-left group cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-sm font-semibold text-white group-hover:text-[#7DD3FC] transition-colors">
                      <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                      <span>Portal Orang Tua &amp; Pengingat Latihan</span>
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#7DD3FC] group-hover:translate-x-1 transition-transform" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onGoToLogin('coach')}
                    className="w-full py-3.5 flex items-center justify-between text-left group cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-sm font-semibold text-white group-hover:text-[#7DD3FC] transition-colors">
                      <Activity className="w-4 h-4 text-[#7DD3FC] shrink-0" />
                      <span>Portal Pelatih &amp; Coach Board</span>
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#7DD3FC] group-hover:translate-x-1 transition-transform" />
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('kalkulator')}
                    className="w-full py-3.5 flex items-center justify-between text-left group cursor-pointer"
                  >
                    <span className="flex items-center gap-3 text-sm font-semibold text-white group-hover:text-[#7DD3FC] transition-colors">
                      <Calendar className="w-4 h-4 text-[#7DD3FC] shrink-0" />
                      <span>Simulasi Kelompok Umur &amp; Tim</span>
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#7DD3FC] group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              </div>

              <div className="sm:col-span-5 relative rounded-2xl overflow-hidden aspect-[4/3] sm:aspect-[3/4] bg-[#07182B]">
                <img
                  src={media.values.eventsShowcasePhoto}
                  alt="Aksi lapangan dan bola latihan Castindo Football Academy"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src !== DEFAULT_LANDING_MEDIA.eventsShowcasePhoto) {
                      img.src = DEFAULT_LANDING_MEDIA.eventsShowcasePhoto;
                    }
                  }}
                  className={`w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[media.positions.eventsShowcasePhoto]}`}
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-3xl bg-white border border-[#DCE4EE] p-6 sm:p-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[#475D78]">
                <span className="font-bold text-[#0F2744]">Standar Pengukuran</span>
                <span>U-7 — U-16</span>
              </div>

              <div>
                <p className="font-display text-4xl font-extrabold text-[#0F2744] cfa-tabular">
                  7+ Protokol
                </p>
                <p className="text-xs sm:text-sm text-[#475D78] mt-1">
                  Sprint 10m/20m, Illinois Agility, Broad Jump, Yo-Yo Test &amp; Session-RPE
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <svg
                viewBox="0 0 320 96"
                className="w-full h-24 overflow-visible"
                role="img"
                aria-label="Kurva jenjang perkembangan atlet U-7 hingga U-16"
              >
                <defs>
                  <linearGradient id="cfaPathwayFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#159A88" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#159A88" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path
                  d="M 8 78 C 44 74, 58 62, 86 64 C 114 66, 134 52, 162 50 C 190 48, 214 34, 244 36 C 268 38, 286 20, 308 16 L 308 92 L 8 92 Z"
                  fill="url(#cfaPathwayFill)"
                />
                <path
                  d="M 8 78 C 44 74, 58 62, 86 64 C 114 66, 134 52, 162 50 C 190 48, 214 34, 244 36 C 268 38, 286 20, 308 16"
                  fill="none"
                  stroke="#159A88"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle cx="308" cy="16" r="5" fill="#FFFFFF" stroke="#0F2744" strokeWidth="3" />
              </svg>
              <div className="flex items-center justify-between text-[10px] font-bold text-[#475D78] uppercase tracking-wider px-1">
                <span>U-7 Dasar</span>
                <span>U-10 Pengembangan</span>
                <span>U-14 / U-16 Kompetisi</span>
              </div>
            </div>
          </div>
        </section>

        {/* 6. INTERACTIVE AGE GROUP & PATHWAY CALCULATOR */}
        <section id="kalkulator">
          <div className="bg-white rounded-3xl border border-[#DCE4EE] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row items-start md:items-end justify-between gap-5 pb-5 border-b border-[#DCE4EE]">
              <div className="space-y-1 max-w-2xl">
                <span className="text-[11px] font-bold text-[#159A88] uppercase tracking-[0.14em] block">
                  Simulasi Penempatan Otomatis
                </span>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744]">
                  Kalkulator Kelompok Umur &amp; Format Sepak Bola
                </h3>
                <p className="text-xs sm:text-sm text-[#475D78]">
                  Cek kelompok umur, ukuran bola, dan tim awal berdasarkan tanggal lahir atlet.
                </p>
              </div>

              <div className="w-full md:w-auto shrink-0">
                <label className="text-xs font-bold text-[#0F2744] flex items-center gap-1.5 mb-2">
                  <Calendar className="w-3.5 h-3.5 text-[#159A88]" />
                  <span>Tanggal Lahir Atlet:</span>
                </label>
                <input
                  type="date"
                  value={calcDate}
                  onChange={(e) => setCalcDate(e.target.value)}
                  className="w-full md:w-56 px-4 py-2.5 bg-[#F5F8FA] border border-[#DCE4EE] rounded-xl text-sm text-[#0F2744] font-mono font-bold focus:outline-hidden focus:ring-2 focus:ring-[#159A88]"
                />
              </div>
            </div>

            {calcResult && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 sm:p-5 rounded-2xl bg-[#EEF6FA] border border-[#CDE1EE]">
                  <span className="text-[11px] text-[#1D4E89] font-bold uppercase tracking-wider block">
                    Kelompok Umur
                  </span>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] mt-1 cfa-tabular">
                    {calcResult.ageGroupCode}
                  </p>
                  <p className="text-xs text-[#475D78] mt-1">{calcResult.ageGroupLabel}</p>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-[#F5F8FA] border border-[#DCE4EE]">
                  <span className="text-[11px] text-[#475D78] font-bold uppercase tracking-wider block">
                    Fase Perkembangan
                  </span>
                  <p className="font-display text-base font-extrabold text-[#0F2744] mt-1.5 leading-snug">
                    {calcResult.developmentStage}
                  </p>
                  <p className="text-xs text-[#475D78] mt-1 cfa-tabular">
                    Usia: {calcResult.exactAgeYears} thn {calcResult.exactAgeMonths} bln
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-[#F5F8FA] border border-[#DCE4EE]">
                  <span className="text-[11px] text-[#475D78] font-bold uppercase tracking-wider block">
                    Format Rekomendasi
                  </span>
                  <p className="font-display text-xl font-extrabold text-[#0F2744] mt-1.5">
                    {calcResult.recommendedFormat}
                  </p>
                  <p className="text-xs text-[#475D78] mt-1 cfa-tabular">
                    Ukuran Bola: No. {calcResult.recommendedBallSize}
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-[#EEF9F6] border border-[#CBEBE3]">
                  <span className="text-[11px] text-[#107E6F] font-bold uppercase tracking-wider block">
                    Penempatan Tim Awal
                  </span>
                  <p className="font-display text-lg font-extrabold text-[#0F2744] mt-1.5">
                    {calcResult.recommendedTeamName}
                  </p>
                  <p className="text-xs text-[#475D78] mt-1">Otomatis saat pendaftaran</p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 7. PHILOSOPHY & PRIVACY */}
        <section id="tentang">
          <div className="rounded-3xl bg-white border border-[#DCE4EE] p-4 sm:p-6 flex flex-col md:flex-row items-center gap-6">
            <div className="relative w-full md:w-64 h-48 md:h-44 rounded-2xl overflow-hidden shrink-0 bg-[#0B2239]">
              <img
                src={media.values.quoteFeaturePhoto}
                alt="Pelatih dan atlet Castindo Football Academy di lapangan"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.src !== DEFAULT_LANDING_MEDIA.quoteFeaturePhoto) {
                    img.src = DEFAULT_LANDING_MEDIA.quoteFeaturePhoto;
                  }
                }}
                className={`w-full h-full object-cover ${PHOTO_POSITION_CLASS_MAP[media.positions.quoteFeaturePhoto]}`}
              />
            </div>

            <div className="flex-1 flex flex-col sm:flex-row items-start justify-between gap-5 px-1 sm:px-2">
              <div className="flex items-start gap-3 max-w-2xl">
                <span
                  className="font-display text-4xl font-black leading-none text-[#159A88] select-none shrink-0"
                  aria-hidden="true"
                >
                  “
                </span>
                <div className="space-y-2.5">
                  <p className="text-base sm:text-lg font-semibold text-[#0F2744] leading-snug">
                    Kombinasi pembinaan teknik, pencatatan beban latihan yang aman, dan transparansi laporan memberi kepastian nyata bagi orang tua maupun pelatih.
                  </p>
                  <p className="text-xs font-bold text-[#475D78]">
                    — Tim Kepelatihan Castindo Football Academy
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  onClick={onOpenPrivacyTerms}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4E89] hover:text-[#0F2744] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Privasi &amp; Ketentuan Data</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 8. CLEAN EDITORIAL FOOTER (Transparent ISDN Logo without dark box) */}
      <footer className="mt-auto bg-white border-t border-[#E2E8F0] py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/isdn-logo-light.png"
              alt="ISDN"
              className="h-6 w-auto object-contain shrink-0"
            />
            <span className="h-5 w-px bg-[#D9E2EC] shrink-0" aria-hidden="true" />
            <img src="/logo.png" alt="CFA" className="w-7 h-7 object-contain shrink-0" />
            <div className="min-w-0">
              <span className="font-display font-extrabold text-xs sm:text-sm text-[#0F2744] block leading-tight uppercase">
                ISDN TRAINING MONITORING
              </span>
              <span className="text-[10px] font-medium text-[#64748B] block leading-tight">
                CASTINDO FOOTBALL ACADEMY
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#475D78]">
            <button
              type="button"
              onClick={() => scrollToSection('fitur')}
              className="hover:text-[#0F2744] transition-colors cursor-pointer"
            >
              Fitur
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('kalkulator')}
              className="hover:text-[#0F2744] transition-colors cursor-pointer"
            >
              Kelompok Umur
            </button>
            <button
              type="button"
              onClick={onOpenPrivacyTerms}
              className="hover:text-[#0F2744] transition-colors cursor-pointer"
            >
              Kebijakan Privasi
            </button>
            <button
              type="button"
              onClick={() => onGoToLogin('coach')}
              className="hover:text-[#0F2744] transition-colors cursor-pointer"
            >
              Pelatih
            </button>
            <button
              type="button"
              onClick={() => onGoToLogin('admin')}
              className="hover:text-[#0F2744] transition-colors inline-flex items-center gap-1 font-bold text-[#1D4E89] cursor-pointer"
            >
              <Shield className="w-3 h-3" />
              <span>Admin</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToRegister}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0F2744] hover:bg-[#16365D] text-white font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Daftar Akun</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
