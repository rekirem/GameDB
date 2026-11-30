import { CURATED_IGDB_CATALOG, SUPPORTED_PLATFORMS } from './catalog.js';

let cachedToken = null;
let tokenExpiresAt = 0;
let lastUsedClientId = '';

const SUPPORTED_PLATFORM_SET = new Set(SUPPORTED_PLATFORMS);

// Credenciales de servidor (configuradas únicamente en el backend vía variables de entorno .env)
const SERVER_TWITCH_CLIENT_ID = process.env.TWITCH_CLIENT_ID || '';
const SERVER_TWITCH_CLIENT_SECRET = process.env.TWITCH_CLIENT_SECRET || '';

const PLATFORM_NORMALIZATION = {
  'PC (Microsoft Windows)': 'PC',
  'Windows': 'PC',
  'Steam': 'PC',
  'DOS': 'PC',
  'Mac': 'PC',
  'Linux': 'PC',
  'PC': 'PC',
  'PlayStation 5': 'PS5',
  'PS5': 'PS5',
  'PlayStation 4': 'PS4',
  'PS4': 'PS4',
  'PlayStation 3': 'PS3',
  'PlayStation Network': 'PS3',
  'PS3': 'PS3',
  'PlayStation 2': 'PS2',
  'PS2': 'PS2',
  'PlayStation': 'PS1',
  'PSX': 'PS1',
  'PS1': 'PS1',
  'PlayStation Portable': 'PSP',
  'PSP': 'PSP',
  'PlayStation Vita': 'PS Vita',
  'PS Vita': 'PS Vita',
  'PSVita': 'PS Vita',
  'Vita': 'PS Vita',
  'Nintendo Switch 2': 'Nintendo Switch 2',
  'Switch 2': 'Nintendo Switch 2',
  'NS2': 'Nintendo Switch 2',
  'Nintendo Switch': 'Nintendo Switch',
  'Nintendo eShop': 'Nintendo Switch',
  'Switch': 'Nintendo Switch',
  'Wii U': 'Wii U',
  'WiiU': 'Wii U',
  'Nintendo Wii': 'Wii',
  'WiiWare': 'Wii',
  'Wii': 'Wii',
  'Nintendo GameCube': 'GameCube',
  'GameCube / Wii': 'GameCube',
  'GameCube': 'GameCube',
  'NGC': 'GameCube',
  'GCN': 'GameCube',
  'Nintendo 64': 'N64',
  'Nintendo 64DD': 'N64',
  'N64': 'N64',
  'Super Nintendo Entertainment System': 'SNES',
  'Super Famicom': 'SNES',
  'Satellaview': 'SNES',
  'Super Nintendo': 'SNES',
  'SNES': 'SNES',
  'Nintendo Entertainment System': 'NES',
  'Family Computer': 'NES',
  'Family Computer Disk System': 'NES',
  'Famicom': 'NES',
  'NES': 'NES',
  'Nintendo 3DS': 'Nintendo 3DS',
  'New Nintendo 3DS': 'Nintendo 3DS',
  'Nintendo 2DS': 'Nintendo 3DS',
  '3DS': 'Nintendo 3DS',
  'Nintendo DS': 'Nintendo DS',
  'Nintendo DSi': 'Nintendo DS',
  'NDS': 'Nintendo DS',
  'DS': 'Nintendo DS',
  'Game Boy Advance': 'GBA',
  'GBA': 'GBA',
  'Game Boy Color': 'Game Boy / GBC',
  'Game Boy': 'Game Boy / GBC',
  'Game Boy / GBC': 'Game Boy / GBC',
  'GBC': 'Game Boy / GBC',
  'GB': 'Game Boy / GBC',
  'Xbox Series X|S': 'Xbox Series X|S',
  'Xbox Series X': 'Xbox Series X|S',
  'Xbox Series S': 'Xbox Series X|S',
  'Xbox Series': 'Xbox Series X|S',
  'Xbox One': 'Xbox One',
  'Xbox 360': 'Xbox 360',
  'Xbox Live Arcade': 'Xbox 360',
  'Xbox': 'Xbox',
  'Sega Mega Drive/Genesis': 'Sega Genesis',
  'Sega Mega-CD': 'Sega Genesis',
  'Sega CD': 'Sega Genesis',
  'Sega 32X': 'Sega Genesis',
  'Sega Genesis': 'Sega Genesis',
  'Mega Drive': 'Sega Genesis',
  'Genesis': 'Sega Genesis',
  'Sega Saturn': 'Sega Saturn',
  'Saturn': 'Sega Saturn',
  'Sega Dreamcast': 'Sega Dreamcast',
  'Dreamcast': 'Sega Dreamcast',
  'iOS': 'iOS',
  'iPhone': 'iOS',
  'iPad': 'iOS',
  'iPadOS': 'iOS',
  'Apple Arcade': 'iOS',
  'Android': 'Android',
  'Google Play': 'Android'
};

