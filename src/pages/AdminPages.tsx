import React, { useMemo, useState } from 'react';
import { IconDownload, IconPlus } from '../components/Icons';
import { AppModal, PageSkeleton } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import { CACHE, apiCall } from '../services/api';
import type {
  BootstrapData,
  LaporanRow,
  LogAktivitasItem,
  PerpindahanItem,
  SimpeqUser,
  UserAccountItem,
  UserRole,
} from '../types/simpeq';
import { exportMatrixToCsv, toYearMonth } from '../utils/format';

/* ==========================================================================
   MASTER PENGGUNA (ADMIN ONLY)
   ========================================================================== */
export const UsersPage: React.FC<{
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
}> = ({ onToast, onAlert }) => {
  const { data, loading, error, refetch } = useSwrQuery<{ ok: boolean; data: UserAccountItem[] }>(
    'getUsers',
    {},
    { freshMs: 30000 }
  );

  const list = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);
  const [modal, setModal] = useState<{
    idUser: string;
    username: string;
    namaUser: string;
    role: UserRole;
    idPengampu: string;
    status: string;
    newPass: string;
    saving: boolean;
  } | null>(null);

  if (loading && !data) return <PageSkeleton />;
  if (error && !data) {
    return (
      <div className="panel">
        <div className="panel-body" style={{ color: 'var(--danger)' }}>
          {error}
        </div>
      </div>
    );
  }

  const openModalFor = (u: UserAccountItem | null) => {
    setModal({
      idUser: u?.ID_USER || '',
      username: u?.USERNAME || '',
      namaUser: u?.NAMA_USER || '',
      role: u?.ROLE || 'WALI_KELAS',
      idPengampu: u?.ID_PENGAMPU || '',
      status: u?.STATUS || 'Aktif',
      newPass: '',
      saving: false,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setModal((prev) => (prev ? { ...prev, saving: true } : null));
    try {
      await apiCall('saveUser', {
        ID_USER: modal.idUser,
        USERNAME: modal.username,
        NAMA_USER: modal.namaUser,
        ROLE: modal.role,
        ID_PENGAMPU: modal.idPengampu,
        STATUS_AKTIF: modal.status,
        NEW_PASSWORD: modal.newPass,
      });
      CACHE.invalidatePrefixes(['getUsers_', 'getBootstrap_', 'getDashboard_']);
      setModal(null);
      onToast('Data pengguna berhasil disimpan.');
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menyimpan Pengguna');
      setModal((prev) => (prev ? { ...prev, saving: false } : null));
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Manajemen Pengguna &amp; Hak Akses ({list.length})</h1>
          <p>
            Atur akun Kepala Sekolah dan Wali Kelas. Password awal minimal 6 karakter wajib
            ditetapkan saat membuat user baru.
          </p>
        </div>
        <div className="toolbar">
          <button type="button" className="btn btn-primary" onClick={() => openModalFor(null)}>
            <IconPlus />
            <span>Tambah User</span>
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Daftar Akun Pengguna</div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Nama Lengkap</th>
                <th>Role</th>
                <th>Kode Pengampu</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.ID_USER}>
                  <td>
                    <strong className="mono">{u.USERNAME}</strong>
                  </td>
                  <td>{u.NAMA_USER}</td>
                  <td>
                    <span className="role-tag">{u.ROLE}</span>
                  </td>
                  <td>
                    <span className="mono">{u.ID_PENGAMPU || '-'}</span>
                  </td>
                  <td>
                    <span className={`badge ${u.STATUS === 'Aktif' ? 'badge-success' : 'badge-danger'}`}>
                      {u.STATUS}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openModalFor(u)}
                    >
                      Edit / Reset Password
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <AppModal
        open={Boolean(modal)}
        title={modal?.idUser ? `Edit User: ${modal.username}` : 'Tambah User Baru'}
        onClose={() => setModal(null)}
      >
        {modal && (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label>Username</label>
              <input
                className="form-control"
                value={modal.username}
                onChange={(e) => setModal({ ...modal, username: e.target.value })}
                pattern="[a-zA-Z0-9._-]{3,32}"
                title="3-32 karakter huruf, angka, titik, garis bawah, atau strip"
                required
              />
            </div>
            <div className="form-group">
              <label>Nama Lengkap</label>
              <input
                className="form-control"
                value={modal.namaUser}
                onChange={(e) => setModal({ ...modal, namaUser: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Role</label>
              <select
                className="form-control"
                value={modal.role}
                onChange={(e) => setModal({ ...modal, role: e.target.value as UserRole })}
              >
                <option value="WALI_KELAS">WALI_KELAS</option>
                <option value="KEPALA_SEKOLAH">KEPALA_SEKOLAH</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>
            <div className="form-group">
              <label>ID Pengampu (khusus Wali Kelas, misal WALI-01)</label>
              <input
                className="form-control"
                value={modal.idPengampu}
                onChange={(e) => setModal({ ...modal, idPengampu: e.target.value })}
                placeholder="Contoh: WALI-01"
              />
            </div>
            <div className="form-group">
              <label>Status</label>
              <select
                className="form-control"
                value={modal.status}
                onChange={(e) => setModal({ ...modal, status: e.target.value })}
              >
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>
            <div className="form-group">
              <label>
                {modal.idUser
                  ? 'Reset Password Baru (kosongkan jika tidak diubah)'
                  : 'Password Awal (min. 6 karakter)'}
              </label>
              <input
                type="password"
                className="form-control"
                minLength={6}
                required={!modal.idUser}
                autoComplete="new-password"
                value={modal.newPass}
                onChange={(e) => setModal({ ...modal, newPass: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={modal.saving}>
              {modal.saving ? 'Menyimpan...' : 'Simpan User'}
            </button>
          </form>
        )}
      </AppModal>
    </>
  );
};

/* ==========================================================================
   PENGATURAN SISTEM (ADMIN ONLY)
   ========================================================================== */
export const PengaturanPage: React.FC<{
  bootstrap: BootstrapData;
  onSettingsUpdated: (settings: Record<string, string>) => void;
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
}> = ({ bootstrap, onSettingsUpdated, onToast, onAlert }) => {
  const s = bootstrap.settings || {};
  const [activePeriod, setActivePeriod] = useState(toYearMonth(s.ACTIVE_PERIOD || new Date()));
  const [attScore, setAttScore] = useState(s.ATTENTION_MAX_SCORE || '2');
  const [attWeeks, setAttWeeks] = useState(s.ATTENTION_MIN_WEEKS || '2');
  const [maxPage, setMaxPage] = useState(s.TILAWATI_MAX_PAGE || '44');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const settings = {
      ACTIVE_PERIOD: activePeriod,
      ATTENTION_MAX_SCORE: attScore,
      ATTENTION_MIN_WEEKS: attWeeks,
      TILAWATI_MAX_PAGE: maxPage,
    };
    try {
      await apiCall('savePengaturan', { settings });
      CACHE.invalidatePrefixes([
        'getBootstrap_',
        'getDashboard_',
        'getMasterSantri_',
        'getSetoranMingguan_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getMasterTarget_',
        'getLaporanAkhirBulan_',
      ]);
      onSettingsUpdated(settings);
      onToast('Pengaturan sistem berhasil diperbarui.');
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menyimpan Pengaturan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pengaturan Parameter Sistem</h1>
          <p>Konfigurasi parameter aturan pembelajaran dan periode aktif pelaporan SIMPEQ.</p>
        </div>
      </div>

      <div className="panel" style={{ maxWidth: 640 }}>
        <div className="panel-header">
          <div className="panel-title">Parameter Operasional</div>
        </div>
        <div className="panel-body">
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="cfgPeriod">Periode Aktif Pelaporan (YYYY-MM)</label>
              <input
                type="month"
                id="cfgPeriod"
                className="form-control"
                value={activePeriod}
                onChange={(e) => setActivePeriod(toYearMonth(e.target.value))}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="cfgAttScore">Ambang Nilai Perhatian Khusus (1–4)</label>
              <input
                type="number"
                id="cfgAttScore"
                className="form-control"
                min={1}
                max={4}
                value={attScore}
                onChange={(e) => setAttScore(e.target.value)}
                required
              />
              <span className="form-hint">
                Santri dengan nilai di bawah atau sama dengan ambang ini ditandai Perhatian Khusus.
              </span>
            </div>
            <div className="form-group">
              <label htmlFor="cfgAttWeeks">Jumlah Minggu Berturut-turut untuk Penanda Otomatis</label>
              <input
                type="number"
                id="cfgAttWeeks"
                className="form-control"
                min={1}
                max={10}
                value={attWeeks}
                onChange={(e) => setAttWeeks(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="cfgMaxPage">Halaman Maksimal Tilawati</label>
              <input
                type="number"
                id="cfgMaxPage"
                className="form-control"
                min={1}
                max={200}
                value={maxPage}
                onChange={(e) => setMaxPage(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
};

/* ==========================================================================
   LAPORAN AKHIR BULAN / PERKEMBANGAN
   ========================================================================== */
export const LaporanPage: React.FC<{ user: SimpeqUser; bootstrap: BootstrapData }> = ({
  user,
  bootstrap,
}) => {
  const [periode, setPeriode] = useState(() =>
    toYearMonth(bootstrap.settings?.ACTIVE_PERIOD || new Date())
  );

  const { data, loading, error } = useSwrQuery<{
    ok: boolean;
    data?: LaporanRow[];
    rows?: LaporanRow[];
  }>('getLaporanAkhirBulan', { periode }, { freshMs: 15000 });

  const rows = useMemo(
    () => (Array.isArray(data?.data) ? data.data : Array.isArray(data?.rows) ? data.rows : []),
    [data]
  );

  if (loading && !data) return <PageSkeleton />;
  if (error && !data) {
    return (
      <div className="panel">
        <div className="panel-body" style={{ color: 'var(--danger)' }}>
          {error}
        </div>
      </div>
    );
  }

  const isWaliLaporan = user.role === 'WALI_KELAS';
  const judulLaporan = isWaliLaporan
    ? `Laporan Perkembangan Santri \u2014 ${periode}`
    : `Laporan Akhir Bulan \u2014 ${periode}`;
  const namaFileCsv = isWaliLaporan
    ? `Laporan_Perkembangan_Santri_${periode}.csv`
    : `Laporan_SIMPEQ_${periode}.csv`;

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Nama Santri',
      'Pendidikan',
      'Jilid',
      'Wali Kelas',
      'Hari Efektif',
      'Rata-rata',
      'Rekomendasi Wali',
      'Keputusan KS',
      'Catatan KS',
    ];
    const matrix = rows.map((r) => [
      r.ID_SANTRI || '-',
      r.NAMA_SANTRI || '-',
      r.PENDIDIKAN_FORMAL || '-',
      r.KELAS_JILID || '-',
      r.NAMA_PENGAMPU || '-',
      `${Number(r.MASA_BELAJAR_EFEKTIF ?? 0)} / ${Number(r.TARGET_HARI_EFEKTIF ?? 0)}`,
      r.RATA_RATA_NILAI || '-',
      r.REKOMENDASI_WALI || r.KETERCAPAIAN || '-',
      r.KEPUTUSAN_KS || '-',
      r.CATATAN_KS || '-',
    ]);
    exportMatrixToCsv(headers, matrix, namaFileCsv);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{judulLaporan}</h1>
          <p>Rekap perkembangan belajar, nilai rata-rata, dan keputusan Kepala Sekolah.</p>
        </div>
        <div className="filters">
          <input
            type="month"
            className="filter-select"
            value={periode}
            onChange={(e) => setPeriode(toYearMonth(e.target.value))}
          />
          <button type="button" className="btn btn-primary" onClick={handleExportCsv}>
            <IconDownload />
            <span>Unduh CSV</span>
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Tabel Rekap Laporan ({rows.length})</div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Nama Santri</th>
                <th>Pendidikan</th>
                <th>Jilid</th>
                <th>Wali Kelas</th>
                <th>Hari Efektif</th>
                <th>Rata-rata</th>
                <th>Rekomendasi Wali</th>
                <th>Keputusan KS</th>
                <th>Catatan KS</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((r) => (
                  <tr key={r.ID_SANTRI}>
                    <td>
                      <span className="mono">{r.ID_SANTRI || '-'}</span>
                    </td>
                    <td>
                      <strong>{r.NAMA_SANTRI || '-'}</strong>
                    </td>
                    <td>{r.PENDIDIKAN_FORMAL || '-'}</td>
                    <td>
                      <strong>{r.KELAS_JILID || '-'}</strong>
                    </td>
                    <td>{r.NAMA_PENGAMPU || '-'}</td>
                    <td>
                      {Number(r.MASA_BELAJAR_EFEKTIF ?? 0)} / {Number(r.TARGET_HARI_EFEKTIF ?? 0)}
                    </td>
                    <td>
                      <strong>{r.RATA_RATA_NILAI || '-'}</strong>
                    </td>
                    <td>{r.REKOMENDASI_WALI || r.KETERCAPAIAN || '-'}</td>
                    <td>{r.KEPUTUSAN_KS || '-'}</td>
                    <td>{r.CATATAN_KS || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Tidak ada data laporan untuk periode ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

/* ==========================================================================
   RIWAYAT PERPINDAHAN
   ========================================================================== */
export const RiwayatPindahPage: React.FC = () => {
  const { data, loading, error } = useSwrQuery<{ ok: boolean; data: PerpindahanItem[] }>(
    'getRiwayatPerpindahan',
    {},
    { freshMs: 30000 }
  );

  const rows = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);

  if (loading && !data) return <PageSkeleton />;
  if (error && !data) {
    return (
      <div className="panel">
        <div className="panel-body" style={{ color: 'var(--danger)' }}>
          {error}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Riwayat Perpindahan Jilid / Kelas ({rows.length})</h1>
          <p>Catatan histori kenaikan jilid/kelas serta perubahan wali kelas pengampu santri.</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Daftar Riwayat Perpindahan</div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Nama Santri</th>
                <th>Dari</th>
                <th>Ke</th>
                <th>Pengampu Sebelumnya</th>
                <th>Pengampu Baru</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((p, idx) => (
                  <tr key={p.ID_PERPINDAHAN || idx}>
                    <td>{String(p.TANGGAL_PERPINDAHAN).slice(0, 10)}</td>
                    <td>
                      <strong>{p.NAMA_SANTRI}</strong>
                    </td>
                    <td>{p.JILID_SEBELUMNYA}</td>
                    <td>
                      <span className="badge badge-success">{p.JILID_TUJUAN}</span>
                    </td>
                    <td>{p.PENGAMPU_SEBELUMNYA}</td>
                    <td>
                      <strong>{p.NAMA_PENGAMPU_SELANJUTNYA}</strong>
                    </td>
                    <td>{p.CATATAN_PERPINDAHAN || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Belum ada riwayat perpindahan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

/* ==========================================================================
   LOG AKTIVITAS SISTEM (ADMIN & KEPALA SEKOLAH)
   ========================================================================== */
export const LogPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [draftFilter, setDraftFilter] = useState({ keyword: '', role: '', aksi: '', modul: '' });
  const [appliedFilter, setAppliedFilter] = useState({ keyword: '', role: '', aksi: '', modul: '' });

  const { data, loading, error } = useSwrQuery<{
    ok: boolean;
    data: LogAktivitasItem[];
    total: number;
    page: number;
    pages: number;
  }>(
    'getLogAktivitas',
    { page, pageSize: 50, filters: appliedFilter },
    { freshMs: 0 }
  );

  if (loading && !data) return <PageSkeleton />;
  if (error && !data) {
    return (
      <div className="panel">
        <div className="panel-body" style={{ color: 'var(--danger)' }}>
          {error}
        </div>
      </div>
    );
  }

  const rows = Array.isArray(data?.data) ? data.data : [];
  const total = Number(data?.total || rows.length);
  const curPage = Number(data?.page || page);
  const pages = Math.max(1, Number(data?.pages || 1));
  const hasFilter = Boolean(
    appliedFilter.keyword || appliedFilter.role || appliedFilter.aksi || appliedFilter.modul
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Log Audit Aktivitas Sistem</h1>
          <p>
            Halaman {curPage} dari {pages} · Total {total} catatan aktivitas pengguna.
          </p>
        </div>
        <div className="toolbar">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={curPage <= 1}
            onClick={() => setPage(Math.max(1, curPage - 1))}
          >
            Sebelumnya
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={curPage >= pages}
            onClick={() => setPage(Math.min(pages, curPage + 1))}
          >
            Berikutnya
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))',
              gap: 8,
              width: '100%',
            }}
          >
            <input
              type="search"
              className="form-control"
              placeholder="Cari pengguna / keterangan..."
              value={draftFilter.keyword}
              onChange={(e) => setDraftFilter({ ...draftFilter, keyword: e.target.value })}
            />
            <select
              className="form-control"
              value={draftFilter.role}
              onChange={(e) => setDraftFilter({ ...draftFilter, role: e.target.value })}
            >
              <option value="">Semua Role</option>
              <option value="ADMIN">ADMIN</option>
              <option value="KEPALA_SEKOLAH">KEPALA_SEKOLAH</option>
              <option value="WALI_KELAS">WALI_KELAS</option>
            </select>
            <input
              type="text"
              className="form-control"
              placeholder="Filter Aksi..."
              value={draftFilter.aksi}
              onChange={(e) => setDraftFilter({ ...draftFilter, aksi: e.target.value })}
            />
            <input
              type="text"
              className="form-control"
              placeholder="Filter Modul..."
              value={draftFilter.modul}
              onChange={(e) => setDraftFilter({ ...draftFilter, modul: e.target.value })}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setPage(1);
                  setAppliedFilter({
                    keyword: draftFilter.keyword.trim(),
                    role: draftFilter.role.trim(),
                    aksi: draftFilter.aksi.trim(),
                    modul: draftFilter.modul.trim(),
                  });
                }}
              >
                Terapkan
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={!hasFilter}
                onClick={() => {
                  const empty = { keyword: '', role: '', aksi: '', modul: '' };
                  setDraftFilter(empty);
                  setAppliedFilter(empty);
                  setPage(1);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Waktu</th>
                <th>User</th>
                <th>Role</th>
                <th>Aksi</th>
                <th>Modul</th>
                <th>Keterangan</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((l, idx) => (
                  <tr key={l.ID_LOG || idx}>
                    <td style={{ whiteSpace: 'nowrap' }} className="mono">
                      {String(l.TANGGAL || '').replace('T', ' ').slice(0, 19)}
                    </td>
                    <td>
                      <strong className="mono">{l.USERNAME || '-'}</strong>
                    </td>
                    <td>
                      <span className="role-tag">{l.ROLE || '-'}</span>
                    </td>
                    <td>
                      <span className="badge badge-info">{l.AKSI || '-'}</span>
                    </td>
                    <td>{l.MODUL || '-'}</td>
                    <td>{l.KETERANGAN || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    {hasFilter
                      ? 'Tidak ada catatan log yang sesuai filter.'
                      : 'Belum ada log aktivitas.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};
