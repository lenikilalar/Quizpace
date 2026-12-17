'use client';

import { Suspense, useState, useEffect, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Lock,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { translateAuthError } from '@/lib/auth-errors';
import { BrandLogo } from '@/components/BrandLogo';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';

function MasukForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [authMethod, setAuthMethod] = useState<'password' | 'magic_link'>(
    'password'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [magicLinkSent, setMagicLinkSent] = useState(false);

  useEffect(() => {
    const errParam = searchParams.get('error');
    if (errParam) {
      setError(translateAuthError(errParam));
    }
  }, [searchParams]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMagicLinkSent(false);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Masukkan alamat email yang valid.');
      return;
    }

    if (authMethod === 'password' && !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();

      if (authMethod === 'magic_link') {
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: trimmedEmail,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/beranda`,
          },
        });

        if (otpError) {
          setError(translateAuthError(otpError.message));
          return;
        }

        setMagicLinkSent(true);
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (signInError) {
        setError(translateAuthError(signInError.message));
        return;
      }

      router.push('/beranda');
      router.refresh();
    } catch {
      setError('Terjadi kesalahan jaringan. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-3xl bg-white p-7 sm:p-8 shadow-sm border border-indigo-100/80">
      <div className="text-center mb-6">
        <h1 className="text-2xl font-bold text-[#18182F]">Masuk Guru</h1>
        <p className="text-sm text-slate-500 mt-1">
          Masuk untuk mengelola soal dan membuka lobby kuis kelas.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {magicLinkSent && (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
          <span>
            Link masuk sudah dikirim ke <strong>{email.trim()}</strong>.
            Silakan buka email Anda dan klik tautan tersebut untuk masuk.
          </span>
        </div>
      )}

      {/* Tombol Login Google */}
      <GoogleAuthButton
        label="Masuk dengan Google"
        onError={(msg) => setError(msg)}
      />

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-medium text-slate-400">
          atau masuk dengan email
        </span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Pilihan Metode Email: Kata Sandi atau Link Email */}
      <div className="mb-4 grid grid-cols-2 rounded-xl bg-[#F5F5FF] p-1">
        <button
          type="button"
          onClick={() => {
            setAuthMethod('password');
            setError(null);
            setMagicLinkSent(false);
          }}
          className={`rounded-lg py-2 text-xs font-semibold transition ${
            authMethod === 'password'
              ? 'bg-white text-[#4B3FE4] shadow-2xs'
              : 'text-slate-600 hover:text-[#18182F]'
          }`}
        >
          Email & Kata Sandi
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMethod('magic_link');
            setError(null);
            setMagicLinkSent(false);
          }}
          className={`rounded-lg py-2 text-xs font-semibold transition ${
            authMethod === 'magic_link'
              ? 'bg-white text-[#4B3FE4] shadow-2xs'
              : 'text-slate-600 hover:text-[#18182F]'
          }`}
        >
          Link Masuk Email
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@sekolah.sch.id"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition"
            />
          </div>
        </div>

        {authMethod === 'password' && (
          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-11 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? 'Sembunyikan kata sandi'
                    : 'Tampilkan kata sandi'
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4B3FE4] px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#3D32C9] transition disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : authMethod === 'magic_link' ? (
            <Send className="h-4 w-4" />
          ) : null}
          <span>
            {loading
              ? 'Memproses...'
              : authMethod === 'magic_link'
              ? 'Kirim Link Masuk ke Email'
              : 'Masuk'}
          </span>
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Belum punya akun?{' '}
        <Link
          href="/daftar"
          className="font-semibold text-[#4B3FE4] hover:underline"
        >
          Daftar di sini
        </Link>
      </p>

      <div className="mt-5 pt-5 border-t border-slate-100 text-center">
        <Link
          href="/gabung"
          className="text-xs font-medium text-slate-500 hover:text-[#4B3FE4] transition"
        >
          Siswa ingin bergabung ke kuis? Klik di sini
        </Link>
      </div>
    </div>
  );
}

export default function MasukPage() {
  return (
    <div className="min-h-screen bg-[#F5F5FF] flex flex-col items-center justify-center px-4 py-10">
      <div className="mb-6">
        <BrandLogo href="/" size="lg" />
      </div>
      <Suspense
        fallback={
          <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#4B3FE4]" />
          </div>
        }
      >
        <MasukForm />
      </Suspense>
    </div>
  );
}