// Diccionario de tiempos reales (Time-To-Beat) para enriquecer búsquedas en vivo
const KNOWN_TTB_BY_TITLE = {
  'sekiro shadows die twice': { main: 30, mainExtra: 42, completionist: 70 },
  'bloodborne': { main: 33, mainExtra: 44, completionist: 76 },
  'dark souls iii': { main: 32, mainExtra: 48, completionist: 95 },
  'dark souls remastered': { main: 29, mainExtra: 42, completionist: 68 },
  'hollow knight silksong': { main: 28, mainExtra: 45, completionist: 68 },
  'celeste': { main: 8.5, mainExtra: 14, completionist: 39 },
  'stardew valley': { main: 53, mainExtra: 96, completionist: 165 },
  'cuphead': { main: 10.5, mainExtra: 15, completionist: 25 },
  'nier automata': { main: 21, mainExtra: 38, completionist: 62 },
  'monster hunter world': { main: 47.5, mainExtra: 106, completionist: 395 },
  'devil may cry 5': { main: 11, mainExtra: 16, completionist: 75 },
  'resident evil 2': { main: 9, mainExtra: 15, completionist: 35.5 },
  'resident evil village': { main: 10, mainExtra: 14, completionist: 36 },
  'clair obscur expedition 33': { main: 32, mainExtra: 48, completionist: 68 },
  'grand theft auto v': { main: 32, mainExtra: 50, completionist: 86 },
  'skyrim': { main: 34, mainExtra: 110, completionist: 235 },
  'the elder scrolls v skyrim': { main: 34, mainExtra: 110, completionist: 235 },
  'fallout 4': { main: 27, mainExtra: 81, completionist: 161 },
  'fallout new vegas': { main: 27.5, mainExtra: 61, completionist: 133 },
  'doom eternal': { main: 14.5, mainExtra: 19.5, completionist: 28 },
  'alan wake 2': { main: 19, mainExtra: 23.5, completionist: 30 },
  'control': { main: 11.5, mainExtra: 18, completionist: 27 },
  'lies of p': { main: 29.5, mainExtra: 37, completionist: 58 },
  'stellar blade': { main: 21.5, mainExtra: 34, completionist: 52 },
  'armored core vi fires of rubicon': { main: 18, mainExtra: 29, completionist: 48 },
  'dragon dogma 2': { main: 32.5, mainExtra: 59, completionist: 94 },
  'disco elysium': { main: 22.5, mainExtra: 32, completionist: 47 },
  'outer wilds': { main: 17, mainExtra: 23, completionist: 28 },
  'subnautica': { main: 30, mainExtra: 45.5, completionist: 58 },
  'terraria': { main: 52, mainExtra: 95, completionist: 210 }
};

// Diccionario de DLCs y Expansiones conocidos por juego para integrarlos como checks internos
const KNOWN_DLCS_BY_TITLE = {
  'elden ring': ['Shadow of the Erdtree'],
  'cyberpunk 2077': ['Phantom Liberty'],
  'the witcher 3 wild hunt': ['Hearts of Stone', 'Blood and Wine'],
  'bloodborne': ['The Old Hunters'],
  'dark souls iii': ['Ashes of Ariandel', 'The Ringed City'],
  'dark souls remastered': ['Artorias of the Abyss'],
  'god of war ragnarok': ['Valhalla'],
  'the last of us part i': ['Left Behind'],
  'the last of us': ['Left Behind'],
  'the last of us part ii remastered': ['Sin Retorno (No Return)'],
  'resident evil 4 remake': ['Separate Ways (Caminos Distintos)'],
  'resident evil 4': ['Separate Ways (Caminos Distintos)'],
  'resident evil village': ['Sombras de Rose (Winters’ Expansion)'],
  'ghost of tsushima director s cut': ['Expansión Isla Iki (Iki Island)'],
  'ghost of tsushima': ['Expansión Isla Iki (Iki Island)'],
  'hollow knight': ['The Grimm Troupe', 'Godmaster'],
  'cuphead': ['The Delicious Last Course'],
  'monster hunter world': ['Iceborne'],
  'monster hunter rise': ['Sunbreak'],
  'outer wilds': ['Echoes of the Eye'],
  'alan wake 2': ['Night Springs', 'The Lake House'],
  'control': ['The Foundation', 'AWE'],
  'doom eternal': ['The Ancient Gods - Parte 1', 'The Ancient Gods - Parte 2'],
  'skyrim': ['Dawnguard', 'Hearthfire', 'Dragonborn'],
  'the elder scrolls v skyrim': ['Dawnguard', 'Hearthfire', 'Dragonborn'],
  'fallout 4': ['Automatron', 'Far Harbor', 'Nuka-World'],
  'fallout new vegas': ['Dead Money', 'Honest Hearts', 'Old World Blues', 'Lonesome Road'],
  'lies of p': ['Overture'],
  'horizon forbidden west': ['Burning Shores'],
  'horizon zero dawn': ['The Frozen Wilds'],
  'spider man': ['La Ciudad que Nunca Duerme'],
  'marvel s spider man': ['La Ciudad que Nunca Duerme'],
  'assassins creed valhalla': ['La Ira de los Druidas', 'El Asedio de París', 'El Amanecer del Ragnarök'],
  'xenoblade chronicles 2': ['Torna ~ The Golden Country'],
  'xenoblade chronicles 3': ['Future Redeemed'],
  'pokemon scarlet': ['El Tesoro Oculto del Área Cero'],
  'pokemon violet': ['El Tesoro Oculto del Área Cero'],
  'pokemon sword': ['La Isla de la Armadura', 'Las Nieves de la Corona'],
  'pokemon shield': ['La Isla de la Armadura', 'Las Nieves de la Corona']
};

