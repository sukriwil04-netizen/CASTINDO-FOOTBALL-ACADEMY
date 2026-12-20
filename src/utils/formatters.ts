export function formatIndonesianDate(
  dateStr?: string,
  style: 'full' | 'medium' | 'short' = 'medium'
): string {
  if (!dateStr) return '-';
  try {
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];
    const shortMonths = [
      'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
      'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
    ];

    let day: number;
    let month: number;
    let year: number;

    const bareMatch = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (bareMatch) {
      year = Number(bareMatch[1]);
      month = Number(bareMatch[2]) - 1;
      day = Number(bareMatch[3]);
    } else {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      day = d.getDate();
      month = d.getMonth();
      year = d.getFullYear();
    }

    if (month < 0 || month > 11 || Number.isNaN(day) || Number.isNaN(year)) {
      return dateStr;
    }

    if (style === 'full') {
      return `${day} ${months[month]} ${year}`;
    }
    if (style === 'short') {
      return `${day}/${month + 1}/${year}`;
    }
    return `${day} ${shortMonths[month]} ${year}`;
  } catch {
    return dateStr;
  }
}

export function formatIndonesianDateTime(dateTimeStr?: string | null): string {
  if (!dateTimeStr) return '-';
  try {
    const parsed = new Date(dateTimeStr);
    if (Number.isNaN(parsed.getTime())) return String(dateTimeStr);
    const dateFmt = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const timeFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${dateFmt.format(parsed)}, ${timeFmt.format(parsed)} WIB`;
  } catch {
    return String(dateTimeStr);
  }
}

export function calculateAge(birthDate: string): { years: number; months: number; text: string } {
  if (!birthDate) return { years: 0, months: 0, text: '-' };
  const birth = new Date(birthDate);
  const now = new Date();

  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();

  if (months < 0 || (months === 0 && now.getDate() < birth.getDate())) {
    years--;
    months += 12;
  }

  return {
    years,
    months,
    text: `${years} thn ${months > 0 ? `${months} bln` : ''}`,
  };
}

export function normalizeBirthYear(rawBirthDate?: string, fallbackYear?: number): number {
  const currentYear = new Date().getFullYear();
  const safeDefault =
    typeof fallbackYear === 'number' && !isNaN(fallbackYear) && fallbackYear >= 1990 && fallbackYear <= 2100
      ? fallbackYear
      : currentYear - 8;

  if (rawBirthDate) {
    const d = new Date(rawBirthDate);
    const y = d.getFullYear();
    if (!isNaN(y) && y >= 1990 && y <= currentYear) {
      return y;
    }
  }
  return safeDefault;
}

export function validateBirthDate(birthDate?: string): { valid: boolean; reason?: string } {
  if (!birthDate || !birthDate.trim()) {
    return { valid: false, reason: 'Tanggal lahir wajib diisi.' };
  }
  const parsed = new Date(birthDate);
  if (isNaN(parsed.getTime())) {
    return { valid: false, reason: 'Format tanggal lahir tidak valid.' };
  }
  const now = new Date();
  const year = parsed.getFullYear();
  if (year < 1990) {
    return { valid: false, reason: 'Tahun lahir harus 1990 atau lebih baru.' };
  }
  if (parsed.getTime() > now.getTime()) {
    return { valid: false, reason: 'Tanggal lahir tidak boleh berada di masa depan.' };
  }
  return { valid: true };
}

export function clampSessionMinutes(rawMinutes: unknown, fallback = 0): number {
  const num = typeof rawMinutes === 'number' ? rawMinutes : Number(rawMinutes);
  if (!Number.isFinite(num) || isNaN(num)) {
    return Math.min(300, Math.max(0, Math.round(fallback)));
  }
  return Math.min(300, Math.max(0, Math.round(num)));
}

export const RPE_DESCRIPTIONS: Record<
  number,
  { label: string; childDesc: string; emoji: string; color: string; zone: string }
> = {
  0: {
    label: 'Istirahat',
    childDesc: 'Tidak ada rasa lelah sama sekali, kondisi santai seperti sedang beristirahat.',
    emoji: '😴',
    color: 'bg-slate-100 text-slate-700 border-slate-300',
    zone: 'Istirahat (Rest)',
  },
  1: {
    label: 'Sangat ringan',
    childDesc: 'Sangat santai, hampir tanpa beban, nafas normal seperti berjalan pelan.',
    emoji: '😌',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    zone: 'Pemulihan (Recovery)',
  },
  2: {
    label: 'Ringan',
    childDesc: 'Ringan dan nyaman, anak bisa berbicara atau bernyanyi dengan lancar.',
    emoji: '😊',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    zone: 'Aerobik Ringan',
  },
  3: {
    label: 'Sedang',
    childDesc: 'Gerak teratur, mulai hangat dan berkeringat tipis, tempo terasa nyaman.',
    emoji: '🙂',
    color: 'bg-teal-100 text-teal-800 border-teal-300',
    zone: 'Beban Sedang',
  },
  4: {
    label: 'Agak berat',
    childDesc: 'Latihan mulai intens, pernapasan lebih cepat, masih bisa ngobrol kalimat pendek.',
    emoji: '🏃',
    color: 'bg-sky-100 text-sky-800 border-sky-300',
    zone: 'Beban Adaptasi',
  },
  5: {
    label: 'Berat',
    childDesc: 'Terasa berat dan berkeringat aktif, usaha mantap dengan fokus penuh.',
    emoji: '😅',
    color: 'bg-amber-100 text-amber-800 border-amber-300',
    zone: 'Zona Target Ideal',
  },
  6: {
    label: 'Berat',
    childDesc: 'Latihan berat dan menantang, nafas semakin cepat dan tubuh bekerja keras.',
    emoji: '😤',
    color: 'bg-amber-100 text-amber-800 border-amber-300',
    zone: 'Zona Pengembangan',
  },
  7: {
    label: 'Sangat berat',
    childDesc: 'Sangat berat, nafas terengah-engah, keringat deras, butuh usaha ekstra.',
    emoji: '🥵',
    color: 'bg-orange-100 text-orange-800 border-orange-300',
    zone: 'Intensitas Tinggi',
  },
  8: {
    label: 'Sangat berat',
    childDesc: 'Sangat melelahkan, kaki terasa berat, butuh tekad kuat untuk bertahan.',
    emoji: '😫',
    color: 'bg-orange-100 text-orange-800 border-orange-300',
    zone: 'Beban Tinggi',
  },
  9: {
    label: 'Hampir maksimal',
    childDesc: 'Hampir puncak lelah, sangat sulit berbicara, nafas sangat cepat.',
    emoji: '😵',
    color: 'bg-rose-100 text-rose-800 border-rose-300',
    zone: 'Ambang Batas',
  },
  10: {
    label: 'Maksimal',
    childDesc: 'Lelah maksimal 100%! Tidak mampu menambah usaha lagi, segera istirahat & minum.',
    emoji: '💥',
    color: 'bg-rose-200 text-rose-900 border-rose-400',
    zone: 'Maksimal Ekstrem',
  },
};

export const SCALE_4_DESCRIPTIONS: Record<number, { title: string; desc: string; badgeColor: string }> = {
  1: {
    title: 'Memerlukan Banyak Dukungan',
    desc: 'Masih butuh demonstrasi ulang dan bimbingan penuh dari pelatih.',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  2: {
    title: 'Mulai Berkembang',
    desc: 'Memahami teknik namun eksekusi belum konsisten dalam situasi dinamis.',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  3: {
    title: 'Cukup Konsisten',
    desc: 'Mampu menerapkan dengan konsisten dalam konteks latihan/permainan terstruktur.',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  4: {
    title: 'Konsisten & Adaptif',
    desc: 'Sangat konsisten dan mampu menyesuaikan diri dengan tekanan situasi nyata.',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
};

export const ATTENDANCE_BADGES = {
  present: { label: 'Hadir', bg: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  late: { label: 'Terlambat', bg: 'bg-amber-100 text-amber-800 border-amber-200' },
  excused: { label: 'Izin', bg: 'bg-blue-100 text-blue-800 border-blue-200' },
  sick: { label: 'Sakit', bg: 'bg-purple-100 text-purple-800 border-purple-200' },
  absent: { label: 'Absen', bg: 'bg-rose-100 text-rose-800 border-rose-200' },
};

export const LTAD_STATUS_BADGES = {
  'Belum Mulai': 'bg-gray-100 text-gray-700 border-gray-300',
  'Berjalan': 'bg-blue-100 text-blue-800 border-blue-300',
  'Berkembang': 'bg-amber-100 text-amber-800 border-amber-300',
  'Tercapai': 'bg-emerald-100 text-emerald-800 border-emerald-300',
  'Perlu Ditinjau': 'bg-purple-100 text-purple-800 border-purple-300',
};

export const PROMOTION_RECOMMENDATION_BADGES = {
  'Belum Ditinjau': 'bg-gray-100 text-gray-700 border-gray-300',
  'Perlu Target Perkembangan Lanjutan': 'bg-amber-100 text-amber-800 border-amber-300',
  'Siap Mengikuti Sesi Observasi Tim A': 'bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold',
  'Direkomendasikan untuk Dibahas dengan Staf': 'bg-indigo-100 text-indigo-800 border-indigo-300',
  'Ditinjau Ulang Periode Berikutnya': 'bg-blue-100 text-blue-800 border-blue-300',
};
