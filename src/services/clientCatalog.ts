import { IgdbSearchResult, SUPPORTED_PLATFORMS } from '../types';
import { detectStorageMode } from './gameStorage';

let cachedCuratedCatalog: IgdbSearchResult[] | null = null;

function stripAccents(str = ''): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeTitleKey(str = ''): string {
  return stripAccents(str)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function getCuratedCatalog(): Promise<IgdbSearchResult[]> {
  if (cachedCuratedCatalog) return cachedCuratedCatalog;
  try {
    const res = await fetch('./curated-catalog.json');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        cachedCuratedCatalog = data;
        return data;
      }
    }
  } catch {
    // ignore
  }
  return [];
}

const PLATFORM_PATTERNS: Array<[RegExp, string]> = [
  [/\bnintendo switch 2\b/i, 'Nintendo Switch 2'],
  [/\bnintendo switch\b/i, 'Nintendo Switch'],
  [/\bplaystation 5\b|\bps5\b/i, 'PS5'],
  [/\bplaystation 4\b|\bps4\b/i, 'PS4'],
  [/\bplaystation 3\b|\bps3\b/i, 'PS3'],
  [/\bplaystation 2\b|\bps2\b/i, 'PS2'],
  [/\bplaystation vita\b|\bps vita\b/i, 'PS Vita'],
  [/\bplaystation portable\b|\bpsp\b/i, 'PSP'],
  [/\bplaystation\b|\bps1\b|\bpsx\b/i, 'PS1'],
  [/\bxbox series x\b|\bxbox series s\b/i, 'Xbox Series X|S'],
  [/\bxbox one\b/i, 'Xbox One'],
  [/\bxbox 360\b/i, 'Xbox 360'],
  [/\bxbox\b/i, 'Xbox'],
  [/\bwindows\b|\bmicrosoft windows\b|\bpc\b|\bmacos\b|\blinux\b|\bsteam\b/i, 'PC'],
  [/\bwii u\b/i, 'Wii U'],
  [/\bnintendo wii\b|\bfor the wii\b|\band wii\b/i, 'Wii'],
  [/\bgamecube\b/i, 'GameCube'],
  [/\bnintendo 64\b|\bn64\b/i, 'N64'],
  [/\bsuper nintendo\b|\bsnes\b/i, 'SNES'],
  [/\bnintendo entertainment system\b|\bnes\b/i, 'NES'],
  [/\bnintendo 3ds\b|\b3ds\b/i, 'Nintendo 3DS'],
  [/\bnintendo ds\b/i, 'Nintendo DS'],
  [/\bgame boy advance\b|\bgba\b/i, 'GBA'],
  [/\bgame boy color\b|\bgame boy\b/i, 'Game Boy / GBC'],
  [/\bsega genesis\b|\bmega drive\b/i, 'Sega Genesis'],
  [/\bsega saturn\b/i, 'Sega Saturn'],
  [/\bdreamcast\b/i, 'Sega Dreamcast'],
  [/\bios\b|\biphone\b|\bipad\b/i, 'iOS'],
  [/\bandroid\b/i, 'Android']
];

const GENRE_PATTERNS: Array<[RegExp, string]> = [
  [/\brole-playing\b|\brpg\b|\bjrpg\b/i, 'RPG'],
  [/\baction-adventure\b/i, 'Acción y Aventura'],
  [/\bplatform(er|ing)?\b/i, 'Plataformas'],
  [/\bfirst-person shooter\b|\bthird-person shooter\b|\bshooter\b/i, 'Shooter'],
  [/\bmetroidvania\b/i, 'Metroidvania'],
  [/\broguelike\b|\broguelite\b/i, 'Roguelike'],
  [/\bsurvival horror\b|\bhorror\b/i, 'Terror'],
  [/\bfighting\b/i, 'Lucha'],
  [/\bracing\b|\bkart\b/i, 'Carreras'],
  [/\bpuzzle\b/i, 'Puzzle'],
  [/\bstrategy\b|\btactical\b/i, 'Estrategia'],
  [/\bsimulation\b|\bsimulator\b/i, 'Simulación'],
  [/\baction\b/i, 'Acción'],
  [/\badventure\b/i, 'Aventura']
];

