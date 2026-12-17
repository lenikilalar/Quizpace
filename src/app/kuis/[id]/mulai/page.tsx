import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { BrandLogo } from '@/components/BrandLogo';
import { ChooseModeClient } from '@/components/host/ChooseModeClient';

interface MulaiKuisPageProps {
  params: Promise<{ id: string }>;
}

export default async function MulaiKuisPage({ params }: MulaiKuisPageProps) {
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
    .select('id, title, questions(count)')
    .eq('id', id)
    .eq('teacher_id', user.id)
    .maybeSingle();

  if (!quiz) {
    notFound();
  }

  const countArr = Array.isArray(quiz.questions) ? quiz.questions : [];
  const questionCount =
    countArr.length > 0 && typeof countArr[0]?.count === 'number'
      ? countArr[0].count
      : 0;

  return (
    <div className="min-h-screen bg-[#F5F5FF] pb-16">
      <header className="border-b border-indigo-100/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href={`/kuis/${quiz.id}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition"
              aria-label="Kembali ke Detail Kuis"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <BrandLogo href="/beranda" size="sm" />
          </div>
          <Link
            href="/beranda"
            className="text-sm font-medium text-slate-600 hover:text-[#4B3FE4]"
          >
            Beranda
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-8">
        <ChooseModeClient
          quizId={quiz.id}
          quizTitle={quiz.title}
          questionCount={questionCount}
          teacherId={user.id}
        />
      </main>
    </div>
  );
}
