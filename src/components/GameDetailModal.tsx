import React, { useState, useEffect } from 'react';
import {
  X,
  Trophy,
  CheckCircle2,
  Gamepad2,
  Clock,
  XCircle,
  Heart,
  Trash2,
  Save,
  Star,
  Timer,
  Puzzle,
  Plus,
  CheckSquare,
  Square,
  Sparkles,
  Layers
} from 'lucide-react';
import { GameEntry, GameStatus, CompletionType, DlcItem, SUPPORTED_PLATFORMS } from '../types';
import { formatRatingFraction } from './GameCard';
import {
  getAvailableEditionsForGame,
  applyEditionToDlcs,
  doesEditionIncludeDlc
} from '../utils/editions';

interface GameDetailModalProps {
  game: GameEntry | null;
  onClose: () => void;
  onSave: (id: string, updates: Partial<GameEntry>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const ALL_PLATFORMS = SUPPORTED_PLATFORMS;

export const GameDetailModal: React.FC<GameDetailModalProps> = ({
  game,
  onClose,
  onSave,
  onDelete
}) => {
  const [status, setStatus] = useState<GameStatus>('backlog');
  const [completionType, setCompletionType] = useState<CompletionType>(null);
  const [platform, setPlatform] = useState<string>('PC');
  const [edition, setEdition] = useState<string>('Edición Estándar');
  const [isCustomEdition, setIsCustomEdition] = useState<boolean>(false);
  const [customEdition, setCustomEdition] = useState<string>('');
  const [editionNotice, setEditionNotice] = useState<string | null>(null);
  const [hoursPlayed, setHoursPlayed] = useState<string>('0');
  const [userRating, setUserRating] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [dlcs, setDlcs] = useState<DlcItem[]>([]);
  const [newDlcName, setNewDlcName] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (game) {
      setStatus(game.status);
      setCompletionType(game.completionType || (game.status === 'completed' ? 'partial' : null));
      setPlatform(game.platform);
      const currentDlcs = Array.isArray(game.dlcs) ? game.dlcs.map((d) => ({ ...d })) : [];
      setDlcs(currentDlcs);

      const availableEditions = getAvailableEditionsForGame(game.title, currentDlcs);
      const gameEdition = game.edition || 'Edición Estándar';
      const isKnown = availableEditions.some(
        (e) => e.name.toLowerCase() === gameEdition.toLowerCase()
      );

      if (isKnown) {
        setEdition(gameEdition);
        setIsCustomEdition(false);
        setCustomEdition('');
      } else if (gameEdition && gameEdition !== 'Edición Estándar') {
        setEdition('__custom__');
        setIsCustomEdition(true);
        setCustomEdition(gameEdition);
      } else {
        setEdition('Edición Estándar');
        setIsCustomEdition(false);
        setCustomEdition('');
      }

      setHoursPlayed(
        game.hoursPlayed !== undefined && game.hoursPlayed !== null
          ? String(game.hoursPlayed)
          : '0'
      );
      setUserRating(
        game.userRating !== null && game.userRating !== undefined ? String(game.userRating) : ''
      );
      setNotes(game.notes || '');
      setNewDlcName('');
      setEditionNotice(null);
    }
  }, [game]);

  if (!game) return null;

  const showHoursPlayed =
    status === 'completed' || status === 'playing' || status === 'dropped';

  const handleStatusSelect = (nextStatus: GameStatus, nextComp: CompletionType = null) => {
    setStatus(nextStatus);
    setCompletionType(nextComp);
    if (nextStatus === 'backlog' || nextStatus === 'wishlist') {
      setHoursPlayed('0');
    }
  };

  const handleToggleDlc = (dlcId: string) => {
    setDlcs((prev) =>
      prev.map((d) => (d.id === dlcId ? { ...d, completed: !d.completed } : d))
    );
  };

