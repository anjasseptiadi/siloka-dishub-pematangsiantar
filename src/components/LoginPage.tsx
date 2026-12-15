import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type { SiteSettings } from '../types';
import type { AuthUserPayload } from '../../server/auth';
import { apiFetch, setAuthToken } from '../utils/api';

interface LoginPageProps {
  branding: SiteSettings;
  onAuthenticated: (user: AuthUserPayload) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ branding, onAuthenticated }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [needsSetup, setNeedsSetup] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const [setupNama, setSetupNama] = useState('');
  const [setupJabatan, setSetupJabatan] = useState('Administrator SILOKA');
  const [setupNip, setSetupNip] = useState('');
  const [setupUsername, setSetupUsername] = useState('superadmin');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  useEffect(() => {
    apiFetch<{ needsInitialSetup: boolean }>('/api/auth/setup-status')
      .then((res) => setNeedsSetup(res.needsInitialSetup))
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Masukkan username dan kata sandi Anda.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUserPayload }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (setupPassword !== setupConfirm) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUserPayload }>(
        '/api/auth/setup-admin',
        {
          method: 'POST',
          body: JSON.stringify({
            nama_lengkap: setupNama.trim(),
            jabatan: setupJabatan.trim(),
            nip: setupNip.trim(),
            username: setupUsername.trim(),
            password: setupPassword,
          }),
        }
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun administrator.');
    } finally {
      setLoading(false);
    }
  };

  const bgImage =
    branding.login_bg_url || '/src/assets/images/pematangsiantar_hero_road_1797263963830.jpg';
  const pemkoLogo = branding.logo_pemko_url || '/assets/branding/logo-pemko-placeholder.svg';
  const kemenhubLogo =
    branding.logo_kemenhub_url || '/assets/branding/logo-kemenhub-placeholder.svg';

  return (
    <main className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-[54fr_46fr] bg-white">
      {/* BAGIAN KIRI — IDENTITAS INSTANSI (54%) */}
      <section
        aria-label="Identitas Dinas Perhubungan Kota Pematangsiantar"
        className="relative min-h-[360px] lg:min-h-screen flex flex-col justify-between p-7 sm:p-10 lg:p-12 overflow-hidden text-white"
      >
        {/* Background Photo */}
        <img
          src={bgImage}
          alt="Kawasan jalan dan persimpangan lalu lintas Kota Pematangsiantar"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Blue Transparent Gradient Overlay */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, rgba(11, 41, 72, 0.72) 0%, rgba(8, 123, 193, 0.44) 52%, rgba(11, 41, 72, 0.84) 100%)',
          }}
        />

        {/* Top Left Logos + Title */}
        <header className="relative z-10 flex items-center gap-4">
          <div className="flex items-center gap-2.5" aria-label="Logo Instansi">
            <div className="w-12 h-12 rounded-xl bg-white p-1.5 shadow-md flex items-center justify-center shrink-0">
              <img
                src={pemkoLogo}
                alt="Logo Pemerintah Kota Pematangsiantar"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="w-12 h-12 rounded-xl bg-white p-1.5 shadow-md flex items-center justify-center shrink-0">
              <img
                src={kemenhubLogo}
                alt="Logo Kementerian Perhubungan Republik Indonesia"
                className="w-full h-full object-contain"
              />
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-xl sm:text-2xl font-extrabold tracking-tight leading-none text-white">
              {branding.app_name || 'SILOKA'}
            </div>
            <p className="mt-1 text-[11px] sm:text-xs font-semibold tracking-[0.14em] text-white/90 uppercase">
              DINAS PERHUBUNGAN · KOTA PEMATANGSIANTAR
            </p>
          </div>
        </header>

        {/* Middle Left Headline */}
        <div className="relative z-10 my-10 lg:my-0 max-w-xl">
          <div className="flex items-center gap-3 mb-4">
            <span className="inline-block w-7 h-[2px] bg-[#F5B942]" aria-hidden="true" />
            <span className="text-[11px] sm:text-xs font-semibold tracking-[0.18em] text-white/95 uppercase">
              {branding.app_subtitle || 'SISTEM INFORMASI LOKASI DAN KONDISI ASET'}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold leading-[1.12] tracking-tight text-white [text-wrap:balance]">
            Perlengkapan Jalan
            <br />
            Kota Pematangsiantar
          </h1>

          <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-white/90 max-w-md font-normal">
            Mendukung pendataan, pemetaan, pemantauan kondisi, dan pengelolaan perlengkapan jalan
            melalui satu sistem informasi terintegrasi.
          </p>
        </div>

        {/* Bottom Left Footer + Credit */}
        <footer className="relative z-10 flex flex-wrap items-end justify-between gap-4 pt-4">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-white/90 uppercase">
            KOTA PEMATANGSIANTAR &nbsp;&nbsp;·&nbsp;&nbsp; SUMATERA UTARA
          </p>
          <p className="text-[11px] text-white/75">
            {branding.photo_credit || 'Dokumentasi Lanskap Perkotaan Pematangsiantar'}
          </p>
        </footer>
      </section>

      {/* BAGIAN KANAN — FORM LOGIN (46%) */}
      <section
        aria-label="Formulir Masuk SILOKA"
        className="flex flex-col items-center justify-center px-6 py-10 sm:px-10 lg:px-12"
        style={{
          background:
            'radial-gradient(circle at 80% 20%, #E7F2FD 0%, #F5FAFF 45%, #FFFFFF 100%)',
        }}
      >
        <div className="w-full max-w-[450px]">
          {/* Indikator hijau di atas kartu */}
          <div className="flex items-center gap-2.5 mb-3.5 pl-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-bold tracking-[0.14em] text-[#4C6D8A] uppercase">
              AKSES PETUGAS TERDAFTAR
            </span>
          </div>

          {/* Kartu Login Putih */}
          <div className="bg-white rounded-[24px] p-7 sm:p-10 shadow-[0_24px_60px_-15px_rgba(8,123,193,0.12)] border border-[#E5EFF9]">
            <div className="w-11 h-11 rounded-xl bg-[#EFF7FF] text-[#087BC1] flex items-center justify-center mb-5">
              {setupMode ? <ShieldCheck className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
            </div>

            {!setupMode ? (
              <>
                <h2 className="text-[26px] sm:text-[28px] font-extrabold text-[#0B2948] tracking-tight leading-tight">
                  Selamat datang
                </h2>
                <p className="mt-2 text-sm text-[#577490] leading-relaxed">
                  Masuk menggunakan akun yang telah diberikan oleh administrator SILOKA.
                </p>

                {error && (
                  <div
                    role="alert"
                    className="mt-5 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-xs font-medium text-red-700"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleLogin} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-xs font-bold text-[#173B56] mb-1.5"
                    >
                      Username
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username"
                      className="w-full h-11 px-4 rounded-xl border border-[#DCE6F0] bg-[#FAFBFD] text-sm text-[#0B2948] placeholder-[#94A7B8] focus:bg-white focus:outline-none focus:border-[#087BC1] focus:ring-3 focus:ring-[#087BC1]/15 transition"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-bold text-[#173B56] mb-1.5"
                    >
                      Kata sandi
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className="w-full h-11 pl-4 pr-11 rounded-xl border border-[#DCE6F0] bg-[#FAFBFD] text-sm text-[#0B2948] placeholder-[#94A7B8] focus:bg-white focus:outline-none focus:border-[#087BC1] focus:ring-3 focus:ring-[#087BC1]/15 transition"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-[#6A86A0] hover:text-[#087BC1] hover:bg-[#EFF7FF] transition"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 mt-2 rounded-xl font-semibold text-sm text-white flex items-center justify-between px-5 shadow-[0_10px_24px_-6px_rgba(8,123,193,0.45)] hover:brightness-105 active:scale-[0.99] transition disabled:opacity-70 cursor-pointer"
                    style={{
                      background:
                        'linear-gradient(90deg, #0B2948 0%, #087BC1 60%, #16A4D8 100%)',
                    }}
                  >
                    <span>{loading ? 'Memverifikasi akun...' : 'Masuk ke SILOKA'}</span>
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                  </button>
                </form>

                {/* Kotak informasi akses dibatasi */}
                <div className="mt-5 rounded-xl bg-[#EFF7FF] border border-[#DCEBFB] px-4 py-3 flex items-center gap-3">
                  <Lock className="w-4 h-4 text-[#087BC1] shrink-0" />
                  <p className="text-xs text-[#4C6D8A] leading-snug">
                    Akses sistem dibatasi untuk pengguna yang memiliki akun aktif.
                  </p>
                </div>

                {needsSetup && (
                  <p className="mt-4 text-center text-xs text-[#577490]">
                    Jika ini instalasi pertama, buka{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setSetupMode(true);
                      }}
                      className="font-bold text-[#087BC1] hover:underline cursor-pointer"
                    >
                      Setup Administrator
                    </button>
                    .
                  </p>
                )}
              </>
            ) : (
              <>
                <h2 className="text-2xl font-extrabold text-[#0B2948] tracking-tight">
                  Setup Administrator Pertama
                </h2>
                <p className="mt-1.5 text-xs sm:text-sm text-[#577490] leading-relaxed">
                  Buat akun Super Admin pertama untuk menginisialisasi sistem SILOKA. Halaman ini
                  otomatis terkunci setelah akun dibuat.
                </p>

                {error && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSetupAdmin} className="mt-5 space-y-3.5">
                  <div>
                    <label
                      htmlFor="setup-nama"
                      className="block text-xs font-bold text-[#173B56] mb-1"
                    >
                      Nama Lengkap Petugas
                    </label>
                    <input
                      id="setup-nama"
                      type="text"
                      value={setupNama}
                      onChange={(e) => setSetupNama(e.target.value)}
                      placeholder="Contoh: Budi Santoso, S.T."
                      className="w-full h-10 px-3.5 rounded-xl border border-[#DCE6F0] bg-[#FAFBFD] text-sm text-[#0B2948] focus:bg-white focus:outline-none focus:border-[#087BC1]"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="setup-jabatan"
                        className="block text-xs font-bold text-[#173B56] mb-1"
                      >
                        Jabatan
                      </label>
                      <input
                        id="setup-jabatan"
                        type="text"
                        value={setupJabatan}
                        onChange={(e) => setSetupJabatan(e.target.value)}
                        className="w-full h-10 px-3.5 rounded-xl border border-[#DCE6F0] bg-[#FAFBFD] text-sm text-[#0B2948] focus:bg-white focus:outline-none focus:border-[#087BC1]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="setup-nip"
                        className="block text-xs font-bold text-[#173B56] mb-1"
                      >
                        NIP (Opsional)
                      </label>
                      <input
                        id="setup-nip"
                        type="text"
                        value={setupNip}
                        onChange={(e) => setSetupNip(e.target.value)}
                        placeholder="1985..."
                        className="w-full h-10 px-3.5 rounded-xl border border-[#DCE6F0] bg-[#FAFBFD] text-sm text-[#0B2948] focus:bg-white focus:outline-none focus:border-[#087BC1]"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="setup-username"
                      className="block text-xs font-bold text-[#173B56] mb-1"
                    >
                      Username Admin
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      value={setupUsername}
                      onChange={(e) => setSetupUsername(e.target.value)}
                      className="w-full h-10 px-3.5 rounded-xl border border-[#DCE6F0] bg-[#FAFBFD] text-sm text-[#0B2948] focus:bg-white focus:outline-none focus:border-[#087BC1]"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="setup-password"
                        className="block text-xs font-bold text-[#173B56] mb-1"
                      >
                        Kata Sandi (Min. 8)
                      </label>
                      <input
                        id="setup-password"
                        type="password"
                        value={setupPassword}
                        onChange={(e) => setSetupPassword(e.target.value)}
                        className="w-full h-10 px-3.5 rounded-xl border border-[#DCE6F0] bg-[#FAFBFD] text-sm text-[#0B2948] focus:bg-white focus:outline-none focus:border-[#087BC1]"
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="setup-confirm"
                        className="block text-xs font-bold text-[#173B56] mb-1"
                      >
                        Ulangi Sandi
                      </label>
                      <input
                        id="setup-confirm"
                        type="password"
                        value={setupConfirm}
                        onChange={(e) => setSetupConfirm(e.target.value)}
                        className="w-full h-10 px-3.5 rounded-xl border border-[#DCE6F0] bg-[#FAFBFD] text-sm text-[#0B2948] focus:bg-white focus:outline-none focus:border-[#087BC1]"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 rounded-xl font-semibold text-sm text-white flex items-center justify-center gap-2 shadow-md cursor-pointer"
                    style={{
                      background:
                        'linear-gradient(90deg, #0B2948 0%, #087BC1 60%, #16A4D8 100%)',
                    }}
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Simpan & Masuk Sebagai Super Admin</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setSetupMode(false);
                    }}
                    className="w-full text-center text-xs font-semibold text-[#577490] hover:text-[#087BC1] py-1 cursor-pointer"
                  >
                    Kembali ke halaman masuk
                  </button>
                </form>
              </>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-[#6A86A0]">
            © 2026 {branding.app_name || 'SILOKA'} · {branding.instansi || 'Dinas Perhubungan Kota Pematangsiantar'}
          </p>
        </div>
      </section>
    </main>
  );
};
