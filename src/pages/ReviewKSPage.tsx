import React, { useEffect, useMemo, useState } from 'react';
import { PageSkeleton } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import { CACHE, apiCall } from '../services/api';
import type { BootstrapData, EvaluasiRecord } from '../types/simpeq';
import { toYearMonth } from '../utils/format';

interface ReviewKSPageProps {
  bootstrap: BootstrapData;
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
}

interface ReviewRowDraft {
  keputusan: string;
  jilidTujuan: string;
  catatan: string;
}

export const ReviewKSPage: React.FC<ReviewKSPageProps> = ({ bootstrap, onToast, onAlert }) => {
  const defaultPeriode = toYearMonth(bootstrap.settings?.ACTIVE_PERIOD || new Date());
  const [periode, setPeriode] = useState<string>(defaultPeriode);
  const [drafts, setDrafts] = useState<Record<string, ReviewRowDraft>>({});
  const [savingId, setSavingId] = useState<string>('');

  const { data, loading, error, refetch } = useSwrQuery<{ ok: boolean; data: EvaluasiRecord[] }>(
    'getAntreanReview',
    { periode },
    { freshMs: 15000 }
  );

  const list = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);
  const keputusanOpts = useMemo(
    () => (bootstrap.referensi || []).filter((r) => r.KATEGORI === 'KEPUTUSAN_KS'),
    [bootstrap.referensi]
  );
  const jilidList = useMemo(
    () =>
      bootstrap.jilidOrder?.length
        ? bootstrap.jilidOrder
        : [
            'TILAWATI 1',
            'TILAWATI 2',
            'TILAWATI 3',
            'TILAWATI 4',
            'TILAWATI 5',
            'TILAWATI 6',
            'JUZ AMMA',
            'QURAN',
          ],
    [bootstrap.jilidOrder]
  );

  useEffect(() => {
    const next: Record<string, ReviewRowDraft> = {};
    list.forEach((item) => {
      const idEv = String(item.ID_EVALUASI || '');
      if (!idEv) return;
      const curJilid = String(item.JILID_SAAT_EVALUASI || item.KELAS_JILID || '').trim().toUpperCase();
      const curIdx = jilidList.indexOf(curJilid);
      const defaultNext =
        curIdx >= 0 && curIdx < jilidList.length - 1 ? jilidList[curIdx + 1] : curJilid;
      const savedNext = item.review?.JILID_TUJUAN_DISETUJUI
        ? String(item.review.JILID_TUJUAN_DISETUJUI).trim().toUpperCase()
        : defaultNext;

      const defaultKeputusan =
        item.review?.KEPUTUSAN_KS ||
        (item.AJUKAN_NAIK === 'Ya'
          ? 'Disetujui Naik Jilid/Kelas'
          : keputusanOpts[0]?.NILAI || 'Belum Disetujui');

      next[idEv] = {
        keputusan: defaultKeputusan,
        jilidTujuan: savedNext,
        catatan: item.review?.CATATAN_KS || '',
      };
    });
    setDrafts(next);
  }, [list, jilidList, keputusanOpts]);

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

  const updateDraft = (idEv: string, field: keyof ReviewRowDraft, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [idEv]: {
        ...(prev[idEv] || { keputusan: '', jilidTujuan: jilidList[0] || '', catatan: '' }),
        [field]: value,
      },
    }));
  };

  const handleSaveReview = async (idEvaluasi: string) => {
    const d = drafts[idEvaluasi];
    if (!d) return;
    setSavingId(idEvaluasi);
    try {
      const jilidTujuan =
        d.keputusan === 'Disetujui Naik Jilid/Kelas' ? d.jilidTujuan : '';
      await apiCall('submitReviewKS', {
        ID_EVALUASI: idEvaluasi,
        KEPUTUSAN_KS: d.keputusan,
        JILID_TUJUAN_DISETUJUI: jilidTujuan,
        TANGGAPAN_KS: d.catatan,
      });
      CACHE.invalidatePrefixes([
        'getAntreanReview_',
        'getSiapDipindahkan_',
        'getDashboard_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
      ]);
      onToast('Review Kepala Sekolah berhasil disimpan.');
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menyimpan Review');
    } finally {
      setSavingId('');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Antrean Review &amp; Keputusan KS ({list.length})</h1>
          <p>
            Menampilkan evaluasi terkirim. Tetapkan jilid/program tujuan sebelum dieksekusi di menu
            Perpindahan Santri.
          </p>
        </div>
        <div className="filters">
          <input
            type="month"
            className="filter-select"
            value={periode}
            onChange={(e) => setPeriode(toYearMonth(e.target.value))}
          />
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Daftar Antrean Review</div>
          <span className="small">Periode {periode}</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Santri &amp; Pengampu</th>
                <th>Jilid &amp; Masa Belajar</th>
                <th>Hasil Akhir Wali Kelas</th>
                <th>Keputusan Kepala Sekolah</th>
                <th>Catatan / Arahan KS</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((item) => {
                  const idEv = String(item.ID_EVALUASI || '');
                  const d = drafts[idEv] || {
                    keputusan: 'Belum Disetujui',
                    jilidTujuan: jilidList[0],
                    catatan: '',
                  };
                  const isApproved = d.keputusan === 'Disetujui Naik Jilid/Kelas';
                  return (
                    <tr key={idEv} className={item.review ? 'row-ready' : undefined}>
                      <td>
                        <strong>{item.NAMA_SANTRI}</strong>
                        <br />
                        <span className="small">{item.NAMA_PENGAMPU}</span>
                      </td>
                      <td>
                        <strong>{item.JILID_SAAT_EVALUASI || item.KELAS_JILID}</strong>
                        <br />
                        <span className="small">
                          {Number(item.MASA_BELAJAR_EFEKTIF || 0)} /{' '}
                          {Number(item.TARGET_HARI_EFEKTIF || 0)} hr
                        </span>
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        <div>
                          <strong>Rata-rata:</strong> {item.RATA_RATA_NILAI || '-'} ·{' '}
                          <strong>Capaian:</strong>{' '}
                          {item.REKOMENDASI_WALI || item.KETERCAPAIAN || '-'}
                        </div>
                        <div>
                          <strong>Evaluasi:</strong>{' '}
                          {item.CATATAN_EVALUASI || item.EVALUASI_GURU || '-'}
                        </div>
                        <div>
                          <strong>Ajukan Naik:</strong>{' '}
                          {item.AJUKAN_NAIK === 'Ya' ? (
                            <span className="badge badge-info">Ya, Diajukan Naik</span>
                          ) : (
                            'Tidak'
                          )}
                        </div>
                      </td>
                      <td>
                        <select
                          className="form-control"
                          value={d.keputusan}
                          onChange={(e) => updateDraft(idEv, 'keputusan', e.target.value)}
                        >
                          {keputusanOpts.map((k) => (
                            <option key={k.KODE || k.NILAI} value={k.NILAI}>
                              {k.NILAI}
                            </option>
                          ))}
                        </select>
                        {isApproved && (
                          <div style={{ marginTop: 6 }}>
                            <label
                              style={{
                                fontSize: 11,
                                color: 'var(--muted)',
                                display: 'block',
                                marginBottom: 4,
                              }}
                            >
                              Jilid/Program Tujuan:
                            </label>
                            <select
                              className="form-control"
                              value={d.jilidTujuan}
                              onChange={(e) => updateDraft(idEv, 'jilidTujuan', e.target.value)}
                            >
                              {jilidList.map((j) => (
                                <option key={j} value={j}>
                                  {j}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </td>
                      <td>
                        <textarea
                          className="form-control"
                          rows={2}
                          placeholder="Catatan / arahan pembinaan KS..."
                          value={d.catatan}
                          onChange={(e) => updateDraft(idEv, 'catatan', e.target.value)}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={savingId === idEv}
                          onClick={() => handleSaveReview(idEv)}
                        >
                          {savingId === idEv ? 'Menyimpan...' : 'Simpan Review'}
                        </button>
                        {item.review && (
                          <div style={{ marginTop: 4 }}>
                            <span className="badge badge-success">Sudah Direview</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Belum ada evaluasi wali kelas yang dikirim pada periode ini.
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
