-- Atomic quiz + questions save function (SECURITY INVOKER -> strictly enforces RLS)
create or replace function public.teacher_save_quiz(
  p_quiz_id uuid,
  p_title text,
  p_questions jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz_id uuid := p_quiz_id;
  v_clean_title text := trim(coalesce(p_title, ''));
  v_item jsonb;
  v_idx integer := 0;
  v_q_id uuid;
  v_kept_ids uuid[] := array[]::uuid[];
  v_existing_owner uuid;
begin
  if v_uid is null then
    raise exception 'Tidak terautentikasi.';
  end if;

  if length(v_clean_title) < 1 or length(v_clean_title) > 200 then
    raise exception 'Judul kuis harus diisi (maksimal 200 karakter).';
  end if;

  if p_questions is null or jsonb_typeof(p_questions) <> 'array' or jsonb_array_length(p_questions) < 1 then
    raise exception 'Kuis minimal harus memiliki 1 soal.';
  end if;

  if v_quiz_id is null then
    insert into public.quizzes (teacher_id, title)
    values (v_uid, v_clean_title)
    returning id into v_quiz_id;
  else
    select teacher_id into v_existing_owner
    from public.quizzes
    where id = v_quiz_id;

    if not found or v_existing_owner <> v_uid then
      raise exception 'Kuis tidak ditemukan atau Anda tidak memiliki akses.';
    end if;

    update public.quizzes
    set title = v_clean_title, updated_at = now()
    where id = v_quiz_id;
  end if;

  set constraints public.uq_questions_quiz_order deferred;

  for v_item in select value from jsonb_array_elements(p_questions)
  loop
    if nullif(trim(coalesce(v_item->>'id', '')), '') is not null then
      v_kept_ids := array_append(v_kept_ids, (v_item->>'id')::uuid);
    end if;
  end loop;

  if array_length(v_kept_ids, 1) is null then
    delete from public.questions where quiz_id = v_quiz_id;
  else
    delete from public.questions
    where quiz_id = v_quiz_id
      and not (id = any(v_kept_ids));
  end if;

  v_idx := 0;
  for v_item in select value from jsonb_array_elements(p_questions)
  loop
    v_q_id := nullif(trim(coalesce(v_item->>'id', '')), '')::uuid;

    if v_q_id is not null and exists (
      select 1 from public.questions where id = v_q_id and quiz_id = v_quiz_id
    ) then
      update public.questions
      set
        order_index = v_idx,
        question_text = trim(v_item->>'question_text'),
        image_url = nullif(trim(coalesce(v_item->>'image_url', '')), ''),
        option_a = trim(v_item->>'option_a'),
        option_b = trim(v_item->>'option_b'),
        option_c = trim(v_item->>'option_c'),
        option_d = trim(v_item->>'option_d'),
        correct_option = upper(trim(v_item->>'correct_option')),
        time_limit_seconds = coalesce((v_item->>'time_limit_seconds')::integer, 30),
        updated_at = now()
      where id = v_q_id and quiz_id = v_quiz_id;
    else
      insert into public.questions (
        quiz_id,
        order_index,
        question_text,
        image_url,
        option_a,
        option_b,
        option_c,
        option_d,
        correct_option,
        time_limit_seconds
      )
      values (
        v_quiz_id,
        v_idx,
        trim(v_item->>'question_text'),
        nullif(trim(coalesce(v_item->>'image_url', '')), ''),
        trim(v_item->>'option_a'),
        trim(v_item->>'option_b'),
        trim(v_item->>'option_c'),
        trim(v_item->>'option_d'),
        upper(trim(v_item->>'correct_option')),
        coalesce((v_item->>'time_limit_seconds')::integer, 30)
      );
    end if;

    v_idx := v_idx + 1;
  end loop;

  return v_quiz_id;
end;
$$;

revoke all on function public.teacher_save_quiz(uuid, text, jsonb) from public, anon;
grant execute on function public.teacher_save_quiz(uuid, text, jsonb) to authenticated;
