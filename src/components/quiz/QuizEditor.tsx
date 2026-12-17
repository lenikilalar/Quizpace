'use client';

import { useState, useRef, type ChangeEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Check,
  Clock,
  Image as ImageIcon,
  Link2,
  Upload,
  FileUp,
  Save,
  Loader2,
  ArrowUp,
  ArrowDown,
  Copy,
  X,
  AlertCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { OPTIONS_META, TIME_LIMIT_PRESETS } from '@/lib/options';
import { ImportPdfModal } from '@/components/quiz/ImportPdfModal';
import type { OptionKey, QuestionDraft } from '@/types/quiz';

interface QuizEditorProps {
  mode: 'create' | 'edit';
  quizId?: string;
  initialTitle?: string;
  initialQuestions?: QuestionDraft[];
  userId: string;
  onImportPdfOpen?: () => void;
  importPdfModal?: (props: {
    open: boolean;
    onClose: () => void;
    onImportQuestions: (imported: QuestionDraft[]) => void;
  }) => React.ReactNode;
}

function createEmptyQuestion(): QuestionDraft {
  return {
    localId:
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    question_text: '',
    image_url: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_option: 'A',
    time_limit_seconds: 30,
  };
}

function isQuestionValid(q: QuestionDraft): boolean {
  return (
    q.question_text.trim().length > 0 &&
    q.option_a.trim().length > 0 &&
    q.option_b.trim().length > 0 &&
    q.option_c.trim().length > 0 &&
    q.option_d.trim().length > 0 &&
    ['A', 'B', 'C', 'D'].includes(q.correct_option)
  );
}

export function QuizEditor({
  mode,
  quizId,
  initialTitle = '',
  initialQuestions,
  userId,
  importPdfModal,
}: QuizEditorProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState(initialTitle);
  const [questions, setQuestions] = useState<QuestionDraft[]>(
    initialQuestions && initialQuestions.length > 0
      ? initialQuestions
      : [createEmptyQuestion()]
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [imageTab, setImageTab] = useState<'upload' | 'url'>('upload');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const activeQuestion = questions[activeIndex] ?? questions[0];

  function updateActiveQuestion(patch: Partial<QuestionDraft>) {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === activeIndex ? { ...q, ...patch } : q))
    );
  }

  function handleAddQuestion() {
    const next = createEmptyQuestion();
    setQuestions((prev) => [...prev, next]);
    setActiveIndex(questions.length);
  }

  function handleDuplicateQuestion(idx: number) {
    const source = questions[idx];
    const copy: QuestionDraft = {
      ...source,
      id: undefined,
      localId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    };
    setQuestions((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setActiveIndex(idx + 1);
  }

  function handleDeleteQuestion(idx: number) {
    if (questions.length <= 1) {
      setError('Kuis minimal harus memiliki 1 soal.');
      return;
    }
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
    setActiveIndex((prev) => {
      if (prev > idx) return prev - 1;
      if (prev >= questions.length - 1) return Math.max(0, questions.length - 2);
      return prev;
    });
  }

  function handleMoveQuestion(idx: number, direction: -1 | 1) {
    const target = idx + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setActiveIndex(target);
  }

  async function handleImageFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setError('Format gambar harus PNG, JPG, WEBP, atau GIF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran gambar maksimal 5 MB.');
      return;
    }

    setUploadingImage(true);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const safeExt = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)
        ? ext
        : 'png';
      const filePath = `${userId}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.${safeExt}`;

      const { error: uploadErr } = await supabase.storage
        .from('question-images')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true,
        });

      if (uploadErr) {
        setError(`Gagal mengunggah gambar: ${uploadErr.message}`);
        return;
      }

      const { data: publicUrlData } = supabase.storage
        .from('question-images')
        .getPublicUrl(filePath);

      updateActiveQuestion({ image_url: publicUrlData.publicUrl });
    } catch {
      setError('Terjadi kesalahan saat mengunggah gambar.');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleImportQuestions(imported: QuestionDraft[]) {
    if (imported.length === 0) return;
    setQuestions((prev) => {
      // Jika hanya ada 1 soal kosong, ganti langsung dengan hasil impor
      const isSingleBlank =
        prev.length === 1 &&
        !prev[0].question_text.trim() &&
        !prev[0].option_a.trim() &&
        !prev[0].option_b.trim() &&
        !prev[0].option_c.trim() &&
        !prev[0].option_d.trim();

      if (isSingleBlank) {
        setActiveIndex(0);
        return imported;
      }
      setActiveIndex(prev.length);
      return [...prev, ...imported];
    });
    setPdfModalOpen(false);
  }

  async function handleSave() {
    setError(null);
    const trimmedTitle = title.trim();

    if (!trimmedTitle) {
      setError('Judul kuis wajib diisi.');
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question_text.trim()) {
        setActiveIndex(i);
        setError(`Pertanyaan pada Soal ${i + 1} belum diisi.`);
        return;
      }
      if (
        !q.option_a.trim() ||
        !q.option_b.trim() ||
        !q.option_c.trim() ||
        !q.option_d.trim()
      ) {
        setActiveIndex(i);
        setError(`Semua 4 pilihan jawaban (A–D) pada Soal ${i + 1} wajib diisi.`);
        return;
      }
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const payload = questions.map((q) => ({
        id: q.id ?? null,
        question_text: q.question_text.trim(),
        image_url: q.image_url.trim() || null,
        option_a: q.option_a.trim(),
        option_b: q.option_b.trim(),
        option_c: q.option_c.trim(),
        option_d: q.option_d.trim(),
        correct_option: q.correct_option,
        time_limit_seconds: q.time_limit_seconds,
      }));

      const { data: savedQuizId, error: rpcError } = await supabase.rpc(
        'teacher_save_quiz',
        {
          p_quiz_id: mode === 'edit' && quizId ? quizId : null,
          p_title: trimmedTitle,
          p_questions: payload,
        }
      );

      if (rpcError) {
        setError(rpcError.message || 'Gagal menyimpan kuis.');
        return;
      }

      router.push(`/kuis/${savedQuizId}`);
      router.refresh();
    } catch {
      setError('Terjadi kesalahan jaringan saat menyimpan kuis.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F5FF] pb-16">
      {/* Top Action Bar */}
      <header className="sticky top-0 z-30 border-b border-indigo-100/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Link
              href={mode === 'edit' && quizId ? `/kuis/${quizId}` : '/beranda'}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition"
              aria-label="Kembali"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Masukkan judul kuis..."
              aria-label="Judul Kuis"
              className="w-full max-w-md rounded-xl border border-transparent bg-[#F5F5FF] px-3.5 py-2 text-base font-bold text-[#18182F] placeholder:font-normal placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPdfModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#4B3FE4]/30 bg-[#ECEBFF] px-4 py-2.5 text-sm font-semibold text-[#4B3FE4] hover:bg-[#E0DEFF] transition"
            >
              <FileUp className="h-4 w-4" />
              <span>Import PDF</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4B3FE4] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#3D32C9] transition disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{saving ? 'Menyimpan...' : 'Simpan Kuis'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 pt-6">
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-500 hover:text-red-700"
              aria-label="Tutup pesan error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Sidebar Daftar Soal */}
          <aside className="lg:col-span-4 xl:col-span-3 rounded-3xl bg-white p-4 shadow-sm border border-indigo-100/80 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-[#18182F]">
                Daftar Soal ({questions.length})
              </h2>
              <button
                type="button"
                onClick={handleAddQuestion}
                className="inline-flex items-center gap-1 rounded-xl bg-[#4B3FE4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3D32C9] transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah</span>
              </button>
            </div>

            <div className="flex lg:flex-col gap-2 overflow-x-auto lg:overflow-x-visible pb-1 lg:pb-0 lg:max-h-[calc(100vh-220px)] lg:overflow-y-auto">
              {questions.map((q, idx) => {
                const isActive = idx === activeIndex;
                const valid = isQuestionValid(q);
                return (
                  <div
                    key={q.localId}
                    onClick={() => setActiveIndex(idx)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveIndex(idx);
                      }
                    }}
                    className={`group min-w-[200px] lg:min-w-0 rounded-2xl border p-3 transition cursor-pointer ${
                      isActive
                        ? 'border-[#4B3FE4] bg-[#ECEBFF]/60 ring-2 ring-[#4B3FE4]/15'
                        : 'border-slate-200/80 bg-white hover:border-indigo-200 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                          isActive ? 'text-[#4B3FE4]' : 'text-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] ${
                            isActive
                              ? 'bg-[#4B3FE4] text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        Soal {idx + 1}
                      </span>

                      <span
                        className={`h-2 w-2 rounded-full ${
                          valid ? 'bg-emerald-500' : 'bg-amber-400'
                        }`}
                        title={valid ? 'Soal lengkap' : 'Belum lengkap'}
                      />
                    </div>

                    <p className="mt-1.5 text-xs text-slate-600 line-clamp-2 min-h-[32px]">
                      {q.question_text.trim() || 'Belum ada pertanyaan...'}
                    </p>

                    <div
                      className="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveQuestion(idx, -1)}
                        title="Pindah ke atas"
                        className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === questions.length - 1}
                        onClick={() => handleMoveQuestion(idx, 1)}
                        title="Pindah ke bawah"
                        className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateQuestion(idx)}
                        title="Duplikat soal"
                        className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-[#4B3FE4]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={questions.length <= 1}
                        onClick={() => handleDeleteQuestion(idx)}
                        title="Hapus soal"
                        className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddQuestion}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#4B3FE4]/30 py-3 text-sm font-semibold text-[#4B3FE4] hover:border-[#4B3FE4] hover:bg-[#ECEBFF]/40 transition"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Soal Baru</span>
            </button>
          </aside>

          {/* Editor Soal Aktif */}
          <section className="lg:col-span-8 xl:col-span-9 rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#4B3FE4]">
                  Editor Pertanyaan
                </span>
                <h1 className="text-xl font-bold text-[#18182F]">
                  Soal {activeIndex + 1} dari {questions.length}
                </h1>
              </div>

              <div className="flex items-center gap-2">
                <span className="rounded-xl bg-[#F5F5FF] px-3 py-1.5 text-xs font-semibold text-[#4B3FE4]">
                  Jawaban Benar: Opsi {activeQuestion.correct_option}
                </span>
              </div>
            </div>

            {/* Pertanyaan */}
            <div>
              <label
                htmlFor="question-text"
                className="block text-sm font-semibold text-slate-700 mb-2"
              >
                Pertanyaan
              </label>
              <textarea
                id="question-text"
                rows={3}
                value={activeQuestion.question_text}
                onChange={(e) =>
                  updateActiveQuestion({ question_text: e.target.value })
                }
                placeholder="Tulis pertanyaan kuis di sini..."
                className="w-full rounded-2xl border border-slate-200 bg-slate-50/50 px-4 py-3.5 text-base text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20 transition resize-y"
              />
            </div>

            {/* Gambar Opsional (Upload atau Link) */}
            <div className="rounded-2xl border border-slate-200/80 bg-[#F5F5FF]/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <ImageIcon className="h-4 w-4 text-[#4B3FE4]" />
                  <span>Gambar Soal (Opsional)</span>
                </div>

                <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setImageTab('upload')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      imageTab === 'upload'
                        ? 'bg-[#4B3FE4] text-white'
                        : 'text-slate-600 hover:text-[#4B3FE4]'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageTab('url')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      imageTab === 'url'
                        ? 'bg-[#4B3FE4] text-white'
                        : 'text-slate-600 hover:text-[#4B3FE4]'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Link URL</span>
                  </button>
                </div>
              </div>

              {imageTab === 'upload' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleImageFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#4B3FE4]/30 bg-white px-4 py-2.5 text-sm font-semibold text-[#4B3FE4] hover:bg-[#ECEBFF]/50 transition disabled:opacity-60"
                  >
                    {uploadingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>
                      {uploadingImage ? 'Mengunggah...' : 'Pilih File Gambar'}
                    </span>
                  </button>
                  <span className="text-xs text-slate-500">
                    PNG, JPG, WEBP, atau GIF (maks. 5 MB)
                  </span>
                </div>
              ) : (
                <input
                  type="url"
                  value={activeQuestion.image_url}
                  onChange={(e) =>
                    updateActiveQuestion({ image_url: e.target.value })
                  }
                  placeholder="https://contoh.com/gambar-soal.jpg"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20"
                />
              )}

              {activeQuestion.image_url.trim() && (
                <div className="relative inline-block mt-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeQuestion.image_url}
                    alt={`Pratinjau gambar Soal ${activeIndex + 1}`}
                    className="max-h-52 rounded-2xl border border-slate-200 bg-white object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => updateActiveQuestion({ image_url: '' })}
                    aria-label="Hapus gambar soal"
                    className="absolute -right-2 -top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-white shadow hover:bg-red-700 transition"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Waktu Menjawab (Khusus Mode Device Masing-Masing) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <Clock className="h-4 w-4 text-[#4B3FE4]" />
                  <span>Waktu Menjawab</span>
                </label>
                <span className="text-xs text-slate-500">
                  Berlaku per siswa pada mode <strong>1 device bersama</strong> maupun batas waktu di mode <strong>device masing-masing</strong>
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {TIME_LIMIT_PRESETS.map((seconds) => {
                  const selected = activeQuestion.time_limit_seconds === seconds;
                  return (
                    <button
                      key={seconds}
                      type="button"
                      onClick={() =>
                        updateActiveQuestion({ time_limit_seconds: seconds })
                      }
                      className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                        selected
                          ? 'bg-[#4B3FE4] text-white shadow-sm'
                          : 'border border-slate-200 bg-white text-slate-700 hover:border-[#4B3FE4]/40 hover:text-[#4B3FE4]'
                      }`}
                    >
                      {seconds} detik
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Pilihan Jawaban dengan Penanda Jawaban Benar */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-700">
                  Pilihan Jawaban (pilih satu jawaban benar)
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {OPTIONS_META.map((opt) => {
                  const isCorrect = activeQuestion.correct_option === opt.key;
                  const value = activeQuestion[opt.field];

                  return (
                    <div
                      key={opt.key}
                      style={{ backgroundColor: opt.bgHex }}
                      className={`rounded-2xl p-4 text-white transition shadow-sm ${
                        isCorrect
                          ? 'ring-4 ring-emerald-400/90'
                          : 'opacity-95 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-sm font-bold text-white">
                          {opt.key}
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            updateActiveQuestion({
                              correct_option: opt.key as OptionKey,
                            })
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                            isCorrect
                              ? 'bg-emerald-400 text-emerald-950 shadow-sm'
                              : 'bg-white/15 text-white hover:bg-white/25'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            {isCorrect ? 'Jawaban Benar' : 'Tandai Benar'}
                          </span>
                        </button>
                      </div>

                      <input
                        type="text"
                        value={value}
                        onChange={(e) =>
                          updateActiveQuestion({ [opt.field]: e.target.value })
                        }
                        placeholder={`Ketik pilihan jawaban ${opt.key}...`}
                        aria-label={`Pilihan jawaban ${opt.key}`}
                        className="w-full rounded-xl border border-white/25 bg-white/15 px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-white/65 focus:border-white focus:bg-white/20 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Modal Import PDF */}
      {importPdfModal ? (
        importPdfModal({
          open: pdfModalOpen,
          onClose: () => setPdfModalOpen(false),
          onImportQuestions: handleImportQuestions,
        })
      ) : (
        <ImportPdfModal
          open={pdfModalOpen}
          onClose={() => setPdfModalOpen(false)}
          onImportQuestions={handleImportQuestions}
        />
      )}
    </div>
  );
}
