export type GameStatus = 'completed' | 'playing' | 'backlog' | 'wishlist' | 'dropped';
export type CompletionType = '100%' | 'partial' | null;

export interface TimeToBeat {
  main: number; // Historia principal (horas)
  mainExtra: number; // Principal + Extras (horas)
  completionist: number; // Complecionista 100% (horas)
}

export interface DlcItem {
  id: string;
  name: string;
  completed: boolean;
}

export interface GameEntry {
  id: string;
  igdbId?: number | null;
  title: string;
  coverUrl: string;
  releaseYear: number;
  igdbRating: number; // Escala 0-10 (ej. 9.5)
  platform: string;
  availablePlatforms: string[];
  edition?: string; // e.g. "Edición Estándar", "Game of the Year Edition", etc.
  genres: string[];
  developer: string;
  summary: string;
  status: GameStatus;
  completionType: CompletionType;
  userRating: number | null; // Escala 0-10 (ej. 9.5)
  hoursPlayed: number;
  timeToBeat: TimeToBeat;
  dlcs?: DlcItem[];
  notes: string;
  addedAt: string;
}

export interface IgdbSearchResult {
  igdbId: number;
  title: string;
  coverUrl: string;
  backdropUrl?: string;
  releaseYear: number;
  igdbRating: number; // Escala 0-10 (ej. 9.4)
  platforms: string[];
  edition?: string;
  genres: string[];
  developer: string;
  summary: string;
  timeToBeat: TimeToBeat;
  dlcs?: DlcItem[];
}

export type StatusFilter =
  | 'all'
  | 'completed'
  | 'completed_100'
  | 'completed_partial'
  | 'playing'
  | 'backlog'
  | 'wishlist'
  | 'dropped';

export type SortField =
  | 'addedAt'
  | 'title'
  | 'ttb_main'
  | 'ttb_extra'
  | 'ttb_completionist'
  | 'igdbRating'
  | 'userRating'
  | 'hoursPlayed'
  | 'releaseYear';

export const SUPPORTED_PLATFORMS: string[] = [
  'PC',
  'PS5',
  'PS4',
  'PS3',
  'PS2',
  'PS1',
  'PSP',
  'PS Vita',
  'Nintendo Switch 2',
  'Nintendo Switch',
  'Wii U',
  'Wii',
  'GameCube',
  'N64',
  'SNES',
  'NES',
  'Nintendo 3DS',
  'Nintendo DS',
  'GBA',
  'Game Boy / GBC',
  'Xbox Series X|S',
  'Xbox One',
  'Xbox 360',
  'Xbox',
  'Sega Genesis',
  'Sega Saturn',
  'Sega Dreamcast',
  'iOS',
  'Android'
];
