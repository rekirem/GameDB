import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURATED_IGDB_CATALOG } from '../server/catalog.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DB_PATH = path.join(ROOT, 'data', 'db.json');

if (!fs.existsSync(PUBLIC_DIR)) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
}

// 1. Export current db.json as initial snapshot for autonomous web/PWA mode
if (fs.existsSync(DB_PATH)) {
  const dbRaw = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
  const snapshot = {
    version: 1,
    snapshotAt: new Date().toISOString(),
    games: Array.isArray(dbRaw.games) ? dbRaw.games : []
  };
  fs.writeFileSync(
    path.join(PUBLIC_DIR, 'initial-db.json'),
    JSON.stringify(snapshot),
    'utf-8'
  );
  console.log(`✓ Synced public/initial-db.json (${snapshot.games.length} games)`);
} else {
  fs.writeFileSync(
    path.join(PUBLIC_DIR, 'initial-db.json'),
    JSON.stringify({ version: 1, games: [] }),
    'utf-8'
  );
}

// 2. Export curated catalog for offline/static client search
fs.writeFileSync(
  path.join(PUBLIC_DIR, 'curated-catalog.json'),
  JSON.stringify(CURATED_IGDB_CATALOG),
  'utf-8'
);
console.log(`✓ Synced public/curated-catalog.json (${CURATED_IGDB_CATALOG.length} catalog entries)`);