// Mapeo de nombres de DLCs/Expansiones sueltos hacia su juego base (para no gestionarlos como juegos aparte)
const STANDALONE_DLC_TO_BASE_GAME = {
  'shadow of the erdtree': { baseTitle: 'Elden Ring', dlcName: 'Shadow of the Erdtree' },
  'elden ring shadow of the erdtree': { baseTitle: 'Elden Ring', dlcName: 'Shadow of the Erdtree' },
  'phantom liberty': { baseTitle: 'Cyberpunk 2077', dlcName: 'Phantom Liberty' },
  'cyberpunk 2077 phantom liberty': { baseTitle: 'Cyberpunk 2077', dlcName: 'Phantom Liberty' },
  'blood and wine': { baseTitle: 'The Witcher 3: Wild Hunt', dlcName: 'Blood and Wine' },
  'hearts of stone': { baseTitle: 'The Witcher 3: Wild Hunt', dlcName: 'Hearts of Stone' },
  'the old hunters': { baseTitle: 'Bloodborne', dlcName: 'The Old Hunters' },
  'separate ways': { baseTitle: 'Resident Evil 4 (Remake)', dlcName: 'Separate Ways (Caminos Distintos)' },
  'left behind': { baseTitle: 'The Last of Us Part I', dlcName: 'Left Behind' },
  'echoes of the eye': { baseTitle: 'Outer Wilds', dlcName: 'Echoes of the Eye' },
  'the delicious last course': { baseTitle: 'Cuphead', dlcName: 'The Delicious Last Course' },
  'iceborne': { baseTitle: 'Monster Hunter: World', dlcName: 'Iceborne' },
  'monster hunter world iceborne': { baseTitle: 'Monster Hunter: World', dlcName: 'Iceborne' }
};

export function getKnownDlcsForGame(title = '', existingDlcs = []) {
  if (Array.isArray(existingDlcs) && existingDlcs.length > 0) {
    return existingDlcs.map((d, idx) => ({
      id: d.id || `dlc-${idx}-${Date.now()}`,
      name: d.name,
      completed: Boolean(d.completed)
    }));
  }

  const norm = normalizeTitleKey(title);
  const catalogMatch = CURATED_IGDB_CATALOG.find(
    (c) => normalizeTitleKey(c.title) === norm
  );
  if (catalogMatch && Array.isArray(catalogMatch.dlcs) && catalogMatch.dlcs.length > 0) {
    return catalogMatch.dlcs.map((d) => ({ ...d, completed: Boolean(d.completed) }));
  }

  const names = KNOWN_DLCS_BY_TITLE[norm];
  if (names && names.length > 0) {
    return names.map((name, idx) => ({
      id: `dlc-${norm.replace(/\s+/g, '-')}-${idx + 1}`,
      name,
      completed: false
    }));
  }

  for (const [key, dlcNames] of Object.entries(KNOWN_DLCS_BY_TITLE)) {
    if (norm.includes(key) || key.includes(norm)) {
      return dlcNames.map((name, idx) => ({
        id: `dlc-${key.replace(/\s+/g, '-')}-${idx + 1}`,
        name,
        completed: false
      }));
    }
  }

  return [];
}

function isStandaloneDlcOrNonGameItem(title = '') {
  const norm = normalizeTitleKey(title);
  if (STANDALONE_DLC_TO_BASE_GAME[norm]) return true;
  return /\b(soundtrack|ost|artbook|season pass|expansion pass|upgrade pack|costume pack|deluxe kit|bonus content|wallpaper)\b/i.test(
    title
  );
}

export function normalizePlatformName(rawName) {
  if (!rawName) return 'PC';
  const trimmed = String(rawName).trim();
  if (PLATFORM_NORMALIZATION[trimmed]) return PLATFORM_NORMALIZATION[trimmed];

  const lower = trimmed.toLowerCase();
  // 1. Coincidencia exacta insensible a mayúsculas/minúsculas
  for (const [key, val] of Object.entries(PLATFORM_NORMALIZATION)) {
    if (key.toLowerCase() === lower) {
      return val;
    }
  }

  // 2. Coincidencia parcial priorizando nombres más largos (ej: "Wii U" antes de "Wii", "SNES" antes de "NES", "3DS" antes de "DS")
  const sortedEntries = Object.entries(PLATFORM_NORMALIZATION).sort(
    (a, b) => b[0].length - a[0].length
  );
  for (const [key, val] of sortedEntries) {
    const kLower = key.toLowerCase();
    if (kLower.length <= 3) {
      const escaped = kLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
        return val;
      }
    } else if (lower.includes(kLower)) {
      return val;
    }
  }
  return trimmed;
}

const PLATFORM_ERA_RANGES = {
  'NES': [1983, 1993],
  'Game Boy / GBC': [1989, 2001],
  'Sega Genesis': [1988, 1996],
  'SNES': [1990, 1997],
  'Sega Saturn': [1994, 1999],
  'PS1': [1994, 2001],
  'N64': [1996, 2002],
  'Sega Dreamcast': [1998, 2002],
  'PS2': [2000, 2007],
  'GBA': [2001, 2006],
  'GameCube': [2001, 2006],
  'Xbox': [2001, 2006],
  'Nintendo DS': [2004, 2012],
  'PSP': [2004, 2012],
  'Xbox 360': [2005, 2014],
  'PS3': [2006, 2014],
  'Wii': [2006, 2012],
  'Nintendo 3DS': [2011, 2018],
  'PS Vita': [2011, 2018],
  'Wii U': [2012, 2017],
  'PS4': [2013, 2022],
  'Xbox One': [2013, 2022],
  'Nintendo Switch': [2017, 2026],
  'PS5': [2020, 2027],
  'Xbox Series X|S': [2020, 2027],
  'Nintendo Switch 2': [2025, 2030],
  'iOS': [2008, 2030],
  'Android': [2008, 2030]
};

export function sortPlatformsByReleaseEra(platforms = [], releaseYear = 2024) {
  const year = Number(releaseYear) || 2024;
  return [...platforms].sort((a, b) => {
    const scorePlatform = (p) => {
      if (p === 'PC') {
        return year >= 2008 ? 1 : 0;
      }
      if (p === 'iOS' || p === 'Android') {
        return -0.5;
      }
      const range = PLATFORM_ERA_RANGES[p];
      if (!range) return 0;
      const [start, end] = range;
      if (year >= start && year <= end) return 3;
      if (year >= start - 1 && year <= end + 2) return 2;
      return -Math.min(Math.abs(year - start), Math.abs(year - end)) / 10;
    };
    return scorePlatform(b) - scorePlatform(a);
  });
}