function extractMetadataFromExtract(extract: string) {
  const yearMatch = extract.match(/\b(19[7-9]\d|20[0-2]\d)\b/);
  const releaseYear = yearMatch ? Number(yearMatch[1]) : 2023;

  const detectedPlatforms: string[] = [];
  for (const [regex, plat] of PLATFORM_PATTERNS) {
    if (regex.test(extract) && !detectedPlatforms.includes(plat)) {
      // Avoid matching generic PS1 when only PS4/PS5 appeared
      if (plat === 'PS1' && /playstation [2-5]/i.test(extract) && !/original playstation|playstation \(199|ps1|psx/i.test(extract)) {
        continue;
      }
      if (plat === 'Xbox' && /xbox (360|one|series)/i.test(extract) && !/original xbox/i.test(extract)) {
        continue;
      }
      detectedPlatforms.push(plat);
    }
  }

  const detectedGenres: string[] = [];
  for (const [regex, genre] of GENRE_PATTERNS) {
    if (regex.test(extract) && !detectedGenres.includes(genre)) {
      detectedGenres.push(genre);
    }
  }

  const devMatch = extract.match(/developed by ([^.,;(]+)/i);
  const developer = devMatch ? devMatch[1].trim().slice(0, 45) : 'Estudio Independiente';

  const isRpg = detectedGenres.includes('RPG');
  const main = isRpg ? 35 : detectedGenres.includes('Plataformas') ? 9 : 14;
  const mainExtra = Math.round(main * 1.5);
  const completionist = Math.round(main * 2.4);

  return {
    releaseYear,
    platforms: detectedPlatforms.length > 0 ? detectedPlatforms : SUPPORTED_PLATFORMS.slice(0, 6),
    genres: detectedGenres.length > 0 ? detectedGenres.slice(0, 3) : ['Acción', 'Aventura'],
    developer,
    timeToBeat: { main, mainExtra, completionist }
  };
}

async function searchWikipediaGames(query: string): Promise<IgdbSearchResult[]> {
  try {
    const cleanQ = query.trim();
    if (cleanQ.length < 2) return [];

    const url =
      `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
      `&gsrsearch=${encodeURIComponent(`${cleanQ} video game`)}` +
      `&gsrlimit=12&prop=pageimages|extracts&piprop=thumbnail&pilicense=any&pithumbsize=500` +
      `&exintro=1&explaintext=1&exsentences=3&format=json&origin=*`;

    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {}) as Array<{
      pageid: number;
      index?: number;
      title: string;
      thumbnail?: { source: string };
      extract?: string;
    }>;

    // Filter to actual video game pages and sort by relevance index
    const filtered = pages
      .filter((p) => {
        const ext = (p.extract || '').toLowerCase();
        const titleLower = p.title.toLowerCase();
        if (titleLower.startsWith('list of ')) return false;
        return (
          ext.includes('video game') ||
          ext.includes('action-adventure game') ||
          ext.includes('role-playing game') ||
          ext.includes('platform game') ||
          ext.includes('shooter game') ||
          ext.includes('puzzle game') ||
          ext.includes('racing game') ||
          ext.includes('fighting game') ||
          ext.includes('strategy game') ||
          ext.includes('adventure game') ||
          ext.includes('horror game') ||
          ext.includes('developed by')
        );
      })
      .sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

    return filtered.map((p) => {
      const cleanTitle = p.title.replace(/\s*\((video game|\d{4} video game|game)\)\s*$/i, '').trim();
      const meta = extractMetadataFromExtract(p.extract || '');
      const rawThumb = p.thumbnail?.source || '';
      const coverUrl = rawThumb ? rawThumb.split('?')[0] : '';

      return {
        igdbId: Number(`800${p.pageid}`),
        title: cleanTitle,
        coverUrl,
        releaseYear: meta.releaseYear,
        igdbRating: 8.2,
        platforms: meta.platforms,
        genres: meta.genres,
        developer: meta.developer,
        summary: p.extract || 'Sin descripción disponible.',
        timeToBeat: meta.timeToBeat,
        dlcs: []
      };
    });
  } catch {
    return [];
  }
}

export async function searchCatalogGames(query: string): Promise<IgdbSearchResult[]> {
  const mode = await detectStorageMode();

  if (mode === 'server') {
    try {
      const res = await fetch(`/api/igdb/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      return data.results || [];
    } catch {
      return [];
    }
  }

  // Autonomous static/PWA mode: Curated catalog + live CORS Wikipedia search
  const curated = await getCuratedCatalog();
  const qNorm = stripAccents(query);
  const qKey = normalizeTitleKey(query);

  const localMatches = qNorm
    ? curated.filter((g) => {
        return (
          stripAccents(g.title).includes(qNorm) ||
          normalizeTitleKey(g.title).includes(qKey) ||
          (g.genres || []).some((gen) => stripAccents(gen).includes(qNorm)) ||
          (g.platforms || []).some((p) => stripAccents(p).includes(qNorm)) ||
          stripAccents(g.developer || '').includes(qNorm) ||
          (g.dlcs || []).some((d) => stripAccents(d.name).includes(qNorm))
        );
      })
    : curated;

  if (!qNorm || qNorm.length < 2) {
    return localMatches;
  }

  const wikiMatches = await searchWikipediaGames(query);
  const seenKeys = new Set(localMatches.map((m) => normalizeTitleKey(m.title)));
  const merged = [...localMatches];

  for (const w of wikiMatches) {
    const k = normalizeTitleKey(w.title);
    if (!seenKeys.has(k)) {
      seenKeys.add(k);
      merged.push(w);
    }
  }

  return merged;
}

export function parseCsvLocally(csvText: string): Array<{
  rowNumber: number;
  title: string;
  platform: string;
  edition: string;
  status: 'completed' | 'playing' | 'backlog' | 'wishlist' | 'dropped';
  completionType: '100%' | 'partial' | null;
  hoursPlayed: number;
  userRating: number | null;
  notes: string;
  issues: string[];
}> {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const splitCsvLine = (line: string) => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    const sep = line.includes(';') && !line.includes(',') ? ';' : ',';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === sep && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = splitCsvLine(lines[0]).map((h) => stripAccents(h));
  const findCol = (keywords: string[]) =>
    headers.findIndex((h) => keywords.some((k) => h.includes(k)));

  const titleCol = Math.max(0, findCol(['titulo', 'title', 'juego', 'game', 'nombre']));
  const platCol = findCol(['plataforma', 'platform', 'consola']);
  const statusCol = findCol(['estado', 'status']);
  const hoursCol = findCol(['horas', 'hours', 'duracion', 'duration', 'tiempo']);
  const ratingCol = findCol(['calificacion', 'nota', 'rating', 'score']);
  const notesCol = findCol(['nota', 'notes', 'comentario']);
  const editionCol = findCol(['edicion', 'version', 'edition']);

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const title = (cols[titleCol] || '').trim();
    if (!title || stripAccents(title) === 'juegos' || stripAccents(title) === 'games') continue;

    const rawPlat = platCol >= 0 ? (cols[platCol] || '').trim() : 'PC';
    const rawStatus = statusCol >= 0 ? stripAccents(cols[statusCol] || '') : 'pendiente';
    const rawHours = hoursCol >= 0 ? (cols[hoursCol] || '').trim() : '0';
    const rawRating = ratingCol >= 0 ? (cols[ratingCol] || '').trim() : '';
    const notes = notesCol >= 0 && notesCol !== ratingCol ? (cols[notesCol] || '').trim() : '';
    const edition = editionCol >= 0 && cols[editionCol] ? cols[editionCol].trim() : 'Edición Estándar';

    let status: 'completed' | 'playing' | 'backlog' | 'wishlist' | 'dropped' = 'backlog';
    let completionType: '100%' | 'partial' | null = null;
    if (rawStatus.includes('100')) {
      status = 'completed';
      completionType = '100%';
    } else if (rawStatus.includes('terminado') || rawStatus.includes('completado') || rawStatus.includes('completed')) {
      status = 'completed';
      completionType = 'partial';
    } else if (rawStatus.includes('jugando') || rawStatus.includes('playing')) {
      status = 'playing';
    } else if (rawStatus.includes('deseado') || rawStatus.includes('wishlist')) {
      status = 'wishlist';
    } else if (rawStatus.includes('abandonado') || rawStatus.includes('dropped')) {
      status = 'dropped';
    }

    let hoursPlayed = 0;
    if (rawHours.includes(':')) {
      const [h = '0', m = '0'] = rawHours.split(':');
      hoursPlayed = Math.round(((Number(h) || 0) + (Number(m) || 0) / 60) * 10) / 10;
    } else {
      hoursPlayed = parseFloat(rawHours.replace(',', '.')) || 0;
    }

    const userRating = rawRating ? parseFloat(rawRating.replace(',', '.')) || null : null;

    rows.push({
      rowNumber: i + 1,
      title,
      platform: rawPlat || 'PC',
      edition,
      status,
      completionType,
      hoursPlayed,
      userRating,
      notes,
      issues: []
    });
  }

  return rows;
}
