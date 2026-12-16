import React, { useMemo, useState } from 'react';
import type { PageId, SimpeqUser } from '../types/simpeq';
import { decodeEntities } from '../utils/format';
import {
  IconAward,
  IconBookOpen,
  IconCalendar,
  IconChart,
  IconCheckSquare,
  IconClipboard,
  IconClose,
  IconDashboard,
  IconFileText,
  IconHistory,
  IconKey,
  IconLogout,
  IconMenu,
  IconRefresh,
  IconRepeat,
  IconShield,
  IconSliders,
  IconTarget,
  IconUsers,
} from './Icons';

interface NavMenuItem {
  id: PageId;
  label: string;
  icon: React.ReactNode;
}

interface NavGroup {
  section: string;
  items: NavMenuItem[];
}

export const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Dashboard',
  santri: 'Data Santri & Target',
  monitoring: 'Input Capaian Mingguan',
  evaluasi: 'Evaluasi Akhir Bulan',
  monitoring_bulanan: 'Rekap & Pengajuan Evaluasi',
  review: 'Antrean Review KS',
  perpindahan: 'Perpindahan Jilid / Kelas',
  target: 'Target Pembelajaran',
  kalender: 'Kalender Libur & KBM',
  users: 'Master Pengguna',
  pengaturan: 'Pengaturan Sistem',
  laporan: 'Laporan Akhir Bulan',
  riwayat_pindah: 'Riwayat Perpindahan',
  log: 'Log Aktivitas Sistem',
};

interface AppShellProps {
  user: SimpeqUser;
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onOpenPasswordModal: () => void;
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
  showDefaultPassBanner: boolean;
  onDismissDefaultPassBanner: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  user,
  activePage,
  onNavigate,
  onOpenPasswordModal,
  onRefresh,
  onLogout,
  showDefaultPassBanner,
  onDismissDefaultPassBanner,
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const namaClean = decodeEntities(user.namaUser || '');

  const navGroups = useMemo<NavGroup[]>(() => {
    const role = user.role;
    const groups: NavGroup[] = [
      {
        section: 'Menu Utama',
        items: [{ id: 'dashboard', label: 'Dashboard', icon: <IconDashboard /> }],
      },
    ];

    if (role === 'WALI_KELAS') {
      groups.push({
        section: 'Pembelajaran',
        items: [
          { id: 'santri', label: 'Santri Binaan', icon: <IconUsers /> },
          { id: 'monitoring', label: 'Input Capaian Mingguan', icon: <IconClipboard /> },
          { id: 'target', label: 'Target Pembelajaran', icon: <IconTarget /> },
          { id: 'kalender', label: 'Kalender Pembelajaran', icon: <IconCalendar /> },
        ],
      });
      groups.push({
        section: 'Evaluasi',
        items: [
          { id: 'evaluasi', label: 'Evaluasi Akhir Bulan', icon: <IconAward /> },
          { id: 'monitoring_bulanan', label: 'Rekap & Pengajuan Hasil', icon: <IconChart /> },
        ],
      });
    } else if (role === 'KEPALA_SEKOLAH') {
      groups.push({
        section: 'Monitoring & Supervisi',
        items: [
          { id: 'santri', label: 'Monitoring Santri', icon: <IconUsers /> },
          { id: 'evaluasi', label: 'Monitoring Evaluasi', icon: <IconAward /> },
          { id: 'target', label: 'Target Pembelajaran', icon: <IconTarget /> },
          { id: 'kalender', label: 'Kalender Libur', icon: <IconCalendar /> },
        ],
      });
      groups.push({
        section: 'Review & Persetujuan',
        items: [
          { id: 'review', label: 'Antrean Review KS', icon: <IconCheckSquare /> },
          { id: 'perpindahan', label: 'Perpindahan Santri', icon: <IconRepeat /> },
        ],
      });
    } else if (role === 'ADMIN') {
      groups.push({
        section: 'Pembelajaran',
        items: [
          { id: 'santri', label: 'Master Santri', icon: <IconUsers /> },
          { id: 'target', label: 'Target Pembelajaran', icon: <IconTarget /> },
          { id: 'kalender', label: 'Kalender Libur', icon: <IconCalendar /> },
        ],
      });
      groups.push({
        section: 'Administrasi Sistem',
        items: [
          { id: 'users', label: 'Master Pengguna', icon: <IconShield /> },
          { id: 'pengaturan', label: 'Pengaturan Sistem', icon: <IconSliders /> },
          { id: 'log', label: 'Log Aktivitas', icon: <IconHistory /> },
        ],
      });
    }

    groups.push({
      section: role === 'WALI_KELAS' ? 'Laporan' : 'Pelaporan',
      items: [
        {
          id: 'laporan',
          label: role === 'WALI_KELAS' ? 'Laporan Perkembangan' : 'Laporan Akhir Bulan',
          icon: <IconFileText />,
        },
        { id: 'riwayat_pindah', label: 'Riwayat Perpindahan', icon: <IconRepeat /> },
      ],
    });

    return groups;
  }, [user.role]);

