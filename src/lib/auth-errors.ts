export function translateAuthError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Email atau kata sandi salah. Silakan periksa kembali.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email Anda belum dikonfirmasi. Silakan cek kotak masuk email Anda terlebih dahulu.';
  }
  if (
    lower.includes('user already registered') ||
    lower.includes('already been registered')
  ) {
    return 'Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.';
  }
  if (lower.includes('password should be at least')) {
    return 'Kata sandi minimal terdiri dari 6 karakter.';
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('over_email_send_rate_limit')
  ) {
    return 'Terlalu banyak percobaan dalam waktu singkat. Silakan tunggu sebentar lalu coba lagi.';
  }
  if (
    lower.includes('invalid email') ||
    lower.includes('unable to validate email')
  ) {
    return 'Format alamat email tidak valid.';
  }
  if (
    lower.includes('unsupported provider') ||
    lower.includes('provider is not enabled')
  ) {
    return 'Login Google belum diaktifkan di proyek Supabase. Aktifkan provider Google di Supabase Dashboard → Authentication → Providers → Google.';
  }
  if (lower.includes('access_denied')) {
    return 'Masuk dengan Google dibatalkan.';
  }

  return message || 'Terjadi kesalahan. Silakan coba lagi.';
}
