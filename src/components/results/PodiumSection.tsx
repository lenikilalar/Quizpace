import { Trophy } from 'lucide-react';

export interface RankedEntry {
  id: string;
  name: string;
  score: number;
  correct_count: number;
}

interface PodiumSectionProps {
  entries: RankedEntry[];
  totalQuestions: number;
  classNameLabel?: string;
  quizTitle?: string;
}

export function PodiumSection({
  entries,
  totalQuestions,
  classNameLabel,
  quizTitle,
}: PodiumSectionProps) {
  const slots = [
    {
      rank: 2,
      item: entries[1],
      height: 'h-36 sm:h-44',
      color: 'bg-[#1D5FCC]',
      medal: 'bg-slate-200 text-slate-800',
    },
    {
      rank: 1,
      item: entries[0],
      height: 'h-48 sm:h-56',
      color: 'bg-[#4B3FE4]',
      medal: 'bg-amber-400 text-amber-950',
    },
    {
      rank: 3,
      item: entries[2],
      height: 'h-28 sm:h-36',
      color: 'bg-[#1E129B]',
      medal: 'bg-orange-200 text-orange-900',
    },
  ];

  return (
    <div className="rounded-3xl bg-white p-7 sm:p-10 shadow-sm border border-indigo-100/80 text-center space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-4 py-1.5 text-xs font-bold text-amber-700">
          <Trophy className="h-4 w-4" />
          Podium 3 Besar{classNameLabel ? ` · ${classNameLabel}` : ''}
        </span>
        <h2 className="mt-3 text-2xl sm:text-4xl font-extrabold text-[#18182F]">
          Selamat kepada Para Juara!
        </h2>
        {quizTitle && (
          <p className="mt-1 text-sm text-slate-500">{quizTitle}</p>
        )}
      </div>

      <div className="mx-auto max-w-3xl grid grid-cols-3 gap-3 sm:gap-6 items-end pt-4">
        {slots.map((slot) => (
          <div
            key={slot.rank}
            className="flex flex-col items-center justify-end"
          >
            {slot.item ? (
              <>
                <div className="mb-3 text-center px-1">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-black shadow-2xs ${slot.medal}`}
                  >
                    {slot.rank}
                  </span>
                  <p className="mt-2 text-base sm:text-xl font-extrabold text-[#18182F] break-words">
                    {slot.item.name}
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-[#4B3FE4]">
                    {slot.item.score.toLocaleString('id-ID')} poin
                  </p>
                  <p className="text-xs text-slate-500">
                    {slot.item.correct_count}/{totalQuestions} benar
                  </p>
                </div>
                <div
                  className={`w-full rounded-t-3xl ${slot.color} ${slot.height} flex items-center justify-center text-white shadow-md`}
                >
                  <span className="text-4xl sm:text-5xl font-black opacity-90">
                    #{slot.rank}
                  </span>
                </div>
              </>
            ) : (
              <div
                className={`w-full rounded-t-3xl bg-slate-100 ${slot.height} flex items-center justify-center text-slate-300`}
              >
                <span className="text-3xl font-black">#{slot.rank}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