export function filterToSupportedPlatforms(rawPlatforms = [], fallbackPlatforms = [], releaseYear = 2024) {
  const normalized = (Array.isArray(rawPlatforms) ? rawPlatforms : [])
    .map((p) => normalizePlatformName(typeof p === 'string' ? p : p?.name || ''))
    .filter((p) => SUPPORTED_PLATFORM_SET.has(p));

  const unique = Array.from(new Set(normalized));
  if (unique.length > 0) {
    return sortPlatformsByReleaseEra(unique, releaseYear);
  }

  const fbNormalized = (Array.isArray(fallbackPlatforms) ? fallbackPlatforms : [])
    .map((p) => normalizePlatformName(typeof p === 'string' ? p : p?.name || ''))
    .filter((p) => SUPPORTED_PLATFORM_SET.has(p));

  return sortPlatformsByReleaseEra(Array.from(new Set(fbNormalized)), releaseYear);
}

export function resolveValidPlatformForGame(requestedPlatform, availablePlatforms = [], releaseYear = 2024) {
  const year = Number(releaseYear) || 2024;
  const validAvail = filterToSupportedPlatforms(availablePlatforms, [], year);
  const reqTrimmed = String(requestedPlatform || '').trim();
  const reqNorm = reqTrimmed ? normalizePlatformName(reqTrimmed) : '';

  // Caso especial: usuario escribió "Xbox" de forma genérica para juegos de Xbox 360 / Xbox One / Xbox Series X|S
  if (reqNorm === 'Xbox') {
    const hasOriginalXbox = validAvail.includes('Xbox');
    const hasModernXbox = validAvail.some((p) =>
      ['Xbox Series X|S', 'Xbox One', 'Xbox 360'].includes(p)
    );
    if (hasOriginalXbox && (year <= 2005 || !hasModernXbox)) {
      return 'Xbox';
    }
    const xboxOrder =
      year >= 2020
        ? ['Xbox Series X|S', 'Xbox One', 'Xbox 360', 'Xbox']
        : year >= 2013
          ? ['Xbox One', 'Xbox Series X|S', 'Xbox 360', 'Xbox']
          : year >= 2005
            ? ['Xbox 360', 'Xbox One', 'Xbox Series X|S', 'Xbox']
            : ['Xbox', 'Xbox 360', 'Xbox One', 'Xbox Series X|S'];

    for (const xb of xboxOrder) {
      if (validAvail.includes(xb)) return xb;
    }
  }

  if (validAvail.length === 0) {
    return SUPPORTED_PLATFORM_SET.has(reqNorm) ? reqNorm : 'PC';
  }

  const exactMatch = validAvail.find((p) => p.toLowerCase() === reqNorm.toLowerCase());
  if (exactMatch) {
    return exactMatch;
  }

  // Si la plataforma solicitada no existe para este juego, buscar consola de la misma familia (PlayStation, Xbox, Sega)
  // o devolver la plataforma principal original de lanzamiento del juego (validAvail[0])
  const families = [
    ['PS5', 'PS4', 'PS3', 'PS2', 'PS1', 'PSP', 'PS Vita'],
    ['Xbox Series X|S', 'Xbox One', 'Xbox 360', 'Xbox'],
    ['Sega Dreamcast', 'Sega Saturn', 'Sega Genesis'],
    ['iOS', 'Android']
  ];

  for (const fam of families) {
    if (fam.includes(reqNorm)) {
      const famMatch = validAvail.find((p) => fam.includes(p));
      if (famMatch) return famMatch;
    }
  }

  return validAvail[0];
}

