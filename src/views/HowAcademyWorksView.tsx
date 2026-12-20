import React, { useMemo, useState } from 'react';
import {
  Compass,
  Target,
  BookOpen,
  Users,
  TrendingUp,
  Award,
  CheckCircle2,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useData } from '../context/DataContext.tsx';
import { NavTab } from '../components/navigation/Sidebar.tsx';

interface HowAcademyWorksViewProps {
  onNavigate?: (tab: NavTab) => void;
}

type AcademySectionId =
  | 'philosophy'
  | 'curriculum'
  | 'methodology'
  | 'age-groups'
  | 'standards'
  | 'promotion';

interface WheelPillar {
  number: string;
  title: string;
  shortTitle: string;
  section: AcademySectionId;
  color: string;
  summary: string;
}

const ACADEMY_WHEEL_PILLARS: WheelPillar[] = [
  {
    number: '01',
    title: 'Filosofi Bermain Akademi',
    shortTitle: 'Filosofi Bermain',
    section: 'philosophy',
    color: '#0F2744',
    summary:
      'Bermain proaktif dengan penguasaan bola terarah, keberanian duel 1v1, serta pengambilan keputusan mandiri.',
  },
  {
    number: '02',
    title: 'Gaya Sepak Bola Castindo',
    shortTitle: 'Gaya Bermain',
    section: 'philosophy',
    color: '#15365E',
    summary:
      'Build-up rapi dari lini belakang (7v7/9v9), orientasi tubuh terbuka, dan transisi cepat 5 detik.',
  },
  {
    number: '03',
    title: 'Profil & Kelompok Usia Atlet',
    shortTitle: 'Kelompok Usia',
    section: 'age-groups',
    color: '#1D4E89',
    summary:
      'Penempatan pemain berbasis usia, kesiapan motorik, serta penyesuaian ukuran lapangan dan durasi.',
  },
  {
    number: '04',
    title: 'IDP & Standar Perkembangan',
    shortTitle: 'Standar LTAD',
    section: 'standards',
    color: '#2563A8',
    summary:
      'Penilaian skala observasi 1–4, target individu 4–8 minggu, serta pemantauan beban Foster Session-RPE.',
  },
  {
    number: '05',
    title: 'Kurikulum & Metodologi Latihan',
    shortTitle: 'Kurikulum',
    section: 'curriculum',
    color: '#2F75BC',
    summary:
      'Struktur sesi 75 menit berbasis permainan nyata dengan rasio sentuhan bola tinggi dan antrean minimal.',
  },
  {
    number: '06',
    title: 'Metodologi & Edukasi Pelatih',
    shortTitle: 'Metodologi',
    section: 'methodology',
    color: '#4189CE',
    summary:
      'Pelatih sebagai fasilitator pembelajar melalui pertanyaan reflektif, standar lisensi, dan kalibrasi staf.',
  },
  {
    number: '07',
    title: 'Evaluasi & Promosi Tim B ke Tim A',
    shortTitle: 'Promosi Tim A',
    section: 'promotion',
    color: '#5A9AD4',
    summary:
      'Kenaikan bertahap ke lingkungan observasi Tim A berbasis 7 indikator teknis, taktis, fisik, dan sikap.',
  },
];

const SECTION_TABS: Array<{ id: AcademySectionId; label: string; icon: any }> = [
  { id: 'philosophy', label: 'Filosofi Bermain', icon: Compass },
  { id: 'curriculum', label: 'Kurikulum Latihan', icon: BookOpen },
  { id: 'methodology', label: 'Metodologi Kepelatihan', icon: Target },
  { id: 'age-groups', label: 'Sistem Kelompok Usia', icon: Users },
  { id: 'standards', label: 'Standar Perkembangan', icon: TrendingUp },
  { id: 'promotion', label: 'Kriteria Promosi Tim B → A', icon: Award },
];

