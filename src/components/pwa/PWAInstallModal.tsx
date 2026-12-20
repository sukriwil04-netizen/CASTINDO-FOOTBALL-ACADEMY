import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Smartphone,
  Laptop,
  Tablet,
  Share,
  MoreVertical,
  PlusSquare,
  CheckCircle2,
  Monitor,
} from 'lucide-react';
import { ClientPlatform } from '../../hooks/usePWAInstall.ts';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  platform: ClientPlatform;
  isInstallable: boolean;
  isInstalled: boolean;
  onInstallPrompt: () => Promise<boolean>;
}

type GuideTab = 'android' | 'ios' | 'windows';

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  platform,
  isInstallable,
  isInstalled,
  onInstallPrompt,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTab>(() => {
    if (platform === 'ios') return 'ios';
    if (platform === 'android') return 'android';
    return 'windows';
  });

  useEffect(() => {
    if (platform === 'ios') setActiveTab('ios');
    else if (platform === 'android') setActiveTab('android');
    else setActiveTab('windows');
  }, [platform]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-gray-200 shadow-2xl overflow-hidden text-gray-900 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-[#0F2744] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white p-1 shrink-0 flex items-center justify-center">
              <img src="/pwa-192x192.png" alt="Castindo CFA" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <h2 id="pwa-install-title" className="text-sm sm:text-base font-black leading-tight truncate">
                Instal Aplikasi Castindo CFA
              </h2>
              <p className="text-[11px] text-[#BFDBFE] truncate">
                Buka langsung dari layar utama tanpa bilah browser
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#BFDBFE] hover:text-white hover:bg-[#0F2744]/70 transition-colors cursor-pointer"
            aria-label="Tutup panduan instalasi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {isInstalled ? (
            <div className="p-3.5 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] text-[#0F2744] flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#1D4E89] shrink-0" />
              <div>
                <p className="font-bold text-xs">Aplikasi Sudah Terinstal (Mode Standalone)</p>
                <p className="text-[11px] text-[#0F2744] mt-0.5">
                  Anda sedang menggunakan Castindo Football Academy dalam mode aplikasi penuh dengan sinkronisasi Firebase real-time.
                </p>
              </div>
            </div>
          ) : (
            isInstallable && (
              <div className="p-3.5 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#0F2744] text-xs">
                    Instalasi Otomatis 1-Klik Tersedia
                  </p>
                  <p className="text-[11px] text-[#0F2744] mt-0.5">
                    Perangkat Anda mendukung pemasangan langsung ke layar utama / desktop.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const accepted = await onInstallPrompt();
                    if (accepted) onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#0F2744] text-white font-bold text-xs shadow-sm transition-colors shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Instal Sekarang</span>
                </button>
              </div>
            )
          )}

          {/* Device Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 rounded-xl border border-gray-200">
            <button
              type="button"
              onClick={() => setActiveTab('android')}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'android'
                  ? 'bg-white text-[#0F2744] shadow-xs border border-[#C7D8EC]'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>Android</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ios')}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'ios'
                  ? 'bg-white text-[#0F2744] shadow-xs border border-[#C7D8EC]'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Tablet className="w-3.5 h-3.5 shrink-0" />
              <span>iOS / iPad</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('windows')}
              className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'windows'
                  ? 'bg-white text-[#0F2744] shadow-xs border border-[#C7D8EC]'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Laptop className="w-3.5 h-3.5 shrink-0" />
              <span>Windows / PC</span>
            </button>
          </div>

          {/* Platform Step-by-Step Guides */}
          {activeTab === 'android' && (
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-gray-900 text-xs sm:text-sm">
                  Panduan Instalasi Android (Google Chrome)
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-[#EEF4FB] text-[#0F2744] text-[10px] font-bold">
                  HP & Tablet
                </span>
              </div>
              <ol className="space-y-2.5 text-gray-700 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Buka alamat aplikasi ini menggunakan browser <strong>Google Chrome</strong> di HP atau Tablet Android.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Ketuk tombol <strong>Instal Aplikasi</strong> di header, atau ketuk ikon menu titik tiga{' '}
                    <MoreVertical className="w-3.5 h-3.5 inline text-gray-800" /> di pojok kanan atas Chrome.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Pilih <strong>Instal aplikasi</strong> (atau <em>Tambahkan ke layar utama / Add to Home screen</em>), lalu ketuk <strong>Instal</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    4
                  </span>
                  <span>
                    Ikon <strong>Castindo CFA</strong> akan muncul di layar utama dan terbuka dalam mode layar penuh tanpa bilah browser.
                  </span>
                </li>
              </ol>
            </div>
          )}

          {activeTab === 'ios' && (
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-gray-900 text-xs sm:text-sm">
                  Panduan Instalasi iPhone & iPad (Safari)
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                  iOS & iPadOS
                </span>
              </div>
              <ol className="space-y-2.5 text-gray-700 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Pastikan Anda membuka link aplikasi ini menggunakan browser bawaan <strong>Safari</strong> (bukan browser dalam WhatsApp/Instagram).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Ketuk ikon <strong>Bagikan / Share</strong>{' '}
                    <Share className="w-3.5 h-3.5 inline text-blue-600" /> di bilah navigasi Safari (bagian bawah di iPhone, bagian kanan atas di iPad).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih{' '}
                    <PlusSquare className="w-3.5 h-3.5 inline text-gray-800" />{' '}
                    <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    4
                  </span>
                  <span>
                    Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas. Aplikasi Castindo CFA siap dibuka dari Home Screen seperti aplikasi native.
                  </span>
                </li>
              </ol>
            </div>
          )}

          {activeTab === 'windows' && (
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-gray-900 text-xs sm:text-sm">
                  Panduan Windows 10/11, Laptop & PC
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-bold">
                  Chrome / Edge
                </span>
              </div>
              <ol className="space-y-2.5 text-gray-700 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Buka aplikasi menggunakan <strong>Microsoft Edge</strong> atau <strong>Google Chrome</strong> di Windows 10/11, Mac, atau Linux.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Klik tombol <strong>Instal Aplikasi</strong> di pojok kanan bilah alamat browser{' '}
                    <Monitor className="w-3.5 h-3.5 inline text-[#1D4E89]" />, atau klik menu <strong>⋮ / ⋯</strong> → <strong>Aplikasi (Apps)</strong> → <strong>Instal situs ini sebagai aplikasi</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1D4E89] text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Klik <strong>Instal</strong>. Aplikasi akan terbuka di jendela desktop terpisah, masuk ke Start Menu Windows, dan bisa disematkan ke Taskbar.
                  </span>
                </li>
              </ol>
            </div>
          )}

          <p className="text-[11px] text-gray-500 leading-relaxed">
            Seluruh data akun Admin, Pelatih, dan Orang Tua tetap tersinkronisasi secara real-time melalui Firebase Firestore di semua perangkat yang terinstal.
          </p>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-gray-50 border-t border-gray-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold text-xs transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
