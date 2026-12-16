export type UserRole = 'ADMIN' | 'KEPALA_SEKOLAH' | 'WALI_KELAS';

export type PageId =
  | 'dashboard'
  | 'santri'
  | 'monitoring'
  | 'evaluasi'
  | 'monitoring_bulanan'
  | 'review'
  | 'perpindahan'
  | 'target'
  | 'kalender'
  | 'users'
  | 'pengaturan'
  | 'laporan'
  | 'riwayat_pindah'
  | 'log';

export interface SimpeqUser {
  idUser: string;
  username: string;
  namaUser: string;
  role: UserRole;
  idPengampu?: string;
  passwordDiubah?: string;
  issuedAt?: number;
  expiresAt?: number;
}

export interface ReferensiItem {
  KODE: string;
  KATEGORI: string;
  NILAI: string;
  URUTAN?: number;
  STATUS?: string;
  KETERANGAN?: string;
}

export interface ReferensiCatatanItem {
  KODE: string;
  KATEGORI: string;
  TEKS_CATATAN: string;
  URUTAN?: number;
  STATUS?: string;
}

export interface TargetItem {
  ID_TARGET: string;
  JILID_KELAS: string;
  TARGET_BULAN: number;
  TARGET_HARI_EFEKTIF: number;
  STATUS?: string;
  KETERANGAN?: string;
}

export interface PengampuItem {
  idPengampu: string;
  namaPengampu: string;
  username?: string;
}

export interface BootstrapData {
  ok: boolean;
  user: SimpeqUser;
  referensi: ReferensiItem[];
  referensiCatatan: ReferensiCatatanItem[];
  targets: TargetItem[];
  pengampuList: PengampuItem[];
  settings: Record<string, string>;
  jilidOrder: string[];
}

export interface SantriRecord {
  ID_SANTRI: string;
  NAMA_SANTRI: string;
  PENDIDIKAN_FORMAL: string;
  TANGGAL_MASUK?: string;
  TANGGAL_MASUK_STR?: string;
  KELAS_JILID: string;
  ID_PENGAMPU?: string;
  NAMA_PENGAMPU?: string;
  STATUS_SANTRI?: string;
  TANGGAL_STATUS?: string;
  KETERANGAN_STATUS?: string;
  MASA_BELAJAR_EFEKTIF?: number;
  ESTIMASI_MINGGU?: number;
  ESTIMASI_BULAN?: string | number;
  TARGET_BULAN?: number;
  TARGET_HARI_EFEKTIF?: number;
  KETERCAPAIAN_TARGET?: string;
  STATUS_PERHATIAN?: string;
  STATUS_REVIEW?: string;
  STATUS_KENAIKAN?: string;
  MELEBIHI_TARGET?: boolean;
  PERHATIAN_TARGET?: boolean;
  PERHATIAN_KHUSUS?: boolean;
  STATUS_TARGET?: string;
  PENANDA_AKADEMIK?: string;
  RATA_RATA_NILAI?: string | number;
  rataRataNilai?: string | number;
  rataRata?: string | number;
}

export interface DashboardResponse {
  ok: boolean;
  periode: string;
  summary: {
    totalSantriAktif?: number;
    totalSetoranPeriode?: number;
    melebihiTarget?: number;
    perhatianKhusus?: number;
    antreanReviewKS?: number;
    sudahDireviewKS?: number;
    siapDipindahkan?: number;
  };
  perJilid?: Array<{ jilid: string; jumlah: number; melebihiTarget: number; perhatian: number }>;
  perPengampu?: Array<{
    namaPengampu: string;
    totalSantri: number;
    sudahEvaluasi: number;
    sudahDireview: number;
    perhatian: number;
  }>;
  alerts?: SantriRecord[];
}

export interface SetoranRecord {
  ID_SETORAN: string;
  ID_SANTRI: string;
  NAMA_SANTRI: string;
  JILID_SAAT_INPUT: string;
  ID_PENGAMPU?: string;
  PERIODE: string;
  MINGGU: string;
  TANGGAL?: string;
  HALAMAN_AWAL?: string | number;
  HALAMAN_AKHIR?: string | number;
  SURAT?: string;
  AYAT_AWAL?: string | number;
  AYAT_AKHIR?: string | number;
  BACAAN?: string;
  TAJWID?: string;
  GHARIB?: string;
  NILAI?: string | number;
  CATATAN_GURU?: string;
  CATATAN_MANUAL?: string;
}

