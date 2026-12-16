import React, { useEffect, useMemo, useState } from 'react';
import { IconClose } from '../components/Icons';
import { PageSkeleton } from '../components/UiFeedback';
import { useSwrQuery } from '../hooks/useSwrQuery';
import { CACHE, apiCall } from '../services/api';
import type { BootstrapData, EvaluasiRecord, SimpeqUser } from '../types/simpeq';
import { decodeEntities, pickField, toYearMonth } from '../utils/format';

interface EvaluasiPageProps {
  user: SimpeqUser;
  bootstrap: BootstrapData;
  onToast: (msg: string, isError?: boolean) => void;
  onAlert: (msg: string, title?: string) => Promise<void>;
  onConfirm: (msg: string, title?: string) => Promise<boolean>;
}

interface EvalRowDraft {
  ketercapaian: string;
  kendala: string;
  evalGuru: string;
  tindakLanjut: string;
  ajukanNaik: string;
}

function getOpsiEvaluasiWali(kelasJilid: string) {
  const kelas = String(kelasJilid || '').toUpperCase();
  const isJuzAmma = kelas.includes('JUZ AMMA') || kelas.includes('JUZ 30');
  const isQuran = kelas.includes('QURAN') || kelas.includes('AL-QURAN') || kelas.includes('INTENSIF');

  const kendala = isJuzAmma
    ? [
        'Hafalan Juz 30 belum lancar dan masih membutuhkan bantuan.',
        'Masih terdapat ayat atau urutan surat yang tertukar.',
        'Hafalan surat yang telah dipelajari perlu diperkuat melalui murojaah.',
        'Setoran hafalan belum konsisten.',
        'Target hafalan bulan ini belum tercapai.',
        'Santri masih memerlukan pendampingan untuk menjaga kelancaran hafalan.',
        'Murojaah mandiri di rumah belum dilakukan secara rutin.',
      ]
    : isQuran
    ? [
        'Kelancaran bacaan Al-Qur’an masih perlu ditingkatkan.',
        'Ketepatan makharijul huruf dan sifat huruf masih perlu diperkuat.',
        'Penerapan hukum tajwid dalam bacaan belum konsisten.',
        'Pemahaman dan penerapan materi gharib masih perlu bimbingan.',
        'Hafalan ayat atau surat yang menjadi target belum lancar.',
        'Murojaah hafalan sebelumnya belum dilakukan secara konsisten.',
        'Capaian bacaan atau hafalan bulan ini belum sesuai target.',
      ]
    : [
        'Kelancaran membaca masih perlu ditingkatkan.',
        'Pengenalan dan ketepatan pelafalan huruf hijaiyah masih perlu penguatan.',
        'Penerapan makharijul huruf dan sifat huruf masih perlu bimbingan.',
        'Penerapan hukum tajwid belum konsisten.',
        'Panjang pendek bacaan (mad) masih perlu diperbaiki.',
        'Santri masih memerlukan contoh atau tuntunan guru saat membaca.',
        'Konsistensi latihan membaca di rumah masih perlu ditingkatkan.',
      ];

  const kesimpulan = [
    'Menunjukkan perkembangan belajar yang sangat baik dan mencapai target pembelajaran.',
    'Menunjukkan perkembangan belajar yang baik dan cukup konsisten.',
    'Mengalami peningkatan, meskipun masih memerlukan penguatan pada beberapa materi.',
    'Perkembangan belajar belum sepenuhnya sesuai target dan masih memerlukan pendampingan.',
    'Memerlukan perhatian dan pendampingan lebih lanjut agar capaian belajar meningkat.',
  ];

  const tindakLanjut = isJuzAmma
    ? [
        'Menambah waktu murojaah untuk memperkuat hafalan Juz 30.',
        'Mengulang surat dan ayat yang masih sering tertukar.',
        'Memberikan target hafalan secara bertahap sesuai kemampuan santri.',
        'Melakukan simakan hafalan secara rutin dan mencatat kelancarannya.',
        'Mendorong murojaah harian bersama orang tua di rumah.',
        'Memberikan pendampingan khusus pada hafalan yang belum lancar.',
      ]
    : isQuran
    ? [
        'Memberikan latihan membaca Al-Qur’an secara rutin dengan memperhatikan tartil.',
        'Memberikan penguatan makharijul huruf, sifat huruf, dan hukum tajwid.',
        'Mengulang materi gharib yang belum dikuasai.',
        'Menetapkan target bacaan atau hafalan secara bertahap.',
        'Meningkatkan intensitas murojaah dan simakan hafalan.',
        'Mendorong pendampingan latihan membaca dan murojaah bersama orang tua.',
      ]
    : [
        'Memberikan bimbingan tambahan pada materi Tilawati yang belum dikuasai.',
        'Melakukan pengulangan halaman atau pokok bahasan secara bertahap.',
        'Memberikan latihan kelancaran membaca dengan pendampingan guru.',
        'Memperkuat latihan makharijul huruf dan penerapan tajwid.',
        'Mendorong latihan membaca secara rutin bersama orang tua di rumah.',
        'Memantau perkembangan bacaan pada pertemuan pembelajaran berikutnya.',
      ];

  return { kendala, kesimpulan, tindakLanjut };
}

