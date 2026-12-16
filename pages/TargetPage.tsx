import React, { useEffect, useMemo, useState } from 'react';
import { PageSkeleton } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import { CACHE, apiCall } from '../services/api';
import type { BootstrapData, SimpeqUser, TargetItem } from '../types/simpeq';

interface TargetPageProps {
  user: SimpeqUser;
  bootstrap: BootstrapData;
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
}

export const TargetPage: React.FC<TargetPageProps> = ({
  user,
  bootstrap,
  onToast,
  onAlert,
}) => {
  const canEdit = user.role === 'KEPALA_SEKOLAH' || user.role === 'ADMIN';
  const attentionMaxScore = bootstrap.settings?.ATTENTION_MAX_SCORE || '2';
  const attentionMinWeeks = bootstrap.settings?.ATTENTION_MIN_WEEKS || '2';

  const { data, loading, error } = useSwrQuery<{ ok: boolean; data: TargetItem[] }>(
    'getMasterTarget',
    {},
    { freshMs: 60000 }
  );

  const list = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);
  const [drafts, setDrafts] = useState<
    Record<string, { bulan: string; hari: string; ket: string }>
  >({});
  const [savingId, setSavingId] = useState<string>('');

  useEffect(() => {
    const next: Record<string, { bulan: string; hari: string; ket: string }> = {};
    list.forEach((t) => {
      next[t.ID_TARGET] = {
        bulan: String(t.TARGET_BULAN ?? 4),
        hari: String(t.TARGET_HARI_EFEKTIF ?? 104),
        ket: String(t.KETERANGAN || ''),
      };
    });
    setDrafts(next);
  }, [list]);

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

  const handleSaveRow = async (idTarget: string) => {
    const d = drafts[idTarget];
    if (!d) return;
    setSavingId(idTarget);
    try {
      await apiCall('saveTarget', {
        ID_TARGET: idTarget,
        TARGET_BULAN: d.bulan,
        TARGET_HARI_EFEKTIF: d.hari,
        KETERANGAN: d.ket,
      });
      CACHE.invalidatePrefixes([
        'getMasterTarget_',
        'getBootstrap_',
        'getMasterSantri_',
        'getDashboard_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
      ]);
      onToast('Target pembelajaran berhasil diperbarui & masa belajar santri dihitung ulang.');
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menyimpan Target');
    } finally {
      setSavingId('');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Target Lama Belajar</h1>
          <p>
            Standar KBM aktif adalah 6 hari efektif per minggu (hari Minggu &amp; libur kalender
            tidak dihitung).
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Master Target per Jilid / Kelas</div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Jilid / Kelas</th>
                <th>Target Bulan</th>
                <th>Target Hari Efektif (6 hr/mgg)</th>
                <th>Keterangan</th>
                {canEdit && <th>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {list.map((t) => {
                const d = drafts[t.ID_TARGET] || {
                  bulan: String(t.TARGET_BULAN),
                  hari: String(t.TARGET_HARI_EFEKTIF),
                  ket: String(t.KETERANGAN || ''),
                };
                return (
                  <tr key={t.ID_TARGET}>
                    <td>
                      <strong>{t.JILID_KELAS}</strong>
                    </td>
                    <td>
                      {canEdit ? (
                        <input
                          type="number"
                          min={1}
                          max={36}
                          className="form-control"
                          style={{ width: 90 }}
                          value={d.bulan}
                          onChange={(e) => {
                            const val = e.target.value;
                            const num = Number(val);
                            setDrafts((prev) => ({
                              ...prev,
                              [t.ID_TARGET]: {
                                ...d,
                                bulan: val,
                                hari: Number.isFinite(num) && num > 0 ? String(num * 26) : d.hari,
                              },
                            }));
                          }}
                        />
                      ) : (
                        `${t.TARGET_BULAN} Bulan`
                      )}
                    </td>
                    <td>
                      {canEdit ? (
                        <input
                          type="number"
                          min={1}
                          max={1000}
                          className="form-control"
                          style={{ width: 110 }}
                          value={d.hari}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [t.ID_TARGET]: { ...d, hari: e.target.value },
                            }))
                          }
                        />
                      ) : (
                        `${t.TARGET_HARI_EFEKTIF} Hari`
                      )}
                    </td>
                    <td>
                      {canEdit ? (
                        <input
                          type="text"
                          className="form-control"
                          value={d.ket}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [t.ID_TARGET]: { ...d, ket: e.target.value },
                            }))
                          }
                        />
                      ) : (
                        t.KETERANGAN || '-'
                      )}
                    </td>
                    {canEdit && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={savingId === t.ID_TARGET}
                          onClick={() => handleSaveRow(t.ID_TARGET)}
                        >
                          {savingId === t.ID_TARGET ? 'Menyimpan...' : 'Simpan'}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">Panduan Penanda Masa Belajar &amp; Perkembangan Santri</div>
            <span className="panel-subtitle">
              Memahami arti penanda yang ditampilkan pada kolom Penanda di Master Santri.
            </span>
          </div>
        </div>
        <div className="panel-body">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))',
              gap: 14,
            }}
          >
            <div
              style={{
                padding: 14,
                border: '1px solid var(--success-border)',
                background: 'var(--success-bg)',
                borderRadius: 12,
              }}
            >
              <div style={{ marginBottom: 8 }}>
                <span className="badge badge-success">Normal</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 4 }}>
                Masa belajar masih dalam batas aman.
              </div>
              <div className="small">
                Belum memasuki 14 hari terakhir sebelum target dan belum melewati jumlah hari efektif
                yang ditetapkan.
              </div>
            </div>
            <div
              style={{
                padding: 14,
                border: '1px solid var(--warning-border)',
                background: 'var(--warning-bg)',
                borderRadius: 12,
              }}
            >
              <div style={{ marginBottom: 8 }}>
                <span className="badge badge-warning">Mendekati Target</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 4 }}>
                Masa belajar mendekati batas target.
              </div>
              <div className="small">
                Sisa target 14 hari efektif atau kurang, tetapi jumlah hari efektif belum melampaui
                target.
              </div>
            </div>
            <div
              style={{
                padding: 14,
                border: '1px solid var(--danger-border)',
                background: 'var(--danger-bg)',
                borderRadius: 12,
              }}
            >
              <div style={{ marginBottom: 8 }}>
                <span className="badge badge-danger">Melebihi Target</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 4 }}>
                Masa belajar telah melewati batas target.
              </div>
              <div className="small">
                Jumlah hari efektif belajar sudah lebih besar daripada target hari efektif pada
                jilid/kelas tersebut.
              </div>
            </div>
            <div
              style={{
                padding: 14,
                border: '1px solid var(--danger-border)',
                background: 'var(--danger-bg)',
                borderRadius: 12,
              }}
            >
              <div style={{ marginBottom: 8 }}>
                <span className="badge badge-danger">Perhatian Khusus</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 4 }}>
                Santri memerlukan pendampingan akademik.
              </div>
              <div className="small">
                Ditandai jika nilai rata-rata sama dengan atau di bawah ambang {attentionMaxScore},
                atau memenuhi aturan penanda otomatis berdasarkan {attentionMinWeeks} minggu
                berturut-turut sesuai Pengaturan Sistem.
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: 16,
              padding: '14px 16px',
              border: '1px solid var(--line)',
              background: 'var(--surface-alt)',
              borderRadius: 12,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', marginBottom: 7 }}>
              Ketentuan Perhitungan Masa Belajar
            </div>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                color: 'var(--ink-2)',
                fontSize: 12.5,
                lineHeight: 1.7,
              }}
            >
              <li>Satu minggu pembelajaran dihitung 6 hari efektif.</li>
              <li>
                Hari Minggu dan hari libur yang tercatat pada Kalender Libur tidak dihitung sebagai
                hari efektif.
              </li>
              <li>
                Penanda masa belajar mengikuti perbandingan hari efektif berjalan dengan target hari
                efektif pada jilid/kelas.
              </li>
              <li>
                Perhatian Khusus merupakan penanda akademik yang terpisah dan dapat muncul bersamaan
                dengan salah satu penanda masa belajar.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
};
