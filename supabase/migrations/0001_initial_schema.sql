-- =============================================================================
-- Quizpace Initial Database Schema, RLS Policies, Triggers, RPCs & Storage
-- =============================================================================

-- 1. Helper trigger function for updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Tables
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  school_name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  order_index integer not null check (order_index >= 0),
  question_text text not null check (length(trim(question_text)) >= 1),
  image_url text,
  option_a text not null check (length(trim(option_a)) >= 1),
  option_b text not null check (length(trim(option_b)) >= 1),
  option_c text not null check (length(trim(option_c)) >= 1),
  option_d text not null check (length(trim(option_d)) >= 1),
  correct_option text not null check (correct_option in ('A', 'B', 'C', 'D')),
  time_limit_seconds integer not null default 30 check (time_limit_seconds between 5 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_questions_quiz_order unique (quiz_id, order_index) deferrable initially deferred
);

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  join_code text not null unique check (join_code ~ '^[0-9]{6}$'),
  mode text not null check (mode in ('shared_device', 'individual_device')),
  class_name text not null default '',
  status text not null default 'lobby' check (status in ('lobby', 'question', 'question_result', 'podium', 'leaderboard', 'finished')),
  current_question_index integer not null default 0 check (current_question_index >= 0),
  total_questions integer not null default 0 check (total_questions >= 0),
  question_started_at timestamptz,
  question_closed_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  join_token uuid not null default gen_random_uuid(),
  score integer not null default 0 check (score >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  created_at timestamptz not null default now()
);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  question_id uuid references public.questions(id) on delete set null,
  question_index integer not null check (question_index >= 0),
  participant_id uuid not null references public.participants(id) on delete cascade,
  selected_option text not null check (selected_option in ('A', 'B', 'C', 'D')),
  is_correct boolean not null,
  points_awarded integer not null default 0 check (points_awarded >= 0),
  response_time_ms integer check (response_time_ms is null or response_time_ms >= 0),
  answered_at timestamptz not null default now(),
  constraint uq_answers_one_per_question unique (session_id, question_index, participant_id)
);

-- 3. Indexes (covering all FKs & hot query paths)
create index idx_quizzes_teacher_updated on public.quizzes (teacher_id, updated_at desc);
create index idx_questions_quiz_order on public.questions (quiz_id, order_index);
create index idx_game_sessions_quiz_class on public.game_sessions (quiz_id, class_name, created_at desc);
create index idx_game_sessions_teacher_created on public.game_sessions (teacher_id, created_at desc);
create index idx_participants_session_score on public.participants (session_id, score desc, correct_count desc, name asc);
create unique index uq_participants_session_name on public.participants (session_id, lower(trim(name)));
create index idx_answers_session_q on public.answers (session_id, question_index);
create index idx_answers_participant on public.answers (participant_id);
create index idx_answers_question on public.answers (question_id);

-- 4. Updated-at triggers
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger trg_quizzes_updated_at
  before update on public.quizzes
  for each row execute function public.set_updated_at();

create trigger trg_questions_updated_at
  before update on public.questions
  for each row execute function public.set_updated_at();

-- 5. Auth signup -> auto-create teacher profile trigger
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, school_name, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), 'Guru'),
    coalesce(nullif(trim(new.raw_user_meta_data->>'school_name'), ''), ''),
    coalesce(new.email, '')
  )
  on conflict (id) do update
  set
    full_name = excluded.full_name,
    school_name = excluded.school_name,
    email = excluded.email,
    updated_at = now();
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.game_sessions enable row level security;
alter table public.participants enable row level security;
alter table public.answers enable row level security;

-- Revoke direct table privileges from anon (defense in depth: participants only use hardened RPCs)
revoke all on public.profiles from anon;
revoke all on public.quizzes from anon;
revoke all on public.questions from anon;
revoke all on public.game_sessions from anon;
revoke all on public.participants from anon;
revoke all on public.answers from anon;

-- Profiles policies
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Quizzes policies
create policy "quizzes_select_own"
  on public.quizzes for select
  to authenticated
  using (teacher_id = (select auth.uid()));

create policy "quizzes_insert_own"
  on public.quizzes for insert
  to authenticated
  with check (teacher_id = (select auth.uid()));

create policy "quizzes_update_own"
  on public.quizzes for update
  to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

