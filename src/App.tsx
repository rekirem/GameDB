import React, { useState, useEffect, useMemo } from 'react';
import {
  Gamepad2,
  Trophy,
  CheckCircle2,
  Clock,
  XCircle,
  Plus,
  Search,
  X,
  ArrowUpDown,
  LayoutGrid,
  List,
  Layers,
  Sparkles,
  Star,
  Heart,
  Filter,
  Cloud,
  Smartphone,
  SlidersHorizontal
} from 'lucide-react';
import {
  GameEntry,
  StatusFilter,
  SortField
} from './types';
import { GameCard, formatRatingFraction } from './components/GameCard';
import { GameDetailModal } from './components/GameDetailModal';
import { AddGameModal } from './components/AddGameModal';
import { BackupSyncModal } from './components/BackupSyncModal';
import {
  StorageMode,
  loadGamesState,
  addGamesState,
  updateGameState,
  deleteGameState
} from './services/gameStorage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [games, setGames] = useState<GameEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [storageMode, setStorageMode] = useState<StorageMode>('local');

  // Filters & Sorting
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('addedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);

  // Modals
  const [selectedGame, setSelectedGame] = useState<GameEntry | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [backupModalOpen, setBackupModalOpen] = useState<boolean>(false);

  // PWA Install Prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Toast notification
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 5000);
  };

  const fetchAppState = async () => {
    try {
      const { games: loadedGames, mode } = await loadGamesState();
      setGames(loadedGames);
      setStorageMode(mode);
    } catch (err) {
      console.error('Error cargando estado:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppState();
    const handleFocus = () => {
      fetchAppState();
    };
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('focus', handleFocus);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
      showToast('¡App instalada! Ya puedes abrir Backlog Completionist desde tu pantalla de inicio.');
    }
  };

  // Helper to check if a game matches a given statusFilter
  const matchesStatusFilter = (g: GameEntry, sf: StatusFilter) => {
    if (sf === 'all') return true;
    if (sf === 'completed') return g.status === 'completed';
    if (sf === 'completed_100') return g.status === 'completed' && g.completionType === '100%';
    if (sf === 'completed_partial') return g.status === 'completed' && g.completionType !== '100%';
    if (sf === 'playing') return g.status === 'playing';
    if (sf === 'backlog') return g.status === 'backlog';
    if (sf === 'wishlist') return g.status === 'wishlist';
    if (sf === 'dropped') return g.status === 'dropped';
    return true;
  };

  // Platform list and counts (dynamically reflecting active statusFilter)
  const platformSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        total: number;
        matchingStatus: number;
      }
    >();

    for (const g of games) {
      const p = g.platform || 'PC';
      const entry = map.get(p) || {
        total: 0,
        matchingStatus: 0
      };
      entry.total += 1;
      if (matchesStatusFilter(g, statusFilter)) {
        entry.matchingStatus += 1;
      }
      map.set(p, entry);
    }

    return Array.from(map.entries())
      .map(([platform, counts]) => ({ platform, ...counts }))
      .sort((a, b) => b.matchingStatus - a.matchingStatus || b.total - a.total);
  }, [games, statusFilter]);

  // Global status counts
  const statusCounts = useMemo(() => {
    const base =
      platformFilter === 'all'
        ? games
        : games.filter((g) => g.platform === platformFilter);

    return {
      all: base.length,
      completed: base.filter((g) => g.status === 'completed').length,
      completed_100: base.filter((g) => g.status === 'completed' && g.completionType === '100%').length,
      completed_partial: base.filter((g) => g.status === 'completed' && g.completionType !== '100%').length,
      playing: base.filter((g) => g.status === 'playing').length,
      backlog: base.filter((g) => g.status === 'backlog').length,
      wishlist: base.filter((g) => g.status === 'wishlist').length,
      dropped: base.filter((g) => g.status === 'dropped').length
    };
  }, [games, platformFilter]);

  // Filtered & sorted games (con soporte de búsqueda con o sin acentos)
  const filteredGames = useMemo(() => {
    const normalize = (text: string = '') =>
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const q = normalize(searchQuery);

    const list = games.filter((g) => {
      // Platform filter
      if (platformFilter !== 'all' && g.platform !== platformFilter) {
        return false;
      }

      // Status filter
      if (!matchesStatusFilter(g, statusFilter)) {
        return false;
      }

      // Text search (insensible a acentos / tildes y mayúsculas)
      if (q) {
        const matchTitle = normalize(g.title).includes(q);
        const matchDev = normalize(g.developer || '').includes(q);
        const matchPlat = normalize(g.platform).includes(q);
        const matchEdition = normalize(g.edition || '').includes(q);
        const matchGenre = (g.genres || []).some((gen) => normalize(gen).includes(q));
        const matchNotes = normalize(g.notes || '').includes(q);
        const matchDlcs = (g.dlcs || []).some((d) => normalize(d.name).includes(q));
        if (!matchTitle && !matchDev && !matchPlat && !matchGenre && !matchEdition && !matchNotes && !matchDlcs) {
          return false;
        }
      }

      return true;
    });

    list.sort((a, b) => {
      let valA: number | string = 0;
      let valB: number | string = 0;

      switch (sortField) {
        case 'title':
          return sortOrder === 'asc'
            ? a.title.localeCompare(b.title, 'es')
            : b.title.localeCompare(a.title, 'es');
        case 'ttb_main':
          valA = a.timeToBeat?.main || 0;
          valB = b.timeToBeat?.main || 0;
          break;
        case 'ttb_extra':
          valA = a.timeToBeat?.mainExtra || 0;
          valB = b.timeToBeat?.mainExtra || 0;
          break;
        case 'ttb_completionist':
          valA = a.timeToBeat?.completionist || 0;
          valB = b.timeToBeat?.completionist || 0;
          break;
        case 'igdbRating':
          valA = a.igdbRating || 0;
          valB = b.igdbRating || 0;
          break;
        case 'userRating':
          valA = a.userRating || 0;
          valB = b.userRating || 0;
          break;
        case 'hoursPlayed':
          valA = a.hoursPlayed || 0;
          valB = b.hoursPlayed || 0;
          break;
        case 'releaseYear':
          valA = a.releaseYear || 0;
          valB = b.releaseYear || 0;
          break;
        case 'addedAt':
        default:
          valA = new Date(a.addedAt || 0).getTime();
          valB = new Date(b.addedAt || 0).getTime();
          break;
      }

      return sortOrder === 'asc'
        ? (valA as number) - (valB as number)
        : (valB as number) - (valA as number);
    });

    return list;
  }, [games, statusFilter, platformFilter, searchQuery, sortField, sortOrder]);

  // Handlers
  const handleAddGame = async (newGameOrBatch: Partial<GameEntry> | Partial<GameEntry>[]) => {
    const nextGames = await addGamesState(newGameOrBatch);
    setGames(nextGames);
    if (Array.isArray(newGameOrBatch)) {
      showToast(
        `¡Listo! Se registraron ${newGameOrBatch.length} videojuegos en lote en tu biblioteca.`
      );
    } else {
      showToast(
        `"${newGameOrBatch.title}" registrado en tu biblioteca (${newGameOrBatch.platform}).`
      );
    }
  };

  const handleUpdateGame = async (id: string, updates: Partial<GameEntry>) => {
    const { game, games: nextGames } = await updateGameState(id, updates);
    setGames(nextGames);
    showToast(`Cambios guardados en "${game?.title || 'el juego'}".`);
  };

  const handleDeleteGame = async (id: string) => {
    const nextGames = await deleteGameState(id);
    setGames(nextGames);
    showToast('Juego eliminado de tu colección.');
  };

  const existingIgdbIds = useMemo(
    () => new Set(games.map((g) => g.igdbId).filter(Boolean) as number[]),
    [games]
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-xl border-b border-slate-800/80 px-3 sm:px-6 py-3">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          {/* Brand */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-500 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0">
              <Gamepad2 className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  Backlog <span className="text-indigo-400">Completionist</span>
                </h1>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Gestor de Bibliotecas de Juegos y Backlog
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                onClick={handleInstallPwa}
                className="px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition"
                title="Instalar como aplicación en este dispositivo"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Instalar App</span>
              </button>
            )}
            <button
              onClick={() => setBackupModalOpen(true)}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
              title="Exportar o importar respaldo (Google Drive / Sincronización)"
            >
              <Cloud className="w-4 h-4 text-sky-400" />
              <span className="hidden xs:inline sm:inline">Respaldo</span>
            </button>
            <button
              onClick={() => setAddModalOpen(true)}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-indigo-950/60 transition"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Registrar Juego</span>
              <span className="sm:hidden">Añadir</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 sm:max-w-md bg-slate-900 border border-indigo-500/60 text-slate-100 px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3">
          <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />
          <span className="text-xs font-medium">{toast}</span>
        </div>
      )}

      {/* Main Layout */}
      <div className="max-w-[1600px] w-full mx-auto flex-1 flex flex-col lg:flex-row gap-4 lg:gap-6 p-3 sm:p-6">
        {/* Mobile Quick Filter Bar */}
        <div className="lg:hidden space-y-2.5">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 transition ${
                mobileFiltersOpen
                  ? 'bg-indigo-600 border-indigo-400 text-white'
                  : 'bg-slate-900 border-slate-800 text-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Consolas
            </button>
            {[
              { id: 'all' as StatusFilter, label: `Todos (${statusCounts.all})` },
              { id: 'completed' as StatusFilter, label: `Terminados (${statusCounts.completed})` },
              { id: 'playing' as StatusFilter, label: `Jugando (${statusCounts.playing})` },
              { id: 'backlog' as StatusFilter, label: `Pendientes (${statusCounts.backlog})` },
              { id: 'wishlist' as StatusFilter, label: `Deseados (${statusCounts.wishlist})` },
              { id: 'dropped' as StatusFilter, label: `Abandonados (${statusCounts.dropped})` }
            ].map((pill) => (
              <button
                key={pill.id}
                onClick={() => setStatusFilter(pill.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold shrink-0 transition ${
                  statusFilter === pill.id
                    ? 'bg-indigo-600 border-indigo-400 text-white'
                    : 'bg-slate-900/80 border-slate-800 text-slate-300'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Left Sidebar: Statuses & Platform Filters */}
        <aside className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:block w-full lg:w-72 shrink-0 space-y-6`}>
          {/* Status Navigation Card */}
          <div className="bg-slate-900/70 border border-slate-800/90 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between px-2 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Estados de Juego
              </span>
              {platformFilter !== 'all' && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold">
                  En {platformFilter}
                </span>
              )}
            </div>

            <button
              onClick={() => setStatusFilter('all')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                statusFilter === 'all'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers className="w-4 h-4" />
                Todos los Juegos
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-black/25">
                {statusCounts.all}
              </span>
            </button>

            {/* 1) Terminados */}
            <div className="space-y-1 pt-1">
              <button
                onClick={() => setStatusFilter('completed')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                  statusFilter === 'completed'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  1) Terminados (Total)
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-black/25">
                  {statusCounts.completed}
                </span>
              </button>

              <div className="pl-5 space-y-1">
                <button
                  onClick={() => setStatusFilter('completed_100')}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                    statusFilter === 'completed_100'
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-500/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    Terminado (100%)
                  </span>
                  <span>{statusCounts.completed_100}</span>
                </button>

                <button
                  onClick={() => setStatusFilter('completed_partial')}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                    statusFilter === 'completed_partial'
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-500/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    Terminado (Historia)
                  </span>
                  <span>{statusCounts.completed_partial}</span>
                </button>
              </div>
            </div>

            {/* 2) Jugando */}
            <button
              onClick={() => setStatusFilter('playing')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                statusFilter === 'playing'
                  ? 'bg-indigo-600 text-white shadow-md'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Gamepad2 className="w-4 h-4 text-indigo-400" />
                2) Jugando
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-black/25">
                {statusCounts.playing}
              </span>
            </button>

            {/* 3) Pendientes por jugar */}
            <button
              onClick={() => setStatusFilter('backlog')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                statusFilter === 'backlog'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-sky-400" />
                3) Pendientes por jugar
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-black/25">
                {statusCounts.backlog}
              </span>
            </button>

            {/* 4) Lista de deseados */}
            <button
              onClick={() => setStatusFilter('wishlist')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                statusFilter === 'wishlist'
                  ? 'bg-pink-600 text-white shadow-md'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Heart className="w-4 h-4 text-pink-400" />
                4) Lista de deseados
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-black/25">
                {statusCounts.wishlist}
              </span>
            </button>

            {/* 5) Abandonados */}
            <button
              onClick={() => setStatusFilter('dropped')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                statusFilter === 'dropped'
                  ? 'bg-rose-600 text-white shadow-md'
                  : 'text-slate-300 hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <XCircle className="w-4 h-4 text-rose-400" />
                5) Abandonados
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-black/25">
                {statusCounts.dropped}
              </span>
            </button>
          </div>

          {/* Platform Filters Card */}
          <div className="bg-slate-900/70 border border-slate-800/90 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-indigo-400" />
                Filtro por Plataforma
              </span>
              {platformFilter !== 'all' && (
                <button
                  onClick={() => setPlatformFilter('all')}
                  className="text-[11px] text-indigo-400 hover:underline"
                >
                  Ver todas
                </button>
              )}
            </div>

            <div className="space-y-1 pt-1">
              <button
                onClick={() => setPlatformFilter('all')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                  platformFilter === 'all'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                }`}
              >
                <span>Todas las Plataformas</span>
                <span className="text-[11px]">
                  {games.filter((g) => matchesStatusFilter(g, statusFilter)).length}
                </span>
              </button>

              {platformSummary.map((item) => (
                <button
                  key={item.platform}
                  onClick={() => setPlatformFilter(item.platform)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition ${
                    platformFilter === item.platform
                      ? 'bg-indigo-600/25 text-indigo-200 border border-indigo-500/40'
                      : 'text-slate-300 hover:bg-slate-800/60'
                  }`}
                >
                  <span className="truncate">{item.platform}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 text-[11px]">
                      {item.matchingStatus}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Main Content */}
        <main className="flex-1 min-w-0 space-y-5">
          {/* Search, Sort & View Controls Bar */}
          <div className="bg-slate-900/70 border border-slate-800/90 rounded-2xl p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar por título, saga, estudio o género (ej: Pokemon / Pokémon, Zelda)..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-9 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  title="Limpiar búsqueda"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter & Sort Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Platform Filter Select */}
              <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
                <Filter className="w-3.5 h-3.5 text-indigo-400" />
                <span className="text-[11px] text-slate-400 font-medium">Plataforma:</span>
                <select
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                >
                  <option value="all" className="bg-slate-900">
                    Todas ({games.filter((g) => matchesStatusFilter(g, statusFilter)).length})
                  </option>
                  {platformSummary.map((p) => (
                    <option key={p.platform} value={p.platform} className="bg-slate-900">
                      {p.platform} ({p.matchingStatus})
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter Select */}
              <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-[11px] text-slate-400 font-medium">Estado:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                >
                  <option value="all" className="bg-slate-900">
                    Todos ({statusCounts.all})
                  </option>
                  <option value="completed" className="bg-slate-900">
                    1) Terminados ({statusCounts.completed})
                  </option>
                  <option value="completed_100" className="bg-slate-900">
                    ↳ Terminado (100%) ({statusCounts.completed_100})
                  </option>
                  <option value="completed_partial" className="bg-slate-900">
                    ↳ Terminado (Historia) ({statusCounts.completed_partial})
                  </option>
                  <option value="playing" className="bg-slate-900">
                    2) Jugando ({statusCounts.playing})
                  </option>
                  <option value="backlog" className="bg-slate-900">
                    3) Pendientes por jugar ({statusCounts.backlog})
                  </option>
                  <option value="wishlist" className="bg-slate-900">
                    4) Lista de deseados ({statusCounts.wishlist})
                  </option>
                  <option value="dropped" className="bg-slate-900">
                    5) Abandonados ({statusCounts.dropped})
                  </option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
                <ArrowUpDown className="w-3.5 h-3.5 text-indigo-400" />
                <span className="text-[11px] text-slate-400 font-medium">Ordenar por:</span>
                <select
                  value={sortField}
                  onChange={(e) => setSortField(e.target.value as SortField)}
                  className="bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                >
                  <option value="addedAt" className="bg-slate-900">
                    Fecha de registro
                  </option>
                  <option value="ttb_main" className="bg-slate-900">
                    Duración: 1) Historia Principal
                  </option>
                  <option value="ttb_extra" className="bg-slate-900">
                    Duración: 2) Principal + Extras
                  </option>
                  <option value="ttb_completionist" className="bg-slate-900">
                    Duración: 3) Complecionista (100%)
                  </option>
                  <option value="igdbRating" className="bg-slate-900">
                    Calificación Global
                  </option>
                  <option value="userRating" className="bg-slate-900">
                    Mi Calificación Personal
                  </option>
                  <option value="hoursPlayed" className="bg-slate-900">
                    Horas Jugadas
                  </option>
                  <option value="releaseYear" className="bg-slate-900">
                    Año de Lanzamiento
                  </option>
                  <option value="title" className="bg-slate-900">
                    Orden Alfabético (A-Z)
                  </option>
                </select>
              </div>

              <button
                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 transition"
                title="Invertir orden Ascendente / Descendente"
              >
                {sortOrder === 'asc' ? '↑ Ascendente' : '↓ Descendente'}
              </button>

              {/* View Mode Switcher */}
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-lg transition ${
                    viewMode === 'grid'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Vista de Pósters"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-lg transition ${
                    viewMode === 'table'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Vista Comparativa de Duración (Tabla)"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Game Collection Grid or Table */}
          {loading ? (
            <div className="py-20 text-center text-slate-400 text-sm">
              Cargando tu biblioteca de videojuegos...
            </div>
          ) : filteredGames.length === 0 ? (
            <div className="bg-slate-900/50 border border-slate-800/80 rounded-3xl p-12 text-center space-y-4">
              <Gamepad2 className="w-12 h-12 text-slate-600 mx-auto" />
              <div>
                <h3 className="text-base font-bold text-slate-200">
                  No se encontraron videojuegos con los filtros seleccionados
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Prueba cambiando el filtro de plataforma/estado o registra un nuevo juego.
                </p>
              </div>
              <div className="flex justify-center gap-3">
                <button
                  onClick={() => {
                    setStatusFilter('all');
                    setPlatformFilter('all');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                >
                  Limpiar Filtros
                </button>
                <button
                  onClick={() => setAddModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                >
                  + Registrar Juego
                </button>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
              {filteredGames.map((game) => (
                <GameCard
                  key={game.id}
                  game={game}
                  onSelect={(g) => setSelectedGame(g)}
                />
              ))}
            </div>
          ) : (
            /* Detailed Table View */
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-4">Videojuego</th>
                      <th className="py-3.5 px-3">Plataforma</th>
                      <th className="py-3.5 px-3">Estado</th>
                      <th className="py-3.5 px-3 text-center text-sky-400">1) Historia</th>
                      <th className="py-3.5 px-3 text-center text-indigo-400">2) +Extras</th>
                      <th className="py-3.5 px-3 text-center text-amber-400">3) 100%</th>
                      <th className="py-3.5 px-3 text-center">Horas Jugadas</th>
                      <th className="py-3.5 px-4 text-center">Nota</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs">
                    {filteredGames.map((game) => {
                      const showHours =
                        game.status === 'completed' ||
                        game.status === 'playing' ||
                        game.status === 'dropped';
                      return (
                        <tr
                          key={game.id}
                          onClick={() => setSelectedGame(game)}
                          className="hover:bg-slate-800/50 cursor-pointer transition"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              {game.coverUrl ? (
                                <img
                                  src={game.coverUrl}
                                  alt={game.title}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-14 object-cover rounded-lg border border-slate-700 shrink-0 bg-slate-900"
                                />
                              ) : (
                                <div className="w-10 h-14 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
                                  <Gamepad2 className="w-5 h-5 text-indigo-400/40" />
                                </div>
                              )}
                              <div>
                                <div className="font-bold text-slate-100">{game.title}</div>
                                <div className="text-[11px] text-slate-400">
                                  {game.developer} • {game.releaseYear}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 font-bold text-slate-200">
                              {game.platform}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            {game.status === 'completed' && game.completionType === '100%' && (
                              <span className="text-amber-400 font-bold">Terminado (100%)</span>
                            )}
                            {game.status === 'completed' && game.completionType !== '100%' && (
                              <span className="text-emerald-400 font-bold">Terminado (Historia)</span>
                            )}
                            {game.status === 'playing' && (
                              <span className="text-indigo-400 font-bold">Jugando</span>
                            )}
                            {game.status === 'backlog' && (
                              <span className="text-sky-400 font-bold">Pendiente</span>
                            )}
                            {game.status === 'wishlist' && (
                              <span className="text-pink-400 font-bold">Lista de deseados</span>
                            )}
                            {game.status === 'dropped' && (
                              <span className="text-rose-400 font-bold">Abandonado</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-sky-400">
                            {game.timeToBeat.main}h
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-indigo-400">
                            {game.timeToBeat.mainExtra}h
                          </td>
                          <td className="py-3 px-3 text-center font-bold text-amber-400">
                            {game.timeToBeat.completionist}h
                          </td>
                          <td className="py-3 px-3 text-center font-semibold text-slate-200">
                            {showHours ? `${game.hoursPlayed}h` : '—'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {(() => {
                              const hasUserScore =
                                game.userRating !== null &&
                                game.userRating !== undefined &&
                                Number(game.userRating) > 0;
                              return (
                                <span
                                  title={
                                    hasUserScore
                                      ? 'Tu calificación personal'
                                      : 'Calificación del catálogo'
                                  }
                                  className={`inline-flex items-center gap-1 font-bold ${
                                    hasUserScore ? 'text-emerald-400' : 'text-amber-400'
                                  }`}
                                >
                                  <Star
                                    className={`w-3.5 h-3.5 ${
                                      hasUserScore
                                        ? 'fill-emerald-400 text-emerald-400'
                                        : 'fill-amber-400 text-amber-400'
                                    }`}
                                  />
                                  {formatRatingFraction(
                                    hasUserScore ? game.userRating : game.igdbRating
                                  )}
                                </span>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <GameDetailModal
        game={selectedGame}
        onClose={() => setSelectedGame(null)}
        onSave={handleUpdateGame}
        onDelete={handleDeleteGame}
      />

      <AddGameModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onAddGame={handleAddGame}
        existingIgdbIds={existingIgdbIds}
      />

      <BackupSyncModal
        isOpen={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        games={games}
        storageMode={storageMode}
        onGamesReplaced={(nextGames, toastMsg) => {
          setGames(nextGames);
          showToast(toastMsg);
        }}
        canInstallPwa={Boolean(installPrompt)}
        onInstallPwa={handleInstallPwa}
      />
    </div>
  );
}

export default App;
