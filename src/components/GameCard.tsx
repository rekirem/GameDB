import React, { useState } from 'react';
import {
  Trophy,
  CheckCircle2,
  Gamepad2,
  Clock,
  XCircle,
  Heart,
  Star,
  Puzzle
} from 'lucide-react';
import { GameEntry } from '../types';

interface GameCardProps {
  game: GameEntry;
  onSelect: (game: GameEntry) => void;
}

export function formatRatingFraction(val: number | null | undefined): string {
  const num = Number(val);
  if (!num || num <= 0) return '8.5/10';
  const normalized = num > 10 ? Math.round((num / 10) * 10) / 10 : Math.round(num * 10) / 10;
  return `${normalized}/10`;
}

export const GameCard: React.FC<GameCardProps> = ({ game, onSelect }) => {
  const [imgError, setImgError] = useState<boolean>(false);

  const showHoursPlayed =
    game.status === 'completed' || game.status === 'playing' || game.status === 'dropped';

  const renderStatusBadge = () => {
    switch (game.status) {
      case 'completed':
        if (game.completionType === '100%') {
          return (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/95 text-slate-950 shadow-lg">
              <Trophy className="w-3.5 h-3.5 fill-slate-950" />
              Terminado (100%)
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/90 text-slate-950 shadow-lg">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Terminado (Historia)
          </span>
        );
      case 'playing':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-500/95 text-white shadow-lg">
            <Gamepad2 className="w-3.5 h-3.5" />
            Jugando
          </span>
        );
      case 'backlog':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/90 text-slate-950 shadow-lg">
            <Clock className="w-3.5 h-3.5" />
            Pendiente
          </span>
        );
      case 'wishlist':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-pink-500/95 text-white shadow-lg">
            <Heart className="w-3.5 h-3.5 fill-white" />
            Lista de deseados
          </span>
        );
      case 'dropped':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/90 text-white shadow-lg">
            <XCircle className="w-3.5 h-3.5" />
            Abandonado
          </span>
        );
    }
  };

  const getPlatformColor = (platform: string) => {
    const p = platform.toLowerCase();
    if (
      p.includes('ps5') ||
      p.includes('ps4') ||
      p.includes('ps3') ||
      p.includes('ps2') ||
      p.includes('ps1') ||
      p.includes('psp') ||
      p.includes('vita')
    ) {
      return 'bg-blue-600/90 text-white border-blue-400/40';
    }
    if (
      p.includes('switch') ||
      p.includes('snes') ||
      p.includes('nes') ||
      p.includes('n64') ||
      p.includes('gamecube') ||
      p.includes('wii') ||
      p.includes('3ds') ||
      p.includes('ds') ||
      p.includes('gba') ||
      p.includes('game boy')
    ) {
      return 'bg-red-600/90 text-white border-red-400/40';
    }
    if (p.includes('xbox')) {
      return 'bg-emerald-600/90 text-white border-emerald-400/40';
    }
    if (p.includes('sega') || p.includes('genesis') || p.includes('saturn') || p.includes('dreamcast')) {
      return 'bg-cyan-600/90 text-white border-cyan-400/40';
    }
    return 'bg-slate-800/95 text-slate-100 border-slate-600/50';
  };

  const hasUserRating =
    game.userRating !== null && game.userRating !== undefined && Number(game.userRating) > 0;
  const displayRating = hasUserRating ? game.userRating : game.igdbRating;

  return (
    <div
      onClick={() => onSelect(game)}
      className="group relative bg-slate-900/90 border border-slate-800/90 hover:border-indigo-500/60 rounded-2xl overflow-hidden transition-all duration-300 cursor-pointer flex flex-col hover:shadow-2xl hover:shadow-indigo-950/30 hover:-translate-y-1"
    >
      {/* Cover Container */}
      <div className="relative aspect-[3/4] w-full bg-slate-950 overflow-hidden">
        {!imgError && Boolean(game.coverUrl) ? (
          <img
            src={game.coverUrl}
            alt={game.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800">
            <Gamepad2 className="w-12 h-12 text-indigo-400/40 mb-2.5" />
            <span className="text-sm font-extrabold text-slate-200 line-clamp-3 leading-snug">
              {game.title}
            </span>
            <span className="text-[11px] font-semibold text-slate-400 mt-1.5 px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700/60">
              {game.platform}
            </span>
          </div>
        )}

        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />

        {/* Top Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1.5">
          {renderStatusBadge()}
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-bold border backdrop-blur-md shadow ${getPlatformColor(
              game.platform
            )}`}
          >
            {game.platform}
          </span>
        </div>

        {/* Bottom Rating Pill (Always X/10: Green if user-rated, Yellow if API rating) */}
        <div
          title={
            hasUserRating
              ? `Tu calificación personal: ${formatRatingFraction(displayRating)}`
              : `Calificación del catálogo: ${formatRatingFraction(displayRating)}`
          }
          className={`absolute bottom-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/90 border text-xs font-bold backdrop-blur-md shadow ${
            hasUserRating
              ? 'border-emerald-500/60 text-emerald-400'
              : 'border-slate-700/80 text-amber-400'
          }`}
        >
          <Star
            className={`w-3.5 h-3.5 ${
              hasUserRating ? 'fill-emerald-400 text-emerald-400' : 'fill-amber-400 text-amber-400'
            }`}
          />
          <span>{formatRatingFraction(displayRating)}</span>
        </div>
      </div>

      {/* Card Content */}
      <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-0.5">
            <span className="truncate">{game.developer}</span>
            <span>{game.releaseYear}</span>
          </div>
          <h3 className="font-bold text-slate-100 text-sm leading-snug line-clamp-1 group-hover:text-indigo-300 transition">
            {game.title}
          </h3>
          {game.edition && game.edition !== 'Edición Estándar' && (
            <div className="mt-1">
              <span
                title={`Edición jugada: ${game.edition}`}
                className="inline-block px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-[10px] font-semibold text-purple-300 truncate max-w-full"
              >
                {game.edition}
              </span>
            </div>
          )}
        </div>

        {/* Time To Beat 3-Column Pill Grid */}
        <div className="grid grid-cols-3 gap-1.5 bg-slate-950/90 border border-slate-800/80 rounded-xl p-2 text-center">
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">Historia</span>
            <span className="text-xs font-bold text-sky-400">{game.timeToBeat.main}h</span>
          </div>
          <div className="flex flex-col border-x border-slate-800/80 px-1">
            <span className="text-[10px] text-slate-400 font-medium">+Extras</span>
            <span className="text-xs font-bold text-indigo-400">{game.timeToBeat.mainExtra}h</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-400 font-medium">100%</span>
            <span className="text-xs font-bold text-amber-400">
              {game.timeToBeat.completionist}h
            </span>
          </div>
        </div>

        {/* Hours Played & DLCs Status */}
        {(showHoursPlayed || (game.dlcs && game.dlcs.length > 0)) && (
          <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-slate-800/70">
            {showHoursPlayed ? (
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Horas jugadas:</span>
                <strong className="text-slate-100 font-bold">{game.hoursPlayed} h</strong>
              </div>
            ) : (
              <span />
            )}

            {game.dlcs && game.dlcs.length > 0 && (
              <span
                title={game.dlcs.map((d) => `${d.completed ? '✓' : '○'} ${d.name}`).join('\n')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  game.dlcs.some((d) => d.completed)
                    ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                    : 'bg-slate-800/80 border-slate-700/70 text-slate-400'
                }`}
              >
                <Puzzle className="w-3 h-3" />
                DLC {game.dlcs.filter((d) => d.completed).length}/{game.dlcs.length}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
