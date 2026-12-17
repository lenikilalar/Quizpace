'use client';

import { useState, useEffect, useCallback, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Smartphone,
  Trophy,
  User,
  Users,
  XCircle,
  Sparkles,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getSessionChannelName } from '@/lib/realtime';
import { OPTIONS_META, getOptionText } from '@/lib/options';
import { BrandLogo } from '@/components/BrandLogo';
import { FloatingTimerPopup } from '@/components/quiz/FloatingTimerPopup';
import type { OptionKey, PublicSessionState } from '@/types/quiz';

interface IndividualPhoneClientProps {
  joinCode: string;
}

interface StoredIdentity {
  participantId: string;
  name: string;
  joinToken: string;
}

function getStorageKey(code: string) {
  return `quizpace_individual_${code}`;
}

export function IndividualPhoneClient({ joinCode }: IndividualPhoneClientProps) {
  const [identity, setIdentity] = useState<StoredIdentity | null>(null);
  const [identityLoaded, setIdentityLoaded] = useState(false);

  const [state, setState] = useState<PublicSessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [nameInput, setNameInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [submittingOption, setSubmittingOption] = useState<OptionKey | null>(null);
  const [localSubmittedForQuestion, setLocalSubmittedForQuestion] = useState<
    number | null
  >(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const clockOffsetMsRef = useRef<number>(0);

  // Muat identitas peserta dari localStorage agar tahan refresh
  useEffect(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(joinCode));
      if (raw) {
        const parsed = JSON.parse(raw) as StoredIdentity;
        if (parsed?.participantId && parsed?.joinToken && parsed?.name) {
          setIdentity(parsed);
        }
      }
    } catch {
      // Abaikan jika storage tidak tersedia
    } finally {
      setIdentityLoaded(true);
    }
  }, [joinCode]);

  const fetchState = useCallback(
    async (tokenOverride?: string | null) => {
      const activeToken =
        tokenOverride !== undefined ? tokenOverride : identity?.joinToken ?? null;
      try {
        const qs = activeToken
          ? `?token=${encodeURIComponent(activeToken)}`
          : '';
        const res = await fetch(`/api/sessions/${joinCode}/state${qs}`, {
          cache: 'no-store',
        });
        const data = (await res.json()) as PublicSessionState;

        if (!res.ok || !data.found) {
          setFetchError('Sesi kuis tidak ditemukan atau sudah berakhir.');
          setState(null);
        } else {
          setFetchError(null);
          if (data.server_now) {
            clockOffsetMsRef.current =
              new Date(data.server_now).getTime() - Date.now();
          }

          // Jika peserta ternyata sudah dihapus guru dari lobby, reset identitas lokal
          if (activeToken && !data.me) {
            try {
              localStorage.removeItem(getStorageKey(joinCode));
            } catch {}
            setIdentity(null);
            setJoinError(
              'Kamu telah dikeluarkan dari lobby. Silakan gabung kembali.'
            );
          }

          setState(data);
        }
      } catch {
        setFetchError('Koneksi ke server terputus. Mencoba menghubungkan ulang...');
      } finally {
        setLoading(false);
      }
    },
    [joinCode, identity?.joinToken]
  );

  // Subscribe Realtime Broadcast + fallback sync
  useEffect(() => {
    if (!identityLoaded) return;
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
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchState();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    const poll = setInterval(() => {
      fetchState();
    }, 5000);

    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [identityLoaded, joinCode, fetchState]);

  // Sinkronisasi timer hitung mundur berdasarkan jam server
  useEffect(() => {
    const session = state?.session;
    const question = state?.question;
    if (
      !session ||
      session.status !== 'question' ||
      !question ||
      !session.question_started_at
    ) {
      setRemainingSeconds(null);
      return;
    }

    const startMs = new Date(session.question_started_at).getTime();
    const limitMs = question.time_limit_seconds * 1000;

    const tick = () => {
      const serverNowApprox = Date.now() + clockOffsetMsRef.current;
      const elapsed = Math.max(0, serverNowApprox - startMs);
      const left = Math.max(0, Math.ceil((limitMs - elapsed) / 1000));
      setRemainingSeconds(left);
    };

    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [
    state?.session?.status,
    state?.session?.question_started_at,
    state?.question?.time_limit_seconds,
    state?.session,
    state?.question,
  ]);

  // Reset error saat soal berganti
  useEffect(() => {
    setSubmitError(null);
    setSubmittingOption(null);
  }, [state?.session?.current_question_index, state?.session?.status]);

  async function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = nameInput.trim();
    if (!clean) {
      setJoinError('Masukkan namamu terlebih dahulu.');
      return;
    }

    setJoinError(null);
    setJoining(true);
    try {
      const res = await fetch(`/api/sessions/${joinCode}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: clean }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        participant_id?: string;
        name?: string;
        join_token?: string;
        message?: string;
      };

      if (!res.ok || !data.ok || !data.participant_id || !data.join_token) {
        setJoinError(data.message || 'Gagal bergabung ke sesi.');
        return;
      }

      const nextIdentity: StoredIdentity = {
        participantId: data.participant_id,
        name: data.name ?? clean,
        joinToken: data.join_token,
      };
      try {
        localStorage.setItem(
          getStorageKey(joinCode),
          JSON.stringify(nextIdentity)
        );
      } catch {}

      setIdentity(nextIdentity);
      await fetchState(nextIdentity.joinToken);
    } catch {
      setJoinError('Gagal terhubung ke server. Coba lagi.');
    } finally {
      setJoining(false);
    }
  }

  async function handleSelectAnswer(option: OptionKey) {
    if (!identity || !state?.session) return;
    if (submittingOption !== null) return;

    setSubmittingOption(option);
    setSubmitError(null);
    const qIdx = state.session.current_question_index;

    try {
      const res = await fetch(`/api/sessions/${joinCode}/answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId: identity.participantId,
          questionIndex: qIdx,
          selectedOption: option,
          joinToken: identity.joinToken,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        saved?: boolean;
        code?: string;
        message?: string;
      };

      if (!res.ok || !data.ok) {
        setSubmitError(data.message || 'Jawaban tidak dapat dikirim.');
        if (data.code === 'ALREADY_ANSWERED') {
          setLocalSubmittedForQuestion(qIdx);
        }
        await fetchState();
        return;
      }

      setLocalSubmittedForQuestion(qIdx);
      await fetchState();
    } catch {
      setSubmitError('Gagal mengirim jawaban. Periksa sinyal lalu coba lagi.');
    } finally {
      setSubmittingOption(null);
    }
  }

  if (loading || !identityLoaded) {
    return (
      <div className="min-h-screen bg-[#F5F5FF] flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-[#4B3FE4]" />
        <p className="mt-4 text-base font-semibold text-slate-700">
          Menghubungkan ke ruang kuis...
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
            {fetchError || 'Kode gabung tidak ditemukan atau sudah berakhir.'}
          </p>
          <Link
            href="/gabung"
            className="mt-6 inline-flex items-center justify-center rounded-2xl bg-[#4B3FE4] px-6 py-3 text-sm font-semibold text-white"
          >
            Masukkan Kode Lain
          </Link>
        </div>
      </div>
    );
  }

  const { session } = state;

  // Jika kode ini ternyata mode 1 device bersama, arahkan rapi
  if (session.mode === 'shared_device') {
    return (
      <div className="min-h-screen bg-[#F5F5FF] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-sm border border-indigo-100">
          <h1 className="text-xl font-bold text-[#18182F]">
            Sesi Mode 1 Device Bersama
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Sesi ini menggunakan mode tablet bersama di kelas.
          </p>
          <Link
            href={`/main/bersama/${joinCode}`}
            className="mt-6 inline-flex items-center justify-center rounded-2xl bg-[#4B3FE4] px-6 py-3 text-sm font-semibold text-white"
          >
            Buka Mode Tablet Bersama
          </Link>
        </div>
      </div>
    );
  }

  const participants = state.participants ?? [];
  const question = state.question;
  const alreadyAnswered =
    Boolean(state.me?.answered) ||
    localSubmittedForQuestion === session.current_question_index;

  return (
    <div className="min-h-screen bg-[#F5F5FF] flex flex-col">
      {/* Header HP Peserta */}
      <header className="border-b border-indigo-100 bg-white px-4 py-3 shadow-2xs">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <BrandLogo href="" size="sm" />
          <div className="flex items-center gap-2 min-w-0">
            {identity && (
              <span className="truncate max-w-[140px] rounded-xl bg-[#ECEBFF] px-3 py-1 text-xs font-bold text-[#4B3FE4]">
                {identity.name}
              </span>
            )}
            <span className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-600">
              {session.join_code}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-2xl px-4 py-6 flex flex-col">
        {/* ==================== BELUM GABUNG: KETIK NAMA ==================== */}
        {!identity && (
          <div className="my-auto mx-auto w-full max-w-md rounded-3xl bg-white p-7 sm:p-8 shadow-sm border border-indigo-100/80 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1D5FCC] text-white">
              <Smartphone className="h-7 w-7" />
            </div>

            <div>
              <span className="inline-flex items-center rounded-full bg-[#ECEBFF] px-3 py-1 text-xs font-bold text-[#4B3FE4]">
                {session.class_name || `Kode ${session.join_code}`}
              </span>
              <h1 className="mt-2.5 text-2xl font-extrabold text-[#18182F]">
                {session.quiz_title}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Ketik nama lengkap atau panggilanmu untuk masuk ke lobby.
              </p>
            </div>

            {session.status !== 'lobby' ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800 font-medium">
                Kuis ini sudah dimulai atau selesai sehingga peserta baru tidak
                dapat bergabung.
              </div>
            ) : (
              <form onSubmit={handleJoinSubmit} className="space-y-4 text-left">
                {joinError && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
                  >
                    {joinError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="student-name"
                    className="block text-sm font-semibold text-slate-700 mb-1.5"
                  >
                    Nama Kamu
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="student-name"
                      type="text"
                      required
                      maxLength={80}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Contoh: Raka Pratama"
                      className="w-full rounded-2xl border-2 border-slate-200 bg-[#F5F5FF]/50 pl-10 pr-4 py-3.5 text-base font-semibold text-[#18182F] placeholder:font-normal placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={joining || !nameInput.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4B3FE4] px-6 py-4 text-base font-bold text-white shadow-md shadow-[#4B3FE4]/20 hover:bg-[#3D32C9] transition disabled:opacity-50"
                >
                  {joining ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <ArrowRight className="h-5 w-5" />
                  )}
                  <span>{joining ? 'Bergabung...' : 'Masuk ke Lobby'}</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* ==================== SUDAH GABUNG: LOBBY TUNGGU ==================== */}
        {identity && session.status === 'lobby' && (
          <div className="my-auto mx-auto w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm border border-indigo-100/80 space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                Kamu Sudah Masuk!
              </p>
              <h1 className="mt-1 text-2xl font-extrabold text-[#18182F]">
                Halo, {identity.name}!
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Menunggu guru memulai kuis <strong>{session.quiz_title}</strong>
                {session.class_name ? ` (${session.class_name})` : ''}...
              </p>
            </div>

            <div className="rounded-2xl bg-[#F5F5FF] px-4 py-3 inline-flex items-center gap-2 text-sm font-semibold text-[#4B3FE4]">
              <Users className="h-4 w-4" />
              <span>{participants.length} peserta di lobby</span>
            </div>
          </div>
        )}

        {/* ==================== FASE SOAL AKTIF ==================== */}
        {identity && session.status === 'question' && question && (
          <div className="space-y-4">
            {remainingSeconds !== null && !alreadyAnswered && (
              <FloatingTimerPopup
                remainingSeconds={remainingSeconds}
                totalSeconds={question.time_limit_seconds}
                questionKey={session.current_question_index}
              />
            )}
            {/* Bar Soal + Timer */}
            <div className="rounded-2xl bg-white p-4 shadow-sm border border-indigo-100/80 flex items-center justify-between gap-3">
              <span className="rounded-xl bg-[#4B3FE4] px-3 py-1.5 text-xs font-extrabold text-white">
                Soal {session.current_question_index + 1} /{' '}
                {session.total_questions}
              </span>

              {remainingSeconds !== null && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-extrabold ${
                    remainingSeconds <= 5
                      ? 'bg-red-100 text-red-700 animate-pulse'
                      : 'bg-[#ECEBFF] text-[#4B3FE4]'
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  <span>{remainingSeconds} dtk</span>
                </div>
              )}
            </div>

            {/* Sudah Menjawab -> Layar Tunggu (TANPA info benar/salah!) */}
            {alreadyAnswered ? (
              <div className="rounded-3xl bg-white p-8 text-center shadow-sm border border-indigo-100 space-y-4">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#ECEBFF] text-[#4B3FE4]">
                  <CheckCircle2 className="h-11 w-11" />
                </div>
                <h1 className="text-2xl font-extrabold text-[#18182F]">
                  Jawaban Terkirim!
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Tunggu hingga waktu habis atau guru menutup jawaban untuk
                  melihat hasil soal ini.
                </p>
              </div>
            ) : remainingSeconds === 0 ? (
              <div className="rounded-3xl bg-white p-8 text-center shadow-sm border border-indigo-100 space-y-4">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                  <Clock className="h-9 w-9" />
                </div>
                <h1 className="text-2xl font-extrabold text-[#18182F]">
                  Waktu Habis!
                </h1>
                <p className="text-sm text-slate-600">
                  Menunggu hasil soal ditampilkan di layar guru...
                </p>
              </div>
            ) : (
              <>
                {/* Pertanyaan + Gambar */}
                <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm border border-indigo-100/80 space-y-3">
                  <h1 className="text-lg sm:text-xl font-extrabold text-[#18182F] leading-snug">
                    {question.question_text}
                  </h1>
                  {question.image_url && (
                    <div className="flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={question.image_url}
                        alt="Gambar soal"
                        className="max-h-48 rounded-2xl border border-slate-100 object-contain"
                      />
                    </div>
                  )}
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
                  >
                    {submitError}
                  </div>
                )}

                {/* 4 Tombol Pilihan Jawaban Selang-Seling */}
                <div className="grid gap-3 sm:grid-cols-2">
                  {OPTIONS_META.map((opt) => {
                    const isSubmitting = submittingOption === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={submittingOption !== null}
                        onClick={() => handleSelectAnswer(opt.key)}
                        style={{ backgroundColor: opt.bgHex }}
                        className="min-h-[82px] rounded-2xl p-4 text-left text-white shadow-sm hover:brightness-110 active:scale-[0.98] transition flex items-center gap-3.5 disabled:opacity-70"
                      >
                        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 text-xl font-extrabold">
                          {isSubmitting ? (
                            <Loader2 className="h-5 w-5 animate-spin" />
                          ) : (
                            opt.key
                          )}
                        </span>
                        <span className="text-base font-bold leading-snug break-words">
                          {getOptionText(question, opt.key)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* ==================== FASE HASIL PER SOAL: LIHAT STATUS ==================== */}
        {identity && session.status === 'question_result' && state.result && (
          <div className="my-auto mx-auto w-full max-w-md rounded-3xl bg-white p-7 sm:p-8 text-center shadow-sm border border-indigo-100/80 space-y-5">
            {state.result.my_result?.answered ? (
              state.result.my_result.is_correct ? (
                <>
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-12 w-12" />
                  </div>
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-emerald-700">
                      Jawaban Benar!
                    </h1>
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-4 py-1.5 text-base font-extrabold text-emerald-800">
                      <Sparkles className="h-4 w-4" />+
                      {state.result.my_result.points_awarded.toLocaleString(
                        'id-ID'
                      )}{' '}
                      poin
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-50 text-red-500">
                    <XCircle className="h-12 w-12" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-extrabold text-[#18182F]">
                      Jawaban Belum Tepat
                    </h1>
                    <p className="mt-2 text-sm text-slate-600">
                      Jawaban yang benar adalah{' '}
                      <strong className="text-emerald-700">
                        Opsi {state.result.correct_option}
                      </strong>
                      {question
                        ? ` (${getOptionText(
                            question,
                            state.result.correct_option
                          )})`
                        : ''}
                      .
                    </p>
                  </div>
                </>
              )
            ) : (
              <>
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-50 text-amber-500">
                  <Clock className="h-11 w-11" />
                </div>
                <div>
                  <h1 className="text-2xl font-extrabold text-[#18182F]">
                    Belum Menjawab
                  </h1>
                  <p className="mt-2 text-sm text-slate-600">
                    Jawaban yang benar adalah{' '}
                    <strong className="text-emerald-700">
                      Opsi {state.result.correct_option}
                    </strong>
                    .
                  </p>
                </div>
              </>
            )}

            {state.result.my_result && (
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="rounded-2xl bg-[#F5F5FF] p-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Total Skor
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-[#4B3FE4]">
                    {state.result.my_result.total_score.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F5F5FF] p-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Peringkat Sementara
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-[#18182F]">
                    #{state.result.my_result.rank ?? '-'}
                  </p>
                </div>
              </div>
            )}

            <p className="text-xs text-slate-500 pt-1">
              Menunggu guru membuka soal berikutnya...
            </p>
          </div>
        )}

        {/* ==================== FASE SELESAI: PODIUM / LEADERBOARD ==================== */}
        {identity &&
          (session.status === 'podium' ||
            session.status === 'leaderboard' ||
            session.status === 'finished') && (
            <div className="my-auto mx-auto w-full max-w-md rounded-3xl bg-white p-7 sm:p-8 text-center shadow-sm border border-indigo-100/80 space-y-6">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-amber-50 text-amber-500">
                <Trophy className="h-11 w-11" />
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#4B3FE4]">
                  Kuis Selesai!
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#18182F]">
                  Kerja Bagus, {identity.name}!
                </h1>
              </div>

              {state.me && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl bg-[#F5F5FF] p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Peringkat
                    </p>
                    <p className="mt-1 text-xl font-extrabold text-[#18182F]">
                      #{state.me.rank ?? '-'}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F5F5FF] p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Benar
                    </p>
                    <p className="mt-1 text-xl font-extrabold text-emerald-600">
                      {state.me.correct_count ?? 0}/{session.total_questions}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#F5F5FF] p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      Skor
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-[#4B3FE4]">
                      {(state.me.score ?? 0).toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>
              )}

              {state.leaderboard && state.leaderboard.length > 0 && (
                <div className="rounded-2xl bg-[#F5F5FF]/70 p-4 text-left space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    3 Besar Kelas
                  </p>
                  {state.leaderboard.slice(0, 3).map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${
                        entry.id === identity.participantId
                          ? 'bg-[#ECEBFF] font-bold text-[#4B3FE4]'
                          : 'bg-white text-slate-700 font-semibold'
                      }`}
                    >
                      <span>
                        #{entry.rank} {entry.name}
                      </span>
                      <span>{entry.score.toLocaleString('id-ID')}</span>
                    </div>
                  ))}
                </div>
              )}

              <Link
                href="/gabung"
                className="inline-flex items-center justify-center rounded-2xl bg-[#4B3FE4] px-6 py-3 text-sm font-bold text-white hover:bg-[#3D32C9] transition"
              >
                Gabung Kuis Lain
              </Link>
            </div>
          )}
      </main>
    </div>
  );
}
