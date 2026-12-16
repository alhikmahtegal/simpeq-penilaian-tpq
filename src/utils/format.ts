import type { SantriRecord } from '../types/simpeq';

export const WA_CORRECTION_NUMBER = '6285865831060';

export function decodeEntities(val: unknown): string {
  return String(val ?? '')
    .replace(/&amp;#183;/gi, '\u00B7')
    .replace(/&#183;/gi, '\u00B7')
    .replace(/&middot;/gi, '\u00B7')
    .replace(/&amp;#8212;/gi, '\u2014')
    .replace(/&#8212;/gi, '\u2014')
    .replace(/&mdash;/gi, '\u2014')
    .replace(/&amp;#8211;/gi, '\u2013')
    .replace(/&#8211;/gi, '\u2013')
    .replace(/&ndash;/gi, '\u2013')
    .replace(/&amp;#8226;/gi, '\u2022')
    .replace(/&#8226;/gi, '\u2022')
    .replace(/&bull;/gi, '\u2022')
    .replace(/&amp;/gi, '&')
    .trim();
}

export function toYearMonth(val?: unknown): string {
  const now = new Date();
  const fallback = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (!val) return fallback;
  const s = String(val).trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}`;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return fallback;
}

export function safeCsvCell(v: unknown): string {
  let s = String(v ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export function exportRowsToCsv(rows: Array<Record<string, unknown>>, filename: string): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0] || {});
  const csv = [headers.map(safeCsvCell).join(',')]
    .concat(rows.map((r) => headers.map((h) => safeCsvCell(r[h])).join(',')))
    .join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportMatrixToCsv(headers: string[], rows: Array<Array<unknown>>, filename: string): void {
  const csv = [headers.map(safeCsvCell).join(',')]
    .concat(rows.map((r) => r.map((cell) => safeCsvCell(cell)).join(',')))
    .join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickField<T = unknown>(obj: unknown, keys: string[], fallback: T): T {
  if (!obj || typeof obj !== 'object') return fallback;
  for (const k of keys) {
    const parts = k.split('.');
    let cur: unknown = obj;
    let found = true;
    for (const p of parts) {
      if (
        cur &&
        typeof cur === 'object' &&
        Object.prototype.hasOwnProperty.call(cur, p) &&
        (cur as Record<string, unknown>)[p] !== undefined &&
        (cur as Record<string, unknown>)[p] !== null &&
        String((cur as Record<string, unknown>)[p]) !== ''
      ) {
        cur = (cur as Record<string, unknown>)[p];
      } else {
        found = false;
        break;
      }
    }
    if (found) return cur as T;
  }
  return fallback;
}

export function isPerhatianKhusus(s: SantriRecord | null | undefined): boolean {
  if (!s) return false;
  const explicit =
    s.STATUS_PERHATIAN === 'Perhatian Khusus' ||
    s.PERHATIAN_KHUSUS === true ||
    s.PENANDA_AKADEMIK === 'Perhatian Khusus';
  if (explicit) return true;
  const raw = s.rataRataNilai ?? s.RATA_RATA_NILAI ?? s.rataRata ?? null;
  if (raw === null || raw === '' || raw === '-') return false;
  const n = Number(String(raw).replace(',', '.'));
  return Number.isFinite(n) && n <= 2;
}

export function sanitizeSpreadsheetRow(raw: Record<string, unknown>): Record<string, string | number> {
  const clean: Record<string, string | number> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const key of Object.keys(raw)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const val = raw[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      clean[key] = val;
    } else if (val !== undefined && val !== null) {
      clean[key] = String(val);
    } else {
      clean[key] = '';
    }
  }
  return clean;
}

export function buildSafeWhatsAppUrl(phoneDigits: string, message: string): string {
  const digits = String(phoneDigits || '').replace(/[^0-9]/g, '');
  if (!digits) return '#';
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
