import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Tablet, Smartphone, GraduationCap, ShieldCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { BrandLogo } from '@/components/BrandLogo';

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect('/beranda');
  }

  return (
    <div className="min-h-screen bg-[#F5F5FF] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between">
        <BrandLogo href="/" size="md" />
        <div className="flex items-center gap-3">
          <Link
            href="/gabung"
            className="rounded-xl px-4 py-2 text-sm font-semibold text-[#4B3FE4] hover:bg-[#ECEBFF] transition"
          >
            Gabung Kuis
          </Link>
          <Link
            href="/masuk"
            className="rounded-xl bg-[#4B3FE4] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#3D32C9] transition"
          >
            Masuk Guru
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-5xl grid gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#ECEBFF] px-4 py-1.5 text-xs font-semibold text-[#4B3FE4]">
              <GraduationCap className="h-4 w-4" />
              Dirancang khusus untuk kelas di sekolah
            </span>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#18182F] leading-tight">
              Kuis kelas seru, bahkan hanya dengan{' '}
              <span className="text-[#4B3FE4]">1 tablet bersama</span>.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Quizpace membantu guru menjalankan kuis interaktif di proyektor.
              Tersedia mode <strong>1 Device Bersama</strong> untuk sekolah yang
              melarang siswa membawa gadget, serta mode{' '}
              <strong>Device Masing-Masing</strong> untuk kuis cepat dengan HP.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/daftar"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#4B3FE4] px-6 py-3.5 text-base font-semibold text-white shadow-md shadow-[#4B3FE4]/20 hover:bg-[#3D32C9] transition"
              >
                <span>Daftar sebagai Guru</span>
                <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                href="/gabung"
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#4B3FE4]/20 bg-white px-6 py-3.5 text-base font-semibold text-[#4B3FE4] hover:border-[#4B3FE4]/40 hover:bg-[#ECEBFF]/50 transition"
              >
                <span>Gabung sebagai Peserta</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl bg-white p-6 shadow-sm border border-indigo-100/80 space-y-4">
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 shrink-0 rounded-2xl bg-[#1E129B] text-white flex items-center justify-center">
                  <Tablet className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-bold text-[#18182F] text-lg">
                    Mode 1 Device Bersama
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Siswa bergantian menjawab lewat 1 tablet kelas. Tanpa timer,
                    1000 poin adil untuk setiap jawaban benar, dan tombol besar
                    ramah anak SD.
                  </p>
                </div>
              </div>

              <div className="h-px bg-slate-100" />

              <div className="flex items-start gap-4">
                <div className="h-12 w-12 shrink-0 rounded-2xl bg-[#1D5FCC] text-white flex items-center justify-center">
                  <Smartphone className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-bold text-[#18182F] text-lg">
                    Mode Device Masing-Masing
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Siswa bergabung pakai kode 6 digit atau QR tanpa akun,
                    menjawab beradu cepat dengan timer dan bonus kecepatan.
                  </p>
                </div>
              </div>

              <div className="h-px bg-slate-100" />

              <div className="flex items-center gap-3 text-xs font-medium text-slate-500">
                <ShieldCheck className="h-4 w-4 text-[#4B3FE4] shrink-0" />
                <span>
                  Sinkronisasi realtime, kunci jawaban aman di server, dan
                  riwayat nilai tersimpan rapi per kelas.
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
