/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { LoginView } from './components/LoginView';
import { AppModal, PageSkeleton, SystemDialog, type DialogState } from './components/UiFeedback';
import {
  CACHE,
  CACHE_TTL,
  apiCall,
  makeCacheKey,
  scrubLegacyBrowserStorage,
  setGlobalLoadingListener,
  setSessionToken,
  setUnauthorizedHandler,
} from './services/api';
import type { BootstrapData, PageId, SimpeqUser } from './types/simpeq';
import { decodeEntities } from './utils/format';

const DashboardPage = React.lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SantriPage = React.lazy(() =>
  import('./pages/SantriPage').then((m) => ({ default: m.SantriPage }))
);
const MonitoringPage = React.lazy(() =>
  import('./pages/MonitoringPage').then((m) => ({ default: m.MonitoringPage }))
);
const EvaluasiPage = React.lazy(() =>
  import('./pages/EvaluasiPage').then((m) => ({ default: m.EvaluasiPage }))
);
const RekapEvaluasiPage = React.lazy(() =>
  import('./pages/RekapEvaluasiPage').then((m) => ({ default: m.RekapEvaluasiPage }))
);
const ReviewKSPage = React.lazy(() =>
  import('./pages/ReviewKSPage').then((m) => ({ default: m.ReviewKSPage }))
);
const PerpindahanPage = React.lazy(() =>
  import('./pages/PerpindahanPage').then((m) => ({ default: m.PerpindahanPage }))
);
const TargetPage = React.lazy(() =>
  import('./pages/TargetPage').then((m) => ({ default: m.TargetPage }))
);
const KalenderPage = React.lazy(() =>
  import('./pages/KalenderPage').then((m) => ({ default: m.KalenderPage }))
);
const UsersPage = React.lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.UsersPage }))
);
const PengaturanPage = React.lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.PengaturanPage }))
);
const LaporanPage = React.lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.LaporanPage }))
);
const RiwayatPindahPage = React.lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.RiwayatPindahPage }))
);
const LogPage = React.lazy(() =>
  import('./pages/AdminPages').then((m) => ({ default: m.LogPage }))
);

