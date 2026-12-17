import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const cleanCode = code.trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    return NextResponse.json(
      { found: false, message: 'Kode gabung harus terdiri dari 6 angka.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const tokenParam = request.nextUrl.searchParams.get('token');
  const participantToken =
    tokenParam && UUID_REGEX.test(tokenParam) ? tokenParam : null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('rpc_get_session_public_state', {
    p_join_code: cleanCode,
    p_participant_token: participantToken,
  });

  if (error) {
    return NextResponse.json(
      { found: false, message: 'Gagal memuat status sesi kuis.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(data, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
