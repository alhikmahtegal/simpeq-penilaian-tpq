import React, { useMemo, useState } from 'react';
import { IconPlus } from '../components/Icons';
import { AppModal, PageSkeleton } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import { CACHE, apiCall } from '../services/api';
import type { BootstrapData, LiburItem, SimpeqUser } from '../types/simpeq';

interface KalenderPageProps {
  user: SimpeqUser;
  bootstrap: BootstrapData;
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
  onConfirm: (msg: string, title?: string) => Promise<boolean>;
}

export const KalenderPage: React.FC<KalenderPageProps> = ({
  user,
  bootstrap,
  onToast,
  onAlert,
  onConfirm,
}) => {
  const canEdit = user.role === 'KEPALA_SEKOLAH' || user.role === 'ADMIN';
  const jenisOpts = useMemo(
    () => (bootstrap.referensi || []).filter((r) => r.KATEGORI === 'JENIS_LIBUR'),
    [bootstrap.referensi]
  );

  const { data, loading, error, refetch } = useSwrQuery<{ ok: boolean; data: LiburItem[] }>(
    'getKalenderLibur',
    {},
    { freshMs: 60000 }
  );

  const list = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);
  const [newTgl, setNewTgl] = useState('');
  const [newNama, setNewNama] = useState('');
  const [newJenis, setNewJenis] = useState(() => jenisOpts[0]?.NILAI || 'Libur lembaga');
  const [adding, setAdding] = useState(false);

  const [editModal, setEditModal] = useState<{
    idLibur: string;
    tgl: string;
    nama: string;
    jenis: string;
    ket: string;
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

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      await apiCall('saveKalenderLibur', {
        TANGGAL: newTgl,
        NAMA_LIBUR: newNama,
        JENIS_LIBUR: newJenis,
        KETERANGAN: newNama,
      });
      CACHE.invalidatePrefixes([
        'getKalenderLibur_',
        'getMasterSantri_',
        'getDashboard_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
      ]);
      setNewTgl('');
      setNewNama('');
      onToast('Tanggal libur ditambahkan.');
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menambahkan Libur');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (idLibur: string) => {
    const ok = await onConfirm('Nonaktifkan tanggal libur ini?', 'Nonaktifkan Tanggal Libur');
    if (!ok) return;
    try {
      await apiCall('deleteKalenderLibur', { ID_LIBUR: idLibur });
      CACHE.invalidatePrefixes([
        'getKalenderLibur_',
        'getMasterSantri_',
        'getDashboard_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
      ]);
      onToast('Tanggal libur dinonaktifkan.');
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menonaktifkan');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;
    setEditModal((prev) => (prev ? { ...prev, saving: true } : null));
    try {
      await apiCall('updateKalenderLibur', {
        ID_LIBUR: editModal.idLibur,
        TANGGAL: editModal.tgl,
        NAMA_LIBUR: editModal.nama.trim(),
        JENIS_LIBUR: editModal.jenis,
        KETERANGAN: editModal.ket.trim(),
      });
      CACHE.invalidatePrefixes([
        'getKalenderLibur_',
        'getMasterSantri_',
        'getDashboard_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
      ]);
      setEditModal(null);
      onToast('Tanggal libur berhasil diperbarui.');
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Memperbarui Libur');
      setEditModal((prev) => (prev ? { ...prev, saving: false } : null));
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Kalender Libur &amp; Hari Efektif KBM</h1>
          <p>
            Hari Minggu otomatis tidak dihitung. Tambahkan tanggal libur resmi atau lembaga agar
            tidak mengurangi kuota hari efektif santri.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Daftar Hari Libur ({list.length})</div>
        </div>
        {canEdit && (
          <div
            style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--line)',
              background: 'var(--bg)',
            }}
          >
            <form
              onSubmit={handleAdd}
              style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
            >
              <input
                type="date"
                className="form-control"
                style={{ width: 'auto' }}
                value={newTgl}
                onChange={(e) => setNewTgl(e.target.value)}
                required
              />
              <input
                type="text"
                className="form-control"
                style={{ width: 240 }}
                placeholder="Nama / Keterangan Libur"
                value={newNama}
                onChange={(e) => setNewNama(e.target.value)}
                required
              />
              <select
                className="form-control"
                style={{ width: 'auto' }}
                value={newJenis}
                onChange={(e) => setNewJenis(e.target.value)}
              >
                {jenisOpts.map((j) => (
                  <option key={j.KODE || j.NILAI} value={j.NILAI}>
                    {j.NILAI}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary" disabled={adding}>
                <IconPlus />
                <span>{adding ? 'Menambahkan...' : 'Tambah Tanggal Libur'}</span>
              </button>
            </form>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Nama Libur</th>
                <th>Jenis</th>
                <th>Keterangan</th>
                {canEdit && <th>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((l) => (
                  <tr key={l.ID_LIBUR}>
                    <td>
                      <strong>{l.TANGGAL_STR}</strong>
                    </td>
                    <td>{l.NAMA_LIBUR}</td>
                    <td>
                      <span className="badge badge-info">{l.JENIS_LIBUR}</span>
                    </td>
                    <td>{l.KETERANGAN || '-'}</td>
                    {canEdit && (
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ marginRight: 4 }}
                          onClick={() =>
                            setEditModal({
                              idLibur: l.ID_LIBUR,
                              tgl: l.TANGGAL_STR || '',
                              nama: l.NAMA_LIBUR || '',
                              jenis: l.JENIS_LIBUR || jenisOpts[0]?.NILAI || 'Libur lembaga',
                              ket: l.KETERANGAN || '',
                              saving: false,
                            })
                          }
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(l.ID_LIBUR)}
                        >
                          Hapus
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={canEdit ? 5 : 4} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Belum ada data hari libur tambahan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AppModal
        open={Boolean(editModal)}
        title="Edit Tanggal Libur"
        onClose={() => setEditModal(null)}
      >
        {editModal && (
          <form onSubmit={handleSaveEdit}>
            <div className="form-group">
              <label>Tanggal</label>
              <input
                type="date"
                className="form-control"
                value={editModal.tgl}
                onChange={(e) => setEditModal({ ...editModal, tgl: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Nama / Keterangan Libur</label>
              <input
                type="text"
                className="form-control"
                value={editModal.nama}
                onChange={(e) => setEditModal({ ...editModal, nama: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Jenis Libur</label>
              <select
                className="form-control"
                value={editModal.jenis}
                onChange={(e) => setEditModal({ ...editModal, jenis: e.target.value })}
                required
              >
                {jenisOpts.map((j) => (
                  <option key={j.KODE || j.NILAI} value={j.NILAI}>
                    {j.NILAI}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Keterangan</label>
              <textarea
                className="form-control"
                rows={2}
                value={editModal.ket}
                onChange={(e) => setEditModal({ ...editModal, ket: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button type="button" className="btn btn-outline" onClick={() => setEditModal(null)}>
                Batal
              </button>
              <button type="submit" className="btn btn-primary" disabled={editModal.saving}>
                {editModal.saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        )}
      </AppModal>
    </>
  );
};
