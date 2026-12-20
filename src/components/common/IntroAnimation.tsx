import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';

export const INTRO_VIDEO_CONFIG = {
  SRC: '/intro-video.mp4',
  CARD_REVEAL_START_SEC: 2.25,
  CARD_REVEAL_END_SEC: 4.55,
  REDUCED_MOTION_DURATION_MS: 650,
  AUTOPLAY_FALLBACK_MS: 4000,
  EXIT_TRANSITION_MS: 1050,
  // Pixel-measured normalized center inside the 1280x720 video frosted card
  CARD_CENTER_X_PCT: 54.26,
  CARD_CENTER_Y_PCT: 47.92,
} as const;

export interface IntroAnimationProps {
  onComplete: () => void;
  onExitStart?: () => void;
  isAuthLoading?: boolean;
}

export const IntroAnimation: React.FC<IntroAnimationProps> = ({
  onComplete,
  onExitStart,
  isAuthLoading = false,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onExitStartRef = useRef(onExitStart);
  onExitStartRef.current = onExitStart;

  const hasTriggeredExitRef = useRef(false);
  const hasStartedPlaybackRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const rafIdRef = useRef<number | null>(null);

  const [isExiting, setIsExiting] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [showCardLogo, setShowCardLogo] = useState(false);
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const container = viewportContainerRef.current;
    if (!container) return;

    const updateStageSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const width = Math.floor(Math.min(rect.width, (rect.height * 16) / 9));
      const height = Math.floor((width * 9) / 16);
      setStageSize((prev) =>
        prev && prev.width === width && prev.height === height ? prev : { width, height }
      );
    };

    updateStageSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateStageSize);
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateStageSize);
    return () => window.removeEventListener('resize', updateStageSize);
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const triggerExit = useCallback(() => {
    if (hasTriggeredExitRef.current) return;
    hasTriggeredExitRef.current = true;
    setIsExiting(true);
    onExitStartRef.current?.();
    scheduleTimer(() => {
      onCompleteRef.current();
    }, INTRO_VIDEO_CONFIG.EXIT_TRANSITION_MS);
  }, [scheduleTimer]);

  useEffect(() => {
    const timers = timersRef.current;

    if (prefersReducedMotion) {
      scheduleTimer(() => {
        triggerExit();
      }, INTRO_VIDEO_CONFIG.REDUCED_MOTION_DURATION_MS);

      return () => {
        timers.forEach((id) => window.clearTimeout(id));
        timersRef.current = [];
      };
    }

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.muted = true;
      const playAttempt = videoEl.play();
      if (playAttempt && typeof playAttempt.catch === 'function') {
        playAttempt.catch(() => {
          // If autoplay is blocked by browser policy, fallback timer below exits cleanly
        });
      }
    }

    // Zero-rerender 60fps DOM progress bar + threshold-only state flips for stutter-free dissolve
    const syncFrame = () => {
      const el = videoRef.current;
      if (el) {
        const t = el.currentTime;
        const vidDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 6.2;
        if (t > 0.05) {
          hasStartedPlaybackRef.current = true;
        }
        if (progressBarRef.current) {
          const pct = Math.min(100, Math.max(0, (t / vidDur) * 100));
          progressBarRef.current.style.width = `${pct}%`;
        }

        const inCardWindow =
          t >= INTRO_VIDEO_CONFIG.CARD_REVEAL_START_SEC &&
          t <= INTRO_VIDEO_CONFIG.CARD_REVEAL_END_SEC;
        setShowCardLogo((prev) => (prev === inCardWindow ? prev : inCardWindow));

        if (!hasTriggeredExitRef.current && vidDur > 4 && t >= vidDur - 1.05) {
          triggerExit();
        }
      }
      rafIdRef.current = window.requestAnimationFrame(syncFrame);
    };
    rafIdRef.current = window.requestAnimationFrame(syncFrame);

    // Safety fallback: never leave the user stuck if network/autoplay fails
    scheduleTimer(() => {
      if (!hasStartedPlaybackRef.current && !hasTriggeredExitRef.current) {
        setVideoFailed(true);
        scheduleTimer(() => {
          triggerExit();
        }, 900);
      }
    }, INTRO_VIDEO_CONFIG.AUTOPLAY_FALLBACK_MS);

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      timers.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, [prefersReducedMotion, scheduleTimer, triggerExit]);

  const showStageCardLogo = !prefersReducedMotion && !videoFailed && showCardLogo;
  const showFallbackCrest = prefersReducedMotion || videoFailed;

  const exitDurationSec = prefersReducedMotion
    ? 0.45
    : INTRO_VIDEO_CONFIG.EXIT_TRANSITION_MS / 1000;

  return (
    <motion.div
      role="status"
      aria-label="Castindo Football Academy Video Intro"
      initial={{ opacity: 1 }}
      animate={{ opacity: isExiting ? 0 : 1 }}
      transition={{
        duration: exitDurationSec,
        ease: [0.4, 0, 0.2, 1],
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden select-none bg-[#03060d] text-white will-change-[opacity] ${
        isExiting ? 'pointer-events-none' : ''
      }`}
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      {/* Ambient dark stadium glow behind portrait/tablet letterboxing */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 90% 65% at 50% 48%, #07192d 0%, #040914 55%, #020408 100%)',
        }}
      />

      {/* Responsive 16:9 Unified Stage: guarantees video & logo coordinates align identically on Phone, Tablet, Laptop & Desktop */}
      <div
        ref={viewportContainerRef}
        className="relative z-10 flex-1 w-full min-h-0 flex items-center justify-center"
      >
        {!showFallbackCrest && (
          <motion.div
            initial={false}
            animate={{
              scale: isExiting ? 1.04 : 1,
              filter: isExiting ? 'blur(6px)' : 'blur(0px)',
            }}
            transition={{
              duration: exitDurationSec,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative flex items-center justify-center will-change-transform @container"
            style={
              stageSize
                ? { width: `${stageSize.width}px`, height: `${stageSize.height}px` }
                : { width: 'min(100%, calc(100vh * 16 / 9))', aspectRatio: '16 / 9' }
            }
          >
          <video
            ref={videoRef}
            src={INTRO_VIDEO_CONFIG.SRC}
            autoPlay
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            onPlaying={() => {
              hasStartedPlaybackRef.current = true;
            }}
            onEnded={() => triggerExit()}
            onError={() => {
              setVideoFailed(true);
              scheduleTimer(() => triggerExit(), 1000);
            }}
            className="w-full h-full object-fill pointer-events-none"
          />

          {/* Synchronized Center Brand Reveal aligned to exact Frosted Card center (2.25s - 4.55s) */}
          <div
            aria-hidden={!showStageCardLogo}
            className="absolute pointer-events-none flex items-center justify-center"
            style={{
              left: `${INTRO_VIDEO_CONFIG.CARD_CENTER_X_PCT}%`,
              top: `${INTRO_VIDEO_CONFIG.CARD_CENTER_Y_PCT}%`,
              width: '66%',
              height: '62%',
              transform: 'translate(-50%, -50%)',
            }}
          >
            <motion.div
              initial={false}
              animate={{
                opacity: showStageCardLogo ? 1 : 0,
                scale: showStageCardLogo ? 1 : 0.94,
              }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center justify-center text-center w-full px-2"
            >
              <img
                src="/logo.png"
                alt="Logo Castindo Football Academy"
                loading="eager"
                decoding="sync"
                className="w-[18%] min-w-10 max-w-28 aspect-square object-contain mb-[2.5%] drop-shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
              />
              <h1 className="font-display text-[clamp(0.85rem,3.6cqw,2.5rem)] font-black uppercase tracking-[0.22em] text-white drop-shadow-[0_4px_18px_rgba(3,6,13,0.9)] leading-none">
                CASTINDO
              </h1>
              <p className="text-[clamp(0.45rem,1.25cqw,0.85rem)] font-extrabold uppercase tracking-[0.34em] text-white drop-shadow-[0_2px_12px_rgba(3,6,13,0.95)] mt-[1.2%]">
                FOOTBALL ACADEMY
              </p>
            </motion.div>
          </div>
        </motion.div>
      )}

      {/* Fallback / Reduced-Motion Crest (Centered cleanly on any device) */}
      {showFallbackCrest && (
        <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center pointer-events-none">
          <img
            src="/logo.png"
            alt="Logo Castindo Football Academy"
            loading="eager"
            decoding="sync"
            className="w-24 h-24 sm:w-28 sm:h-28 object-contain mb-4 drop-shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
          />
          <h1 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-[0.22em] text-white drop-shadow-[0_4px_18px_rgba(3,6,13,0.9)]">
            CASTINDO
          </h1>
          <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.34em] text-white drop-shadow-[0_2px_12px_rgba(3,6,13,0.95)] mt-1">
            FOOTBALL ACADEMY
          </p>
        </div>
      )}
      </div>

      {/* Subtle Bottom Vignette */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-28 z-20 pointer-events-none bg-gradient-to-t from-[#020408]/90 via-[#020408]/40 to-transparent"
      />

      {/* Top Right: Skip Intro Trigger (Safe-area responsive across phone/tablet/desktop) */}
      {!prefersReducedMotion && (
        <motion.div
          initial={false}
          animate={{ opacity: isExiting ? 0 : 1 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="absolute right-4 sm:right-6 z-30"
          style={{ top: 'max(1rem, env(safe-area-inset-top, 1rem))' }}
        >
          <button
            type="button"
            onClick={triggerExit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#09182c]/80 hover:bg-[#102A43] text-white/95 hover:text-white border border-white/20 backdrop-blur-md text-xs font-bold shadow-lg transition-colors cursor-pointer"
          >
            <span>Lewati Intro</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#F47721]" />
          </button>
        </motion.div>
      )}

      {/* Bottom Broadcast Strip: Subtle Academy Identity + Auth Status */}
      <motion.div
        initial={false}
        animate={{ opacity: isExiting ? 0 : 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="absolute inset-x-0 bottom-0 z-30 px-4 sm:px-8 flex items-end justify-between gap-4 pointer-events-none"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/isdn-logo.png"
            alt="ISDN"
            className="h-6 w-auto object-contain shrink-0"
          />
          <span className="h-5 w-px bg-white/25 shrink-0" aria-hidden="true" />
          <img
            src="/logo.png"
            alt="Castindo Football Academy"
            className="w-8 h-8 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
          />
          <div className="min-w-0">
            <p className="font-display text-xs sm:text-sm font-extrabold tracking-wider text-white uppercase truncate">
              ISDN TRAINING MONITORING · CASTINDO FOOTBALL ACADEMY
            </p>
            <p className="text-[10px] text-cyan-200/80 font-medium truncate">
              {isAuthLoading
                ? 'Menyiapkan sesi akademi...'
                : 'BEYOND THE GAME. BUILDING PERFORMANCE.'}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Slim Bottom Playback Progress Bar (Direct DOM update at 60fps) */}
      {!prefersReducedMotion && !videoFailed && (
        <motion.div
          initial={false}
          animate={{ opacity: isExiting ? 0 : 1 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1 bg-white/10 z-30 pointer-events-none"
        >
          <div
            ref={progressBarRef}
            className="h-full bg-gradient-to-r from-[#247BA0] via-cyan-300 to-[#F47721]"
            style={{ width: '0%' }}
          />
        </motion.div>
      )}
    </motion.div>
  );
};
