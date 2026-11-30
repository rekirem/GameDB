import { GameEntry, DlcItem } from '../types';
import { applyEditionToDlcs } from '../utils/editions';

export type StorageMode = 'server' | 'local';

const IDB_NAME = 'BacklogCompletionistDB';
const IDB_VERSION = 1;
const IDB_STORE = 'state';
const LS_GAMES_KEY = 'backlog_completionist_games_v1';
const LS_META_KEY = 'backlog_completionist_meta_v1';

export interface StorageMeta {
  lastUpdatedAt: string | null;
  lastBackupAt: string | null;
}

let detectedMode: StorageMode | null = null;

function openIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: unknown): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export function getStorageMeta(): StorageMeta {
  try {
    const raw = localStorage.getItem(LS_META_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { lastUpdatedAt: null, lastBackupAt: null };
}

function updateStorageMeta(patch: Partial<StorageMeta>) {
  const current = getStorageMeta();
  const next = { ...current, ...patch };
  try {
    localStorage.setItem(LS_META_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

async function saveLocalGames(games: GameEntry[]): Promise<void> {
  await idbSet('games', games);
  try {
    localStorage.setItem(LS_GAMES_KEY, JSON.stringify(games));
  } catch {
    // Quota exceeded on localStorage is fine since IndexedDB holds it
  }
  updateStorageMeta({ lastUpdatedAt: new Date().toISOString() });
}

async function readLocalGames(): Promise<GameEntry[] | null> {
  const fromIdb = await idbGet<GameEntry[]>('games');
  if (Array.isArray(fromIdb)) return fromIdb;

  try {
    const raw = localStorage.getItem(LS_GAMES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        await idbSet('games', parsed);
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchInitialSnapshot(): Promise<GameEntry[]> {
  try {
    const res = await fetch('./initial-db.json', { cache: 'no-cache' });
    if (!res.ok) return [];
    const data = await res.json();
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.games)) return data.games;
    return [];
  } catch {
    return [];
  }
}

export function normalizeRatingTo10(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 8.5;
  if (num > 10) return Math.round((num / 10) * 10) / 10;
  return Math.round(num * 10) / 10;
}

export function buildGameEntry(item: Partial<GameEntry>): GameEntry {
  const status = item.status || 'backlog';
  const isUntouched = status === 'backlog' || status === 'wishlist';
  const edition = item.edition || 'Edición Estándar';

  const rawDlcs: DlcItem[] = Array.isArray(item.dlcs)
    ? item.dlcs.map((d, idx) => ({
        id: d.id || `dlc-${Date.now()}-${idx}`,
        name: d.name,
        completed: Boolean(d.completed)
      }))
    : [];

  const finalDlcs =
    rawDlcs.length > 0 ? applyEditionToDlcs(edition, rawDlcs, item.title || '') : [];

  return {
    id: item.id || `game-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    igdbId: item.igdbId ?? null,
    title: (item.title || 'Sin título').trim(),
    coverUrl: item.coverUrl || '',
    releaseYear: Number(item.releaseYear) || 2024,
    igdbRating: normalizeRatingTo10(item.igdbRating ?? 8.5),
    platform: item.platform || 'PC',
    availablePlatforms:
      Array.isArray(item.availablePlatforms) && item.availablePlatforms.length > 0
        ? item.availablePlatforms
        : [item.platform || 'PC'],
    edition,
    genres: Array.isArray(item.genres) && item.genres.length > 0 ? item.genres : ['Acción', 'Aventura'],
    developer: item.developer || 'Estudio',
    summary: item.summary || '',
    status,
    completionType: status === 'completed' ? item.completionType || 'partial' : null,
    userRating:
      item.userRating !== undefined && item.userRating !== null && String(item.userRating) !== ''
        ? normalizeRatingTo10(item.userRating)
        : null,
    hoursPlayed: isUntouched ? 0 : Number(item.hoursPlayed) || 0,
    timeToBeat: {
      main: Number(item.timeToBeat?.main) || 15,
      mainExtra: Number(item.timeToBeat?.mainExtra) || 25,
      completionist: Number(item.timeToBeat?.completionist) || 42
    },
    dlcs: finalDlcs,
    notes: item.notes || '',
    addedAt: item.addedAt || new Date().toISOString()
  };
}

export async function detectStorageMode(): Promise<StorageMode> {
  if (detectedMode) return detectedMode;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch('/api/state', { signal: controller.signal });
    clearTimeout(timer);

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (data && Array.isArray(data.games)) {
        detectedMode = 'server';
        return 'server';
      }
    }
  } catch {
    // Backend not reachable -> autonomous static/PWA mode
  }

  detectedMode = 'local';
  return 'local';
}

export function getCurrentStorageMode(): StorageMode {
  return detectedMode || 'local';
}

export async function loadGamesState(): Promise<{ games: GameEntry[]; mode: StorageMode }> {
  const mode = await detectStorageMode();

  if (mode === 'server') {
    const res = await fetch('/api/state');
    const data = await res.json();
    return { games: data.games || [], mode: 'server' };
  }

  let local = await readLocalGames();
  if (local === null) {
    local = await fetchInitialSnapshot();
    await saveLocalGames(local);
  }
  return { games: local, mode: 'local' };
}

export async function addGamesState(
  newGameOrBatch: Partial<GameEntry> | Partial<GameEntry>[]
): Promise<GameEntry[]> {
  const mode = await detectStorageMode();

  if (mode === 'server') {
    const res = await fetch('/api/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newGameOrBatch)
    });
    const data = await res.json();
    return data.games || [];
  }

  const current = (await readLocalGames()) || [];
  const items = Array.isArray(newGameOrBatch) ? newGameOrBatch : [newGameOrBatch];
  const created = items
    .filter((item) => item && item.title)
    .map((item) => buildGameEntry(item));

  const next = [...created.reverse(), ...current];
  await saveLocalGames(next);
  return next;
}

export async function updateGameState(
  id: string,
  updates: Partial<GameEntry>
): Promise<{ game?: GameEntry; games: GameEntry[] }> {
  const mode = await detectStorageMode();

  if (mode === 'server') {
    const res = await fetch(`/api/games/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    const data = await res.json();
    return { game: data.game, games: data.games || [] };
  }

  const current = (await readLocalGames()) || [];
  let updatedGame: GameEntry | undefined;

  const next = current.map((g) => {
    if (g.id !== id) return g;
    const nextStatus = updates.status ?? g.status;
    const isUntouched = nextStatus === 'backlog' || nextStatus === 'wishlist';
    updatedGame = {
      ...g,
      ...updates,
      status: nextStatus,
      completionType:
        nextStatus === 'completed'
          ? updates.completionType ?? g.completionType ?? 'partial'
          : null,
      hoursPlayed: isUntouched
        ? 0
        : updates.hoursPlayed !== undefined
        ? Number(updates.hoursPlayed) || 0
        : g.hoursPlayed,
      userRating:
        updates.userRating !== undefined
          ? updates.userRating === null || String(updates.userRating) === ''
            ? null
            : normalizeRatingTo10(updates.userRating)
          : g.userRating
    };
    return updatedGame;
  });

  await saveLocalGames(next);
  return { game: updatedGame, games: next };
}

export async function deleteGameState(id: string): Promise<GameEntry[]> {
  const mode = await detectStorageMode();

  if (mode === 'server') {
    const res = await fetch(`/api/games/${id}`, { method: 'DELETE' });
    const data = await res.json();
    return data.games || [];
  }

  const current = (await readLocalGames()) || [];
  const next = current.filter((g) => g.id !== id);
  await saveLocalGames(next);
  return next;
}

export function exportGamesBackup(games: GameEntry[]): string {
  const today = new Date().toISOString().slice(0, 10);
  const fileName = `backlog-juegos-${today}.json`;
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    games
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  updateStorageMeta({ lastBackupAt: new Date().toISOString() });
  return fileName;
}

function normKey(title = '', platform = ''): string {
  const clean = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  return `${clean(title)}::${clean(platform)}`;
}

export async function importGamesBackup(
  jsonText: string,
  strategy: 'replace' | 'merge',
  currentGames: GameEntry[]
): Promise<{ games: GameEntry[]; importedCount: number; addedCount: number }> {
  const parsed = JSON.parse(jsonText);
  const rawList: Partial<GameEntry>[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.games)
    ? parsed.games
    : null;

  if (!rawList) {
    throw new Error('El archivo JSON no tiene un formato válido de colección de juegos.');
  }

  const normalizedIncoming = rawList
    .filter((item) => item && typeof item.title === 'string' && item.title.trim() !== '')
    .map((item) => buildGameEntry(item));

  let finalGames: GameEntry[];
  let addedCount = 0;

  if (strategy === 'replace') {
    finalGames = normalizedIncoming;
    addedCount = normalizedIncoming.length;
  } else {
    const existingIds = new Set(currentGames.map((g) => g.id));
    const existingKeys = new Set(currentGames.map((g) => normKey(g.title, g.platform)));
    const newOnes: GameEntry[] = [];

    for (const incoming of normalizedIncoming) {
      const k = normKey(incoming.title, incoming.platform);
      if (!existingIds.has(incoming.id) && !existingKeys.has(k)) {
        newOnes.push(incoming);
        existingIds.add(incoming.id);
        existingKeys.add(k);
      }
    }
    addedCount = newOnes.length;
    finalGames = [...newOnes, ...currentGames];
  }

  const mode = await detectStorageMode();
  if (mode === 'server') {
    const res = await fetch('/api/games/import-backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ games: finalGames })
    });
    if (res.ok) {
      const data = await res.json();
      return {
        games: data.games || finalGames,
        importedCount: normalizedIncoming.length,
        addedCount
      };
    }
  }

  await saveLocalGames(finalGames);
  return {
    games: finalGames,
    importedCount: normalizedIncoming.length,
    addedCount
  };
}

export async function resetToInitialCollection(): Promise<GameEntry[]> {
  const initial = await fetchInitialSnapshot();
  await saveLocalGames(initial);
  return initial;
}
