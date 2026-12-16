import { sanitizeSpreadsheetRow } from './format';

interface XlsxApi {
  utils: {
    json_to_sheet: (data: Array<Record<string, unknown>>) => unknown;
    book_new: () => unknown;
    book_append_sheet: (wb: unknown, ws: unknown, name: string) => void;
    sheet_to_json: (ws: unknown, opts?: { defval?: unknown }) => Array<Record<string, unknown>>;
  };
  writeFile: (wb: unknown, filename: string) => void;
  read: (buf: ArrayBuffer, opts: { type: 'array' }) => { SheetNames: string[]; Sheets: Record<string, unknown> };
}

declare global {
  interface Window {
    XLSX?: XlsxApi;
  }
}

let xlsxLoaderPromise: Promise<boolean> | null = null;

export function ensureXlsxLoaded(): Promise<boolean> {
  if (typeof window !== 'undefined' && window.XLSX) {
    return Promise.resolve(true);
  }
  if (xlsxLoaderPromise) return xlsxLoaderPromise;

  xlsxLoaderPromise = new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.crossOrigin = 'anonymous';
    s.async = true;
    s.onload = () => resolve(Boolean(window.XLSX));
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });

  return xlsxLoaderPromise;
}

export async function parseImportFileRows(file: File): Promise<Array<Record<string, string | number>>> {
  const ready = await ensureXlsxLoaded();
  if (ready && window.XLSX && !file.name.toLowerCase().endsWith('.csv')) {
    const buf = await file.arrayBuffer();
    const wb = window.XLSX.read(buf, { type: 'array' });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const rawRows = window.XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
    return rawRows.map(sanitizeSpreadsheetRow);
  }

  const text = await file.text();
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = cols[idx] ?? '';
    });
    return sanitizeSpreadsheetRow(obj);
  });
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}