export const EvaluasiPage: React.FC<EvaluasiPageProps> = ({
  user,
  bootstrap,
  onToast,
  onAlert,
  onConfirm,
}) => {
  const defaultPeriode = toYearMonth(bootstrap.settings?.ACTIVE_PERIOD || new Date());
  const [periode, setPeriode] = useState<string>(defaultPeriode);
  const [drafts, setDrafts] = useState<Record<string, EvalRowDraft>>({});
  const [submittingMode, setSubmittingMode] = useState<'Draft' | 'Dikirim' | null>(null);
  const [opsiModal, setOpsiModal] = useState<{
    idSantri: string;
    category: 'kendala' | 'kesimpulan' | 'tindakLanjut';
    title: string;
    items: string[];
    multi: boolean;
    selected: string[];
  } | null>(null);

  const { data, loading, error, refetch } = useSwrQuery<{
    ok: boolean;
    data?: EvaluasiRecord[];
    rows?: EvaluasiRecord[];
  }>('getEvaluasi', { periode }, { freshMs: 15000 });

  const list = useMemo(
    () => (Array.isArray(data?.data) ? data.data : Array.isArray(data?.rows) ? data.rows : []),
    [data]
  );

  useEffect(() => {
    const next: Record<string, EvalRowDraft> = {};
    list.forEach((r) => {
      const idSantri = decodeEntities(pickField(r, ['santri.ID_SANTRI', 'ID_SANTRI', 'evaluasi.ID_SANTRI'], ''));
      if (!idSantri) return;
      const kelasJilid = decodeEntities(
        pickField(r, ['santri.KELAS_JILID', 'KELAS_JILID', 'JILID', 'evaluasi.JILID'], '-')
      );
      const isTilawati = kelasJilid.toUpperCase().startsWith('TILAWATI');
      const ketercapaian = isTilawati
        ? r.tuntas44 === true
          ? 'Tuntas'
          : 'Dalam Proses'
        : decodeEntities(pickField(r, ['evaluasi.KETERCAPAIAN', 'KETERCAPAIAN', 'REKOMENDASI_WALI'], 'Dalam Proses'));
      const savedAjukan = decodeEntities(pickField(r, ['evaluasi.AJUKAN_NAIK', 'AJUKAN_NAIK'], ''));
      const ajukanNaik = isTilawati
        ? ketercapaian === 'Tuntas'
          ? savedAjukan === 'Ajukan Ujian' || savedAjukan === 'Ya'
            ? 'Ajukan Ujian'
            : 'Diulang/Pendalaman'
          : 'Tidak / Lanjut'
        : savedAjukan || (r.tuntas44 ? 'Ya' : 'Tidak');

      next[idSantri] = {
        ketercapaian,
        kendala: decodeEntities(pickField(r, ['evaluasi.KENDALA', 'KENDALA'], '')),
        evalGuru: decodeEntities(pickField(r, ['evaluasi.EVALUASI_GURU', 'EVALUASI_GURU', 'CATATAN_EVALUASI'], '')),
        tindakLanjut: decodeEntities(pickField(r, ['evaluasi.TINDAK_LANJUT', 'TINDAK_LANJUT'], '')),
        ajukanNaik,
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

  if (user.role === 'KEPALA_SEKOLAH') {
    return (
      <>
        <div className="page-head">
          <div>
            <h1>Monitoring Evaluasi Bulanan</h1>
            <p>Tampilan baca-saja evaluasi yang diisi atau dikirim oleh Wali Kelas.</p>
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
            <div className="panel-title">Daftar Evaluasi ({list.length})</div>
            <span className="small">Periode {periode}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Santri</th>
                  <th>Jilid</th>
                  <th>Rata-rata</th>
                  <th>Ketercapaian/Rekomendasi</th>
                  <th>Catatan Wali Kelas</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {list.length ? (
                  list.map((r, idx) => {
                    const s = r.santri;
                    const e = r.evaluasi || r;
                    const rev = r.review || null;
                    const nilai =
                      e.RATA_RATA_NILAI || e.RATA_RATA_HITUNG || r.rataRataHitung || r.RATA_RATA_NILAI || '-';
                    const rekom =
                      e.REKOMENDASI_WALI ||
                      e.KETERCAPAIAN ||
                      e.TINDAK_LANJUT ||
                      r.REKOMENDASI_WALI ||
                      r.KETERCAPAIAN ||
                      '-';
                    const cat = e.CATATAN_EVALUASI || e.EVALUASI_GURU || r.CATATAN_EVALUASI || r.EVALUASI_GURU || '-';
                    const status = e.STATUS_KIRIM || r.STATUS_KIRIM || 'Belum Diisi';
                    return (
                      <tr key={s?.ID_SANTRI || r.ID_SANTRI || idx}>
                        <td>
                          <strong>{s?.NAMA_SANTRI || r.NAMA_SANTRI || '-'}</strong>
                        </td>
                        <td>
                          <strong>{s?.KELAS_JILID || r.KELAS_JILID || '-'}</strong>
                        </td>
                        <td>
                          <strong>{nilai}</strong>
                        </td>
                        <td>{rekom}</td>
                        <td>{cat}</td>
                        <td>
                          <span className={`badge ${status === 'Dikirim' ? 'badge-info' : 'badge-muted'}`}>
                            {status}
                          </span>
                          {rev && (rev.KEPUTUSAN_KS || rev.KEPUTUSAN) && (
                            <>
                              <br />
                              <span className="small">{rev.KEPUTUSAN_KS || rev.KEPUTUSAN}</span>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                      Belum ada data evaluasi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  if (user.role !== 'WALI_KELAS') {
    return (
      <div className="panel">
        <div className="panel-body">Akses Evaluasi Bulanan tidak diizinkan.</div>
      </div>
    );
  }

  const updateDraft = (idSantri: string, field: keyof EvalRowDraft, value: string) => {
    setDrafts((prev) => ({
      ...prev,
      [idSantri]: {
        ...(prev[idSantri] || {
          ketercapaian: 'Dalam Proses',
          kendala: '',
          evalGuru: '',
          tindakLanjut: '',
          ajukanNaik: 'Tidak',
        }),
        [field]: value,
      },
    }));
  };

  const openOpsiModal = (
    idSantri: string,
    category: 'kendala' | 'kesimpulan' | 'tindakLanjut',
    kelasJilid: string
  ) => {
    const opsi = getOpsiEvaluasiWali(kelasJilid);
    const cfg = {
      kendala: { title: 'Pilih Kendala Belajar', items: opsi.kendala, multi: true, current: drafts[idSantri]?.kendala || '' },
      kesimpulan: { title: 'Pilih Kesimpulan Evaluasi', items: opsi.kesimpulan, multi: false, current: drafts[idSantri]?.evalGuru || '' },
      tindakLanjut: { title: 'Pilih Rekomendasi Tindak Lanjut', items: opsi.tindakLanjut, multi: true, current: drafts[idSantri]?.tindakLanjut || '' },
    }[category];
    const currentLines = cfg.current
      .split(/\n+/)
      .map((x) => x.replace(/^[-•]\s*/, '').trim())
      .filter(Boolean);
    const selected = cfg.items.filter((it) => currentLines.includes(it));

    setOpsiModal({
      idSantri,
      category,
      title: cfg.title,
      items: cfg.items,
      multi: cfg.multi,
      selected,
    });
  };

  const applyOpsiModal = () => {
    if (!opsiModal) return;
    const fieldKey: keyof EvalRowDraft =
      opsiModal.category === 'kendala'
        ? 'kendala'
        : opsiModal.category === 'kesimpulan'
        ? 'evalGuru'
        : 'tindakLanjut';

    if (!opsiModal.multi) {
      if (opsiModal.selected.length) {
        updateDraft(opsiModal.idSantri, fieldKey, opsiModal.selected[0]);
      }
    } else {
      const currentVal = drafts[opsiModal.idSantri]?.[fieldKey] || '';
      const currentLines = currentVal
        .split(/\n+/)
        .map((x) => x.replace(/^[-•]\s*/, '').trim())
        .filter(Boolean);
      const known = new Set(opsiModal.items);
      const manual = currentLines.filter((line) => !known.has(line));
      const merged = Array.from(new Set([...manual, ...opsiModal.selected])).join('\n');
      updateDraft(opsiModal.idSantri, fieldKey, merged);
    }
    setOpsiModal(null);
  };

  const handleSubmitEvaluasi = async (mode: 'Draft' | 'Dikirim') => {
    if (mode === 'Draft') {
      const ok = await onConfirm(
        'Simpan evaluasi sebagai Draft? Data masih dapat dilengkapi sebelum dikirim ke Kepala Sekolah.',
        'Simpan Draft Evaluasi'
      );
      if (!ok) return;
    }

    if (mode === 'Dikirim') {
      const incomplete: string[] = [];
      list.forEach((r) => {
        const idSantri = decodeEntities(pickField(r, ['santri.ID_SANTRI', 'ID_SANTRI', 'evaluasi.ID_SANTRI'], ''));
        const statusKirimVal = decodeEntities(pickField(r, ['evaluasi.STATUS_KIRIM', 'STATUS_KIRIM'], ''));
        const keputusanKS = decodeEntities(pickField(r, ['review.KEPUTUSAN', 'review.KEPUTUSAN_KS', 'KEPUTUSAN_KS'], ''));
        if (statusKirimVal === 'Dikirim' && keputusanKS !== '') return;
        const d = drafts[idSantri];
        const nama = decodeEntities(pickField(r, ['santri.NAMA_SANTRI', 'NAMA_SANTRI'], 'Santri'));
        if (!String(d?.evalGuru || '').trim() || !String(d?.tindakLanjut || '').trim()) {
          incomplete.push(nama);
        }
      });

      if (incomplete.length) {
        const daftar = incomplete.slice(0, 5).join(', ');
        const lainnya = incomplete.length > 5 ? ` dan ${incomplete.length - 5} santri lainnya` : '';
        await onAlert(
          `Lengkapi Kesimpulan Evaluasi dan Tindak Lanjut untuk: ${daftar}${lainnya}.`,
          'Evaluasi Belum Lengkap'
        );
        return;
      }

      const ok = await onConfirm(
        'Kirim evaluasi yang sudah lengkap ke Kepala Sekolah?',
        'Kirim Evaluasi Bulanan'
      );
      if (!ok) return;
    }

    setSubmittingMode(mode);
    try {
      const items = list
        .map((r) => {
          const idSantri = decodeEntities(pickField(r, ['santri.ID_SANTRI', 'ID_SANTRI', 'evaluasi.ID_SANTRI'], ''));
          const rataRata = decodeEntities(
            pickField(r, ['rataRataHitung', 'RATA_RATA_HITUNG', 'evaluasi.RATA_RATA_NILAI', 'RATA_RATA_NILAI'], '')
          );
          const kelasJilid = decodeEntities(
            pickField(r, ['santri.KELAS_JILID', 'KELAS_JILID', 'JILID'], '')
          );
          const isTilawati = kelasJilid.toUpperCase().startsWith('TILAWATI');
          const d = drafts[idSantri];
          return {
            ID_SANTRI: idSantri,
            RATA_RATA_NILAI: rataRata,
            KETERCAPAIAN: isTilawati
              ? r.tuntas44 === true
                ? 'Tuntas'
                : 'Dalam Proses'
              : d?.ketercapaian || 'Dalam Proses',
            KENDALA: d?.kendala || '',
            EVALUASI_GURU: d?.evalGuru || '',
            TINDAK_LANJUT: d?.tindakLanjut || '',
            AJUKAN_NAIK: d?.ajukanNaik || (isTilawati ? 'Tidak / Lanjut' : 'Tidak'),
          };
        })
        .filter((x) => x.ID_SANTRI);

      const res = await apiCall<{ ok: boolean; count: number }>('submitEvaluasi', {
        periode,
        statusKirim: mode,
        items,
      });
      CACHE.invalidatePrefixes([
        'getEvaluasi_',
        'getEvaluasiBulanan_',
        'getAntreanReview_',
        'getDashboard_',
        'getLaporanAkhirBulan_',
      ]);
      onToast(
        mode === 'Dikirim'
          ? `Berhasil mengirim ${res.count} evaluasi ke Kepala Sekolah.`
          : `Draft evaluasi (${res.count} santri) tersimpan.`
      );
      await refetch();
    } catch (err) {
      await onAlert(err instanceof Error ? err.message : String(err), 'Gagal Menyimpan Evaluasi');
    } finally {
      setSubmittingMode(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Evaluasi Akhir Bulan</h1>
          <p>Wali kelas mengisi hasil akhir dan mengirim ke Kepala Sekolah agar masuk antrean review KS.</p>
        </div>
        <div className="filters">
          <input
            type="month"
            className="filter-select"
            value={periode}
            onChange={(e) => setPeriode(toYearMonth(e.target.value))}
          />
          <button
            type="button"
            className="btn btn-outline"
            disabled={submittingMode !== null}
            onClick={() => handleSubmitEvaluasi('Draft')}
          >
            {submittingMode === 'Draft' ? 'Menyimpan...' : 'Simpan Draft'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={submittingMode !== null}
            onClick={() => handleSubmitEvaluasi('Dikirim')}
          >
            {submittingMode === 'Dikirim' ? 'Mengirim...' : 'Kirim ke Kepala Sekolah'}
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div className="panel-title">Formulir Evaluasi Santri Binaan ({list.length})</div>
          <span className="small">Periode {periode}</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Santri &amp; Jilid</th>
                <th>Masa Belajar &amp; Penanda</th>
                <th>Rata-rata Nilai</th>
                <th>Ketercapaian</th>
                <th>Kendala, Kesimpulan &amp; Tindak Lanjut</th>
                <th>Ajukan Naik</th>
                <th>Status Review KS</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((r) => {
                  const idSantri = decodeEntities(pickField(r, ['santri.ID_SANTRI', 'ID_SANTRI', 'evaluasi.ID_SANTRI'], ''));
                  const namaSantri = decodeEntities(pickField(r, ['santri.NAMA_SANTRI', 'NAMA_SANTRI', 'evaluasi.NAMA_SANTRI'], '-'));
                  const kelasJilid = decodeEntities(pickField(r, ['santri.KELAS_JILID', 'KELAS_JILID', 'JILID', 'evaluasi.JILID'], '-'));
                  const masaBelajar = Number(pickField(r, ['santri.MASA_BELAJAR_EFEKTIF', 'MASA_BELAJAR_EFEKTIF'], 0)) || 0;
                  const targetHari = Number(pickField(r, ['santri.TARGET_HARI_EFEKTIF', 'TARGET_HARI_EFEKTIF'], 104)) || 104;
                  const statusPerhatian = decodeEntities(pickField(r, ['santri.STATUS_PERHATIAN', 'STATUS_PERHATIAN'], 'Normal'));
                  const rataRata = decodeEntities(pickField(r, ['rataRataHitung', 'RATA_RATA_HITUNG', 'evaluasi.RATA_RATA_NILAI', 'RATA_RATA_NILAI'], '-'));
                  const isTilawatiEval = kelasJilid.toUpperCase().startsWith('TILAWATI');
                  const jumlahHalamanUnik = Number(pickField(r, ['jumlahHalamanUnik', 'JUMLAH_HALAMAN_UNIK'], 0)) || 0;
                  const maxHalamanTilawati = Number(pickField(r, ['maxHalamanTilawati', 'MAX_HALAMAN_TILAWATI'], 44)) || 44;
                  const statusKirimVal = decodeEntities(pickField(r, ['evaluasi.STATUS_KIRIM', 'STATUS_KIRIM'], ''));
                  const keputusanKS = decodeEntities(pickField(r, ['review.KEPUTUSAN', 'review.KEPUTUSAN_KS', 'KEPUTUSAN_KS'], ''));
                  const catatanKS = decodeEntities(pickField(r, ['review.CATATAN_KS', 'CATATAN_KS'], ''));
                  const locked = statusKirimVal === 'Dikirim' && keputusanKS !== '';
                  const showStatusChip =
                    statusKirimVal &&
                    statusKirimVal.toLowerCase() !== 'draft' &&
                    statusKirimVal.toLowerCase() !== 'belum diisi';

                  const d = drafts[idSantri] || {
                    ketercapaian: isTilawatiEval ? (r.tuntas44 ? 'Tuntas' : 'Dalam Proses') : 'Dalam Proses',
                    kendala: '',
                    evalGuru: '',
                    tindakLanjut: '',
                    ajukanNaik: 'Tidak',
                  };

                  const nilaiNum = Number(String(rataRata === '-' ? '' : rataRata).replace(',', '.'));
                  const perhatianAkademik =
                    statusPerhatian === 'Perhatian Khusus' || (rataRata !== '-' && Number.isFinite(nilaiNum) && nilaiNum <= 2);

                  return (
                    <tr key={idSantri}>
                      <td>
                        <strong>{namaSantri}</strong>
                        <br />
                        <span className="badge badge-info">{kelasJilid}</span>
                      </td>
                      <td>
                        {masaBelajar} / {targetHari} hr
                        <br />
                        {targetHari > 0 && masaBelajar > targetHari ? (
                          <span className="badge badge-danger">Melebihi Target</span>
                        ) : targetHari > 0 && targetHari - masaBelajar <= 14 ? (
                          <span className="badge badge-warning">Mendekati Target</span>
                        ) : (
                          <span className="badge badge-success">Normal</span>
                        )}
                        {perhatianAkademik && <span className="badge badge-danger">Perhatian Khusus</span>}
                      </td>
                      <td>
                        <strong>{rataRata}</strong>
                      </td>
                      <td>
                        {isTilawatiEval ? (
                          <>
                            <span
                              className={`badge ${
                                d.ketercapaian === 'Tuntas' ? 'badge-success' : 'badge-warning'
                              }`}
                            >
                              {d.ketercapaian}
                            </span>
                            <br />
                            <span className="small">
                              {jumlahHalamanUnik} / {maxHalamanTilawati} halaman
                            </span>
                          </>
                        ) : (
                          <select
                            className="form-control"
                            value={d.ketercapaian}
                            disabled={locked}
                            onChange={(e) => updateDraft(idSantri, 'ketercapaian', e.target.value)}
                          >
                            <option value="Dalam Proses">Dalam Proses</option>
                            <option value="Tercapai">Tercapai</option>
                            <option value="Belum Tercapai">Belum Tercapai</option>
                          </select>
                        )}
                      </td>
                      <td style={{ minWidth: 230 }}>
                        <textarea
                          className="form-control"
                          rows={2}
                          style={{ minHeight: 50, resize: 'vertical' }}
                          placeholder="Kendala belajar (jika ada)"
                          disabled={locked}
                          value={d.kendala}
                          onChange={(e) => updateDraft(idSantri, 'kendala', e.target.value)}
                        />
                        <div className="opsi-evaluasi-row">
                          <button
                            type="button"
                            className="btn btn-outline btn-opsi-evaluasi"
                            disabled={locked}
                            onClick={() => openOpsiModal(idSantri, 'kendala', kelasJilid)}
                          >
                            Pilih Kendala
                          </button>
                        </div>

                        <textarea
                          className="form-control"
                          rows={2}
                          style={{ minHeight: 50, resize: 'vertical' }}
                          placeholder="Kesimpulan evaluasi wali kelas..."
                          disabled={locked}
                          value={d.evalGuru}
                          onChange={(e) => updateDraft(idSantri, 'evalGuru', e.target.value)}
                        />
                        <div className="opsi-evaluasi-row">
                          <button
                            type="button"
                            className="btn btn-outline btn-opsi-evaluasi"
                            disabled={locked}
                            onClick={() => openOpsiModal(idSantri, 'kesimpulan', kelasJilid)}
                          >
                            Pilih Kesimpulan
                          </button>
                        </div>

                        <textarea
                          className="form-control"
                          rows={2}
                          style={{ minHeight: 50, resize: 'vertical' }}
                          placeholder="Rekomendasi tindak lanjut..."
                          disabled={locked}
                          value={d.tindakLanjut}
                          onChange={(e) => updateDraft(idSantri, 'tindakLanjut', e.target.value)}
                        />
                        <div className="opsi-evaluasi-row">
                          <button
                            type="button"
                            className="btn btn-outline btn-opsi-evaluasi"
                            disabled={locked}
                            onClick={() => openOpsiModal(idSantri, 'tindakLanjut', kelasJilid)}
                          >
                            Pilih Rekomendasi
                          </button>
                        </div>
                      </td>
                      <td>
                        {isTilawatiEval ? (
                          <select
                            className="form-control"
                            disabled={locked || d.ketercapaian !== 'Tuntas'}
                            value={d.ajukanNaik}
                            onChange={(e) => updateDraft(idSantri, 'ajukanNaik', e.target.value)}
                          >
                            <option value="Ajukan Ujian">Ajukan Ujian</option>
                            <option value="Diulang/Pendalaman">Diulang/Pendalaman</option>
                          </select>
                        ) : (
                          <select
                            className="form-control"
                            disabled={locked}
                            value={d.ajukanNaik}
                            onChange={(e) => updateDraft(idSantri, 'ajukanNaik', e.target.value)}
                          >
                            <option value="Tidak">Tidak / Lanjut</option>
                            <option value="Ya">Ya, Ajukan Naik</option>
                          </select>
                        )}
                      </td>
                      <td>
                        {showStatusChip && (
                          <>
                            <span className="badge badge-warning">{statusKirimVal}</span>
                            <br />
                          </>
                        )}
                        {keputusanKS ? (
                          <>
                            <span className="badge badge-success">KS: {keputusanKS}</span>
                            <br />
                            <span className="small">{catatanKS}</span>
                          </>
                        ) : (
                          <span className="small">Menunggu review</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)', padding: 28 }}>
                    Belum ada data santri aktif untuk periode {periode}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Opsi Evaluasi */}
      {opsiModal && (
        <div
          className="eval-option-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpsiModal(null);
          }}
        >
          <div className="eval-option-dialog" role="dialog" aria-modal="true">
            <div className="eval-option-head">
              <div>
                <strong>{opsiModal.title}</strong>
                <small>
                  {opsiModal.multi
                    ? 'Pilih satu atau beberapa opsi yang sesuai.'
                    : 'Pilih satu kesimpulan utama.'}
                </small>
              </div>
              <button
                type="button"
                className="eval-option-close"
                onClick={() => setOpsiModal(null)}
                aria-label="Tutup"
              >
                <IconClose />
              </button>
            </div>
            <div className="eval-option-list">
              {opsiModal.items.map((item) => {
                const checked = opsiModal.selected.includes(item);
                return (
                  <label key={item} className="eval-modal-option">
                    <input
                      type={opsiModal.multi ? 'checkbox' : 'radio'}
                      name={opsiModal.multi ? undefined : 'evalOpsiRadio'}
                      checked={checked}
                      onChange={(e) => {
                        setOpsiModal((prev) => {
                          if (!prev) return null;
                          if (!prev.multi) return { ...prev, selected: [item] };
                          return {
                            ...prev,
                            selected: e.target.checked
                              ? [...prev.selected, item]
                              : prev.selected.filter((x) => x !== item),
                          };
                        });
                      }}
                    />
                    <span>{item}</span>
                  </label>
                );
              })}
            </div>
            <div className="eval-option-foot">
              <span>{opsiModal.multi ? 'Bisa memilih lebih dari satu' : 'Satu pilihan saja'}</span>
              <div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpsiModal(null)}>
                  Batal
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={applyOpsiModal}>
                  Gunakan Pilihan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
