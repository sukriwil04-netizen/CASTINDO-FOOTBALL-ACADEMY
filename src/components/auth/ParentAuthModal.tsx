import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  AlertCircle,
  LogIn,
  UserPlus,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useData } from '../../context/DataContext.tsx';
import { formatUserErrorMessage } from '../../utils/errorFormatter.ts';

interface ParentAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const ParentAuthModal: React.FC<ParentAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { loginWithGoogle } = useAuth();
  const { registerParentUser } = useData();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Register form state (optional profile metadata before Google popup)
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regRelationship, setRegRelationship] = useState('Ayah');
  const [regInviteCode, setRegInviteCode] = useState('');

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await loginWithGoogle({ preferredRole: 'parent' });
      setSuccessMsg('Berhasil masuk dengan akun Google ke portal orang tua.');
      if (onSuccess) onSuccess();
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(
        formatUserErrorMessage(err, 'Gagal masuk akun orang tua via Google.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim()) {
      setErrorMsg('Nama lengkap orang tua / wali wajib diisi.');
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await registerParentUser({
        name: regName.trim(),
        phone: regPhone.trim(),
        relationship: regRelationship,
        inviteCode: regInviteCode.trim() || undefined,
      });

      setSuccessMsg(
        result.linkedPlayerId
          ? 'Pendaftaran berhasil dan permintaan tautan anak dikirim!'
          : 'Pendaftaran akun orang tua berhasil! Anda kini dapat menautkan data atlet anak.'
      );

      if (onSuccess) onSuccess();
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err: any) {
      setErrorMsg(
        formatUserErrorMessage(err, 'Gagal mendaftar akun orang tua via Google.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#0F2744] text-white border-b border-[#1C3D63]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1D4E89] flex items-center justify-center text-white font-bold">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">Portal Orang Tua & Wali Murid</h3>
              <p className="text-[11px] text-[#BFDBFE]">Castindo Football Academy • Firebase Sync</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#BFDBFE] hover:text-white hover:bg-[#0F2744]/80 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-2 p-1.5 bg-gray-100 gap-1 border-b border-gray-200 text-xs">
          <button
            type="button"
            onClick={() => { setMode('login'); setErrorMsg(null); setSuccessMsg(null); }}
            className={`py-2 px-3 font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              mode === 'login'
                ? 'bg-white text-[#0F2744] shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Masuk Akun</span>
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setErrorMsg(null); setSuccessMsg(null); }}
            className={`py-2 px-3 font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              mode === 'register'
                ? 'bg-white text-[#0F2744] shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Daftar Akun Baru</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-4">
          {successMsg && (
            <div className="p-3 bg-[#EEF4FB] border border-[#C7D8EC] rounded-xl flex items-center gap-2 text-xs font-semibold text-[#0F2744]">
              <CheckCircle2 className="w-4 h-4 text-[#1D4E89] shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'login' ? (
            <div className="space-y-4 text-xs">
              <p className="text-gray-600 leading-relaxed">
                Masuk dengan akun Google Anda agar data perkembangan dan absensi ananda tersinkronisasi real-time antar HP dan laptop.
              </p>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isSubmitting}
                className="w-full py-3 bg-[#1D4E89] hover:bg-[#1D4E89] text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-xs disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                <span>{isSubmitting ? 'Menghubungkan Google...' : 'Masuk dengan Google (Wali Murid)'}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Nama Lengkap Orang Tua / Wali *</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Contoh: Ibu Ratna Dewi"
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Hubungan</label>
                  <select
                    value={regRelationship}
                    onChange={(e) => setRegRelationship(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden bg-white"
                  >
                    <option value="Ayah">Ayah</option>
                    <option value="Ibu">Ibu</option>
                    <option value="Wali">Wali Murid</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Nomor WhatsApp</label>
                  <input
                    type="text"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="081234567890"
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Kode Undangan Anak dari Akademi (Opsional)
                </label>
                <input
                  type="text"
                  value={regInviteCode}
                  onChange={(e) => setRegInviteCode(e.target.value)}
                  placeholder="Contoh: INV-CFA-2026-..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl font-mono uppercase focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                />
                <span className="text-[10px] text-gray-400 mt-0.5 block">
                  Jika belum memiliki kode undangan, Anda dapat menautkan anak nanti melalui dashboard.
                </span>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 bg-[#1D4E89] hover:bg-[#1D4E89] text-white rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs disabled:opacity-50 mt-3"
              >
                <UserPlus className="w-4 h-4" />
                <span>{isSubmitting ? 'Menghubungkan Google...' : 'Daftar Akun Orang Tua via Google'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
