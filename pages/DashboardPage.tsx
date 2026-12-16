import React, { useState } from 'react';
import { IconAlert, IconAward, IconClipboard, IconHistory, IconRepeat, IconUsers } from '../components/Icons';
import { PageSkeleton, SantriBadges, TindakanKSBadge } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import type { DashboardResponse } from '../types/simpeq';
import { toYearMonth } from '../utils/format';

export const DashboardPage: React.FC = () => {
  const [periode, setPeriode] = useState<string>(() => toYearMonth(new Date()));
  const { data, loading, error } = useSwrQuery<DashboardResponse>(
    'getDashboard',
    { periode },
    { freshMs: 15000 }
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

  const s = data?.summary || {};
  const alerts = Array.isArray(data?.alerts) ? data.alerts : [];
  const perPengampu = Array.isArray(data?.perPengampu) ? data.perPengampu : [];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard SIMPEQ PENILAIAN</h1>
          <p>Ringkasan periode {periode} dan antrean evaluasi TPQ Al-Hikmah Tegal.</p>
        </div>
        <div className="toolbar">
          <input
            type="month"
            className="filter-select"
            value={periode}
            onChange={(e) => setPeriode(toYearMonth(e.target.value))}
            aria-label="Pilih Periode"
          />
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Santri Aktif</span>
            <span className="stat-icon">
              <IconUsers />
            </span>
          </div>
          <div className="stat-val">{Number(s.totalSantriAktif || 0)}</div>
          <div className="stat-sub">Dalam lingkup akses</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Antrean Review KS</span>
            <span className="stat-icon warn">
              <IconHistory />
            </span>
          </div>
          <div className="stat-val">{Number(s.antreanReviewKS || 0)}</div>
          <div className="stat-sub">Menunggu tanggapan KS</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Sudah Direview KS</span>
            <span className="stat-icon">
              <IconAward />
            </span>
          </div>
          <div className="stat-val">{Number(s.sudahDireviewKS || 0)}</div>
          <div className="stat-sub">Telah ditinjau KS</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Siap Dipindahkan</span>
            <span className="stat-icon info">
              <IconRepeat />
            </span>
          </div>
          <div className="stat-val">{Number(s.siapDipindahkan || 0)}</div>
          <div className="stat-sub">Disetujui naik jilid/kelas</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Melebihi Target</span>
            <span className="stat-icon danger">
              <IconAlert />
            </span>
          </div>
          <div className="stat-val">{Number(s.melebihiTarget || 0)}</div>
          <div className="stat-sub">Hari efektif melampaui batas</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Perhatian Khusus</span>
            <span className="stat-icon danger">
              <IconClipboard />
            </span>
          </div>
          <div className="stat-val">{Number(s.perhatianKhusus || 0)}</div>
          <div className="stat-sub">Nilai rendah (status / rata-rata ≤ 2)</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">Penanda Khusus &amp; Tindakan Prioritas</div>
            <span className="panel-subtitle">
              Santri yang melewati target waktu atau memerlukan perhatian khusus
            </span>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Santri</th>
                <th>Jilid/Kelas</th>
                <th>Wali Kelas</th>
                <th>Masa Belajar Efektif</th>
                <th>Penanda Kondisi</th>
                <th>Tindakan KS</th>
              </tr>
            </thead>
            <tbody>
              {alerts.length ? (
                alerts.map((a) => (
                  <tr key={a.ID_SANTRI}>
                    <td>
                      <strong>{a.NAMA_SANTRI}</strong>
                      <br />
                      <span className="mono" style={{ color: 'var(--muted)' }}>
                        {a.ID_SANTRI}
                      </span>
                    </td>
                    <td>
                      <strong>{a.KELAS_JILID}</strong>
                    </td>
                    <td>{a.NAMA_PENGAMPU || '-'}</td>
                    <td>
                      {Number(a.MASA_BELAJAR_EFEKTIF || 0)} / {Number(a.TARGET_HARI_EFEKTIF || 0)} hr (~
                      {Number(a.ESTIMASI_BULAN || 0).toLocaleString('id-ID', {
                        maximumFractionDigits: 1,
                      })}{' '}
                      bln)
                    </td>
                    <td>
                      <SantriBadges santri={a} />
                    </td>
                    <td>
                      <TindakanKSBadge santri={a} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Tidak ada penanda khusus saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">Rekap Capaian per Wali Kelas</div>
            <span className="panel-subtitle">
              Progres pengiriman evaluasi dan tinjauan Kepala Sekolah
            </span>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Wali Kelas</th>
                <th>Santri Binaan</th>
                <th>Evaluasi Terkirim</th>
                <th>Sudah Direview KS</th>
                <th>Perhatian Khusus</th>
              </tr>
            </thead>
            <tbody>
              {perPengampu.length ? (
                perPengampu.map((p) => (
                  <tr key={p.namaPengampu}>
                    <td>
                      <strong>{p.namaPengampu}</strong>
                    </td>
                    <td>{Number(p.totalSantri || 0)}</td>
                    <td>{Number(p.sudahEvaluasi || 0)}</td>
                    <td>{Number(p.sudahDireview || 0)}</td>
                    <td>
                      {p.perhatian > 0 ? (
                        <span className="badge badge-danger">{Number(p.perhatian)} Santri</span>
                      ) : (
                        <span className="badge badge-success">Aman</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Belum ada data pengampu.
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
