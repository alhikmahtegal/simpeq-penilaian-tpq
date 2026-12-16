import React, { useEffect, useMemo, useState } from 'react';
import { PageSkeleton } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import { CACHE, apiCall } from '../services/api';
import type { BootstrapData, MonitoringRow, ReferensiCatatanItem, SetoranRecord } from '../types/simpeq';
import { decodeEntities, toYearMonth } from '../utils/format';

interface MonitoringPageProps {
  bootstrap: BootstrapData;
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
}

interface RowDraft {
  halAwal: string;
  halAkhir: string;
  surat: string;
  ayatAwal: string;
  ayatAkhir: string;
  bacaan: string;
  tajwid: string;
  gharib: string;
  nilai: string;
  catMan: string;
}

const MINGGU_OPTIONS = ['Minggu 1', 'Minggu 2', 'Minggu 3', 'Minggu 4', 'Minggu 5'];

export const MonitoringPage: React.FC<MonitoringPageProps> = ({ bootstrap, onToast, onAlert }) => {
  const defaultPeriode = toYearMonth(bootstrap.settings?.ACTIVE_PERIOD || new Date());
  const maxPage = Number(bootstrap.settings?.TILAWATI_MAX_PAGE || 44) || 44;

  const [periode, setPeriode] = useState<string>(defaultPeriode);
  const [minggu, setMinggu] = useState<string>('Minggu 1');
  const [editTarget, setEditTarget] = useState<{
    idSetoran: string;
    idSantri: string;
    periode: string;
    minggu: string;
    record: SetoranRecord;
  } | null>(null);

  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [saving, setSaving] = useState(false);
  const [quickNoteModalIdx, setQuickNoteModalIdx] = useState<string | null>(null);
  const [selectedQuickNotes, setSelectedQuickNotes] = useState<string[]>([]);

  const { data, loading, error, refetch } = useSwrQuery<{
    ok: boolean;
    periode: string;
    minggu: string;
    data: MonitoringRow[];
    setoranList: SetoranRecord[];
  }>(
    'getSetoranMingguan',
    { periode, minggu },
    { freshMs: 15000, skipBackground: Boolean(editTarget) }
  );

  const rows = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);
  const savedRecords = useMemo(
    () => (Array.isArray(data?.setoranList) ? data.setoranList : []),
    [data]
  );

  // Sync drafts whenever rows or editTarget changes
  useEffect(() => {
    const nextDrafts: Record<string, RowDraft> = {};
    rows.forEach((row) => {
      const ex =
        editTarget && editTarget.idSantri === row.ID_SANTRI ? editTarget.record : row.existing || null;
      const prev = row.lastRecord || null;
      const savedNotes = [ex?.CATATAN_GURU, ex?.CATATAN_MANUAL]
        .map((v) => decodeEntities(v || ''))
        .filter(Boolean);
      const uniqueNotes = Array.from(new Set(savedNotes)).join('\n');

      nextDrafts[row.ID_SANTRI] = {
        halAwal: String(ex?.HALAMAN_AWAL || prev?.HALAMAN_AKHIR || 1),
        halAkhir: String(ex?.HALAMAN_AKHIR || prev?.HALAMAN_AKHIR || ''),
        surat: String(ex?.SURAT || prev?.SURAT || ''),
        ayatAwal: String(ex?.AYAT_AWAL || ''),
        ayatAkhir: String(ex?.AYAT_AKHIR || ''),
        bacaan: String(ex?.BACAAN || ''),
        tajwid: String(ex?.TAJWID || ''),
        gharib: String(ex?.GHARIB || ''),
        nilai: String(ex?.NILAI || ''),
        catMan: uniqueNotes,
      };
    });
    setDrafts(nextDrafts);
  }, [rows, editTarget]);

  const refsCatatan = bootstrap.referensiCatatan || [];
  const groupedCatatan = useMemo(() => {
    const groups: Array<{ kategori: string; items: ReferensiCatatanItem[] }> = [];
    refsCatatan.forEach((c) => {
      const kategori = String(c.KATEGORI || 'Catatan').trim() || 'Catatan';
      let g = groups.find((x) => x.kategori === kategori);
      if (!g) {
        g = { kategori, items: [] };
        groups.push(g);
      }
      g.items.push(c);
    });
    return groups;
  }, [refsCatatan]);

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

  const updateDraft = (idSantri: string, field: keyof RowDraft, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [idSantri]: {
        ...(prev[idSantri] || {
          halAwal: '1',
          halAkhir: '',
          surat: '',
          ayatAwal: '',
          ayatAkhir: '',
          bacaan: '',
          tajwid: '',
          gharib: '',
          nilai: '',
          catMan: '',
        }),
        [field]: value,
      },
    }));
  };

  const handleEditSavedRecord = (ex: SetoranRecord) => {
    if (!ex.ID_SETORAN) {
      void onAlert('ID data setoran tidak ditemukan. Edit dibatalkan.');
      return;
    }
    const targetPeriode = toYearMonth(ex.PERIODE);
    const targetMinggu = String(ex.MINGGU || 'Minggu 1');
    setPeriode(targetPeriode);
    setMinggu(targetMinggu);
    setEditTarget({
      idSetoran: String(ex.ID_SETORAN),
      idSantri: String(ex.ID_SANTRI),
      periode: targetPeriode,
      minggu: targetMinggu,
      record: ex,
    });
    onToast(`Mode EDIT aktif: ${ex.NAMA_SANTRI} \u2014 ${targetMinggu}`);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editTarget) {
        const row = rows.find((r) => String(r.ID_SANTRI) === editTarget.idSantri);
        if (!row) throw new Error('Baris santri untuk edit tidak ditemukan.');
        const d = drafts[row.ID_SANTRI];
        const kelasUpper = String(row.KELAS_JILID).toUpperCase();
        const isTilawati = kelasUpper.startsWith('TILAWATI');
        const isQuran = ['QURAN', 'AL-QURAN', 'AL QURAN'].includes(kelasUpper);
        const isJuzAmma = kelasUpper.includes('JUZ AMMA') || kelasUpper.includes('JUZ 30');

        const item = {
          ID_SETORAN: editTarget.idSetoran,
          ID_SANTRI: row.ID_SANTRI,
          HALAMAN_AWAL: isTilawati ? d?.halAwal || '' : '',
          HALAMAN_AKHIR: isTilawati ? d?.halAkhir || '' : '',
          SURAT: !isTilawati ? d?.surat || '' : '',
          AYAT_AWAL: !isTilawati ? d?.ayatAwal || '' : '',
          AYAT_AKHIR: !isTilawati ? d?.ayatAkhir || '' : '',
          BACAAN: !isTilawati && !isJuzAmma && !isQuran ? d?.bacaan || '' : '',
          TAJWID: !isTilawati && !isJuzAmma ? d?.tajwid || '' : '',
          GHARIB: isQuran ? d?.gharib || '' : '',
          NILAI: d?.nilai || '',
          CATATAN_GURU: '',
          CATATAN_MANUAL: d?.catMan || '',
        };

        await apiCall('saveSetoranMassal', {
          periode: editTarget.periode,
          minggu: editTarget.minggu,
          editMode: true,
          items: [item],
        });
        setEditTarget(null);
        CACHE.invalidatePrefixes([
          'getSetoranMingguan_',
          'getDashboard_',
          'getEvaluasi_',
          'getEvaluasiBulanan_',
          'getLaporanAkhirBulan_',
          'getMasterSantri_',
          'getRiwayatSantri_',
        ]);
        onToast('Perubahan berhasil memperbarui data setoran.');
        await refetch();
        return;
      }

      const items = rows.map((row) => {
        const d = drafts[row.ID_SANTRI];
        const kelasUpper = String(row.KELAS_JILID).toUpperCase();
        const isTilawati = kelasUpper.startsWith('TILAWATI');
        const isQuran = ['QURAN', 'AL-QURAN', 'AL QURAN'].includes(kelasUpper);
        const isJuzAmma = kelasUpper.includes('JUZ AMMA') || kelasUpper.includes('JUZ 30');
        return {
          ID_SANTRI: row.ID_SANTRI,
          HALAMAN_AWAL: isTilawati ? d?.halAwal || '' : '',
          HALAMAN_AKHIR: isTilawati ? d?.halAkhir || '' : '',
          SURAT: !isTilawati ? d?.surat || '' : '',
          AYAT_AWAL: !isTilawati ? d?.ayatAwal || '' : '',
          AYAT_AKHIR: !isTilawati ? d?.ayatAkhir || '' : '',
          BACAAN: !isTilawati && !isJuzAmma && !isQuran ? d?.bacaan || '' : '',
          TAJWID: !isTilawati && !isJuzAmma ? d?.tajwid || '' : '',
          GHARIB: isQuran ? d?.gharib || '' : '',
          NILAI: d?.nilai || '',
          CATATAN_GURU: '',
          CATATAN_MANUAL: d?.catMan || '',
        };
      });

      const res = await apiCall<{ ok: boolean; savedCount: number }>('saveSetoranMassal', {
        periode,
        minggu,
        items,
      });
      CACHE.invalidatePrefixes([
        'getSetoranMingguan_',
        'getDashboard_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
        'getMasterSantri_',
        'getRiwayatSantri_',
      ]);
      onToast(`Berhasil menyimpan ${res.savedCount} capaian mingguan santri.`);
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menyimpan Capaian');
    } finally {
      setSaving(false);
    }
  };

  const openQuickNotes = (idSantri: string) => {
    if (!refsCatatan.length) {
      onToast('Referensi Catatan Cepat belum tersedia.', true);
      return;
    }
    setSelectedQuickNotes([]);
    setQuickNoteModalIdx(idSantri);
  };

  const applyQuickNotes = () => {
    if (!quickNoteModalIdx) return;
    if (!selectedQuickNotes.length) {
      onToast('Pilih minimal satu catatan cepat.');
      return;
    }
    const existingLines = (drafts[quickNoteModalIdx]?.catMan || '')
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean);
    const merged = [...existingLines];
    selectedQuickNotes.forEach((n) => {
      if (!merged.includes(n)) merged.push(n);
    });
    updateDraft(quickNoteModalIdx, 'catMan', merged.join('\n'));
    setQuickNoteModalIdx(null);
  };

  const formatCapaianTersimpan = (ex: SetoranRecord, fallbackJilid: string) => {
    const jilid = String(ex.JILID_SAAT_INPUT || fallbackJilid || '').toUpperCase();
    const isTilawati = jilid.startsWith('TILAWATI');
    if (isTilawati) {
      const aw = ex.HALAMAN_AWAL || '';
      const ak = ex.HALAMAN_AKHIR || '';
      if (!aw && !ak) return '-';
      return `Hal ${aw || '-'} s/d ${ak || '-'}`;
    }
    const parts: string[] = [];
    if (ex.SURAT) parts.push(decodeEntities(ex.SURAT));
    if (ex.AYAT_AWAL || ex.AYAT_AKHIR) parts.push(`Ayat ${ex.AYAT_AWAL || '-'}–${ex.AYAT_AKHIR || '-'}`);
    const isQuran = jilid === 'QURAN' || jilid === 'AL-QURAN' || jilid === 'AL QURAN';
    const isJuzAmma = jilid.includes('JUZ AMMA') || jilid.includes('JUZ 30');
    if (ex.BACAAN && !isQuran && !isJuzAmma) parts.push(`Bacaan: ${decodeEntities(ex.BACAAN)}`);
    if (ex.TAJWID) parts.push(`Tajwid: ${decodeEntities(ex.TAJWID)}`);
    if (ex.GHARIB) parts.push(`Gharib: ${decodeEntities(ex.GHARIB)}`);
    return parts.length ? parts.join(' · ') : '-';
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Input Capaian Mingguan</h1>
          <p>
            Tilawati: Halaman 1–{maxPage} · Juz Amma: Juz 30 · Qur&apos;an: Bacaan, Tajwid &amp;
            Gharib · Nilai 1–4
          </p>
        </div>
        <div className="filters">
          <input
            type="month"
            className="filter-select"
            value={periode}
            onChange={(e) => {
              setEditTarget(null);
              setPeriode(toYearMonth(e.target.value));
            }}
            aria-label="Periode"
          />
          <select
            className="filter-select"
            value={minggu}
            onChange={(e) => {
              setEditTarget(null);
              setMinggu(e.target.value);
            }}
            aria-label="Minggu"
          >
            {MINGGU_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <span className="simpeq-btn-spinner" />
                <span>Menyimpan...</span>
              </>
            ) : editTarget ? (
              'Simpan Perubahan Edit'
            ) : (
              'Simpan Semua Baris'
            )}
          </button>
          {editTarget && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setEditTarget(null)}
              disabled={saving}
            >
              Batalkan Edit
            </button>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Daftar Santri Binaan ({rows.length})</div>
          <span className="small">
            {periode} · {minggu}
          </span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No</th>
                <th>Nama Santri &amp; Masa Belajar</th>
                <th>Jilid / Program</th>
                <th>Capaian Belajar</th>
                <th>Nilai (1–4)</th>
                <th>Kendala &amp; Catatan Guru</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((row, idx) => {
                  const d = drafts[row.ID_SANTRI] || {
                    halAwal: '1',
                    halAkhir: '',
                    surat: '',
                    ayatAwal: '',
                    ayatAkhir: '',
                    bacaan: '',
                    tajwid: '',
                    gharib: '',
                    nilai: '',
                    catMan: '',
                  };
                  const jilid = String(row.KELAS_JILID).toUpperCase();
                  const isTilawati = jilid.startsWith('TILAWATI');
                  const isQuran = jilid === 'QURAN' || jilid === 'AL-QURAN' || jilid === 'AL QURAN';
                  const isJuzAmma = jilid.includes('JUZ AMMA') || jilid.includes('JUZ 30');
                  const labelCapaian = isTilawati
                    ? 'Halaman Tilawati'
                    : isJuzAmma
                    ? 'Surat & Ayat'
                    : isQuran
                    ? 'Bacaan Quran, Tajwid & Gharib'
                    : 'Capaian Belajar';

                  const awNum = Number(d.halAwal || 0);
                  const akNum = Number(d.halAkhir || 0);
                  const jumlahHal = awNum > 0 && akNum >= awNum ? akNum - awNum + 1 : 0;
                  const tuntas44 = isTilawati && akNum >= maxPage;
                  const isEditedRow = editTarget?.idSantri === row.ID_SANTRI;

                  return (
                    <tr
                      key={row.ID_SANTRI}
                      className={Number(d.nilai) > 0 && Number(d.nilai) <= 2 ? 'row-alert' : undefined}
                      style={isEditedRow ? { outline: '2px solid var(--brand)' } : undefined}
                    >
                      <td>{idx + 1}</td>
                      <td style={{ minWidth: 145 }}>
                        <strong>{row.NAMA_SANTRI}</strong>
                        <br />
                        <span className="small">
                          {row.MASA_BELAJAR_EFEKTIF ?? '-'} hr efektif ({row.NAMA_PENGAMPU || '-'})
                        </span>
                      </td>
                      <td>
                        <strong>{row.KELAS_JILID}</strong>
                      </td>
                      <td style={{ minWidth: 210 }}>
                        <div
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: 'var(--brand)',
                            marginBottom: 5,
                          }}
                        >
                          {labelCapaian}
                        </div>

                        {isTilawati ? (
                          <>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <input
                                type="number"
                                min={1}
                                max={maxPage}
                                className="form-control"
                                style={{ width: 74 }}
                                placeholder="Awal"
                                value={d.halAwal}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'halAwal', e.target.value)}
                              />
                              <span>s/d</span>
                              <input
                                type="number"
                                min={1}
                                max={maxPage}
                                className="form-control"
                                style={{ width: 78 }}
                                placeholder={`1-${maxPage}`}
                                value={d.halAkhir}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'halAkhir', e.target.value)}
                              />
                            </div>
                            <div
                              style={{
                                marginTop: 5,
                                fontSize: 11.5,
                                color: 'var(--success, #16845b)',
                                fontWeight: 700,
                              }}
                            >
                              Jumlah halaman dibaca minggu ini: {jumlahHal} halaman
                            </div>
                            {tuntas44 && (
                              <div style={{ marginTop: 4 }}>
                                <span className="badge badge-success">Tuntas {maxPage} Halaman</span>
                              </div>
                            )}
                          </>
                        ) : isJuzAmma ? (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'minmax(110px,1fr) 62px 62px',
                              gap: 4,
                            }}
                          >
                            <input
                              type="text"
                              className="form-control"
                              placeholder="Nama Surat"
                              value={d.surat}
                              onChange={(e) => updateDraft(row.ID_SANTRI, 'surat', e.target.value)}
                            />
                            <input
                              type="text"
                              className="form-control"
                              placeholder="dari"
                              value={d.ayatAwal}
                              onChange={(e) => updateDraft(row.ID_SANTRI, 'ayatAwal', e.target.value)}
                            />
                            <input
                              type="text"
                              className="form-control"
                              placeholder="s/d"
                              value={d.ayatAkhir}
                              onChange={(e) => updateDraft(row.ID_SANTRI, 'ayatAkhir', e.target.value)}
                            />
                          </div>
                        ) : isQuran ? (
                          <>
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'minmax(110px,1fr) 62px 62px',
                                gap: 4,
                                marginBottom: 4,
                              }}
                            >
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Nama Surat"
                                value={d.surat}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'surat', e.target.value)}
                              />
                              <input
                                type="text"
                                className="form-control"
                                placeholder="dari"
                                value={d.ayatAwal}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'ayatAwal', e.target.value)}
                              />
                              <input
                                type="text"
                                className="form-control"
                                placeholder="s/d"
                                value={d.ayatAkhir}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'ayatAkhir', e.target.value)}
                              />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Materi Tajwid"
                                value={d.tajwid}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'tajwid', e.target.value)}
                              />
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Materi Gharib"
                                value={d.gharib}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'gharib', e.target.value)}
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'minmax(110px,1fr) 62px 62px',
                                gap: 4,
                                marginBottom: 4,
                              }}
                            >
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Surat / Materi"
                                value={d.surat}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'surat', e.target.value)}
                              />
                              <input
                                type="text"
                                className="form-control"
                                placeholder="dari"
                                value={d.ayatAwal}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'ayatAwal', e.target.value)}
                              />
                              <input
                                type="text"
                                className="form-control"
                                placeholder="s/d"
                                value={d.ayatAkhir}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'ayatAkhir', e.target.value)}
                              />
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Capaian Bacaan"
                                value={d.bacaan}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'bacaan', e.target.value)}
                              />
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Materi Tajwid"
                                value={d.tajwid}
                                onChange={(e) => updateDraft(row.ID_SANTRI, 'tajwid', e.target.value)}
                              />
                            </div>
                          </>
                        )}
                      </td>
                      <td>
                        <select
                          className="form-control"
                          style={{ minWidth: 130 }}
                          value={d.nilai}
                          onChange={(e) => updateDraft(row.ID_SANTRI, 'nilai', e.target.value)}
                        >
                          <option value="">- Pilih -</option>
                          <option value="1">1 - Kurang</option>
                          <option value="2">2 - Cukup</option>
                          <option value="3">3 - Baik</option>
                          <option value="4">4 - Sangat Baik</option>
                        </select>
                      </td>
                      <td style={{ minWidth: 220 }}>
                        <textarea
                          className="form-control"
                          rows={3}
                          style={{ minHeight: 76, resize: 'vertical' }}
                          placeholder="Catatan guru (dapat diedit manual)..."
                          value={d.catMan}
                          onChange={(e) => updateDraft(row.ID_SANTRI, 'catMan', e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-outline btn-quick-notes btn-sm"
                          style={{ marginTop: 6 }}
                          onClick={() => openQuickNotes(row.ID_SANTRI)}
                        >
                          Pilih Catatan Cepat
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Belum ada santri binaan aktif.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data Capaian Tersimpan */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <div className="panel-title">Data Capaian Tersimpan ({savedRecords.length} Entri)</div>
            <span className="panel-subtitle">
              Periode {periode} · Fokus input: {minggu}
            </span>
          </div>
          <span className="badge badge-info">{savedRecords.length} Tersimpan</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No</th>
                <th>Santri</th>
                <th>Jilid / Minggu</th>
                <th>Capaian Tersimpan</th>
                <th>Nilai</th>
                <th>Catatan Guru</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {savedRecords.length ? (
                savedRecords.map((ex, i) => {
                  const row = rows.find((r) => r.ID_SANTRI === ex.ID_SANTRI);
                  const nilaiNum = Number(ex.NILAI);
                  const catatanGabung = [ex.CATATAN_GURU, ex.CATATAN_MANUAL]
                    .map((v) => decodeEntities(v || ''))
                    .filter(Boolean)
                    .join(' \u2014 ');
                  const jilidLabel = decodeEntities(ex.JILID_SAAT_INPUT || row?.KELAS_JILID || '');
                  const mingguLabel = decodeEntities(ex.MINGGU || minggu);

                  return (
                    <tr
                      key={ex.ID_SETORAN || i}
                      className={nilaiNum > 0 && nilaiNum <= 2 ? 'row-alert' : 'row-ready'}
                    >
                      <td>{i + 1}</td>
                      <td>
                        <strong>{decodeEntities(ex.NAMA_SANTRI || row?.NAMA_SANTRI || '-')}</strong>
                        <br />
                        <span className="small">{decodeEntities(row?.NAMA_PENGAMPU || '')}</span>
                      </td>
                      <td>
                        <strong>{jilidLabel}</strong>
                        <br />
                        <span className="badge badge-muted">{mingguLabel}</span>
                      </td>
                      <td>{formatCapaianTersimpan(ex, jilidLabel)}</td>
                      <td>
                        {nilaiNum ? (
                          <span className={`badge ${nilaiNum <= 2 ? 'badge-danger' : 'badge-success'}`}>
                            {nilaiNum}
                          </span>
                        ) : (
                          <span className="badge badge-muted">-</span>
                        )}
                      </td>
                      <td>{catatanGabung || <span style={{ color: 'var(--muted)' }}>-</span>}</td>
                      <td>
                        {row ? (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleEditSavedRecord(ex)}
                          >
                            Edit Baris
                          </button>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)', padding: 24 }}>
                    Belum ada data capaian tersimpan untuk periode {periode}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Notes Dialog */}
      {quickNoteModalIdx && (
        <div
          className="dialog-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickNoteModalIdx(null);
          }}
        >
          <div
            className="dialog-box"
            role="dialog"
            aria-modal="true"
            style={{ width: 'min(520px,94vw)', maxHeight: '82vh', display: 'flex', flexDirection: 'column' }}
          >
            <div className="dialog-title">Pilih Catatan Cepat</div>
            <div className="dialog-msg" style={{ overflow: 'auto', maxHeight: '52vh', textAlign: 'left' }}>
              <p style={{ margin: '0 0 10px' }}>
                Pilih satu atau beberapa catatan yang ingin ditambahkan.
              </p>
              <div style={{ display: 'grid', gap: 12 }}>
                {groupedCatatan.map((group) => (
                  <section
                    key={group.kategori}
                    style={{ padding: '0 0 8px', borderBottom: '1px solid var(--line)' }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: 'var(--brand)',
                        margin: '0 0 5px',
                      }}
                    >
                      {group.kategori}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 3 }}>
                      {group.items.map((c) => {
                        const teks = String(c.TEKS_CATATAN || '').trim();
                        const checked = selectedQuickNotes.includes(teks);
                        return (
                          <label
                            key={c.KODE || teks}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 8,
                              padding: '4px 2px',
                              cursor: 'pointer',
                              lineHeight: 1.4,
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(ev) => {
                                setSelectedQuickNotes((prev) =>
                                  ev.target.checked
                                    ? [...prev, teks]
                                    : prev.filter((item) => item !== teks)
                                );
                              }}
                              style={{ marginTop: 3, flex: '0 0 auto' }}
                            />
                            <span style={{ fontSize: 13 }}>{teks}</span>
                          </label>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </div>
            <div className="dialog-actions" style={{ justifyContent: 'space-between', gap: 8 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setQuickNoteModalIdx(null)}
              >
                Batal
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={applyQuickNotes}>
                Tambahkan ke Catatan
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