create policy "quizzes_delete_own"
  on public.quizzes for delete
  to authenticated
  using (teacher_id = (select auth.uid()));

-- Questions policies (only owner of parent quiz)
create policy "questions_select_own"
  on public.questions for select
  to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = questions.quiz_id
        and q.teacher_id = (select auth.uid())
    )
  );

create policy "questions_insert_own"
  on public.questions for insert
  to authenticated
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = questions.quiz_id
        and q.teacher_id = (select auth.uid())
    )
  );

create policy "questions_update_own"
  on public.questions for update
  to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = questions.quiz_id
        and q.teacher_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.quizzes q
      where q.id = questions.quiz_id
        and q.teacher_id = (select auth.uid())
    )
  );

create policy "questions_delete_own"
  on public.questions for delete
  to authenticated
  using (
    exists (
      select 1 from public.quizzes q
      where q.id = questions.quiz_id
        and q.teacher_id = (select auth.uid())
    )
  );

-- Game sessions policies
create policy "game_sessions_select_own"
  on public.game_sessions for select
  to authenticated
  using (teacher_id = (select auth.uid()));

create policy "game_sessions_insert_own"
  on public.game_sessions for insert
  to authenticated
  with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.quizzes q
      where q.id = game_sessions.quiz_id
        and q.teacher_id = (select auth.uid())
    )
  );

create policy "game_sessions_update_own"
  on public.game_sessions for update
  to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

create policy "game_sessions_delete_own"
  on public.game_sessions for delete
  to authenticated
  using (teacher_id = (select auth.uid()));

-- Participants policies (teacher managing their session)
create policy "participants_select_own_session"
  on public.participants for select
  to authenticated
  using (
    exists (
      select 1 from public.game_sessions gs
      where gs.id = participants.session_id
        and gs.teacher_id = (select auth.uid())
    )
  );

create policy "participants_insert_own_session"
  on public.participants for insert
  to authenticated
  with check (
    exists (
      select 1 from public.game_sessions gs
      where gs.id = participants.session_id
        and gs.teacher_id = (select auth.uid())
    )
  );

create policy "participants_update_own_session"
  on public.participants for update
  to authenticated
  using (
    exists (
      select 1 from public.game_sessions gs
      where gs.id = participants.session_id
        and gs.teacher_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.game_sessions gs
      where gs.id = participants.session_id
        and gs.teacher_id = (select auth.uid())
    )
  );

create policy "participants_delete_own_session"
  on public.participants for delete
  to authenticated
  using (
    exists (
      select 1 from public.game_sessions gs
      where gs.id = participants.session_id
        and gs.teacher_id = (select auth.uid())
    )
  );

-- Answers policies (teacher viewing/deleting answers in their session)
create policy "answers_select_own_session"
  on public.answers for select
  to authenticated
  using (
    exists (
      select 1 from public.game_sessions gs
      where gs.id = answers.session_id
        and gs.teacher_id = (select auth.uid())
    )
  );

create policy "answers_delete_own_session"
  on public.answers for delete
  to authenticated
  using (
    exists (
      select 1 from public.game_sessions gs
      where gs.id = answers.session_id
        and gs.teacher_id = (select auth.uid())
    )
  );

-- 7. Hardened Participant RPCs
-- Security guarantees enforced directly in Postgres:
--  a) correct_option is NEVER returned before status = 'question_result'
--  b) submit_answer computes score on server & NEVER returns is_correct/points_awarded
--  c) UNIQUE (session_id, question_index, participant_id) prevents double answers
--  d) individual_device requires valid join_token and enforces server time limit

