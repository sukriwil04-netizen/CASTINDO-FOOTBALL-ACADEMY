import React from 'react';
import type { EquipmentKind } from '../../types/database.ts';

export interface EquipmentCatalogItem {
  id: EquipmentKind;
  label: string;
}

export const EQUIPMENT_CATALOG: EquipmentCatalogItem[] = [
  // Row 1
  { id: 'ball_classic', label: 'Bola Sepak Klasik' },
  { id: 'ball_blue', label: 'Bola Sepak Biru' },
  { id: 'ball_red', label: 'Bola Sepak Merah' },
  { id: 'cone_orange', label: 'Cone Oranye' },
  { id: 'cone_blue', label: 'Cone Biru' },
  // Row 2
  { id: 'cone_red', label: 'Cone Merah' },
  { id: 'cone_yellow', label: 'Cone Kuning' },
  { id: 'pole_red', label: 'Tiang Slalom Merah' },
  { id: 'pole_yellow', label: 'Tiang Slalom Kuning' },
  { id: 'pole_white', label: 'Tiang Slalom Putih' },
  // Row 3
  { id: 'flag_red', label: 'Bendera Sudut Merah' },
  { id: 'flag_yellow', label: 'Bendera Sudut Kuning' },
  { id: 'flag_white', label: 'Bendera Sudut Putih' },
  { id: 'stick_red', label: 'Tongkat Target Merah' },
  { id: 'stick_yellow', label: 'Tongkat Target Kuning' },
  // Row 4
  { id: 'stick_white', label: 'Tongkat Target Putih' },
  { id: 'disc_red', label: 'Marker Kerucut Merah' },
  { id: 'disc_blue', label: 'Marker Kerucut Biru' },
  { id: 'disc_yellow', label: 'Marker Kerucut Kuning' },
  { id: 'disc_white', label: 'Marker Kerucut Putih' },
  // Row 5
  { id: 'ring_red', label: 'Cincin Agility Merah' },
  { id: 'ring_blue', label: 'Cincin Agility Biru' },
  { id: 'ring_yellow', label: 'Cincin Agility Kuning' },
  { id: 'ring_white', label: 'Cincin Agility Putih' },
  { id: 'ladder_red_black', label: 'Tangga Agility Merah-Hitam' },
  // Row 6
  { id: 'ladder_yellow', label: 'Tangga Agility Kuning' },
  { id: 'ladder_red', label: 'Tangga Agility Merah' },
  { id: 'ladder_tan', label: 'Tangga Agility Cokelat' },
  { id: 'mannequin_yellow', label: 'Manekin Free Kick Kuning' },
  { id: 'mannequin_red_yellow', label: 'Manekin Free Kick Merah' },
  // Row 7
  { id: 'mannequin_red_black', label: 'Manekin Tembok Merah-Hitam' },
  { id: 'goal_flat', label: 'Gawang Mini Datar' },
  { id: 'rebounder_left', label: 'Jaring Rebounder Kiri' },
  { id: 'rebounder_right', label: 'Jaring Rebounder Kanan' },
  { id: 'popup_goal_left', label: 'Gawang Pop-Up Kiri' },
  // Row 8
  { id: 'popup_goal_right', label: 'Gawang Pop-Up Kanan' },
  { id: 'rebounder_yellow', label: 'Gawang Rebounder Kuning' },
  { id: 'marker_c_black', label: 'Disk Zona C Hitam' },
  { id: 'marker_c_brown', label: 'Disk Zona C Cokelat' },
  { id: 'marker_c_gold', label: 'Disk Zona C Emas' },
  // Row 9
  { id: 'hurdle_wood_ladder', label: 'Rintangan Tangga Kayu' },
  { id: 'box_wood_h', label: 'Papan Lompat Horizontal' },
  { id: 'box_wood_v', label: 'Papan Lompat Vertikal' },
  { id: 'bench_wood', label: 'Bangku / Tumpuan Latihan' },
  { id: 'passing_arc', label: 'Gawang Passing / Hurdle' },
  // Row 10
  { id: 'hurdle_white_1', label: 'Hurdle Rendah Putih A' },
  { id: 'hurdle_white_2', label: 'Hurdle Rendah Putih B' },
  { id: 'target_grid', label: 'Jaring Target / Kotak' },
  { id: 'dumbbell', label: 'Beban / Dumbbell' },
  { id: 'trampoline', label: 'Mini Trampolin Rebounder' },
  // Row 11
  { id: 'mat_blue', label: 'Matras Koordinasi' },
  { id: 'ball_tennis', label: 'Bola Tenis Reaksi' },
  { id: 'ball_volleyball', label: 'Bola Voli' },
  { id: 'ball_basket', label: 'Bola Basket' },
  { id: 'ball_futsal', label: 'Bola Latihan Putih' },
  // Row 12
  { id: 'ball_red_futsal', label: 'Bola Futsal Merah' },
  { id: 'puck_black', label: 'Puck / Pemberat Hitam' },
  { id: 'ball_american', label: 'Bola Oval Cokelat' },
  { id: 'ball_rugby', label: 'Bola Rugby Putih' },
  { id: 'ball_golf', label: 'Bola Reaksi Kecil Putih' },
];

