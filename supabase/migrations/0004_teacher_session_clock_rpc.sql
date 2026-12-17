-- Server-clock session phase transitions (SECURITY INVOKER -> enforces teacher RLS)
create or replace function public.teacher_transition_session(
  p_session_id uuid,
  p_action text,
  p_class_name text default null
)
returns public.game_sessions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session public.game_sessions%rowtype;
  v_total_q integer;
  v_next_idx integer;
begin
  select * into v_session
  from public.game_sessions
  where id = p_session_id
    and teacher_id = auth.uid();

  if not found then
    raise exception 'Sesi tidak ditemukan atau Anda tidak memiliki akses.';
  end if;

  select count(*)::integer into v_total_q
  from public.questions
  where quiz_id = v_session.quiz_id;

  if p_action = 'start' then
    update public.game_sessions
    set
      class_name = coalesce(nullif(trim(p_class_name), ''), class_name),
      status = 'question',
      current_question_index = 0,
      total_questions = v_total_q,
      started_at = now(),
      question_started_at = now(),
      question_closed_at = null
    where id = v_session.id
    returning * into v_session;

  elsif p_action = 'close_question' then
    update public.game_sessions
    set
      status = 'question_result',
      question_closed_at = now()
    where id = v_session.id
    returning * into v_session;

  elsif p_action = 'next' then
    v_next_idx := v_session.current_question_index + 1;
    if v_next_idx < greatest(v_session.total_questions, v_total_q) then
      update public.game_sessions
      set
        status = 'question',
        current_question_index = v_next_idx,
        question_started_at = now(),
        question_closed_at = null
      where id = v_session.id
      returning * into v_session;
    else
      update public.game_sessions
      set
        status = 'podium',
        ended_at = coalesce(ended_at, now())
      where id = v_session.id
      returning * into v_session;
    end if;

  elsif p_action = 'leaderboard' then
    update public.game_sessions
    set
      status = 'leaderboard',
      ended_at = coalesce(ended_at, now())
    where id = v_session.id
    returning * into v_session;

  else
    raise exception 'Aksi sesi tidak dikenal: %', p_action;
  end if;

  return v_session;
end;
$$;

revoke all on function public.teacher_transition_session(uuid, text, text) from public, anon;
grant execute on function public.teacher_transition_session(uuid, text, text) to authenticated;
