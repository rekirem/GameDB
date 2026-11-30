import zlib from 'node:zlib';
import { normalizePlatformName, normalizeRatingTo10 } from './igdb.js';
import { SUPPORTED_PLATFORMS } from './catalog.js';

/**
 * Decodifica entidades XML básicas en celdas de Excel (.xlsx)
 */
function decodeXmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * Extrae archivos XML de un archivo .xlsx (ZIP) usando el Central Directory y node:zlib
 */
function extractZipEntries(buffer) {
  const entries = new Map();
  // Buscar End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('El archivo no tiene un formato .xlsx válido.');
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  let ptr = cdOffset;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (ptr + 46 > buffer.length || buffer.readUInt32LE(ptr) !== 0x02014b50) break;

    const compressionMethod = buffer.readUInt16LE(ptr + 10);
    const compressedSize = buffer.readUInt32LE(ptr + 20);
    const fileNameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42);

    const fileName = buffer.subarray(ptr + 46, ptr + 46 + fileNameLen).toString('utf-8');
    ptr += 46 + fileNameLen + extraLen + commentLen;

    if (localHeaderOffset + 30 > buffer.length) continue;
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);

    if (compressionMethod === 0) {
      entries.set(fileName, compressedData);
    } else if (compressionMethod === 8) {
      try {
        entries.set(fileName, zlib.inflateRawSync(compressedData));
      } catch {
        // Ignorar entrada corrupta
      }
    }
  }

  return entries;
}

/**
 * Convierte letras de columna de Excel ("A", "B", "AA") en índice base 0
 */
function colLettersToIndex(letters = 'A') {
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

/**
 * Parsea un buffer .xlsx (Excel nativo) en una matriz de filas [ [col1, col2, ...], ... ]
 */
export function parseXlsxBufferToMatrix(buffer) {
  const entries = extractZipEntries(buffer);

  // 1. Leer sharedStrings.xml si existe
  const sharedStrings = [];
  const sharedStringsBuf = entries.get('xl/sharedStrings.xml');
  if (sharedStringsBuf) {
    const xml = sharedStringsBuf.toString('utf-8');
    const siMatches = xml.match(/<si[\s>][\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const tMatches = si.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) || [];
      const text = tMatches
        .map((t) => decodeXmlEntities(t.replace(/<\/?t(?:\s[^>]*)?>/g, '')))
        .join('');
      sharedStrings.push(text);
    }
  }

  // 2. Buscar la primera hoja de cálculo disponible
  let sheetBuf = entries.get('xl/worksheets/sheet1.xml');
  if (!sheetBuf) {
    for (const [key, val] of entries.entries()) {
      if (key.startsWith('xl/worksheets/sheet') && key.endsWith('.xml')) {
        sheetBuf = val;
        break;
      }
    }
  }

  if (!sheetBuf) {
    throw new Error('No se encontró ninguna hoja de cálculo dentro del archivo .xlsx.');
  }

  const sheetXml = sheetBuf.toString('utf-8');
  const rows = [];
  const rowMatches = sheetXml.match(/<row[\s>][\s\S]*?<\/row>/g) || [];

  for (const rowXml of rowMatches) {
    const rowCells = [];
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let match;
    let fallbackColIdx = 0;

    while ((match = cellRegex.exec(rowXml)) !== null) {
      const attrs = match[1] || '';
      const inner = match[2] || '';

      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1]) : fallbackColIdx;
      fallbackColIdx = colIdx + 1;

      const typeMatch = attrs.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tMatch = inner.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/);
        value = tMatch ? decodeXmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
        const rawVal = vMatch ? vMatch[1] : '';
        if (cellType === 's') {
          const idx = Number(rawVal);
          value = sharedStrings[idx] !== undefined ? sharedStrings[idx] : rawVal;
        } else {
          value = decodeXmlEntities(rawVal);
        }
      }

      rowCells[colIdx] = String(value ?? '').trim();
    }

    // Rellenar huecos vacíos
    for (let i = 0; i < rowCells.length; i++) {
      if (rowCells[i] === undefined) rowCells[i] = '';
    }

    if (rowCells.some((c) => c !== '')) {
      rows.push(rowCells);
    }
  }

  return rows;
}

/**
 * Parsea texto CSV / TSV (detectando automáticamente coma, punto y coma o tabulador)
 */
export function parseCsvTextToMatrix(rawText = '') {
  const cleanText = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = cleanText.split('\n').filter((line) => line.trim() !== '');
  if (lines.length === 0) return [];

  // Detectar delimitador en la primera línea (fuera de comillas)
  const firstLine = lines[0];
  const countChar = (ch) => {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < firstLine.length; i++) {
      if (firstLine[i] === '"') inQuotes = !inQuotes;
      else if (!inQuotes && firstLine[i] === ch) count++;
    }
    return count;
  };

  const semiCount = countChar(';');
  const commaCount = countChar(',');
  const tabCount = countChar('\t');

  let delimiter = ',';
  if (tabCount > commaCount && tabCount > semiCount) delimiter = '\t';
  else if (semiCount > commaCount) delimiter = ';';

  const parseLine = (line) => {
    const cells = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  return lines.map(parseLine).filter((r) => r.some((c) => c !== ''));
}

