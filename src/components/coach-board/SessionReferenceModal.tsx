import React from 'react';
import { Calendar, Clock, MapPin, Users, UserCheck, Wrench, X, ExternalLink, Layers } from 'lucide-react';
import type { Team, TrainingSession } from '../../types/database.ts';
import { formatIndonesianDate } from '../../utils/formatters.ts';
import { resolveTeamLabel } from '../../utils/coachBoardSessionLink.ts';

interface SessionReferenceModalProps {
  session: TrainingSession | null;
  missingSessionId?: string | null;
  teams: Team[];
  linkedBoardsCount?: number;
  onClose: () => void;
  onNavigateToSessions?: (sessionId: string) => void;
}

export const SessionReferenceModal: React.FC<SessionReferenceModalProps> = ({
  session,
  missingSessionId,
  teams,
  linkedBoardsCount = 0,
  onClose,
  onNavigateToSessions,
}) => {
  if (!session && !missingSessionId) return null;

  const teamLabel = session ? resolveTeamLabel(session.teamId, teams) : '';
  const statusLabel =
    session?.status === 'completed'
      ? 'Selesai'
      : session?.status === 'cancelled'
      ? 'Dibatalkan'
      : 'Terjadwal';

  return (
    <div className="fixed inset-0 z-50 bg-[#071426]/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white text-[#0F2744] rounded-2xl border border-[#DCE4EE] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0F2744] text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white/15 text-[#BFDBFE]">
                {session?.id || missingSessionId}
              </span>
              {session && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#1D4E89] text-white">
                  {statusLabel}
                </span>
              )}
            </div>
            <h3 className="font-display text-base font-extrabold mt-1.5 leading-snug">
              {session ? session.focus : 'Referensi Sesi Tidak Ditemukan'}
            </h3>
            <p className="text-[11px] text-[#C7DCF2] mt-0.5">
              Data referensi langsung dari modul Manajemen Sesi Latihan (tanpa duplikasi data)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail sesi"
            className="p-1.5 rounded-lg text-[#C7DCF2] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {session ? (
          <div className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-[#1D4E89] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">Tanggal</div>
                  <div className="font-bold text-[#0F2744] mt-0.5">
                    {formatIndonesianDate(session.date, 'full')}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#1D4E89] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">Waktu &amp; Durasi</div>
                  <div className="font-bold text-[#0F2744] mt-0.5">
                    {session.time || '—'} · {session.plannedDurationMinutes || session.actualDurationMinutes || 75} menit
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] flex items-start gap-2.5">
                <Users className="w-4 h-4 text-[#1D4E89] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">Tim</div>
                  <div className="font-bold text-[#0F2744] mt-0.5">{teamLabel}</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] flex items-start gap-2.5">
                <UserCheck className="w-4 h-4 text-[#1D4E89] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">Pelatih</div>
                  <div className="font-bold text-[#0F2744] mt-0.5">{session.coachName || '—'}</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#1D4E89] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">Lokasi</div>
                  <div className="font-bold text-[#0F2744] mt-0.5">
                    {session.location || 'Lapangan Utama Castindo'}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#DCE4EE] flex items-start gap-2.5">
                <Wrench className="w-4 h-4 text-[#1D4E89] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">Peralatan</div>
                  <div className="font-bold text-[#0F2744] mt-0.5">{session.equipment || '—'}</div>
                </div>
              </div>
            </div>

            {session.objective && (
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">
                  Tujuan Sesi
                </div>
                <p className="text-xs text-[#334E68] leading-relaxed bg-[#EEF4FB]/70 border border-[#C7D8EC] rounded-xl p-3">
                  {session.objective}
                </p>
              </div>
            )}

            {session.drillDescription && (
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#627D98]">
                  Rencana Aktivitas Drill
                </div>
                <p className="text-[11px] font-mono text-[#334E68] leading-relaxed bg-[#F5F7FA] border border-[#DCE4EE] rounded-xl p-3 whitespace-pre-line">
                  {session.drillDescription}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[#DCE4EE] text-[11px] text-[#475D78]">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Layers className="w-3.5 h-3.5 text-[#1D4E89]" />
                <span>{linkedBoardsCount} papan taktik terhubung ke sesi ini</span>
              </span>
            </div>
          </div>
        ) : (
          <div className="p-5 text-xs text-[#475D78] space-y-2">
            <p>
              Sesi dengan ID <code className="font-mono font-bold text-[#0F2744]">{missingSessionId}</code> tidak
              ditemukan pada daftar sesi aktif Anda (kemungkinan telah dihapus atau berada di luar cakupan tim).
            </p>
            <p>
              Anda tetap dapat membuka papan taktik ini dan memperbarui atau melepas tautan sesinya melalui tombol <strong>Simpan</strong>.
            </p>
          </div>
        )}

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#DCE4EE] flex items-center justify-end gap-2">
          {session && onNavigateToSessions && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateToSessions(session.id);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-[#EEF4FB] hover:bg-[#DCE9F8] text-[#0F2744] border border-[#C7D8EC] cursor-pointer transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#1D4E89]" />
              <span>Buka Modul Sesi Latihan</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold rounded-xl bg-[#0F2744] hover:bg-[#163C6B] text-white cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