create or replace function public.rpc_get_session_public_state(
  p_join_code text,
  p_participant_token uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.game_sessions%rowtype;
  v_quiz_title text;
  v_question public.questions%rowtype;
  v_me public.participants%rowtype;
  v_has_me boolean := false;
  v_participants jsonb := '[]'::jsonb;
  v_answered_ids jsonb := '[]'::jsonb;
  v_question_json jsonb := null;
  v_result_json jsonb := null;
  v_leaderboard jsonb := null;
  v_my_answered boolean := false;
  v_my_answer public.answers%rowtype;
  v_has_my_answer boolean := false;
  v_my_rank integer := null;
  v_counts jsonb;
begin
  select * into v_session
  from public.game_sessions
  where join_code = trim(coalesce(p_join_code, ''));

  if not found then
    return jsonb_build_object('found', false);
  end if;

  select title into v_quiz_title
  from public.quizzes
  where id = v_session.quiz_id;

  -- Identify calling individual participant if token provided
  if p_participant_token is not null then
    select * into v_me
    from public.participants
    where session_id = v_session.id
      and join_token = p_participant_token;
    if found then
      v_has_me := true;
    end if;
  end if;

  -- Participants list (never expose join_token; hide scores while in lobby/active question)
  if v_session.status in ('question_result', 'podium', 'leaderboard', 'finished') then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'score', p.score,
          'correct_count', p.correct_count
        ) order by p.score desc, p.correct_count desc, p.name asc
      ),
      '[]'::jsonb
    ) into v_participants
    from public.participants p
    where p.session_id = v_session.id;
  else
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name
        ) order by p.created_at asc, p.name asc
      ),
      '[]'::jsonb
    ) into v_participants
    from public.participants p
    where p.session_id = v_session.id;
  end if;

  -- IDs of participants who already answered the current question (no option or correctness leaked)
  if v_session.status in ('question', 'question_result') then
    select coalesce(jsonb_agg(a.participant_id), '[]'::jsonb)
    into v_answered_ids
    from public.answers a
    where a.session_id = v_session.id
      and a.question_index = v_session.current_question_index;

    select * into v_question
    from public.questions
    where quiz_id = v_session.quiz_id
      and order_index = v_session.current_question_index;

    if found then
      -- Never include correct_option in question payload
      v_question_json := jsonb_build_object(
        'order_index', v_question.order_index,
        'question_text', v_question.question_text,
        'image_url', v_question.image_url,
        'option_a', v_question.option_a,
        'option_b', v_question.option_b,
        'option_c', v_question.option_c,
        'option_d', v_question.option_d,
        'time_limit_seconds', v_question.time_limit_seconds
      );
    end if;

    if v_has_me then
      select * into v_my_answer
      from public.answers
      where session_id = v_session.id
        and question_index = v_session.current_question_index
        and participant_id = v_me.id;
      if found then
        v_my_answered := true;
        v_has_my_answer := true;
      end if;
    end if;
  end if;

  -- Reveal question result ONLY after teacher/timer closes question
  if v_session.status = 'question_result' and v_question.id is not null then
    select jsonb_build_object(
      'A', count(*) filter (where selected_option = 'A'),
      'B', count(*) filter (where selected_option = 'B'),
      'C', count(*) filter (where selected_option = 'C'),
      'D', count(*) filter (where selected_option = 'D')
    ) into v_counts
    from public.answers
    where session_id = v_session.id
      and question_index = v_session.current_question_index;

    if v_has_me then
      select r.rn into v_my_rank
      from (
        select id, row_number() over (order by score desc, correct_count desc, name asc) as rn
        from public.participants
        where session_id = v_session.id
      ) r
      where r.id = v_me.id;
    end if;

    v_result_json := jsonb_build_object(
      'correct_option', v_question.correct_option,
      'counts', v_counts,
      'my_result', case
        when v_has_me then jsonb_build_object(
          'answered', v_has_my_answer,
          'selected_option', case when v_has_my_answer then v_my_answer.selected_option else null end,
          'is_correct', case when v_has_my_answer then v_my_answer.is_correct else false end,
          'points_awarded', case when v_has_my_answer then v_my_answer.points_awarded else 0 end,
          'total_score', v_me.score,
          'correct_count', v_me.correct_count,
          'rank', v_my_rank
        )
        else null
      end
    );
  end if;

  -- Final podium / leaderboard view
  if v_session.status in ('podium', 'leaderboard', 'finished') then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'name', r.name,
          'score', r.score,
          'correct_count', r.correct_count,
          'rank', r.rn
        ) order by r.rn asc
      ),
      '[]'::jsonb
    ) into v_leaderboard
    from (
      select
        id,
        name,
        score,
        correct_count,
        row_number() over (order by score desc, correct_count desc, name asc) as rn
      from public.participants
      where session_id = v_session.id
    ) r;

    if v_has_me then
      select r.rn into v_my_rank
      from (
        select id, row_number() over (order by score desc, correct_count desc, name asc) as rn
        from public.participants
        where session_id = v_session.id
      ) r
      where r.id = v_me.id;
    end if;
  end if;

  return jsonb_build_object(
    'found', true,
    'server_now', now(),
    'session', jsonb_build_object(
      'id', v_session.id,
      'join_code', v_session.join_code,
      'quiz_title', coalesce(v_quiz_title, ''),
      'mode', v_session.mode,
      'class_name', v_session.class_name,
      'status', v_session.status,
      'current_question_index', v_session.current_question_index,
      'total_questions', v_session.total_questions,
      'question_started_at', v_session.question_started_at,
      'question_closed_at', v_session.question_closed_at
    ),
    'participants', v_participants,
    'answered_participant_ids', v_answered_ids,
    'question', v_question_json,
    'result', v_result_json,
    'leaderboard', v_leaderboard,
    'me', case
      when v_has_me then jsonb_build_object(
        'id', v_me.id,
        'name', v_me.name,
        'answered', v_my_answered,
        'score', case when v_session.status in ('question_result', 'podium', 'leaderboard', 'finished') then v_me.score else null end,
        'correct_count', case when v_session.status in ('question_result', 'podium', 'leaderboard', 'finished') then v_me.correct_count else null end,
        'rank', v_my_rank
      )
      else null
    end
  );
