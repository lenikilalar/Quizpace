'use client';

import { Download } from 'lucide-react';
import type { RankedEntry } from './PodiumSection';

interface LeaderboardTableProps {
  entries: RankedEntry[];
  totalQuestions: number;
  quizTitle: string;
  classNameLabel: string;
  showExportCsv?: boolean;
}

export function LeaderboardTable({
  entries,
  totalQuestions,
  quizTitle,
  classNameLabel,
  showExportCsv = true,
}: LeaderboardTableProps) {
  function handleExportCsv() {
    const header = ['Peringkat', 'Nama Peserta', 'Jumlah Benar', 'Total Soal', 'Skor'];
    const rows = entries.map((p, idx) => [
      String(idx + 1),
      `"${p.name.replace(/"/g, '""')}"`,
      String(p.correct_count),
      String(totalQuestions),
      String(p.score),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeFile = `${quizTitle}-${classNameLabel}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    link.href = url;
    link.download = `nilai-${safeFile || 'quizpace'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {showExportCsv && entries.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-[#4B3FE4]/30 bg-[#ECEBFF] px-4 py-2 text-xs sm:text-sm font-semibold text-[#4B3FE4] hover:bg-[#E0DEFF] transition"
          >
            <Download className="h-4 w-4" />
            <span>Unduh Nilai (CSV)</span>
          </button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 text-xs font-bold uppercase tracking-wider text-slate-500">
              <th className="py-3 px-4 w-20">Peringkat</th>
              <th className="py-3 px-4">Nama Peserta</th>
              <th className="py-3 px-4 text-center">Jumlah Benar</th>
              <th className="py-3 px-4 text-right">Skor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm sm:text-base">
            {entries.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  Belum ada peserta pada sesi ini.
                </td>
              </tr>
            ) : (
              entries.map((p, idx) => {
                const rank = idx + 1;
                return (
                  <tr
                    key={p.id}
                    className={
                      rank <= 3 ? 'bg-[#F5F5FF]/60 font-semibold' : ''
                    }
                  >
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-xl text-sm font-extrabold ${
                          rank === 1
                            ? 'bg-amber-400 text-amber-950'
                            : rank === 2
                            ? 'bg-slate-200 text-slate-800'
                            : rank === 3
                            ? 'bg-orange-200 text-orange-900'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {rank}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#18182F]">
                      {p.name}
                    </td>
                    <td className="py-3.5 px-4 text-center text-slate-700">
                      {p.correct_count} / {totalQuestions}
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-[#4B3FE4]">
                      {p.score.toLocaleString('id-ID')}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
