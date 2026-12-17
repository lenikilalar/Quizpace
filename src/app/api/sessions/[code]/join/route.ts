import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { broadcastSessionEvent } from '@/lib/realtime';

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

  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: 'BAD_REQUEST', message: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    return NextResponse.json(
      { ok: false, code: 'INVALID_NAME', message: 'Nama peserta wajib diisi.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('rpc_join_individual_session', {
    p_join_code: cleanCode,
    p_name: name,
  });

  if (error) {
    return NextResponse.json(
      { ok: false, code: 'SERVER_ERROR', message: 'Gagal bergabung ke sesi.' },
      { status: 500 }
    );
  }

  const result = data as Record<string, unknown>;
  if (result?.ok) {
    await broadcastSessionEvent(supabase, cleanCode, 'participants_updated', {
      participantId: result.participant_id,
    });
  }

  return NextResponse.json(result, {
    status: result?.ok ? 200 : 400,
    headers: { 'Cache-Control': 'no-store' },
  });
}