end;
$$;

create or replace function public.rpc_join_individual_session(
  p_join_code text,
  p_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.game_sessions%rowtype;
  v_clean_name text;
  v_participant public.participants%rowtype;
begin
  v_clean_name := trim(coalesce(p_name, ''));
  if length(v_clean_name) < 1 or length(v_clean_name) > 80 then
    return jsonb_build_object(
      'ok', false,
      'code', 'INVALID_NAME',
      'message', 'Nama harus diisi (maksimal 80 karakter).'
    );
  end if;

  select * into v_session
  from public.game_sessions
  where join_code = trim(coalesce(p_join_code, ''));

  if not found then
    return jsonb_build_object(
      'ok', false,
      'code', 'SESSION_NOT_FOUND',
      'message', 'Kode gabung tidak ditemukan.'
    );
  end if;

  if v_session.mode <> 'individual_device' then
    return jsonb_build_object(
      'ok', false,
      'code', 'WRONG_MODE',
      'message', 'Sesi ini menggunakan mode 1 device bersama.'
    );
  end if;

  if v_session.status <> 'lobby' then
    return jsonb_build_object(
      'ok', false,
      'code', 'SESSION_STARTED',
      'message', 'Kuis sudah dimulai atau selesai, tidak dapat bergabung lagi.'
    );
  end if;

  begin
    insert into public.participants (session_id, name)
    values (v_session.id, v_clean_name)
    returning * into v_participant;
  exception
    when unique_violation then
      return jsonb_build_object(
        'ok', false,
        'code', 'NAME_TAKEN',
        'message', 'Nama tersebut sudah digunakan peserta lain. Coba tambahkan inisial atau nama belakang.'
      );
  end;

  return jsonb_build_object(
    'ok', true,
    'session_id', v_session.id,
    'participant_id', v_participant.id,
    'name', v_participant.name,
    'join_token', v_participant.join_token
  );
end;
$$;

create or replace function public.rpc_submit_answer(
  p_join_code text,
  p_participant_id uuid,
  p_question_index integer,
  p_selected_option text,
  p_join_token uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.game_sessions%rowtype;
  v_participant public.participants%rowtype;
  v_question public.questions%rowtype;
  v_option text;
  v_is_correct boolean;
  v_points integer := 0;
  v_limit_ms integer;
  v_elapsed_ms integer := null;
  v_remaining_ratio numeric;
begin
  v_option := upper(trim(coalesce(p_selected_option, '')));
  if v_option not in ('A', 'B', 'C', 'D') then
    return jsonb_build_object(
      'ok', false,
      'code', 'INVALID_OPTION',
      'message', 'Pilihan jawaban tidak valid.'
    );
  end if;

  select * into v_session
  from public.game_sessions
  where join_code = trim(coalesce(p_join_code, ''));

  if not found then
    return jsonb_build_object(
      'ok', false,
      'code', 'SESSION_NOT_FOUND',
      'message', 'Sesi kuis tidak ditemukan.'
    );
  end if;

  if v_session.status <> 'question' or v_session.current_question_index <> p_question_index then
    return jsonb_build_object(
      'ok', false,
      'code', 'QUESTION_CLOSED',
      'message', 'Soal sudah ditutup atau telah berpindah.'
    );
  end if;

  select * into v_participant
  from public.participants
  where id = p_participant_id
    and session_id = v_session.id;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'code', 'PARTICIPANT_NOT_FOUND',
      'message', 'Peserta tidak terdaftar di sesi ini.'
    );
  end if;

  if v_session.mode = 'individual_device' then
    if p_join_token is null or v_participant.join_token <> p_join_token then
      return jsonb_build_object(
        'ok', false,
        'code', 'UNAUTHORIZED_PARTICIPANT',
        'message', 'Sesi peserta tidak valid.'
      );
    end if;
  end if;

  select * into v_question
  from public.questions
  where quiz_id = v_session.quiz_id
    and order_index = v_session.current_question_index;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'code', 'QUESTION_NOT_FOUND',
      'message', 'Soal tidak ditemukan.'
    );
  end if;

  v_is_correct := (v_option = v_question.correct_option);

  if v_session.mode = 'shared_device' then
    -- Fair scoring: 1000 points for correct answer, no speed bonus
    v_points := case when v_is_correct then 1000 else 0 end;
    v_elapsed_ms := null;
  else
    -- Individual mode: 1000 base points + up to 500 speed bonus, validated on server clock
    v_limit_ms := v_question.time_limit_seconds * 1000;
    v_elapsed_ms := greatest(
      0,
      floor(extract(epoch from (now() - coalesce(v_session.question_started_at, now()))) * 1000)::integer
    );

    -- Allow 2s network latency grace window
    if v_elapsed_ms > v_limit_ms + 2000 then
      return jsonb_build_object(
        'ok', false,
        'code', 'TIME_UP',
        'message', 'Waktu menjawab sudah habis.'
      );
    end if;

    v_remaining_ratio := greatest(
      0.0,
      least(1.0, (v_limit_ms - least(v_elapsed_ms, v_limit_ms))::numeric / v_limit_ms::numeric)
    );
    v_points := case
      when v_is_correct then 1000 + round(500 * v_remaining_ratio)::integer
      else 0
    end;
  end if;

  begin
    insert into public.answers (
      session_id,
      question_id,
      question_index,
      participant_id,
      selected_option,
      is_correct,
      points_awarded,
      response_time_ms
    )
    values (
      v_session.id,
      v_question.id,
      v_session.current_question_index,
      v_participant.id,
      v_option,
      v_is_correct,
      v_points,
      v_elapsed_ms
    );
  exception
    when unique_violation then
      return jsonb_build_object(
        'ok', false,
        'code', 'ALREADY_ANSWERED',
        'message', 'Jawaban untuk soal ini sudah tercatat.'
      );
  end;

  update public.participants
  set
    score = score + v_points,
    correct_count = correct_count + (case when v_is_correct then 1 else 0 end)
  where id = v_participant.id;

  -- Never return is_correct or points_awarded while question is active
  return jsonb_build_object(
    'ok', true,
    'saved', true
  );
end;
$$;

-- Explicit execute permissions on RPCs
revoke all on function public.rpc_get_session_public_state(text, uuid) from public;
grant execute on function public.rpc_get_session_public_state(text, uuid) to anon, authenticated;

revoke all on function public.rpc_join_individual_session(text, text) from public;
grant execute on function public.rpc_join_individual_session(text, text) to anon, authenticated;

revoke all on function public.rpc_submit_answer(text, uuid, integer, text, uuid) from public;
grant execute on function public.rpc_submit_answer(text, uuid, integer, text, uuid) to anon, authenticated;

-- 8. Storage bucket for question images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'question-images',
  'question-images',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

create policy "question_images_public_read"
  on storage.objects for select
  using (bucket_id = 'question-images');

create policy "question_images_teacher_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'question-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "question_images_teacher_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'question-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'question-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "question_images_teacher_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'question-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 9. Enable Realtime Postgres Changes for authenticated teacher host views
-- (anon has no RLS SELECT policy on these tables, so zero data leaks to participants)
alter publication supabase_realtime add table public.game_sessions;
alter publication supabase_realtime add table public.participants;
alter publication supabase_realtime add table public.answers;

