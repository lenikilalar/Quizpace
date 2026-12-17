import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const nextParam = searchParams.get('next');
  const oauthError =
    searchParams.get('error_description') || searchParams.get('error');

  // Pastikan redirect tujuan hanya path relatif yang aman
  const safeNext =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : '/beranda';

  const forwardedHost = request.headers.get('x-forwarded-host');
  const isLocalEnv = process.env.NODE_ENV === 'development';
  const baseUrl =
    !isLocalEnv && forwardedHost ? `https://${forwardedHost}` : origin;

  if (oauthError) {
    const errUrl = new URL('/masuk', baseUrl);
    errUrl.searchParams.set('error', oauthError);
    return NextResponse.redirect(errUrl);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(new URL(safeNext, baseUrl));
    }

    const errUrl = new URL('/masuk', baseUrl);
    errUrl.searchParams.set('error', error.message);
    return NextResponse.redirect(errUrl);
  }

  const fallbackUrl = new URL('/masuk', baseUrl);
  fallbackUrl.searchParams.set(
    'error',
    'Sesi autentikasi tidak ditemukan atau kedaluwarsa.'
  );
  return NextResponse.redirect(fallbackUrl);
}
