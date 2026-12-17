'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  School,
  User,
  Mail,
  Lock,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { translateAuthError } from '@/lib/auth-errors';
import { BrandLogo } from '@/components/BrandLogo';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';

export default function DaftarPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successModal, setSuccessModal] = useState<{
    open: boolean;
    needsEmailConfirmation: boolean;
  }>({ open: false, needsEmailConfirmation: false });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedSchool = schoolName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setError('Nama lengkap wajib diisi.');
      return;
    }
    if (!trimmedSchool) {
      setError('Nama sekolah wajib diisi.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (password.length < 6) {
      setError('Kata sandi minimal terdiri dari 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Ulangi kata sandi tidak cocok dengan kata sandi.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            full_name: trimmedName,
            school_name: trimmedSchool,
          },
        },
      });

      if (signUpError) {
        setError(translateAuthError(signUpError.message));
        return;
      }

      // Jika email sudah terdaftar dan confirm email aktif, identities kosong
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        setError('Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.');
        return;
      }

      const needsEmailConfirmation = !data.session;
      setSuccessModal({
        open: true,
        needsEmailConfirmation,
      });
    } catch {
      setError('Terjadi kesalahan jaringan. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F5FF] flex flex-col items-center justify-center px-4 py-10">
      <div className="mb-6">
        <BrandLogo href="/" size="lg" />
      </div>

      <div className="w-full max-w-md rounded-3xl bg-white p-7 sm:p-8 shadow-sm border border-indigo-100/80">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-[#18182F]">Daftar Akun Guru</h1>
          <p className="text-sm text-slate-500 mt-1">
            Buat akun untuk mulai menyusun dan memimpin kuis di kelas.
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

        <GoogleAuthButton
          label="Daftar dengan Google"
          onError={(msg) => setError(msg)}
        />

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium text-slate-400">
            atau daftar dengan email
          </span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="fullName"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Nama Lengkap
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Ibu Siti Aminah, S.Pd."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="schoolName"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Nama Sekolah
            </label>
            <div className="relative">
              <School className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="schoolName"
                name="schoolName"
                type="text"
                autoComplete="organization"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Contoh: SDN 01 Nusantara"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-4 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition"
              />
            </div>
          </div>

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
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-11 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Ulangi Kata Sandi
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang kata sandi"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-11 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword
                    ? 'Sembunyikan ulangi kata sandi'
                    : 'Tampilkan ulangi kata sandi'
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4B3FE4] px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#3D32C9] transition disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{loading ? 'Mendaftarkan...' : 'Daftar Sekarang'}</span>
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Sudah punya akun guru?{' '}
          <Link
            href="/masuk"
            className="font-semibold text-[#4B3FE4] hover:underline"
          >
            Masuk di sini
          </Link>
        </p>
      </div>

      {/* Pop-up Berhasil Daftar */}
      {successModal.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="daftar-berhasil-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-xl border border-indigo-100">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>

            <h2
              id="daftar-berhasil-title"
              className="text-xl font-bold text-[#18182F]"
            >
              Pendaftaran Berhasil!
            </h2>

            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Selamat bergabung, <strong>{fullName.trim()}</strong> ({schoolName.trim()}).{' '}
              {successModal.needsEmailConfirmation
                ? 'Silakan periksa kotak masuk email Anda untuk konfirmasi akun sebelum masuk.'
                : 'Akun guru Anda sudah aktif dan siap digunakan untuk membuat kuis.'}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              {successModal.needsEmailConfirmation ? (
                <button
                  type="button"
                  onClick={() => router.push('/masuk')}
                  className="w-full rounded-2xl bg-[#4B3FE4] px-5 py-3 text-sm font-semibold text-white hover:bg-[#3D32C9] transition"
                >
                  Ke Halaman Masuk
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    router.push('/beranda');
                    router.refresh();
                  }}
                  className="w-full rounded-2xl bg-[#4B3FE4] px-5 py-3 text-sm font-semibold text-white hover:bg-[#3D32C9] transition"
                >
                  Buka Beranda
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
