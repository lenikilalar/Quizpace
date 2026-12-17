'use client';

import { useState, useEffect, useCallback, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Play,
  Plus,
  Smartphone,
  Tablet,
  Trash2,
  Trophy,
  Users,
  Lock,
  Clock,
  ListPlus,
  UserPlus,
  AlertCircle,
  BarChart3,
  ExternalLink,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { broadcastSessionEvent, getSessionChannelName } from '@/lib/realtime';
import { OPTIONS_META, getOptionText } from '@/lib/options';
import { BrandLogo } from '@/components/BrandLogo';
import { PodiumSection } from '@/components/results/PodiumSection';
import { LeaderboardTable } from '@/components/results/LeaderboardTable';
import { FloatingTimerPopup } from '@/components/quiz/FloatingTimerPopup';
import type {
  GameSession,
  OptionCounts,
  OptionKey,
  Participant,
  Question,
} from '@/types/quiz';

interface HostSessionClientProps {
  initialSession: GameSession;
  quizTitle: string;
  questions: Question[];
  initialParticipants: Participant[];
  initialAnsweredIds: string[];
  initialOptionCounts: OptionCounts;
}

export function HostSessionClient({
  initialSession,
  quizTitle,
  questions,
  initialParticipants,
  initialAnsweredIds,
  initialOptionCounts,
}: HostSessionClientProps) {
  const [session, setSession] = useState<GameSession>(initialSession);
  const [className, setClassName] = useState(initialSession.class_name || '');
  const [participants, setParticipants] =
    useState<Participant[]>(initialParticipants);
  const [answeredIds, setAnsweredIds] = useState<string[]>(initialAnsweredIds);
  const [optionCounts, setOptionCounts] =
    useState<OptionCounts>(initialOptionCounts);

  const [singleName, setSingleName] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkNames, setBulkNames] = useState('');
  const [addingStudent, setAddingStudent] = useState(false);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [joinUrl, setJoinUrl] = useState<string>('');
  const [qrBaseOrigin, setQrBaseOrigin] = useState<string>('');
  const [lanOrigins, setLanOrigins] = useState<
    Array<{ origin: string; name: string; address: string }>
  >([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  // State untuk menjawab langsung & timer per siswa di layar guru (mode 1 device bersama)
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [pendingHostOption, setPendingHostOption] = useState<OptionKey | null>(null);
  const [hostSubmitting, setHostSubmitting] = useState(false);
  const [hostSavedNotice, setHostSavedNotice] = useState<string | null>(null);
  const [hostTurnRemaining, setHostTurnRemaining] = useState<number | null>(null);
  const [hostTimedOutIds, setHostTimedOutIds] = useState<string[]>([]);
  const [hostTimeoutNotice, setHostTimeoutNotice] = useState<string | null>(null);

  const currentQuestion = questions[session.current_question_index] ?? null;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const autoClosedQuestionRef = useRef<number | null>(null);
  const hostTurnStartedAtRef = useRef<number | null>(null);

  // Deteksi origin terbaik untuk QR Code (gunakan IP LAN jika guru membuka dari localhost)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentOrigin = window.location.origin;
    const host = window.location.hostname;
    const isLocalhost =
      host === 'localhost' || host === '127.0.0.1' || host === '::1';

    if (!isLocalhost) {
      setQrBaseOrigin(currentOrigin);
      return;
    }

    setQrBaseOrigin(currentOrigin);
    fetch('/api/network-info', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            primaryOrigin?: string;
            lanOrigins?: Array<{ origin: string; name: string; address: string }>;
          } | null
        ) => {
          if (!data) return;
          if (Array.isArray(data.lanOrigins)) {
            setLanOrigins(data.lanOrigins);
          }
          if (data.primaryOrigin) {
            setQrBaseOrigin(data.primaryOrigin);
          }
        }
      )
      .catch(() => {});
  }, []);

  // Buat QR Code mengarah ke <qrBaseOrigin>/gabung?kode=XXXXXX
  useEffect(() => {
    if (!qrBaseOrigin) return;
    const cleanOrigin = qrBaseOrigin.replace(/\/+$/, '');
    const url = `${cleanOrigin}/gabung?kode=${session.join_code}`;
    setJoinUrl(url);
    QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: { dark: '#18182F', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [qrBaseOrigin, session.join_code]);

  const refreshHostData = useCallback(
    async (questionIdxOverride?: number) => {
      const supabase = createClient();
      const targetIdx =
        questionIdxOverride ?? sessionRef.current.current_question_index;

      const [{ data: pData }, { data: aData }] = await Promise.all([
        supabase
          .from('participants')
          .select('id, session_id, name, score, correct_count, created_at')
          .eq('session_id', session.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('answers')
          .select('participant_id, selected_option')
          .eq('session_id', session.id)
          .eq('question_index', targetIdx),
      ]);

      if (pData) {
        setParticipants(pData as Participant[]);
      }

      if (aData) {
        setAnsweredIds(aData.map((a) => a.participant_id as string));
        const counts: OptionCounts = { A: 0, B: 0, C: 0, D: 0 };
        for (const row of aData) {
          const opt = row.selected_option as OptionKey;
          if (opt in counts) counts[opt] += 1;
        }
        setOptionCounts(counts);
      }
    },
    [session.id]
  );

  // Realtime: Broadcast channel + Postgres Changes (RLS-protected untuk guru)
  useEffect(() => {
    const supabase = createClient();

    const broadcastChannel = supabase
      .channel(getSessionChannelName(session.join_code))
      .on('broadcast', { event: 'participants_updated' }, () => {
        refreshHostData();
      })
      .on('broadcast', { event: 'answer_submitted' }, () => {
        refreshHostData();
      })
      .subscribe();

    const dbChannel = supabase
      .channel(`host-db-${session.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'participants',
          filter: `session_id=eq.${session.id}`,
        },
        () => {
          refreshHostData();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'answers',
          filter: `session_id=eq.${session.id}`,
        },
        () => {
          refreshHostData();
        }
      )
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshHostData();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(broadcastChannel);
      supabase.removeChannel(dbChannel);
    };
  }, [session.id, session.join_code, refreshHostData]);

  const handleCloseQuestion = useCallback(async () => {
    setActionLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: updErr } = await supabase.rpc(
        'teacher_transition_session',
        {
          p_session_id: sessionRef.current.id,
          p_action: 'close_question',
        }
      );

      if (updErr || !data) {
        setError(updErr?.message || 'Gagal menutup jawaban.');
        return;
      }

      const updated = data as GameSession;
      setSession(updated);
      await refreshHostData(updated.current_question_index);
      await broadcastSessionEvent(
        supabase,
        sessionRef.current.join_code,
        'state_changed',
        { status: 'question_result' }
      );
    } finally {
      setActionLoading(false);
    }
  }, [refreshHostData]);

  // Timer hitung mundur KHUSUS untuk mode device masing-masing (mode bersama TANPA timer)
  useEffect(() => {
    if (
      session.mode !== 'individual_device' ||
      session.status !== 'question' ||
      !currentQuestion ||
      !session.question_started_at
    ) {
      setRemainingSeconds(null);
      return;
    }

    const limitMs = currentQuestion.time_limit_seconds * 1000;
    const startMs = new Date(session.question_started_at).getTime();

    const tick = () => {
      const elapsed = Date.now() - startMs;
      const left = Math.max(0, Math.ceil((limitMs - elapsed) / 1000));
      setRemainingSeconds(left);

      if (
        left <= 0 &&
        autoClosedQuestionRef.current !== session.current_question_index
      ) {
        autoClosedQuestionRef.current = session.current_question_index;
        handleCloseQuestion();
      }
    };

    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [
    session.mode,
    session.status,
    session.question_started_at,
    session.current_question_index,
    currentQuestion,
    handleCloseQuestion,
  ]);

  // Timer pribadi per siswa pada mode 1 device bersama (setiap giliran siswa mendapat waktu penuh)
  useEffect(() => {
    if (
      session.mode !== 'shared_device' ||
      session.status !== 'question' ||
      !currentQuestion ||
      !selectedStudentId
    ) {
      setHostTurnRemaining(null);
      hostTurnStartedAtRef.current = null;
      return;
    }

    hostTurnStartedAtRef.current = Date.now();
    const startMs = hostTurnStartedAtRef.current;
    const limitMs = currentQuestion.time_limit_seconds * 1000;

    const tick = () => {
      const elapsed = Date.now() - startMs;
      const left = Math.max(0, Math.ceil((limitMs - elapsed) / 1000));
      setHostTurnRemaining(left);

      if (left <= 0) {
        const studentName =
          participants.find((p) => p.id === selectedStudentId)?.name ?? 'Siswa';
        setHostTimedOutIds((prev) =>
          prev.includes(selectedStudentId) ? prev : [...prev, selectedStudentId]
        );
        setPendingHostOption(null);
        setSelectedStudentId(null);
        setHostTimeoutNotice(
          `Waktu habis untuk ${studentName}! Silakan lanjut ke siswa berikutnya.`
        );
      }
    };

    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [
    session.mode,
    session.status,
    session.current_question_index,
    currentQuestion,
    selectedStudentId,
    participants,
  ]);

  // Auto-tutup di mode individu jika semua peserta sudah menjawab
  useEffect(() => {
    if (
      session.mode === 'individual_device' &&
      session.status === 'question' &&
      participants.length > 0 &&
      answeredIds.length >= participants.length &&
      autoClosedQuestionRef.current !== session.current_question_index
    ) {
      autoClosedQuestionRef.current = session.current_question_index;
      handleCloseQuestion();
    }
  }, [
    session.mode,
    session.status,
    session.current_question_index,
    participants.length,
    answeredIds.length,
    handleCloseQuestion,
  ]);

  async function saveClassName(nextName: string) {
    const supabase = createClient();
    await supabase
      .from('game_sessions')
      .update({ class_name: nextName.trim() })
      .eq('id', session.id);
    setSession((prev) => ({ ...prev, class_name: nextName.trim() }));
    await broadcastSessionEvent(supabase, session.join_code, 'state_changed', {
      status: session.status,
    });
  }

  async function handleAddSingleStudent(e: FormEvent) {
    e.preventDefault();
    const clean = singleName.trim();
    if (!clean) return;
    setError(null);
    setAddingStudent(true);

    try {
      const supabase = createClient();
      const { error: insErr } = await supabase.from('participants').insert({
        session_id: session.id,
        name: clean,
      });

      if (insErr) {
        if (insErr.code === '23505') {
          setError(`Nama "${clean}" sudah ada di daftar siswa.`);
        } else {
          setError(insErr.message || 'Gagal menambahkan siswa.');
        }
        return;
      }

      setSingleName('');
      await refreshHostData();
      await broadcastSessionEvent(
        supabase,
        session.join_code,
        'participants_updated'
      );
    } finally {
      setAddingStudent(false);
    }
  }

  async function handleAddBulkStudents() {
    const lines = bulkNames
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return;

    setError(null);
    setAddingStudent(true);
    try {
      const supabase = createClient();
      const existingLower = new Set(
        participants.map((p) => p.name.trim().toLowerCase())
      );
      const uniqueNew: string[] = [];
      for (const name of lines) {
        const key = name.toLowerCase();
        if (!existingLower.has(key)) {
          existingLower.add(key);
          uniqueNew.push(name.slice(0, 80));
        }
      }

      if (uniqueNew.length === 0) {
        setError('Semua nama yang dimasukkan sudah ada di daftar.');
        return;
      }

      const { error: insErr } = await supabase.from('participants').insert(
        uniqueNew.map((name) => ({
          session_id: session.id,
          name,
        }))
      );

      if (insErr) {
        setError(insErr.message || 'Gagal menambahkan daftar siswa.');
        return;
      }

      setBulkNames('');
      setBulkMode(false);
      await refreshHostData();
      await broadcastSessionEvent(
        supabase,
        session.join_code,
        'participants_updated'
      );
    } finally {
      setAddingStudent(false);
    }
  }

  async function handleRemoveParticipant(participantId: string) {
    const supabase = createClient();
    await supabase.from('participants').delete().eq('id', participantId);
    setParticipants((prev) => prev.filter((p) => p.id !== participantId));
    await broadcastSessionEvent(
      supabase,
      session.join_code,
      'participants_updated'
    );
  }

  async function handleStartQuiz() {
    const cleanClass = className.trim();
    if (!cleanClass) {
      setError('Masukkan nama kelas terlebih dahulu (contoh: Kelas 5A).');
      return;
    }
    if (participants.length === 0) {
      setError('Minimal harus ada 1 peserta sebelum memulai kuis.');
      return;
    }
    if (questions.length === 0) {
      setError('Kuis ini belum memiliki soal.');
      return;
    }

    setError(null);
    setActionLoading(true);
    try {
      const supabase = createClient();
      const { data, error: updErr } = await supabase.rpc(
        'teacher_transition_session',
        {
          p_session_id: session.id,
          p_action: 'start',
          p_class_name: cleanClass,
        }
      );

      if (updErr || !data) {
        setError(updErr?.message || 'Gagal memulai kuis.');
        return;
      }

      autoClosedQuestionRef.current = null;
      setAnsweredIds([]);
      setOptionCounts({ A: 0, B: 0, C: 0, D: 0 });
      setSelectedStudentId(null);
      setPendingHostOption(null);
      setHostSavedNotice(null);
      setHostTimedOutIds([]);
      setHostTimeoutNotice(null);
      setSession(data as GameSession);
      await broadcastSessionEvent(supabase, session.join_code, 'state_changed', {
        status: 'question',
        current_question_index: 0,
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleNextQuestion() {
    setActionLoading(true);
    setError(null);

    try {
      const supabase = createClient();
      const { data, error: updErr } = await supabase.rpc(
        'teacher_transition_session',
        {
          p_session_id: session.id,
          p_action: 'next',
        }
      );

      if (updErr || !data) {
        setError(updErr?.message || 'Gagal melanjutkan sesi.');
        return;
      }

      const updated = data as GameSession;
      setSession(updated);

      if (updated.status === 'question') {
        autoClosedQuestionRef.current = null;
        setAnsweredIds([]);
        setOptionCounts({ A: 0, B: 0, C: 0, D: 0 });
        setSelectedStudentId(null);
        setPendingHostOption(null);
        setHostSavedNotice(null);
        setHostTimedOutIds([]);
        setHostTimeoutNotice(null);
      } else {
        await refreshHostData();
      }

      await broadcastSessionEvent(
        supabase,
        session.join_code,
        'state_changed',
        {
          status: updated.status,
          current_question_index: updated.current_question_index,
        }
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleShowLeaderboard() {
    setActionLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase.rpc('teacher_transition_session', {
        p_session_id: session.id,
        p_action: 'leaderboard',
      });

      if (data) {
        setSession(data as GameSession);
        await refreshHostData();
        await broadcastSessionEvent(
          supabase,
          session.join_code,
          'state_changed',
          { status: 'leaderboard' }
        );
      }
    } finally {
      setActionLoading(false);
    }
  }

  function copyCode() {
    navigator.clipboard?.writeText(session.join_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  function copyLink() {
    navigator.clipboard?.writeText(joinUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  }

  async function handleHostSubmitSharedAnswer(
    participantId: string,
    participantName: string,
    option: OptionKey
  ) {
    if (hostSubmitting) return;
    setHostSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/sessions/${session.join_code}/answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId,
          questionIndex: session.current_question_index,
          selectedOption: option,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
      };

      if (!res.ok || !data.ok) {
        setError(data.message || 'Gagal menyimpan jawaban siswa.');
        setPendingHostOption(null);
        await refreshHostData();
        return;
      }

      setAnsweredIds((prev) =>
        prev.includes(participantId) ? prev : [...prev, participantId]
      );
      setPendingHostOption(null);
      setSelectedStudentId(null);
      setHostTimeoutNotice(null);
      setHostSavedNotice(`Jawaban tersimpan untuk ${participantName}!`);
      setTimeout(() => {
        setHostSavedNotice((cur) =>
          cur === `Jawaban tersimpan untuk ${participantName}!` ? null : cur
        );
      }, 2500);
      await refreshHostData();
    } catch {
      setError('Gagal menyimpan jawaban. Periksa koneksi lalu coba lagi.');
    } finally {
      setHostSubmitting(false);
    }
  }

  const rankedParticipants = [...participants].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correct_count !== a.correct_count)
      return b.correct_count - a.correct_count;
    return a.name.localeCompare(b.name, 'id-ID');
  });

  const formattedCode = `${session.join_code.slice(0, 3)} ${session.join_code.slice(3)}`;
  const totalAnswered = answeredIds.length;
  const totalParticipants = participants.length;
  const progressPercent =
    totalParticipants > 0
      ? Math.min(100, Math.round((totalAnswered / totalParticipants) * 100))
      : 0;

  return (
    <div className="min-h-screen bg-[#F5F5FF] pb-12">
      {/* Header Proyektor */}
      <header className="sticky top-0 z-20 border-b border-indigo-100/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={`/kuis/${session.quiz_id}`}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition"
              title="Kembali ke Detail Kuis"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <BrandLogo href="/beranda" size="sm" />
            <span className="hidden md:inline text-sm font-semibold text-slate-500 truncate">
              · {quizTitle}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {session.mode === 'shared_device' ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E129B]/10 px-3 py-1.5 text-xs font-bold text-[#1E129B]">
                <Tablet className="h-3.5 w-3.5" />1 Device Bersama
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5FCC]/10 px-3 py-1.5 text-xs font-bold text-[#1D5FCC]">
                <Smartphone className="h-3.5 w-3.5" />
                Device Masing-Masing
              </span>
            )}
            {session.mode === 'shared_device' && (
              <Link
                href={`/main/bersama/${session.join_code}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#4B3FE4]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#4B3FE4] hover:bg-[#ECEBFF] transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Layar Tablet Siswa</span>
              </Link>
            )}
            <span className="rounded-xl bg-[#ECEBFF] px-3 py-1.5 text-xs font-extrabold tracking-wider text-[#4B3FE4]">
              {formattedCode}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-6">
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* ==================== HALAMAN 7: LOBBY ==================== */}
        {session.status === 'lobby' && (
          <div className="grid gap-6 lg:grid-cols-12 items-start">
            {/* Kolom Kiri: Nama Kelas + Kode 6 Digit + QR */}
            <section className="lg:col-span-5 space-y-5">
              {/* Kartu Nama Kelas */}
              <div className="rounded-3xl bg-white p-6 shadow-sm border border-indigo-100/80 space-y-3">
                <label
                  htmlFor="lobby-class-name"
                  className="block text-sm font-bold text-[#18182F]"
                >
                  Nama Kelas
                </label>
                <input
                  id="lobby-class-name"
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  onBlur={() => saveClassName(className)}
                  placeholder="Contoh: Kelas 5A"
                  maxLength={60}
                  className="w-full rounded-xl border border-slate-200 bg-[#F5F5FF]/60 px-4 py-3 text-base font-semibold text-[#18182F] placeholder:font-normal placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20"
                />
                <p className="text-xs text-slate-500">
                  Wajib diisi agar hasil kuis tersimpan rapi di riwayat kelas.
                </p>
              </div>

              {/* Kartu Kode Gabung + QR */}
              <div className="rounded-3xl bg-white p-6 sm:p-7 shadow-sm border border-indigo-100/80 text-center space-y-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#4B3FE4]">
                    {session.mode === 'shared_device'
                      ? 'Hubungkan Tablet Bersama'
                      : 'Kode Gabung Siswa'}
                  </p>
                  <p className="mt-2 text-5xl sm:text-6xl font-black tracking-[0.18em] text-[#18182F] select-all">
                    {formattedCode}
                  </p>
                  <p className="mt-2 text-xs text-slate-500 break-all">
                    Buka <strong>/gabung</strong> atau pindai QR di bawah
                  </p>
                </div>

                {qrDataUrl && (
                  <div className="mx-auto inline-flex rounded-3xl border-2 border-indigo-100 bg-white p-3 shadow-2xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt={`QR Code gabung kuis kode ${session.join_code}`}
                      className="h-48 w-48"
                    />
                  </div>
                )}

                {joinUrl && (
                  <div className="rounded-2xl bg-[#F5F5FF] px-3.5 py-2.5 text-left space-y-2">
                    <p className="text-[11px] font-semibold text-slate-600 break-all">
                      Alamat QR untuk HP:{' '}
                      <span className="font-bold text-[#4B3FE4]">{joinUrl}</span>
                    </p>
                    {lanOrigins.length > 1 && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="lan-origin-select"
                          className="text-[11px] font-medium text-slate-500 shrink-0"
                        >
                          Pilih IP Wi-Fi:
                        </label>
                        <select
                          id="lan-origin-select"
                          value={qrBaseOrigin}
                          onChange={(e) => setQrBaseOrigin(e.target.value)}
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                        >
                          {lanOrigins.map((item) => (
                            <option key={item.origin} value={item.origin}>
                              {item.address} ({item.name})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Pastikan HP & laptop terhubung ke Wi-Fi yang sama saat scan QR.
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={copyCode}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    {copiedCode ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedCode ? 'Kode Disalin!' : 'Salin Kode'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={copyLink}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedLink ? 'Tautan Disalin!' : 'Salin Tautan'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Kolom Kanan: Daftar Peserta + Tombol Mulai */}
            <section className="lg:col-span-7 rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-[#18182F] flex items-center gap-2">
                    <Users className="h-6 w-6 text-[#4B3FE4]" />
                    <span>Daftar Peserta ({participants.length})</span>
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    {session.mode === 'shared_device'
                      ? 'Ketik nama siswa yang akan ikut menjawab di tablet bersama.'
                      : 'Siswa mengetik nama sendiri dari HP dan akan muncul otomatis di sini.'}
                  </p>
                </div>

                {session.mode === 'shared_device' && (
                  <button
                    type="button"
                    onClick={() => setBulkMode((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#4B3FE4]/30 bg-[#ECEBFF] px-3.5 py-2 text-xs font-semibold text-[#4B3FE4] hover:bg-[#E0DEFF] transition"
                  >
                    {bulkMode ? (
                      <>
                        <UserPlus className="h-4 w-4" />
                        <span>Tambah Satu per Satu</span>
                      </>
                    ) : (
                      <>
                        <ListPlus className="h-4 w-4" />
                        <span>Tempel Banyak Nama</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Input Nama Siswa Khusus Mode 1 Device Bersama */}
              {session.mode === 'shared_device' && (
                <div>
                  {!bulkMode ? (
                    <form onSubmit={handleAddSingleStudent} className="flex gap-2.5">
                      <input
                        type="text"
                        value={singleName}
                        onChange={(e) => setSingleName(e.target.value)}
                        placeholder="Ketik nama siswa, lalu tekan Enter..."
                        maxLength={80}
                        className="flex-1 rounded-xl border border-slate-200 bg-[#F5F5FF]/50 px-4 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20"
                      />
                      <button
                        type="submit"
                        disabled={addingStudent || !singleName.trim()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#4B3FE4] px-5 py-3 text-sm font-semibold text-white hover:bg-[#3D32C9] transition disabled:opacity-50"
                      >
                        {addingStudent ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                        <span>Tambah</span>
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-2.5">
                      <textarea
                        rows={4}
                        value={bulkNames}
                        onChange={(e) => setBulkNames(e.target.value)}
                        placeholder={
                          'Tempel daftar nama siswa (satu nama per baris):\nAisyah\nBudi\nCitra\nDimas'
                        }
                        className="w-full rounded-2xl border border-slate-200 bg-[#F5F5FF]/50 px-4 py-3 text-sm text-[#18182F] placeholder:text-slate-400 focus:border-[#4B3FE4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B3FE4]/20"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={addingStudent || !bulkNames.trim()}
                          onClick={handleAddBulkStudents}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#4B3FE4] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3D32C9] transition disabled:opacity-50"
                        >
                          {addingStudent && (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          )}
                          <span>Tambahkan Semua Nama</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Daftar Chip Peserta */}
              <div className="min-h-[200px] rounded-2xl bg-[#F5F5FF]/70 p-4 border border-indigo-100/70">
                {participants.length === 0 ? (
                  <div className="flex h-44 flex-col items-center justify-center text-center text-slate-400">
                    <Users className="h-10 w-10 mb-2 opacity-60" />
                    <p className="text-sm font-medium text-slate-500">
                      {session.mode === 'shared_device'
                        ? 'Belum ada nama siswa. Tambahkan nama siswa di atas.'
                        : 'Menunggu siswa bergabung menggunakan kode atau QR...'}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {participants.map((p, idx) => (
                      <div
                        key={p.id}
                        className="inline-flex items-center gap-2 rounded-2xl bg-white pl-3.5 pr-2 py-2 text-sm font-semibold text-[#18182F] shadow-2xs border border-indigo-100"
                      >
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#ECEBFF] text-xs font-bold text-[#4B3FE4]">
                          {idx + 1}
                        </span>
                        <span>{p.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveParticipant(p.id)}
                          aria-label={`Hapus ${p.name}`}
                          className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tombol Mulai Kuis */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <p className="text-xs text-slate-500">
                  Total <strong>{questions.length} soal</strong> siap dimainkan
                </p>
                <button
                  type="button"
                  disabled={
                    actionLoading ||
                    participants.length === 0 ||
                    !className.trim()
                  }
                  onClick={handleStartQuiz}
                  className="inline-flex items-center gap-2.5 rounded-2xl bg-[#4B3FE4] px-8 py-4 text-base font-bold text-white shadow-md shadow-[#4B3FE4]/25 hover:bg-[#3D32C9] transition disabled:opacity-50"
                >
                  {actionLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Play className="h-5 w-5 fill-current" />
                  )}
                  <span>Mulai Kuis Sekarang</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ==================== HALAMAN 8: LAYAR SOAL ==================== */}
        {session.status === 'question' && currentQuestion && (
          <div className="space-y-6">
            {session.mode === 'individual_device' &&
              remainingSeconds !== null && (
                <FloatingTimerPopup
                  remainingSeconds={remainingSeconds}
                  totalSeconds={currentQuestion.time_limit_seconds}
                  questionKey={session.current_question_index}
                />
              )}
            {session.mode === 'shared_device' && (
              <FloatingTimerPopup
                remainingSeconds={
                  selectedStudentId && hostTurnRemaining !== null
                    ? hostTurnRemaining
                    : currentQuestion.time_limit_seconds
                }
                totalSeconds={currentQuestion.time_limit_seconds}
                questionKey={`${session.current_question_index}-${
                  selectedStudentId ?? 'idle'
                }`}
                label={
                  selectedStudentId
                    ? `Giliran: ${
                        participants.find((p) => p.id === selectedStudentId)
                          ?.name ?? 'Siswa'
                      }`
                    : 'Timer per Siswa'
                }
                idleMessage={
                  selectedStudentId
                    ? undefined
                    : 'Pilih nama siswa untuk mulai waktu'
                }
              />
            )}
            {/* Bar Status Soal + Progress Jawaban + Timer / Tombol Tutup */}
            <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm border border-indigo-100/80 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-2xl bg-[#4B3FE4] px-4 py-2 text-sm sm:text-base font-extrabold text-white">
                  Soal {session.current_question_index + 1} / {questions.length}
                </span>
                {session.class_name && (
                  <span className="rounded-2xl bg-[#F5F5FF] px-4 py-2 text-sm font-bold text-[#18182F]">
                    {session.class_name}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                {/* Timer pada mode device masing-masing maupun giliran per siswa di mode 1 device */}
                {session.mode === 'individual_device' &&
                  remainingSeconds !== null && (
                    <div
                      className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-lg font-extrabold ${
                        remainingSeconds <= 5
                          ? 'bg-red-100 text-red-700 animate-pulse'
                          : 'bg-[#ECEBFF] text-[#4B3FE4]'
                      }`}
                    >
                      <Clock className="h-5 w-5" />
                      <span>{remainingSeconds} detik</span>
                    </div>
                  )}

                {session.mode === 'shared_device' && (
                  <div
                    className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm sm:text-base font-extrabold ${
                      selectedStudentId &&
                      hostTurnRemaining !== null &&
                      hostTurnRemaining <= 5
                        ? 'bg-red-100 text-red-700 animate-pulse'
                        : 'bg-[#ECEBFF] text-[#4B3FE4]'
                    }`}
                  >
                    <Clock className="h-5 w-5" />
                    <span>
                      {selectedStudentId && hostTurnRemaining !== null
                        ? `${hostTurnRemaining} detik`
                        : `${currentQuestion.time_limit_seconds} detik / siswa`}
                    </span>
                  </div>
                )}

                {/* Counter Jumlah yang Sudah Menjawab */}
                <div className="min-w-[180px] rounded-2xl bg-[#F5F5FF] px-4 py-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
                    <span>Sudah menjawab</span>
                    <span className="text-[#4B3FE4]">
                      {totalAnswered} / {totalParticipants}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-indigo-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#4B3FE4] transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Tombol Tutup Jawaban */}
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleCloseQuestion}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#4B3FE4] px-6 py-3 text-sm sm:text-base font-bold text-white shadow-md shadow-[#4B3FE4]/20 hover:bg-[#3D32C9] transition disabled:opacity-60"
                >
                  {actionLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Lock className="h-5 w-5" />
                  )}
                  <span>Tutup Jawaban</span>
                </button>
              </div>
            </div>

            {/* Pilih Giliran Siswa (Khusus Mode 1 Device Bersama agar bisa dijawab langsung di sini) */}
            {session.mode === 'shared_device' && (
              <div className="rounded-3xl bg-white p-5 shadow-sm border border-indigo-100/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#4B3FE4]" />
                    <span className="text-sm font-bold text-[#18182F]">
                      Pilih Nama Siswa lalu Ketuk Jawaban (atau langsung ketuk jawaban):
                    </span>
                  </div>
                  {selectedStudentId && (
                    <span className="rounded-xl bg-[#ECEBFF] px-3 py-1 text-xs font-bold text-[#4B3FE4]">
                      Giliran:{' '}
                      {participants.find((p) => p.id === selectedStudentId)?.name}
                    </span>
                  )}
                </div>

                {hostSavedNotice && (
                  <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>{hostSavedNotice}</span>
                  </div>
                )}

                {hostTimeoutNotice && (
                  <div className="flex items-center gap-2 rounded-2xl bg-red-50 border border-red-200 px-4 py-2.5 text-sm font-bold text-red-800">
                    <Clock className="h-4 w-4 text-red-600 shrink-0" />
                    <span>{hostTimeoutNotice}</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {participants.map((student) => {
                    const already = answeredIds.includes(student.id);
                    const timedOut = hostTimedOutIds.includes(student.id);
                    const disabled = already || timedOut;
                    const isSelected = selectedStudentId === student.id;
                    return (
                      <button
                        key={student.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          setHostTimeoutNotice(null);
                          setSelectedStudentId(isSelected ? null : student.id);
                        }}
                        className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold border-2 transition ${
                          disabled
                            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                            : isSelected
                            ? 'bg-[#4B3FE4] border-[#4B3FE4] text-white shadow-sm'
                            : 'bg-[#F5F5FF] border-indigo-200 text-[#18182F] hover:border-[#4B3FE4] hover:bg-[#ECEBFF]'
                        }`}
                      >
                        {already && <CheckCircle2 className="h-4 w-4" />}
                        {timedOut && !already && (
                          <Clock className="h-4 w-4 text-red-400" />
                        )}
                        <span>
                          {student.name}
                          {timedOut && !already ? ' (Waktu habis)' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Kartu Pertanyaan Proyektor */}
            <div className="rounded-3xl bg-white p-8 sm:p-10 shadow-sm border border-indigo-100/80 text-center space-y-6">
              <h1 className="text-2xl sm:text-4xl font-extrabold text-[#18182F] leading-snug">
                {currentQuestion.question_text}
              </h1>

              {currentQuestion.image_url && (
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentQuestion.image_url}
                    alt={`Gambar Soal ${session.current_question_index + 1}`}
                    className="max-h-72 rounded-2xl border border-slate-100 object-contain"
                  />
                </div>
              )}
            </div>

            {/* 4 Pilihan Jawaban (Bisa diklik di mode 1 device bersama; statis di mode device masing-masing) */}
            <div className="grid gap-4 sm:grid-cols-2">
              {OPTIONS_META.map((opt) =>
                session.mode === 'shared_device' ? (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={
                      hostSubmitting ||
                      (participants.length > 0 &&
                        answeredIds.length >= participants.length)
                    }
                    onClick={() => setPendingHostOption(opt.key)}
                    style={{ backgroundColor: opt.bgHex }}
                    className="min-h-[104px] rounded-3xl p-6 text-left text-white shadow-sm flex items-center gap-4 hover:brightness-110 active:scale-[0.99] transition disabled:opacity-60"
                  >
                    <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-2xl font-extrabold">
                      {opt.key}
                    </span>
                    <span className="text-xl sm:text-2xl font-bold leading-snug break-words">
                      {getOptionText(currentQuestion, opt.key)}
                    </span>
                  </button>
                ) : (
                  <div
                    key={opt.key}
                    style={{ backgroundColor: opt.bgHex }}
                    className="min-h-[104px] rounded-3xl p-6 text-white shadow-sm flex items-center gap-4"
                  >
                    <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-2xl font-extrabold">
                      {opt.key}
                    </span>
                    <span className="text-xl sm:text-2xl font-bold leading-snug break-words">
                      {getOptionText(currentQuestion, opt.key)}
                    </span>
                  </div>
                )
              )}
            </div>

            {/* Modal Pilih Siswa / Konfirmasi Jawaban Saat Klik Langsung di Layar Guru (Mode 1 Device) */}
            {session.mode === 'shared_device' && pendingHostOption && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
              >
                <div className="w-full max-w-lg rounded-3xl bg-white p-6 sm:p-7 shadow-2xl space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#4B3FE4]">
                        {selectedStudentId
                          ? 'Konfirmasi Jawaban'
                          : 'Pilih Siswa yang Menjawab'}
                      </p>
                      <h2 className="mt-1 text-xl font-extrabold text-[#18182F]">
                        {selectedStudentId
                          ? `Simpan jawaban untuk ${
                              participants.find(
                                (p) => p.id === selectedStudentId
                              )?.name
                            }?`
                          : 'Siapa yang memilih jawaban ini?'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      disabled={hostSubmitting}
                      onClick={() => setPendingHostOption(null)}
                      aria-label="Tutup"
                      className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div
                    style={{
                      backgroundColor:
                        OPTIONS_META.find((o) => o.key === pendingHostOption)
                          ?.bgHex ?? '#1E129B',
                    }}
                    className="rounded-2xl p-4 text-white flex items-center gap-3.5"
                  >
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 text-xl font-extrabold">
                      {pendingHostOption}
                    </span>
                    <span className="text-base sm:text-lg font-bold break-words">
                      {getOptionText(currentQuestion, pendingHostOption)}
                    </span>
                  </div>

                  {selectedStudentId ? (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        disabled={hostSubmitting}
                        onClick={() => setPendingHostOption(null)}
                        className="rounded-2xl border-2 border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={hostSubmitting}
                        onClick={() => {
                          const student = participants.find(
                            (p) => p.id === selectedStudentId
                          );
                          if (student) {
                            handleHostSubmitSharedAnswer(
                              student.id,
                              student.name,
                              pendingHostOption
                            );
                          }
                        }}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#4B3FE4] px-4 py-3 text-sm font-bold text-white hover:bg-[#3D32C9] disabled:opacity-60"
                      >
                        {hostSubmitting && (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        )}
                        <span>
                          {hostSubmitting ? 'Menyimpan...' : 'Ya, Simpan'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {participants.filter((p) => !answeredIds.includes(p.id))
                        .length === 0 ? (
                        <p className="text-sm text-slate-600 text-center py-2">
                          Semua siswa sudah menjawab soal ini. Klik{' '}
                          <strong>Tutup Jawaban</strong> untuk melihat hasil.
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5 max-h-64 overflow-y-auto">
                          {participants
                            .filter(
                              (p) =>
                                !answeredIds.includes(p.id) &&
                                !hostTimedOutIds.includes(p.id)
                            )
                            .map((student) => (
                              <button
                                key={student.id}
                                type="button"
                                disabled={hostSubmitting}
                                onClick={() =>
                                  handleHostSubmitSharedAnswer(
                                    student.id,
                                    student.name,
                                    pendingHostOption
                                  )
                                }
                                className="min-h-[56px] rounded-2xl border-2 border-indigo-200 bg-[#F5F5FF] px-3 py-2.5 text-sm sm:text-base font-bold text-[#18182F] hover:border-[#4B3FE4] hover:bg-[#ECEBFF] transition disabled:opacity-60"
                              >
                                {student.name}
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== HALAMAN 9: HASIL PER SOAL ==================== */}
        {session.status === 'question_result' && currentQuestion && (
          <div className="space-y-6">
            <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECEBFF] px-3.5 py-1 text-xs font-bold text-[#4B3FE4]">
                    <BarChart3 className="h-3.5 w-3.5" />
                    Hasil Soal {session.current_question_index + 1} dari{' '}
                    {questions.length}
                  </span>
                  <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#18182F]">
                    {currentQuestion.question_text}
                  </h1>
                </div>

                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleNextQuestion}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#4B3FE4] px-7 py-3.5 text-base font-bold text-white shadow-md hover:bg-[#3D32C9] transition disabled:opacity-60 shrink-0"
                >
                  {actionLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : session.current_question_index + 1 < questions.length ? (
                    <>
                      <span>Soal Berikutnya</span>
                      <ArrowRight className="h-5 w-5" />
                    </>
                  ) : (
                    <>
                      <Trophy className="h-5 w-5" />
                      <span>Lihat Podium 3 Besar</span>
                    </>
                  )}
                </button>
              </div>

              {/* Grafik Batang Jumlah Pemilih Tiap Opsi */}
              <div className="pt-4">
                {(() => {
                  const maxVotes = Math.max(
                    1,
                    optionCounts.A,
                    optionCounts.B,
                    optionCounts.C,
                    optionCounts.D
                  );
                  return (
                    <div className="grid grid-cols-4 gap-4 sm:gap-6 items-end h-64 px-2 sm:px-8 pt-6">
                      {OPTIONS_META.map((opt) => {
                        const count = optionCounts[opt.key];
                        const isCorrect =
                          currentQuestion.correct_option === opt.key;
                        const heightPct = Math.max(
                          10,
                          Math.round((count / maxVotes) * 100)
                        );
                        return (
                          <div
                            key={opt.key}
                            className="flex flex-col items-center justify-end h-full gap-2"
                          >
                            <div className="flex items-center gap-1 text-lg sm:text-2xl font-extrabold text-[#18182F]">
                              <span>{count}</span>
                              {isCorrect && (
                                <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6 text-emerald-500" />
                              )}
                            </div>

                            <div className="w-full flex-1 flex items-end justify-center">
                              <div
                                style={{
                                  height: `${heightPct}%`,
                                  backgroundColor: opt.bgHex,
                                }}
                                className={`w-full max-w-[110px] rounded-t-2xl transition-all duration-500 ${
                                  isCorrect
                                    ? 'ring-4 ring-emerald-400 shadow-lg'
                                    : 'opacity-55'
                                }`}
                              />
                            </div>

                            <div className="text-center">
                              <span
                                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-sm font-extrabold ${
                                  isCorrect
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                Opsi {opt.key}
                                {isCorrect && ' ✓'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Detail Teks 4 Opsi + Penanda Jawaban Benar */}
              <div className="grid gap-3 sm:grid-cols-2 pt-2">
                {OPTIONS_META.map((opt) => {
                  const isCorrect = currentQuestion.correct_option === opt.key;
                  const count = optionCounts[opt.key];
                  return (
                    <div
                      key={opt.key}
                      className={`flex items-center justify-between gap-3 rounded-2xl p-4 border-2 ${
                        isCorrect
                          ? 'border-emerald-400 bg-emerald-50/80'
                          : 'border-slate-100 bg-slate-50/70 opacity-75'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          style={{ backgroundColor: opt.bgHex }}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-extrabold text-white"
                        >
                          {opt.key}
                        </span>
                        <span className="font-bold text-[#18182F] text-sm sm:text-base break-words">
                          {getOptionText(currentQuestion, opt.key)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold text-slate-600">
                          {count} pemilih
                        </span>
                        {isCorrect && (
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ==================== HALAMAN 10: PODIUM 3 BESAR ==================== */}
        {session.status === 'podium' && (
          <div className="space-y-5">
            <PodiumSection
              entries={rankedParticipants}
              totalQuestions={session.total_questions || questions.length}
              classNameLabel={session.class_name}
              quizTitle={quizTitle}
            />

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleShowLeaderboard}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#4B3FE4] px-8 py-4 text-base font-bold text-white shadow-md shadow-[#4B3FE4]/20 hover:bg-[#3D32C9] transition"
              >
                {actionLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ArrowRight className="h-5 w-5" />
                )}
                <span>Lihat Leaderboard Lengkap</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== HALAMAN 11: LEADERBOARD LENGKAP ==================== */}
        {(session.status === 'leaderboard' || session.status === 'finished') && (
          <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-indigo-100/80 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECEBFF] px-3.5 py-1 text-xs font-bold text-[#4B3FE4]">
                  <Trophy className="h-3.5 w-3.5" />
                  Leaderboard Lengkap · {session.class_name}
                </span>
                <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#18182F]">
                  {quizTitle}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href={`/sesi/${session.id}/hasil`}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Rekap Lengkap
                </Link>
                <Link
                  href={`/kuis/${session.quiz_id}`}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Detail Kuis
                </Link>
                <Link
                  href="/beranda"
                  className="rounded-xl bg-[#4B3FE4] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3D32C9] transition"
                >
                  Selesai & Beranda
                </Link>
              </div>
            </div>

            <LeaderboardTable
              entries={rankedParticipants}
              totalQuestions={session.total_questions || questions.length}
              quizTitle={quizTitle}
              classNameLabel={session.class_name || 'Kelas'}
            />
          </div>
        )}
      </main>
    </div>
  );
}
