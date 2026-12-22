/**
 * User-facing Error Formatter for CASTINDO FOOTBALL ACADEMY
 * Translates raw Firebase/Firestore JSON telemetry and technical error codes
 * into clear, polite Indonesian error messages without leaking internal stack details.
 */

interface ParsedFirestoreErrorInfo {
  error?: string;
  operationType?: string;
  path?: string;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/popup-closed-by-user':
    'Jendela login Google ditutup sebelum proses selesai. Silakan coba masuk kembali.',
  'auth/cancelled-popup-request':
    'Permintaan login Google sebelumnya dibatalkan. Silakan coba satu kali lagi.',
  'auth/popup-blocked':
    'Popup login diblokir oleh browser Anda. Izinkan popup atau gunakan opsi masuk yang tersedia.',
  'auth/network-request-failed':
    'Koneksi internet terputus saat menghubungi layanan autentikasi. Periksa jaringan Anda.',
  'auth/too-many-requests':
    'Terlalu banyak percobaan masuk berturut-turut. Mohon tunggu beberapa menit lalu coba lagi.',
  'auth/user-disabled':
    'Akun ini sedang dinonaktifkan. Hubungi Administrator Utama akademi untuk informasi lebih lanjut.',
  'auth/invalid-email': 'Format alamat email tidak valid.',
  'auth/invalid-credential':
    'Kredensial akun tidak cocok atau kedaluwarsa. Silakan periksa kembali dan coba lagi.',
  'auth/wrong-password': 'Kata sandi tidak sesuai. Silakan periksa kembali.',
  'auth/email-already-in-use':
    'Email tersebut sudah terdaftar pada akun lain. Silakan masuk menggunakan akun yang sudah ada.',
  'auth/weak-password': 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.',
  'auth/requires-recent-login':
    'Untuk keamanan, silakan keluar dan masuk kembali sebelum melakukan perubahan sensitif ini.',
  'auth/unauthorized-domain':
    'Domain aplikasi belum terdaftar di Firebase Authentication. Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains.',
  'auth/operation-not-supported-in-this-environment':
    'Browser ini tidak mendukung popup login Google (sering terjadi di browser dalam WhatsApp/Instagram). Silakan buka link di Chrome atau Safari.',
  'auth/web-storage-unsupported':
    'Penyimpanan browser diblokir. Aktifkan cookie/storage atau buka link ini langsung di Chrome/Safari.',
  'auth/internal-error':
    'Terjadi kendala sementara pada layanan Firebase Authentication. Muat ulang halaman lalu coba masuk kembali.',
  'auth/account-exists-with-different-credential':
    'Email ini sudah terdaftar dengan metode masuk yang berbeda. Gunakan akun Google atau metode masuk yang sama seperti sebelumnya.',
  'auth/user-token-expired':
    'Sesi masuk Anda telah kedaluwarsa. Silakan masuk kembali menggunakan akun Google Anda.',
  'auth/invalid-user-token':
    'Sesi autentikasi tidak valid atau sudah berakhir. Silakan masuk kembali.',
  'auth/invalid-api-key':
    'Konfigurasi API Key Firebase tidak valid atau dibatasi untuk domain ini. Periksa konfigurasi Firebase & Google Cloud Console.',
  'auth/app-not-authorized':
    'Aplikasi ini tidak diizinkan menggunakan Firebase Authentication pada konfigurasi saat ini. Periksa pengaturan API Key di Google Cloud Console.',
  'auth/unauthorized-continue-uri':
    'Alamat pengalihan (redirect URI) belum diizinkan di Firebase Authentication.',
  'auth/redirect-cancelled-by-user':
    'Proses masuk melalui pengalihan Google dibatalkan sebelum selesai.',
  'auth/redirect-operation-pending':
    'Proses login Google sebelumnya masih berjalan. Mohon tunggu sebentar atau muat ulang halaman.',
  'auth/timeout':
    'Waktu koneksi ke layanan autentikasi habis. Periksa kestabilan jaringan Anda lalu coba lagi.',
};

function tryParseFirestoreJson(raw: string): ParsedFirestoreErrorInfo | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && ('error' in parsed || 'operationType' in parsed)) {
      return parsed as ParsedFirestoreErrorInfo;
    }
  } catch {
    // Not valid JSON
  }
  return null;
}

