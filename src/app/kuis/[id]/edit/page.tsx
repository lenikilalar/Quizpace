import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { QuizEditor } from '@/components/quiz/QuizEditor';
import type { OptionKey, QuestionDraft } from '@/types/quiz';

interface EditKuisPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditKuisPage({ params }: EditKuisPageProps) {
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
    .select('id, title')
    .eq('id', id)
    .eq('teacher_id', user.id)
    .maybeSingle();

  if (!quiz) {
    notFound();
  }

  const { data: questions } = await supabase
    .from('questions')
    .select(
      'id, order_index, question_text, image_url, option_a, option_b, option_c, option_d, correct_option, time_limit_seconds'
    )
    .eq('quiz_id', quiz.id)
    .order('order_index', { ascending: true });

  const drafts: QuestionDraft[] = (questions ?? []).map((q) => ({
    id: q.id as string,
    localId: q.id as string,
    question_text: q.question_text as string,
    image_url: (q.image_url as string | null) ?? '',
    option_a: q.option_a as string,
    option_b: q.option_b as string,
    option_c: q.option_c as string,
    option_d: q.option_d as string,
    correct_option: q.correct_option as OptionKey,
    time_limit_seconds: q.time_limit_seconds as number,
  }));

  return (
    <QuizEditor
      mode="edit"
      quizId={quiz.id}
      initialTitle={quiz.title}
      initialQuestions={drafts}
      userId={user.id}
    />
  );
}
