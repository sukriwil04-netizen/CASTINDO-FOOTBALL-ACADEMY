export type EducationCategoryId =
  | 'ltad'
  | 'taktik_teknik'
  | 'motorik_fisik'
  | 'metodologi'
  | 'pengembangan'
  | 'lisensi';

export interface CoachingEducationCategoryMeta {
  id: EducationCategoryId;
  label: string;
  shortDesc: string;
}

export interface CoachingEducationModule {
  id: string;
  category: EducationCategoryId;
  categoryLabel: string;
  title: string;
  level: 'Dasar' | 'Menengah' | 'Lanjutan';
  durationMinutes: number;
  ageFocus: string;
  summary: string;
  objectives: string[];
  keyPrinciples: string[];
  fieldDrills: string[];
  coachChecklist: string[];
}

export const COACHING_EDUCATION_CATEGORIES: CoachingEducationCategoryMeta[] = [
  {
    id: 'ltad',
    label: 'Materi LTAD',
    shortDesc: 'Kerangka pembinaan jangka panjang usia dini hingga remaja.',
  },
  {
    id: 'taktik_teknik',
    label: 'Teknik & Taktik Sepak Bola',
    shortDesc: 'Penguasaan bola, 1v1, progresi serangan, dan organisasi 7v7/9v9.',
  },
  {
    id: 'motorik_fisik',
    label: 'Motorik & Kondisi Fisik',
    shortDesc: 'Kelincahan, koordinasi, keseimbangan, serta manajemen beban RPE.',
  },
  {
    id: 'metodologi',
    label: 'Metodologi Latihan',
    shortDesc: 'Perancangan sesi terstruktur, game-based learning, dan coaching cue.',
  },
  {
    id: 'pengembangan',
    label: 'Prinsip Pengembangan Pemain',
    shortDesc: 'IDP individu, observasi 1–4, dan kesiapan transisi Tim B ke Tim A.',
  },
  {
    id: 'lisensi',
    label: 'Materi Lisensi Kepelatihan',
    shortDesc: 'Persiapan kompetensi kepelatihan PSSI D, C, hingga standar AFC.',
  },
];

