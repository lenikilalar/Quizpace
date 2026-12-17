'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ArrowLeft,
  Users,
  Tablet,
  Trophy,
  Loader2,
  AlertCircle,
  Sparkles,
  Monitor,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getSessionChannelName } from '@/lib/realtime';
import { OPTIONS_META, getOptionText } from '@/lib/options';
import { BrandLogo } from '@/components/BrandLogo';
import { FloatingTimerPopup } from '@/components/quiz/FloatingTimerPopup';
import type { OptionKey, PublicSessionState } from '@/types/quiz';

interface SharedTabletClientProps {
  joinCode: string;
}

type TurnStage = 'grid' | 'answering' | 'confirm' | 'saved' | 'timeout';

export function SharedTabletClient({ joinCode }: SharedTabletClientProps) {
  const [state, setState] = useState<PublicSessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [turnStage, setTurnStage] = useState<TurnStage>('grid');
  const [selectedStudent, setSelectedStudent] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [pendingOption, setPendingOption] = useState<OptionKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [turnRemaining, setTurnRemaining] = useState<number | null>(null);
  const [timedOutIds, setTimedOutIds] = useState<string[]>([]);

  // Melacak nomor soal terakhir agar tampilan otomatis reset saat guru lanjut soal berikutnya
  const lastQuestionIndexRef = useRef<number | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnStartedAtRef = useRef<number | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/sessions/${joinCode}/state`, {
        cache: 'no-store',
      });
      const data = (await res.json()) as PublicSessionState;

      if (!res.ok || !data.found) {
        setFetchError('Sesi kuis tidak ditemukan atau sudah dihapus.');
        setState(null);
      } else {
        setFetchError(null);
        setState(data);

        const qIdx = data.session?.current_question_index ?? null;
        const status = data.session?.status;

        if (status !== 'question') {
          // Keluar dari layar pilih/konfirmasi jika guru menutup soal
          setTurnStage('grid');
          setSelectedStudent(null);
          setPendingOption(null);
          setSubmitError(null);
          setTurnRemaining(null);
          turnStartedAtRef.current = null;
          if (status === 'lobby') {
            setTimedOutIds([]);
          }
        } else if (
          lastQuestionIndexRef.current !== null &&
          lastQuestionIndexRef.current !== qIdx
        ) {
          // Soal berpindah -> reset grid & daftar waktu habis
          setTurnStage('grid');
          setSelectedStudent(null);
          setPendingOption(null);
          setSubmitError(null);
          setTurnRemaining(null);
          setTimedOutIds([]);
          turnStartedAtRef.current = null;
        }
        lastQuestionIndexRef.current = qIdx;
      }
    } catch {
      setFetchError('Koneksi ke server terputus. Mencoba menghubungkan ulang...');
    } finally {
      setLoading(false);
    }
  }, [joinCode]);

  // Initial load + Realtime Broadcast subscription + fallback sync
  useEffect(() => {
    fetchState();

    const supabase = createClient();
    const channel = supabase
      .channel(getSessionChannelName(joinCode))
      .on('broadcast', { event: 'state_changed' }, () => {
        fetchState();
      })
      .on('broadcast', { event: 'participants_updated' }, () => {
        fetchState();
      })
      .on('broadcast', { event: 'answer_submitted' }, () => {
        fetchState();
      })
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchState();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    // Fallback sinkronisasi ringan setiap 5 detik jika jaringan sekolah tidak stabil
    const poll = setInterval(() => {
      fetchState();
    }, 5000);

    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
      }
    };
  }, [joinCode, fetchState]);

  const resetToGrid = useCallback(() => {
    if (savedTimerRef.current) {
      clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setTurnStage('grid');
    setSelectedStudent(null);
    setPendingOption(null);
    setSubmitError(null);
    setTurnRemaining(null);
    turnStartedAtRef.current = null;
  }, []);

  // Timer pribadi per siswa ketika gilirannya menjawab dimulai
  useEffect(() => {
    const q = state?.question;
    const isActiveTurn =
      state?.session?.status === 'question' &&
      selectedStudent !== null &&
      (turnStage === 'answering' || turnStage === 'confirm') &&
      Boolean(q);

    if (!isActiveTurn || !q || !selectedStudent) {
      setTurnRemaining(null);
      return;
    }

    if (turnStartedAtRef.current === null) {
      turnStartedAtRef.current = Date.now();
    }
    const startMs = turnStartedAtRef.current;
    const limitMs = q.time_limit_seconds * 1000;

    const tick = () => {
      const elapsed = Date.now() - startMs;
      const left = Math.max(0, Math.ceil((limitMs - elapsed) / 1000));
      setTurnRemaining(left);

      if (left <= 0) {
        setTimedOutIds((prev) =>
          prev.includes(selectedStudent.id) ? prev : [...prev, selectedStudent.id]
        );
        setPendingOption(null);
        setTurnStage('timeout');
        turnStartedAtRef.current = null;
        if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
        savedTimerRef.current = setTimeout(() => {
          resetToGrid();
        }, 2200);
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [
    state?.session?.status,
    state?.question,
    selectedStudent,
    turnStage,
    resetToGrid,
  ]);

  async function handleConfirmSubmit() {
    if (!selectedStudent || !pendingOption || !state?.session) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch(`/api/sessions/${joinCode}/answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId: selectedStudent.id,
          questionIndex: state.session.current_question_index,
          selectedOption: pendingOption,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        saved?: boolean;
        code?: string;
        message?: string;
      };

      if (!res.ok || !data.ok) {
        setSubmitError(data.message || 'Gagal menyimpan jawaban.');
        setSubmitting(false);
        if (data.code === 'ALREADY_ANSWERED' || data.code === 'QUESTION_CLOSED') {
          await fetchState();
        }
        return;
      }

      // Langsung tandai siswa ini sudah menjawab di state lokal agar instan
      setState((prev) => {
        if (!prev) return prev;
        const prevIds = prev.answered_participant_ids ?? [];
        if (prevIds.includes(selectedStudent.id)) return prev;
        return {
          ...prev,
          answered_participant_ids: [...prevIds, selectedStudent.id],
        };
      });

      setSubmitting(false);
      setTurnStage('saved');

      // Otomatis kembali ke grid nama setelah 1.8 detik
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => {
        resetToGrid();
        fetchState();
      }, 1800);
    } catch {
      setSubmitError('Gagal mengirim jawaban. Periksa koneksi Wi-Fi lalu coba lagi.');
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F5FF] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-[#4B3FE4]" />
        <p className="mt-4 text-lg font-semibold text-slate-700">
          Menghubungkan tablet ke ruang kuis...
        </p>
      </div>
    );
  }

  if (fetchError || !state?.found || !state.session) {
    return (
      <div className="min-h-screen bg-[#F5F5FF] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm border border-indigo-100">
          <AlertCircle className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-4 text-xl font-bold text-[#18182F]">
            Sesi Tidak Ditemukan
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {fetchError || 'Kode gabung tidak valid atau sesi sudah berakhir.'}
          </p>
          <Link
            href="/gabung"
            className="mt-6 inline-flex items-center justify-center rounded-2xl bg-[#4B3FE4] px-6 py-3 text-sm font-semibold text-white hover:bg-[#3D32C9] transition"
          >
            Masukkan Kode Lain
          </Link>
        </div>
      </div>
    );
  }

  const { session } = state;
  const participants = state.participants ?? [];
  const answeredIds = new Set(state.answered_participant_ids ?? []);
  const question = state.question;

  // Jika ternyata kode ini mode individual, arahkan dengan rapi
  if (session.mode === 'individual_device') {
    return (
      <div className="min-h-screen bg-[#F5F5FF] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm border border-indigo-100">
          <h1 className="text-xl font-bold text-[#18182F]">
            Sesi Mode Device Masing-Masing
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Sesi ini menggunakan mode HP masing-masing.
          </p>
          <Link
            href={`/main/individu/${joinCode}`}
            className="mt-6 inline-flex items-center justify-center rounded-2xl bg-[#4B3FE4] px-6 py-3 text-sm font-semibold text-white"
          >
            Lanjutkan ke Mode Device Masing-Masing
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F5FF] flex flex-col">
      {/* Header Tablet Bersama */}
      <header className="border-b border-indigo-100 bg-white px-4 sm:px-6 py-3.5 shadow-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo href="" size="sm" />
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#ECEBFF] px-3 py-1 text-xs font-bold text-[#4B3FE4]">
              <Tablet className="h-3.5 w-3.5" />
              Tablet Bersama
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 truncate">
            {session.class_name && (
              <span className="rounded-xl bg-[#F5F5FF] px-3 py-1 text-xs font-bold text-[#18182F]">
                {session.class_name}
              </span>
            )}
            <span className="rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-bold tracking-wider text-slate-600">
              Kode {session.join_code}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 sm:py-8 flex flex-col">
        {/* FASE 1: LOBBY (MENUNGGU GURU MEMULAI) */}
        {session.status === 'lobby' && (
          <div className="my-auto mx-auto w-full max-w-2xl rounded-3xl bg-white p-8 sm:p-10 text-center shadow-sm border border-indigo-100/80 space-y-6">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#ECEBFF] text-[#4B3FE4]">
              <Tablet className="h-10 w-10" />
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Tablet Terhubung
              </span>
              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-[#18182F]">
                {session.quiz_title}
              </h1>
              {session.class_name && (
                <p className="mt-1 text-base font-semibold text-[#4B3FE4]">
                  {session.class_name}
                </p>
              )}
              <p className="mt-3 text-base text-slate-600">
                Menunggu guru memulai kuis dari layar proyektor...
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F5FF] p-5 text-left">
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-[#18182F]">
                  <Users className="h-4 w-4 text-[#4B3FE4]" />
                  Daftar Siswa ({participants.length})
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  Sinkron otomatis
                </span>
              </div>

              {participants.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-3">
                  Guru sedang menambahkan nama siswa di layar proyektor...
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {participants.map((p) => (
                    <span
                      key={p.id}
                      className="rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-[#18182F] shadow-2xs border border-indigo-100"
                    >
                      {p.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* FASE 2: SOAL AKTIF */}
        {session.status === 'question' && question && (
          <>
            {/* LANGKAH A: GRID NAMA SISWA */}
            {turnStage === 'grid' && (
              <div className="space-y-6">
                <div className="rounded-3xl bg-white p-6 shadow-sm border border-indigo-100/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-2 rounded-full bg-[#4B3FE4] px-3.5 py-1 text-xs font-bold text-white">
                      Soal {session.current_question_index + 1} dari{' '}
                      {session.total_questions} · {question.time_limit_seconds} detik/siswa
                    </span>
                    <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#18182F]">
                      Ketuk Namamu untuk Menjawab!
                    </h1>
                  </div>

                  <div className="rounded-2xl bg-[#F5F5FF] px-5 py-3 text-center sm:text-right shrink-0">
                    <p className="text-xs font-semibold text-slate-500">
                      Sudah Menjawab
                    </p>
                    <p className="text-2xl font-extrabold text-[#4B3FE4]">
                      {answeredIds.size} / {participants.length}
                    </p>
                  </div>
                </div>

                {participants.length > 0 &&
                  answeredIds.size >= participants.length && (
                    <div className="rounded-3xl bg-emerald-50 border-2 border-emerald-200 p-6 text-center space-y-2">
                      <Sparkles className="mx-auto h-9 w-9 text-emerald-600" />
                      <h2 className="text-xl font-extrabold text-emerald-900">
                        Semua Siswa Sudah Menjawab!
                      </h2>
                      <p className="text-base text-emerald-800">
                        Silakan lihat layar proyektor. Menunggu guru menutup
                        jawaban...
                      </p>
                    </div>
                  )}

                {/* Grid Nama Siswa Ramah Anak SD (Tombol Besar!) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                  {participants.map((student) => {
                    const alreadyAnswered = answeredIds.has(student.id);
                    const timedOut = timedOutIds.includes(student.id);
                    const disabled = alreadyAnswered || timedOut;
                    return (
                      <button
                        key={student.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          turnStartedAtRef.current = Date.now();
                          setSelectedStudent({ id: student.id, name: student.name });
                          setPendingOption(null);
                          setSubmitError(null);
                          setTurnRemaining(question.time_limit_seconds);
                          setTurnStage('answering');
                        }}
                        className={`min-h-[88px] rounded-3xl p-4 text-center flex flex-col items-center justify-center gap-1.5 border-2 transition select-none ${
                          disabled
                            ? 'bg-slate-100 border-slate-200 text-slate-400 opacity-70 cursor-not-allowed'
                            : 'bg-white border-indigo-200 text-[#18182F] shadow-sm hover:border-[#4B3FE4] hover:bg-[#ECEBFF]/50 active:scale-[0.98]'
                        }`}
                      >
                        <span className="text-lg sm:text-xl font-extrabold leading-snug break-words">
                          {student.name}
                        </span>
                        {alreadyAnswered ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500">
                            <CheckCircle2 className="h-4 w-4 text-slate-400" />
                            Sudah menjawab
                          </span>
                        ) : timedOut ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-red-500">
                            <Clock className="h-4 w-4 text-red-400" />
                            Waktu habis
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-[#4B3FE4]">
                            Ketuk untuk jawab
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* LANGKAH B: PILIH JAWABAN UNTUK SISWA TERPILIH */}
            {(turnStage === 'answering' || turnStage === 'confirm') &&
              selectedStudent && (
                <div className="space-y-5">
                  {turnRemaining !== null && (
                    <FloatingTimerPopup
                      remainingSeconds={turnRemaining}
                      totalSeconds={question.time_limit_seconds}
                      questionKey={`${session.current_question_index}-${selectedStudent.id}`}
                      label={`Giliran: ${selectedStudent.name}`}
                    />
                  )}
                  {/* Bar Nama Siswa + Timer + Tombol Kembali */}
                  <div className="rounded-3xl bg-white p-4 sm:p-5 shadow-sm border border-indigo-100 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={resetToGrid}
                      className="inline-flex items-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-4 py-2.5 text-sm sm:text-base font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <ArrowLeft className="h-5 w-5" />
                      <span>Bukan namaku? Kembali</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {turnRemaining !== null && (
                        <div
                          className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-base font-extrabold ${
                            turnRemaining <= 5
                              ? 'bg-red-100 text-red-700 animate-pulse'
                              : 'bg-[#ECEBFF] text-[#4B3FE4]'
                          }`}
                        >
                          <Clock className="h-5 w-5" />
                          <span>{turnRemaining} dtk</span>
                        </div>
                      )}

                      <div className="flex items-center gap-2 rounded-2xl bg-[#4B3FE4] px-5 py-2.5 text-white">
                        <span className="text-xs font-semibold uppercase opacity-80">
                          Giliran:
                        </span>
                        <span className="text-lg sm:text-xl font-extrabold">
                          {selectedStudent.name}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Kartu Pertanyaan */}
                  <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 text-center space-y-4">
                    <span className="inline-flex items-center rounded-full bg-[#ECEBFF] px-3.5 py-1 text-xs font-bold text-[#4B3FE4]">
                      Soal {session.current_question_index + 1} dari{' '}
                      {session.total_questions}
                    </span>

                    <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#18182F] leading-snug">
                      {question.question_text}
                    </h2>

                    {question.image_url && (
                      <div className="flex justify-center pt-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={question.image_url}
                          alt="Gambar soal"
                          className="max-h-56 rounded-2xl border border-slate-100 object-contain"
                        />
                      </div>
                    )}
                  </div>

                  {/* 4 Tombol Pilihan Jawaban Ekstra Besar (Ramah Anak SD) */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {OPTIONS_META.map((opt) => {
                      const optText = getOptionText(question, opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setPendingOption(opt.key);
                            setSubmitError(null);
                            setTurnStage('confirm');
                          }}
                          style={{ backgroundColor: opt.bgHex }}
                          className="min-h-[104px] sm:min-h-[120px] rounded-3xl p-5 sm:p-6 text-left text-white shadow-md hover:brightness-110 active:scale-[0.98] transition flex items-center gap-4"
                        >
                          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-2xl sm:text-3xl font-extrabold text-white">
                            {opt.key}
                          </span>
                          <span className="text-lg sm:text-xl font-bold leading-snug break-words">
                            {optText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* LANGKAH C: MODAL KONFIRMASI PILIHAN BESAR */}
            {turnStage === 'confirm' && selectedStudent && pendingOption && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
              >
                <div className="w-full max-w-lg rounded-3xl bg-white p-7 sm:p-8 shadow-2xl text-center space-y-5">
                  <p className="text-sm font-bold uppercase tracking-wider text-[#4B3FE4]">
                    Konfirmasi Jawaban
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#18182F]">
                    {selectedStudent.name}, yakin memilih jawaban ini?
                  </h2>

                  <div
                    style={{
                      backgroundColor:
                        OPTIONS_META.find((o) => o.key === pendingOption)
                          ?.bgHex ?? '#1E129B',
                    }}
                    className="rounded-2xl p-5 text-white flex items-center gap-4 text-left"
                  >
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/20 text-2xl font-extrabold">
                      {pendingOption}
                    </span>
                    <span className="text-lg sm:text-xl font-bold break-words">
                      {getOptionText(question, pendingOption)}
                    </span>
                  </div>

                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-700"
                    >
                      {submitError}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2 pt-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setTurnStage('answering')}
                      className="min-h-[64px] rounded-2xl border-2 border-slate-200 bg-white px-5 py-3 text-base sm:text-lg font-bold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"
                    >
                      Ganti Pilihan
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleConfirmSubmit}
                      className="min-h-[64px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4B3FE4] px-5 py-3 text-base sm:text-lg font-bold text-white shadow-md hover:bg-[#3D32C9] transition disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="h-5 w-5 animate-spin" />}
                      <span>
                        {submitting ? 'Menyimpan...' : 'Ya, Kirim Jawaban'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* LANGKAH D: JAWABAN TERSIMPAN (TANPA INFO BENAR/SALAH!) */}
            {turnStage === 'saved' && selectedStudent && (
              <div className="my-auto mx-auto w-full max-w-lg rounded-3xl bg-white p-10 text-center shadow-md border border-indigo-100 space-y-5">
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-[#ECEBFF] text-[#4B3FE4]">
                  <CheckCircle2 className="h-14 w-14" />
                </div>

                <h1 className="text-3xl sm:text-4xl font-extrabold text-[#18182F]">
                  Jawaban tersimpan!
                </h1>

                <p className="text-lg text-slate-600 leading-relaxed">
                  Terima kasih, <strong>{selectedStudent.name}</strong>!
                  <br />
                  Silakan serahkan tablet ke teman berikutnya.
                </p>

                <button
                  type="button"
                  onClick={resetToGrid}
                  className="mt-2 inline-flex items-center justify-center rounded-2xl bg-[#4B3FE4] px-7 py-4 text-base font-bold text-white hover:bg-[#3D32C9] transition"
                >
                  Kembali ke Daftar Nama
                </button>
              </div>
            )}

            {/* LANGKAH E: WAKTU HABIS UNTUK SISWA INI */}
            {turnStage === 'timeout' && selectedStudent && (
              <div className="my-auto mx-auto w-full max-w-lg rounded-3xl bg-white p-10 text-center shadow-md border border-red-200 space-y-5">
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <Clock className="h-14 w-14" />
                </div>

                <h1 className="text-3xl sm:text-4xl font-extrabold text-[#18182F]">
                  Waktu Habis!
                </h1>

                <p className="text-lg text-slate-600 leading-relaxed">
                  Waktu menjawab untuk <strong>{selectedStudent.name}</strong>{' '}
                  sudah selesai.
                  <br />
                  Silakan serahkan tablet ke teman berikutnya.
                </p>

                <button
                  type="button"
                  onClick={resetToGrid}
                  className="mt-2 inline-flex items-center justify-center rounded-2xl bg-[#4B3FE4] px-7 py-4 text-base font-bold text-white hover:bg-[#3D32C9] transition"
                >
                  Lanjut ke Siswa Berikutnya
                </button>
              </div>
            )}
          </>
        )}

        {/* FASE 3: SOAL DITUTUP / HASIL PER SOAL */}
        {session.status === 'question_result' && (
          <div className="my-auto mx-auto w-full max-w-xl rounded-3xl bg-white p-9 text-center shadow-sm border border-indigo-100 space-y-5">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#ECEBFF] text-[#4B3FE4]">
              <Monitor className="h-10 w-10" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#18182F]">
              Jawaban Ditutup!
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Lihat hasil dan jawaban benar di <strong>layar proyektor</strong>.
              <br />
              Tablet akan otomatis siap saat guru membuka soal berikutnya.
            </p>
          </div>
        )}

        {/* FASE 4: PODIUM / LEADERBOARD / SELESAI */}
        {(session.status === 'podium' ||
          session.status === 'leaderboard' ||
          session.status === 'finished') && (
          <div className="my-auto mx-auto w-full max-w-xl rounded-3xl bg-white p-9 text-center shadow-sm border border-indigo-100 space-y-5">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-50 text-amber-500">
              <Trophy className="h-10 w-10" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#18182F]">
              Kuis Selesai!
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Hebat semuanya! Lihat podium dan papan skor lengkap di{' '}
              <strong>layar proyektor</strong>.
            </p>
            <div className="pt-2">
              <Link
                href="/gabung"
                className="inline-flex items-center justify-center rounded-2xl border-2 border-[#4B3FE4]/25 px-6 py-3 text-sm font-bold text-[#4B3FE4] hover:bg-[#ECEBFF] transition"
              >
                Gabung Sesi Lain
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