export default function App() {
  const [user, setUser] = useState<SimpeqUser | null>(null);
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [loginError, setLoginError] = useState<string>('');
  const [globalLoading, setGlobalLoading] = useState(false);
  const [defaultPassBannerDismissed, setDefaultPassBannerDismissed] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Toast
  const [toast, setToast] = useState<{ visible: boolean; message: string; isError: boolean }>({
    visible: false,
    message: '',
    isError: false,
  });
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, isError = false) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ visible: true, message: decodeEntities(msg), isError });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 3600);
  }, []);

  // System Alert/Confirm dialog
  const [dialogState, setDialogState] = useState<DialogState>({
    open: false,
    title: '',
    message: '',
    isConfirm: false,
  });

  const showAlert = useCallback((message: string, title = 'Informasi'): Promise<void> => {
    return new Promise((resolve) => {
      setDialogState({
        open: true,
        title,
        message: decodeEntities(message),
        isConfirm: false,
        resolve: () => resolve(),
      });
    });
  }, []);

  const showConfirm = useCallback((message: string, title = 'Konfirmasi'): Promise<boolean> => {
    return new Promise((resolve) => {
      setDialogState({
        open: true,
        title,
        message: decodeEntities(message),
        isConfirm: true,
        resolve,
      });
    });
  }, []);

  const handleCloseDialog = (result: boolean) => {
    const resolver = dialogState.resolve;
    setDialogState((prev) => ({ ...prev, open: false, resolve: undefined }));
    if (resolver) resolver(result);
  };

  // Password modal
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwOld, setPwOld] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    scrubLegacyBrowserStorage();
    setGlobalLoadingListener((flag) => setGlobalLoading(flag));
    setUnauthorizedHandler((msg) => {
      setUser(null);
      setBootstrap(null);
      setActivePage('dashboard');
      setLoginError(msg);
    });
  }, []);

  const handleLoginSuccess = async ({
    user: loggedUser,
    bootstrap: bootData,
  }: {
    user: SimpeqUser;
    bootstrap?: BootstrapData;
  }) => {
    setLoginError('');
    setDefaultPassBannerDismissed(false);
    setUser(loggedUser);
    if (bootData && bootData.user) {
      setBootstrap(bootData);
      setActivePage('dashboard');
      return;
    }
    try {
      const freshBoot = await apiCall<BootstrapData>('getBootstrap');
      setBootstrap(freshBoot);
      setUser(freshBoot.user);
      setActivePage('dashboard');
    } catch (err) {
      setSessionToken('');
      setUser(null);
      setBootstrap(null);
      setLoginError(err instanceof Error ? err.message : 'Gagal memuat data aplikasi.');
    }
  };

  const handleNavigate = useCallback(
    (pageId: PageId) => {
      if (!user) return;
      const role = user.role;
      let target = pageId;

      if (target === 'monitoring_bulanan' && role !== 'WALI_KELAS') {
        target = 'dashboard';
        showToast('Rekap Evaluasi Bulanan hanya dapat diakses oleh Wali Kelas.');
      } else if (target === 'evaluasi' && !['WALI_KELAS', 'KEPALA_SEKOLAH'].includes(role)) {
        target = 'dashboard';
        showToast('Evaluasi Bulanan hanya dapat diakses Wali Kelas dan Kepala Sekolah.');
      } else if (target === 'monitoring' && role !== 'WALI_KELAS') {
        target = 'dashboard';
        showToast('Input Capaian Mingguan hanya dapat diakses oleh Wali Kelas.');
      } else if (['review', 'perpindahan'].includes(target) && role !== 'KEPALA_SEKOLAH') {
        target = 'dashboard';
        showToast('Menu ini hanya dapat diakses oleh Kepala Sekolah.');
      } else if (['users', 'pengaturan'].includes(target) && role !== 'ADMIN') {
        target = 'dashboard';
        showToast('Menu ini hanya dapat diakses oleh Admin.');
      } else if (target === 'log' && !['ADMIN', 'KEPALA_SEKOLAH'].includes(role)) {
        target = 'dashboard';
        showToast('Log Aktivitas hanya dapat diakses Admin dan Kepala Sekolah.');
      }

      setActivePage(target);
    },
    [user, showToast]
  );

  const handleRefresh = async () => {
    CACHE.clear();
    try {
      const boot = await apiCall<BootstrapData>('getBootstrap', {}, true);
      CACHE.set(makeCacheKey('getBootstrap', {}), boot, CACHE_TTL.getBootstrap);
      setBootstrap(boot);
      setUser(boot.user);
      setRefreshNonce((n) => n + 1);
      showToast('Data berhasil diperbarui.');
    } catch (err) {
      showToast(`Gagal memuat ulang: ${err instanceof Error ? err.message : String(err)}`, true);
    }
  };

  const handleLogout = async () => {
    try {
      await apiCall('logout', {}, true);
    } catch {
      // Ignore network errors on logout
    }
    setSessionToken('');
    CACHE.clear();
    setUser(null);
    setBootstrap(null);
    setActivePage('dashboard');
    setLoginError('');
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    try {
      const res = await apiCall<{ ok: boolean; token?: string; user?: SimpeqUser }>('changePassword', {
        oldPassword: pwOld,
        newPassword: pwNew,
      });
      if (res.token) setSessionToken(res.token);
      if (res.user) {
        setUser(res.user);
        setBootstrap((prev) => (prev ? { ...prev, user: res.user! } : prev));
        setDefaultPassBannerDismissed(true);
      }
      CACHE.clear();
      setPwOld('');
      setPwNew('');
      setPwModalOpen(false);
      showToast('Password berhasil diubah.');
    } catch (err) {
      await showAlert(err instanceof Error ? err.message : String(err), 'Gagal Mengubah Password');
    } finally {
      setPwSaving(false);
    }
  };

  const renderActivePage = () => {
    if (!user || !bootstrap) return <PageSkeleton />;
    const key = `${activePage}-${refreshNonce}`;

    switch (activePage) {
      case 'dashboard':
        return <DashboardPage key={key} />;
      case 'santri':
        return (
          <SantriPage
            key={key}
            user={user}
            bootstrap={bootstrap}
            onToast={showToast}
            onAlert={showAlert}
            onConfirm={showConfirm}
          />
        );
      case 'monitoring':
        return (
          <MonitoringPage
            key={key}
            bootstrap={bootstrap}
            onToast={showToast}
            onAlert={showAlert}
          />
        );
      case 'evaluasi':
        return (
          <EvaluasiPage
            key={key}
            user={user}
            bootstrap={bootstrap}
            onToast={showToast}
            onAlert={showAlert}
            onConfirm={showConfirm}
          />
        );
      case 'monitoring_bulanan':
        return <RekapEvaluasiPage key={key} user={user} bootstrap={bootstrap} />;
      case 'review':
        return (
          <ReviewKSPage
            key={key}
            bootstrap={bootstrap}
            onToast={showToast}
            onAlert={showAlert}
          />
        );
      case 'perpindahan':
        return (
          <PerpindahanPage
            key={key}
            bootstrap={bootstrap}
            onToast={showToast}
            onAlert={showAlert}
            onConfirm={showConfirm}
          />
        );
      case 'target':
        return (
          <TargetPage
            key={key}
            user={user}
            bootstrap={bootstrap}
            onToast={showToast}
            onAlert={showAlert}
          />
        );
      case 'kalender':
        return (
          <KalenderPage
            key={key}
            user={user}
            bootstrap={bootstrap}
            onToast={showToast}
            onAlert={showAlert}
            onConfirm={showConfirm}
          />
        );
      case 'users':
        return <UsersPage key={key} onToast={showToast} onAlert={showAlert} />;
      case 'pengaturan':
        return (
          <PengaturanPage
            key={key}
            bootstrap={bootstrap}
            onSettingsUpdated={(updated) =>
              setBootstrap((prev) =>
                prev ? { ...prev, settings: { ...prev.settings, ...updated } } : prev
              )
            }
            onToast={showToast}
            onAlert={showAlert}
          />
        );
      case 'laporan':
        return <LaporanPage key={key} user={user} bootstrap={bootstrap} />;
      case 'riwayat_pindah':
        return <RiwayatPindahPage key={key} />;
      case 'log':
        return <LogPage key={key} />;
      default:
        return <DashboardPage key={key} />;
    }
  };

  return (
    <div className="simpeq-root" id="app">
      {globalLoading && <div className="loader-bar" />}
      {toast.visible && (
        <div
          className="toast"
          role="status"
          aria-live="polite"
          style={{ background: toast.isError ? 'var(--danger)' : 'var(--navy)' }}
        >
          {toast.message}
        </div>
      )}

      {!user || !bootstrap ? (
        <LoginView
          initialError={loginError}
          onLoginSuccess={handleLoginSuccess}
          onToast={showToast}
        />
      ) : (
        <AppShell
          user={user}
          activePage={activePage}
          onNavigate={handleNavigate}
          onOpenPasswordModal={() => setPwModalOpen(true)}
          onRefresh={handleRefresh}
          onLogout={handleLogout}
          showDefaultPassBanner={!defaultPassBannerDismissed && user.passwordDiubah === 'Tidak'}
          onDismissDefaultPassBanner={() => setDefaultPassBannerDismissed(true)}
        >
          <Suspense fallback={<PageSkeleton />}>{renderActivePage()}</Suspense>
        </AppShell>
      )}

      <AppModal
        open={pwModalOpen}
        title="Ubah Password Akun"
        onClose={() => {
          setPwModalOpen(false);
          setPwOld('');
          setPwNew('');
        }}
      >
        <form onSubmit={handlePasswordSubmit}>
          <div className="form-group">
            <label htmlFor="cpOld">Password Lama</label>
            <input
              type="password"
              id="cpOld"
              className="form-control"
              required
              autoComplete="current-password"
              value={pwOld}
              onChange={(e) => setPwOld(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="cpNew">Password Baru (min. 6 karakter)</label>
            <input
              type="password"
              id="cpNew"
              className="form-control"
              required
              minLength={6}
              autoComplete="new-password"
              value={pwNew}
              onChange={(e) => setPwNew(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={pwSaving}>
            {pwSaving ? 'Menyimpan...' : 'Simpan Password Baru'}
          </button>
        </form>
      </AppModal>

      <SystemDialog state={dialogState} onClose={handleCloseDialog} />
    </div>
  );
}
