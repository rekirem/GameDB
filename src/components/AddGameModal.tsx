import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  X,
  Plus,
  Trophy,
  CheckCircle2,
  Gamepad2,
  Clock,
  XCircle,
  Heart,
  Star,
  Database,
  Sparkles,
  Check,
  Filter,
  FileSpreadsheet,
  Download,
  Upload,
  HelpCircle,
  ArrowUpDown,
  EyeOff,
  AlertTriangle,
  Wrench,
  Edit3,
  Layers,
  ArrowRight,
  Trash2,
  RefreshCw,
  Puzzle,
  CheckSquare,
  Square,
  Loader2
} from 'lucide-react';
import {
  IgdbSearchResult,
  GameEntry,
  GameStatus,
  CompletionType,
  DlcItem,
  SUPPORTED_PLATFORMS
} from '../types';
import { formatRatingFraction } from './GameCard';
import {
  getAvailableEditionsForGame,
  applyEditionToDlcs,
  doesEditionIncludeDlc
} from '../utils/editions';
import { searchCatalogGames, parseCsvLocally } from '../services/clientCatalog';
import { detectStorageMode } from '../services/gameStorage';

interface AddGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddGame: (newGameOrBatch: Partial<GameEntry> | Partial<GameEntry>[]) => Promise<void>;
  existingIgdbIds: Set<number>;
}

type ModalTab = 'catalog' | 'spreadsheet' | 'manual';
type DurationFilter = 'all' | 'short' | 'medium' | 'long' | 'xl';
type CatalogSort = 'rating' | 'newest' | 'shortest' | 'longest' | 'alpha';
type BatchFilterView = 'all' | 'clean' | 'issues';

interface UploadProgressState {
  active: boolean;
  phase: 'reading' | 'matching' | 'saving';
  percent: number;
  processedCount: number;
  totalCount: number;
  currentTitle: string;
  matchedCount: number;
  issuesCount: number;
}

interface EnrichedSpreadsheetRow {
  rowNumber?: number;
  selected: boolean;
  igdbId: number | null;
  title: string;
  originalTitle: string;
  coverUrl: string;
  releaseYear: number;
  igdbRating: number;
  platform: string;
  availablePlatforms: string[];
  edition?: string;
  genres: string[];
  developer: string;
  summary: string;
  status: GameStatus;
  completionType: CompletionType;
  hoursPlayed: number | string;
  userRating: number | null;
  timeToBeat: {
    main: number;
    mainExtra: number;
    completionist: number;
  };
  dlcs?: DlcItem[];
  notes: string;
  matchedFromCatalog: boolean;
  hasIssues: boolean;
  issues: string[];
}

interface ManualDraftItem {
  id: string;
  title: string;
  platform: string;
  availablePlatforms?: string[];
  edition?: string;
  coverUrl: string;
  status: GameStatus;
  completionType: CompletionType;
  hoursPlayed: number | string;
  userRating: string;
  notes: string;
  main: number;
  mainExtra: number;
  completionist: number;
  dlcs: DlcItem[];
  originIssueNote?: string;
}

const DEFAULT_PLATFORMS = SUPPORTED_PLATFORMS;

function createEmptyManualDraft(defaultPlatform = 'PS5'): ManualDraftItem {
  return {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: '',
    platform: defaultPlatform,
    edition: 'Edición Estándar',
    coverUrl: '',
    status: 'backlog',
    completionType: 'partial',
    hoursPlayed: '0',
    userRating: '',
    notes: '',
    main: 15,
    mainExtra: 25,
    completionist: 45,
    dlcs: []
  };
}

function rowToManualDraft(row: EnrichedSpreadsheetRow): ManualDraftItem {
  return {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: row.title || row.originalTitle || '',
    platform: row.platform || 'PC',
    availablePlatforms:
      row.matchedFromCatalog && Array.isArray(row.availablePlatforms)
        ? row.availablePlatforms
        : undefined,
    edition: row.edition || 'Edición Estándar',
    coverUrl: row.coverUrl || '',
    status: row.status || 'backlog',
    completionType: row.completionType || 'partial',
    hoursPlayed: row.hoursPlayed !== undefined ? String(row.hoursPlayed) : '0',
    userRating: row.userRating ? String(row.userRating) : '',
    notes: row.notes || '',
    main: row.timeToBeat?.main || 15,
    mainExtra: row.timeToBeat?.mainExtra || 25,
    completionist: row.timeToBeat?.completionist || 42,
    dlcs: Array.isArray(row.dlcs) ? row.dlcs.map((d) => ({ ...d })) : [],
    originIssueNote: row.issues?.length ? row.issues.join(' • ') : undefined
  };
}