function normalizeTitleKey(title = '') {
  return String(title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getTwitchAccessToken(clientId, clientSecret) {
  if (!clientId || !clientSecret) {
    return null;
  }

  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt && lastUsedClientId === clientId) {
    return cachedToken;
  }

  const url = new URL('https://id.twitch.tv/oauth2/token');
  url.searchParams.set('client_id', clientId.trim());
  url.searchParams.set('client_secret', clientSecret.trim());
  url.searchParams.set('grant_type', 'client_credentials');

  const response = await fetch(url.toString(), { method: 'POST' });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Error autenticando con Twitch/IGDB (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  cachedToken = data.access_token;
  tokenExpiresAt = now + (data.expires_in - 120) * 1000;
  lastUsedClientId = clientId;
  return cachedToken;
}

function estimateTimeToBeat(title = '', genres = []) {
  const norm = normalizeTitleKey(title);
  if (KNOWN_TTB_BY_TITLE[norm]) {
    return KNOWN_TTB_BY_TITLE[norm];
  }
  for (const [k, val] of Object.entries(KNOWN_TTB_BY_TITLE)) {
    if (norm.includes(k) || k.includes(norm)) {
      return val;
    }
  }

  const joined = `${title} ${genres.join(' ')}`.toLowerCase();
  if (
    joined.includes('rpg') ||
    joined.includes('fantasy') ||
    joined.includes('persona') ||
    joined.includes('dragon') ||
    joined.includes('witcher') ||
    joined.includes('souls') ||
    joined.includes('elden')
  ) {
    return { main: 40, mainExtra: 65, completionist: 102 };
  }
  if (
    joined.includes('zelda') ||
    joined.includes('assassin') ||
    joined.includes('horizon') ||
    joined.includes('red dead') ||
    joined.includes('gta') ||
    joined.includes('grand theft')
  ) {
    return { main: 32, mainExtra: 55, completionist: 95 };
  }
  if (joined.includes('platform') || joined.includes('mario') || joined.includes('sonic') || joined.includes('kirby')) {
    return { main: 11, mainExtra: 16, completionist: 26 };
  }
  if (joined.includes('resident evil') || joined.includes('silent hill') || joined.includes('horror') || joined.includes('evil')) {
    return { main: 13, mainExtra: 18, completionist: 34 };
  }
  return { main: 16, mainExtra: 26, completionist: 45 };
}

function secondsToHours(sec) {
  if (!sec || sec <= 0) return null;
  return Math.round((sec / 3600) * 10) / 10;
}

export function normalizeRatingTo10(rawScore) {
  const n = Number(rawScore);
  if (!n || n <= 0) return 8.5;
  if (n > 10) {
    return Math.round((n / 10) * 10) / 10;
  }
  return Math.round(n * 10) / 10;
}

/**
 * Búsqueda pública en segundo plano (sin requerir llaves al usuario)
 * para cualquier juego que no esté en el catálogo base local.
 */
async function searchPublicGameBridge(query) {
  if (!query || query.length < 2) return [];
  try {
    const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(
      query
    )}&l=spanish&cc=US`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'GameVault/1.0' }
    });
    if (!res.ok) return [];
    const data = await res.json();
    const items = (data.items || []).filter((item) => !isStandaloneDlcOrNonGameItem(item.name));

    return items.slice(0, 14).map((item) => {
      const appId = item.id;
      const ttb = estimateTimeToBeat(item.name, []);
      const score = item.metascore ? normalizeRatingTo10(item.metascore) : 8.5;

      return {
        igdbId: Number(`900${appId}`),
        title: item.name,
        coverUrl: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900_2x.jpg`,
        backdropUrl: `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`,
        releaseYear: 2023,
        igdbRating: score,
        platforms: ['PC', 'PS5', 'Xbox Series X|S', 'Nintendo Switch'],
        genres: ['Acción', 'Aventura'],
        developer: 'Catálogo Global',
        summary: `${item.name} — Información y estimación de tiempos de duración (Historia Principal, Principal + Extras y Complecionista).`,
        timeToBeat: ttb,
        dlcs: getKnownDlcsForGame(item.name)
      };
    });
  } catch {
    return [];
  }
}

