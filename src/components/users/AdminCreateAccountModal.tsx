import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  Shield,
  ClipboardList,
  Users,
  UserPlus,
  Mail,
  Phone,
  Check,
  AlertCircle,
  Search,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { User, UserRole } from '../../types/database.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useData } from '../../context/DataContext.tsx';
import { MASTER_ADMIN_EMAIL } from '../../services/firestoreDb.ts';
import { formatUserErrorMessage } from '../../utils/errorFormatter.ts';
import { COACH_ASSIGNMENT_OPTIONS } from '../../utils/playerCategories.ts';

type AccountCategory = 'admin' | 'coach' | 'parent';

interface AdminCreateAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCategory?: AccountCategory;
  onSuccess?: (message: string, createdOrUpdated: User) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  head_coach: 'Head Coach',
  assistant_coach: 'Assistant Coach',
  parent: 'Wali Murid',
};

export const AdminCreateAccountModal: React.FC<AdminCreateAccountModalProps> = ({
  isOpen,
  onClose,
  initialCategory = 'coach',
  onSuccess,
}) => {
  const { currentUser, createUser, usersList, staffInvitesList } = useAuth();
  const { teams, activePlayers } = useData();
  const isSuperAdmin =
    (currentUser?.email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL;

  const [category, setCategory] = useState<AccountCategory>(
    initialCategory === 'admin' && !isSuperAdmin ? 'coach' : initialCategory
  );
  const [coachRole, setCoachRole] = useState<'head_coach' | 'assistant_coach'>('head_coach');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [assignedTeamId, setAssignedTeamId] = useState('all');
  const [relationship, setRelationship] = useState('Ayah');
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [playerSearch, setPlayerSearch] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCategory(initialCategory === 'admin' && !isSuperAdmin ? 'coach' : initialCategory);
      setCoachRole('head_coach');
      setName('');
      setEmail('');
      setPhone('');
      setAssignedTeamId('all');
      setRelationship('Ayah');
      setSelectedPlayerIds([]);
      setPlayerSearch('');
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen, initialCategory]);

  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = useMemo(() => {
    if (!normalizedEmail) return null;
    return usersList.find((u) => u.email?.trim().toLowerCase() === normalizedEmail) || null;
  }, [normalizedEmail, usersList]);

  const existingInvite = useMemo(() => {
    if (!normalizedEmail || existingUser) return null;
    return (
      staffInvitesList.find((inv) => inv.email?.trim().toLowerCase() === normalizedEmail) || null
    );
  }, [normalizedEmail, existingUser, staffInvitesList]);

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    const list = activePlayers || [];
    if (!q) return list;
    return list.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        (p.nickname || '').toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [activePlayers, playerSearch]);

  if (!isOpen) return null;

  const targetRole: UserRole =
    category === 'admin' ? 'admin' : category === 'parent' ? 'parent' : coachRole;

  const togglePlayer = (playerId: string) => {
    setSelectedPlayerIds((prev) => {
      if (prev.includes(playerId)) {
        return prev.filter((id) => id !== playerId);
      }
      if (prev.length >= 6) {
        setErrorMsg('Maksimal 6 atlet yang dapat ditautkan sekaligus ke satu akun wali.');
        return prev;
      }
      setErrorMsg(null);
      return [...prev, playerId];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMsg('Masukkan alamat email Google yang valid.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<User> = {
        name: trimmedName,
        email: normalizedEmail,
        role: targetRole,
        phone: phone.trim(),
        assignedTeamId: category === 'parent' ? 'all' : assignedTeamId,
        ...(category === 'parent'
          ? {
              relationship,
              linkedPlayerIds: selectedPlayerIds,
            }
          : {}),
      };

      const saved = await createUser(payload);

      const message = existingUser
        ? `Akun "${trimmedName}" berhasil diperbarui menjadi ${ROLE_LABELS[targetRole]}!`
        : existingInvite
        ? `Undangan akun "${trimmedName}" (${ROLE_LABELS[targetRole]}) berhasil diperbarui.`
        : `Akun ${ROLE_LABELS[targetRole]} untuk "${trimmedName}" (${normalizedEmail}) berhasil dibuat dan otomatis aktif saat login Google pertama.`;

      setSuccessMsg(message);
      onSuccess?.(message, saved);
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(formatUserErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const categoryCards: Array<{
    key: AccountCategory;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'admin',
      label: 'Admin',
      subtitle: 'Akses penuh sistem & pengaturan',
      icon: <Shield className="w-4 h-4" />,
    },
    {
      key: 'coach',
      label: 'Coach',
      subtitle: 'Sesi, absensi, evaluasi & RPE',
      icon: <ClipboardList className="w-4 h-4" />,
    },
    {
      key: 'parent',
      label: 'Wali',
      subtitle: 'Pantau anak, kalender & input RPE',
      icon: <Users className="w-4 h-4" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-xl max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] text-[#1D4E89] flex items-center justify-center">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0F2744]">Buat Akun Baru</h2>
              <p className="text-[11px] text-gray-500">
                Daftarkan akun Admin, Coach, atau Wali Murid melalui email Google
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Step 1: Select Account Category */}
          <div>
            <label className="block font-bold text-gray-800 mb-2">
              Pilih Jenis Akun *
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {categoryCards.map((card) => {
                const active = category === card.key;
                const locked = card.key === 'admin' && !isSuperAdmin;
                return (
                  <button
                    key={card.key}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      if (locked) return;
                      setCategory(card.key);
                      setErrorMsg(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      locked
                        ? 'bg-gray-50 border-gray-200 text-gray-400 opacity-60 cursor-not-allowed'
                        : active
                        ? 'bg-[#EEF4FB] border-[#1D4E89] text-[#0F2744] ring-1 ring-[#1D4E89] cursor-pointer'
                        : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100 cursor-pointer'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center mb-1.5 ${
                        active ? 'bg-[#1D4E89] text-white' : 'bg-white text-gray-500 border border-gray-200'
                      }`}
                    >
                      {card.icon}
                    </div>
                    <p className="font-bold text-xs leading-tight">{card.label}</p>
                    <p className="text-[10px] text-gray-500 mt-0.5 leading-snug">
                      {locked ? 'Khusus Super Admin' : card.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Info Banner on Google Login Activation */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#EEF4FB]/70 border border-[#C7D8EC] text-[#0F2744]">
            <Info className="w-4 h-4 text-[#1D4E89] shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              Karena portal menggunakan <strong>Login Google</strong>, akun akan{' '}
              <strong>otomatis aktif</strong> dengan peran{' '}
              <strong>{ROLE_LABELS[targetRole]}</strong> begitu pemilik email masuk memakai akun
              Google tersebut.
            </p>
          </div>

          {/* Feedback */}
          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Basic Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-800 mb-1">Nama Lengkap *</label>
              <input
                type="text"
                required
                placeholder={
                  category === 'parent'
                    ? 'Contoh: Budi Santoso'
                    : category === 'coach'
                    ? 'Contoh: Coach Andi Pratama'
                    : 'Contoh: Siti Rahmawati'
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-800 mb-1 flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>Email Google *</span>
              </label>
              <input
                type="email"
                required
                placeholder="nama@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-xs focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>
          </div>

          {/* Existing Email Warning */}
          {existingUser && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Email ini sudah terdaftar atas nama <strong>{existingUser.name}</strong> dengan
                peran <strong>{ROLE_LABELS[existingUser.role]}</strong>. Menyimpan akan langsung
                memperbarui peran & data akun tersebut.
              </span>
            </div>
          )}

          {existingInvite && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-[11px]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
              <span>
                Email ini sudah memiliki undangan aktif sebagai{' '}
                <strong>{ROLE_LABELS[existingInvite.role]}</strong>. Menyimpan akan memperbarui
                undangan tersebut.
              </span>
            </div>
          )}

          {/* Coach-Specific Options */}
          {category === 'coach' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200">
              <div>
                <label className="block font-bold text-gray-800 mb-1">Tingkat Pelatih</label>
                <select
                  value={coachRole}
                  onChange={(e) =>
                    setCoachRole(e.target.value as 'head_coach' | 'assistant_coach')
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs font-bold text-gray-800 focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                >
                  <option value="head_coach">Head Coach (Pelatih Utama)</option>
                  <option value="assistant_coach">Assistant Coach (Asisten Pelatih)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-gray-800 mb-1">Tim Penugasan</label>
                <select
                  aria-label="Tim Penugasan"
                  value={assignedTeamId}
                  onChange={(e) => setAssignedTeamId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs font-semibold text-gray-800 focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                >
                  {COACH_ASSIGNMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Admin-Specific Options */}
          {category === 'admin' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200">
              <div>
                <label className="block font-bold text-gray-800 mb-1">Cakupan Tim</label>
                <select
                  aria-label="Cakupan Tim"
                  value={assignedTeamId}
                  onChange={(e) => setAssignedTeamId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs font-semibold text-gray-800 focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                >
                  {COACH_ASSIGNMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-gray-800 mb-1 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-gray-500" />
                  <span>No. Telepon / WA (Opsional)</span>
                </label>
                <input
                  type="tel"
                  placeholder="08xxxxxxxxxx"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                />
              </div>
            </div>
          )}

          {/* Optional Phone for Coach */}
          {category === 'coach' && (
            <div>
              <label className="block font-bold text-gray-800 mb-1 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-gray-500" />
                <span>No. Telepon / WA (Opsional)</span>
              </label>
              <input
                type="tel"
                placeholder="08xxxxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2 bg-gray-50 border border-gray-300 rounded-xl text-xs focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
              />
            </div>
          )}

          {/* Parent/Wali-Specific Options */}
          {category === 'parent' && (
            <div className="space-y-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-800 mb-1">Hubungan Keluarga</label>
                  <select
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs font-semibold text-gray-800 focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                  >
                    <option value="Ayah">Ayah</option>
                    <option value="Ibu">Ibu</option>
                    <option value="Wali">Wali Murid</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-800 mb-1 flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-gray-500" />
                    <span>No. WhatsApp (Opsional)</span>
                  </label>
                  <input
                    type="tel"
                    placeholder="08xxxxxxxxxx"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-gray-800">
                    Tautkan Atlet / Anak (Opsional)
                  </label>
                  <span className="text-[10px] font-semibold text-[#1D4E89]">
                    {selectedPlayerIds.length}/6 dipilih
                  </span>
                </div>
                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Cari nama atlet..."
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-[#1D4E89] focus:outline-hidden"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
                  {filteredPlayers.length === 0 ? (
                    <p className="p-3 text-center text-[11px] text-gray-500">
                      Tidak ada atlet ditemukan. Penautan anak juga bisa dilakukan nanti.
                    </p>
                  ) : (
                    filteredPlayers.map((player) => {
                      const checked = selectedPlayerIds.includes(player.id);
                      const teamName =
                        teams.find((t) => t.id === player.teamId)?.name || player.teamId;
                      return (
                        <button
                          key={player.id}
                          type="button"
                          onClick={() => togglePlayer(player.id)}
                          className={`w-full px-3 py-2 flex items-center justify-between text-left transition-colors cursor-pointer ${
                            checked ? 'bg-[#EEF4FB]' : 'hover:bg-gray-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 text-xs truncate">
                              {player.fullName}
                            </p>
                            <p className="text-[10px] text-gray-500 truncate">
                              {teamName} • {player.primaryPosition || '-'}
                            </p>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ml-2 ${
                              checked
                                ? 'bg-[#1D4E89] border-[#1D4E89] text-white'
                                : 'bg-white border-gray-300'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-[#1D4E89] hover:bg-[#0F2744] rounded-xl shadow-md transition-colors disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>
                {isSubmitting
                  ? 'Menyimpan...'
                  : existingUser
                  ? 'Perbarui Peran Akun'
                  : `Buat Akun ${
                      category === 'admin' ? 'Admin' : category === 'parent' ? 'Wali' : 'Coach'
                    }`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
