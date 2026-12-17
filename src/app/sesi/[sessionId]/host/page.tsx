import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { HostSessionClient } from '@/components/host/HostSessionClient';
import type {
  GameSession,
  OptionCounts,
  OptionKey,
  Participant,
  Question,
} from '@/types/quiz';

interface HostSessionPageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function HostSessionPage({ params }: HostSessionPageProps) {
  const { sessionId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/masuk');
  }

  const { data: sessionData } = await supabase
    .from('game_sessions')
    .select('*')
    .eq('id', sessionId)
    .eq('teacher_id', user.id)
    .maybeSingle();

  if (!sessionData) {
    notFound();
  }

  const session = sessionData as GameSession;

  const [{ data: quizData }, { data: questionsData }, { data: participantsData }, { data: answersData }] =
    await Promise.all([
      supabase
        .from('quizzes')
        .select('title')
        .eq('id', session.quiz_id)
        .single(),
      supabase
        .from('questions')
        .select('*')
        .eq('quiz_id', session.quiz_id)
        .order('order_index', { ascending: true }),
      supabase
        .from('participants')
        .select('id, session_id, name, score, correct_count, created_at')
        .eq('session_id', session.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('answers')
        .select('participant_id, selected_option')
        .eq('session_id', session.id)
        .eq('question_index', session.current_question_index),
    ]);

  const answeredIds = (answersData ?? []).map(
    (a) => a.participant_id as string
  );
  const counts: OptionCounts = { A: 0, B: 0, C: 0, D: 0 };
  for (const row of answersData ?? []) {
    const opt = row.selected_option as OptionKey;
    if (opt in counts) counts[opt] += 1;
  }

  return (
    <HostSessionClient
      initialSession={session}
      quizTitle={(quizData?.title as string) ?? 'Kuis'}
      questions={(questionsData ?? []) as Question[]}
      initialParticipants={(participantsData ?? []) as Participant[]}
      initialAnsweredIds={answeredIds}
      initialOptionCounts={counts}
    />
  );
}
