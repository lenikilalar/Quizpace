'use client';

import { useState, useEffect } from 'react';
import { Clock, Minimize2, Maximize2 } from 'lucide-react';

interface FloatingTimerPopupProps {
  remainingSeconds: number;
  totalSeconds: number;
  questionKey: string | number;
  label?: string;
  idleMessage?: string;
}

export function FloatingTimerPopup({
  remainingSeconds,
  totalSeconds,
  questionKey,
  label = 'Sisa Waktu',
  idleMessage,
}: FloatingTimerPopupProps) {
  const [minimized, setMinimized] = useState(false);

  // Buka otomatis popup setiap kali berpindah soal atau giliran siswa baru
  useEffect(() => {
    setMinimized(false);
  }, [questionKey]);

  const safeTotal = Math.max(1, totalSeconds);
  const clampedRemaining = Math.max(0, Math.min(safeTotal, remainingSeconds));
  const progressPct = Math.round((clampedRemaining / safeTotal) * 100);
  const isIdle = Boolean(idleMessage);
  const isUrgent = !isIdle && clampedRemaining <= 5;

  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clampedRemaining / safeTotal);

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        aria-label="Perbesar popup timer"
        className={`fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full px-4 py-2.5 shadow-xl border-2 transition ${
          isUrgent
            ? 'bg-red-600 border-red-400 text-white animate-pulse'
            : 'bg-[#4B3FE4] border-indigo-300 text-white hover:bg-[#3D32C9]'
        }`}
      >
        <Clock className="h-4 w-4" />
        <span className="text-sm font-extrabold tabular-nums">
          {clampedRemaining} dtk
        </span>
        <Maximize2 className="h-3.5 w-3.5 opacity-80" />
      </button>
    );
  }

  return (
    <div
      role="timer"
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-40 w-64 rounded-3xl bg-white p-4 shadow-2xl border-2 transition-colors ${
        isUrgent
          ? 'border-red-400 ring-4 ring-red-500/20'
          : 'border-indigo-200 ring-4 ring-[#4B3FE4]/10'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider truncate ${
            isUrgent ? 'text-red-600' : 'text-[#4B3FE4]'
          }`}
        >
          <Clock
            className={`h-3.5 w-3.5 shrink-0 ${isUrgent ? 'animate-pulse' : ''}`}
          />
          <span className="truncate">{label}</span>
        </span>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          aria-label="Kecilkan popup timer"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition shrink-0"
        >
          <Minimize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-3.5">
        <div className="relative h-14 w-14 shrink-0 flex items-center justify-center">
          <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke={isUrgent ? '#FEE2E2' : '#ECEBFF'}
              strokeWidth="5"
            />
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke={isUrgent ? '#DC2626' : '#4B3FE4'}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-200"
            />
          </svg>
          <span
            className={`absolute text-sm font-black tabular-nums ${
              isUrgent ? 'text-red-600' : 'text-[#18182F]'
            }`}
          >
            {clampedRemaining}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-2xl font-black leading-none tabular-nums ${
              isUrgent ? 'text-red-600' : 'text-[#18182F]'
            }`}
          >
            {clampedRemaining}{' '}
            <span className="text-xs font-bold text-slate-500">detik</span>
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 leading-snug">
            {idleMessage ? idleMessage : `Batas ${safeTotal} detik`}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                isUrgent ? 'bg-red-500' : 'bg-[#4B3FE4]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
