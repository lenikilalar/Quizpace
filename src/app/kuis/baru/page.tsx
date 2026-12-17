import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { QuizEditor } from '@/components/quiz/QuizEditor';

export default async function BuatKuisPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/masuk');
  }

  return <QuizEditor mode="create" userId={user.id} />;
}