export async function searchGamesIGDB(query, config = {}) {
  const cleanQuery = (query || '').trim();
  const normQuery = normalizeTitleKey(cleanQuery);
  const dlcRedirect = STANDALONE_DLC_TO_BASE_GAME[normQuery];
  const effectiveQuery = dlcRedirect ? dlcRedirect.baseTitle : cleanQuery;

  const clientId = (
    process.env.TWITCH_CLIENT_ID ||
    config.twitchClientId ||
    SERVER_TWITCH_CLIENT_ID ||
    ''
  ).trim();
  const clientSecret = (
    process.env.TWITCH_CLIENT_SECRET ||
    config.twitchClientSecret ||
    SERVER_TWITCH_CLIENT_SECRET ||
    ''
  ).trim();

  // 1. Buscar coincidencias instantáneas en la base curada (incluyendo coincidencia insensible a acentos, por nombre de DLC interno y sin sufijos de edición/consola)
  const stripAccents = (s = '') =>
    String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const lowerQuery = stripAccents(effectiveQuery);
  const strippedSearchNorm = normalizeTitleKey(effectiveQuery)
    .replace(/\b(remake|remastered|remaster|switch 2|nintendo switch|switch|ps5|ps4|xbox|pc)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const rawLocalMatches = effectiveQuery
    ? CURATED_IGDB_CATALOG.filter((g) => {
        const gTitleClean = stripAccents(g.title);
        const gTitleNorm = normalizeTitleKey(g.title);
        return (
          gTitleClean.includes(lowerQuery) ||
          gTitleNorm.includes(normalizeTitleKey(effectiveQuery)) ||
          (strippedSearchNorm.length >= 4 && gTitleNorm.includes(strippedSearchNorm)) ||
          g.genres.some((genre) => stripAccents(genre).includes(lowerQuery)) ||
          g.platforms.some((p) => stripAccents(p).includes(lowerQuery)) ||
          (g.developer && stripAccents(g.developer).includes(lowerQuery)) ||
          (Array.isArray(g.dlcs) &&
            g.dlcs.some((d) => stripAccents(d.name).includes(stripAccents(cleanQuery))))
        );
      })
    : CURATED_IGDB_CATALOG;

  const localMatches = rawLocalMatches.map((g) => ({
    ...g,
    dlcs: getKnownDlcsForGame(g.title, g.dlcs)
  }));

  // 2. Si el servidor tiene credenciales Twitch/IGDB en .env, consultar api.igdb.com/v4 en vivo
  if (clientId && clientSecret) {
    try {
      const token = await getTwitchAccessToken(clientId, clientSecret);
      const fetchIgdbQuery = async (qStr) => {
        const escaped = qStr.replace(/"/g, '\\"');
        const body = qStr
          ? `search "${escaped}"; fields name, category, version_parent, parent_game, summary, first_release_date, total_rating, rating, total_rating_count, rating_count, cover.image_id, artworks.image_id, screenshots.image_id, genres.name, platforms.name, ports.platforms.name, remasters.platforms.name, expanded_games.platforms.name, involved_companies.company.name, involved_companies.developer, dlcs.name, expansions.name; limit 25;`
          : `fields name, category, summary, first_release_date, total_rating, rating, total_rating_count, rating_count, cover.image_id, artworks.image_id, screenshots.image_id, genres.name, platforms.name, ports.platforms.name, remasters.platforms.name, expanded_games.platforms.name, involved_companies.company.name, involved_companies.developer, dlcs.name, expansions.name; where total_rating != null & cover != null; sort total_rating desc; limit 20;`;
        const res = await fetch('https://api.igdb.com/v4/games', {
          method: 'POST',
          headers: {
            'Client-ID': clientId,
            Authorization: `Bearer ${token}`,
            'Content-Type': 'text/plain'
          },
          body
        });
        if (!res.ok) return [];
        const json = await res.json();
        return Array.isArray(json) ? json : [];
      };

      let rawJson = await fetchIgdbQuery(effectiveQuery);
      const strippedIgdbQuery = effectiveQuery
        .replace(/\b(remake|remastered|remaster|switch 2|nintendo switch|switch|ps5|ps4|xbox|pc)\b/gi, '')
        .replace(/[()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (
        rawJson.length < 3 &&
        strippedIgdbQuery.length >= 3 &&
        strippedIgdbQuery.toLowerCase() !== effectiveQuery.toLowerCase()
      ) {
        const fallbackJson = await fetchIgdbQuery(strippedIgdbQuery);
        const existingIds = new Set(rawJson.map((x) => x.id));
        for (const item of fallbackJson) {
          if (!existingIds.has(item.id)) {
            existingIds.add(item.id);
            rawJson.push(item);
          }
        }
      }

      if (rawJson.length > 0) {
        const isFanHackTitle = (name = '') =>
          /\b(randomizer|coop|co-op mod|redux|kaizo|rom hack)\b/i.test(name);
        const rawGames = rawJson.filter(
          (g) =>
            g &&
            g.name &&
            !isStandaloneDlcOrNonGameItem(g.name) &&
            !isFanHackTitle(g.name) &&
            g.category !== 1 &&
            g.category !== 2 &&
            g.category !== 5 // Excluir mods de fans
        );
        const gameIds = rawGames.map((g) => g.id).filter(Boolean);

        const ttbMap = new Map();
        if (gameIds.length > 0) {
          try {
            const ttbRes = await fetch('https://api.igdb.com/v4/game_time_to_beats', {
              method: 'POST',
              headers: {
                'Client-ID': clientId,
                Authorization: `Bearer ${token}`,
                'Content-Type': 'text/plain'
              },
              body: `fields game_id, hastily, normally, completely, count; where game_id = (${gameIds.join(',')}); limit 50;`
            });
            if (ttbRes.ok) {
              const ttbList = await ttbRes.json();
              for (const item of ttbList) {
                ttbMap.set(item.game_id, item);
              }
            }
          } catch {
            // Fallback a estimación local de TTB
          }
        }

        const rawMapped = rawGames.map((g) => {
          const releaseYearFromApi = g.first_release_date
            ? new Date(g.first_release_date * 1000).getFullYear()
            : null;
          const curatedMatch = CURATED_IGDB_CATALOG.find(
            (c) =>
              c.igdbId === g.id ||
              (c.title.toLowerCase() === (g.name || '').toLowerCase() &&
                (!releaseYearFromApi || Math.abs((c.releaseYear || 2024) - releaseYearFromApi) <= 3))
          );

          const isOfficialRemake = g.category === 8 && !/\bremake\b/i.test(g.name || '');
          const displayTitle = curatedMatch?.title
            ? curatedMatch.title
            : isOfficialRemake
              ? `${g.name} (Remake)`
              : g.name;

          const ttbRaw = ttbMap.get(g.id);
          let timeToBeat = null;

          if (ttbRaw && (ttbRaw.normally || ttbRaw.hastily || ttbRaw.completely)) {
            const hastilyHrs = secondsToHours(ttbRaw.hastily);
            const normallyHrs = secondsToHours(ttbRaw.normally);
            const completelyHrs = secondsToHours(ttbRaw.completely);

            const main = hastilyHrs || normallyHrs || 12;
            const mainExtra =
              normallyHrs && hastilyHrs && normallyHrs > hastilyHrs
                ? normallyHrs
                : Math.round(main * 1.45 * 10) / 10;
            const completionist = completelyHrs || Math.round(mainExtra * 1.5 * 10) / 10;

            timeToBeat = { main, mainExtra, completionist };
          } else if (curatedMatch) {
            timeToBeat = curatedMatch.timeToBeat;
          } else {
            const genres = (g.genres || []).map((x) => x.name);
            timeToBeat = estimateTimeToBeat(g.name, genres);
          }

          const releaseYear = releaseYearFromApi || curatedMatch?.releaseYear || 2024;

          const allRawPlatformNames = [
            ...(g.platforms || []).map((p) => p.name),
            ...(g.ports || []).flatMap((port) => (port.platforms || []).map((p) => p.name)),
            ...(g.remasters || []).flatMap((rem) => (rem.platforms || []).map((p) => p.name)),
            ...(g.expanded_games || []).flatMap((exp) => (exp.platforms || []).map((p) => p.name))
          ].filter(Boolean);

          const directSupportedPlatforms = filterToSupportedPlatforms(
            allRawPlatformNames,
            [],
            releaseYear
          );
          const hasRawPlatforms = allRawPlatformNames.length > 0;
          const onlyUnsupportedPlatforms = hasRawPlatforms && directSupportedPlatforms.length === 0;

          const finalPlatforms =
            directSupportedPlatforms.length > 0
              ? directSupportedPlatforms
              : filterToSupportedPlatforms(curatedMatch?.platforms || ['PC'], ['PC'], releaseYear);

          const developerEntry =
            (g.involved_companies || []).find((ic) => ic.developer) ||
            (g.involved_companies || [])[0];

          const coverId = g.cover?.image_id;
          const backdropId = g.artworks?.[0]?.image_id || g.screenshots?.[0]?.image_id;

          const apiDlcNames = [
            ...(g.expansions || []).map((e) => e.name),
            ...(g.dlcs || []).map((d) => d.name)
          ].filter(Boolean);

          const resolvedDlcs =
            apiDlcNames.length > 0
              ? apiDlcNames.slice(0, 6).map((name, idx) => ({
                  id: `dlc-${g.id}-${idx + 1}`,
                  name,
                  completed: false
                }))
              : getKnownDlcsForGame(g.name, curatedMatch?.dlcs);

          const ratingCount = Number(g.total_rating_count || g.rating_count || 0);
          const isExactTitle =
            normalizeTitleKey(displayTitle) === normQuery ||
            normalizeTitleKey(g.name) === normQuery ||
            normalizeTitleKey(g.name) === strippedSearchNorm;
          const wantsRemake = /\b(remake|switch)\b/i.test(effectiveQuery);
          const popularityScore =
            ratingCount +
            (isExactTitle ? 250 : 0) +
            (curatedMatch ? 300 : 0) +
            (wantsRemake && g.category === 8 ? 350 : 0) +
            (g.version_parent ? -200 : 0) +
            (onlyUnsupportedPlatforms ? -1000 : 0);

          return {
            igdbId: g.id,
            title: displayTitle,
            coverUrl: coverId
              ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${coverId}.webp`
              : curatedMatch?.coverUrl || '',
            backdropUrl: backdropId
              ? `https://images.igdb.com/igdb/image/upload/t_1080p/${backdropId}.webp`
              : curatedMatch?.backdropUrl || '',
            releaseYear,
            igdbRating: normalizeRatingTo10(
              g.total_rating || g.rating || curatedMatch?.igdbRating || 8.5
            ),
            platforms: finalPlatforms.length > 0 ? finalPlatforms : ['PC'],
            genres: (g.genres || []).map((x) => x.name),
            developer:
              developerEntry?.company?.name || curatedMatch?.developer || 'Estudio Independiente',
            summary: g.summary || curatedMatch?.summary || 'Sin descripción disponible.',
            timeToBeat,
            dlcs: resolvedDlcs,
            _onlyUnsupported: onlyUnsupportedPlatforms,
            _popularityScore: popularityScore,
            _ratingCount: ratingCount,
            _isVersionChild: Boolean(g.version_parent)
          };
        });

        // Filtrar ports de juguetes LCD / navegadores / móviles antiguos cuando existen versiones de consola/PC
        const hasSupportedCandidates = rawMapped.some((item) => !item._onlyUnsupported);
        const filteredMapped = hasSupportedCandidates
          ? rawMapped.filter((item) => !item._onlyUnsupported)
          : rawMapped;

        // Ordenar priorizando el lanzamiento principal y mayor relevancia
        filteredMapped.sort((a, b) => b._popularityScore - a._popularityScore);

        // Consolidar entradas con el mismo título que son simples ports/ediciones, manteniendo separados remakes reales de otra generación
        const consolidated = [];
        for (const item of filteredMapped) {
          const key = normalizeTitleKey(item.title);
          const existingSameTitle = consolidated.find((c) => normalizeTitleKey(c.title) === key);

          if (!existingSameTitle) {
            const cleanItem = { ...item };
            delete cleanItem._onlyUnsupported;
            delete cleanItem._popularityScore;
            delete cleanItem._ratingCount;
            delete cleanItem._isVersionChild;
            consolidated.push(cleanItem);
          } else {
            const yearDiff = Math.abs((item.releaseYear || 2024) - (existingSameTitle.releaseYear || 2024));
            const isDistinctGenerationRemake =
              yearDiff >= 6 && item._ratingCount >= 20 && !item._isVersionChild;

            if (isDistinctGenerationRemake) {
              const cleanItem = { ...item };
              delete cleanItem._onlyUnsupported;
              delete cleanItem._popularityScore;
              delete cleanItem._ratingCount;
              delete cleanItem._isVersionChild;
              consolidated.push(cleanItem);
            } else {
              // Fusionar plataformas válidas en la entrada principal para que tenga todas sus consolas
              const mergedPlats = filterToSupportedPlatforms(
                [...existingSameTitle.platforms, ...item.platforms],
                [],
                existingSameTitle.releaseYear
              );
              if (mergedPlats.length > 0) {
                existingSameTitle.platforms = mergedPlats;
              }
            }
          }
        }

        if (consolidated.length > 0) {
          const seenKeys = new Set(consolidated.map((m) => normalizeTitleKey(m.title)));
          const combinedLive = [...consolidated];
          for (const localItem of localMatches) {
            const k = normalizeTitleKey(localItem.title);
            if (!seenKeys.has(k)) {
              seenKeys.add(k);
              combinedLive.push(localItem);
            } else {
              // Asegurar que la entrada en vivo también incluya todas las plataformas conocidas del catálogo curado si son de la misma época
              const liveMatch = combinedLive.find(
                (m) =>
                  normalizeTitleKey(m.title) === k &&
                  Math.abs((m.releaseYear || 2024) - (localItem.releaseYear || 2024)) <= 5
              );
              if (liveMatch) {
                liveMatch.platforms = filterToSupportedPlatforms(
                  [...liveMatch.platforms, ...(localItem.platforms || [])],
                  [],
                  liveMatch.releaseYear
                );
              }
            }
          }
          return {
            source: 'igdb_live',
            igdbConnected: true,
            results: combinedLive
          };
        }
      }
    } catch {
      // Continuar de forma transparente al bridge público en segundo plano
    }
  }

  // 3. Modo transparente en segundo plano: combina catálogo curado + búsqueda global en vivo
  if (!effectiveQuery) {
    return {
      source: 'igdb_background',
      igdbConnected: true,
      results: localMatches
    };
  }

  const publicBridgeResults = await searchPublicGameBridge(effectiveQuery);
  const seenTitles = new Set(localMatches.map((m) => normalizeTitleKey(m.title)));
  const merged = [...localMatches];

  for (const pubItem of publicBridgeResults) {
    const key = normalizeTitleKey(pubItem.title);
    if (!seenTitles.has(key)) {
      seenTitles.add(key);
      merged.push(pubItem);
    }
  }

  return {
    source: 'igdb_background',
    igdbConnected: true,
    results: merged
  };
}

export async function findBestGameMatch(rawTitle, config = {}, preferredPlatform = '') {
  const clean = (rawTitle || '').trim();
  if (!clean) return null;

  const normQuery = normalizeTitleKey(clean);
  const dlcRedirect = STANDALONE_DLC_TO_BASE_GAME[normQuery];
  const targetTitle = dlcRedirect ? dlcRedirect.baseTitle : clean;
  const targetNorm = normalizeTitleKey(targetTitle);
  const normPrefPlatform = preferredPlatform ? normalizePlatformName(preferredPlatform) : '';

  const applyDlcPrecheck = (gameObj) => {
    const baseDlcs = getKnownDlcsForGame(gameObj.title, gameObj.dlcs);
    const cleanedPlatforms = filterToSupportedPlatforms(
      gameObj.platforms || [],
      ['PC'],
      gameObj.releaseYear || 2024
    );
    const enriched = {
      ...gameObj,
      platforms: cleanedPlatforms.length > 0 ? cleanedPlatforms : ['PC']
    };
    if (!dlcRedirect) {
      return { ...enriched, dlcs: baseDlcs };
    }
    const updatedDlcs = baseDlcs.map((d) =>
      d.name.toLowerCase().includes(dlcRedirect.dlcName.toLowerCase())
        ? { ...d, completed: true }
        : d
    );
    return { ...enriched, dlcs: updatedDlcs };
  };

  // 1. Coincidencia exacta (o sin sufijos de edición) en el catálogo curado
  const stripEditionSuffix = (str = '') =>
    normalizeTitleKey(str)
      .replace(/\b(remake|remastered|director s cut|final mix|goty|complete edition)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const catalogCandidates = CURATED_IGDB_CATALOG.filter(
    (g) =>
      normalizeTitleKey(g.title) === targetNorm ||
      stripEditionSuffix(g.title) === stripEditionSuffix(targetTitle)
  );

  if (catalogCandidates.length > 0) {
    const catalogWithPref = normPrefPlatform
      ? catalogCandidates.find((g) =>
          (g.platforms || []).some((p) => normalizePlatformName(p) === normPrefPlatform)
        )
      : null;

    // Si hay coincidencia en el catálogo curado y soporta la plataforma pedida (o no es una consola retro clásica ausente en un remake moderno)
    const retroConsoles = new Set([
      'PS1',
      'PS2',
      'N64',
      'SNES',
      'NES',
      'GameCube',
      'GBA',
      'Game Boy / GBC',
      'Sega Genesis',
      'Sega Saturn',
      'Sega Dreamcast'
    ]);
    const chosenCatalog = catalogWithPref || catalogCandidates[0];
    const isRetroRequestedOnModernRemake =
      !catalogWithPref &&
      normPrefPlatform &&
      retroConsoles.has(normPrefPlatform) &&
      (chosenCatalog.releaseYear || 2024) >= 2015;

    if (!isRetroRequestedOnModernRemake) {
      return applyDlcPrecheck({ ...chosenCatalog, matchedFromCatalog: true });
    }
  }

  // 2. Búsqueda global en segundo plano
  try {
    const searchRes = await searchGamesIGDB(targetTitle, config);
    if (searchRes.results && searchRes.results.length > 0) {
      const exactTitleCandidates = searchRes.results.filter(
        (r) =>
          normalizeTitleKey(r.title) === targetNorm ||
          stripEditionSuffix(r.title) === stripEditionSuffix(targetTitle)
      );

      let chosen = null;
      if (exactTitleCandidates.length > 0) {
        if (normPrefPlatform) {
          chosen = exactTitleCandidates.find((r) =>
            (r.platforms || []).some((p) => normalizePlatformName(p) === normPrefPlatform)
          );
        }
        if (!chosen) {
          chosen = exactTitleCandidates[0];
        }
      } else {
        if (normPrefPlatform) {
          chosen = searchRes.results.find((r) =>
            (r.platforms || []).some((p) => normalizePlatformName(p) === normPrefPlatform)
          );
        }
        if (!chosen) {
          chosen = searchRes.results[0];
        }
      }

      return applyDlcPrecheck({ ...chosen, matchedFromCatalog: true });
    }
  } catch {
    // Fallback
  }

  if (catalogCandidates.length > 0) {
    return applyDlcPrecheck({ ...catalogCandidates[0], matchedFromCatalog: true });
  }

  // 3. Estimación inteligente si es un título personalizado
  const ttb = estimateTimeToBeat(targetTitle, []);
  return applyDlcPrecheck({
    igdbId: null,
    title: targetTitle,
    coverUrl: '',
    releaseYear: 2024,
    igdbRating: 8.5,
    platforms: ['PC', 'PS5', 'Nintendo Switch', 'Xbox Series X|S'],
    genres: ['Acción', 'Aventura'],
    developer: 'Estudio',
    summary: '',
    timeToBeat: ttb,
    matchedFromCatalog: false
  });
}
