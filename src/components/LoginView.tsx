import React, { useEffect, useState } from 'react';
import {
  CACHE,
  CACHE_TTL,
  apiCall,
  makeCacheKey,
  prewarmGasBackend,
  setSessionToken,
} from '../services/api';
import type { BootstrapData, DashboardResponse, SimpeqUser } from '../types/simpeq';
import { decodeEntities, toYearMonth } from '../utils/format';
import { IconBookOpen, IconEye, IconEyeOff } from './Icons';

interface LoginResponse {
  ok: boolean;
  token: string;
  user: SimpeqUser;
  bootstrap?: BootstrapData;
  dashboard?: DashboardResponse;
}

interface LoginViewProps {
  initialError?: string;
  onLoginSuccess: (payload: {
    user: SimpeqUser;
    bootstrap?: BootstrapData;
    dashboard?: DashboardResponse;
  }) => void;
  onToast: (msg: string, isError?: boolean) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  initialError = '',
  onLoginSuccess,
  onToast,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('Memverifikasi...');

  useEffect(() => {
    setErrorMsg(initialError);
  }, [initialError]);

  useEffect(() => {
    prewarmGasBackend();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    setBusyLabel('Memverifikasi...');

    const slowTimer = setTimeout(() => {
      setBusyLabel('Menghubungkan ke server...');
    }, 4000);

    try {
      const res = await apiCall<LoginResponse>('login', {
        username: username.trim(),
        password,
      });
      setSessionToken(res.token);
      CACHE.clear();
      setPassword('');

      if (res.bootstrap && res.bootstrap.user) {
        CACHE.set(makeCacheKey('getBootstrap', {}), res.bootstrap, CACHE_TTL.getBootstrap);
        if (res.dashboard && res.dashboard.ok) {
          const dashPeriode = toYearMonth(res.dashboard.periode || '');
          CACHE.set(
            makeCacheKey('getDashboard', { periode: dashPeriode }),
            res.dashboard,
            CACHE_TTL.getDashboard
          );
        }
      }

      onLoginSuccess({
        user: res.user,
        bootstrap: res.bootstrap,
        dashboard: res.dashboard,
      });
      onToast(`Selamat datang, ${decodeEntities(res.user.namaUser)}`);
    } catch (err) {
      setErrorMsg(decodeEntities(err instanceof Error ? err.message : 'Login gagal.'));
    } finally {
      clearTimeout(slowTimer);
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <div className="login-layout">
        <section className="login-hero">
          <div className="login-hero-pattern" />
          <div className="login-hero-arc" />
          <div className="login-hero-content">
            <div className="login-brand-lockup">
              <div className="login-brand-icon" aria-hidden="true">
                <IconBookOpen size={24} />
              </div>
              <div>
                <strong>TPQ AL-HIKMAH TEGAL</strong>
                <span>SIMPEQ PENILAIAN SANTRI TPQ</span>
              </div>
            </div>
            <div className="login-eyebrow">Portal Penilaian &amp; Monitoring Terpadu</div>
            <h2>Bersama Al-Qur&apos;an, Kita Bangun Masa Depan.</h2>
            <p>
              Pengelolaan master santri, capaian prestasi mingguan, evaluasi akhir bulan, serta
              persetujuan kenaikan jilid secara cepat dan terstruktur.
            </p>
          </div>
          <div className="login-hero-foot">
            <span>Capaian Mingguan</span>
            <span>Evaluasi Bulanan</span>
            <span>Review Kepala Sekolah</span>
          </div>
        </section>

        <section className="login-form-side">
          <div className="login-card">
            <div className="brand-mark" aria-hidden="true">
              <IconBookOpen size={22} />
            </div>
            <h1>Selamat Datang</h1>
            <p className="lead">
              Masuk ke SIMPEQ PENILAIAN SANTRI TPQ untuk melanjutkan monitoring dan evaluasi
              pembelajaran TPQ Al-Hikmah Tegal.
            </p>

            {errorMsg && (
              <div className="login-error-box" role="alert">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label htmlFor="loginUser">Username</label>
                <input
                  type="text"
                  id="loginUser"
                  className="form-control"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Masukkan username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="loginPass">Password</label>
                <div className="login-password-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="loginPass"
                    className="form-control"
                    autoComplete="current-password"
                    placeholder="Masukkan password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="login-password-toggle"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    title="Tampilkan atau sembunyikan password"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <IconEyeOff /> : <IconEye />}
                  </button>
                </div>
              </div>
              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? (
                  <>
                    <span className="simpeq-btn-spinner" aria-hidden="true" />
                    <span>{busyLabel}</span>
                  </>
                ) : (
                  'Masuk ke Aplikasi'
                )}
              </button>
            </form>

            <div className="login-card-foot">
              @ SIMPEQ PENILAIAN
              <br />
              Sistem Informasi &amp; Monitoring Pembelajaran Al-Qur&apos;an
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
