'use client';

import { useState, useEffect, useCallback, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, Hash, AlertCircle } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import type { PublicSessionState } from '@/types/quiz';

interface JoinQuizClientProps {
  initialCode?: string;
}

export function JoinQuizClient({ initialCode = '' }: JoinQuizClientProps) {
  const router = useRouter();
  const sanitizedInitial = initialCode.replace(/\D/g, '').slice(0, 6);
  const [code, setCode] = useState(sanitizedInitial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookupAndRedirect = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.replace(/\D/g, '').slice(0, 6);
      if (clean.length !== 6) {
        setError('Masukkan kode gabung yang terdiri dari 6 angka.');
        return;
      }

      setError(null);
      setLoading(true);
      try {
        const res = await fetch(`/api/sessions/${clean}/state`, {
          cache: 'no-store',
        });
        const data = (await res.json()) as PublicSessionState;

        if (!res.ok || !data.found || !data.session) {
          setError(
            'Kode gabung tidak ditemukan. Periksa kembali angka di layar guru.'
          );
          setLoading(false);
          return;
        }

        if (data.session.mode === 'shared_device') {
          router.push(`/main/bersama/${clean}`);
        } else {
          router.push(`/main/individu/${clean}`);
        }
      } catch {
        setError('Gagal terhubung ke server. Periksa koneksi internet Anda.');
        setLoading(false);
      }
    },
    [router]
  );

  // Jika datang dari scan QR (?kode=123456), otomatis arahkan
  useEffect(() => {
    if (sanitizedInitial.length === 6) {
      lookupAndRedirect(sanitizedInitial);
    }
  }, [sanitizedInitial, lookupAndRedirect]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    lookupAndRedirect(code);
  }

  return (
    <div className="min-h-screen bg-[#F5F5FF] flex flex-col items-center justify-center px-4 py-10">
      <div className="mb-7">
        <BrandLogo href="/" size="lg" />
      </div>

      <div className="w-full max-w-md rounded-3xl bg-white p-7 sm:p-9 shadow-sm border border-indigo-100/80 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECEBFF] text-[#4B3FE4]">
          <Hash className="h-7 w-7" />
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold text-[#18182F]">
          Gabung Kuis
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Masukkan kode 6 angka yang tampil di layar guru.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            value={code}
            onChange={(e) => {
              setError(null);
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
            }}
            placeholder="000000"
            aria-label="Kode Gabung 6 Digit"
            className="w-full rounded-2xl border-2 border-slate-200 bg-[#F5F5FF]/60 px-4 py-4 text-center text-3xl sm:text-4xl font-extrabold tracking-[0.35em] text-[#18182F] placeholder:text-slate-300 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#4B3FE4]/15 transition"
          />

          <button
            type="submit"
            disabled={loading || code.length !== 6}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4B3FE4] px-6 py-4 text-base font-bold text-white shadow-md shadow-[#4B3FE4]/20 hover:bg-[#3D32C9] transition disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ArrowRight className="h-5 w-5" />
            )}
            <span>{loading ? 'Mencari Sesi...' : 'Gabung Sekarang'}</span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <Link
            href="/masuk"
            className="text-xs font-medium text-slate-500 hover:text-[#4B3FE4] transition"
          >
            Anda seorang guru? Masuk di sini
          </Link>
        </div>
      </div>
    </div>
  );
}
