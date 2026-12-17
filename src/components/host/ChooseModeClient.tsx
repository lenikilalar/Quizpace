'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Tablet,
  Smartphone,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { generateSixDigitCode } from '@/lib/realtime';
import type { GameMode } from '@/types/quiz';

interface ChooseModeClientProps {
  quizId: string;
  quizTitle: string;
  questionCount: number;
  teacherId: string;
}

export function ChooseModeClient({
  quizId,
  quizTitle,
  questionCount,
  teacherId,
}: ChooseModeClientProps) {
  const router = useRouter();
  const [className, setClassName] = useState('');
  const [creatingMode, setCreatingMode] = useState<GameMode | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleStartSession(mode: GameMode) {
    if (questionCount === 0) {
      setError('Kuis ini belum memiliki soal. Tambahkan soal terlebih dahulu.');
      return;
    }

    setError(null);
    setCreatingMode(mode);

    try {
      const supabase = createClient();

      // Coba hingga 5 kali jika kebetulan kode 6 digit bentrok
      for (let attempt = 0; attempt < 5; attempt++) {
        const joinCode = generateSixDigitCode();
        const { data, error: insertError } = await supabase
          .from('game_sessions')
          .insert({
            quiz_id: quizId,
            teacher_id: teacherId,
            join_code: joinCode,
            mode,
            class_name: className.trim(),
            status: 'lobby',
            current_question_index: 0,
            total_questions: questionCount,
          })
          .select('id')
          .single();

        if (!insertError && data) {
          router.push(`/sesi/${data.id}/host`);
          return;
        }

        if (insertError?.code !== '23505') {
          setError(insertError?.message || 'Gagal membuka lobby kuis.');
          setCreatingMode(null);
          return;
        }
      }

      setError('Gagal membuat kode gabung unik. Silakan coba lagi.');
    } catch {
      setError('Terjadi kesalahan jaringan. Silakan coba lagi.');
    } finally {
      setCreatingMode(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Info Kuis + Nama Kelas Awal */}
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 space-y-5">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#ECEBFF] px-3 py-1 text-xs font-semibold text-[#4B3FE4]">
            {questionCount} Soal
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[#18182F]">
            Pilih Cara Bermain
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kuis: <strong>{quizTitle}</strong>
          </p>
        </div>

        <div className="max-w-md">
          <label
            htmlFor="className"
            className="flex items-center gap-2 text-sm font-semibold text-slate-700 mb-1.5"
          >
            <Users className="h-4 w-4 text-[#4B3FE4]" />
            <span>Nama Kelas (opsional sekarang, bisa diisi di lobby)</span>
          </label>
          <input
            id="className"
            type="text"
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="Contoh: Kelas 5A"
            maxLength={60}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition"
          />
          <p className="mt-1 text-xs text-slate-500">
            Digunakan untuk mengelompokkan riwayat nilai pengerjaan per kelas.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}
      </div>

      {/* 2 Pilihan Mode Bermain */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Mode 1 Device Bersama */}
        <div className="flex flex-col justify-between rounded-3xl bg-white p-7 shadow-sm border-2 border-[#4B3FE4]/25 hover:border-[#4B3FE4] hover:shadow-md transition">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1E129B] text-white shadow-sm">
                <Tablet className="h-7 w-7" />
              </div>
              <span className="rounded-full bg-[#ECEBFF] px-3 py-1 text-xs font-bold text-[#4B3FE4]">
                Unggulan Quizpace
              </span>
            </div>

            <div>
              <h2 className="text-xl font-bold text-[#18182F]">
                1 Device Bersama
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Cocok untuk sekolah yang melarang siswa membawa HP. Siswa
                bergantian maju dan menjawab menggunakan satu tablet kelas.
              </p>
            </div>

            <ul className="space-y-2 text-sm text-slate-700 pt-1">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Guru memasukkan daftar nama siswa di lobby</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Timer per siswa — tiap siswa yang maju mendapat waktu tersendiri untuk menjawab
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  1000 poin adil per jawaban benar (tanpa bonus kecepatan)
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Tombol besar ramah anak SD & konfirmasi pilihan tanpa bocoran
                  benar/salah
                </span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            disabled={creatingMode !== null}
            onClick={() => handleStartSession('shared_device')}
            className="mt-7 w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4B3FE4] px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-[#4B3FE4]/20 hover:bg-[#3D32C9] transition disabled:opacity-60"
          >
            {creatingMode === 'shared_device' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            <span>
              {creatingMode === 'shared_device'
                ? 'Membuka Lobby...'
                : 'Buka Lobby 1 Device Bersama'}
            </span>
          </button>
        </div>

        {/* Mode Device Masing-Masing */}
        <div className="flex flex-col justify-between rounded-3xl bg-white p-7 shadow-sm border-2 border-indigo-100/80 hover:border-[#1D5FCC] hover:shadow-md transition">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1D5FCC] text-white shadow-sm">
                <Smartphone className="h-7 w-7" />
              </div>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#1D5FCC]">
                Serentak + Timer
              </span>
            </div>

            <div>
              <h2 className="text-xl font-bold text-[#18182F]">
                Device Masing-Masing
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Setiap siswa menggunakan HP, tablet, atau laptop masing-masing
                untuk menjawab secara serentak dalam batas waktu.
              </p>
            </div>

            <ul className="space-y-2 text-sm text-slate-700 pt-1">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Siswa gabung lewat kode 6 digit / QR dan ketik nama sendiri</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Menggunakan timer hitung mundur per soal</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  1000 poin benar + bonus kecepatan hingga 500 poin
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Siswa melihat status benar/salah & peringkat setelah soal ditutup
                </span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            disabled={creatingMode !== null}
            onClick={() => handleStartSession('individual_device')}
            className="mt-7 w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1D5FCC] px-5 py-3.5 text-sm font-semibold text-white shadow-md shadow-[#1D5FCC]/20 hover:bg-[#174DA8] transition disabled:opacity-60"
          >
            {creatingMode === 'individual_device' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            <span>
              {creatingMode === 'individual_device'
                ? 'Membuka Lobby...'
                : 'Buka Lobby Device Masing-Masing'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