export interface MonitoringRow {
  ID_SANTRI: string;
  NAMA_SANTRI: string;
  PENDIDIKAN_FORMAL?: string;
  KELAS_JILID: string;
  ID_PENGAMPU?: string;
  NAMA_PENGAMPU?: string;
  MASA_BELAJAR_EFEKTIF?: number;
  TARGET_HARI_EFEKTIF?: number;
  MELEBIHI_TARGET?: boolean;
  STATUS_PERHATIAN?: string;
  existing?: SetoranRecord | null;
  lastRecord?: SetoranRecord | null;
}

export interface EvaluasiRecord {
  ID_EVALUASI?: string;
  ID_SANTRI?: string;
  NAMA_SANTRI?: string;
  JILID?: string;
  JILID_SAAT_EVALUASI?: string;
  KELAS_JILID?: string;
  NAMA_PENGAMPU?: string;
  RATA_RATA_NILAI?: string | number;
  RATA_RATA_HITUNG?: string | number;
  KETERCAPAIAN?: string;
  REKOMENDASI_WALI?: string;
  KENDALA?: string;
  EVALUASI_GURU?: string;
  CATATAN_EVALUASI?: string;
  TINDAK_LANJUT?: string;
  AJUKAN_NAIK?: string;
  STATUS_KIRIM?: string;
  santri?: SantriRecord;
  evaluasi?: EvaluasiRecord | null;
  review?: ReviewRecord | null;
  rataRataHitung?: string | number;
  jumlahSetoran?: number;
  tuntas44?: boolean;
  jumlahHalamanUnik?: number;
  maxHalamanTilawati?: number;
  KEPUTUSAN_KS?: string;
  CATATAN_KS?: string;
  MASA_BELAJAR_EFEKTIF?: number;
  TARGET_HARI_EFEKTIF?: number;
}

export interface ReviewRecord {
  ID_REVIEW: string;
  ID_EVALUASI: string;
  ID_SANTRI: string;
  NAMA_SANTRI: string;
  PERIODE?: string;
  CATATAN_KS?: string;
  KEPUTUSAN?: string;
  KEPUTUSAN_KS?: string;
  PERSETUJUAN_NAIK?: string;
  STATUS_REVIEW?: string;
  STATUS_EKSEKUSI?: string;
  JILID_TUJUAN_DISETUJUI?: string;
}

export interface LiburItem {
  ID_LIBUR: string;
  TANGGAL?: string;
  TANGGAL_STR: string;
  NAMA_LIBUR: string;
  JENIS_LIBUR: string;
  KETERANGAN?: string;
}

export interface UserAccountItem {
  ID_USER: string;
  USERNAME: string;
  NAMA_USER: string;
  ROLE: UserRole;
  ID_PENGAMPU?: string;
  STATUS: string;
}

export interface PerpindahanItem {
  ID_PERPINDAHAN?: string;
  ID_SANTRI: string;
  NAMA_SANTRI: string;
  JILID_SEBELUMNYA: string;
  JILID_TUJUAN: string;
  PENGAMPU_SEBELUMNYA: string;
  NAMA_PENGAMPU_SELANJUTNYA: string;
  TANGGAL_PERPINDAHAN: string;
  CATATAN_PERPINDAHAN?: string;
}

export interface LogAktivitasItem {
  ID_LOG?: string;
  TANGGAL: string;
  USERNAME: string;
  ROLE: string;
  AKSI: string;
  MODUL: string;
  ID_DATA?: string;
  KETERANGAN: string;
}

export interface LaporanRow {
  ID_SANTRI: string;
  NAMA_SANTRI: string;
  PENDIDIKAN_FORMAL: string;
  KELAS_JILID: string;
  NAMA_PENGAMPU: string;
  MASA_BELAJAR_EFEKTIF: number;
  TARGET_HARI_EFEKTIF: number;
  KETERCAPAIAN?: string;
  REKOMENDASI_WALI?: string;
  RATA_RATA_NILAI?: string | number;
  KEPUTUSAN_KS?: string;
  CATATAN_KS?: string;
}