  const handleAddDlc = () => {
    const clean = newDlcName.trim();
    if (!clean) return;
    setDlcs((prev) => [
      ...prev,
      {
        id: `dlc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: clean,
        completed: true
      }
    ]);
    setNewDlcName('');
  };

  const handleRemoveDlc = (dlcId: string) => {
    setDlcs((prev) => prev.filter((d) => d.id !== dlcId));
  };

  const handleEditionChange = (nextEditionName: string) => {
    if (nextEditionName === '__custom__') {
      setIsCustomEdition(true);
      return;
    }

    setIsCustomEdition(false);
    setEdition(nextEditionName);

    // Auto-mark or unmark DLCs based on the chosen version/edition!
    const updatedDlcs = applyEditionToDlcs(nextEditionName, dlcs, game.title);
    setDlcs(updatedDlcs);

    const newlyMarkedCount = updatedDlcs.filter((d) => d.completed).length;
    const isStd =
      nextEditionName.toLowerCase().includes('estándar') ||
      nextEditionName.toLowerCase().includes('standard');

    if (isStd) {
      setEditionNotice('Edición Estándar seleccionada: los DLCs se desmarcaron.');
    } else if (newlyMarkedCount > 0) {
      setEditionNotice(
        `¡${newlyMarkedCount} DLC${newlyMarkedCount > 1 ? 's' : ''} incluido${newlyMarkedCount > 1 ? 's' : ''} en esta versión marcado${newlyMarkedCount > 1 ? 's' : ''} automáticamente!`
      );
    }
    setTimeout(() => setEditionNotice(null), 4000);
  };

  const handleCustomEditionBlur = (customVal: string) => {
    const trimmed = customVal.trim();
    if (trimmed) {
      const updatedDlcs = applyEditionToDlcs(trimmed, dlcs, game.title);
      setDlcs(updatedDlcs);
      const newlyMarkedCount = updatedDlcs.filter((d) => d.completed).length;
      if (newlyMarkedCount > 0) {
        setEditionNotice(`¡DLCs incluidos marcados automáticamente según "${trimmed}"!`);
        setTimeout(() => setEditionNotice(null), 4000);
      }
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const finalEdition = isCustomEdition && customEdition.trim() ? customEdition.trim() : edition;
      const parsedHours = parseFloat(String(hoursPlayed || '0').replace(',', '.')) || 0;
      await onSave(game.id, {
        status,
        completionType: status === 'completed' ? completionType || 'partial' : null,
        platform,
        edition: finalEdition,
        hoursPlayed: showHoursPlayed ? parsedHours : 0,
        userRating: userRating === '' ? null : Number(userRating),
        dlcs,
        notes
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Banner Header */}
        <div className="relative bg-slate-950 p-5 sm:p-6 border-b border-slate-800 flex flex-col sm:flex-row gap-5 items-start sm:items-center justify-between">
          <div className="flex items-center gap-4">
            {game.coverUrl ? (
              <img
                src={game.coverUrl}
                alt={game.title}
                referrerPolicy="no-referrer"
                className="w-20 h-28 sm:w-24 sm:h-32 object-cover rounded-xl border border-slate-700 shadow-lg shrink-0"
              />
            ) : (
              <div className="w-20 h-28 sm:w-24 sm:h-32 rounded-xl bg-slate-900 border border-slate-700 flex flex-col items-center justify-center p-2 text-center shrink-0">
                <Gamepad2 className="w-8 h-8 text-indigo-400/40 mb-1" />
                <span className="text-[10px] text-slate-300 font-bold line-clamp-2 px-1">
                  {game.title}
                </span>
                <span className="text-[9px] text-slate-500 mt-0.5">{game.platform}</span>
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 text-xs font-bold">
                  {platform}
                </span>
                {(() => {
                  const effectiveEd =
                    isCustomEdition && customEdition.trim() ? customEdition.trim() : edition;
                  if (effectiveEd && effectiveEd !== 'Edición Estándar') {
                    return (
                      <span className="px-2.5 py-0.5 rounded-md bg-purple-500/20 border border-purple-500/40 text-purple-300 text-xs font-bold flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-purple-400" />
                        {effectiveEd}
                      </span>
                    );
                  }
                  return null;
                })()}
                <span className="text-xs text-slate-400">
                  {game.developer} • {game.releaseYear}
                </span>
                {(() => {
                  const hasUserScore = userRating !== '' && Number(userRating) > 0;
                  return (
                    <span
                      title={
                        hasUserScore ? 'Tu calificación personal' : 'Calificación del catálogo'
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${
                        hasUserScore
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          hasUserScore
                            ? 'fill-emerald-400 text-emerald-400'
                            : 'fill-amber-400 text-amber-400'
                        }`}
                      />
                      {formatRatingFraction(hasUserScore ? Number(userRating) : game.igdbRating)}
                    </span>
                  );
                })()}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">{game.title}</h2>
              <p className="text-xs text-slate-400 line-clamp-2 mt-1 max-w-xl">{game.summary}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition self-end sm:self-start shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Section 1: Estado del Juego */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
              1. Estado en tu Colección
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <button
                type="button"
                onClick={() => handleStatusSelect('completed', '100%')}
                className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                  status === 'completed' && completionType === '100%'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 ring-2 ring-amber-400/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Trophy className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold">Terminado (100%)</span>
                <span className="text-[10px] text-slate-400">Complecionista</span>
              </button>

              <button
                type="button"
                onClick={() => handleStatusSelect('completed', 'partial')}
                className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                  status === 'completed' && completionType !== '100%'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 ring-2 ring-emerald-400/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold">Terminado (Historia)</span>
                <span className="text-[10px] text-slate-400">Historia Principal</span>
              </button>

              <button
                type="button"
                onClick={() => handleStatusSelect('playing', null)}
                className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                  status === 'playing'
                    ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200 ring-2 ring-indigo-400/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Gamepad2 className="w-4 h-4 text-indigo-400" />
                <span className="text-xs font-bold">Jugando</span>
                <span className="text-[10px] text-slate-400">En progreso activo</span>
              </button>

              <button
                type="button"
                onClick={() => handleStatusSelect('backlog', null)}
                className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                  status === 'backlog'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200 ring-2 ring-sky-400/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Clock className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-bold">Pendiente</span>
                <span className="text-[10px] text-slate-400">En lista por jugar</span>
              </button>

              <button
                type="button"
                onClick={() => handleStatusSelect('wishlist', null)}
                className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                  status === 'wishlist'
                    ? 'bg-pink-500/20 border-pink-400 text-pink-200 ring-2 ring-pink-400/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Heart className="w-4 h-4 text-pink-400" />
                <span className="text-xs font-bold">Lista de deseados</span>
                <span className="text-[10px] text-slate-400">Por conseguir</span>
              </button>

              <button
                type="button"
                onClick={() => handleStatusSelect('dropped', null)}
                className={`p-3 rounded-xl border text-left transition flex flex-col gap-1 ${
                  status === 'dropped'
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200 ring-2 ring-rose-400/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <XCircle className="w-4 h-4 text-rose-400" />
                <span className="text-xs font-bold">Abandonado</span>
                <span className="text-[10px] text-slate-400">Pausado / Dejado</span>
              </button>
            </div>
          </div>

          {/* Section 2: Tiempo estimado en pasarse el juego (IGDB Time-To-Beat - Solo lectura) */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-indigo-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  2. Duración Estimada del Juego
                </h3>
              </div>
              {showHoursPlayed && (
                <span className="text-xs text-slate-400">
                  Tus horas jugadas: <strong className="text-emerald-400">{hoursPlayed} h</strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Historia Principal */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-300">1) Historia Principal</span>
                <span className="text-sm font-extrabold text-sky-400">
                  {game.timeToBeat.main} h
                </span>
              </div>

              {/* Principal + Extras */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-300">2) Principal + Extras</span>
                <span className="text-sm font-extrabold text-indigo-400">
                  {game.timeToBeat.mainExtra} h
                </span>
              </div>

              {/* Complecionista */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-300">3) Complecionista</span>
                <span className="text-sm font-extrabold text-amber-400">
                  {game.timeToBeat.completionist} h
                </span>
              </div>
            </div>
          </div>

          {/* Section 3: Versión Jugada, DLCs y Expansiones */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Puzzle className="w-4 h-4 text-purple-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  3. Versión Jugada y DLCs del Juego
                </h3>
              </div>
              {dlcs.length > 0 && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-purple-300">
                  {dlcs.filter((d) => d.completed).length} de {dlcs.length} jugados
                </span>
              )}
            </div>

            {/* Selector de Versión / Edición del Juego */}
            <div className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  ¿Qué versión o edición jugaste?
                  <span className="text-[11px] font-normal text-slate-400">
                    (Al elegir una edición completa/GOTY, sus expansiones se marcan automáticamente)
                  </span>
                </label>
                {editionNotice && (
                  <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full animate-pulse">
                    {editionNotice}
                  </span>
                )}
              </div>

              {/* Botones de versiones disponibles */}
              {(() => {
                const availableEditions = getAvailableEditionsForGame(game.title, dlcs);
                return (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {availableEditions.map((ed) => {
                        const isSelected = !isCustomEdition && edition === ed.name;
                        return (
                          <button
                            key={ed.name}
                            type="button"
                            onClick={() => handleEditionChange(ed.name)}
                            title={ed.description}
                            className={`px-3 py-1.5 rounded-xl text-xs transition flex items-center gap-1.5 border ${
                              isSelected
                                ? 'bg-purple-600/30 border-purple-400 text-purple-100 font-bold ring-2 ring-purple-500/30 shadow'
                                : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            {isSelected && <Sparkles className="w-3 h-3 text-purple-300" />}
                            <span>{ed.name}</span>
                            {ed.badge && (
                              <span
                                className={`text-[9px] px-1.5 py-0.2 rounded font-extrabold uppercase ${
                                  isSelected
                                    ? 'bg-purple-500/30 text-purple-200'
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
                        onClick={() => handleEditionChange('__custom__')}
                        className={`px-3 py-1.5 rounded-xl text-xs transition flex items-center gap-1.5 border ${
                          isCustomEdition
                            ? 'bg-purple-600/30 border-purple-400 text-purple-100 font-bold ring-2 ring-purple-500/30 shadow'
                            : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <Layers className="w-3 h-3" />
                        <span>Otra versión...</span>
                      </button>
                    </div>

                    {isCustomEdition && (
                      <div className="pt-1">
                        <input
                          type="text"
                          value={customEdition}
                          onChange={(e) => setCustomEdition(e.target.value)}
                          onBlur={(e) => handleCustomEditionBlur(e.target.value)}
                          placeholder="Escribe el nombre de la versión (ej: Deluxe Edition, Steelbook Edition, GOTY...)"
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                        />
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Listado de DLCs y Expansiones */}
            {dlcs.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {dlcs.map((dlc) => {
                  const effectiveEd = isCustomEdition ? customEdition : edition;
                  const isIncludedInVersion = doesEditionIncludeDlc(
                    effectiveEd,
                    dlc.name,
                    game.title
                  );

                  return (
                    <div
                      key={dlc.id}
                      onClick={() => handleToggleDlc(dlc.id)}
                      className={`group flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${
                        dlc.completed
                          ? 'bg-purple-500/15 border-purple-500/50 text-purple-100'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {dlc.completed ? (
                          <CheckSquare className="w-4 h-4 text-purple-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-500 group-hover:text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <span
                            className={`text-xs font-semibold truncate block ${
                              dlc.completed ? 'text-white' : 'text-slate-300'
                            }`}
                          >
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
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            dlc.completed
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {dlc.completed ? 'Jugado' : 'Pendiente'}
                        </span>
                        <button
                          type="button"
                          title="Quitar DLC de la lista"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveDlc(dlc.id);
                          }}
                          className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Este juego no tiene DLCs o expansiones registrados aún. Si jugaste o tiene algún DLC/expansión, puedes añadirlo aquí debajo como check interno.
              </p>
            )}

            {/* Añadir DLC / Expansión rápida */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newDlcName}
                onChange={(e) => setNewDlcName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDlc();
                  }
                }}
                placeholder="Añadir DLC o expansión (ej: Shadow of the Erdtree, Separate Ways...)"
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
              />
              <button
                type="button"
                onClick={handleAddDlc}
                disabled={!newDlcName.trim()}
                className="px-3.5 py-2 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 disabled:opacity-40 border border-purple-500/40 text-purple-200 text-xs font-bold flex items-center gap-1.5 transition shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Añadir DLC
              </button>
            </div>
          </div>

          {/* Section 4: Plataforma, Horas Jugadas (solo en Terminados/Jugando/Abandonados) y Nota Personal */}
          <div
            className={`grid grid-cols-1 gap-4 ${
              showHoursPlayed ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            <div>
              {(() => {
                const validGamePlatforms = (game.availablePlatforms || []).filter((p) =>
                  ALL_PLATFORMS.some((ap) => ap.toLowerCase() === p.toLowerCase())
                );
                const platformOptions =
                  validGamePlatforms.length > 0
                    ? Array.from(
                        new Set(
                          validGamePlatforms.includes(platform)
                            ? validGamePlatforms
                            : [platform, ...validGamePlatforms]
                        )
                      )
                    : ALL_PLATFORMS;

                return (
                  <>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Plataforma{' '}
                      <span className="text-[11px] font-normal text-slate-400">
                        ({platformOptions.length}{' '}
                        {platformOptions.length === 1 ? 'disponible' : 'disponibles'})
                      </span>
                    </label>
                    <select
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                    >
                      {platformOptions.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </>
                );
              })()}
            </div>

            {showHoursPlayed && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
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
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Mi Calificación (1-10)
              </label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="10"
                placeholder="Sin calificar"
                value={userRating}
                onChange={(e) => setUserRating(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Notas / Reseña */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Notas Personales / Reseña
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Escribe tus notas o comentarios sobre este juego..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={async () => {
              if (window.confirm(`¿Eliminar "${game.title}" de tu biblioteca?`)) {
                await onDelete(game.id);
                onClose();
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Trash2 className="w-4 h-4" />
            Eliminar
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-950/60 transition"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