export const COACHING_EDUCATION_MODULES: CoachingEducationModule[] = [
  {
    id: 'edu-ltad-01',
    category: 'ltad',
    categoryLabel: 'Materi LTAD',
    title: 'Fase FUNdamentals & Learn to Train (Usia 7–11 Tahun)',
    level: 'Dasar',
    durationMinutes: 35,
    ageFocus: 'U-8 s.d. U-11',
    summary:
      'Memahami jendela sensitivitas belajar gerak dasar, kecintaan terhadap bola, dan pengembangan kontrol bola sebelum pengenalan posisi bermain yang kaku.',
    objectives: [
      'Menghindari spesialisasi posisi terlalu dini pada pemain di bawah usia 11 tahun.',
      'Memaksimalkan rasio sentuhan bola per pemain pada setiap sesi 60–75 menit.',
      'Menyelaraskan target perkembangan individu (IDP) dalam siklus evaluasi 4–8 minggu.',
    ],
    keyPrinciples: [
      'Satu pemain satu bola saat pemanasan teknik agar kepadatan sentuhan tinggi.',
      'Rotasi posisi dalam permainan 4v4 dan 7v7 untuk memperkaya kecerdasan spasial.',
      'Kesalahan di lapangan dipandang sebagai umpan balik belajar, bukan hukuman.',
    ],
    fieldDrills: [
      'Rondo 3v1 kotak 8x8 meter dengan batas maksimal 3 sentuhan dan sudut operan terbuka.',
      '1v1 Gate Dribbling: duel menyerang-bertahan melewati dua gawang kecil kanan/kiri.',
      'Game 4v4 dengan empat gawang untuk melatih pemindaian ruang sebelum menerima bola.',
    ],
    coachChecklist: [
      'Apakah setiap pemain mendapat minimal 400 sentuhan bola dalam sesi ini?',
      'Apakah pemain diberi kesempatan mencoba minimal 2 posisi berbeda dalam game?',
      'Apakah umpan balik pelatih spesifik pada keputusan dan bukan sekadar instruksi teriakan?',
    ],
  },
  {
    id: 'edu-ltad-02',
    category: 'ltad',
    categoryLabel: 'Materi LTAD',
    title: 'Monitoring Siklus LTAD 4–8 Minggu & Beban Latihan Anak',
    level: 'Menengah',
    durationMinutes: 40,
    ageFocus: 'Seluruh Kelompok Usia',
    summary:
      'Menghubungkan catatan evaluasi observasi 1–4, tes motorik marker, dan beban Foster Session-RPE agar perkembangan atlet tetap aman dan terukur.',
    objectives: [
      'Mengidentifikasi lonjakan beban latihan (>500 AU/sesi) yang berisiko memicu kelelahan anak.',
      'Merumuskan target LTAD yang SMART bersama pemain dan mengkomunikasikannya ke orang tua.',
      'Menentukan waktu peninjauan ulang dan tindak lanjut transisi Tim B ke Tim A.',
    ],
    keyPrinciples: [
      'Durasi aktual bermain lebih menentukan beban internal daripada durasi latihan di atas kertas.',
      'Evaluasi skala 1–4 mengukur kemandirian dalam tekanan permainan nyata, bukan tes statis semata.',
      'Komunikasi kepada orang tua menekankan proses pertumbuhan individu, bukan perbandingan skor.',
    ],
    fieldDrills: [
      'Game tematik 7v7 durasi 3 x 12 menit dengan jeda hidrasi 3 menit untuk menjaga RPE 4–6.',
      'Pengukuran ulang tes kelincahan 10m marker tiap akhir siklus 6 minggu.',
    ],
    coachChecklist: [
      'Pastikan seluruh siswa yang hadir mengisi persepsi RPE dalam 20 menit pasca-latihan.',
      'Tinjau pemain yang belum memiliki catatan evaluasi teknik selama lebih dari 30 hari.',
    ],
  },
  {
    id: 'edu-tak-01',
    category: 'taktik_teknik',
    categoryLabel: 'Teknik & Taktik Sepak Bola',
    title: 'Penguasaan Bola & Scanning: First Touch Terarah Dalam Tekanan',
    level: 'Dasar',
    durationMinutes: 45,
    ageFocus: 'U-9 s.d. U-12',
    summary:
      'Melatih pemain melihat situasi sekitar bahu (scanning) sebelum bola datang sehingga sentuhan pertama langsung mengarah ke ruang bebas atau progresi.',
    objectives: [
      'Meningkatkan kualitas orientasi tubuh terbuka (open body shape) saat menerima umpan.',
      'Mengurangi kontrol bola mati di kaki yang memicu tekanan lawan langsung.',
    ],
    keyPrinciples: [
      'Lihat bahu kiri-kanan 1–2 detik sebelum rekan melepaskan umpan.',
      'Gunakan kaki terjauh dari arah datangnya tekanan untuk sentuhan pertama progresif.',
      'Komunikasi verbal dan gestur tangan penerima memberi sinyal arah kepada pengumpan.',
    ],
    fieldDrills: [
      'Triangle Receiving under Passive Pressure: 3 pemain mengumpan dengan 1 pengganggu aktif.',
      'Positional Game 5v5 + 2 Joker di koridor tengah lapangan mini.',
    ],
    coachChecklist: [
      'Hitung berapa kali pemain mengontrol bola ke depan tanpa menghentikannya terlebih dahulu.',
      'Berikan pujian instan ketika pemain melakukan check-shoulder sebelum menerima bola.',
    ],
  },
  {
    id: 'edu-tak-02',
    category: 'taktik_teknik',
    categoryLabel: 'Teknik & Taktik Sepak Bola',
    title: 'Prinsip Permainan 7v7: Build-Up dari Belakang & Transisi Cepat',
    level: 'Menengah',
    durationMinutes: 50,
    ageFocus: 'Tim B & Tim A (U-9 / U-10)',
    summary:
      'Struktur dasar formasi 1-2-3-1 pada format 7v7 untuk menciptakan keunggulan jumlah di lini awal serta reaksi 5 detik saat kehilangan bola.',
    objectives: [
      'Memahami peran bek sayap melebar sebagai opsi progresi saat kiper memegang bola.',
      'Menerapkan prinsip bertahan kompak (delay & cover) saat transisi negatif.',
    ],
    keyPrinciples: [
      'Lebar dan kedalaman: jangan berkumpul di jalur vertikal yang sama.',
      'Jika jalur tengah tertutup, alirkan ke sisi luar lalu masuk kembali ke half-space.',
      'Saat kehilangan bola, pemain terdekat langsung menutup ruang umpan ke depan.',
    ],
    fieldDrills: [
      '7v7 Phase of Play: mulai dari tendangan gawang dengan target mencetak gol atau mencapai zona tengah.',
      'Transition 3v2 to 4v3: situasi serangan balik cepat setelah merebut bola di area tengah.',
    ],
    coachChecklist: [
      'Apakah bek membuka lebar garis lapangan saat tim menguasai bola?',
      'Apakah gelandang berani meminta bola di antara dua pemain lawan?',
    ],
  },
  {
    id: 'edu-mot-01',
    category: 'motorik_fisik',
    categoryLabel: 'Motorik & Kondisi Fisik',
    title: 'Pengembangan Koordinasi, Kelincahan & Keseimbangan Usia Dini',
    level: 'Dasar',
    durationMinutes: 35,
    ageFocus: 'U-8 s.d. U-11',
    summary:
      'Melatih perubahan arah (change of direction), pengereman eksentrik yang aman bagi lutut anak, dan koordinasi kaki menggunakan kerucut/marker.',
    objectives: [
      'Membentuk mekanika lari, mendarat, dan berbelok yang efisien dan bebas cedera.',
      'Menyiapkan dasar gerak untuk duel 1v1 dan akselerasi 5–10 meter.',
    ],
    keyPrinciples: [
      'Pusat gravitasi direndahkan saat deselerasi sebelum melakukan perubahan arah tajam.',
      'Kualitas gerak selalu diutamakan di atas kecepatan murni pada repetisi awal.',
      'Variasikan rangsangan visual (warna marker atau panggilan pelatih) untuk melatih reaksi.',
    ],
    fieldDrills: [
      'T-Drill & Zig-Zag Marker Sprint 10 meter dengan pemulihan 1:3.',
      'Single-Leg Hop & Stick Balance Challenge selama 15 menit awal sesi.',
    ],
    coachChecklist: [
      'Amati kestabilan lutut dan pergelangan kaki saat pemain berhenti mendadak.',
      'Pastikan waktu istirahat antar repetisi cukup agar teknik gerak tidak rusak.',
    ],
  },
  {
    id: 'edu-mot-02',
    category: 'motorik_fisik',
    categoryLabel: 'Motorik & Kondisi Fisik',
    title: 'Manajemen Beban Latihan Anak & Pencegahan Overuse Injury',
    level: 'Menengah',
    durationMinutes: 40,
    ageFocus: 'U-9 s.d. U-14',
    summary:
      'Panduan praktis menggunakan Foster Session-RPE (Menit x Skor 1–10) untuk memantau beban mingguan dan mendeteksi gejala kelelahan pertumbuhan (growth spurt).',
    objectives: [
      'Menjaga zona beban harian anak pada rentang optimal 250–500 AU per sesi.',
      'Mengenali perbedaan kelelahan normal latihan dengan tanda nyeri persendian lutut/tumit.',
    ],
    keyPrinciples: [
      'Hindari lonjakan total beban mingguan melebihi 15% dibanding rata-rata 3 minggu sebelumnya.',
      'Kurangi volume lompatan berulang bila anak sedang mengalami percepatan tinggi badan.',
      'Sediakan sesi pemulihan aktif bila dua sesi berturut-turut mencatat RPE >= 8.',
    ],
    fieldDrills: [
      'Modifikasi permainan area sempit dengan aturan maksimal 2 sentuhan untuk mengatur denyut kerja.',
      'Sesi mobilitas dinamis & pendinginan 10 menit di akhir latihan.',
    ],
    coachChecklist: [
      'Periksa grafik AU tim setiap akhir pekan sebelum menyusun intensitas minggu berikutnya.',
      'Koordinasikan status pemain yang sedang izin atau pemulihan cedera dengan wali murid.',
    ],
  },
  {
    id: 'edu-met-01',
    category: 'metodologi',
    categoryLabel: 'Metodologi Latihan',
    title: 'Struktur Sesi 75 Menit Castindo & Prinsip Game-Based Learning',
    level: 'Dasar',
    durationMinutes: 45,
    ageFocus: 'Semua Pelatih Castindo',
    summary:
      'Standar penyusunan sesi latihan mingguan Castindo: Arrival & Ball Mastery (15m), Skill Theme (20m), Small-Sided Game (30m), serta Cool-Down & Refleksi (10m).',
    objectives: [
      'Menjaga transisi antar blok latihan berlangsung kurang dari 90 detik tanpa antrean panjang.',
      'Menerapkan pertanyaan reflektif dibanding perintah satu arah.',
    ],
    keyPrinciples: [
      'Tata lapangan dan marker minimal 20 menit sebelum sesi dimulai.',
      'Penjelasan demonstrasi maksimal 45 detik lalu segera biarkan pemain mencoba.',
      'Gunakan teknik "Freeze" secara selektif hanya pada momen pembelajaran kunci.',
    ],
    fieldDrills: [
      'Arrival Activity: 2v2 / 3v3 mini langsung dimulai begitu 4 pemain pertama tiba di lapangan.',
      'Progressing Conditioned Game: menambahkan zona bonus untuk perilaku taktis target.',
    ],
    coachChecklist: [
      'Apakah peralatan bola, rompi, dan marker sudah siap sebelum jam mulai jadwal?',
      'Apakah antrean pemain di setiap pos latihan maksimal 2–3 anak?',
    ],
  },
  {
    id: 'edu-met-02',
    category: 'metodologi',
    categoryLabel: 'Metodologi Latihan',
    title: 'Coaching Cues Efektif & Komunikasi Positif Selama Pertandingan',
    level: 'Menengah',
    durationMinutes: 35,
    ageFocus: 'Semua Pelatih Castindo',
    summary:
      'Mengelola pinggir lapangan saat pertandingan 7v7 dengan instruksi ringkas, berbasis prinsip permainan, dan mendukung kepercayaan diri pemain.',
    objectives: [
      'Mengurangi micro-managing ("oper!", "tendang!") selama laga berlangsung.',
      'Menggunakan jeda antar babak untuk 2 poin koreksi paling berdampak.',
    ],
    keyPrinciples: [
      'Gunakan pertanyaan: "Opsi mana yang lebih terbuka saat lawan menutup tengah?"',
      'Fokus pada perilaku yang dapat dikendalikan pemain (usaha, posisi, komunikasi).',
      'Evaluasi laga dicatat objektif di modul Event Management setelah pertandingan.',
    ],
    fieldDrills: [
      'Silent Quarter Drill: bermain 8 menit tanpa instruksi dari pelatih agar pemain mengambil keputusan mandiri.',
      'Half-Time Tactical Board: 3 menit diskusi tim dengan maksimal 2 magnet pergerakan.',
    ],
    coachChecklist: [
      'Sudahkah mencatat evaluasi pertandingan dan statistik tim usai laga?',
      'Apakah seluruh pemain di daftar susunan mendapat menit bermain bermakna?',
    ],
  },
  {
    id: 'edu-dev-01',
    category: 'pengembangan',
    categoryLabel: 'Prinsip Pengembangan Pemain',
    title: 'Menilai Observasi Skala 1–4 Secara Objektif & Konsisten',
    level: 'Menengah',
    durationMinutes: 40,
    ageFocus: 'Evaluasi Pemain CFA',
    summary:
      'Kalibrasi antar pelatih dalam menilai 8 aspek teknik-taktik (skala 1: Perlu Dukungan hingga 4: Konsisten & Adaptif) agar tidak bias terhadap fisik pemain.',
    objectives: [
      'Memisahkan keunggulan postur/kecepatan dari kecerdasan teknik dan pengambilan keputusan.',
      'Memastikan setiap pemain menerima pembaruan evaluasi minimal setiap 30 hari.',
    ],
    keyPrinciples: [
      'Skor 4 bukan berarti sempurna; skor 4 berarti mampu beradaptasi di bawah tekanan lawan.',
      'Gunakan bukti spesifik dari sesi latihan atau laga terakhir dalam catatan naratif.',
      'Hindari menyamakan skor antar pemain secara otomatis saat input massal.',
    ],
    fieldDrills: [
      'Sesi Kalibrasi Pelatih: 2 pelatih menilai 4 pemain yang sama secara terpisah lalu berdiskusi.',
    ],
    coachChecklist: [
      'Cek daftar "Pemain Perlu Peninjauan (>30 Hari)" di Dashboard setiap awal minggu.',
      'Pastikan evaluasi yang siap dibagikan ke orang tua telah dipublikasikan dengan bahasa konstruktif.',
    ],
  },
  {
    id: 'edu-dev-02',
    category: 'pengembangan',
    categoryLabel: 'Prinsip Pengembangan Pemain',
    title: 'Standar Kesiapan & Protokol Promosi Tim B ke Tim A',
    level: 'Lanjutan',
    durationMinutes: 45,
    ageFocus: 'Tim B & Tim A Pathway',
    summary:
      'Memahami 7 indikator evaluasi promosi Tim A: teknik dalam tekanan, prinsip 7v7, pengambilan keputusan, motorik, konsistensi, sikap belajar, dan adaptasi intensitas.',
    objectives: [
      'Menjamin proses promosi berbasis data observasi staf pelatih dan bukan keputusan sepihak.',
      'Menjaga kesiapan psikologis pemain baik yang siap observasi Tim A maupun yang perlu target lanjutan.',
    ],
    keyPrinciples: [
      'Promosi diawali masa sesi observasi bersama Tim A terlebih dahulu sebelum perpindahan permanen.',
      'Sikap belajar dan ketahanan menerima umpan balik sama pentingnya dengan kemampuan teknik.',
      'Pemain yang belum promosi tetap diberi rencana target LTAD lanjutan yang jelas.',
    ],
    fieldDrills: [
      'Joint Observation Scrimmage: memadukan kandidat Tim B dengan skuad inti Tim A dalam 7v7.',
    ],
    coachChecklist: [
      'Minimal 2 pelatih terlibat dalam musyawarah review promosi pemain.',
      'Dokumentasikan bukti observasi nyata pada modul Evaluasi Promosi Tim A.',
    ],
  },
  {
    id: 'edu-lic-01',
    category: 'lisensi',
    categoryLabel: 'Materi Lisensi Kepelatihan',
    title: 'Kompetensi Inti Lisensi PSSI D & Dasar Kepelatihan Grassroots',
    level: 'Dasar',
    durationMinutes: 55,
    ageFocus: 'Pelatih Baru & Asisten Pelatih',
    summary:
      'Ringkasan standar nasional kepelatihan akar rumput: keselamatan anak (safeguarding), organisasi kelompok kecil, dan struktur sesi dasar.',
    objectives: [
      'Menguasai diagram penyusunan sesi lapangan dengan rasio peralatan, ruang, dan pemain.',
      'Menerapkan prinsip perlindungan anak, pencegahan cedera panas, dan etika pelatih.',
    ],
    keyPrinciples: [
      'Keselamatan lapangan (area bebas benda tajam, tiang stabil, ketersediaan P3K & air) wajib sebelum mulai.',
      'Pelatih adalah teladan kedisiplinan waktu (presensi check-in 20 menit sebelum latihan).',
      'Dokumentasi sesi dan evaluasi selalu diperbarui secara tertib di portal.',
    ],
    fieldDrills: [
      'Simulasi Micro-Coaching 20 menit di hadapan mentor Head Coach akademi.',
    ],
    coachChecklist: [
      'Unggah sertifikat dan riwayat pelatihan Anda pada menu Database Pelatih.',
      'Lengkapi presensi kehadiran pelatih setiap kali memimpin atau mendampingi sesi.',
    ],
  },
  {
    id: 'edu-lic-02',
    category: 'lisensi',
    categoryLabel: 'Materi Lisensi Kepelatihan',
    title: 'Menuju Lisensi PSSI C / AFC: Periodisasi Taktik & Analisis Laga',
    level: 'Lanjutan',
    durationMinutes: 60,
    ageFocus: 'Head Coach & Pelatih Berlisensi D',
    summary:
      'Integrasi momen permainan (menyerang, transisi bertahan, bertahan, transisi menyerang) ke dalam siklus latihan mingguan serta analisis pasca-pertandingan.',
    objectives: [
      'Menghubungkan temuan kelemahan pada pertandingan akhir pekan ke tema latihan Selasa/Kamis.',
      'Menganalisis metrik tim (penguasaan, shots on target, koordinasi lini) sebagai dasar evaluasi.',
    ],
    keyPrinciples: [
      'Satu minggu latihan sebaiknya berfokus pada 1–2 masalah taktis utama dari pertandingan terakhir.',
      'Gunakan pendekatan progresif: situasi terisolasi -> situasi semi-nyata -> permainan penuh.',
      'Catat evaluasi taktis pasca-laga di Event Management sebagai arsip pembelajaran skuad.',
    ],
    fieldDrills: [
      'Weekly Tactical Microcycle Design: menyusun 3 sesi mingguan berturut-turut untuk tim 7v7/9v9.',
    ],
    coachChecklist: [
      'Cocokkan tema sesi di Jadwal Latihan dengan catatan evaluasi laga sebelumnya.',
      'Review kesiapan lisensi lanjutan pada profil di Database Pelatih setiap semester.',
    ],
  },
];