export const EquipmentSvgArtwork: React.FC<{ kind: EquipmentKind }> = ({ kind }) => {
  switch (kind) {
    case 'ball_classic':
    case 'ball_blue':
    case 'ball_red': {
      const patchColor =
        kind === 'ball_blue' ? '#0EA5E9' : kind === 'ball_red' ? '#DC2626' : '#1E293B';
      return (
        <g>
          <circle cx="0" cy="0" r="14" fill="#F8FAFC" stroke="#1E293B" strokeWidth="1.5" />
          <polygon points="0,-5 4.8,-1.5 3,4.2 -3,4.2 -4.8,-1.5" fill={patchColor} />
          <polygon points="0,-14 3.5,-11 -3.5,-11" fill={patchColor} />
          <polygon points="13,-3 10,-6 10,1 13,2" fill={patchColor} />
          <polygon points="-13,-3 -10,-6 -10,1 -13,2" fill={patchColor} />
          <polygon points="6,13 2,10 8,8" fill={patchColor} />
          <polygon points="-6,13 -2,10 -8,8" fill={patchColor} />
        </g>
      );
    }

    case 'cone_orange':
    case 'cone_blue':
    case 'cone_red':
    case 'cone_yellow': {
      const c =
        kind === 'cone_orange'
          ? '#F97316'
          : kind === 'cone_blue'
          ? '#2563EB'
          : kind === 'cone_red'
          ? '#DC2626'
          : '#EAB308';
      return (
        <g>
          <ellipse cx="0" cy="11" rx="13" ry="5" fill={c} stroke="#0F172A" strokeWidth="1" />
          <polygon points="-9,10 -2.5,-13 2.5,-13 9,10" fill={c} stroke="#0F172A" strokeWidth="1" />
          <polygon points="-6.2,1 -4.6,-5 4.6,-5 6.2,1" fill="#FFFFFF" opacity="0.92" />
        </g>
      );
    }

    case 'pole_red':
    case 'pole_yellow':
    case 'pole_white': {
      const c =
        kind === 'pole_red' ? '#DC2626' : kind === 'pole_yellow' ? '#EAB308' : '#F1F5F9';
      return (
        <g>
          <ellipse cx="0" cy="13" rx="8" ry="3.2" fill="#CBD5E1" stroke="#334155" strokeWidth="1" />
          <rect x="-2.2" y="-15" width="4.4" height="28" rx="2" fill={c} stroke="#0F172A" strokeWidth="0.9" />
        </g>
      );
    }

    case 'flag_red':
    case 'flag_yellow':
    case 'flag_white': {
      const c =
        kind === 'flag_red' ? '#DC2626' : kind === 'flag_yellow' ? '#FACC15' : '#F8FAFC';
      return (
        <g>
          <ellipse cx="-4" cy="13" rx="7" ry="3" fill={c} stroke="#334155" strokeWidth="1" />
          <rect x="-5.5" y="-15" width="3" height="28" rx="1.2" fill="#E2E8F0" stroke="#334155" strokeWidth="0.8" />
          <polygon points="-2.5,-14 13,-9 -2.5,-3" fill={c} stroke="#334155" strokeWidth="0.9" />
        </g>
      );
    }

    case 'stick_red':
    case 'stick_yellow':
    case 'stick_white': {
      const c =
        kind === 'stick_red' ? '#DC2626' : kind === 'stick_yellow' ? '#EAB308' : '#F8FAFC';
      return (
        <rect x="-2.4" y="-15" width="4.8" height="30" rx="2.4" fill={c} stroke="#0F172A" strokeWidth="0.9" />
      );
    }

    case 'disc_red':
    case 'disc_blue':
    case 'disc_yellow':
    case 'disc_white': {
      const c =
        kind === 'disc_red'
          ? '#DC2626'
          : kind === 'disc_blue'
          ? '#2563EB'
          : kind === 'disc_yellow'
          ? '#EAB308'
          : '#F8FAFC';
      return (
        <g>
          <ellipse cx="0" cy="4" rx="14" ry="6.5" fill={c} stroke="#0F172A" strokeWidth="1" />
          <polygon points="-13,3 -4.5,-5.5 4.5,-5.5 13,3" fill={c} />
          <ellipse cx="0" cy="-5" rx="4.5" ry="2" fill="#0F172A" opacity="0.28" />
        </g>
      );
    }

    case 'ring_red':
    case 'ring_blue':
    case 'ring_yellow':
    case 'ring_white': {
      const c =
        kind === 'ring_red'
          ? '#DC2626'
          : kind === 'ring_blue'
          ? '#2563EB'
          : kind === 'ring_yellow'
          ? '#FACC15'
          : '#F8FAFC';
      return (
        <ellipse cx="0" cy="0" rx="15" ry="9" fill="none" stroke={c} strokeWidth="3.2" />
      );
    }

    case 'ladder_red_black':
    case 'ladder_yellow':
    case 'ladder_red':
    case 'ladder_tan': {
      const rung =
        kind === 'ladder_red_black'
          ? '#EF4444'
          : kind === 'ladder_yellow'
          ? '#FACC15'
          : kind === 'ladder_red'
          ? '#DC2626'
          : '#D4B483';
      const rail = kind === 'ladder_red_black' ? '#1E293B' : rung;
      return (
        <g>
          <line x1="-8" y1="-16" x2="-8" y2="16" stroke={rail} strokeWidth="2.2" />
          <line x1="8" y1="-16" x2="8" y2="16" stroke={rail} strokeWidth="2.2" />
          {[-12, -6, 0, 6, 12].map((y) => (
            <line key={y} x1="-8" y1={y} x2="8" y2={y} stroke={rung} strokeWidth="2" />
          ))}
        </g>
      );
    }

    case 'mannequin_yellow':
    case 'mannequin_red_yellow':
    case 'mannequin_red_black': {
      const body =
        kind === 'mannequin_yellow'
          ? '#FACC15'
          : kind === 'mannequin_red_yellow'
          ? '#EF4444'
          : '#DC2626';
      const border = kind === 'mannequin_yellow' ? '#1E293B' : '#FACC15';
      return (
        <g>
          <circle cx="0" cy="-12" r="4" fill={body} stroke={border} strokeWidth="1" />
          <path d="M-8,-6 L8,-6 L6,6 L-6,6 Z" fill={body} stroke={border} strokeWidth="1" />
          <rect x="-5" y="6" width="4" height="9" fill={kind === 'mannequin_red_black' ? '#0F172A' : body} stroke={border} strokeWidth="0.9" />
          <rect x="1" y="6" width="4" height="9" fill={kind === 'mannequin_red_black' ? '#0F172A' : body} stroke={border} strokeWidth="0.9" />
        </g>
      );
    }

    case 'goal_flat':
      return (
        <g>
          <polyline points="-15,10 -15,-9 15,-9 15,10" fill="none" stroke="#F8FAFC" strokeWidth="3.2" strokeLinejoin="round" />
          <polygon points="-15,10 -11,4 -11,-9 -15,-9" fill="#CBD5E1" opacity="0.55" />
          <polygon points="15,10 11,4 11,-9 15,-9" fill="#CBD5E1" opacity="0.55" />
        </g>
      );

    case 'rebounder_left':
    case 'rebounder_right': {
      const flip = kind === 'rebounder_right' ? -1 : 1;
      return (
        <g transform={`scale(${flip}, 1)`}>
          <rect x="-6" y="-15" width="12" height="30" rx="1.5" fill="rgba(255,255,255,0.22)" stroke="#E2E8F0" strokeWidth="2" />
          {[-10, -5, 0, 5, 10].map((y) => (
            <line key={y} x1="-6" y1={y} x2="6" y2={y} stroke="#CBD5E1" strokeWidth="0.8" />
          ))}
          <line x1="0" y1="-15" x2="0" y2="15" stroke="#CBD5E1" strokeWidth="0.8" />
        </g>
      );
    }

    case 'popup_goal_left':
    case 'popup_goal_right': {
      const flip = kind === 'popup_goal_right' ? -1 : 1;
      return (
        <g transform={`scale(${flip}, 1)`}>
          <polygon points="-13,-12 7,-14 14,-2 8,14 -13,10" fill="rgba(255,255,255,0.24)" stroke="#F8FAFC" strokeWidth="2" strokeLinejoin="round" />
          <line x1="-13" y1="-12" x2="14" y2="-2" stroke="#E2E8F0" strokeWidth="1" />
          <line x1="7" y1="-14" x2="8" y2="14" stroke="#E2E8F0" strokeWidth="1" />
        </g>
      );
    }

    case 'rebounder_yellow':
      return (
        <g>
          <polygon points="-14,10 -6,-11 14,-11 10,10" fill="rgba(250,204,21,0.25)" stroke="#FACC15" strokeWidth="2.2" />
          <line x1="-10" y1="0" x2="12" y2="0" stroke="#FDE047" strokeWidth="1" />
          <line x1="2" y1="-11" x2="0" y2="10" stroke="#FDE047" strokeWidth="1" />
        </g>
      );

    case 'marker_c_black':
    case 'marker_c_brown':
    case 'marker_c_gold': {
      const bg =
        kind === 'marker_c_black'
          ? '#111827'
          : kind === 'marker_c_brown'
          ? '#78350F'
          : '#CA8A04';
      const fg = kind === 'marker_c_black' ? '#FACC15' : '#FFFFFF';
      return (
        <g>
          <circle cx="0" cy="0" r="14" fill={bg} stroke={fg} strokeWidth="2" />
          <text
            x="0"
            y="5"
            textAnchor="middle"
            fill={fg}
            fontSize="15"
            fontWeight="800"
            fontFamily="sans-serif"
          >
            C
          </text>
        </g>
      );
    }

    case 'hurdle_wood_ladder':
      return (
        <g>
          <rect x="-14" y="-6" width="28" height="12" rx="1.5" fill="none" stroke="#B45309" strokeWidth="2.4" />
          {[-8, -2, 4, 10].map((x) => (
            <line key={x} x1={x} y1="-6" x2={x} y2="6" stroke="#D97706" strokeWidth="2" />
          ))}
        </g>
      );

    case 'box_wood_h':
      return (
        <rect x="-15" y="-9" width="30" height="18" rx="2" fill="#B45309" stroke="#F59E0B" strokeWidth="1.5" />
      );

    case 'box_wood_v':
      return (
        <rect x="-9" y="-15" width="18" height="30" rx="2" fill="#B45309" stroke="#F59E0B" strokeWidth="1.5" />
      );

    case 'bench_wood':
      return (
        <g>
          <rect x="-15" y="-5" width="30" height="6" rx="1" fill="#D97706" stroke="#78350F" strokeWidth="1" />
          <rect x="-11" y="1" width="3.5" height="8" fill="#78350F" />
          <rect x="7.5" y="1" width="3.5" height="8" fill="#78350F" />
        </g>
      );

    case 'passing_arc':
      return (
        <g>
          <rect x="-13" y="-7" width="5" height="19" rx="1.5" fill="#92400E" />
          <rect x="8" y="-7" width="5" height="19" rx="1.5" fill="#92400E" />
          <line x1="-11" y1="-2" x2="11" y2="-2" stroke="#1E293B" strokeWidth="3.5" />
        </g>
      );

    case 'hurdle_white_1':
    case 'hurdle_white_2':
      return (
        <g>
          <line x1="-14" y1="0" x2="14" y2="0" stroke="#F8FAFC" strokeWidth="4" strokeLinecap="round" />
          <line x1="-10" y1="0" x2="-10" y2="8" stroke="#CBD5E1" strokeWidth="2.5" />
          <line x1="10" y1="0" x2="10" y2="8" stroke="#CBD5E1" strokeWidth="2.5" />
        </g>
      );

    case 'target_grid':
      return (
        <g>
          <rect x="-14" y="-14" width="28" height="28" fill="rgba(15,23,42,0.45)" stroke="#94A3B8" strokeWidth="2" />
          <line x1="-5" y1="-14" x2="-5" y2="14" stroke="#94A3B8" strokeWidth="1.2" />
          <line x1="5" y1="-14" x2="5" y2="14" stroke="#94A3B8" strokeWidth="1.2" />
          <line x1="-14" y1="-5" x2="14" y2="-5" stroke="#94A3B8" strokeWidth="1.2" />
          <line x1="-14" y1="5" x2="14" y2="5" stroke="#94A3B8" strokeWidth="1.2" />
        </g>
      );

    case 'dumbbell':
      return (
        <g>
          <rect x="-14" y="-7" width="4" height="14" rx="1.2" fill="#475569" stroke="#CBD5E1" strokeWidth="0.9" />
          <rect x="10" y="-7" width="4" height="14" rx="1.2" fill="#475569" stroke="#CBD5E1" strokeWidth="0.9" />
          <rect x="-10" y="-9" width="3.5" height="18" rx="1" fill="#334155" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="6.5" y="-9" width="3.5" height="18" rx="1" fill="#334155" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="-6.5" y="-2" width="13" height="4" fill="#CBD5E1" />
        </g>
      );

    case 'trampoline':
      return (
        <g>
          <circle cx="0" cy="0" r="14" fill="#1E293B" stroke="#38BDF8" strokeWidth="3.5" />
          <circle cx="0" cy="0" r="9.5" fill="#0F172A" stroke="#64748B" strokeWidth="1" />
        </g>
      );

    case 'mat_blue':
      return (
        <rect x="-15" y="-9" width="30" height="18" rx="2" fill="#64748B" stroke="#94A3B8" strokeWidth="1.4" />
      );

    case 'ball_tennis':
      return (
        <g>
          <circle cx="0" cy="0" r="12" fill="#A3E635" stroke="#3F6212" strokeWidth="1.2" />
          <path d="M-8,-8 Q0,0 -8,8" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M8,-8 Q0,0 8,8" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
        </g>
      );

    case 'ball_volleyball':
      return (
        <g>
          <circle cx="0" cy="0" r="13" fill="#FACC15" stroke="#1E3A8A" strokeWidth="1.2" />
          <path d="M-12,-4 Q0,-10 12,-4" fill="none" stroke="#2563EB" strokeWidth="3" />
          <path d="M-10,7 Q0,1 10,7" fill="none" stroke="#2563EB" strokeWidth="3" />
        </g>
      );

    case 'ball_basket':
      return (
        <g>
          <circle cx="0" cy="0" r="13" fill="#EA580C" stroke="#431407" strokeWidth="1.3" />
          <line x1="-13" y1="0" x2="13" y2="0" stroke="#431407" strokeWidth="1.2" />
          <line x1="0" y1="-13" x2="0" y2="13" stroke="#431407" strokeWidth="1.2" />
          <path d="M-9,-9 Q-2,0 -9,9" fill="none" stroke="#431407" strokeWidth="1.2" />
          <path d="M9,-9 Q2,0 9,9" fill="none" stroke="#431407" strokeWidth="1.2" />
        </g>
      );

    case 'ball_futsal':
    case 'ball_red_futsal': {
      const accent = kind === 'ball_red_futsal' ? '#DC2626' : '#EF4444';
      return (
        <g>
          <circle
            cx="0"
            cy="0"
            r="13"
            fill={kind === 'ball_red_futsal' ? '#EF4444' : '#F8FAFC'}
            stroke="#1E293B"
            strokeWidth="1.2"
          />
          <ellipse cx="0" cy="0" rx="8" ry="5" fill="none" stroke={kind === 'ball_red_futsal' ? '#F8FAFC' : accent} strokeWidth="2" />
        </g>
      );
    }

    case 'puck_black':
      return (
        <g>
          <ellipse cx="0" cy="2" rx="13" ry="7" fill="#0F172A" stroke="#334155" strokeWidth="1.2" />
          <ellipse cx="0" cy="-1" rx="13" ry="6" fill="#1E293B" stroke="#475569" strokeWidth="1" />
        </g>
      );

    case 'ball_american':
      return (
        <g transform="rotate(-32)">
          <ellipse cx="0" cy="0" rx="15" ry="9" fill="#9A3412" stroke="#431407" strokeWidth="1.2" />
          <line x1="-6" y1="0" x2="6" y2="0" stroke="#FFFFFF" strokeWidth="1.8" />
          <line x1="-3" y1="-3" x2="-3" y2="3" stroke="#FFFFFF" strokeWidth="1.4" />
          <line x1="0" y1="-3" x2="0" y2="3" stroke="#FFFFFF" strokeWidth="1.4" />
          <line x1="3" y1="-3" x2="3" y2="3" stroke="#FFFFFF" strokeWidth="1.4" />
        </g>
      );

    case 'ball_rugby':
      return (
        <g transform="rotate(-32)">
          <ellipse cx="0" cy="0" rx="15" ry="9.5" fill="#F8FAFC" stroke="#1E293B" strokeWidth="1.2" />
          <path d="M-11,-5 Q0,-1 11,-5" fill="none" stroke="#1D4ED8" strokeWidth="2.5" />
          <path d="M-11,5 Q0,1 11,5" fill="none" stroke="#DC2626" strokeWidth="2.5" />
        </g>
      );

    case 'ball_golf':
    default:
      return (
        <g>
          <circle cx="0" cy="0" r="10" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.2" />
          <circle cx="-3" cy="-3" r="1" fill="#CBD5E1" />
          <circle cx="2" cy="-4" r="1" fill="#CBD5E1" />
          <circle cx="-4" cy="2" r="1" fill="#CBD5E1" />
          <circle cx="3" cy="2" r="1" fill="#CBD5E1" />
        </g>
      );
  }
};