/**
 * Normaliza el texto del estado ingresado en la hoja de cálculo
 */
export function parseSpreadsheetStatus(rawStatus = '') {
  const clean = String(rawStatus || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (!clean) {
    return { status: 'backlog', completionType: null, recognized: true };
  }

  if (
    clean.includes('100') ||
    clean.includes('complecionista') ||
    clean.includes('platino') ||
    clean.includes('completo')
  ) {
    return { status: 'completed', completionType: '100%', recognized: true };
  }

  if (
    clean.includes('terminado') ||
    clean.includes('historia') ||
    clean.includes('pasado') ||
    clean.includes('completed') ||
    clean.includes('finished')
  ) {
    return { status: 'completed', completionType: 'partial', recognized: true };
  }

  if (
    clean.includes('jugando') ||
    clean.includes('playing') ||
    clean.includes('progreso') ||
    clean.includes('actual')
  ) {
    return { status: 'playing', completionType: null, recognized: true };
  }

  if (
    clean.includes('deseado') ||
    clean.includes('wishlist') ||
    clean.includes('lista de deseados') ||
    clean.includes('comprar') ||
    clean.includes('conseguir')
  ) {
    return { status: 'wishlist', completionType: null, recognized: true };
  }

  if (
    clean.includes('abandonado') ||
    clean.includes('dropped') ||
    clean.includes('dejado') ||
    clean.includes('pausado')
  ) {
    return { status: 'dropped', completionType: null, recognized: true };
  }

  if (
    clean.includes('pendiente') ||
    clean.includes('por jugar') ||
    clean.includes('backlog') ||
    clean.includes('cola')
  ) {
    return { status: 'backlog', completionType: null, recognized: true };
  }

  return { status: 'backlog', completionType: null, recognized: false };
}

/**
 * Convierte una matriz de filas (con cabeceras en la fila 0) a objetos normalizados
 */
export function matrixToSpreadsheetRows(matrix = []) {
  if (!matrix || matrix.length === 0) return [];

  const normalizeHeader = (h = '') =>
    String(h)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');

  const firstRowNorm = matrix[0].map(normalizeHeader);
  const hasHeader = firstRowNorm.some((h) =>
    [
      'titulo',
      'title',
      'juego',
      'videojuego',
      'game',
      'nombre',
      'name',
      'plataforma',
      'platform',
      'estado',
      'status'
    ].includes(h)
  );

  let colMap = {
    title: 0,
    platform: 1,
    edition: -1,
    status: 2,
    hoursPlayed: 3,
    userRating: 4,
    notes: 5
  };

  if (hasHeader) {
    colMap = {
      title: -1,
      platform: -1,
      edition: -1,
      status: -1,
      hoursPlayed: -1,
      userRating: -1,
      notes: -1
    };

    firstRowNorm.forEach((h, idx) => {
      if (['titulo', 'title', 'juego', 'videojuego', 'game', 'nombre', 'name'].includes(h)) {
        colMap.title = idx;
      } else if (['plataforma', 'platform', 'consola', 'sistema'].includes(h)) {
        colMap.platform = idx;
      } else if (['edicion', 'edition', 'version', 'variante'].includes(h)) {
        colMap.edition = idx;
      } else if (['estado', 'status', 'situacion', 'categoria'].includes(h)) {
        colMap.status = idx;
      } else if (
        ['horasjugadas', 'horas', 'hours', 'hoursplayed', 'tiempojugado', 'jugado'].includes(h)
      ) {
        colMap.hoursPlayed = idx;
      } else if (
        ['calificacion', 'nota', 'rating', 'puntuacion', 'score', 'micalificacion'].includes(h)
      ) {
        colMap.userRating = idx;
      } else if (['notas', 'notes', 'comentarios', 'resena', 'observaciones'].includes(h)) {
        colMap.notes = idx;
      }
    });

    if (colMap.title === -1) colMap.title = 0;
  }

  const dataRows = hasHeader ? matrix.slice(1) : matrix;
  const parsed = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const rowNumber = hasHeader ? i + 2 : i + 1;
    const rawTitle = (row[colMap.title] || '').trim();
    const rawPlatform = colMap.platform >= 0 ? (row[colMap.platform] || '').trim() : '';
    const rawEdition = colMap.edition >= 0 ? (row[colMap.edition] || '').trim() : '';
    const rawStatus = colMap.status >= 0 ? (row[colMap.status] || '').trim() : '';
    const rawHours = colMap.hoursPlayed >= 0 ? (row[colMap.hoursPlayed] || '').trim() : '';
    const rawRating = colMap.userRating >= 0 ? (row[colMap.userRating] || '').trim() : '';
    const rawNotes = colMap.notes >= 0 ? (row[colMap.notes] || '').trim() : '';

    // Si toda la fila está vacía, omitir
    if (!rawTitle && !rawPlatform && !rawEdition && !rawStatus && !rawHours && !rawRating && !rawNotes) {
      continue;
    }

    const issues = [];
    if (!rawTitle) {
      issues.push('Falta el título del videojuego en esta fila');
    }

    let normalizedPlatform = '';
    if (rawPlatform) {
      normalizedPlatform = normalizePlatformName(rawPlatform);
      const isSupported = SUPPORTED_PLATFORMS.some(
        (p) => p.toLowerCase() === normalizedPlatform.toLowerCase()
      );
      if (!isSupported) {
        issues.push(`Plataforma "${rawPlatform}" no reconocida en la lista estándar`);
      }
    }

    const { status, completionType, recognized: statusRecognized } =
      parseSpreadsheetStatus(rawStatus);
    if (rawStatus && !statusRecognized) {
      issues.push(`Estado "${rawStatus}" no reconocido (se asignó Pendiente)`);
    }

    const isUntouched = status === 'backlog' || status === 'wishlist';

    // Parsear horas (soporta "45", "45.5", "45,5", "45h")
    let hoursPlayed = 0;
    if (rawHours) {
      const numericHours = parseFloat(rawHours.replace(',', '.').replace(/[^0-9.-]/g, ''));
      if (isNaN(numericHours) || numericHours < 0) {
        issues.push(`Horas jugadas "${rawHours}" con formato inválido`);
      } else if (!isUntouched) {
        hoursPlayed = Math.max(0, numericHours);
      }
    }

    // Parsear nota (soporta "9.5", "9,5", "9.5/10", "95%")
    let userRating = null;
    if (rawRating) {
      const cleanedRatingStr = rawRating.split('/')[0].replace(',', '.').replace(/[^0-9.-]/g, '');
      const numRating = parseFloat(cleanedRatingStr);
      if (isNaN(numRating) || numRating <= 0) {
        issues.push(`Calificación "${rawRating}" con formato inválido`);
      } else {
        userRating = normalizeRatingTo10(numRating);
      }
    }

    parsed.push({
      rowNumber,
      title: rawTitle,
      platform: normalizedPlatform,
      rawPlatform,
      edition: rawEdition || 'Edición Estándar',
      status,
      completionType,
      hoursPlayed,
      userRating,
      notes: rawNotes,
      issues
    });
  }

  return parsed;
}

