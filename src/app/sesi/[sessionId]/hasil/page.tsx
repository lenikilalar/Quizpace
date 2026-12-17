import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft,
  Trophy,
  Users,
  Tablet,
  Smartphone,
  Calendar,
  BarChart3,
  CheckCircle2,
  Play,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { BrandLogo } from '@/components/BrandLogo';
import { PodiumSection } from '@/components/results/PodiumSection';
import { LeaderboardTable } from '@/components/results/LeaderboardTable';
import { OPTIONS_META, getOptionText } from '@/lib/options';
import type { GameMode, OptionCounts, OptionKey, Question } from '@/types/quiz';

interface HasilSesiPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function HasilSesiPage({ params }: HasilSesiPageProps) {
  const { sessionId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/masuk');
  }

  const { data: session } = await supabase
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .eq('teacher_id', user.id)
    .maybeSingle();

  if (!session) {
    notFound();
  }

  const [{ data: quiz }, { data: participantsData }, { data: questionsData }, { data: answersData }] =
    await Promise.all([
      supabase
        .from('quizzes')
        .select('id, title')
        .eq('id', session.quiz_id)
        .single(),
      supabase
        .from('participants')
        .select('id, name, score, correct_count')
        .eq('session_id', session.id)
        .order('score', { ascending: false })
        .order('correct_count', { ascending: false })
        .order('name', { ascending: true }),
      supabase
        .from('questions')
        .select('*')
        .eq('quiz_id', session.quiz_id)
        .order('order_index', { ascending: true }),
      supabase
        .from('answers')
        .select('question_index, selected_option, is_correct')
        .eq('session_id', session.id),
    ]);

  const participants = (participantsData ?? []) as Array<{
    id: string;
    name: string;
    score: number;
    correct_count: number;
  }>;
  const questions = (questionsData ?? []) as Question[];
  const answers = (answersData ?? []) as Array<{
    question_index: number;
    selected_option: OptionKey;
    is_correct: boolean;
  }>;

  const totalQuestions = session.total_questions || questions.length || 0;
  const classLabel =
    (session.class_name as string | null)?.trim() || 'Tanpa Nama Kelas';
  const quizTitle = (quiz?.title as string) ?? 'Kuis';
  const mode = session.mode as GameMode;

  const avgScore =
    participants.length > 0
      ? Math.round(
          participants.reduce((sum, p) => sum + p.score, 0) / participants.length
        )
      : 0;
  const avgAccuracy =
    participants.length > 0 && totalQuestions > 0
      ? Math.round(
          (participants.reduce((sum, p) => sum + p.correct_count, 0) /
            (participants.length * totalQuestions)) *
            100
        )
      : 0;

  // Hitung distribusi jawaban per soal
  const statsByQuestion = new Map<
    number,
    { counts: OptionCounts; correct: number; total: number }
  >();
  for (const ans of answers) {
    const entry = statsByQuestion.get(ans.question_index) ?? {
      counts: { A: 0, B: 0, C: 0, D: 0 },
      correct: 0,
      total: 0,
    };
    if (ans.selected_option in entry.counts) {
      entry.counts[ans.selected_option] += 1;
    }
    if (ans.is_correct) entry.correct += 1;
    entry.total += 1;
    statsByQuestion.set(ans.question_index, entry);
  }

  const isStillLive =
    session.status === 'lobby' ||
    session.status === 'question' ||
    session.status === 'question_result';

