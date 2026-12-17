'use client';

import { useState, useRef, type ChangeEvent } from 'react';
import {
  FileUp,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Check,
  AlertCircle,
} from 'lucide-react';
import { OPTIONS_META, getOptionText } from '@/lib/options';
import type { ParsedPdfQuestion } from '@/lib/pdf-question-parser';
import type { OptionKey, QuestionDraft } from '@/types/quiz';

interface ImportPdfModalProps {
  open: boolean;
  onClose: () => void;
  onImportQuestions: (questions: QuestionDraft[]) => void;
}

interface SelectableParsedQuestion extends ParsedPdfQuestion {
  selected: boolean;
}

export function ImportPdfModal({
  open,
  onClose,
  onImportQuestions,
}: ImportPdfModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [totalPages, setTotalPages] = useState<number>(0);
  const [items, setItems] = useState<SelectableParsedQuestion[]>([]);

  if (!open) return null;

  function resetState() {
    setError(null);
    setWarnings([]);
    setFileName('');
    setTotalPages(0);
    setItems([]);
  }

  function handleClose() {
    if (loading) return;
    resetState();
    onClose();
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setWarnings([]);
    setFileName(file.name);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/quizzes/import-pdf', {
        method: 'POST',
        body: formData,
      });

      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        totalPages?: number;
        questions?: ParsedPdfQuestion[];
        warnings?: string[];
      };

      if (!res.ok || !data.ok) {
        setError(data.message || 'Gagal memproses file PDF.');
        setItems([]);
        return;
      }

      setTotalPages(data.totalPages ?? 0);
      setWarnings(data.warnings ?? []);
      setItems(
        (data.questions ?? []).map((q) => ({
          ...q,
          selected: true,
        }))
      );
    } catch {
      setError('Terjadi kesalahan jaringan saat memproses PDF.');
      setItems([]);
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function toggleSelect(index: number) {
    setItems((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, selected: !item.selected } : item
      )
    );
  }

  function changeCorrectOption(index: number, option: OptionKey) {
    setItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { ...item, correct_option: option, hasDetectedAnswer: true }
          : item
      )
    );
  }

  const selectedCount = items.filter((i) => i.selected).length;

  function handleConfirmImport() {
    const chosen: QuestionDraft[] = items
      .filter((i) => i.selected)
      .map((q) => ({
        localId:
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        question_text: q.question_text,
        image_url: '',
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct_option: q.correct_option,
        time_limit_seconds: q.time_limit_seconds,
      }));

    if (chosen.length === 0) return;
    onImportQuestions(chosen);
    resetState();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-pdf-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-3xl bg-white shadow-2xl border border-indigo-100 overflow-hidden">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECEBFF] text-[#4B3FE4]">
              <FileUp className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="import-pdf-title"
                className="text-lg font-bold text-[#18182F]"
              >
                Import Soal dari PDF
              </h2>
              <p className="text-xs text-slate-500">
                Ekstrak otomatis soal pilihan ganda (A–D) dari dokumen PDF teks
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup"
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body Modal */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Area Upload */}
          <div className="rounded-2xl border-2 border-dashed border-[#4B3FE4]/30 bg-[#F5F5FF]/60 p-6 text-center space-y-3">
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFileSelect}
              className="hidden"
            />
            <FileText className="mx-auto h-10 w-10 text-[#4B3FE4]" />
            <div>
              <p className="text-sm font-bold text-[#18182F]">
                {fileName
                  ? `File: ${fileName} (${totalPages} halaman)`
                  : 'Pilih file PDF berisi soal pilihan ganda'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Mendukung format standar: <code>1. Pertanyaan</code>, opsi{' '}
                <code>A.</code>–<code>D.</code>, dan{' '}
                <code>Kunci: A</code> (per soal atau di akhir halaman). Maks. 10 MB.
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4B3FE4] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3D32C9] transition disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="h-4 w-4" />
              )}
              <span>
                {loading
                  ? 'Membaca & mengekstrak soal...'
                  : items.length > 0
                  ? 'Pilih File PDF Lain'
                  : 'Pilih File PDF'}
              </span>
            </button>
          </div>

          {/* Error */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Warnings */}
          {warnings.length > 0 && (
            <div className="space-y-2">
              {warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-800"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Pratinjau Soal Hasil Ekstraksi */}
          {items.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-[#18182F]">
                  Pratinjau Soal Terdeteksi ({selectedCount} dari {items.length}{' '}
                  dipilih)
                </p>
                <span className="text-xs text-slate-500">
                  Klik huruf opsi untuk mengubah kunci jawaban
                </span>
              </div>

              <div className="space-y-3">
                {items.map((q, idx) => (
                  <div
                    key={`${q.number}-${idx}`}
                    className={`rounded-2xl border p-4 transition space-y-3 ${
                      q.selected
                        ? 'border-indigo-200 bg-white'
                        : 'border-slate-200 bg-slate-50/70 opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleSelect(idx)}
                        aria-label={`Pilih soal ${idx + 1}`}
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                          q.selected
                            ? 'border-[#4B3FE4] bg-[#4B3FE4] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {q.selected && <Check className="h-3.5 w-3.5" />}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[#4B3FE4]">
                            Soal #{q.number}
                          </span>
                          {!q.hasDetectedAnswer && (
                            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              Kunci belum terdeteksi — pilih jawaban benar
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[#18182F]">
                          {q.question_text}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2 pl-8">
                      {OPTIONS_META.map((opt) => {
                        const isCorrect = q.correct_option === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => changeCorrectOption(idx, opt.key)}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                              isCorrect
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold'
                                : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-indigo-300'
                            }`}
                          >
                            <span
                              style={{ backgroundColor: opt.bgHex }}
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white"
                            >
                              {opt.key}
                            </span>
                            <span className="flex-1 break-words">
                              {getOptionText(q, opt.key)}
                            </span>
                            {isCorrect && (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Modal */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-6 py-4 bg-slate-50/60">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={handleConfirmImport}
            className="inline-flex items-center gap-2 rounded-xl bg-[#4B3FE4] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#3D32C9] transition disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              Masukkan {selectedCount} Soal ke Kuis
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
