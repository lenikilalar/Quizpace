import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Plus,
  Play,
  FileText,
  School,
  Calendar,
  ChevronRight,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { BrandLogo } from '@/components/BrandLogo';
import { LogoutButton } from '@/components/LogoutButton';

export default async function BerandaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/masuk');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, school_name, email')
    .eq('id', user.id)
    .maybeSingle();

  const fullName =
    profile?.full_name ||
    (typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === 'string'
      ? user.user_metadata.name
      : 'Guru');
  const schoolName =
    profile?.school_name ||
    (typeof user.user_metadata?.school_name === 'string'
      ? user.user_metadata.school_name
      : '');

  const { data: quizzesData } = await supabase
    .from('quizzes')
    .select('id, title, created_at, updated_at, questions(count)')
    .eq('teacher_id', user.id)
    .order('updated_at', { ascending: false });

  const quizzes = (quizzesData ?? []).map((q) => {
    const countArr = Array.isArray(q.questions) ? q.questions : [];
    const questionCount =
      countArr.length > 0 && typeof countArr[0]?.count === 'number'
        ? countArr[0].count
        : 0;
    return {
      id: q.id as string,
      title: q.title as string,
      updated_at: q.updated_at as string,
      questionCount,
    };
  });

  return (
    <div className="min-h-screen bg-[#F5F5FF]">
      <header className="sticky top-0 z-20 border-b border-indigo-100/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-3.5">
          <BrandLogo href="/beranda" size="md" />

          <div className="flex items-center gap-3">
            {schoolName && (
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#F5F5FF] px-3 py-1.5 text-xs font-medium text-slate-600">
                <School className="h-3.5 w-3.5 text-[#4B3FE4]" />
                {schoolName}
              </span>
            )}
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-8">
        {/* Sapaan Guru */}
        <section className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <p className="text-sm font-semibold text-[#4B3FE4]">
              Selamat datang kembali
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#18182F]">
              Halo, {fullName}!
            </h1>
            {schoolName && (
              <p className="mt-1.5 text-sm text-slate-500 flex items-center gap-1.5">
                <School className="h-4 w-4 text-slate-400" />
                {schoolName}
              </p>
            )}
          </div>

          <Link
            href="/kuis/baru"
            className="inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#4B3FE4] px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-[#4B3FE4]/20 hover:bg-[#3D32C9] transition shrink-0"
          >
            <Plus className="h-5 w-5" />
            <span>Buat Soal</span>
          </Link>
        </section>

        {/* Kartu Buat Soal + Daftar Kuis */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#18182F]">
              Daftar Kuis Anda ({quizzes.length})
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Kartu Aksi Buat Soal */}
            <Link
              href="/kuis/baru"
              className="group flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-[#4B3FE4]/35 bg-white/70 p-6 text-center hover:border-[#4B3FE4] hover:bg-white transition min-h-[196px]"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECEBFF] text-[#4B3FE4] group-hover:bg-[#4B3FE4] group-hover:text-white transition">
                <Plus className="h-7 w-7" />
              </div>
              <div>
                <p className="font-bold text-[#18182F] text-base">Buat Soal Baru</p>
                <p className="mt-1 text-xs text-slate-500">
                  Susun pertanyaan sendiri atau impor dari PDF
                </p>
              </div>
            </Link>

            {/* Daftar Kuis */}
            {quizzes.map((quiz) => (
              <div
                key={quiz.id}
                className="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-sm border border-indigo-100/80 hover:border-[#4B3FE4]/40 hover:shadow-md transition min-h-[196px]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/kuis/${quiz.id}`}
                      className="text-lg font-bold text-[#18182F] hover:text-[#4B3FE4] transition line-clamp-2"
                    >
                      {quiz.title}
                    </Link>
                    <Link
                      href={`/kuis/${quiz.id}`}
                      aria-label={`Lihat detail ${quiz.title}`}
                      className="rounded-xl p-1.5 text-slate-400 hover:bg-[#F5F5FF] hover:text-[#4B3FE4] transition shrink-0"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </Link>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F5F5FF] px-2.5 py-1 font-medium text-[#4B3FE4]">
                      <FileText className="h-3.5 w-3.5" />
                      {quiz.questionCount} soal
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {new Intl.DateTimeFormat('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      }).format(new Date(quiz.updated_at))}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-2.5 pt-4 border-t border-slate-100">
                  <Link
                    href={`/kuis/${quiz.id}/mulai`}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition ${
                      quiz.questionCount > 0
                        ? 'bg-[#4B3FE4] hover:bg-[#3D32C9]'
                        : 'bg-slate-300 pointer-events-none'
                    }`}
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Buka Lobby</span>
                  </Link>
                  <Link
                    href={`/kuis/${quiz.id}`}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                  >
                    Detail
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {quizzes.length === 0 && (
            <div className="rounded-3xl bg-white/80 p-8 text-center border border-indigo-100/70">
              <p className="text-sm text-slate-600">
                Belum ada kuis tersimpan. Klik kartu <strong>Buat Soal Baru</strong> di atas untuk membuat kuis pertama Anda.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
