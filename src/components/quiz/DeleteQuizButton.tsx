'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface DeleteQuizButtonProps {
  quizId: string;
  quizTitle: string;
}

export function DeleteQuizButton({ quizId, quizTitle }: DeleteQuizButtonProps) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: delError } = await supabase
        .from('quizzes')
        .delete()
        .eq('id', quizId);

      if (delError) {
        setError(delError.message || 'Gagal menghapus kuis.');
        setDeleting(false);
        return;
      }

      router.push('/beranda');
      router.refresh();
    } catch {
      setError('Terjadi kesalahan jaringan.');
      setDeleting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 transition"
      >
        <Trash2 className="h-4 w-4" />
        <span>Hapus</span>
      </button>

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-[#18182F]">Hapus Kuis?</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Kuis <strong>{quizTitle}</strong> beserta seluruh soal dan riwayat
              sesinya akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </p>

            {error && (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{deleting ? 'Menghapus...' : 'Ya, Hapus Kuis'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