export const HowAcademyWorksView: React.FC<HowAcademyWorksViewProps> = ({ onNavigate }) => {
  const { isParent } = useAuth();
  const { teams, activePlayers } = useData();
  const [selectedPillarIndex, setSelectedPillarIndex] = useState<number>(0);
  const [activeSection, setActiveSection] = useState<AcademySectionId>('philosophy');

  const activeTeamsList = useMemo(
    () => (teams || []).filter((t) => t.active !== false),
    [teams]
  );

  const selectedPillar = ACADEMY_WHEEL_PILLARS[selectedPillarIndex] || ACADEMY_WHEEL_PILLARS[0];

  const handleSelectPillar = (idx: number) => {
    setSelectedPillarIndex(idx);
    const pillar = ACADEMY_WHEEL_PILLARS[idx];
    if (pillar) {
      setActiveSection(pillar.section);
    }
  };

  // Helper to compute SVG donut sector paths for 7 equal wedges
  const wheelWedges = useMemo(() => {
    const cx = 180;
    const cy = 180;
    const rOuter = 152;
    const rInner = 64;
    const total = ACADEMY_WHEEL_PILLARS.length;
    const gapDeg = 4;
    const stepDeg = 360 / total;

    return ACADEMY_WHEEL_PILLARS.map((pillar, idx) => {
      const startDeg = -90 + idx * stepDeg + gapDeg / 2;
      const endDeg = -90 + (idx + 1) * stepDeg - gapDeg / 2;
      const toRad = (deg: number) => (deg * Math.PI) / 180;

      const x1Out = cx + rOuter * Math.cos(toRad(startDeg));
      const y1Out = cy + rOuter * Math.sin(toRad(startDeg));
      const x2Out = cx + rOuter * Math.cos(toRad(endDeg));
      const y2Out = cy + rOuter * Math.sin(toRad(endDeg));

      const x2In = cx + rInner * Math.cos(toRad(endDeg));
      const y2In = cy + rInner * Math.sin(toRad(endDeg));
      const x1In = cx + rInner * Math.cos(toRad(startDeg));
      const y1In = cy + rInner * Math.sin(toRad(startDeg));

      const d = [
        `M ${x1Out.toFixed(2)} ${y1Out.toFixed(2)}`,
        `A ${rOuter} ${rOuter} 0 0 1 ${x2Out.toFixed(2)} ${y2Out.toFixed(2)}`,
        `L ${x2In.toFixed(2)} ${y2In.toFixed(2)}`,
        `A ${rInner} ${rInner} 0 0 0 ${x1In.toFixed(2)} ${y1In.toFixed(2)}`,
        'Z',
      ].join(' ');

      const midDeg = (startDeg + endDeg) / 2;
      const rMid = (rOuter + rInner) / 2;
      const labelX = cx + rMid * Math.cos(toRad(midDeg));
      const labelY = cy + rMid * Math.sin(toRad(midDeg));

      return { pillar, idx, d, labelX, labelY };
    });
  }, []);

  return (
    <div className="space-y-6">
      {/* 1. Interactive 7-Pillar Academy Wheel Hero */}
      <section className="bg-white rounded-2xl border border-[#DCE4EE] p-5 sm:p-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Interactive 7-Pillar SVG Wheel */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <svg
              viewBox="0 0 360 360"
              className="w-full max-w-[330px] h-auto select-none"
              role="img"
              aria-label="Diagram 7 Pilar Sistem Akademi Castindo"
            >
              {wheelWedges.map(({ pillar, idx, d, labelX, labelY }) => {
                const isSelected = idx === selectedPillarIndex;
                return (
                  <g
                    key={pillar.number}
                    onClick={() => handleSelectPillar(idx)}
                    className="cursor-pointer transition-opacity"
                  >
                    <path
                      d={d}
                      fill={pillar.color}
                      opacity={isSelected ? 1 : 0.78}
                      stroke={isSelected ? '#FFFFFF' : 'none'}
                      strokeWidth={isSelected ? 3 : 0}
                    />
                    <text
                      x={labelX}
                      y={labelY - 4}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#FFFFFF"
                      fontSize="14"
                      fontWeight="800"
                      className="font-mono"
                    >
                      {pillar.number}
                    </text>
                    <text
                      x={labelX}
                      y={labelY + 12}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#FFFFFF"
                      fontSize="8.5"
                      fontWeight="700"
                    >
                      {pillar.shortTitle.slice(0, 14)}
                    </text>
                  </g>
                );
              })}

              {/* Center Crest */}
              <circle cx="180" cy="180" r="54" fill="#FFFFFF" stroke="#DCE4EE" strokeWidth="2" />
              <image href="/logo.png" x="150" y="146" width="60" height="44" preserveAspectRatio="xMidYMid meet" />
              <text
                x="180"
                y="206"
                textAnchor="middle"
                fill="#0F2744"
                fontSize="9"
                fontWeight="800"
              >
                CASTINDO WAY
              </text>
            </svg>
            <p className="text-[11px] text-[#475D78] mt-2 text-center">
              Klik segmen nomor 01–07 pada roda akademi untuk menelusuri tiap pilar sistem pembinaan.
            </p>
          </div>

          {/* Right: Selected Pillar Highlight + Quick Navigation */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                Castindo Football Academy Blueprint · Pilar {selectedPillar.number}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0F2744] leading-tight">
                {selectedPillar.title}
              </h2>
              <p className="text-sm text-[#475D78] leading-relaxed">{selectedPillar.summary}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ACADEMY_WHEEL_PILLARS.map((pillar, idx) => {
                const isSelected = idx === selectedPillarIndex;
                return (
                  <button
                    key={pillar.number}
                    type="button"
                    onClick={() => handleSelectPillar(idx)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'bg-[#0F2744] text-white border-[#0F2744]'
                        : 'bg-[#F5F7FA] text-[#0F2744] border-[#DCE4EE] hover:border-[#1D4E89]'
                    }`}
                  >
                    <span
                      className={`font-mono text-xs font-extrabold px-2 py-1 rounded-lg shrink-0 ${
                        isSelected ? 'bg-[#1D4E89] text-white' : 'bg-white text-[#1D4E89]'
                      }`}
                    >
                      {pillar.number}
                    </span>
                    <span className="text-xs font-bold truncate">{pillar.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Section Tabs */}
      <div className="bg-white rounded-2xl border border-[#DCE4EE] p-3 flex flex-wrap gap-1.5">
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1D4E89] text-white'
                  : 'bg-[#F5F7FA] text-[#475D78] hover:text-[#0F2744]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Active Section Detailed Content */}
      {activeSection === 'philosophy' && (
        <section className="bg-white rounded-2xl border border-[#DCE4EE] p-6 space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              01 · Filosofi Bermain Castindo Football Academy
            </p>
            <h3 className="font-display text-xl font-extrabold text-[#0F2744] mt-0.5">
              Mengembangkan Pemain Cerdas, Berani, dan Mencintai Permainan
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {[
              {
                title: 'Penguasaan Bola Progresif',
                desc: 'Tim membangun serangan dari lini belakang dengan umpan terukur dan keberanian menerima bola di ruang sempit, bukan membuang bola secara acak.',
              },
              {
                title: 'Keberanian Duel 1v1 & Kreativitas',
                desc: 'Di usia dini (U-8 s.d. U-12), pemain didorong berani melewati lawan dalam situasi 1v1 serta mencoba solusi teknik di lapangan.',
              },
              {
                title: 'Pengambilan Keputusan Mandiri',
                desc: 'Pelatih tidak mengendalikan pemain seperti joystick dari pinggir lapangan; anak dibiasakan memindai situasi (scanning) dan memilih keputusan sendiri.',
              },
              {
                title: 'Karakter, Sportivitas & Respek',
                desc: 'Menang maupun kalah menjadi proses belajar. Disiplin waktu, kerja sama tim, dan respek kepada lawan serta wasit wajib dijaga.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-1.5"
              >
                <h4 className="font-display text-sm font-bold text-[#0F2744]">{item.title}</h4>
                <p className="text-[#475D78] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeSection === 'curriculum' && (
        <section className="bg-white rounded-2xl border border-[#DCE4EE] p-6 space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              02 · Kurikulum Latihan Terpadu
            </p>
            <h3 className="font-display text-xl font-extrabold text-[#0F2744] mt-0.5">
              Empat Pilar Latihan & Struktur Sesi 75 Menit
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            {[
              {
                pillar: 'Teknik Individual',
                items: [
                  'Ball mastery dua kaki',
                  'First touch berorientasi ruang',
                  'Passing akurat jarak pendek-menengah',
                  'Dribbling berubah arah & 1v1',
                ],
              },
              {
                pillar: 'Pemahaman Taktik',
                items: [
                  'Posisi terbuka saat menguasai bola',
                  'Prinsip lebar & kedalaman 7v7/9v9',
                  'Transisi menyerang <-> bertahan',
                  'Komunikasi & scanning lapangan',
                ],
              },
              {
                pillar: 'Motorik & Fisik',
                items: [
                  'Kelincahan & perubahan arah (marker)',
                  'Akselerasi 5–15 meter',
                  'Keseimbangan & koordinasi dasar',
                  'Kontrol beban Session-RPE',
                ],
              },
              {
                pillar: 'Mental & Karakter',
                items: [
                  'Fokus mendengar arahan pelatih',
                  'Bangkit setelah melakukan kesalahan',
                  'Komitmen hadir 3 sesi/minggu',
                  'Dukungan positif antar rekan setim',
                ],
              },
            ].map((col) => (
              <div
                key={col.pillar}
                className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-2.5"
              >
                <h4 className="font-display text-sm font-extrabold text-[#0F2744]">
                  {col.pillar}
                </h4>
                <ul className="space-y-1.5 text-[#475D78]">
                  {col.items.map((it) => (
                    <li key={it} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1D4E89] shrink-0 mt-0.5" />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] text-xs space-y-1.5">
            <div className="font-bold text-[#0F2744] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#1D4E89]" />
              <span>Alur Baku 1 Sesi Latihan (75 Menit):</span>
            </div>
            <p className="text-[#475D78] leading-relaxed">
              <strong>15m Arrival & Ball Mastery</strong> →{' '}
              <strong>20m Skill Theme & 1v1 Progression</strong> →{' '}
              <strong>30m Conditioned Small-Sided Game (4v4 / 7v7)</strong> →{' '}
              <strong>10m Cool-Down, Refleksi & Pencatatan RPE</strong>.
            </p>
          </div>
        </section>
      )}

      {activeSection === 'methodology' && (
        <section className="bg-white rounded-2xl border border-[#DCE4EE] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                03 · Metodologi Kepelatihan Castindo
              </p>
              <h3 className="font-display text-xl font-extrabold text-[#0F2744] mt-0.5">
                Pendekatan Game-Based & Umpan Balik Berbasis Bukti
              </h3>
            </div>
            {!isParent && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('education')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white text-xs font-bold cursor-pointer"
              >
                <span>Buka Coach Education</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-1.5">
              <h4 className="font-display text-sm font-bold text-[#0F2744]">
                1. High Ball-Contact Density
              </h4>
              <p className="text-[#475D78] leading-relaxed">
                Minimal antrean, kelompok latihan kecil (4–7 anak per zona), dan setiap anak aktif
                terlibat dengan bola sejak menit pertama tiba di lapangan.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-1.5">
              <h4 className="font-display text-sm font-bold text-[#0F2744]">
                2. Guided Discovery & Q&amp;A
              </h4>
              <p className="text-[#475D78] leading-relaxed">
                Pelatih menggunakan pertanyaan pemicu ("Ruang mana yang kosong?") dan coaching cues
                ringkas agar pemain membangun pemahaman taktik dari pengalaman langsung.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-1.5">
              <h4 className="font-display text-sm font-bold text-[#0F2744]">
                3. Data-Informed Load & Review
              </h4>
              <p className="text-[#475D78] leading-relaxed">
                Setiap sesi terhubung dengan presensi akurat, beban Foster Session-RPE (zona aman
                250–500 AU), dan observasi perkembangan minimal tiap 30 hari.
              </p>
            </div>
          </div>
        </section>
      )}

      {activeSection === 'age-groups' && (
        <section className="bg-white rounded-2xl border border-[#DCE4EE] p-6 space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              04 · Sistem Kelompok Usia Akademi
            </p>
            <h3 className="font-display text-xl font-extrabold text-[#0F2744] mt-0.5">
              Struktur Tim Aktif & Penjenjangan Usia Castindo
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {activeTeamsList.map((team) => {
              const memberCount = activePlayers.filter((p) => p.teamId === team.id).length;
              return (
                <div
                  key={team.id}
                  className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#1D4E89]">
                        {team.code} · {team.ageGroup}
                      </span>
                      <span className="font-bold text-[#0F2744] cfa-tabular">
                        {memberCount} atlet aktif
                      </span>
                    </div>
                    <h4 className="font-display text-base font-extrabold text-[#0F2744]">
                      {team.name}
                    </h4>
                    <p className="text-[#475D78] leading-relaxed">
                      {team.description || 'Kelompok pembinaan terstruktur Castindo.'}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[#DCE4EE] flex items-center justify-between text-[11px] text-[#475D78] cfa-tabular">
                    <span>Format: <strong className="text-[#0F2744]">{team.format}</strong></span>
                    <span>
                      Frekuensi: <strong className="text-[#0F2744]">{team.weeklySessionsCount}x / mgg</strong>
                    </span>
                    <span>
                      Kode: <strong className="text-[#0F2744]">{team.code}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeSection === 'standards' && (
        <section className="bg-white rounded-2xl border border-[#DCE4EE] p-6 space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
              05 · Standar Perkembangan Pemain
            </p>
            <h3 className="font-display text-xl font-extrabold text-[#0F2744] mt-0.5">
              Rubrik Observasi Skala 1–4 & Siklus Peninjauan LTAD
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
            {[
              {
                score: 'Skor 1',
                title: 'Perlu Banyak Dukungan',
                desc: 'Masih membutuhkan demonstrasi ulang dan pendampingan intensif pelatih dalam situasi dasar.',
              },
              {
                score: 'Skor 2',
                title: 'Mulai Berkembang',
                desc: 'Memahami konsep teknik namun eksekusi masih belum stabil saat mendapat tekanan lawan.',
              },
              {
                score: 'Skor 3',
                title: 'Cukup Konsisten',
                desc: 'Mampu menerapkan keterampilan dan keputusan dasar secara konsisten dalam latihan & 7v7.',
              },
              {
                score: 'Skor 4',
                title: 'Konsisten & Adaptif',
                desc: 'Mandiri mengambil keputusan efektif dan mengadaptasi teknik di bawah tekanan pertandingan nyata.',
              },
            ].map((rubric) => (
              <div
                key={rubric.score}
                className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-1.5"
              >
                <div className="font-mono text-xs font-extrabold text-[#1D4E89]">
                  {rubric.score}
                </div>
                <h4 className="font-display text-sm font-bold text-[#0F2744]">{rubric.title}</h4>
                <p className="text-[#475D78] leading-relaxed">{rubric.desc}</p>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] text-xs text-[#0F2744] space-y-1">
            <strong>Siklus LTAD & Tes Motorik:</strong> Evaluasi teknik-taktik diperbarui setiap
            30 hari, sedangkan Target Individu (LTAD) dan Tes Motorik Marker (kelincahan,
            akselerasi, keseimbangan) dievaluasi dalam siklus 4–8 minggu.
          </div>
        </section>
      )}

      {activeSection === 'promotion' && (
        <section className="bg-white rounded-2xl border border-[#DCE4EE] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1D4E89]">
                06 · Kriteria Promosi Tim B → Tim A
              </p>
              <h3 className="font-display text-xl font-extrabold text-[#0F2744] mt-0.5">
                7 Indikator Resmi & Alur Observasi Kesiapan Tim A
              </h3>
            </div>
            {!isParent && onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('promotion')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D4E89] hover:bg-[#163C6B] text-white text-xs font-bold cursor-pointer"
              >
                <span>Buka Panel Evaluasi Promosi</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              {
                no: '01',
                name: 'Teknik Dalam Tekanan',
                desc: 'Kontrol pertama, dribbling, dan passing tetap akurat saat ditekan lawan aktif.',
              },
              {
                no: '02',
                name: 'Pemahaman Taktis 7v7 Tim A',
                desc: 'Mengerti peran posisi, membuka ruang, serta transisi menyerang ke bertahan.',
              },
              {
                no: '03',
                name: 'Pengambilan Keputusan',
                desc: 'Memilih kapan menggiring, mengoper, atau menembak secara efektif dan cepat.',
              },
              {
                no: '04',
                name: 'Tuntutan Motorik & Fisik',
                desc: 'Keseimbangan, akselerasi, dan kelincahan memadai untuk tempo permainan Tim A.',
              },
              {
                no: '05',
                name: 'Konsistensi Performa',
                desc: 'Menunjukkan standar permainan stabil lintas sesi latihan dan uji tanding.',
              },
              {
                no: '06',
                name: 'Sikap Belajar & Sportivitas',
                desc: 'Terbuka menerima masukan pelatih, disiplin, dan mendukung rekan satu tim.',
              },
              {
                no: '07',
                name: 'Adaptasi Intensitas',
                desc: 'Mampu menjaga kualitas teknik ketika tempo dan intensitas beban latihan meningkat.',
              },
            ].map((ind) => (
              <div
                key={ind.no}
                className="p-4 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] space-y-1.5"
              >
                <span className="font-mono text-xs font-extrabold text-[#1D4E89]">{ind.no}</span>
                <h4 className="font-display text-sm font-bold text-[#0F2744]">{ind.name}</h4>
                <p className="text-[#475D78] leading-relaxed">{ind.desc}</p>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-[#EEF4FB] border border-[#C7D8EC] text-xs text-[#0F2744] leading-relaxed">
            <strong>Protokol Musyawarah Staf:</strong> Promosi bukan pemeringkatan kaku, melainkan
            transisi pembinaan yang diputuskan bersama oleh minimal 2 pelatih. Kandidat yang
            memenuhi standar diajak mengikuti <strong>Sesi Observasi Tim A</strong> sebelum
            penyesuaian kelompok tim permanen.
          </div>
        </section>
      )}
    </div>
  );
};