  return (
    <div className="min-h-screen bg-[#F5F5FF] pb-16">
      <header className="sticky top-0 z-20 border-b border-indigo-100/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href={`/kuis/${session.quiz_id}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition"
              aria-label="Kembali ke Detail Kuis"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <BrandLogo href="/beranda" size="sm" />
          </div>

          <div className="flex items-center gap-2.5">
            {isStillLive && (
              <Link
                href={`/sesi/${session.id}/host`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#4B3FE4] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#3D32C9] transition"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Lanjutkan Sesi</span>
              </Link>
            )}
            <Link
              href={`/kuis/${session.quiz_id}`}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Detail Kuis
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 space-y-8">
        {/* Ringkasan Sesi */}
        <section className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#ECEBFF] px-3 py-1 text-xs font-bold text-[#4B3FE4]">
                  {classLabel}
                </span>
                {mode === 'shared_device' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1E129B]/10 px-3 py-1 text-xs font-bold text-[#1E129B]">
                    <Tablet className="h-3.5 w-3.5" />1 Device Bersama
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1D5FCC]/10 px-3 py-1 text-xs font-bold text-[#1D5FCC]">
                    <Smartphone className="h-3.5 w-3.5" />
                    Device Masing-Masing
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#18182F]">
                Hasil Kuis: {quizTitle}
              </h1>

              <p className="inline-flex items-center gap-1.5 text-sm text-slate-500">
                <Calendar className="h-4 w-4 text-slate-400" />
                {new Intl.DateTimeFormat('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(new Date(session.created_at))}
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#F5F5FF] p-4">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Users className="h-4 w-4 text-[#4B3FE4]" />
                Jumlah Peserta
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[#18182F]">
                {participants.length} siswa
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F5FF] p-4">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Trophy className="h-4 w-4 text-[#4B3FE4]" />
                Rata-rata Skor
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[#4B3FE4]">
                {avgScore.toLocaleString('id-ID')}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F5FF] p-4">
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <BarChart3 className="h-4 w-4 text-[#4B3FE4]" />
                Ketepatan Kelas
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                {avgAccuracy}%
              </p>
            </div>
          </div>
        </section>

        {/* Podium 3 Besar */}
        {participants.length > 0 && (
          <PodiumSection
            entries={participants}
            totalQuestions={totalQuestions}
            classNameLabel={classLabel}
            quizTitle={quizTitle}
          />
        )}

        {/* Leaderboard Lengkap */}
        <section className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 space-y-5">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#4B3FE4]" />
            <h2 className="text-xl font-bold text-[#18182F]">
              Leaderboard Lengkap
            </h2>
          </div>

          <LeaderboardTable
            entries={participants}
            totalQuestions={totalQuestions}
            quizTitle={quizTitle}
            classNameLabel={classLabel}
          />
        </section>

        {/* Ringkasan Jawaban per Soal */}
        {questions.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#4B3FE4]" />
              <h2 className="text-xl font-bold text-[#18182F]">
                Rekap Grafik per Soal
              </h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {questions.map((q, idx) => {
                const stat = statsByQuestion.get(idx) ?? {
                  counts: { A: 0, B: 0, C: 0, D: 0 },
                  correct: 0,
                  total: 0,
                };
                const maxVotes = Math.max(
                  1,
                  stat.counts.A,
                  stat.counts.B,
                  stat.counts.C,
                  stat.counts.D
                );
                const pctCorrect =
                  stat.total > 0
                    ? Math.round((stat.correct / stat.total) * 100)
                    : 0;

                return (
                  <div
                    key={q.id}
                    className="rounded-3xl bg-white p-5 shadow-sm border border-indigo-100/80 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#ECEBFF] text-xs font-bold text-[#4B3FE4]">
                          {idx + 1}
                        </span>
                        <p className="text-sm font-bold text-[#18182F] leading-snug">
                          {q.question_text}
                        </p>
                      </div>
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 shrink-0">
                        {pctCorrect}% benar
                      </span>
                    </div>

                    <div className="space-y-2">
                      {OPTIONS_META.map((opt) => {
                        const count = stat.counts[opt.key];
                        const isCorrect = q.correct_option === opt.key;
                        const widthPct =
                          stat.total > 0
                            ? Math.max(4, Math.round((count / maxVotes) * 100))
                            : 0;
                        return (
                          <div key={opt.key} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span
                                className={`font-semibold truncate pr-2 flex items-center gap-1.5 ${
                                  isCorrect
                                    ? 'text-emerald-700'
                                    : 'text-slate-600'
                                }`}
                              >
                                <span
                                  style={{ backgroundColor: opt.bgHex }}
                                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white"
                                >
                                  {opt.key}
                                </span>
                                <span className="truncate">
                                  {getOptionText(q, opt.key)}
                                </span>
                                {isCorrect && (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                )}
                              </span>
                              <span className="font-bold text-slate-700 shrink-0">
                                {count}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                style={{
                                  width: `${widthPct}%`,
                                  backgroundColor: isCorrect
                                    ? '#10B981'
                                    : opt.bgHex,
                                }}
                                className="h-full rounded-full transition-all"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
