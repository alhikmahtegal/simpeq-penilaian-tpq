const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbyklRUgi4hWT2aMTVUrxuqVrOIWXMDrEGQAIXS5ixKmzQzlTDykPyaH5Dz2oc8WJSqf/exec';

function resolveGasUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GAS_WEB_APP_URL
      ? String(import.meta.env.VITE_GAS_WEB_APP_URL).trim()
      : '';
  const candidate = envUrl || DEFAULT_GAS_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' && parsed.hostname === 'script.google.com') {
      return parsed.toString();
    }
  } catch {
    // Fallback to validated default GAS Web App URL
  }
  return DEFAULT_GAS_URL;
}

export const GAS_WEB_APP_URL = resolveGasUrl();

export const CACHE_TTL: Record<string, number> = {
  getBootstrap: 120000,
  getDashboard: 20000,
  getMasterSantri: 30000,
  getSetoranMingguan: 20000,
  getEvaluasi: 20000,
  getEvaluasiBulanan: 20000,
  getTargetPembelajaran: 60000,
  getMasterTarget: 60000,
  getKalenderLibur: 60000,
  getLaporan: 20000,
  getLaporanAkhirBulan: 20000,
  getAntreanReview: 20000,
  getAntreanReviewKS: 20000,
  getApprovalPerpindahan: 20000,
  getSiapDipindahkan: 20000,
  getRiwayatPerpindahan: 45000,
  getRiwayatSantri: 20000,
  getUsers: 30000,
};

interface CacheEntry<T = unknown> {
  ts: number;
  exp: number;
  data: T;
}

// Strict in-memory token and data cache (never stored in localStorage/sessionStorage)
let inMemoryToken = '';
const memCache = new Map<string, CacheEntry>();
const inflightMap = new Map<string, Promise<unknown>>();
let unauthorizedHandler: ((msg: string) => void) | null = null;
let loadingListener: ((loading: boolean) => void) | null = null;
let gasPrewarmed = false;

export function scrubLegacyBrowserStorage(): void {
  try {
    localStorage.removeItem('simpeq_token');
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith('simpeq_')) localStorage.removeItem(k);
    });
  } catch {
    // Ignore storage access errors
  }
  try {
    sessionStorage.removeItem('simpeq_token');
    Object.keys(sessionStorage).forEach((k) => {
      if (k.startsWith('simpeq_')) sessionStorage.removeItem(k);
    });
  } catch {
    // Ignore storage access errors
  }
}

export function getSessionToken(): string {
  return inMemoryToken;
}

export function setSessionToken(token: string): void {
  inMemoryToken = String(token || '').trim();
  if (!inMemoryToken) {
    scrubLegacyBrowserStorage();
  }
}

export function setUnauthorizedHandler(fn: (msg: string) => void): void {
  unauthorizedHandler = fn;
}

export function setGlobalLoadingListener(fn: (loading: boolean) => void): void {
  loadingListener = fn;
}

export function makeCacheKey(action: string, payload: Record<string, unknown> = {}): string {
  return `${action}_${JSON.stringify(payload)}`;
}

export const CACHE = {
  getEntry<T = unknown>(key: string): CacheEntry<T> | null {
    const entry = memCache.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    if (entry.exp && Date.now() > entry.exp) {
      memCache.delete(key);
      return null;
    }
    return entry;
  },
  get<T = unknown>(key: string): T | null {
    const entry = this.getEntry<T>(key);
    return entry ? entry.data : null;
  },
  isFresh(key: string, freshMs: number): boolean {
    if (!freshMs || freshMs <= 0) return false;
    const entry = this.getEntry(key);
    return Boolean(entry && entry.ts && Date.now() - entry.ts <= freshMs);
  },
  set<T = unknown>(key: string, val: T, ttlMs = 30000): void {
    const now = Date.now();
    memCache.set(key, { ts: now, exp: now + ttlMs, data: val });
  },
  invalidatePrefixes(prefixes: string | string[]): void {
    const list = Array.isArray(prefixes) ? prefixes : [prefixes];
    for (const k of Array.from(memCache.keys())) {
      if (list.some((p) => k.startsWith(p))) {
        memCache.delete(k);
      }
    }
  },
  clear(): void {
    memCache.clear();
  },
};

export function prewarmGasBackend(): void {
  if (gasPrewarmed) return;
  gasPrewarmed = true;
  if (!GAS_WEB_APP_URL || GAS_WEB_APP_URL.includes('PASTE_URL')) return;
  const runPing = () => {
    try {
      const sep = GAS_WEB_APP_URL.includes('?') ? '&' : '?';
      fetch(`${GAS_WEB_APP_URL}${sep}action=ping`, {
        method: 'GET',
        credentials: 'omit',
        referrerPolicy: 'strict-origin-when-cross-origin',
      }).catch(() => {});
    } catch {
      // Non-critical prewarm
    }
  };
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    (window as unknown as { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(runPing);
  } else {
    setTimeout(runPing, 50);
  }
}

export async function apiCall<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
  silent = false
): Promise<T> {
  const ttl = CACHE_TTL[action] || 0;
  const readKey = ttl ? makeCacheKey(action, payload) : '';
  if (ttl && readKey && !silent) {
    const cached = CACHE.get<T>(readKey);
    if (cached) return cached;
  }
  if (ttl && readKey && inflightMap.has(readKey)) {
    return inflightMap.get(readKey) as Promise<T>;
  }

  if (!silent && loadingListener) loadingListener(true);

  const reqPromise = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 45000) : null;
    try {
      const body = Object.assign({}, payload, { action, token: inMemoryToken });
      const res = await fetch(GAS_WEB_APP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body),
        credentials: 'omit',
        referrerPolicy: 'strict-origin-when-cross-origin',
        signal: controller ? controller.signal : undefined,
      });

      if (!res.ok) {
        throw new Error(`Server mengembalikan status HTTP ${res.status}`);
      }

      const rawText = await res.text();
      let json: (T & { ok?: boolean; unauthorized?: boolean; error?: string }) | null = null;
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error(
          'Respons server tidak valid (bukan JSON). Pastikan Web App GAS sudah di-deploy dengan akses "Anyone".'
        );
      }

      if (!json || typeof json !== 'object') {
        throw new Error('Format respons server tidak dikenali.');
      }

      if (json.unauthorized) {
        setSessionToken('');
        CACHE.clear();
        const errMsg = json.error || 'Sesi berakhir. Silakan login kembali.';
        if (unauthorizedHandler) unauthorizedHandler(errMsg);
        throw new Error(errMsg);
      }

      if (!json.ok) {
        throw new Error(json.error || 'Terjadi kesalahan pada server.');
      }

      if (ttl && readKey) {
        CACHE.set(readKey, json, ttl);
      }
      return json;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(
          'Koneksi ke server melebihi batas waktu (45 detik). Pastikan Web App GAS sudah di-deploy ulang dengan versi terbaru.'
        );
      }
      throw err;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (!silent && loadingListener) loadingListener(false);
    }
  })();

  if (ttl && readKey) inflightMap.set(readKey, reqPromise);
  try {
    return await reqPromise;
  } finally {
    if (ttl && readKey) inflightMap.delete(readKey);
  }
}
