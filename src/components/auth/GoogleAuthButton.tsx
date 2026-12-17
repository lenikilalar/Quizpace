'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { translateAuthError } from '@/lib/auth-errors';

interface GoogleAuthButtonProps {
  label?: string;
  onError?: (message: string) => void;
}

export function GoogleAuthButton({
  label = 'Masuk dengan Google',
  onError,
}: GoogleAuthButtonProps) {
  const [loading, setLoading] = useState(false);

  async function handleGoogleLogin() {
    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/beranda`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });

      if (error) {
        onError?.(translateAuthError(error.message));
        setLoading(false);
      }
      // Jika sukses, browser otomatis diarahkan ke Google OAuth
    } catch {
      onError?.('Gagal memulai login Google. Periksa koneksi internet Anda.');
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleGoogleLogin}
      disabled={loading}
      className="w-full inline-flex items-center justify-center gap-3 rounded-2xl border-2 border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-[#18182F] shadow-2xs hover:border-slate-300 hover:bg-slate-50 transition disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin text-[#4B3FE4]" />
      ) : (
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.23 1.16-3.26 0-6.02-2.2-7-5.16H1.01v3.14C3.05 21.2 7.21 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5 13.99c-.25-.73-.39-1.51-.39-2.32s.14-1.59.39-2.32V6.21H1.01A11.99 11.99 0 0 0 0 11.67c0 1.93.46 3.76 1.01 5.46L5 13.99Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.01 6.86L5 9.99c.98-2.96 3.74-5.24 7-5.24Z"
          />
        </svg>
      )}
      <span>{loading ? 'Mengarahkan ke Google...' : label}</span>
    </button>
  );
}
