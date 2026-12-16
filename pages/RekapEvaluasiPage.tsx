import React, { useMemo, useState } from 'react';
import { PageSkeleton } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import type { BootstrapData, EvaluasiRecord, SimpeqUser } from '../types/simpeq';
import { toYearMonth } from '../utils/format';

export const RekapEvaluasiPage: React.FC<{ user: SimpeqUser; bootstrap: BootstrapData }> = ({
  user,
  bootstrap,
}) => {
  const defaultPeriode = toYearMonth(bootstrap.settings?.ACTIVE_PERIOD || new Date());
  const [periode, setPeriode] = useState<string>(defaultPeriode);

  const { data, loading, error } = useSwrQuery<{
    ok: boolean;
    data?: EvaluasiRecord[];
    rows?: EvaluasiRecord[];
  }>('getEvaluasiBulanan', { periode }, { freshMs: 15000, enabled: user.role === 'WALI_KELAS' });

  const list = useMemo(
    () => (Array.isArray(data?.data) ? data.data : Array.isArray(data?.rows) ? data.rows : []),
    [data]
  );

  if (user.role !== 'WALI_KELAS') {
    return (
      <div className="panel">
        <div className="panel-body">Akses Monitoring Evaluasi Bulanan tidak diizinkan.</div>
      </div>
    );
  }

  if (loading && !data) return <PageSkeleton />;
  if (error && !data) {
    return (
      <div className="panel">
        <div className="panel-body" style={{ color: 'var(--danger)' }}>
          Gagal memuat rekap evaluasi: {error}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Rekap &amp; Pengajuan Evaluasi Bulanan</h1>
          <p>Tampilan baca-saja untuk memantau status evaluasi santri binaan dan tanggapan Kepala Sekolah.</p>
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
          <div className="panel-title">Daftar Rekap Evaluasi ({list.length})</div>
          <span className="small">Periode {periode}</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Santri</th>
                <th>Jilid</th>
                <th>Rata-rata</th>
                <th>Ketercapaian / Rekomendasi</th>
                <th>Catatan Wali Kelas</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((r, idx) => {
                  const s = r.santri;
                  const e = r.evaluasi;
                  const rev = r.review;
                  const statusKirim = e?.STATUS_KIRIM || r.STATUS_KIRIM || 'Draft';
                  return (
                    <tr key={s?.ID_SANTRI || r.ID_SANTRI || idx}>
                      <td>
                        <strong>{s?.NAMA_SANTRI || r.NAMA_SANTRI || '-'}</strong>
                      </td>
                      <td>
                        <strong>{s?.KELAS_JILID || r.KELAS_JILID || '-'}</strong>
                      </td>
                      <td>
                        <strong>
                          {e?.RATA_RATA_NILAI || r.rataRataHitung || r.RATA_RATA_NILAI || '-'}
                        </strong>
                      </td>
                      <td>{e?.KETERCAPAIAN || e?.REKOMENDASI_WALI || '-'}</td>
                      <td>{e?.EVALUASI_GURU || e?.CATATAN_EVALUASI || '-'}</td>
                      <td>
                        <span
                          className={`badge ${
                            statusKirim === 'Dikirim' ? 'badge-info' : 'badge-muted'
                          }`}
                        >
                          {statusKirim}
                        </span>
                        {rev && (rev.KEPUTUSAN || rev.KEPUTUSAN_KS) && (
                          <>
                            <br />
                            <span className="small" style={{ color: 'var(--ok)', fontWeight: 600 }}>
                              KS: {rev.KEPUTUSAN || rev.KEPUTUSAN_KS}
                            </span>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Belum ada data evaluasi pada periode ini.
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
