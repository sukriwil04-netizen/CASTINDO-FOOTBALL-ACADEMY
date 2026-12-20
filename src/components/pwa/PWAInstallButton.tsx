import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle2, HelpCircle } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall.ts';
import { PWAInstallModal } from './PWAInstallModal.tsx';

interface PWAInstallButtonProps {
  variant?: 'header' | 'landing' | 'navbar' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, platform, install } = usePWAInstall();
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const handleAction = async () => {
    if (isInstallable && !isIOS) {
      const accepted = await install();
      if (!accepted) {
        setIsGuideOpen(true);
      }
      return;
    }
    setIsGuideOpen(true);
  };

  // Hide compact floating/header prompts when already launched inside installed standalone mode
  if (isInstalled && variant !== 'card') {
    return null;
  }

  if (variant === 'navbar') {
    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#159A88] hover:bg-[#107E6F] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Instal ISDN TRAINING MONITORING ke HP atau Laptop"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Install</span>
        </button>

        <PWAInstallModal
          isOpen={isGuideOpen}
          onClose={() => setIsGuideOpen(false)}
          platform={platform}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          onInstallPrompt={install}
        />
      </>
    );
  }

  if (variant === 'card') {
    return (
      <>
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0F2744] p-1.5 shrink-0 flex items-center justify-center border border-[#1D4E89]">
                <img src="/pwa-192x192.png" alt="Castindo CFA" className="w-full h-full object-contain" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-gray-900 flex flex-wrap items-center gap-2">
                  <span>Aplikasi Castindo CFA (PWA)</span>
                  {isInstalled ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF4FB] text-[#0F2744] text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" />
                      Mode Standalone Aktif
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Dapat Diinstal
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-gray-600 mt-0.5 leading-relaxed">
                  Instal Castindo Football Academy ke layar utama HP Android, iPhone/iPad, atau desktop Windows 10/11 agar dapat dibuka cepat tanpa bilah browser.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isInstalled && isInstallable && (
                <button
                  type="button"
                  onClick={install}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D4E89] hover:bg-[#0F2744] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Instal Sekarang</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsGuideOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold border border-gray-300 transition-colors cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>Panduan Android / iOS / Windows</span>
              </button>
            </div>
          </div>
        </div>

        <PWAInstallModal
          isOpen={isGuideOpen}
          onClose={() => setIsGuideOpen(false)}
          platform={platform}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          onInstallPrompt={install}
        />
      </>
    );
  }

  if (variant === 'landing') {
    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-[#0F2744]/80 hover:bg-[#15365E] text-[#DCE8F8] font-semibold text-sm border border-[#1D4E89]/70 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          title="Instal aplikasi ke HP Android, iPhone/iPad, atau Laptop Windows"
        >
          <Download className="w-4 h-4 text-[#93C5FD]" />
          <span>{isInstallable ? 'Instal Aplikasi (PWA)' : 'Cara Instal di HP / PC'}</span>
        </button>

        <PWAInstallModal
          isOpen={isGuideOpen}
          onClose={() => setIsGuideOpen(false)}
          platform={platform}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          onInstallPrompt={install}
        />
      </>
    );
  }

  // Header compact button
  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        className={`inline-flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
          isInstallable
            ? 'bg-[#1D4E89] hover:bg-[#0F2744] text-white border-[#1D4E89] shadow-xs'
            : 'bg-[#EEF4FB] hover:bg-[#EEF4FB] text-[#0F2744] border-[#C7D8EC]'
        }`}
        title="Instal Castindo CFA sebagai aplikasi di perangkat Anda"
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0 text-[#1D4E89]" />
        )}
        <span className="hidden md:inline">{isInstallable ? 'Instal App' : 'Panduan Instal'}</span>
      </button>

      <PWAInstallModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        platform={platform}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        onInstallPrompt={install}
      />
    </>
  );
};