function translateTechnicalMessage(rawMessage: string, operationType?: string): string | null {
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('insufficient permissions')
  ) {
    if (operationType === 'list' || operationType === 'get') {
      return 'Anda tidak memiliki hak akses untuk membaca data pada bagian ini.';
    }
    if (operationType === 'delete') {
      return 'Akses ditolak: Anda tidak memiliki izin untuk menghapus data ini.';
    }
    return 'Akses ditolak: Anda tidak memiliki izin untuk melakukan perubahan ini atau data di luar cakupan tim/akun Anda.';
  }

  if (
    lower.includes('client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('network error') ||
    lower.includes('failed to fetch') ||
    lower.includes('could not reach cloud firestore')
  ) {
    return 'Koneksi ke server database terganggu atau perangkat sedang offline. Periksa internet Anda lalu coba lagi.';
  }

  if (lower.includes('unauthenticated')) {
    return 'Sesi masuk Anda telah berakhir atau belum terautentikasi. Silakan masuk kembali.';
  }

  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'Data yang diminta tidak ditemukan atau sudah dihapus.';
  }

  if (lower.includes('already-exists')) {
    return 'Data dengan identitas tersebut sudah terdaftar sebelumnya.';
  }

  if (
    lower.includes('quota exceeded') ||
    lower.includes('free daily') ||
    lower.includes('daily read') ||
    lower.includes('daily write') ||
    lower.includes('quota metric') ||
    ((lower.includes('resource-exhausted') || lower.includes('quota')) &&
      (operationType === 'get' || operationType === 'list' || !operationType))
  ) {
    return 'Kuota harian gratis Firebase Firestore telah tercapai sehingga login dan pembacaan data sementara dibatasi. Kuota akan reset otomatis besok hari (tengah malam waktu Pasifik), atau Administrator dapat memeriksa/meningkatkan paket di Firebase Console.';
  }

  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Batas kuota Firebase atau ukuran data terlampaui. Tunggu beberapa saat atau hubungi Administrator untuk memeriksa kuota Firebase Console.';
  }

  if (lower.includes('deadline-exceeded') || lower.includes('timeout')) {
    return 'Permintaan ke server melebihi batas waktu. Periksa kestabilan jaringan lalu coba kembali.';
  }

  if (lower.includes('failed-precondition') || lower.includes('requires an index')) {
    return 'Operasi tidak dapat dijalankan karena prasyarat data atau indeks server belum siap.';
  }

  if (lower.includes('invalid-argument') || lower.includes('exceeds the maximum allowed size')) {
    return 'Format atau ukuran data tidak valid (melebihi batas aman server). Periksa input atau perkecil ukuran foto.';
  }

  if (lower.includes('aborted')) {
    return 'Proses dibatalkan karena konflik pembaruan bersamaan. Silakan muat ulang dan coba lagi.';
  }

  return null;
}

export function formatUserErrorMessage(
  err: unknown,
  fallback = 'Terjadi kesalahan saat memproses permintaan. Silakan coba kembali.'
): string {
  if (!err) return fallback;

  const errObj = typeof err === 'object' && err !== null ? (err as Record<string, any>) : null;
  const authCode = typeof errObj?.code === 'string' ? errObj.code.trim() : '';

  if (authCode === 'auth/unauthorized-domain') {
    const host =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : '';
    return host
      ? `Domain "${host}" belum terdaftar di Firebase Authentication. Tambahkan "${host}" di Firebase Console → Authentication → Settings → Authorized domains.`
      : AUTH_ERROR_MESSAGES['auth/unauthorized-domain'];
  }

  if (authCode && AUTH_ERROR_MESSAGES[authCode]) {
    return AUTH_ERROR_MESSAGES[authCode];
  }

  const rawMessage =
    typeof err === 'string'
      ? err
      : typeof errObj?.message === 'string'
        ? errObj.message
        : '';

  if (!rawMessage.trim()) {
    if (authCode) {
      const translatedByCode = translateTechnicalMessage(authCode);
      if (translatedByCode) return translatedByCode;
      if (authCode.startsWith('auth/')) {
        return `${fallback} (Kode: ${authCode})`;
      }
    }
    return fallback;
  }

  // Check if message contains a Firebase auth code in parentheses e.g. "(auth/popup-closed-by-user)"
  const authCodeMatch = rawMessage.match(/\((auth\/[a-z0-9-]+)\)/i);
  if (authCodeMatch) {
    const matchedCode = authCodeMatch[1].toLowerCase();
    if (matchedCode === 'auth/unauthorized-domain') {
      const host =
        typeof window !== 'undefined' && window.location?.hostname
          ? window.location.hostname
          : '';
      return host
        ? `Domain "${host}" belum terdaftar di Firebase Authentication. Tambahkan "${host}" di Firebase Console → Authentication → Settings → Authorized domains.`
        : AUTH_ERROR_MESSAGES['auth/unauthorized-domain'];
    }
    if (AUTH_ERROR_MESSAGES[matchedCode]) {
      return AUTH_ERROR_MESSAGES[matchedCode];
    }
    return `${fallback} (Kode: ${matchedCode})`;
  }

  // Check if message is serialized JSON from handleFirestoreError
  const parsedInfo = tryParseFirestoreJson(rawMessage);
  if (parsedInfo) {
    const innerMsg = typeof parsedInfo.error === 'string' ? parsedInfo.error : '';
    const translated = translateTechnicalMessage(innerMsg, parsedInfo.operationType);
    if (translated) return translated;
    // Never return raw JSON string to UI
    return fallback;
  }

  // Check raw message for known Firebase/Firestore technical phrases
  const translated = translateTechnicalMessage(rawMessage);
  if (translated) return translated;

  // Strip "FirebaseError:" / "Firebase: Error (...)" noise if present
  const cleaned = rawMessage
    .replace(/^FirebaseError:\s*/i, '')
    .replace(/^Firebase:\s*/i, '')
    .trim();

  if (!cleaned || (cleaned.startsWith('{') && cleaned.endsWith('}'))) {
    return fallback;
  }

  return cleaned;
}
