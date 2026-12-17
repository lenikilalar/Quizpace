import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { broadcastSessionEvent } from '@/lib/realtime';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const cleanCode = code.trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    return NextResponse.json(
      { ok: false, code: 'INVALID_CODE', message: 'Kode gabung tidak valid.' },
      { status: 400 }
    );
  }

  let body: {
    participantId?: unknown;
    questionIndex?: unknown;
    selectedOption?: unknown;
    joinToken?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: 'BAD_REQUEST', message: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const participantId =
    typeof body.participantId === 'string' && UUID_REGEX.test(body.participantId)
      ? body.participantId
      : null;
  const questionIndex =
    typeof body.questionIndex === 'number' && Number.isInteger(body.questionIndex)
      ? body.questionIndex
      : -1;
  const selectedOption =
    typeof body.selectedOption === 'string'
      ? body.selectedOption.trim().toUpperCase()
      : '';
  const joinToken =
    typeof body.joinToken === 'string' && UUID_REGEX.test(body.joinToken)
      ? body.joinToken
      : null;

  if (!participantId || questionIndex < 0 || !['A', 'B', 'C', 'D'].includes(selectedOption)) {
    return NextResponse.json(
      { ok: false, code: 'INVALID_PAYLOAD', message: 'Data jawaban tidak lengkap.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('rpc_submit_answer', {
    p_join_code: cleanCode,
    p_participant_id: participantId,
    p_question_index: questionIndex,
    p_selected_option: selectedOption,
    p_join_token: joinToken,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, code: 'SERVER_ERROR', message: 'Gagal menyimpan jawaban.' },
      { status: 500 }
    );
  }

  const result = data as { ok?: boolean; saved?: boolean; code?: string; message?: string };
  if (result?.ok) {
    await broadcastSessionEvent(supabase, cleanCode, 'answer_submitted', {
      participantId,
      questionIndex,
    });
    // Jaminan keamanan: jangan pernah mengembalikan info benar/salah atau skor saat soal aktif
    return NextResponse.json(
      { ok: true, saved: true },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      ok: false,
      code: result?.code || 'SUBMIT_FAILED',
      message: result?.message || 'Jawaban tidak dapat disimpan.',
    },
    { status: 400, headers: { 'Cache-Control': 'no-store' } }
  );
}