  const handleNavClick = (page: PageId) => {
    setSidebarOpen(false);
    onNavigate(page);
  };

  const handleRefreshClick = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogoutClick = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop${sidebarOpen ? ' show' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />
      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`} aria-label="Navigasi Utama">
        <div className="sidebar-header">
          <div className="side-logo" aria-hidden="true">
            <IconBookOpen size={20} />
          </div>
          <div className="side-title">
            <strong>SIMPEQ PENILAIAN</strong>
            <span>{namaClean || 'TPQ Al-Hikmah Tegal'}</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Tutup Menu"
          >
            <IconClose />
          </button>
        </div>

        <div className="nav-list">
          {navGroups.map((grp) => (
            <React.Fragment key={grp.section}>
              <div className="nav-section">{grp.section}</div>
              {grp.items.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  className={`nav-item${activePage === it.id ? ' active' : ''}`}
                  onClick={() => handleNavClick(it.id)}
                >
                  <span className="nav-icon">{it.icon}</span>
                  <span>{it.label}</span>
                </button>
              ))}
            </React.Fragment>
          ))}

          <div className="nav-section">{user.role === 'ADMIN' ? 'Keamanan' : 'Akun'}</div>
          <button
            type="button"
            className="nav-item"
            onClick={() => {
              setSidebarOpen(false);
              onOpenPasswordModal();
            }}
          >
            <span className="nav-icon">
              <IconKey />
            </span>
            <span>Ubah Password</span>
          </button>
        </div>

        <div className="sidebar-footer">
          SIMPEQ Penilaian Santri TPQ
          <br />© TPQ Al-Hikmah Tegal
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-toggle"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Buka Menu"
            >
              <IconMenu />
            </button>
            <div className="topbar-crumb">
              <span className="root-crumb">SIMPEQ Penilaian</span>
              <span className="sep">/</span>
              <h2 className="page-title">{PAGE_TITLES[activePage] || 'SIMPEQ'}</h2>
            </div>
          </div>

          <div className="top-right">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleRefreshClick}
              disabled={refreshing}
              title="Muat ulang data terbaru dari server"
              aria-label="Muat ulang data"
            >
              {refreshing ? <span className="simpeq-btn-spinner" aria-hidden="true" /> : <IconRefresh />}
              <span>{refreshing ? 'Memuat...' : 'Muat Ulang'}</span>
            </button>
            <div className="user-pill">
              <div className="avatar">{(namaClean || 'U').slice(0, 1).toUpperCase()}</div>
              <div className="user-meta">
                <span className="user-name">{namaClean || '-'}</span>
                <span className="user-role">{user.role}</span>
              </div>
              <button
                type="button"
                className="logout-btn"
                onClick={handleLogoutClick}
                disabled={loggingOut}
              >
                {loggingOut ? <span className="simpeq-btn-spinner" aria-hidden="true" /> : <IconLogout />}
                <span>{loggingOut ? 'Keluar...' : 'Keluar'}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="content">
          {showDefaultPassBanner && (
            <div className="security-notice-banner">
              <span>
                <strong>Pengingat Keamanan:</strong> Akun Anda masih menggunakan password awal. Segera ganti
                demi keamanan akun.
              </span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={onOpenPasswordModal}>
                  Ubah Sekarang
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={onDismissDefaultPassBanner}>
                  Nanti
                </button>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
};
