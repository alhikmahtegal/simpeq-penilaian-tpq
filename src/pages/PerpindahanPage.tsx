import React, { useEffect, useMemo, useState } from 'react';
import { PageSkeleton } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import { CACHE, apiCall } from '../services/api';
import type { BootstrapData, ReviewRecord, SantriRecord } from '../types/simpeq';

interface ApprovalItem {
  review: ReviewRecord;
  santri: SantriRecord;
  jilidTujuan: string;
}

interface PerpindahanPageProps {
  bootstrap: BootstrapData;
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
  onConfirm: (msg: string, title?: string) => Promise<boolean>;
}

interface PindahDraft {
  pengampuVal: string;
  tanggal: string;
  catatan: string;
}

export const PerpindahanPage: React.FC<PerpindahanPageProps> = ({
  bootstrap,
  onToast,
  onAlert,
  onConfirm,
}) => {
  const { data, loading, error, refetch } = useSwrQuery<{ ok: boolean; data: ApprovalItem[] }>(
    'getSiapDipindahkan',
    {},
    { freshMs: 15000 }
  );

  const list = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);
  const pengampuList = useMemo(() => bootstrap.pengampuList || [], [bootstrap.pengampuList]);
  const defaultPengampu = pengampuList[0]
    ? `${pengampuList[0].idPengampu}|${pengampuList[0].namaPengampu}`
    : '|';

  const [drafts, setDrafts] = useState<Record<string, PindahDraft>>({});
  const [executingId, setExecutingId] = useState<string>('');

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const next: Record<string, PindahDraft> = {};
    list.forEach((item) => {
      const idRev = String(item.review?.ID_REVIEW || '');
      if (!idRev) return;
      next[idRev] = {
        pengampuVal: defaultPengampu,
        tanggal: today,
        catatan: '',
      };
    });
    setDrafts(next);
  }, [list, defaultPengampu]);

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

  const updateDraft = (idRev: string, field: keyof PindahDraft, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [idRev]: {
        ...(prev[idRev] || {
          pengampuVal: defaultPengampu,
          tanggal: new Date().toISOString().slice(0, 10),
          catatan: '',
        }),
        [field]: value,
      },
    }));
  };

  const handleEksekusi = async (idReview: string, jilidTujuan: string) => {
    if (!jilidTujuan) {
      await onAlert('Jilid tujuan belum ditetapkan oleh Kepala Sekolah pada Review KS.');
      return;
    }
    const ok = await onConfirm(
      `Konfirmasi perpindahan jilid/kelas ke ${jilidTujuan}? Masa belajar santri pada jilid baru akan dihitung ulang mulai tanggal perpindahan.`,
      'Konfirmasi Perpindahan'
    );
    if (!ok) return;

    const d = drafts[idReview];
    const [idPengampu = '', namaPengampu = ''] = (d?.pengampuVal || '|').split('|');
    setExecutingId(idReview);
    try {
      await apiCall('eksekusiPerpindahan', {
        ID_REVIEW: idReview,
        JILID_TUJUAN: jilidTujuan,
        ID_PENGAMPU_SELANJUTNYA: idPengampu,
        NAMA_PENGAMPU_SELANJUTNYA: namaPengampu,
        TANGGAL_PERPINDAHAN: d?.tanggal || new Date().toISOString().slice(0, 10),
        CATATAN_PERPINDAHAN: d?.catatan || '',
      });
      CACHE.invalidatePrefixes([
        'getSiapDipindahkan_',
        'getRiwayatPerpindahan_',
        'getMasterSantri_',
        'getDashboard_',
        'getSetoranMingguan_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
        'getRiwayatSantri_',
      ]);
      onToast('Perpindahan jilid/kelas santri berhasil dieksekusi.');
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Eksekusi Perpindahan');
    } finally {
      setExecutingId('');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Perpindahan Jilid / Kelas ({list.length})</h1>
          <p>
            Eksekusi perpindahan dilakukan Kepala Sekolah sesuai keputusan Review KS. Masa belajar
            jilid baru dimulai dari tanggal perpindahan.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Santri Disetujui Naik Jilid / Kelas</div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Santri</th>
                <th>Jilid Saat Ini</th>
                <th>Jilid Tujuan (Keputusan KS)</th>
                <th>Wali Kelas Berikutnya</th>
                <th>Tanggal Perpindahan</th>
                <th>Catatan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((item) => {
                  const s = item.santri;
                  const rev = item.review;
                  const idRev = String(rev.ID_REVIEW || '');
                  const jilidTujuan = item.jilidTujuan || '';
                  const d = drafts[idRev] || {
                    pengampuVal: defaultPengampu,
                    tanggal: new Date().toISOString().slice(0, 10),
                    catatan: '',
                  };

                  return (
                    <tr key={idRev} className="row-ready">
                      <td>
                        <strong>{s?.NAMA_SANTRI || rev.NAMA_SANTRI}</strong>
                        <br />
                        <span className="small">Catatan KS: {rev.CATATAN_KS || '-'}</span>
                      </td>
                      <td>
                        <strong>{s?.KELAS_JILID || '-'}</strong>
                        <br />
                        <span className="small">{s?.NAMA_PENGAMPU || '-'}</span>
                      </td>
                      <td>
                        {jilidTujuan ? (
                          <span className="badge badge-success">{jilidTujuan}</span>
                        ) : (
                          <span className="badge badge-danger">Belum ditetapkan KS</span>
                        )}
                      </td>
                      <td>
                        <select
                          className="form-control"
                          value={d.pengampuVal}
                          onChange={(e) => updateDraft(idRev, 'pengampuVal', e.target.value)}
                        >
                          {pengampuList.length ? (
                            pengampuList.map((p) => (
                              <option
                                key={p.idPengampu + p.namaPengampu}
                                value={`${p.idPengampu}|${p.namaPengampu}`}
                              >
                                {p.namaPengampu}
                              </option>
                            ))
                          ) : (
                            <option value="|">Belum ada Wali Kelas aktif</option>
                          )}
                        </select>
                      </td>
                      <td>
                        <input
                          type="date"
                          className="form-control"
                          value={d.tanggal}
                          onChange={(e) => updateDraft(idRev, 'tanggal', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Catatan perpindahan..."
                          value={d.catatan}
                          onChange={(e) => updateDraft(idRev, 'catatan', e.target.value)}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-accent btn-sm"
                          disabled={!jilidTujuan || executingId === idRev}
                          onClick={() => handleEksekusi(idRev, jilidTujuan)}
                        >
                          {executingId === idRev ? 'Memproses...' : 'Pindahkan'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Tidak ada santri yang menunggu eksekusi perpindahan.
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
