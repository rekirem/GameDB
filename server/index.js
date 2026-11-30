import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { INITIAL_USER_COLLECTION, CURATED_IGDB_CATALOG, SUPPORTED_PLATFORMS } from './catalog.js';
import {
  searchGamesIGDB,
  normalizeRatingTo10,
  findBestGameMatch,
  getKnownDlcsForGame,
  filterToSupportedPlatforms,
  resolveValidPlatformForGame
} from './igdb.js';
import {
  applyEditionToDlcs,
  getAvailableEditionsForGame,
  doesEditionIncludeDlc
} from './editions.js';
import {
  parseXlsxBufferToMatrix,
  parseCsvTextToMatrix,
  matrixToSpreadsheetRows,
  generateTemplateCsvContent
} from './spreadsheet.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(PROJECT_ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

// Load .env if present
const ENV_PATH = path.join(PROJECT_ROOT, '.env');
function refreshEnvFromFile() {
  if (fs.existsSync(ENV_PATH)) {
    const envContent = fs.readFileSync(ENV_PATH, 'utf-8');
    for (const line of envContent.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        if (val) {
          process.env[key] = val;
        }
      }
    }
  }
}
refreshEnvFromFile();

function sanitizeAndRepairGames(games = []) {
  return games.map((g) => {
    const catalogMatch = CURATED_IGDB_CATALOG.find(
      (c) =>
        (g.igdbId && c.igdbId === g.igdbId) ||
        c.title.toLowerCase() === (g.title || '').toLowerCase()
    );

    const coverUrl = g.coverUrl !== undefined ? g.coverUrl : (catalogMatch?.coverUrl || '');
    const releaseYear = Number(g.releaseYear) || catalogMatch?.releaseYear || 2024;
    const igdbRating = normalizeRatingTo10(g.igdbRating ?? catalogMatch?.igdbRating ?? 8.5);
    const isUntouchedStatus = g.status === 'backlog' || g.status === 'wishlist';

    const rawAvailable = [
      ...(Array.isArray(g.availablePlatforms) ? g.availablePlatforms : []),
      ...(catalogMatch?.platforms || [])
    ];
    const cleanedAvailable = filterToSupportedPlatforms(
      rawAvailable,
      [g.platform || 'PC'],
      releaseYear
    );
    const resolvedPlatform = resolveValidPlatformForGame(
      g.platform || 'PC',
      cleanedAvailable,
      releaseYear
    );
    const finalAvailable = cleanedAvailable.includes(resolvedPlatform)
      ? cleanedAvailable
      : [resolvedPlatform, ...cleanedAvailable];

    return {
      id: g.id,
      igdbId: g.igdbId ?? catalogMatch?.igdbId ?? null,
      title: g.title,
      coverUrl,
      releaseYear,
      igdbRating,
      platform: resolvedPlatform,
      availablePlatforms: finalAvailable.length > 0 ? finalAvailable : [resolvedPlatform],
      edition: g.edition || 'Edición Estándar',
      genres: Array.isArray(g.genres) ? g.genres : catalogMatch?.genres || ['Acción', 'Aventura'],
      developer: g.developer || catalogMatch?.developer || 'Estudio',
      summary: g.summary || catalogMatch?.summary || '',
      status: g.status || 'backlog',
      completionType: g.status === 'completed' ? g.completionType || 'partial' : null,
      userRating:
        g.userRating !== undefined && g.userRating !== null && g.userRating !== ''
          ? normalizeRatingTo10(g.userRating)
          : null,
      hoursPlayed: isUntouchedStatus ? 0 : Number(g.hoursPlayed) || 0,
      timeToBeat: {
        main: Number(g.timeToBeat?.main) || catalogMatch?.timeToBeat?.main || 15,
        mainExtra: Number(g.timeToBeat?.mainExtra) || catalogMatch?.timeToBeat?.mainExtra || 25,
        completionist:
          Number(g.timeToBeat?.completionist) || catalogMatch?.timeToBeat?.completionist || 42
      },
      dlcs: getKnownDlcsForGame(
        g.title,
        Array.isArray(g.dlcs) && g.dlcs.length > 0 ? g.dlcs : catalogMatch?.dlcs
      ),
      notes: g.notes || '',
      addedAt: g.addedAt || new Date().toISOString()
    };
  });
}

function loadDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initialDb = {
      config: {
        twitchClientId: process.env.TWITCH_CLIENT_ID || '',
        twitchClientSecret: process.env.TWITCH_CLIENT_SECRET || ''
      },
      games: sanitizeAndRepairGames(INITIAL_USER_COLLECTION)
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initialDb, null, 2), 'utf-8');
    return initialDb;
  }

  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    const games = sanitizeAndRepairGames(
      Array.isArray(parsed.games) ? parsed.games : INITIAL_USER_COLLECTION
    );
    const updatedDb = {
      config: parsed.config || {
        twitchClientId: process.env.TWITCH_CLIENT_ID || '',
        twitchClientSecret: process.env.TWITCH_CLIENT_SECRET || ''
      },
      games
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(updatedDb, null, 2), 'utf-8');
    return updatedDb;
  } catch {
    return {
      config: { twitchClientId: '', twitchClientSecret: '' },
      games: sanitizeAndRepairGames(INITIAL_USER_COLLECTION)
    };
  }
}

let db = loadDatabase();

function saveDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // 1. Get application state
  app.get('/api/state', (_req, res) => {
    res.json({
      games: db.games
    });
  });

  // 2. Search IGDB (Live v4 + Public Bridge + Curated Catalog)
  app.get('/api/igdb/search', async (req, res) => {
    try {
      refreshEnvFromFile();
      const q = String(req.query.q || '');
      const result = await searchGamesIGDB(q, db.config);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 3. Add a game to collection
  app.post('/api/games', (req, res) => {
    const payload = req.body;
    const items = Array.isArray(payload) ? payload : [payload];
    const created = [];

    for (const item of items) {
      if (!item || !item.title) continue;
      const status = item.status || 'backlog';
      const isUntouched = status === 'backlog' || status === 'wishlist';
      const edition = item.edition || 'Edición Estándar';

      const initialDlcs = Array.isArray(item.dlcs) && item.dlcs.length > 0
        ? item.dlcs.map((d, idx) => ({
            id: d.id || `dlc-${Date.now()}-${idx}`,
            name: d.name,
            completed: Boolean(d.completed)
          }))
        : applyEditionToDlcs(edition, getKnownDlcsForGame(item.title), item.title);

      const newGame = {
        id: item.id || `game-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        igdbId: item.igdbId || null,
        title: item.title,
        coverUrl: item.coverUrl || '',
        releaseYear: Number(item.releaseYear) || 2024,
        igdbRating: normalizeRatingTo10(item.igdbRating || 8.5),
        platform: item.platform || 'PC',
        availablePlatforms: Array.isArray(item.availablePlatforms)
          ? item.availablePlatforms
          : [item.platform || 'PC'],
        edition,
        genres: Array.isArray(item.genres) ? item.genres : ['Acción', 'Aventura'],
        developer: item.developer || 'Estudio',
        summary: item.summary || '',
        status,
        completionType: status === 'completed' ? item.completionType || 'partial' : null,
        userRating:
          item.userRating !== undefined && item.userRating !== null && item.userRating !== ''
            ? normalizeRatingTo10(item.userRating)
            : null,
        hoursPlayed: isUntouched ? 0 : Number(item.hoursPlayed) || 0,
        timeToBeat: {
          main: Number(item.timeToBeat?.main) || 15,
          mainExtra: Number(item.timeToBeat?.mainExtra) || 25,
          completionist: Number(item.timeToBeat?.completionist) || 42
        },
        dlcs: initialDlcs,
        notes: item.notes || '',
        addedAt: item.addedAt || new Date().toISOString()
      };
      db.games.unshift(newGame);
      created.push(newGame);
    }

    saveDatabase();
    res.status(201).json({ created, games: db.games });
  });

  // 4. Update an existing game
  app.put('/api/games/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.games.findIndex((g) => g.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Juego no encontrado en tu colección.' });
    }

    const existing = db.games[idx];
    const updates = req.body || {};

    const nextStatus = updates.status ?? existing.status;
    let nextCompletionType =
      updates.completionType !== undefined ? updates.completionType : existing.completionType;

    if (nextStatus === 'completed' && !nextCompletionType) {
      nextCompletionType = 'partial';
    } else if (nextStatus !== 'completed') {
      nextCompletionType = null;
    }

    const isUntouched = nextStatus === 'backlog' || nextStatus === 'wishlist';

    const updatedGame = {
      ...existing,
      ...updates,
      edition: updates.edition !== undefined ? updates.edition : (existing.edition || 'Edición Estándar'),
      status: nextStatus,
      completionType: nextCompletionType,
      hoursPlayed: isUntouched
        ? 0
        : updates.hoursPlayed !== undefined
        ? Number(updates.hoursPlayed)
        : existing.hoursPlayed,
      userRating:
        updates.userRating !== undefined
          ? updates.userRating === null || updates.userRating === ''
            ? null
            : normalizeRatingTo10(updates.userRating)
          : existing.userRating,
      timeToBeat: updates.timeToBeat
        ? {
            main: Number(updates.timeToBeat.main) || 0,
            mainExtra: Number(updates.timeToBeat.mainExtra) || 0,
            completionist: Number(updates.timeToBeat.completionist) || 0
          }
        : existing.timeToBeat,
      dlcs: Array.isArray(updates.dlcs)
        ? updates.dlcs.map((d, idx) => ({
            id: d.id || `dlc-${Date.now()}-${idx}`,
            name: String(d.name || '').trim(),
            completed: Boolean(d.completed)
          }))
        : existing.dlcs || []
    };

    db.games[idx] = updatedGame;
    saveDatabase();
    res.json({ game: updatedGame, games: db.games });
  });

  // 5a. Clear all games from collection
  app.delete('/api/games', (_req, res) => {
    db.games = [];
    saveDatabase();
    res.json({ games: db.games });
  });

  // 5b. Delete a single game
  app.delete('/api/games/:id', (req, res) => {
    const { id } = req.params;
    db.games = db.games.filter((g) => g.id !== id);
    saveDatabase();
    res.json({ games: db.games });
  });

  // 5c. Import backup JSON (sync from Drive / mobile PWA)
  app.post('/api/games/import-backup', (req, res) => {
    const incoming = req.body?.games;
    if (!Array.isArray(incoming)) {
      return res.status(400).json({ error: 'Formato de respaldo inválido.' });
    }
    db.games = sanitizeAndRepairGames(incoming);
    saveDatabase();
    res.json({ games: db.games });
  });

  // 6. Download Spreadsheet Template (.csv compatible with Excel & Google Sheets)
  app.get('/api/games/template.csv', (_req, res) => {
    const csvContent = generateTemplateCsvContent();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="plantilla_backlog_completionist.csv"'
    );
    res.send(csvContent);
  });

  async function enrichSingleSpreadsheetRow(row) {
    let rowIssues = Array.isArray(row.issues) ? [...row.issues] : [];
    const match = row.title
      ? await findBestGameMatch(row.title, db.config, row.platform)
      : null;

    if (row.title && (!match || !match.matchedFromCatalog || !match.coverUrl)) {
      rowIssues.push(
        `No se encontró "${row.title}" en el catálogo automático (puedes corregirlo o pasarlo a carga manual)`
      );
    }

    const releaseYear = match?.releaseYear || 2024;
    const validAvailable = filterToSupportedPlatforms(
      match?.platforms || [],
      ['PC'],
      releaseYear
    );
    const chosenPlatform = resolveValidPlatformForGame(
      row.platform,
      validAvailable,
      releaseYear
    );

    if (match?.matchedFromCatalog && validAvailable.includes(chosenPlatform)) {
      rowIssues = rowIssues.filter((iss) => !iss.startsWith('Plataforma '));
    }

    const isUntouched = row.status === 'backlog' || row.status === 'wishlist';
    let finalHours = row.hoursPlayed;
    if (!isUntouched && (!finalHours || finalHours <= 0) && match?.timeToBeat) {
      if (row.status === 'completed' && row.completionType === '100%') {
        finalHours = match.timeToBeat.completionist;
      } else if (row.status === 'completed') {
        finalHours = match.timeToBeat.main;
      }
    }

    const rawDlcs = match?.dlcs || getKnownDlcsForGame(match?.title || row.title);
    const rowEdition = row.edition || 'Edición Estándar';
    const resolvedDlcs = applyEditionToDlcs(rowEdition, rawDlcs, match?.title || row.title);

    return {
      rowNumber: row.rowNumber,
      igdbId: match?.igdbId || null,
      title: match?.matchedFromCatalog ? match.title : row.title,
      originalTitle: row.title,
      coverUrl: match?.coverUrl || '',
      releaseYear,
      igdbRating: normalizeRatingTo10(match?.igdbRating || 8.5),
      platform: chosenPlatform,
      availablePlatforms: validAvailable.length > 0 ? validAvailable : [chosenPlatform],
      edition: rowEdition,
      genres: match?.genres || ['Acción', 'Aventura'],
      developer: match?.developer || 'Estudio',
      summary: match?.summary || '',
      status: row.status,
      completionType: row.status === 'completed' ? row.completionType || 'partial' : null,
      hoursPlayed: isUntouched ? 0 : finalHours || 0,
      userRating: row.userRating,
      timeToBeat: match?.timeToBeat || { main: 15, mainExtra: 25, completionist: 42 },
      dlcs: resolvedDlcs,
      notes: row.notes || '',
      matchedFromCatalog: Boolean(match?.matchedFromCatalog),
      hasIssues: rowIssues.length > 0,
      issues: rowIssues
    };
  }

  // 7a. Parse Spreadsheet Raw Rows (Fast step 1 for progress tracking)
  app.post('/api/games/parse-spreadsheet-raw', (req, res) => {
    try {
      const { fileName = '', fileBase64 = '', rawText = '' } = req.body || {};
      let matrix = [];

      if (fileName.toLowerCase().endsWith('.xlsx') && fileBase64) {
        const buffer = Buffer.from(fileBase64, 'base64');
        matrix = parseXlsxBufferToMatrix(buffer);
      } else if (rawText) {
        matrix = parseCsvTextToMatrix(rawText);
      } else if (fileBase64) {
        const decodedText = Buffer.from(fileBase64, 'base64').toString('utf-8');
        matrix = parseCsvTextToMatrix(decodedText);
      }

      const rawRows = matrixToSpreadsheetRows(matrix);
      if (rawRows.length === 0) {
        return res.status(400).json({
          error:
            'No se encontraron filas válidas en la hoja de cálculo. Asegúrate de incluir al menos la columna "Titulo".'
        });
      }

      res.json({ rawRows });
    } catch (err) {
      res.status(400).json({
        error: err.message || 'Error al leer la hoja de cálculo.'
      });
    }
  });

  // 7b. Enrich a chunk of raw rows (Step 2 for real-time progress bar)
  app.post('/api/games/enrich-rows', async (req, res) => {
    try {
      const { rows = [] } = req.body || {};
      const enrichedRows = [];
      for (const row of rows) {
        enrichedRows.push(await enrichSingleSpreadsheetRow(row));
      }
      res.json({ rows: enrichedRows });
    } catch (err) {
      res.status(400).json({
        error: err.message || 'Error al enriquecer el lote de filas.'
      });
    }
  });

  // 7c. Parse & Enrich Spreadsheet (.csv, .tsv, or .xlsx) in a single call
  app.post('/api/games/parse-spreadsheet', async (req, res) => {
    try {
      const { fileName = '', fileBase64 = '', rawText = '' } = req.body || {};
      let matrix = [];

      if (fileName.toLowerCase().endsWith('.xlsx') && fileBase64) {
        const buffer = Buffer.from(fileBase64, 'base64');
        matrix = parseXlsxBufferToMatrix(buffer);
      } else if (rawText) {
        matrix = parseCsvTextToMatrix(rawText);
      } else if (fileBase64) {
        const decodedText = Buffer.from(fileBase64, 'base64').toString('utf-8');
        matrix = parseCsvTextToMatrix(decodedText);
      }

      const rawRows = matrixToSpreadsheetRows(matrix);
      if (rawRows.length === 0) {
        return res.status(400).json({
          error:
            'No se encontraron filas válidas en la hoja de cálculo. Asegúrate de incluir al menos la columna "Titulo".'
        });
      }

      const enrichedRows = [];
      for (const row of rawRows) {
        enrichedRows.push(await enrichSingleSpreadsheetRow(row));
      }

      res.json({ rows: enrichedRows });
    } catch (err) {
      res.status(400).json({
        error: err.message || 'Error al procesar la hoja de cálculo.'
      });
    }
  });

  // Mount Vite middleware in development or static dist in production
  const distPath = path.join(PROJECT_ROOT, 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, () => {
    console.log(`\n=============================================================`);
    console.log(`🎮 Backlog Completionist corriendo en: http://localhost:${PORT}`);
    console.log(`=============================================================\n`);
  });
}

startServer();