export function generateTemplateCsvContent() {
  const headers = ['Titulo', 'Plataforma', 'Edicion', 'Estado', 'Horas Jugadas', 'Calificacion', 'Notas'];
  const sampleRows = [
    [
      "Baldur's Gate 3",
      'PC',
      'Edición Estándar',
      'Jugando',
      '68.5',
      '10',
      'Ejemplo PC - Acto 3 en Puerta de Baldur'
    ],
    [
      'Astro Bot',
      'PS5',
      'Edición Completa (con DLCs gratuitos)',
      'Terminado (100%)',
      '19',
      '10',
      'Ejemplo PS5 - Platino con los 300 bots rescatados'
    ],
    [
      'The Witcher 3: Wild Hunt',
      'PC',
      'Game of the Year Edition (GOTY)',
      'Terminado (100%)',
      '155',
      '10',
      'Ejemplo PC - Juego base + Hearts of Stone + Blood and Wine'
    ],
    [
      'Bloodborne',
      'PS4',
      'Game of the Year Edition',
      'Terminado (Historia)',
      '35',
      '9.5',
      'Ejemplo PS4 - Cazador en Yharnam con The Old Hunters'
    ],
    [
      'The Last of Us',
      'PS3',
      'Terminado (Historia)',
      '16',
      '9.5',
      'Ejemplo PS3 - Historia principal completada'
    ],
    [
      'Shadow of the Colossus',
      'PS2',
      'Terminado (Historia)',
      '8',
      '9.5',
      'Ejemplo PS2 - Los 16 colosos derrotados'
    ],
    [
      'Castlevania: Symphony of the Night',
      'PS1',
      'Terminado (100%)',
      '16.5',
      '9.5',
      'Ejemplo PS1 - Castillo invertido al 200.6%'
    ],
    [
      'Crisis Core: Final Fantasy VII',
      'PSP',
      'Terminado (Historia)',
      '18.5',
      '9',
      'Ejemplo PSP - La historia de Zack Fair'
    ],
    [
      'Persona 4 Golden',
      'PS Vita',
      'Pendiente',
      '',
      '',
      'Ejemplo PS Vita - Pendiente para jugar en portátil'
    ],
    [
      'Cyberpunk 2077',
      'Nintendo Switch 2',
      'Pendiente',
      '',
      '',
      'Ejemplo Nintendo Switch 2 - Edición completa portátil'
    ],
    [
      'The Legend of Zelda: Tears of the Kingdom',
      'Nintendo Switch',
      'Jugando',
      '62',
      '10',
      'Ejemplo Nintendo Switch - Explorando Hyrule'
    ],
    [
      'Xenoblade Chronicles X',
      'Wii U',
      'Pendiente',
      '',
      '',
      'Ejemplo Wii U - Por empezar en el planeta Mira'
    ],
    [
      'Super Mario Galaxy',
      'Wii',
      'Terminado (100%)',
      '35',
      '9.5',
      'Ejemplo Wii - Las 120 estrellas conseguidas'
    ],
    [
      'Super Smash Bros. Melee',
      'GameCube',
      'Terminado (Historia)',
      '20',
      '9.5',
      'Ejemplo GameCube - Todos los personajes desbloqueados'
    ],
    [
      'The Legend of Zelda: Ocarina of Time',
      'N64',
      'Terminado (Historia)',
      '28',
      '10',
      'Ejemplo N64 - Clásico de Nintendo 64'
    ],
    [
      'Chrono Trigger',
      'SNES',
      'Terminado (100%)',
      '42',
      '10',
      'Ejemplo SNES - Todos los finales desbloqueados'
    ],
    [
      'Super Mario Bros. 3',
      'NES',
      'Terminado (Historia)',
      '6.5',
      '9.5',
      'Ejemplo NES - Los 8 mundos superados'
    ],
    [
      'The Legend of Zelda: A Link Between Worlds',
      'Nintendo 3DS',
      'Terminado (100%)',
      '21',
      '9',
      'Ejemplo Nintendo 3DS - Todos los Maiamai rescatados'
    ],
    [
      'Pokémon HeartGold / SoulSilver',
      'Nintendo DS',
      'Terminado (Historia)',
      '45',
      '9.5',
      'Ejemplo Nintendo DS - Las 16 medallas de Johto y Kanto'
    ],
    [
      'Metroid Fusion',
      'GBA',
      'Terminado (Historia)',
      '6',
      '9',
      'Ejemplo GBA - Sector BSL completado'
    ],
    [
      "The Legend of Zelda: Link's Awakening DX",
      'Game Boy / GBC',
      'Terminado (Historia)',
      '10.5',
      '9',
      'Ejemplo Game Boy / GBC - Los 8 instrumentos de las sirenas'
    ],
    [
      'Forza Horizon 5',
      'Xbox Series X|S',
      'Jugando',
      '38',
      '9',
      'Ejemplo Xbox Series X|S - Recorriendo México'
    ],
    [
      'Halo: The Master Chief Collection',
      'Xbox One',
      'Terminado (Historia)',
      '42',
      '9.5',
      'Ejemplo Xbox One - Campañas clásicas completadas'
    ],
    [
      'Gears of War 2',
      'Xbox 360',
      'Terminado (Historia)',
      '11',
      '9',
      'Ejemplo Xbox 360 - Campaña completada'
    ],
    [
      'Halo 2',
      'Xbox',
      'Terminado (Historia)',
      '10',
      '9.5',
      'Ejemplo Xbox - Clásico de la primera Xbox'
    ],
    [
      'Sonic the Hedgehog 2',
      'Sega Genesis',
      'Terminado (100%)',
      '5',
      '9',
      'Ejemplo Sega Genesis - Con las 7 Chaos Emeralds'
    ],
    [
      'Panzer Dragoon Saga',
      'Sega Saturn',
      'Lista de deseados',
      '',
      '',
      'Ejemplo Sega Saturn - Joya clásica de Saturn'
    ],
    [
      'Shenmue',
      'Sega Dreamcast',
      'Abandonado',
      '9',
      '8',
      'Ejemplo Sega Dreamcast - Pausado en Yokosuka'
    ],
    [
      'Fantasian',
      'iOS',
      'Terminado (Historia)',
      '55',
      '8.5',
      'Ejemplo iOS - RPG de Hironobu Sakaguchi jugado en iPhone/iPad'
    ],
    [
      'Monument Valley',
      'Android',
      'Terminado (100%)',
      '2.5',
      '9',
      'Ejemplo Android - Todos los niveles de arquitectura imposible completados'
    ]
  ];

  const escapeCsvCell = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...sampleRows.map((row) => row.map(escapeCsvCell).join(','))
  ];

  // Incluir UTF-8 BOM (\uFEFF) para que Microsoft Excel abra tildes y ñ correctamente
  return '\uFEFF' + lines.join('\r\n');
}
