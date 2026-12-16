import React, { useMemo, useRef, useState } from 'react';
import { IconClose, IconDownload, IconPlus, IconSearch, IconUpload } from '../components/Icons';
import { AppModal, PageSkeleton, SantriBadges } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import { CACHE, apiCall } from '../services/api';
import type { BootstrapData, PerpindahanItem, SantriRecord, SetoranRecord, SimpeqUser } from '../types/simpeq';
import { ensureXlsxLoaded, parseImportFileRows } from '../utils/excel';
import {
  WA_CORRECTION_NUMBER,
  buildSafeWhatsAppUrl,
  decodeEntities,
  exportRowsToCsv,
  toYearMonth,
} from '../utils/format';

interface SantriPageProps {
  user: SimpeqUser;
  bootstrap: BootstrapData;
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
  onConfirm: (msg: string, title?: string) => Promise<boolean>;
}

const PEND_OPTIONS = [
  'TK',
  'Kelas 1',
  'Kelas 2',
  'Kelas 3',
  'Kelas 4',
  'Kelas 5',
  'Kelas 6',
  'Kelas 7',
  'Kelas 8',
  'Kelas 9',
];

export const SantriPage: React.FC<SantriPageProps> = ({
  user,
  bootstrap,
  onToast,
  onAlert,
  onConfirm,
}) => {
  const isWali = user.role === 'WALI_KELAS';
  const isAdmin = user.role === 'ADMIN';
  const canEdit = user.role === 'ADMIN' || user.role === 'KEPALA_SEKOLAH';

  const [statusFilter, setStatusFilter] = useState<string>('Aktif');
  const [jilidFilter, setJilidFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [importingWait, setImportingWait] = useState(false);
  const [excelBusy, setExcelBusy] = useState<'template' | 'import' | 'export' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modal states
  const [riwayatState, setRiwayatState] = useState<{
    open: boolean;
    nama: string;
    setoran: SetoranRecord[];
    perpindahan: PerpindahanItem[];
  }>({ open: false, nama: '', setoran: [], perpindahan: [] });
  const [loadingRiwayatId, setLoadingRiwayatId] = useState<string>('');

  const [adminModal, setAdminModal] = useState<{
    open: boolean;
    idSantri: string;
    nama: string;
    pendFormal: string;
    tglMasuk: string;
    jilid: string;
    pengampuVal: string;
    status: string;
    tglStatus: string;
    saving: boolean;
  } | null>(null);

  const [waliModal, setWaliModal] = useState<{
    open: boolean;
    idSantri: string;
    nama: string;
    pendFormal: string;
    tglMasuk: string;
    status: string;
    tglStatus: string;
    saving: boolean;
  } | null>(null);

  const [correctionModal, setCorrectionModal] = useState<{
    open: boolean;
    santri: SantriRecord;
    field: 'JILID/PROGRAM' | 'WALI_KELAS';
    proposed: string;
    note: string;
  } | null>(null);

  const effectiveStatus = isWali ? 'Aktif' : statusFilter;
  const { data, loading, error, refetch } = useSwrQuery<{ ok: boolean; data: SantriRecord[] }>(
    'getMasterSantri',
    { status: effectiveStatus, jilid: jilidFilter },
    { freshMs: 15000 }
  );

  const santriList = useMemo(() => (Array.isArray(data?.data) ? data.data : []), [data]);
  const jilidList = bootstrap.jilidOrder || [];
  const pengampuList = bootstrap.pengampuList || [];

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('id-ID');
    if (!q) return santriList;
    return santriList.filter((s) => {
      const blob = [
        s.ID_SANTRI,
        s.NAMA_SANTRI,
        s.PENDIDIKAN_FORMAL,
        s.KELAS_JILID,
        s.NAMA_PENGAMPU,
        s.STATUS_SANTRI,
      ]
        .map((v) => String(v || ''))
        .join(' ')
        .toLocaleLowerCase('id-ID');
      return blob.includes(q);
    });
  }, [santriList, searchQuery]);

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

  const handleDownloadTemplate = async () => {
    setExcelBusy('template');
    try {
      const defaultPengampu = pengampuList[0]?.namaPengampu || '';
      const sampleRows = [
        {
          ID_SANTRI: '',
          NAMA_SANTRI: 'Contoh Nama Santri',
          PENDIDIKAN_FORMAL: 'Kelas 1',
          TANGGAL_MASUK: new Date().toISOString().slice(0, 10),
          KELAS_JILID: 'TILAWATI 1',
          NAMA_PENGAMPU: defaultPengampu,
          STATUS_SANTRI: 'Aktif',
        },
      ];
      const ready = await ensureXlsxLoaded();
      if (ready && window.XLSX) {
        const ws = window.XLSX.utils.json_to_sheet(sampleRows);
        const wb = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(wb, ws, 'Template_Master_Santri');
        window.XLSX.writeFile(wb, 'Template_Master_Santri_SIMPEQ.xlsx');
      } else {
        exportRowsToCsv(sampleRows, 'Template_Master_Santri_SIMPEQ.csv');
      }
    } finally {
      setExcelBusy(null);
    }
  };

  const handleExportExcel = async () => {
    if (!santriList.length) {
      await onAlert('Tidak ada data santri untuk diexport.');
      return;
    }
    setExcelBusy('export');
    try {
      const rows = santriList.map((s) => ({
        ID_SANTRI: s.ID_SANTRI,
        NAMA_SANTRI: s.NAMA_SANTRI,
        PENDIDIKAN_FORMAL: s.PENDIDIKAN_FORMAL,
        TANGGAL_MASUK: s.TANGGAL_MASUK_STR || '',
        KELAS_JILID: s.KELAS_JILID,
        NAMA_PENGAMPU: s.NAMA_PENGAMPU || '',
        STATUS_SANTRI: s.STATUS_SANTRI || 'Aktif',
        MASA_BELAJAR_EFEKTIF: s.MASA_BELAJAR_EFEKTIF ?? 0,
        TARGET_HARI_EFEKTIF: s.TARGET_HARI_EFEKTIF ?? 0,
      }));
      const ready = await ensureXlsxLoaded();
      if (ready && window.XLSX) {
        const ws = window.XLSX.utils.json_to_sheet(rows);
        const wb = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(wb, ws, 'Master_Santri');
        window.XLSX.writeFile(wb, `Master_Santri_SIMPEQ_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } else {
        exportRowsToCsv(rows, 'Master_Santri_SIMPEQ.csv');
      }
    } finally {
      setExcelBusy(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setExcelBusy('import');
    try {
      const parsedRows = await parseImportFileRows(file);
      const importFields = [
        { key: 'NAMA_SANTRI', label: 'Nama Santri' },
        { key: 'PENDIDIKAN_FORMAL', label: 'Pendidikan Formal' },
        { key: 'TANGGAL_MASUK', label: 'Tanggal Masuk' },
        { key: 'KELAS_JILID', label: 'Kelas/Jilid' },
        { key: 'NAMA_PENGAMPU', label: 'Wali Kelas/Pengampu' },
        { key: 'STATUS_SANTRI', label: 'Status Santri' },
      ];

      const nonEmptyRows = parsedRows
        .map((r, idx) => ({ row: r, excelRow: idx + 2 }))
        .filter((x) => importFields.some((f) => String(x.row[f.key] ?? '').trim() !== ''));

      if (!nonEmptyRows.length) {
        await onAlert('File tidak memuat data santri. Pastikan setidaknya kolom NAMA_SANTRI terisi.');
        return;
      }

      if (nonEmptyRows.length > 500) {
        await onAlert('Maksimal 500 baris per sekali import.', 'Batas Import');
        return;
      }

      const incompleteRows = nonEmptyRows
        .map((x) => ({
          excelRow: x.excelRow,
          name: String(x.row.NAMA_SANTRI || '').trim() || '(Nama belum diisi)',
          missing: importFields
            .filter((f) => String(x.row[f.key] ?? '').trim() === '')
            .map((f) => f.label),
        }))
        .filter((x) => x.missing.length > 0);

      if (incompleteRows.length) {
        const details = incompleteRows
          .slice(0, 12)
          .map((x) => `Baris ${x.excelRow} - ${x.name}: kosong ${x.missing.join(', ')}`)
          .join('\n');
        const more =
          incompleteRows.length > 12 ? `\n...dan ${incompleteRows.length - 12} baris lainnya.` : '';
        const warning = `Ditemukan ${incompleteRows.length} baris data yang belum lengkap:\n\n${details}${more}\n\nJika dilanjutkan, kolom tanggal/jilid yang kosong akan diisi default atau mempertahankan nilai sebelumnya.`;
        if (!(await onConfirm(warning, 'Peringatan Kelengkapan Data'))) return;
      }

      setImportingWait(true);
      try {
        const res = await apiCall<{ ok: boolean; importedCount: number }>('importSantriBatch', {
          items: nonEmptyRows.map((x) => x.row),
        });
        CACHE.invalidatePrefixes([
          'getMasterSantri_',
          'getDashboard_',
          'getSetoranMingguan_',
          'getEvaluasi_',
          'getEvaluasiBulanan_',
          'getLaporanAkhirBulan_',
          'getRiwayatSantri_',
        ]);
        onToast(`Berhasil mengimport ${res.importedCount} data santri.`);
        await refetch();
      } finally {
        setImportingWait(false);
      }
    } catch (err) {
      await onAlert(
        `Gagal import file: ${err instanceof Error ? err.message : String(err)}`,
        'Kesalahan Import'
      );
    } finally {
      setExcelBusy(null);
    }
  };

  const openAdminEditModal = (s: SantriRecord | null) => {
    const currentPend = s?.PENDIDIKAN_FORMAL ? String(s.PENDIDIKAN_FORMAL).trim() : 'Kelas 1';
    const matchedPengampu = pengampuList.find((p) => p.namaPengampu === s?.NAMA_PENGAMPU);
    const defaultPengampuVal = matchedPengampu
      ? `${matchedPengampu.idPengampu}|${matchedPengampu.namaPengampu}`
      : pengampuList[0]
      ? `${pengampuList[0].idPengampu}|${pengampuList[0].namaPengampu}`
      : '|';
    const rawStatus = s?.STATUS_SANTRI === 'Keluar/Mutasi' ? 'Tidak Aktif' : s?.STATUS_SANTRI || 'Aktif';

    setAdminModal({
      open: true,
      idSantri: s?.ID_SANTRI || '',
      nama: s?.NAMA_SANTRI || '',
      pendFormal: currentPend,
      tglMasuk: s?.TANGGAL_MASUK_STR || new Date().toISOString().slice(0, 10),
      jilid: s?.KELAS_JILID || jilidList[0] || 'TILAWATI 1',
      pengampuVal: defaultPengampuVal,
      status: rawStatus,
      tglStatus: s?.TANGGAL_STATUS || '',
      saving: false,
    });
  };

  const handleSaveAdminModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminModal) return;
    const [idPengampu = '', namaPengampu = ''] = (adminModal.pengampuVal || '|').split('|');
    setAdminModal((prev) => (prev ? { ...prev, saving: true } : null));
    try {
      await apiCall('saveSantri', {
        ID_SANTRI: adminModal.idSantri,
        NAMA_SANTRI: adminModal.nama,
        PENDIDIKAN_FORMAL: adminModal.pendFormal,
        TANGGAL_MASUK: adminModal.tglMasuk,
        KELAS_JILID: adminModal.jilid,
        ID_PENGAMPU: idPengampu,
        NAMA_PENGAMPU: namaPengampu,
        STATUS_SANTRI: adminModal.status,
        TANGGAL_STATUS: adminModal.tglStatus,
      });
      CACHE.invalidatePrefixes([
        'getMasterSantri_',
        'getDashboard_',
        'getSetoranMingguan_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
        'getRiwayatSantri_',
      ]);
      setAdminModal(null);
      onToast('Data santri berhasil disimpan.');
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menyimpan');
      setAdminModal((prev) => (prev ? { ...prev, saving: false } : null));
    }
  };

  const openWaliEditModal = (s: SantriRecord) => {
    const currentPend = s.PENDIDIKAN_FORMAL ? String(s.PENDIDIKAN_FORMAL).trim() : 'Kelas 1';
    setWaliModal({
      open: true,
      idSantri: s.ID_SANTRI,
      nama: s.NAMA_SANTRI || '',
      pendFormal: currentPend,
      tglMasuk: s.TANGGAL_MASUK_STR || '',
      status: s.STATUS_SANTRI || 'Aktif',
      tglStatus: s.TANGGAL_STATUS || '',
      saving: false,
    });
  };

  const handleSaveWaliModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waliModal) return;
    if (waliModal.status === 'Tidak Aktif' && !waliModal.tglStatus) {
      await onAlert('Tanggal perubahan menjadi Tidak Aktif wajib diisi.');
      return;
    }
    setWaliModal((prev) => (prev ? { ...prev, saving: true } : null));
    try {
      await apiCall('saveSantri', {
        ID_SANTRI: waliModal.idSantri,
        NAMA_SANTRI: waliModal.nama,
        PENDIDIKAN_FORMAL: waliModal.pendFormal,
        TANGGAL_MASUK: waliModal.tglMasuk,
        STATUS_SANTRI: waliModal.status,
        TANGGAL_STATUS: waliModal.tglStatus,
      });
      CACHE.invalidatePrefixes([
        'getMasterSantri_',
        'getDashboard_',
        'getSetoranMingguan_',
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getLaporanAkhirBulan_',
        'getRiwayatSantri_',
      ]);
      setWaliModal(null);
      onToast('Data santri berhasil diperbarui.');
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menyimpan');
      setWaliModal((prev) => (prev ? { ...prev, saving: false } : null));
    }
  };

  const handleViewRiwayat = async (s: SantriRecord) => {
    setLoadingRiwayatId(s.ID_SANTRI);
    try {
      const res = await apiCall<{
        ok: boolean;
        setoran: SetoranRecord[];
        perpindahan: PerpindahanItem[];
      }>('getRiwayatSantri', { idSantri: s.ID_SANTRI });
      setRiwayatState({
        open: true,
        nama: s.NAMA_SANTRI,
        setoran: res.setoran || [],
        perpindahan: res.perpindahan || [],
      });
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Memuat Riwayat');
    } finally {
      setLoadingRiwayatId('');
    }
  };

  const buildCorrectionMessage = () => {
    if (!correctionModal) return { message: '', url: '#' };
    const s = correctionModal.santri;
    const current =
      correctionModal.field === 'WALI_KELAS' ? s.NAMA_PENGAMPU || '' : s.KELAS_JILID || '';
    const fieldLabel = correctionModal.field === 'WALI_KELAS' ? 'Wali Kelas' : 'Jilid/Program';
    const reporter = decodeEntities(user.namaUser || user.username) || 'Wali Kelas';
    const notePart = correctionModal.note.trim() ? `\nCatatan: ${correctionModal.note.trim()}` : '';
    const message = `LAPORAN KOREKSI DATA SANTRI SIMPEQ\n\nNama Santri: ${s.NAMA_SANTRI || ''}\nID Santri: ${s.ID_SANTRI || ''}\n\nKolom: ${fieldLabel}\nData saat ini: ${current || '(kosong)'}\nData seharusnya: ${correctionModal.proposed.trim()}\n\nPelapor: ${reporter}${notePart}\n\nMohon ditindaklanjuti oleh Admin/Kepala.`;
    return {
      message,
      url: buildSafeWhatsAppUrl(WA_CORRECTION_NUMBER, message),
    };
  };

  const correctionPayload = buildCorrectionMessage();
  const pendChoices = (val: string) =>
    val && !PEND_OPTIONS.includes(val) ? [val, ...PEND_OPTIONS] : PEND_OPTIONS;

  return (
    <>
      {importingWait && (
        <div className="import-wait-overlay" aria-live="polite" aria-busy="true">
          <div className="import-wait-card">
            <div className="import-wait-spinner" />
            <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>Sedang Mengimpor Data Santri</h3>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13, lineHeight: 1.55 }}>
              Mohon tunggu. Sistem sedang memproses data.
              <br />
              Jangan menutup halaman atau mengulangi import.
            </p>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        style={{ display: 'none' }}
        onChange={handleImportFile}
      />

      <div className="page-head">
        <div>
          <h1>Daftar Santri ({santriList.length})</h1>
          <p>
            Indikator masa belajar dihitung 6 hari efektif per minggu di luar hari Minggu dan
            kalender libur.
          </p>
        </div>
        <div className="toolbar">
          {isAdmin && (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleDownloadTemplate}
                disabled={excelBusy !== null}
              >
                {excelBusy === 'template' ? <span className="simpeq-btn-spinner" /> : <IconDownload />}
                <span>Template</span>
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={excelBusy !== null}
              >
                {excelBusy === 'import' ? <span className="simpeq-btn-spinner" /> : <IconUpload />}
                <span>{excelBusy === 'import' ? 'Mengimpor...' : 'Import Excel'}</span>
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleExportExcel}
                disabled={excelBusy !== null}
              >
                {excelBusy === 'export' ? <span className="simpeq-btn-spinner" /> : <IconDownload />}
                <span>Export Excel</span>
              </button>
            </>
          )}
          {canEdit && (
            <button type="button" className="btn btn-primary" onClick={() => openAdminEditModal(null)}>
              <IconPlus />
              <span>Tambah Santri</span>
            </button>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="toolbar" style={{ width: '100%' }}>
            <div className="search-box">
              <IconSearch />
              <input
                type="search"
                className="form-control"
                placeholder="Cari nama, ID ..."
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  style={{ display: 'grid' }}
                  aria-label="Hapus pencarian"
                  onClick={() => setSearchQuery('')}
                >
                  <IconClose />
                </button>
              )}
            </div>
            {!isWali && (
              <select
                className="filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter Status"
              >
                <option value="Aktif">Status: Aktif</option>
                <option value="Tidak Aktif">Status: Tidak Aktif</option>
                <option value="ALL">Semua Status</option>
                <option value="Lulus">Status: Lulus</option>
              </select>
            )}
            <select
              className="filter-select"
              value={jilidFilter}
              onChange={(e) => setJilidFilter(e.target.value)}
              aria-label="Filter Jilid"
            >
              <option value="ALL">Semua Jilid/Program</option>
              {jilidList.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
            <span className="small tabular-num" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>
              {searchQuery.trim()
                ? `${filteredList.length} dari ${santriList.length} santri`
                : `${santriList.length} santri`}
            </span>
          </div>
        </div>

        <div className="table-wrap">
          <table className={user.role === 'KEPALA_SEKOLAH' ? 'monitoring-santri-table-ks' : undefined}>
            <thead>
              <tr>
                <th>ID &amp; Nama</th>
                <th>Pend. Formal</th>
                <th>Jilid/Program</th>
                <th>Wali Kelas</th>
                <th>Tgl Masuk</th>
                <th>Masa Belajar (6 hr/mgg)</th>
                <th>Penanda</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredList.length ? (
                filteredList.map((s) => {
                  const namaMissing = !String(s.NAMA_SANTRI || '').trim();
                  const pendMissing = !String(s.PENDIDIKAN_FORMAL || '').trim();
                  const jilidMissing = !String(s.KELAS_JILID || '').trim();
                  const pengampuMissing = !String(s.NAMA_PENGAMPU || '').trim();
                  const tglMissing = !String(s.TANGGAL_MASUK_STR || '').trim();

                  return (
                    <tr key={s.ID_SANTRI} className={s.MELEBIHI_TARGET ? 'row-alert' : undefined}>
                      <td className={namaMissing ? 'data-missing' : undefined}>
                        <strong>{s.NAMA_SANTRI || 'Belum diisi'}</strong>
                        <br />
                        <span className="mono" style={{ color: 'var(--muted)' }}>
                          {s.ID_SANTRI}
                        </span>
                        {s.STATUS_SANTRI && s.STATUS_SANTRI !== 'Aktif' && (
                          <span className="badge badge-muted">
                            {s.STATUS_SANTRI === 'Keluar/Mutasi' ? 'Tidak Aktif' : s.STATUS_SANTRI}
                          </span>
                        )}
                      </td>
                      <td className={pendMissing ? 'data-missing' : undefined}>
                        {s.PENDIDIKAN_FORMAL || 'Belum diisi'}
                      </td>
                      <td className={jilidMissing ? 'data-missing' : undefined}>
                        {s.KELAS_JILID ? <strong>{s.KELAS_JILID}</strong> : 'Belum diisi'}
                      </td>
                      <td className={pengampuMissing ? 'data-missing' : undefined}>
                        {s.NAMA_PENGAMPU || 'Belum diisi'}
                      </td>
                      <td className={tglMissing ? 'data-missing' : undefined}>
                        {s.TANGGAL_MASUK_STR || 'Belum diisi'}
                      </td>
                      <td>
                        <strong>{Number(s.MASA_BELAJAR_EFEKTIF || 0)} hari</strong> /{' '}
                        {Number(s.TARGET_HARI_EFEKTIF || 0)} hr
                        <br />
                        <span className="small">
                          (~{Number(s.ESTIMASI_MINGGU || 0)} minggu /{' '}
                          {Number(s.ESTIMASI_BULAN || 0).toLocaleString('id-ID', {
                            maximumFractionDigits: 1,
                          })}{' '}
                          bln)
                        </span>
                      </td>
                      <td>
                        <SantriBadges santri={s} />
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={loadingRiwayatId === s.ID_SANTRI}
                          onClick={() => handleViewRiwayat(s)}
                        >
                          {loadingRiwayatId === s.ID_SANTRI ? (
                            <span className="simpeq-btn-spinner" />
                          ) : (
                            'Riwayat'
                          )}
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ marginLeft: 4 }}
                            onClick={() => openAdminEditModal(s)}
                          >
                            Edit
                          </button>
                        )}
                        {isWali && (
                          <>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ marginLeft: 4 }}
                              onClick={() => openWaliEditModal(s)}
                            >
                              Edit Data
                            </button>
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              style={{ marginLeft: 4 }}
                              onClick={() =>
                                setCorrectionModal({
                                  open: true,
                                  santri: s,
                                  field: 'JILID/PROGRAM',
                                  proposed: '',
                                  note: '',
                                })
                              }
                            >
                              Koreksi
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)', padding: 32 }}>
                    Tidak ada data santri yang cocok dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Riwayat */}
      <AppModal
        open={riwayatState.open}
        title={`Riwayat Pembelajaran: ${riwayatState.nama}`}
        onClose={() => setRiwayatState((prev) => ({ ...prev, open: false }))}
      >
        <h4 style={{ marginBottom: 8, fontSize: 14, color: 'var(--brand)' }}>
          Riwayat Setoran Mingguan ({riwayatState.setoran.length})
        </h4>
        <div
          className="table-wrap"
          style={{ marginBottom: 16, border: '1px solid var(--line)', borderRadius: 10 }}
        >
          <table>
            <thead>
              <tr>
                <th>Periode</th>
                <th>Jilid</th>
                <th>Capaian</th>
                <th>Nilai</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {riwayatState.setoran.length ? (
                riwayatState.setoran.map((r, idx) => (
                  <tr key={r.ID_SETORAN || idx}>
                    <td>
                      {toYearMonth(r.PERIODE)} ({r.MINGGU})
                    </td>
                    <td>{r.JILID_SAAT_INPUT}</td>
                    <td>
                      {r.HALAMAN_AKHIR
                        ? `Hal ${r.HALAMAN_AWAL}-${r.HALAMAN_AKHIR}`
                        : `${r.SURAT || '-'} ${r.AYAT_AWAL || ''}-${r.AYAT_AKHIR || ''}`}
                    </td>
                    <td>
                      <strong>{r.NILAI || '-'}</strong>
                    </td>
                    <td>
                      {r.CATATAN_GURU || ''} {r.CATATAN_MANUAL || ''}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                    Belum ada riwayat setoran.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <h4 style={{ marginBottom: 8, fontSize: 14, color: 'var(--brand)' }}>
          Riwayat Perpindahan Jilid/Kelas ({riwayatState.perpindahan.length})
        </h4>
        <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 10 }}>
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Dari</th>
                <th>Ke</th>
                <th>Pengampu Baru</th>
              </tr>
            </thead>
            <tbody>
              {riwayatState.perpindahan.length ? (
                riwayatState.perpindahan.map((p, idx) => (
                  <tr key={p.ID_PERPINDAHAN || idx}>
                    <td>{String(p.TANGGAL_PERPINDAHAN).slice(0, 10)}</td>
                    <td>{p.JILID_SEBELUMNYA}</td>
                    <td>
                      <strong>{p.JILID_TUJUAN}</strong>
                    </td>
                    <td>{p.NAMA_PENGAMPU_SELANJUTNYA}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                    Belum ada perpindahan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AppModal>

      {/* Modal Tambah/Edit Admin & KS */}
      <AppModal
        open={Boolean(adminModal?.open)}
        title={adminModal?.idSantri ? 'Edit Data Santri' : 'Tambah Santri Baru'}
        onClose={() => setAdminModal(null)}
      >
        {adminModal && (
          <form onSubmit={handleSaveAdminModal}>
            <div className="form-group">
              <label>Nama Santri</label>
              <input
                className="form-control"
                value={adminModal.nama}
                onChange={(e) => setAdminModal({ ...adminModal, nama: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Pendidikan Formal</label>
              <select
                className="form-control"
                value={adminModal.pendFormal}
                onChange={(e) => setAdminModal({ ...adminModal, pendFormal: e.target.value })}
                required
              >
                {pendChoices(adminModal.pendFormal).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Tanggal Masuk Jilid/Kelas</label>
              <input
                type="date"
                className="form-control"
                value={adminModal.tglMasuk}
                onChange={(e) => setAdminModal({ ...adminModal, tglMasuk: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Kelas / Jilid Pembelajaran</label>
              <select
                className="form-control"
                value={adminModal.jilid}
                onChange={(e) => setAdminModal({ ...adminModal, jilid: e.target.value })}
              >
                {jilidList.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Wali Kelas Pengampu</label>
              <select
                className="form-control"
                value={adminModal.pengampuVal}
                onChange={(e) => setAdminModal({ ...adminModal, pengampuVal: e.target.value })}
              >
                {pengampuList.length ? (
                  pengampuList.map((p) => (
                    <option key={p.idPengampu + p.namaPengampu} value={`${p.idPengampu}|${p.namaPengampu}`}>
                      {p.namaPengampu}
                    </option>
                  ))
                ) : (
                  <option value="|">Belum ada Wali Kelas aktif</option>
                )}
              </select>
            </div>
            <div className="form-group">
              <label>Status Santri</label>
              <select
                className="form-control"
                value={adminModal.status}
                onChange={(e) => setAdminModal({ ...adminModal, status: e.target.value })}
              >
                <option value="Aktif">Aktif</option>
                <option value="Tidak Aktif">Tidak Aktif</option>
                <option value="Lulus">Lulus</option>
              </select>
            </div>
            {(adminModal.status === 'Tidak Aktif' || adminModal.status === 'Lulus') && (
              <div className="form-group">
                <label>Tanggal Perubahan Status</label>
                <input
                  type="date"
                  className="form-control"
                  value={adminModal.tglStatus}
                  onChange={(e) => setAdminModal({ ...adminModal, tglStatus: e.target.value })}
                  required
                />
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={adminModal.saving}>
              {adminModal.saving ? 'Menyimpan...' : 'Simpan Data Santri'}
            </button>
          </form>
        )}
      </AppModal>

      {/* Modal Edit Data Wali Kelas */}
      <AppModal
        open={Boolean(waliModal?.open)}
        title="Edit Data Santri (Wali Kelas)"
        onClose={() => setWaliModal(null)}
      >
        {waliModal && (
          <form onSubmit={handleSaveWaliModal}>
            <div className="form-group">
              <label>Nama Santri</label>
              <input
                className="form-control"
                value={waliModal.nama}
                onChange={(e) => setWaliModal({ ...waliModal, nama: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Pendidikan Formal</label>
              <select
                className="form-control"
                value={waliModal.pendFormal}
                onChange={(e) => setWaliModal({ ...waliModal, pendFormal: e.target.value })}
                required
              >
                {pendChoices(waliModal.pendFormal).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Tanggal Masuk Awal</label>
              <input
                type="date"
                className="form-control"
                value={waliModal.tglMasuk}
                onChange={(e) => setWaliModal({ ...waliModal, tglMasuk: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Status Santri</label>
              <select
                className="form-control"
                value={waliModal.status}
                onChange={(e) => setWaliModal({ ...waliModal, status: e.target.value })}
              >
                <option value="Aktif">Aktif</option>
                <option value="Tidak Aktif">Tidak Aktif</option>
              </select>
            </div>
            {waliModal.status === 'Tidak Aktif' && (
              <div className="form-group">
                <label>Tanggal Menjadi Tidak Aktif</label>
                <input
                  type="date"
                  className="form-control"
                  value={waliModal.tglStatus}
                  onChange={(e) => setWaliModal({ ...waliModal, tglStatus: e.target.value })}
                  required
                />
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={waliModal.saving}>
              {waliModal.saving ? 'Menyimpan...' : 'Simpan Data Santri'}
            </button>
          </form>
        )}
      </AppModal>

      {/* Modal Laporan Koreksi WhatsApp */}
      <AppModal
        open={Boolean(correctionModal?.open)}
        title="Laporan Koreksi Data Santri"
        onClose={() => setCorrectionModal(null)}
      >
        {correctionModal && (
          <>
            <div
              style={{
                background: 'var(--bg)',
                border: '1px solid var(--line)',
                borderRadius: 12,
                padding: '12px 14px',
                marginBottom: 14,
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 8, color: 'var(--ink-2)' }}>
                Identitas Santri (Data Referensi)
              </div>
              <div className="form-group">
                <label>Nama Santri</label>
                <input
                  className="form-control"
                  value={correctionModal.santri.NAMA_SANTRI || ''}
                  readOnly
                  disabled
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>ID Santri</label>
                <input
                  className="form-control mono"
                  value={correctionModal.santri.ID_SANTRI || ''}
                  readOnly
                  disabled
                />
              </div>
            </div>

            <div style={{ fontWeight: 700, marginBottom: 10, color: 'var(--brand)' }}>
              Data yang Dilaporkan
            </div>
            <div className="form-group">
              <label>Kolom yang dilaporkan</label>
              <select
                className="form-control"
                value={correctionModal.field}
                onChange={(e) =>
                  setCorrectionModal({
                    ...correctionModal,
                    field: e.target.value as 'JILID/PROGRAM' | 'WALI_KELAS',
                  })
                }
              >
                <option value="JILID/PROGRAM">Jilid/Program</option>
                <option value="WALI_KELAS">Wali Kelas</option>
              </select>
            </div>
            <div className="form-group">
              <label>Data saat ini</label>
              <input
                className="form-control"
                value={
                  correctionModal.field === 'WALI_KELAS'
                    ? correctionModal.santri.NAMA_PENGAMPU || ''
                    : correctionModal.santri.KELAS_JILID || ''
                }
                readOnly
              />
            </div>
            <div className="form-group">
              <label>Data yang seharusnya</label>
              <input
                className="form-control"
                placeholder="Tuliskan data yang benar"
                autoComplete="off"
                value={correctionModal.proposed}
                onChange={(e) => setCorrectionModal({ ...correctionModal, proposed: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Catatan (opsional)</label>
              <textarea
                className="form-control"
                rows={2}
                placeholder="Keterangan tambahan"
                value={correctionModal.note}
                onChange={(e) => setCorrectionModal({ ...correctionModal, note: e.target.value })}
              />
            </div>
            <div
              style={{
                fontSize: 12,
                color: 'var(--muted)',
                background: 'var(--surface-alt)',
                padding: '10px 12px',
                borderRadius: 10,
                marginBottom: 14,
              }}
            >
              Identitas santri disertakan sebagai referensi laporan ke WhatsApp Admin/Kepala.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a
                id="correctionDirectWaLink"
                href={correctionPayload.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={(ev) => {
                  if (!correctionModal.proposed.trim()) {
                    ev.preventDefault();
                    onToast('Data yang seharusnya wajib diisi.', true);
                    return;
                  }
                  onToast('Membuka WhatsApp Admin...');
                }}
              >
                Kirim Laporan via WhatsApp
              </a>
              <button
                type="button"
                className="btn btn-outline"
                onClick={async () => {
                  if (!correctionModal.proposed.trim()) {
                    onToast('Data yang seharusnya wajib diisi.', true);
                    return;
                  }
                  try {
                    await navigator.clipboard.writeText(correctionPayload.message);
                    onToast('Teks laporan berhasil disalin.');
                  } catch {
                    onToast('Gagal menyalin otomatis. Silakan salin manual.', true);
                  }
                }}
              >
                Salin Teks
              </button>
            </div>
          </>
        )}
      </AppModal>
    </>
  );
};
