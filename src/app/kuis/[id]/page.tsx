import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft,
  Play,
  Pencil,
  Clock,
  CheckCircle2,
  Users,
  History,
  Tablet,
  Smartphone,
  FileText,
  Trophy,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { BrandLogo } from '@/components/BrandLogo';
import { DeleteQuizButton } from '@/components/quiz/DeleteQuizButton';
import { OPTIONS_META } from '@/lib/options';
import type { GameMode, OptionKey } from '@/types/quiz';

interface DetailKuisPageProps {
  params: Promise<{ id: string }>;
}

interface SessionHistoryItem {
  id: string;
  class_name: string;
  mode: GameMode;
  status: string;
  total_questions: number;
  created_at: string;
  ended_at: string | null;
  participantCount: number;
}

export default async function DetailKuisPage({ params }: DetailKuisPageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/masuk');
  }

  const { data: quiz } = await supabase
    .from('quizzes')
    .select('id, title, created_at, updated_at')
    .eq('id', id)
    .eq('teacher_id', user.id)
    .maybeSingle();

  if (!quiz) {
    notFound();
  }

  const [{ data: questions }, { data: sessionsData }] = await Promise.all([
    supabase
      .from('questions')
      .select(
        'id, order_index, question_text, image_url, option_a, option_b, option_c, option_d, correct_option, time_limit_seconds'
      )
      .eq('quiz_id', quiz.id)
      .order('order_index', { ascending: true }),
    supabase
      .from('game_sessions')
      .select(
        'id, class_name, mode, status, total_questions, created_at, ended_at, participants(count)'
      )
      .eq('quiz_id', quiz.id)
      .eq('teacher_id', user.id)
      .neq('status', 'lobby')
      .order('created_at', { ascending: false }),
  ]);

  const questionList = questions ?? [];
  const sessions: SessionHistoryItem[] = (sessionsData ?? []).map((s) => {
    const pArr = Array.isArray(s.participants) ? s.participants : [];
    const participantCount =
      pArr.length > 0 && typeof pArr[0]?.count === 'number' ? pArr[0].count : 0;
    return {
      id: s.id as string,
      class_name: ((s.class_name as string) || '').trim() || 'Tanpa Nama Kelas',
      mode: s.mode as GameMode,
      status: s.status as string,
      total_questions: s.total_questions as number,
      created_at: s.created_at as string,
      ended_at: (s.ended_at as string | null) ?? null,
      participantCount,
    };
  });

  // Kelompokkan riwayat pengerjaan berdasarkan nama kelas
  const historyByClass = new Map<string, SessionHistoryItem[]>();
  for (const session of sessions) {
    const key = session.class_name;
    const existing = historyByClass.get(key) ?? [];
    existing.push(session);
    historyByClass.set(key, existing);
  }
  const groupedClasses = Array.from(historyByClass.entries()).sort((a, b) =>
    a[0].localeCompare(b[0], 'id-ID')
  );

  return (
    <div className="min-h-screen bg-[#F5F5FF] pb-16">
      <header className="sticky top-0 z-20 border-b border-indigo-100/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/beranda"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <BrandLogo href="/beranda" size="sm" />
          </div>
          <Link
            href="/beranda"
            className="text-sm font-medium text-slate-600 hover:text-[#4B3FE4] transition"
          >
            Beranda
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 space-y-8">
        {/* Kartu Ringkasan Kuis */}
        <section className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECEBFF] px-3 py-1 text-xs font-semibold text-[#4B3FE4]">
              <FileText className="h-3.5 w-3.5" />
              {questionList.length} Soal Tersedia
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#18182F]">
              {quiz.title}
            </h1>
            <p className="text-sm text-slate-500">
              Terakhir diperbarui{' '}
              {new Intl.DateTimeFormat('id-ID', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date(quiz.updated_at))}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/kuis/${quiz.id}/mulai`}
              className={`inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold text-white shadow-md shadow-[#4B3FE4]/20 transition ${
                questionList.length > 0
                  ? 'bg-[#4B3FE4] hover:bg-[#3D32C9]'
                  : 'bg-slate-300 pointer-events-none'
              }`}
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Mulai Lobby</span>
            </Link>

            <Link
              href={`/kuis/${quiz.id}/edit`}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-[#4B3FE4]/40 hover:text-[#4B3FE4] transition"
            >
              <Pencil className="h-4 w-4" />
              <span>Edit Soal</span>
            </Link>

            <DeleteQuizButton quizId={quiz.id} quizTitle={quiz.title} />
          </div>
        </section>

        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Riwayat Pengerjaan per Kelas */}
          <section className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-[#4B3FE4]" />
              <h2 className="text-lg font-bold text-[#18182F]">
                Riwayat Pengerjaan per Kelas
              </h2>
            </div>

            {groupedClasses.length === 0 ? (
              <div className="rounded-3xl bg-white p-6 text-center shadow-sm border border-indigo-100/80">
                <Trophy className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Belum ada riwayat pengerjaan
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Klik <strong>Mulai Lobby</strong> untuk menjalankan kuis di
                  kelas. Hasil setiap kelas akan dikelompokkan otomatis di sini.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {groupedClasses.map(([className, classSessions]) => (
                  <div
                    key={className}
                    className="rounded-3xl bg-white p-5 shadow-sm border border-indigo-100/80 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h3 className="font-bold text-[#18182F] text-base">
                        {className}
                      </h3>
                      <span className="rounded-lg bg-[#F5F5FF] px-2.5 py-1 text-xs font-semibold text-[#4B3FE4]">
                        {classSessions.length} sesi
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {classSessions.map((sesi) => (
                        <Link
                          key={sesi.id}
                          href={`/sesi/${sesi.id}/hasil`}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 hover:border-[#4B3FE4]/40 hover:bg-[#F5F5FF]/70 transition"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              {sesi.mode === 'shared_device' ? (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#1E129B]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1E129B]">
                                  <Tablet className="h-3 w-3" />1 Device Bersama
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#1D5FCC]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1D5FCC]">
                                  <Smartphone className="h-3 w-3" />
                                  Device Masing-Masing
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-500">
                              {new Intl.DateTimeFormat('id-ID', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              }).format(new Date(sesi.created_at))}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                              <Users className="h-3.5 w-3.5 text-slate-400" />
                              {sesi.participantCount} siswa
                            </span>
                            <p className="text-xs font-semibold text-[#4B3FE4] mt-0.5">
                              Lihat hasil →
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Daftar Soal Pratinjau */}
          <section className="lg:col-span-7 space-y-4">
            <h2 className="text-lg font-bold text-[#18182F]">
              Daftar Soal ({questionList.length})
            </h2>

            <div className="space-y-3.5">
              {questionList.map((q, idx) => (
                <div
                  key={q.id}
                  className="rounded-3xl bg-white p-5 shadow-sm border border-indigo-100/80 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#ECEBFF] text-xs font-bold text-[#4B3FE4]">
                        {idx + 1}
                      </span>
                      <p className="font-semibold text-[#18182F] text-sm sm:text-base leading-relaxed">
                        {q.question_text}
                      </p>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 shrink-0">
                      <Clock className="h-3.5 w-3.5" />
                      {q.time_limit_seconds} dtk
                    </span>
                  </div>

                  {q.image_url && (
                    <div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={q.image_url}
                        alt={`Gambar Soal ${idx + 1}`}
                        className="max-h-40 rounded-2xl border border-slate-100 object-contain"
                      />
                    </div>
                  )}

                  <div className="grid gap-2 sm:grid-cols-2">
                    {OPTIONS_META.map((opt) => {
                      const isCorrect =
                        (q.correct_option as OptionKey) === opt.key;
                      const text = q[opt.field] as string;
                      return (
                        <div
                          key={opt.key}
                          className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium ${
                            isCorrect
                              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                              : 'bg-slate-50 text-slate-700 border border-slate-100'
                          }`}
                        >
                          <span
                            style={{ backgroundColor: opt.bgHex }}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white"
                          >
                            {opt.key}
                          </span>
                          <span className="flex-1 break-words">{text}</span>
                          {isCorrect && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