export const AddGameModal: React.FC<AddGameModalProps> = ({
  isOpen,
  onClose,
  onAddGame,
  existingIgdbIds
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('catalog');

  // Search & Catalog Filters state
  const [query, setQuery] = useState<string>('');
  const [results, setResults] = useState<IgdbSearchResult[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [selectedItem, setSelectedItem] = useState<IgdbSearchResult | null>(null);

  const [catalogPlatformFilter, setCatalogPlatformFilter] = useState<string>('all');
  const [catalogGenreFilter, setCatalogGenreFilter] = useState<string>('all');
  const [catalogDurationFilter, setCatalogDurationFilter] = useState<DurationFilter>('all');
  const [catalogSort, setCatalogSort] = useState<CatalogSort>('rating');
  const [hideAlreadyRegistered, setHideAlreadyRegistered] = useState<boolean>(false);

  // Registration form state for selected catalog item
  const [chosenPlatform, setChosenPlatform] = useState<string>('PS5');
  const [chosenEdition, setChosenEdition] = useState<string>('Edición Estándar');
  const [isCustomEdition, setIsCustomEdition] = useState<boolean>(false);
  const [customEdition, setCustomEdition] = useState<string>('');
  const [editionNotice, setEditionNotice] = useState<string | null>(null);
  const [chosenStatus, setChosenStatus] = useState<GameStatus>('backlog');
  const [chosenCompletion, setChosenCompletion] = useState<CompletionType>('partial');
  const [hoursPlayed, setHoursPlayed] = useState<string>('0');
  const [userRating, setUserRating] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [chosenDlcs, setChosenDlcs] = useState<DlcItem[]>([]);
  const [newCatalogDlcName, setNewCatalogDlcName] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Manual Mode State (Supports 1-by-1 Queue OR Multiple-at-once)
  const [manualViewMode, setManualViewMode] = useState<'one_by_one' | 'multiple'>('one_by_one');
  const [manualDrafts, setManualDrafts] = useState<ManualDraftItem[]>([createEmptyManualDraft()]);
  const [manualActiveIdx, setManualActiveIdx] = useState<number>(0);
  const [newManualDlcName, setNewManualDlcName] = useState<string>('');

  // Spreadsheet bulk upload state + real-time progress tracker
  const [spreadsheetRows, setSpreadsheetRows] = useState<EnrichedSpreadsheetRow[]>([]);
  const [batchFilterView, setBatchFilterView] = useState<BatchFilterView>('all');
  const [parsingSpreadsheet, setParsingSpreadsheet] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState>({
    active: false,
    phase: 'reading',
    percent: 0,
    processedCount: 0,
    totalCount: 0,
    currentTitle: '',
    matchedCount: 0,
    issuesCount: 0
  });
  const [spreadsheetError, setSpreadsheetError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline row search / fix state for problematic spreadsheet rows
  const [fixingRowIdx, setFixingRowIdx] = useState<number | null>(null);
  const [fixingSearchResults, setFixingSearchResults] = useState<IgdbSearchResult[]>([]);
  const [fixingSearchLoading, setFixingSearchLoading] = useState<boolean>(false);

  const performSearch = async (searchText: string) => {
    setLoading(true);
    try {
      const found = await searchCatalogGames(searchText);
      setResults(found || []);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && activeTab === 'catalog') {
      const timer = setTimeout(() => {
        performSearch(query);
      }, 220);
      return () => clearTimeout(timer);
    }
  }, [query, isOpen, activeTab]);

  // Available genres dynamically extracted from catalog results
  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    for (const item of results) {
      for (const g of item.genres || []) {
        if (g) set.add(g);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [results]);

  // Filtered and sorted catalog results
  const filteredCatalogResults = useMemo(() => {
    const list = results.filter((item) => {
      if (hideAlreadyRegistered && existingIgdbIds.has(item.igdbId)) {
        return false;
      }

      if (catalogPlatformFilter !== 'all') {
        const normFilter = catalogPlatformFilter.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const hasPlat = (item.platforms || []).some(
          (p) => (p || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === normFilter
        );
        if (!hasPlat) return false;
      }

      if (catalogGenreFilter !== 'all') {
        const normFilter = catalogGenreFilter.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const hasGenre = (item.genres || []).some(
          (g) => (g || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === normFilter
        );
        if (!hasGenre) return false;
      }

      const mainHrs = item.timeToBeat?.main || 0;
      if (catalogDurationFilter === 'short' && mainHrs >= 15) return false;
      if (catalogDurationFilter === 'medium' && (mainHrs < 15 || mainHrs > 35)) return false;
      if (catalogDurationFilter === 'long' && (mainHrs <= 35 || mainHrs > 60)) return false;
      if (catalogDurationFilter === 'xl' && mainHrs <= 60) return false;

      return true;
    });

    list.sort((a, b) => {
      switch (catalogSort) {
        case 'newest':
          return (b.releaseYear || 0) - (a.releaseYear || 0);
        case 'shortest':
          return (a.timeToBeat?.main || 0) - (b.timeToBeat?.main || 0);
        case 'longest':
          return (b.timeToBeat?.main || 0) - (a.timeToBeat?.main || 0);
        case 'alpha':
          return a.title.localeCompare(b.title, 'es');
        case 'rating':
        default:
          return (b.igdbRating || 0) - (a.igdbRating || 0);
      }
    });

    return list;
  }, [
    results,
    hideAlreadyRegistered,
    existingIgdbIds,
    catalogPlatformFilter,
    catalogGenreFilter,
    catalogDurationFilter,
    catalogSort
  ]);

  if (!isOpen) return null;

  const showHoursField =
    chosenStatus === 'completed' || chosenStatus === 'playing' || chosenStatus === 'dropped';

  const hasActiveCatalogFilters =
    catalogPlatformFilter !== 'all' ||
    catalogGenreFilter !== 'all' ||
    catalogDurationFilter !== 'all' ||
    hideAlreadyRegistered ||
    query.trim() !== '';

  const resetCatalogFilters = () => {
    setQuery('');
    setCatalogPlatformFilter('all');
    setCatalogGenreFilter('all');
    setCatalogDurationFilter('all');
    setCatalogSort('rating');
    setHideAlreadyRegistered(false);
  };

  const handleSelectCandidate = (item: IgdbSearchResult) => {
    setSelectedItem(item);
    if (
      catalogPlatformFilter !== 'all' &&
      item.platforms.some((p) => p.toLowerCase() === catalogPlatformFilter.toLowerCase())
    ) {
      setChosenPlatform(catalogPlatformFilter);
    } else {
      setChosenPlatform(item.platforms[0] || 'PS5');
    }
    setChosenEdition('Edición Estándar');
    setIsCustomEdition(false);
    setCustomEdition('');
    setEditionNotice(null);
    setChosenStatus('backlog');
    setChosenCompletion('partial');
    setHoursPlayed('0');
    setUserRating('');
    setNotes('');
    setChosenDlcs(Array.isArray(item.dlcs) ? item.dlcs.map((d) => ({ ...d })) : []);
    setNewCatalogDlcName('');
  };

  const handleCatalogEditionChange = (nextEditionName: string) => {
    if (nextEditionName === '__custom__') {
      setIsCustomEdition(true);
      return;
    }
    setIsCustomEdition(false);
    setChosenEdition(nextEditionName);

    if (selectedItem) {
      const updatedDlcs = applyEditionToDlcs(nextEditionName, chosenDlcs, selectedItem.title);
      setChosenDlcs(updatedDlcs);

      const newlyMarkedCount = updatedDlcs.filter((d) => d.completed).length;
      const isStd =
        nextEditionName.toLowerCase().includes('estándar') ||
        nextEditionName.toLowerCase().includes('standard');

      if (isStd) {
        setEditionNotice('Edición Estándar: DLCs desmarcados');
      } else if (newlyMarkedCount > 0) {
        setEditionNotice(
          `¡${newlyMarkedCount} DLC${newlyMarkedCount > 1 ? 's' : ''} incluido${newlyMarkedCount > 1 ? 's' : ''} en esta versión marcado${newlyMarkedCount > 1 ? 's' : ''} automáticamente!`
        );
      }
      setTimeout(() => setEditionNotice(null), 4000);
    }
  };

  const handleCustomCatalogEditionBlur = (customVal: string) => {
    const trimmed = customVal.trim();
    if (trimmed && selectedItem) {
      const updatedDlcs = applyEditionToDlcs(trimmed, chosenDlcs, selectedItem.title);
      setChosenDlcs(updatedDlcs);
      const newlyMarkedCount = updatedDlcs.filter((d) => d.completed).length;
      if (newlyMarkedCount > 0) {
        setEditionNotice(`¡DLCs incluidos marcados automáticamente según "${trimmed}"!`);
        setTimeout(() => setEditionNotice(null), 4000);
      }
    }
  };

  const handleConfirmCatalogAdd = async () => {
    if (!selectedItem) return;
    setSubmitting(true);
    try {
      const parsedHours = parseFloat(String(hoursPlayed || '0').replace(',', '.')) || 0;
      const finalHours = showHoursField ? parsedHours : 0;
      const finalEdition = isCustomEdition && customEdition.trim() ? customEdition.trim() : chosenEdition;
      await onAddGame({
        igdbId: selectedItem.igdbId,
        title: selectedItem.title,
        coverUrl: selectedItem.coverUrl,
        releaseYear: selectedItem.releaseYear,
        igdbRating: selectedItem.igdbRating,
        platform: chosenPlatform,
        availablePlatforms: selectedItem.platforms,
        edition: finalEdition,
        genres: selectedItem.genres,
        developer: selectedItem.developer,
        summary: selectedItem.summary,
        status: chosenStatus,
        completionType: chosenStatus === 'completed' ? chosenCompletion : null,
        hoursPlayed: finalHours,
        userRating: userRating ? Number(userRating) : null,
        timeToBeat: selectedItem.timeToBeat,
        dlcs: chosenDlcs,
        notes
      });
      setSelectedItem(null);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  // Manual draft helpers
  const currentManualDraft = manualDrafts[manualActiveIdx] || manualDrafts[0] || createEmptyManualDraft();

  const updateManualDraft = (idx: number, updates: Partial<ManualDraftItem>) => {
    setManualDrafts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...updates } : item))
    );
  };

  const draftToGamePayload = (d: ManualDraftItem): Partial<GameEntry> => {
    const showHrs =
      d.status === 'completed' || d.status === 'playing' || d.status === 'dropped';
    return {
      title: d.title.trim(),
      coverUrl: d.coverUrl.trim(),
      platform: d.platform,
      availablePlatforms:
        d.availablePlatforms && d.availablePlatforms.length > 0
          ? d.availablePlatforms
          : [d.platform],
      edition: d.edition || 'Edición Estándar',
      status: d.status,
      completionType: d.status === 'completed' ? d.completionType || 'partial' : null,
      hoursPlayed: showHrs ? parseFloat(String(d.hoursPlayed || '0').replace(',', '.')) || 0 : 0,
      userRating: d.userRating ? Number(d.userRating) : null,
      dlcs: d.dlcs,
      notes: d.notes,
      timeToBeat: {
        main: Number(d.main) || 12,
        mainExtra: Number(d.mainExtra) || 20,
        completionist: Number(d.completionist) || 35
      }
    };
  };

  // Save current item in 1-by-1 mode (and advance to next if in a queue)
  const handleSaveCurrentManualOneByOne = async () => {
    if (!currentManualDraft.title.trim()) return;
    setSubmitting(true);
    try {
      await onAddGame(draftToGamePayload(currentManualDraft));

      if (manualDrafts.length > 1) {
        const remaining = manualDrafts.filter((_, i) => i !== manualActiveIdx);
        setManualDrafts(remaining);
        setManualActiveIdx((prev) => Math.min(prev, remaining.length - 1));
      } else {
        setManualDrafts([createEmptyManualDraft()]);
        setManualActiveIdx(0);
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Save all valid items in multiple-at-once mode
  const handleSaveAllManualMultiple = async () => {
    const validDrafts = manualDrafts.filter((d) => d.title.trim() !== '');
    if (validDrafts.length === 0) return;

    setSubmitting(true);
    try {
      const payloads = validDrafts.map(draftToGamePayload);
      await onAddGame(payloads);
      setManualDrafts([createEmptyManualDraft()]);
      setManualActiveIdx(0);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  // Send problematic rows from Spreadsheet to Manual Mode (either 1-by-1 or multiple-at-once)
  const launchRowsToManual = (
    rowsToLaunch: EnrichedSpreadsheetRow[],
    mode: 'one_by_one' | 'multiple',
    removeFromBatch = true
  ) => {
    if (rowsToLaunch.length === 0) return;
    const drafts = rowsToLaunch.map(rowToManualDraft);
    setManualDrafts(drafts);
    setManualActiveIdx(0);
    setManualViewMode(mode);

    if (removeFromBatch) {
      const launchSet = new Set(rowsToLaunch);
      setSpreadsheetRows((prev) => prev.filter((r) => !launchSet.has(r)));
    }
    setActiveTab('manual');
  };

  // Inline search to fix a problematic spreadsheet row directly inside the table
  const handleInlineRowSearch = async (idx: number, searchTitle: string) => {
    if (!searchTitle.trim()) return;
    setFixingRowIdx(idx);
    setFixingSearchLoading(true);
    try {
      const found = await searchCatalogGames(searchTitle.trim());
      setFixingSearchResults((found || []).slice(0, 8));
    } catch {
      setFixingSearchResults([]);
    } finally {
      setFixingSearchLoading(false);
    }
  };

  const resolveBestPlatformForMatch = (
    currentPlatform: string,
    matchPlatforms: string[] = [],
    releaseYear = 2024
  ): string => {
    const validMatchPlats = (matchPlatforms || []).filter((p) =>
      DEFAULT_PLATFORMS.some((dp) => dp.toLowerCase() === p.toLowerCase())
    );
    const curTrimmed = (currentPlatform || '').trim();

    if (curTrimmed.toLowerCase() === 'xbox') {
      const hasOriginalXbox = validMatchPlats.includes('Xbox');
      const hasModernXbox = validMatchPlats.some((p) =>
        ['Xbox Series X|S', 'Xbox One', 'Xbox 360'].includes(p)
      );
      if (hasOriginalXbox && (releaseYear <= 2005 || !hasModernXbox)) {
        return 'Xbox';
      }
      const xboxOrder =
        releaseYear >= 2020
          ? ['Xbox Series X|S', 'Xbox One', 'Xbox 360', 'Xbox']
          : releaseYear >= 2013
            ? ['Xbox One', 'Xbox Series X|S', 'Xbox 360', 'Xbox']
            : ['Xbox 360', 'Xbox One', 'Xbox Series X|S', 'Xbox'];
      for (const xb of xboxOrder) {
        if (validMatchPlats.includes(xb)) return xb;
      }
    }

    if (validMatchPlats.length === 0) {
      return DEFAULT_PLATFORMS.find((dp) => dp.toLowerCase() === curTrimmed.toLowerCase()) || 'PC';
    }

    const exact = validMatchPlats.find((p) => p.toLowerCase() === curTrimmed.toLowerCase());
    if (exact) return exact;

    const families = [
      ['PS5', 'PS4', 'PS3', 'PS2', 'PS1', 'PSP', 'PS Vita'],
      ['Xbox Series X|S', 'Xbox One', 'Xbox 360', 'Xbox'],
      ['Sega Dreamcast', 'Sega Saturn', 'Sega Genesis'],
      ['iOS', 'Android']
    ];
    for (const fam of families) {
      if (fam.some((f) => f.toLowerCase() === curTrimmed.toLowerCase())) {
        const famMatch = validMatchPlats.find((p) => fam.includes(p));
        if (famMatch) return famMatch;
      }
    }

    return validMatchPlats[0];
  };

  const handleApplyInlineFixMatch = (
    idx: number,
    match: IgdbSearchResult,
    explicitPlatform?: string
  ) => {
    setSpreadsheetRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const chosenPlat =
          explicitPlatform ||
          resolveBestPlatformForMatch(row.platform, match.platforms, match.releaseYear);

        return {
          ...row,
          igdbId: match.igdbId,
          title: match.title,
          coverUrl: match.coverUrl,
          releaseYear: match.releaseYear,
          igdbRating: match.igdbRating,
          platform: chosenPlat,
          availablePlatforms:
            match.platforms && match.platforms.length > 0 ? match.platforms : [chosenPlat],
          genres: match.genres,
          developer: match.developer,
          summary: match.summary,
          timeToBeat: match.timeToBeat,
          dlcs: match.dlcs || [],
          matchedFromCatalog: true,
          hasIssues: false,
          issues: []
        };
      })
    );
    setFixingRowIdx(null);
    setFixingSearchResults([]);
  };

  const handleMarkRowAsResolved = (idx: number) => {
    const row = spreadsheetRows[idx];
    if (!row || !row.title.trim()) return;
    updateSpreadsheetRow(idx, {
      hasIssues: false,
      issues: []
    });
    if (fixingRowIdx === idx) {
      setFixingRowIdx(null);
    }
  };

  const handleDownloadTemplate = () => {
    const headers = ['Titulo', 'Plataforma', 'Estado', 'Horas Jugadas', 'Calificacion', 'Notas'];
    const sampleRows = [
      [
        "Baldur's Gate 3",
        'PC',
        'Jugando',
        '68.5',
        '10',
        'Ejemplo PC - Acto 3 en Puerta de Baldur'
      ],
      [
        'Astro Bot',
        'PS5',
        'Terminado (100%)',
        '19',
        '10',
        'Ejemplo PS5 - Platino con los 300 bots rescatados'
      ],
      [
        'Bloodborne',
        'PS4',
        'Terminado (Historia)',
        '35',
        '9.5',
        'Ejemplo PS4 - Cazador en Yharnam completado'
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

    const escapeCsv = (val: string) => {
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };

    const csvText =
      '\uFEFF' +
      [headers.map(escapeCsv).join(','), ...sampleRows.map((r) => r.map(escapeCsv).join(','))].join(
        '\r\n'
      );

    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'plantilla_backlog_completionist.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const processSpreadsheetFile = async (file: File) => {
    setSpreadsheetError(null);
    setParsingSpreadsheet(true);
    setUploadedFileName(file.name);
    setFixingRowIdx(null);
    setUploadProgress({
      active: true,
      phase: 'reading',
      percent: 8,
      processedCount: 0,
      totalCount: 0,
      currentTitle: 'Leyendo estructura del archivo...',
      matchedCount: 0,
      issuesCount: 0
    });

    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const fileBase64 = window.btoa(binary);

      const isXlsx = file.name.toLowerCase().endsWith('.xlsx');
      const rawText = !isXlsx ? new TextDecoder('utf-8').decode(arrayBuffer) : '';
      const storageMode = await detectStorageMode();

      if (storageMode === 'local') {
        if (isXlsx) {
          throw new Error(
            'En la versión web/móvil sin servidor, guarda tu hoja de cálculo como .CSV (desde Excel o Google Sheets) o usa el botón "Respaldo / Drive" para importar archivos .JSON.'
          );
        }

        const localRows = parseCsvLocally(rawText);
        if (localRows.length === 0) {
          throw new Error('No se detectaron filas de juegos válidas en el archivo CSV.');
        }

        const total = localRows.length;
        const accumulated: EnrichedSpreadsheetRow[] = [];
        let matchedSoFar = 0;
        let issuesSoFar = 0;

        for (let i = 0; i < total; i++) {
          const r = localRows[i];
          setUploadProgress({
            active: true,
            phase: 'matching',
            percent: Math.min(99, 15 + Math.round(((i + 1) / total) * 84)),
            processedCount: i + 1,
            totalCount: total,
            currentTitle: r.title,
            matchedCount: matchedSoFar,
            issuesCount: issuesSoFar
          });

          const candidates = await searchCatalogGames(r.title);
          const match = candidates[0] || null;
          if (match) matchedSoFar++;
          else issuesSoFar++;

          const resolvedPlat = match
            ? resolveBestPlatformForMatch(r.platform, match.platforms, match.releaseYear)
            : r.platform || 'PC';

          accumulated.push({
            rowNumber: r.rowNumber,
            selected: true,
            igdbId: match?.igdbId ?? null,
            title: match?.title || r.title,
            originalTitle: r.title,
            coverUrl: match?.coverUrl || '',
            releaseYear: match?.releaseYear || 2024,
            igdbRating: match?.igdbRating || 8.0,
            platform: resolvedPlat,
            availablePlatforms: match?.platforms?.length ? match.platforms : [resolvedPlat],
            edition: r.edition || 'Edición Estándar',
            genres: match?.genres || ['Acción', 'Aventura'],
            developer: match?.developer || 'Estudio Independiente',
            summary: match?.summary || '',
            status: r.status,
            completionType: r.completionType,
            hoursPlayed: r.hoursPlayed,
            userRating: r.userRating,
            timeToBeat: match?.timeToBeat || { main: 15, mainExtra: 25, completionist: 42 },
            dlcs: match?.dlcs || [],
            notes: r.notes,
            matchedFromCatalog: Boolean(match),
            hasIssues: !match,
            issues: match ? [] : ['Sin coincidencia automática exacta (puedes corregir o registrar tal cual)']
          });
        }

        setUploadProgress((prev) => ({ ...prev, percent: 100, processedCount: total }));
        await new Promise((resolve) => setTimeout(resolve, 180));
        setSpreadsheetRows(accumulated);
        setBatchFilterView('all');
        return;
      }

      // Paso 1: Extraer filas brutas rápidamente para conocer el total de juegos
      const rawRes = await fetch('/api/games/parse-spreadsheet-raw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileBase64,
          rawText
        })
      });

      const rawData = await rawRes.json();
      if (!rawRes.ok) {
        throw new Error(rawData.error || 'No se pudo leer el archivo.');
      }

      const rawRows: Array<{ title?: string; rowNumber?: number; [k: string]: unknown }> =
        rawData.rawRows || [];
      const total = rawRows.length;

      setUploadProgress({
        active: true,
        phase: 'matching',
        percent: 15,
        processedCount: 0,
        totalCount: total,
        currentTitle: rawRows[0]?.title ? String(rawRows[0].title) : 'Iniciando vinculación...',
        matchedCount: 0,
        issuesCount: 0
      });

      // Paso 2: Enriquecer por bloques pequeños para mostrar progreso real fila por fila
      const CHUNK_SIZE = 3;
      const accumulated: EnrichedSpreadsheetRow[] = [];
      let matchedSoFar = 0;
      let issuesSoFar = 0;

      for (let i = 0; i < total; i += CHUNK_SIZE) {
        const chunk = rawRows.slice(i, i + CHUNK_SIZE);
        const currentLabel = chunk
          .map((c) => c.title || `Fila #${c.rowNumber || i + 1}`)
          .join(', ');

        setUploadProgress((prev) => ({
          ...prev,
          phase: 'matching',
          currentTitle: currentLabel
        }));

        const enrichRes = await fetch('/api/games/enrich-rows', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: chunk })
        });
        const enrichData = await enrichRes.json();
        if (!enrichRes.ok) {
          throw new Error(enrichData.error || 'Error al analizar filas del lote.');
        }

        const chunkEnriched: EnrichedSpreadsheetRow[] = (enrichData.rows || []).map(
          (r: Omit<EnrichedSpreadsheetRow, 'selected'>) => ({
            ...r,
            selected: !r.hasIssues || Boolean(r.title?.trim())
          })
        );

        for (const item of chunkEnriched) {
          accumulated.push(item);
          if (item.hasIssues || !item.title?.trim()) {
            issuesSoFar++;
          } else {
            matchedSoFar++;
          }
        }

        const processed = Math.min(total, i + chunk.length);
        const pct = Math.min(99, 15 + Math.round((processed / Math.max(1, total)) * 84));

        setUploadProgress({
          active: true,
          phase: 'matching',
          percent: pct,
          processedCount: processed,
          totalCount: total,
          currentTitle: currentLabel,
          matchedCount: matchedSoFar,
          issuesCount: issuesSoFar
        });

        // Pausa breve para que la barra de progreso se actualice visualmente con fluidez
        await new Promise((resolve) => setTimeout(resolve, 65));
      }

      setUploadProgress((prev) => ({
        ...prev,
        percent: 100,
        processedCount: total
      }));
      await new Promise((resolve) => setTimeout(resolve, 180));

      setSpreadsheetRows(accumulated);
      setBatchFilterView('all');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al procesar el archivo.';
      setSpreadsheetError(msg);
      setSpreadsheetRows([]);
    } finally {
      setParsingSpreadsheet(false);
      setUploadProgress((prev) => ({ ...prev, active: false }));
    }
  };

  // Import selected valid rows from the batch table with visual progress
  const handleConfirmSpreadsheetImport = async (onlyCleanRows = false) => {
    const rowsToImport = spreadsheetRows.filter((r) => {
      if (!r.title.trim()) return false;
      if (onlyCleanRows) return !r.hasIssues;
      return r.selected;
    });

    if (rowsToImport.length === 0) return;

    setSubmitting(true);
    const totalToSave = rowsToImport.length;
    setUploadProgress({
      active: true,
      phase: 'saving',
      percent: 10,
      processedCount: 0,
      totalCount: totalToSave,
      currentTitle: rowsToImport[0]?.title || 'Guardando en biblioteca...',
      matchedCount: totalToSave,
      issuesCount: 0
    });

    try {
      const SAVE_CHUNK_SIZE = 5;
      for (let i = 0; i < totalToSave; i += SAVE_CHUNK_SIZE) {
        const chunk = rowsToImport.slice(i, i + SAVE_CHUNK_SIZE);
        const payload: Partial<GameEntry>[] = chunk.map((r) => ({
          igdbId: r.igdbId ?? undefined,
          title: r.title.trim(),
          coverUrl: r.coverUrl,
          releaseYear: r.releaseYear,
          igdbRating: r.igdbRating,
          platform: r.platform,
          availablePlatforms: r.availablePlatforms,
          edition: r.edition || 'Edición Estándar',
          genres: r.genres,
          developer: r.developer,
          summary: r.summary,
          status: r.status,
          completionType: r.status === 'completed' ? r.completionType || 'partial' : null,
          hoursPlayed:
            r.status === 'backlog' || r.status === 'wishlist'
              ? 0
              : parseFloat(String(r.hoursPlayed || '0').replace(',', '.')) || 0,
          userRating: r.userRating,
          timeToBeat: r.timeToBeat,
          dlcs: r.dlcs || [],
          notes: r.notes
        }));

        await onAddGame(payload);

        const savedCount = Math.min(totalToSave, i + chunk.length);
        const pct = Math.min(100, Math.round((savedCount / Math.max(1, totalToSave)) * 100));
        setUploadProgress({
          active: true,
          phase: 'saving',
          percent: pct,
          processedCount: savedCount,
          totalCount: totalToSave,
          currentTitle: chunk[chunk.length - 1]?.title || '',
          matchedCount: savedCount,
          issuesCount: 0
        });
        await new Promise((resolve) => setTimeout(resolve, 60));
      }

      const importedSet = new Set(rowsToImport);
      const remaining = spreadsheetRows.filter((r) => !importedSet.has(r));

      if (remaining.length === 0) {
        setSpreadsheetRows([]);
        setUploadedFileName('');
        onClose();
      } else {
        setSpreadsheetRows(remaining);
        setBatchFilterView('issues');
      }
    } finally {
      setSubmitting(false);
      setUploadProgress((prev) => ({ ...prev, active: false }));
    }
  };

  const updateSpreadsheetRow = (
    idx: number,
    updates: Partial<EnrichedSpreadsheetRow>
  ) => {
    setSpreadsheetRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...updates } : row))
    );
  };

  const cleanRows = spreadsheetRows.filter((r) => !r.hasIssues && r.title.trim() !== '');
  const issueRows = spreadsheetRows.filter((r) => r.hasIssues || r.title.trim() === '');
  const selectedIssueRows = issueRows.filter((r) => r.selected);
  const targetIssueRowsForAction =
    selectedIssueRows.length > 0 ? selectedIssueRows : issueRows;

  const selectedBatchCount = spreadsheetRows.filter(
    (r) => r.selected && r.title.trim() !== ''
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget && !parsingSpreadsheet && !uploadProgress.active) {
          onClose();
        }
      }}
    >
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 space-y-3.5">
          {/* Fila superior: Título a la izquierda y botón Cerrar fijo en la esquina superior derecha */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-white">
                  Registrar Videojuegos en tu Biblioteca
                </h2>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    Catálogo global con tiempos estimados de duración e importación por lote
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              title="Cerrar ventana de registro"
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-500/20 border border-slate-700/80 hover:border-rose-500/40 text-slate-300 hover:text-rose-200 text-xs font-bold flex items-center gap-1.5 transition shrink-0"
            >
              <X className="w-4 h-4" />
              <span>Cerrar</span>
            </button>
          </div>

          {/* Fila inferior: Pestañas de modo de registro */}
          <div className="flex items-center">
            <div className="inline-flex flex-wrap items-center bg-slate-900 border border-slate-800 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('catalog');
                  setSelectedItem(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  activeTab === 'catalog'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                Catálogo
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('spreadsheet');
                  setSelectedItem(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  activeTab === 'spreadsheet'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Subir Hoja de Cálculo (En Lote)
                {issueRows.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[10px] font-extrabold">
                    {issueRows.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('manual');
                  setSelectedItem(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  activeTab === 'manual'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                Registro Manual
                {manualDrafts.length > 1 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-indigo-400 text-slate-950 text-[10px] font-extrabold">
                    {manualDrafts.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Search Input + Filters Bar (Only when in Catalog tab & no item selected) */}
        {activeTab === 'catalog' && !selectedItem && (
          <div className="p-4 bg-slate-950/70 border-b border-slate-800 space-y-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar videojuego por título, estudio, plataforma (PS5, Switch 2, PC, PS2, SNES...) o género..."
                autoFocus
                className="w-full bg-slate-900 border border-slate-700 rounded-2xl pl-12 pr-4 py-2.5 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Filters Row to facilitate Game Registration */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                {/* 1. Plataforma Filter */}
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <Filter className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="text-[11px] text-slate-400 font-medium">Plataforma:</span>
                  <select
                    value={catalogPlatformFilter}
                    onChange={(e) => setCatalogPlatformFilter(e.target.value)}
                    className="bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                  >
                    <option value="all" className="bg-slate-900">
                      Todas
                    </option>
                    {DEFAULT_PLATFORMS.map((p) => (
                      <option key={p} value={p} className="bg-slate-900">
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Género Filter */}
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <span className="text-[11px] text-slate-400 font-medium">Género:</span>
                  <select
                    value={catalogGenreFilter}
                    onChange={(e) => setCatalogGenreFilter(e.target.value)}
                    className="bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                  >
                    <option value="all" className="bg-slate-900">
                      Todos
                    </option>
                    {availableGenres.map((g) => (
                      <option key={g} value={g} className="bg-slate-900">
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Duración Historia Filter */}
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-[11px] text-slate-400 font-medium">Duración:</span>
                  <select
                    value={catalogDurationFilter}
                    onChange={(e) => setCatalogDurationFilter(e.target.value as DurationFilter)}
                    className="bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                  >
                    <option value="all" className="bg-slate-900">
                      Cualquiera
                    </option>
                    <option value="short" className="bg-slate-900">
                      Cortos (&lt; 15h)
                    </option>
                    <option value="medium" className="bg-slate-900">
                      Medios (15h – 35h)
                    </option>
                    <option value="long" className="bg-slate-900">
                      Largos (35h – 60h)
                    </option>
                    <option value="xl" className="bg-slate-900">
                      Muy largos (&gt; 60h)
                    </option>
                  </select>
                </div>

                {/* 4. Ordenamiento del catálogo */}
                <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[11px] text-slate-400 font-medium">Ordenar:</span>
                  <select
                    value={catalogSort}
                    onChange={(e) => setCatalogSort(e.target.value as CatalogSort)}
                    className="bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                  >
                    <option value="rating" className="bg-slate-900">
                      Mejor Calificados
                    </option>
                    <option value="newest" className="bg-slate-900">
                      Más Recientes
                    </option>
                    <option value="shortest" className="bg-slate-900">
                      Más Cortos primero
                    </option>
                    <option value="longest" className="bg-slate-900">
                      Más Largos primero
                    </option>
                    <option value="alpha" className="bg-slate-900">
                      Alfabético (A-Z)
                    </option>
                  </select>
                </div>

                {/* 5. Toggle Ocultar ya registrados */}
                <button
                  type="button"
                  onClick={() => setHideAlreadyRegistered(!hideAlreadyRegistered)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
                    hideAlreadyRegistered
                      ? 'bg-indigo-600/25 border-indigo-400 text-indigo-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  Ocultar ya registrados
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                <span>
                  Mostrando <strong className="text-slate-200">{filteredCatalogResults.length}</strong>{' '}
                  juegos
                </span>
                {hasActiveCatalogFilters && (
                  <button
                    type="button"
                    onClick={resetCatalogFilters}
                    className="text-indigo-400 hover:underline font-semibold"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Main Content Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'spreadsheet' ? (
            /* TAB 2: SUBIR HOJA DE CÁLCULO EN LOTE */
            <div className="max-w-5xl mx-auto space-y-5">
              {/* Step-by-Step Guide & Downloadable Template Banner */}
              <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                  <div>
                    <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                      <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                      Importar Juegos en Lote desde Excel o Google Sheets
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Sube decenas de juegos a la vez. Si alguna fila tiene problemas o no se
                      encuentra, podrás corregirla en el acto o enviarla a carga manual (1 por 1 o
                      varios a la vez).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-2 shadow-lg shadow-emerald-950/50 shrink-0 transition"
                  >
                    <Download className="w-4 h-4" />
                    Descargar Plantilla de Ejemplo (.CSV)
                  </button>
                </div>

                {/* Easy Instructions in 3 Steps */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="bg-slate-900/80 border border-slate-800/90 rounded-xl p-3.5 space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-extrabold uppercase">
                      Paso 1
                    </span>
                    <h4 className="text-xs font-bold text-white">Descarga la plantilla guía</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Haz clic en <strong>Descargar Plantilla (.CSV)</strong>. Incluye{' '}
                      <strong>1 fila de ejemplo por cada una de las {DEFAULT_PLATFORMS.length} plataformas</strong>{' '}
                      para que veas exactamente cómo escribir cada consola.
                    </p>
                  </div>

                  <div className="bg-slate-900/80 border border-slate-800/90 rounded-xl p-3.5 space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold uppercase">
                      Paso 2
                    </span>
                    <h4 className="text-xs font-bold text-white">Escribe tus videojuegos</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Solo la columna <strong>Titulo</strong> es obligatoria. No necesitas buscar
                      portadas ni duraciones: se asignan solas al subir el archivo.
                    </p>
                  </div>

                  <div className="bg-slate-900/80 border border-slate-800/90 rounded-xl p-3.5 space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-extrabold uppercase">
                      Paso 3
                    </span>
                    <h4 className="text-xs font-bold text-white">Revisa o resuelve problemas</h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Si algún título tiene un error o no se encuentra, podrás{' '}
                      <strong>corregirlo ahí mismo</strong> o lanzarlo a{' '}
                      <strong>Carga Manual (1 por 1 o varios a la vez)</strong>.
                    </p>
                  </div>
                </div>

                {/* Column Reference Guide */}
                <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 mb-2">
                    <HelpCircle className="w-4 h-4 text-indigo-400" />
                    Guía rápida de columnas de la plantilla:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
                    <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/70">
                      <strong className="text-emerald-400">1. Titulo (Obligatorio):</strong>
                      <p className="text-slate-400 mt-0.5">
                        Nombre del juego. Ej: <em>God of War Ragnarök</em>, <em>Hollow Knight</em>.
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/70">
                      <strong className="text-indigo-300">2. Plataforma (Opcional):</strong>
                      <p className="text-slate-400 mt-0.5">
                        Ej: <code className="text-slate-200">PS5</code>,{' '}
                        <code className="text-slate-200">PC</code>,{' '}
                        <code className="text-slate-200">Nintendo Switch 2</code>,{' '}
                        <code className="text-slate-200">Nintendo 3DS</code>.
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/70">
                      <strong className="text-amber-300">3. Estado (Opcional):</strong>
                      <p className="text-slate-400 mt-0.5">
                        <code className="text-slate-200">Terminado (100%)</code>,{' '}
                        <code className="text-slate-200">Terminado (Historia)</code>,{' '}
                        <code className="text-slate-200">Jugando</code>,{' '}
                        <code className="text-slate-200">Pendiente</code>,{' '}
                        <code className="text-slate-200">Lista de deseados</code> o{' '}
                        <code className="text-slate-200">Abandonado</code>.
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/70">
                      <strong className="text-sky-300">4. Horas Jugadas (Opcional):</strong>
                      <p className="text-slate-400 mt-0.5">
                        Ej: <code className="text-slate-200">45</code> o{' '}
                        <code className="text-slate-200">18.5</code> (solo en Terminados, Jugando o
                        Abandonados).
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/70">
                      <strong className="text-pink-300">5. Calificacion (Opcional):</strong>
                      <p className="text-slate-400 mt-0.5">
                        Tu nota personal del 1 al 10. Ej: <code className="text-slate-200">9.5</code>{' '}
                        o <code className="text-slate-200">9/10</code>.
                      </p>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800/70">
                      <strong className="text-slate-200">6. Notas (Opcional):</strong>
                      <p className="text-slate-400 mt-0.5">
                        Cualquier comentario o reseña que quieras guardar.
                      </p>
                    </div>
                  </div>

                  {/* Full Platform Names Reference */}
                  <div className="mt-3 pt-3 border-t border-slate-800/80">
                    <span className="block text-[11px] font-bold text-slate-300 mb-1.5">
                      Plataformas soportadas (incluidas con 1 ejemplo cada una en la plantilla):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {DEFAULT_PLATFORMS.map((plat) => (
                        <code
                          key={plat}
                          className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-semibold text-indigo-300"
                        >
                          {plat}
                        </code>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* File Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) processSpreadsheetFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
                  isDragging
                    ? 'border-emerald-400 bg-emerald-500/10'
                    : 'border-slate-700 hover:border-indigo-500 bg-slate-950/60 hover:bg-slate-900/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.tsv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) processSpreadsheetFile(file);
                    e.target.value = '';
                  }}
                />
                <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="text-sm font-bold text-white">
                  {uploadedFileName
                    ? `Archivo cargado: ${uploadedFileName} (haz clic para subir otro)`
                    : 'Haz clic aquí o arrastra tu hoja de cálculo (.CSV o .XLSX)'}
                </div>
                <p className="text-xs text-slate-400">
                  Compatible con Microsoft Excel (.xlsx / .csv), Google Sheets (.csv) y LibreOffice
                </p>
              </div>

              {(parsingSpreadsheet || uploadProgress.active) && (
                <div className="p-6 rounded-2xl bg-slate-950 border border-indigo-500/40 shadow-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
                        <Loader2 className="w-5 h-5 animate-spin" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-extrabold uppercase">
                            {uploadProgress.phase === 'reading'
                              ? 'Fase 1 de 2 • Lectura'
                              : uploadProgress.phase === 'saving'
                              ? 'Guardando en Biblioteca'
                              : 'Fase 2 de 2 • Vinculación y Metadatos'}
                          </span>
                          {uploadProgress.totalCount > 0 && (
                            <span className="text-xs font-bold text-slate-300">
                              {uploadProgress.processedCount} de {uploadProgress.totalCount} juegos
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-extrabold text-white mt-0.5">
                          {uploadProgress.phase === 'reading'
                            ? 'Leyendo filas y columnas de la hoja de cálculo...'
                            : uploadProgress.phase === 'saving'
                            ? `Registrando juegos en tu colección (${uploadProgress.processedCount}/${uploadProgress.totalCount})...`
                            : 'Procesando lote, verificando plataformas y tiempos de completación...'}
                        </h4>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-2xl font-black text-emerald-400">
                        {uploadProgress.percent}%
                      </span>
                    </div>
                  </div>

                  {/* Barra de progreso visual */}
                  <div className="w-full h-3.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800 p-0.5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-emerald-400 to-teal-400 transition-all duration-200"
                      style={{ width: `${Math.max(5, uploadProgress.percent)}%` }}
                    />
                  </div>

                  {/* Detalle en vivo de fila actual y contadores */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                    <div className="text-slate-400 truncate max-w-md">
                      {uploadProgress.currentTitle && (
                        <>
                          Procesando:{' '}
                          <strong className="text-slate-200">{uploadProgress.currentTitle}</strong>
                        </>
                      )}
                    </div>

                    {uploadProgress.phase === 'matching' && uploadProgress.totalCount > 0 && (
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {uploadProgress.matchedCount} listos
                        </span>
                        {uploadProgress.issuesCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {uploadProgress.issuesCount} por revisar
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {spreadsheetError && (
                <div className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 font-semibold">
                  {spreadsheetError}
                </div>
              )}

              {/* Preview Table + Problem Resolution Panel */}
              {spreadsheetRows.length > 0 && !parsingSpreadsheet && (
                <div className="space-y-4">
                  {/* Problem Resolution Action Panel when there are rows with issues */}
                  {issueRows.length > 0 && (
                    <div className="bg-amber-950/40 border border-amber-500/40 rounded-2xl p-4 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 shrink-0 mt-0.5">
                            <AlertTriangle className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-extrabold text-amber-200">
                              Se detectaron {issueRows.length}{' '}
                              {issueRows.length === 1
                                ? 'juego con detalles por revisar'
                                : 'juegos con detalles por revisar'}
                            </h4>
                            <p className="text-xs text-amber-100/80 mt-0.5">
                              Puedes corregirlos directamente en la tabla de abajo (editando el
                              título y pulsando <strong>Buscar</strong>), o enviarlos a{' '}
                              <strong>Carga Manual</strong> para completarlos <strong>1 por 1</strong>{' '}
                              o <strong>varios a la vez</strong>.
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {cleanRows.length > 0 && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleConfirmSpreadsheetImport(true)}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow transition"
                            >
                              <Check className="w-4 h-4" />
                              Guardar ya los {cleanRows.length} sin problemas
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              launchRowsToManual(targetIssueRowsForAction, 'one_by_one', true)
                            }
                            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Carga Manual 1 por 1 ({targetIssueRowsForAction.length})
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              launchRowsToManual(targetIssueRowsForAction, 'multiple', true)
                            }
                            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow transition"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            Carga Manual: Varios a la vez ({targetIssueRowsForAction.length})
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
                    {/* Table Header & Filter Pills */}
                    <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setBatchFilterView('all')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                            batchFilterView === 'all'
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                          }`}
                        >
                          Todos ({spreadsheetRows.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setBatchFilterView('clean')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                            batchFilterView === 'clean'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-900 text-emerald-400 hover:bg-slate-800 border border-slate-800'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Listos sin problemas ({cleanRows.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setBatchFilterView('issues')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                            batchFilterView === 'issues'
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-900 text-amber-300 hover:bg-slate-800 border border-slate-800'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Con problemas / Por revisar ({issueRows.length})
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const allSelected = spreadsheetRows.every((r) => r.selected);
                            setSpreadsheetRows((prev) =>
                              prev.map((r) => ({ ...r, selected: !allSelected }))
                            );
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                        >
                          {spreadsheetRows.every((r) => r.selected)
                            ? 'Desmarcar todos'
                            : 'Marcar todos'}
                        </button>

                        {spreadsheetRows.some((r) => r.selected) && (
                          <button
                            type="button"
                            onClick={() => {
                              const selected = spreadsheetRows.filter((r) => r.selected);
                              launchRowsToManual(selected, 'multiple', true);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 text-xs font-semibold flex items-center gap-1"
                            title="Pasar todas las filas marcadas al editor de Carga Manual"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Pasar marcados a Carga Manual
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={selectedBatchCount === 0 || submitting}
                          onClick={() => handleConfirmSpreadsheetImport(false)}
                          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-emerald-950/60 transition"
                        >
                          <Check className="w-4 h-4" />
                          {submitting
                            ? 'Registrando lote...'
                            : `Registrar ${selectedBatchCount} Juegos Marcados`}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[420px]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] uppercase text-slate-400">
                            <th className="py-2.5 px-3 w-8"></th>
                            <th className="py-2.5 px-3">Diagnóstico</th>
                            <th className="py-2.5 px-3">Videojuego (Editable)</th>
                            <th className="py-2.5 px-3">Plataforma</th>
                            <th className="py-2.5 px-3">Edición</th>
                            <th className="py-2.5 px-3">Estado</th>
                            <th className="py-2.5 px-3 text-center">Horas</th>
                            <th className="py-2.5 px-3 text-center">Duración Est.</th>
                            <th className="py-2.5 px-3 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {spreadsheetRows.map((row, idx) => {
                            const hasProblem = row.hasIssues || !row.title.trim();
                            if (batchFilterView === 'clean' && hasProblem) return null;
                            if (batchFilterView === 'issues' && !hasProblem) return null;

                            const showRowHours =
                              row.status === 'completed' ||
                              row.status === 'playing' ||
                              row.status === 'dropped';
                            const statusKey =
                              row.status === 'completed' && row.completionType === '100%'
                                ? 'completed_100'
                                : row.status === 'completed'
                                ? 'completed_partial'
                                : row.status;

                            return (
                              <React.Fragment key={`row-${idx}`}>
                                <tr
                                  className={`transition ${
                                    hasProblem
                                      ? 'bg-amber-950/20 hover:bg-amber-950/30'
                                      : row.selected
                                      ? 'bg-slate-950 hover:bg-slate-900/60'
                                      : 'bg-slate-950/40 opacity-55'
                                  }`}
                                >
                                  <td className="py-2.5 px-3 align-top pt-4">
                                    <input
                                      type="checkbox"
                                      checked={row.selected}
                                      onChange={(e) =>
                                        updateSpreadsheetRow(idx, { selected: e.target.checked })
                                      }
                                      className="rounded border-slate-700 bg-slate-900 text-indigo-600"
                                    />
                                  </td>

                                  {/* Diagnóstico */}
                                  <td className="py-2.5 px-3 align-top pt-3.5 w-44">
                                    {hasProblem ? (
                                      <div className="space-y-1">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold">
                                          <AlertTriangle className="w-3 h-3" />
                                          Revisar {row.rowNumber ? `(Fila #${row.rowNumber})` : ''}
                                        </span>
                                        <ul className="text-[10px] text-amber-200/80 space-y-0.5 leading-snug">
                                          {(row.issues && row.issues.length > 0
                                            ? row.issues
                                            : ['Falta el título del videojuego']
                                          ).map((iss, iIdx) => (
                                            <li key={iIdx}>• {iss}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                                        <Check className="w-3 h-3" />
                                        Listo
                                      </span>
                                    )}
                                  </td>

                                  {/* Videojuego (con edición de título y buscador en línea) */}
                                  <td className="py-2.5 px-3 align-top">
                                    <div className="flex items-start gap-2.5">
                                      {row.coverUrl ? (
                                        <img
                                          src={row.coverUrl}
                                          alt={row.title}
                                          referrerPolicy="no-referrer"
                                          className="w-9 h-12 object-cover rounded border border-slate-700 shrink-0 mt-0.5"
                                        />
                                      ) : (
                                        <div className="w-9 h-12 rounded bg-slate-900 border border-amber-500/40 flex items-center justify-center shrink-0 mt-0.5">
                                          <Gamepad2 className="w-4 h-4 text-amber-400" />
                                        </div>
                                      )}
                                      <div className="flex-1 min-w-[200px] space-y-1">
                                        <div className="flex items-center gap-1">
                                          <input
                                            type="text"
                                            value={row.title}
                                            onChange={(e) =>
                                              updateSpreadsheetRow(idx, { title: e.target.value })
                                            }
                                            placeholder="Escribe el título del juego..."
                                            className={`w-full bg-slate-900 border rounded-lg px-2.5 py-1 text-xs font-bold text-white focus:outline-none ${
                                              !row.title.trim()
                                                ? 'border-rose-500'
                                                : hasProblem
                                                ? 'border-amber-500/60 focus:border-amber-400'
                                                : 'border-slate-700/80 focus:border-indigo-500'
                                            }`}
                                          />
                                          <button
                                            type="button"
                                            onClick={() => handleInlineRowSearch(idx, row.title)}
                                            className="px-2 py-1 rounded-lg bg-indigo-600/30 hover:bg-indigo-600 border border-indigo-500/40 text-indigo-200 hover:text-white text-[10px] font-bold flex items-center gap-1 shrink-0 transition"
                                            title="Buscar este título en el catálogo para autocompletar portada y duración"
                                          >
                                            <RefreshCw className="w-3 h-3" />
                                            Buscar
                                          </button>
                                        </div>
                                        <div className="text-[10px] text-slate-400">
                                          {row.developer} • {row.releaseYear} • ★{' '}
                                          {formatRatingFraction(row.userRating ?? row.igdbRating)}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Plataforma */}
                                  <td className="py-2.5 px-3 align-top pt-3">
                                    {(() => {
                                      const gameValidPlats = (row.availablePlatforms || []).filter(
                                        (p) =>
                                          DEFAULT_PLATFORMS.some(
                                            (dp) => dp.toLowerCase() === p.toLowerCase()
                                          )
                                      );
                                      const allowedOptions =
                                        gameValidPlats.length > 0
                                          ? Array.from(
                                              new Set(
                                                gameValidPlats.includes(row.platform)
                                                  ? gameValidPlats
                                                  : [row.platform, ...gameValidPlats].filter(Boolean)
                                              )
                                            )
                                          : Array.from(
                                              new Set(
                                                [...DEFAULT_PLATFORMS, row.platform].filter(Boolean)
                                              )
                                            );
                                      const isPlatCompatible =
                                        gameValidPlats.length === 0 ||
                                        gameValidPlats.some(
                                          (gp) => gp.toLowerCase() === row.platform.toLowerCase()
                                        );

                                      return (
                                        <div className="space-y-1">
                                          <select
                                            value={row.platform}
                                            onChange={(e) =>
                                              updateSpreadsheetRow(idx, {
                                                platform: e.target.value
                                              })
                                            }
                                            className={`bg-slate-900 border rounded-lg px-2 py-1 text-xs text-white font-semibold ${
                                              isPlatCompatible
                                                ? 'border-slate-700'
                                                : 'border-amber-500/80 text-amber-200'
                                            }`}
                                          >
                                            {allowedOptions.map((p) => (
                                              <option key={p} value={p}>
                                                {p}
                                              </option>
                                            ))}
                                          </select>
                                          {!isPlatCompatible && gameValidPlats[0] && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                updateSpreadsheetRow(idx, {
                                                  platform: gameValidPlats[0]
                                                })
                                              }
                                              className="block text-[10px] text-amber-300 hover:text-emerald-300 underline text-left"
                                              title="Ajustar a la consola principal del juego"
                                            >
                                              Ajustar a {gameValidPlats[0]}
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </td>

                                  {/* Edición / Versión */}
                                  <td className="py-2.5 px-3 align-top pt-3">
                                    {(() => {
                                      const rowDlcs = row.dlcs || [];
                                      const rowEditions = getAvailableEditionsForGame(
                                        row.title,
                                        rowDlcs
                                      );
                                      const currentEd = row.edition || 'Edición Estándar';
                                      const hasEdMatch = rowEditions.some(
                                        (e) => e.name.toLowerCase() === currentEd.toLowerCase()
                                      );
                                      const edOptions = hasEdMatch
                                        ? rowEditions.map((e) => e.name)
                                        : [currentEd, ...rowEditions.map((e) => e.name)];

                                      return (
                                        <div className="space-y-1">
                                          <select
                                            value={currentEd}
                                            onChange={(e) => {
                                              const nextEd = e.target.value;
                                              const newDlcs = applyEditionToDlcs(
                                                nextEd,
                                                rowDlcs,
                                                row.title
                                              );
                                              updateSpreadsheetRow(idx, {
                                                edition: nextEd,
                                                dlcs: newDlcs
                                              });
                                            }}
                                            className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-medium max-w-[130px] truncate"
                                          >
                                            {edOptions.map((edName) => (
                                              <option key={edName} value={edName}>
                                                {edName}
                                              </option>
                                            ))}
                                          </select>
                                          {rowDlcs.length > 0 && (
                                            <span className="block text-[10px] text-purple-300 font-medium truncate">
                                              {rowDlcs.filter((d) => d.completed).length}/{rowDlcs.length} DLCs jugados
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </td>

                                  {/* Estado */}
                                  <td className="py-2.5 px-3 align-top pt-3">
                                    <select
                                      value={statusKey}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (val === 'completed_100') {
                                          updateSpreadsheetRow(idx, {
                                            status: 'completed',
                                            completionType: '100%'
                                          });
                                        } else if (val === 'completed_partial') {
                                          updateSpreadsheetRow(idx, {
                                            status: 'completed',
                                            completionType: 'partial'
                                          });
                                        } else {
                                          const nextSt = val as GameStatus;
                                          updateSpreadsheetRow(idx, {
                                            status: nextSt,
                                            completionType: null,
                                            hoursPlayed:
                                              nextSt === 'backlog' || nextSt === 'wishlist'
                                                ? 0
                                                : row.hoursPlayed
                                          });
                                        }
                                      }}
                                      className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-semibold"
                                    >
                                      <option value="completed_100">Terminado (100%)</option>
                                      <option value="completed_partial">Terminado (Historia)</option>
                                      <option value="playing">Jugando</option>
                                      <option value="backlog">Pendiente</option>
                                      <option value="wishlist">Lista de deseados</option>
                                      <option value="dropped">Abandonado</option>
                                    </select>
                                  </td>

                                  {/* Horas */}
                                  <td className="py-2.5 px-3 text-center align-top pt-3">
                                    {showRowHours ? (
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0"
                                        value={row.hoursPlayed ?? ''}
                                        onChange={(e) => {
                                          const val = e.target.value.replace(/[^0-9.,]/g, '');
                                          updateSpreadsheetRow(idx, {
                                            hoursPlayed: val as any
                                          });
                                        }}
                                        className="w-16 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-center text-xs text-white focus:outline-none focus:border-indigo-500"
                                      />
                                    ) : (
                                      <span className="text-slate-500">—</span>
                                    )}
                                  </td>

                                  {/* Duración Est. */}
                                  <td className="py-2.5 px-3 text-center text-[11px] align-top pt-3.5">
                                    <span className="text-sky-400 font-semibold">
                                      {row.timeToBeat.main}h
                                    </span>{' '}
                                    /{' '}
                                    <span className="text-indigo-400 font-semibold">
                                      {row.timeToBeat.mainExtra}h
                                    </span>{' '}
                                    /{' '}
                                    <span className="text-amber-400 font-semibold">
                                      {row.timeToBeat.completionist}h
                                    </span>
                                  </td>

                                  {/* Acciones por fila */}
                                  <td className="py-2.5 px-3 text-right align-top pt-3">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {hasProblem && row.title.trim() !== '' && (
                                        <button
                                          type="button"
                                          onClick={() => handleMarkRowAsResolved(idx)}
                                          className="px-2 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/40 text-[10px] font-bold flex items-center gap-1 transition"
                                          title="Aceptar estos datos como válidos y quitar la alerta"
                                        >
                                          <Wrench className="w-3 h-3" />
                                          Validar
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() =>
                                          launchRowsToManual([row], 'one_by_one', true)
                                        }
                                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-700 text-[10px] font-bold flex items-center gap-1 transition"
                                        title="Abrir este juego en Carga Manual para editar todos sus detalles"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        Manual
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSpreadsheetRows((prev) =>
                                            prev.filter((_, i) => i !== idx)
                                          )
                                        }
                                        className="p-1 rounded-lg bg-slate-900 hover:bg-rose-600/20 text-slate-400 hover:text-rose-400 border border-slate-800 transition"
                                        title="Quitar fila del lote"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>

                                {/* Inline Search Results Popover Row when fixing */}
                                {fixingRowIdx === idx && (
                                  <tr className="bg-indigo-950/30 border-b border-indigo-500/30">
                                    <td colSpan={8} className="p-3">
                                      <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-bold text-indigo-200">
                                          Selecciona la coincidencia correcta del catálogo para &ldquo;
                                          {row.title}&rdquo;:
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => setFixingRowIdx(null)}
                                          className="text-xs text-slate-400 hover:text-white"
                                        >
                                          Cerrar búsqueda
                                        </button>
                                      </div>

                                      {fixingSearchLoading ? (
                                        <div className="text-xs text-slate-400 py-2">
                                          Buscando coincidencias en el catálogo...
                                        </div>
                                      ) : fixingSearchResults.length === 0 ? (
                                        <div className="flex items-center justify-between bg-slate-900/80 rounded-xl p-3 border border-slate-800">
                                          <span className="text-xs text-slate-300">
                                            No se encontraron coincidencias automáticas para ese
                                            nombre. Puedes validarlo tal como está o abrirlo en
                                            Carga Manual.
                                          </span>
                                          <div className="flex gap-2">
                                            <button
                                              type="button"
                                              onClick={() => handleMarkRowAsResolved(idx)}
                                              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                                            >
                                              Usar este título tal cual
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                launchRowsToManual([row], 'one_by_one', true)
                                              }
                                              className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                                            >
                                              Ir a Carga Manual
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                                          {fixingSearchResults.map((cand) => {
                                            const candPlatforms =
                                              Array.isArray(cand.platforms) &&
                                              cand.platforms.length > 0
                                                ? cand.platforms
                                                : ['PC'];
                                            const supportsCurrentRowPlatform = candPlatforms.some(
                                              (p) =>
                                                p.toLowerCase() === row.platform.toLowerCase()
                                            );
                                            const autoResolvedPlatform =
                                              resolveBestPlatformForMatch(
                                                row.platform,
                                                candPlatforms,
                                                cand.releaseYear
                                              );

                                            return (
                                              <div
                                                key={`${cand.igdbId}-${cand.releaseYear}`}
                                                onClick={() =>
                                                  handleApplyInlineFixMatch(idx, cand)
                                                }
                                                className={`group cursor-pointer flex flex-col justify-between gap-2 p-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600/15 border text-left transition ${
                                                  supportsCurrentRowPlatform
                                                    ? 'border-emerald-500/50 hover:border-emerald-400'
                                                    : 'border-slate-800 hover:border-indigo-400'
                                                }`}
                                              >
                                                <div className="flex items-start gap-2.5">
                                                  <img
                                                    src={cand.coverUrl}
                                                    alt={cand.title}
                                                    referrerPolicy="no-referrer"
                                                    className="w-11 h-16 object-cover rounded border border-slate-700 shrink-0"
                                                  />
                                                  <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-bold text-white leading-snug line-clamp-2">
                                                      {cand.title}
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                                      <span className="text-indigo-300 font-bold">
                                                        {cand.releaseYear}
                                                      </span>{' '}
                                                      • {cand.developer}
                                                    </div>
                                                    <div className="text-[10px] text-sky-400 font-semibold mt-0.5">
                                                      Hist: {cand.timeToBeat.main}h • 100%:{' '}
                                                      {cand.timeToBeat.completionist}h
                                                    </div>
                                                  </div>
                                                </div>

                                                {/* Plataformas de lanzamiento de esta versión (clicables para elegir juego + consola) */}
                                                <div className="pt-1.5 border-t border-slate-800/80 space-y-1">
                                                  <div className="flex items-center justify-between text-[10px]">
                                                    <span className="text-slate-400 font-medium">
                                                      Consolas (clic para elegir):
                                                    </span>
                                                    {supportsCurrentRowPlatform ? (
                                                      <span className="text-emerald-300 font-bold">
                                                        ✓ Disponible en {row.platform}
                                                      </span>
                                                    ) : (
                                                      <span className="text-amber-300 font-semibold">
                                                        Ajustará a → {autoResolvedPlatform}
                                                      </span>
                                                    )}
                                                  </div>
                                                  <div className="flex flex-wrap gap-1">
                                                    {candPlatforms.map((plat) => {
                                                      const isCurrentRowPlat =
                                                        plat.toLowerCase() ===
                                                        row.platform.toLowerCase();
                                                      const isAutoTarget =
                                                        !supportsCurrentRowPlatform &&
                                                        plat.toLowerCase() ===
                                                          autoResolvedPlatform.toLowerCase();
                                                      return (
                                                        <button
                                                          key={plat}
                                                          type="button"
                                                          onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleApplyInlineFixMatch(
                                                              idx,
                                                              cand,
                                                              plat
                                                            );
                                                          }}
                                                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition ${
                                                            isCurrentRowPlat
                                                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 hover:bg-emerald-500 hover:text-white'
                                                              : isAutoTarget
                                                                ? 'bg-indigo-500/25 border-indigo-400/70 text-indigo-200 hover:bg-indigo-500 hover:text-white'
                                                                : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:bg-indigo-600 hover:border-indigo-400 hover:text-white'
                                                          }`}
                                                          title={`Seleccionar este juego en la plataforma ${plat}`}
                                                        >
                                                          {plat}
                                                        </button>
                                                      );
                                                    })}
                                                  </div>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'manual' ? (
            /* TAB 3: REGISTRO MANUAL (Soporta 1 por 1 o Varios a la vez) */
            <div className="max-w-4xl mx-auto space-y-5">
              {/* Top Manual Mode Switcher Bar (1 por 1 vs Varios a la vez) */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-indigo-400" />
                    Registro Manual de Videojuegos
                  </h3>
                  <p className="text-xs text-slate-400">
                    Elige si deseas registrar o corregir juegos <strong>1 por 1</strong> o{' '}
                    <strong>varios a la vez</strong> en una misma vista.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-900 border border-slate-800 p-1 rounded-xl gap-1">
                    <button
                      type="button"
                      onClick={() => setManualViewMode('one_by_one')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        manualViewMode === 'one_by_one'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      1 por 1 ({manualActiveIdx + 1} de {manualDrafts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualViewMode('multiple')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                        manualViewMode === 'multiple'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Varios a la vez ({manualDrafts.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setManualDrafts((prev) => [...prev, createEmptyManualDraft()]);
                      setManualActiveIdx(manualDrafts.length);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 text-xs font-bold flex items-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir otro juego a la cola
                  </button>
                </div>
              </div>

              {manualViewMode === 'one_by_one' ? (
                /* MODO 1 POR 1 */
                <div className="max-w-2xl mx-auto bg-slate-950/90 border border-slate-800 rounded-2xl p-5 space-y-4">
                  {/* Queue Progress Bar if there is more than 1 item */}
                  {manualDrafts.length > 1 && (
                    <div className="bg-indigo-950/40 border border-indigo-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-extrabold">
                          Juego {manualActiveIdx + 1} de {manualDrafts.length}
                        </span>
                        <span className="text-xs text-indigo-200 font-semibold">
                          Cola de Carga Manual (1 por 1)
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={manualActiveIdx === 0}
                          onClick={() => setManualActiveIdx((prev) => Math.max(0, prev - 1))}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-xs text-slate-200 font-semibold"
                        >
                          ← Anterior
                        </button>
                        <button
                          type="button"
                          disabled={manualActiveIdx >= manualDrafts.length - 1}
                          onClick={() =>
                            setManualActiveIdx((prev) =>
                              Math.min(manualDrafts.length - 1, prev + 1)
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-xs text-slate-200 font-semibold"
                        >
                          Siguiente →
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const remaining = manualDrafts.filter((_, i) => i !== manualActiveIdx);
                            setManualDrafts(
                              remaining.length > 0 ? remaining : [createEmptyManualDraft()]
                            );
                            setManualActiveIdx((prev) =>
                              Math.min(prev, Math.max(0, remaining.length - 1))
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-semibold"
                        >
                          Descartar este
                        </button>
                      </div>
                    </div>
                  )}

                  {currentManualDraft.originIssueNote && (
                    <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        <strong>Motivo de revisión del lote:</strong>{' '}
                        {currentManualDraft.originIssueNote}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Título del Videojuego *
                      </label>
                      <input
                        type="text"
                        value={currentManualDraft.title}
                        onChange={(e) =>
                          updateManualDraft(manualActiveIdx, { title: e.target.value })
                        }
                        placeholder="Ej: Bloodborne"
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Plataforma *
                      </label>
                      <select
                        value={currentManualDraft.platform}
                        onChange={(e) =>
                          updateManualDraft(manualActiveIdx, { platform: e.target.value })
                        }
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                      >
                        {(currentManualDraft.availablePlatforms &&
                        currentManualDraft.availablePlatforms.length > 0
                          ? currentManualDraft.availablePlatforms
                          : DEFAULT_PLATFORMS
                        ).map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Edición / Versión
                      </label>
                      <input
                        type="text"
                        value={currentManualDraft.edition || 'Edición Estándar'}
                        onChange={(e) =>
                          updateManualDraft(manualActiveIdx, { edition: e.target.value })
                        }
                        placeholder="Ej: GOTY, Deluxe..."
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      URL de Portada (opcional)
                    </label>
                    <input
                      type="text"
                      value={currentManualDraft.coverUrl}
                      onChange={(e) =>
                        updateManualDraft(manualActiveIdx, { coverUrl: e.target.value })
                      }
                      placeholder="https://..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3 bg-slate-900 p-4 rounded-2xl border border-slate-800">
                    <div>
                      <label className="block text-xs text-sky-400 font-semibold mb-1">
                        1) Historia Principal (h)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={currentManualDraft.main}
                        onChange={(e) =>
                          updateManualDraft(manualActiveIdx, { main: Number(e.target.value) })
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-indigo-400 font-semibold mb-1">
                        2) Principal + Extras (h)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={currentManualDraft.mainExtra}
                        onChange={(e) =>
                          updateManualDraft(manualActiveIdx, { mainExtra: Number(e.target.value) })
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-amber-400 font-semibold mb-1">
                        3) Complecionista (h)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={currentManualDraft.completionist}
                        onChange={(e) =>
                          updateManualDraft(manualActiveIdx, {
                            completionist: Number(e.target.value)
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white"
                      />
                    </div>
                  </div>

                  {/* Status picker */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateManualDraft(manualActiveIdx, {
                          status: 'completed',
                          completionType: '100%'
                        })
                      }
                      className={`p-2.5 rounded-xl border text-xs font-bold ${
                        currentManualDraft.status === 'completed' &&
                        currentManualDraft.completionType === '100%'
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Terminado (100%)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateManualDraft(manualActiveIdx, {
                          status: 'completed',
                          completionType: 'partial'
                        })
                      }
                      className={`p-2.5 rounded-xl border text-xs font-bold ${
                        currentManualDraft.status === 'completed' &&
                        currentManualDraft.completionType === 'partial'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Terminado (Historia)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateManualDraft(manualActiveIdx, { status: 'playing' })}
                      className={`p-2.5 rounded-xl border text-xs font-bold ${
                        currentManualDraft.status === 'playing'
                          ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Jugando
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateManualDraft(manualActiveIdx, { status: 'backlog', hoursPlayed: 0 })
                      }
                      className={`p-2.5 rounded-xl border text-xs font-bold ${
                        currentManualDraft.status === 'backlog'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Pendiente
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateManualDraft(manualActiveIdx, { status: 'wishlist', hoursPlayed: 0 })
                      }
                      className={`p-2.5 rounded-xl border text-xs font-bold ${
                        currentManualDraft.status === 'wishlist'
                          ? 'bg-pink-500/20 border-pink-400 text-pink-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Lista de deseados
                    </button>
                    <button
                      type="button"
                      onClick={() => updateManualDraft(manualActiveIdx, { status: 'dropped' })}
                      className={`p-2.5 rounded-xl border text-xs font-bold ${
                        currentManualDraft.status === 'dropped'
                          ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      Abandonado
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(currentManualDraft.status === 'completed' ||
                      currentManualDraft.status === 'playing' ||
                      currentManualDraft.status === 'dropped') && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Horas Jugadas
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="0"
                          value={currentManualDraft.hoursPlayed ?? ''}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9.,]/g, '');
                            updateManualDraft(manualActiveIdx, {
                              hoursPlayed: val
                            });
                          }}
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Tu Calificación (1-10, opcional)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        max="10"
                        value={currentManualDraft.userRating}
                        onChange={(e) =>
                          updateManualDraft(manualActiveIdx, { userRating: e.target.value })
                        }
                        placeholder="Ej: 9.5"
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white"
                      />
                    </div>
                  </div>

                  {/* DLCs y Expansiones como check interno en Registro Manual */}
                  <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <Puzzle className="w-4 h-4 text-purple-400" />
                        DLCs y Expansiones (Checks internos del juego)
                      </span>
                      {currentManualDraft.dlcs.length > 0 && (
                        <span className="text-[11px] font-semibold text-purple-300">
                          {currentManualDraft.dlcs.filter((d) => d.completed).length}/
                          {currentManualDraft.dlcs.length} jugados
                        </span>
                      )}
                    </div>

                    {currentManualDraft.dlcs.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {currentManualDraft.dlcs.map((dlc) => (
                          <div
                            key={dlc.id}
                            onClick={() => {
                              const nextDlcs = currentManualDraft.dlcs.map((d) =>
                                d.id === dlc.id ? { ...d, completed: !d.completed } : d
                              );
                              updateManualDraft(manualActiveIdx, { dlcs: nextDlcs });
                            }}
                            className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                              dlc.completed
                                ? 'bg-purple-500/15 border-purple-500/40 text-white'
                                : 'bg-slate-950 border-slate-800 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {dlc.completed ? (
                                <CheckSquare className="w-4 h-4 text-purple-400 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-500 shrink-0" />
                              )}
                              <span className="text-xs font-semibold truncate">{dlc.name}</span>
                            </div>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-purple-300">
                              {dlc.completed ? 'Jugado' : 'Pendiente'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newManualDlcName}
                        onChange={(e) => setNewManualDlcName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newManualDlcName.trim()) {
                            e.preventDefault();
                            updateManualDraft(manualActiveIdx, {
                              dlcs: [
                                ...currentManualDraft.dlcs,
                                {
                                  id: `dlc-${Date.now()}`,
                                  name: newManualDlcName.trim(),
                                  completed: true
                                }
                              ]
                            });
                            setNewManualDlcName('');
                          }
                        }}
                        placeholder="Añadir DLC o expansión jugada (ej: Shadow of the Erdtree)..."
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={!newManualDlcName.trim()}
                        onClick={() => {
                          if (!newManualDlcName.trim()) return;
                          updateManualDraft(manualActiveIdx, {
                            dlcs: [
                              ...currentManualDraft.dlcs,
                              {
                                id: `dlc-${Date.now()}`,
                                name: newManualDlcName.trim(),
                                completed: true
                              }
                            ]
                          });
                          setNewManualDlcName('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 disabled:opacity-40 border border-purple-500/40 text-purple-200 text-xs font-bold shrink-0"
                      >
                        + Añadir DLC
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!currentManualDraft.title.trim() || submitting}
                    onClick={handleSaveCurrentManualOneByOne}
                    className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-indigo-950/60"
                  >
                    {manualDrafts.length > 1 ? (
                      <>
                        <span>
                          Guardar este Juego y Pasar al Siguiente ({manualActiveIdx + 1}/
                          {manualDrafts.length})
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      <span>Guardar Juego en mi Biblioteca</span>
                    )}
                  </button>
                </div>
              ) : (
                /* MODO VARIOS A LA VEZ (Carga Manual Múltiple) */
                <div className="space-y-4">
                  <div className="space-y-3">
                    {manualDrafts.map((draft, idx) => {
                      const showDraftHours =
                        draft.status === 'completed' ||
                        draft.status === 'playing' ||
                        draft.status === 'dropped';
                      const draftStatusKey =
                        draft.status === 'completed' && draft.completionType === '100%'
                          ? 'completed_100'
                          : draft.status === 'completed'
                          ? 'completed_partial'
                          : draft.status;

                      return (
                        <div
                          key={draft.id}
                          className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-xs font-extrabold">
                                Juego #{idx + 1}
                              </span>
                              {draft.originIssueNote && (
                                <span className="text-[11px] text-amber-300 flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {draft.originIssueNote}
                                </span>
                              )}
                            </div>

                            {manualDrafts.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setManualDrafts((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="text-xs text-rose-400 hover:underline flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Quitar
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Título del Videojuego *
                              </label>
                              <input
                                type="text"
                                value={draft.title}
                                onChange={(e) => updateManualDraft(idx, { title: e.target.value })}
                                placeholder="Nombre del juego..."
                                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Plataforma *
                              </label>
                              <select
                                value={draft.platform}
                                onChange={(e) =>
                                  updateManualDraft(idx, { platform: e.target.value })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-white"
                              >
                                {(draft.availablePlatforms && draft.availablePlatforms.length > 0
                                  ? draft.availablePlatforms
                                  : DEFAULT_PLATFORMS
                                ).map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Edición / Versión
                              </label>
                              <input
                                type="text"
                                value={draft.edition || 'Edición Estándar'}
                                onChange={(e) =>
                                  updateManualDraft(idx, { edition: e.target.value })
                                }
                                placeholder="Ej: GOTY, Completa..."
                                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-medium text-white"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Estado *
                              </label>
                              <select
                                value={draftStatusKey}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'completed_100') {
                                    updateManualDraft(idx, {
                                      status: 'completed',
                                      completionType: '100%'
                                    });
                                  } else if (val === 'completed_partial') {
                                    updateManualDraft(idx, {
                                      status: 'completed',
                                      completionType: 'partial'
                                    });
                                  } else {
                                    const nextSt = val as GameStatus;
                                    updateManualDraft(idx, {
                                      status: nextSt,
                                      completionType: null,
                                      hoursPlayed:
                                        nextSt === 'backlog' || nextSt === 'wishlist'
                                          ? 0
                                          : draft.hoursPlayed
                                    });
                                  }
                                }}
                                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-white"
                              >
                                <option value="completed_100">Terminado (100%)</option>
                                <option value="completed_partial">Terminado (Historia)</option>
                                <option value="playing">Jugando</option>
                                <option value="backlog">Pendiente</option>
                                <option value="wishlist">Lista de deseados</option>
                                <option value="dropped">Abandonado</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                            <div>
                              <label className="block text-[10px] text-sky-400 font-semibold mb-1">
                                1) Historia (h)
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                value={draft.main}
                                onChange={(e) =>
                                  updateManualDraft(idx, { main: Number(e.target.value) })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-indigo-400 font-semibold mb-1">
                                2) +Extras (h)
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                value={draft.mainExtra}
                                onChange={(e) =>
                                  updateManualDraft(idx, { mainExtra: Number(e.target.value) })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] text-amber-400 font-semibold mb-1">
                                3) 100% (h)
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                value={draft.completionist}
                                onChange={(e) =>
                                  updateManualDraft(idx, {
                                    completionist: Number(e.target.value)
                                  })
                                }
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                              />
                            </div>

                            {showDraftHours && (
                              <div>
                                <label className="block text-[10px] text-emerald-400 font-semibold mb-1">
                                  Horas Jugadas
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  placeholder="0"
                                  value={draft.hoursPlayed ?? ''}
                                  onChange={(e) => {
                                    const val = e.target.value.replace(/[^0-9.,]/g, '');
                                    updateManualDraft(idx, {
                                      hoursPlayed: val
                                    });
                                  }}
                                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white text-center focus:outline-none focus:border-indigo-500"
                                />
                              </div>
                            )}

                            <div>
                              <label className="block text-[10px] text-slate-400 font-semibold mb-1">
                                Calificación (1-10)
                              </label>
                              <input
                                type="number"
                                step="0.5"
                                min="1"
                                max="10"
                                value={draft.userRating}
                                onChange={(e) =>
                                  updateManualDraft(idx, { userRating: e.target.value })
                                }
                                placeholder="Ej: 9"
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                              />
                            </div>

                            <div className={showDraftHours ? '' : 'sm:col-span-2'}>
                              <label className="block text-[10px] text-slate-400 font-semibold mb-1">
                                URL Portada (opcional)
                              </label>
                              <input
                                type="text"
                                value={draft.coverUrl}
                                onChange={(e) =>
                                  updateManualDraft(idx, { coverUrl: e.target.value })
                                }
                                placeholder="https://..."
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setManualDrafts((prev) => [...prev, createEmptyManualDraft()])}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Añadir otra fila manual
                    </button>

                    <button
                      type="button"
                      disabled={
                        submitting || manualDrafts.filter((d) => d.title.trim() !== '').length === 0
                      }
                      onClick={handleSaveAllManualMultiple}
                      className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-2 shadow-lg shadow-emerald-950/60"
                    >
                      <Check className="w-4 h-4" />
                      {submitting
                        ? 'Guardando juegos...'
                        : `Guardar ${
                            manualDrafts.filter((d) => d.title.trim() !== '').length
                          } Juegos Manualmente de una vez`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : selectedItem ? (
            /* Configuration step for the selected catalog game */
            <div className="max-w-3xl mx-auto bg-slate-950/90 border border-slate-800 rounded-2xl p-5 space-y-5">
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                {selectedItem.coverUrl ? (
                  <img
                    src={selectedItem.coverUrl}
                    alt={selectedItem.title}
                    referrerPolicy="no-referrer"
                    className="w-24 h-32 object-cover rounded-xl border border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-24 h-32 rounded-xl bg-slate-900 border border-slate-700 flex flex-col items-center justify-center p-2 text-center shrink-0">
                    <Gamepad2 className="w-8 h-8 text-indigo-400/40 mb-1" />
                    <span className="text-[10px] text-slate-300 font-bold line-clamp-2 px-1">
                      {selectedItem.title}
                    </span>
                  </div>
                )}
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-indigo-400 font-semibold">
                      {selectedItem.developer} • {selectedItem.releaseYear} • ★{' '}
                      {formatRatingFraction(selectedItem.igdbRating)}
                    </span>
                    <button
                      onClick={() => setSelectedItem(null)}
                      className="text-xs text-slate-400 hover:text-white underline"
                    >
                      ← Cambiar juego
                    </button>
                  </div>
                  <h3 className="text-xl font-extrabold text-white mt-0.5">{selectedItem.title}</h3>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{selectedItem.summary}</p>

                  {/* Notice if already in library or new to prevent confusion */}
                  {existingIgdbIds.has(selectedItem.igdbId) ? (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center gap-2 text-xs text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        Ya tienes una copia de este juego en tu colección. Puedes registrar otra plataforma si lo jugaste en más de una consola.
                      </span>
                    </div>
                  ) : (
                    <div className="mt-2.5 p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center gap-2 text-xs text-indigo-200">
                      <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span>
                        <strong>Juego no registrado aún:</strong> Selecciona el estado deseado debajo y pulsa <strong>Registrar en {chosenPlatform}</strong> para guardarlo.
                      </span>
                    </div>
                  )}

                  {/* 3 TTB metrics preview */}
                  <div className="grid grid-cols-3 gap-2 mt-3 bg-slate-900 p-2.5 rounded-xl border border-slate-800">
                    <div>
                      <span className="block text-[10px] text-slate-400">1) Historia Principal</span>
                      <span className="text-sm font-extrabold text-sky-400">
                        {selectedItem.timeToBeat.main} horas
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">2) Principal + Extras</span>
                      <span className="text-sm font-extrabold text-indigo-400">
                        {selectedItem.timeToBeat.mainExtra} horas
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">3) Complecionista</span>
                      <span className="text-sm font-extrabold text-amber-400">
                        {selectedItem.timeToBeat.completionist} horas
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Platform Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  ¿En qué plataforma disponible lo tienes o planeas jugarlo?
                </label>
                <div className="flex flex-wrap gap-2">
                  {(selectedItem.platforms && selectedItem.platforms.length > 0
                    ? Array.from(new Set(selectedItem.platforms))
                    : DEFAULT_PLATFORMS
                  ).map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setChosenPlatform(plat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        chosenPlatform === plat
                          ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-950/50'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {plat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Version / Edition Selection */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    ¿Qué versión o edición jugaste / tienes?
                  </label>
                  {editionNotice && (
                    <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full animate-pulse">
                      {editionNotice}
                    </span>
                  )}
                </div>

                {(() => {
                  const availableEditions = getAvailableEditionsForGame(
                    selectedItem.title,
                    selectedItem.dlcs || []
                  );
                  return (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {availableEditions.map((ed) => {
                          const isSelected = !isCustomEdition && chosenEdition === ed.name;
                          return (
                            <button
                              key={ed.name}
                              type="button"
                              onClick={() => handleCatalogEditionChange(ed.name)}
                              title={ed.description}
                              className={`px-3 py-1.5 rounded-xl text-xs transition flex items-center gap-1.5 border ${
                                isSelected
                                  ? 'bg-purple-600 text-white border-purple-400 font-bold shadow-lg shadow-purple-950/50 ring-2 ring-purple-500/30'
                                  : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              {isSelected && <Sparkles className="w-3 h-3 text-purple-200" />}
                              <span>{ed.name}</span>
                              {ed.badge && (
                                <span
                                  className={`text-[9px] px-1.5 py-0.2 rounded font-extrabold uppercase ${
                                    isSelected
                                      ? 'bg-purple-500/40 text-purple-100'
                                      : 'bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {ed.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() => handleCatalogEditionChange('__custom__')}
                          className={`px-3 py-1.5 rounded-xl text-xs transition flex items-center gap-1.5 border ${
                            isCustomEdition
                              ? 'bg-purple-600 text-white border-purple-400 font-bold shadow-lg shadow-purple-950/50 ring-2 ring-purple-500/30'
                              : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
                          }`}
                        >
                          <Layers className="w-3 h-3" />
                          <span>Otra edición...</span>
                        </button>
                      </div>

                      {isCustomEdition && (
                        <div className="pt-1">
                          <input
                            type="text"
                            value={customEdition}
                            onChange={(e) => setCustomEdition(e.target.value)}
                            onBlur={(e) => handleCustomCatalogEditionBlur(e.target.value)}
                            placeholder="Escribe el nombre de la edición (ej: Deluxe Edition, Steelbook Edition, GOTY...)"
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Status Selection */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    1. ¿En qué estado deseas registrar este juego?
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Se registrará como:{' '}
                    <strong className="text-indigo-300">
                      {chosenStatus === 'completed'
                        ? `Terminado (${chosenCompletion === '100%' ? '100%' : 'Historia'})`
                        : chosenStatus === 'playing'
                        ? 'Jugando'
                        : chosenStatus === 'backlog'
                        ? 'Pendiente (Por jugar)'
                        : chosenStatus === 'wishlist'
                        ? 'Lista de deseados'
                        : 'Abandonado'}
                    </strong>
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setChosenStatus('completed');
                      setChosenCompletion('100%');
                      setHoursPlayed(String(selectedItem.timeToBeat.completionist));
                    }}
                    className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                      chosenStatus === 'completed' && chosenCompletion === '100%'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-md shadow-amber-950/40'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-bold">Terminado (100%)</span>
                    <span className="text-[10px]">Complecionista</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setChosenStatus('completed');
                      setChosenCompletion('partial');
                      setHoursPlayed(String(selectedItem.timeToBeat.main));
                    }}
                    className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                      chosenStatus === 'completed' && chosenCompletion === 'partial'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-md shadow-emerald-950/40'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold">Terminado (Historia)</span>
                    <span className="text-[10px]">Historia pasada</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setChosenStatus('playing');
                      setHoursPlayed(String(Math.round(selectedItem.timeToBeat.main * 0.3)));
                    }}
                    className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                      chosenStatus === 'playing'
                        ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200 shadow-md shadow-indigo-950/40'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Gamepad2 className="w-4 h-4 text-indigo-400" />
                    <span className="text-xs font-bold">Jugando</span>
                    <span className="text-[10px]">Actualmente</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setChosenStatus('backlog');
                      setHoursPlayed('0');
                    }}
                    className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                      chosenStatus === 'backlog'
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-md shadow-sky-950/40'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Clock className="w-4 h-4 text-sky-400" />
                    <span className="text-xs font-bold">Pendiente</span>
                    <span className="text-[10px]">Por jugar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setChosenStatus('wishlist');
                      setHoursPlayed('0');
                    }}
                    className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                      chosenStatus === 'wishlist'
                        ? 'bg-pink-500/20 border-pink-400 text-pink-200 shadow-md shadow-pink-950/40'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Heart className="w-4 h-4 text-pink-400" />
                    <span className="text-xs font-bold">Lista de deseados</span>
                    <span className="text-[10px]">Por conseguir</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setChosenStatus('dropped');
                    }}
                    className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                      chosenStatus === 'dropped'
                        ? 'bg-rose-500/20 border-rose-400 text-rose-200 shadow-md shadow-rose-950/40'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <XCircle className="w-4 h-4 text-rose-400" />
                    <span className="text-xs font-bold">Abandonado</span>
                    <span className="text-[10px]">Pausado</span>
                  </button>
                </div>
              </div>

              <div className={`grid grid-cols-1 ${showHoursField ? 'sm:grid-cols-2' : ''} gap-4`}>
                {showHoursField && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Horas Jugadas
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0"
                      value={hoursPlayed}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9.,]/g, '');
                        setHoursPlayed(val);
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Tu Calificación (Escala X/10, opcional)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="10"
                    value={userRating}
                    onChange={(e) => setUserRating(e.target.value)}
                    placeholder="Ej: 9.5"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              {/* DLCs y Expansiones del Juego (Check Interno) */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Puzzle className="w-4 h-4 text-purple-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      DLCs y Expansiones del Juego (Check Interno)
                    </span>
                  </div>
                  {chosenDlcs.length > 0 && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300">
                      {chosenDlcs.filter((d) => d.completed).length} de {chosenDlcs.length} jugados
                    </span>
                  )}
                </div>

                {chosenDlcs.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {chosenDlcs.map((dlc) => {
                      const effectiveEd = isCustomEdition ? customEdition : chosenEdition;
                      const isIncludedInVersion = doesEditionIncludeDlc(
                        effectiveEd,
                        dlc.name,
                        selectedItem.title
                      );
                      return (
                        <div
                          key={dlc.id}
                          onClick={() =>
                            setChosenDlcs((prev) =>
                              prev.map((d) =>
                                d.id === dlc.id ? { ...d, completed: !d.completed } : d
                              )
                            )
                          }
                          className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border cursor-pointer transition ${
                            dlc.completed
                              ? 'bg-purple-500/15 border-purple-500/50 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {dlc.completed ? (
                              <CheckSquare className="w-4 h-4 text-purple-400 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <span className="text-xs font-semibold truncate block">
                                {dlc.name}
                              </span>
                              {isIncludedInVersion && (
                                <span className="text-[10px] text-purple-300 font-medium flex items-center gap-1 mt-0.5">
                                  <Sparkles className="w-2.5 h-2.5 text-purple-400" />
                                  Incluido en esta versión
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                              dlc.completed
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-slate-900 text-slate-400'
                            }`}
                          >
                            {dlc.completed ? 'Jugado' : 'Sin jugar'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Si este juego cuenta con algún DLC o expansión que hayas jugado o planees jugar, puedes añadirlo como check interno aquí debajo:
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCatalogDlcName}
                    onChange={(e) => setNewCatalogDlcName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newCatalogDlcName.trim()) {
                        e.preventDefault();
                        setChosenDlcs((prev) => [
                          ...prev,
                          {
                            id: `dlc-${Date.now()}`,
                            name: newCatalogDlcName.trim(),
                            completed: true
                          }
                        ]);
                        setNewCatalogDlcName('');
                      }
                    }}
                    placeholder="Añadir otro DLC o expansión (ej: Shadow of the Erdtree)..."
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={!newCatalogDlcName.trim()}
                    onClick={() => {
                      if (!newCatalogDlcName.trim()) return;
                      setChosenDlcs((prev) => [
                        ...prev,
                        {
                          id: `dlc-${Date.now()}`,
                          name: newCatalogDlcName.trim(),
                          completed: true
                        }
                      ]);
                      setNewCatalogDlcName('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 disabled:opacity-40 border border-purple-500/40 text-purple-200 text-xs font-bold shrink-0"
                  >
                    + Añadir DLC
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  Volver a Resultados
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmCatalogAdd}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-950/60"
                >
                  <Plus className="w-4 h-4" />
                  {submitting ? 'Registrando...' : `Registrar en ${chosenPlatform}`}
                </button>
              </div>
            </div>
          ) : loading ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              Buscando videojuegos y tiempos estimados de duración...
            </div>
          ) : filteredCatalogResults.length === 0 ? (
            <div className="py-14 text-center space-y-3">
              <p className="text-sm font-bold text-slate-300">
                No se encontraron juegos con esos filtros de búsqueda
              </p>
              <button
                type="button"
                onClick={resetCatalogFilters}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-indigo-300"
              >
                Restablecer filtros del buscador
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredCatalogResults.map((item) => {
                const alreadyAdded = existingIgdbIds.has(item.igdbId);
                return (
                  <div
                    key={item.igdbId}
                    onClick={() => handleSelectCandidate(item)}
                    className="bg-slate-950/80 hover:bg-slate-800/70 border border-slate-800 hover:border-indigo-500/50 rounded-2xl p-3.5 flex gap-3.5 cursor-pointer transition group"
                  >
                    {item.coverUrl ? (
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-28 object-cover rounded-xl border border-slate-800 shrink-0 bg-slate-900"
                      />
                    ) : (
                      <div className="w-20 h-28 rounded-xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center p-2 text-center shrink-0">
                        <Gamepad2 className="w-7 h-7 text-indigo-400/40 mb-1" />
                        <span className="text-[9px] text-slate-400 font-semibold line-clamp-2 px-1">
                          {item.title}
                        </span>
                      </div>
                    )}
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-slate-100 text-sm truncate group-hover:text-indigo-300">
                            {item.title}
                          </h4>
                          <span className="inline-flex items-center gap-1 text-amber-400 text-xs font-bold shrink-0">
                            <Star className="w-3.5 h-3.5 fill-amber-400" />
                            {formatRatingFraction(item.igdbRating)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {item.developer} • {item.releaseYear}
                        </p>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {item.platforms.slice(0, 4).map((p) => (
                            <span
                              key={p}
                              className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                catalogPlatformFilter !== 'all' &&
                                p.toLowerCase() === catalogPlatformFilter.toLowerCase()
                                  ? 'bg-indigo-600/30 border-indigo-400 text-indigo-200'
                                  : 'bg-slate-900 border-slate-700/80 text-slate-300'
                              }`}
                            >
                              {p}
                            </span>
                          ))}
                          {item.dlcs && item.dlcs.length > 0 && (
                            <span
                              title={item.dlcs.map((d) => d.name).join(', ')}
                              className="px-2 py-0.5 rounded border bg-purple-500/15 border-purple-500/40 text-purple-300 text-[10px] font-bold inline-flex items-center gap-1"
                            >
                              <Puzzle className="w-2.5 h-2.5" />
                              {item.dlcs.length} DLC{item.dlcs.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 mt-2">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="text-sky-400 font-semibold">
                            Hist: {item.timeToBeat.main}h
                          </span>
                          <span className="text-slate-600">•</span>
                          <span className="text-indigo-400 font-semibold">
                            +Ext: {item.timeToBeat.mainExtra}h
                          </span>
                          <span className="text-slate-600">•</span>
                          <span className="text-amber-400 font-semibold">
                            100%: {item.timeToBeat.completionist}h
                          </span>
                        </div>

                        {alreadyAdded ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                            <Check className="w-3 h-3" />
                            En colección
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-600 group-hover:bg-indigo-500 text-white text-[11px] font-bold">
                            Elegir
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
