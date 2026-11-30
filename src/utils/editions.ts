import { DlcItem } from '../types';

export interface GameEditionOption {
  name: string;
  badge?: string;
  description?: string;
  includesAllDlcs?: boolean;
  includedDlcNames?: string[];
}

function normalizeTitleKey(title = ''): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Diccionario de ediciones conocidas por título de videojuego,
 * con los DLCs o expansiones oficiales que incluye cada una.
 */
export const KNOWN_EDITIONS_BY_TITLE: Record<string, GameEditionOption[]> = {
  'the witcher 3 wild hunt': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base sin expansiones incluidas',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Game of the Year Edition (GOTY)',
      badge: 'GOTY',
      description: 'Incluye Hearts of Stone y Blood and Wine',
      includesAllDlcs: true,
      includedDlcNames: ['Hearts of Stone', 'Blood and Wine']
    },
    {
      name: 'Complete Edition',
      badge: 'Completa',
      description: 'Incluye Hearts of Stone y Blood and Wine',
      includesAllDlcs: true,
      includedDlcNames: ['Hearts of Stone', 'Blood and Wine']
    }
  ],
  'elden ring': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base de las Tierras Intermedias',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Shadow of the Erdtree Edition',
      badge: 'Erdtree',
      description: 'Incluye la expansión Shadow of the Erdtree',
      includesAllDlcs: true,
      includedDlcNames: ['Shadow of the Erdtree']
    },
    {
      name: 'Deluxe Edition',
      badge: 'Deluxe',
      description: 'Edición Deluxe con expansión',
      includesAllDlcs: true,
      includedDlcNames: ['Shadow of the Erdtree']
    }
  ],
  'cyberpunk 2077': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en Night City',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Ultimate Edition',
      badge: 'Ultimate',
      description: 'Incluye la expansión de espionaje Phantom Liberty',
      includesAllDlcs: true,
      includedDlcNames: ['Phantom Liberty']
    }
  ],
  'bloodborne': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en Yharnam',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Game of the Year Edition',
      badge: 'GOTY',
      description: 'Incluye la expansión The Old Hunters',
      includesAllDlcs: true,
      includedDlcNames: ['The Old Hunters']
    },
    {
      name: 'Complete Edition',
      badge: 'Completa',
      description: 'Incluye la expansión The Old Hunters',
      includesAllDlcs: true,
      includedDlcNames: ['The Old Hunters']
    }
  ],
  'dark souls iii': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'The Fire Fades Edition (GOTY)',
      badge: 'GOTY',
      description: 'Incluye Ashes of Ariandel y The Ringed City',
      includesAllDlcs: true,
      includedDlcNames: ['Ashes of Ariandel', 'The Ringed City']
    },
    {
      name: 'Deluxe Edition',
      badge: 'Deluxe',
      description: 'Incluye Ashes of Ariandel y The Ringed City',
      includesAllDlcs: true,
      includedDlcNames: ['Ashes of Ariandel', 'The Ringed City']
    }
  ],
  'dark souls remastered': [
    {
      name: 'Edición Estándar / Remastered',
      badge: 'Remastered',
      description: 'Incluye la expansión Artorias of the Abyss',
      includesAllDlcs: true,
      includedDlcNames: ['Artorias of the Abyss']
    },
    {
      name: 'Prepare to Die Edition',
      badge: 'PtD',
      description: 'Incluye la expansión Artorias of the Abyss',
      includesAllDlcs: true,
      includedDlcNames: ['Artorias of the Abyss']
    }
  ],
  'dark souls': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Versión original de 2011',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Prepare to Die Edition',
      badge: 'PtD',
      description: 'Incluye la expansión Artorias of the Abyss',
      includesAllDlcs: true,
      includedDlcNames: ['Artorias of the Abyss']
    },
    {
      name: 'Dark Souls: Remastered',
      badge: 'Remastered',
      description: 'Incluye la expansión Artorias of the Abyss',
      includesAllDlcs: true,
      includedDlcNames: ['Artorias of the Abyss']
    }
  ],
  'dark souls ii': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base original',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Scholar of the First Sin',
      badge: 'Scholar',
      description: 'Incluye la trilogía Lost Crowns y mejoras gráficas',
      includesAllDlcs: true,
      includedDlcNames: ['Crown of the Sunken King', 'Crown of the Old Iron King', 'Crown of the Ivory King']
    }
  ],
  'resident evil 4 remake': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Campaña principal de Leon S. Kennedy',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Gold Edition',
      badge: 'Gold',
      description: 'Incluye la expansión de historia Separate Ways (Ada Wong)',
      includesAllDlcs: true,
      includedDlcNames: ['Separate Ways (Caminos Distintos)']
    },
    {
      name: 'Deluxe Edition',
      badge: 'Deluxe',
      description: 'Incluye DLCs cosméticos y armas',
      includesAllDlcs: false,
      includedDlcNames: []
    }
  ],
  'resident evil 4': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Campaña principal',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Gold Edition (Remake)',
      badge: 'Gold',
      description: 'Incluye Separate Ways',
      includesAllDlcs: true,
      includedDlcNames: ['Separate Ways (Caminos Distintos)']
    }
  ],
  'resident evil village': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Historia principal de Ethan Winters',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Gold Edition',
      badge: 'Gold',
      description: 'Incluye la expansión Sombras de Rose (Winters’ Expansion)',
      includesAllDlcs: true,
      includedDlcNames: ['Sombras de Rose (Winters’ Expansion)']
    }
  ],
  'ghost of tsushima': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base de Jin Sakai',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: "Director's Cut",
      badge: 'Dir. Cut',
      description: 'Incluye la expansión Isla Iki y mejoras de combate',
      includesAllDlcs: true,
      includedDlcNames: ['Expansión Isla Iki (Iki Island)']
    }
  ],
  'ghost of tsushima director s cut': [
    {
      name: "Director's Cut",
      badge: 'Dir. Cut',
      description: 'Incluye la expansión Isla Iki',
      includesAllDlcs: true,
      includedDlcNames: ['Expansión Isla Iki (Iki Island)']
    }
  ],
  'death stranding': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Viaje original de Sam Porter Bridges',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: "Director's Cut",
      badge: 'Dir. Cut',
      description: 'Incluye misiones de la Fábrica en Ruinas, circuito de carreras y nuevas armas',
      includesAllDlcs: true,
      includedDlcNames: ["Contenido Director's Cut (Fábrica en Ruinas)"]
    }
  ],
  'the last of us part i': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Incluye el prólogo Left Behind integrado',
      includesAllDlcs: true,
      includedDlcNames: ['Left Behind']
    },
    {
      name: 'Digital Deluxe Edition',
      badge: 'Deluxe',
      description: 'Incluye Left Behind y mejoras tempranas',
      includesAllDlcs: true,
      includedDlcNames: ['Left Behind']
    }
  ],
  'the last of us': [
    {
      name: 'Edición Estándar (PS3)',
      badge: 'Estándar',
      description: 'Juego base original',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Remastered (PS4) / Part I (PS5/PC)',
      badge: 'Remastered',
      description: 'Incluye la expansión precuela Left Behind',
      includesAllDlcs: true,
      includedDlcNames: ['Left Behind']
    },
    {
      name: 'Edición Juego del Año (GOTY)',
      badge: 'GOTY',
      description: 'Incluye Left Behind y mapas multijugador',
      includesAllDlcs: true,
      includedDlcNames: ['Left Behind']
    }
  ],
  'the last of us part ii remastered': [
    {
      name: 'Remastered (PS5/PC)',
      badge: 'Remastered',
      description: 'Incluye modo roguelike Sin Retorno y Niveles Perdidos',
      includesAllDlcs: true,
      includedDlcNames: ['Modo Sin Retorno (No Return)', 'Niveles Perdidos (Lost Levels)']
    },
    {
      name: 'Edición Estándar (PS4)',
      badge: 'Estándar',
      description: 'Versión original de PS4 sin modos roguelike',
      includesAllDlcs: false,
      includedDlcNames: []
    }
  ],
  'hollow knight': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en Hallownest',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Voidheart Edition (Consolas/PC)',
      badge: 'Voidheart',
      description: 'Incluye las expansiones The Grimm Troupe, Godmaster, Hidden Dreams y Lifeblood',
      includesAllDlcs: true,
      includedDlcNames: ['The Grimm Troupe', 'Godmaster']
    }
  ],
  'cuphead': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Aventura original de Cuphead y Mugman',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'The Delicious Last Course Edition',
      badge: 'DLC Pack',
      description: 'Incluye el DLC The Delicious Last Course con Ms. Chalice',
      includesAllDlcs: true,
      includedDlcNames: ['The Delicious Last Course']
    }
  ],
  'monster hunter world': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Nuevo Mundo y rango bajo/alto',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Iceborne Master Edition',
      badge: 'Master Ed.',
      description: 'Incluye la masiva expansión Iceborne y Rango Maestro',
      includesAllDlcs: true,
      includedDlcNames: ['Iceborne']
    }
  ],
  'monster hunter rise': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en Aldea Kamura',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Sunbreak Edition',
      badge: 'Sunbreak',
      description: 'Incluye la gran expansión Sunbreak y Rango Maestro',
      includesAllDlcs: true,
      includedDlcNames: ['Sunbreak']
    }
  ],
  'outer wilds': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Bucle temporal de 22 minutos',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Archaeologist Edition',
      badge: 'Archaeologist',
      description: 'Incluye la misteriosa expansión Echoes of the Eye',
      includesAllDlcs: true,
      includedDlcNames: ['Echoes of the Eye']
    }
  ],
  'alan wake 2': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Historia de Saga Anderson y Alan Wake',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Deluxe Edition',
      badge: 'Deluxe',
      description: 'Incluye las expansiones Night Springs y The Lake House',
      includesAllDlcs: true,
      includedDlcNames: ['Night Springs', 'The Lake House']
    }
  ],
  'control': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en La Casa Inmemorial',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Ultimate Edition',
      badge: 'Ultimate',
      description: 'Incluye las expansiones The Foundation y AWE (crossover Alan Wake)',
      includesAllDlcs: true,
      includedDlcNames: ['The Foundation', 'AWE']
    }
  ],
  'doom eternal': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Campaña principal del Slayer',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Deluxe Edition (Pase Año 1)',
      badge: 'Deluxe',
      description: 'Incluye The Ancient Gods Parte 1 y Parte 2',
      includesAllDlcs: true,
      includedDlcNames: ['The Ancient Gods - Parte 1', 'The Ancient Gods - Parte 2']
    }
  ],
  'the elder scrolls v skyrim': [
    {
      name: 'Edición Estándar (Original)',
      badge: 'Original',
      description: 'Versión original de 2011',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Special / Anniversary / Legendary Edition',
      badge: 'GOTY / SE',
      description: 'Incluye Dawnguard, Hearthfire y Dragonborn',
      includesAllDlcs: true,
      includedDlcNames: ['Dawnguard', 'Hearthfire', 'Dragonborn']
    }
  ],
  'skyrim': [
    {
      name: 'Edición Estándar (Original)',
      badge: 'Original',
      description: 'Versión original de 2011',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Special / Anniversary Edition',
      badge: 'GOTY / SE',
      description: 'Incluye Dawnguard, Hearthfire y Dragonborn',
      includesAllDlcs: true,
      includedDlcNames: ['Dawnguard', 'Hearthfire', 'Dragonborn']
    }
  ],
  'fallout 4': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en la Commonwealth',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Game of the Year Edition (GOTY)',
      badge: 'GOTY',
      description: 'Incluye Automatron, Far Harbor, Nuka-World y talleres',
      includesAllDlcs: true,
      includedDlcNames: ['Automatron', 'Far Harbor', 'Nuka-World']
    }
  ],
  'fallout new vegas': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en Mojave',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Ultimate Edition',
      badge: 'Ultimate',
      description: 'Incluye Dead Money, Honest Hearts, Old World Blues y Lonesome Road',
      includesAllDlcs: true,
      includedDlcNames: ['Dead Money', 'Honest Hearts', 'Old World Blues', 'Lonesome Road']
    }
  ],
  'horizon zero dawn': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Complete Edition / Remastered',
      badge: 'Completa',
      description: 'Incluye la expansión The Frozen Wilds',
      includesAllDlcs: true,
      includedDlcNames: ['The Frozen Wilds']
    }
  ],
  'horizon forbidden west': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en el Oeste Prohibido',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Complete Edition',
      badge: 'Completa',
      description: 'Incluye la expansión Burning Shores',
      includesAllDlcs: true,
      includedDlcNames: ['Burning Shores']
    }
  ],
  'marvel s spider man': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Game of the Year Edition / Remastered',
      badge: 'GOTY',
      description: 'Incluye los 3 capítulos de La Ciudad que Nunca Duerme',
      includesAllDlcs: true,
      includedDlcNames: ['La Ciudad que Nunca Duerme']
    }
  ],
  'spider man': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Game of the Year Edition / Remastered',
      badge: 'GOTY',
      description: 'Incluye La Ciudad que Nunca Duerme',
      includesAllDlcs: true,
      includedDlcNames: ['La Ciudad que Nunca Duerme']
    }
  ],
  'god of war ragnarok': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Aventura principal por los 9 reinos',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición Completa (con Valhalla)',
      badge: 'Valhalla',
      description: 'Incluye el modo roguelike de historia gratuito Valhalla',
      includesAllDlcs: true,
      includedDlcNames: ['Valhalla']
    }
  ],
  'astro bot': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base de lanzamiento',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición Completa (con DLCs gratuitos)',
      badge: 'Completa',
      description: 'Incluye Niveles Speedrun, bots especiales y Maravilla Invernal',
      includesAllDlcs: true,
      includedDlcNames: ['Niveles Speedrun & Bots Especiales', 'Maravilla Invernal (Winter Wonder)']
    }
  ],
  'forza horizon 5': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base en México',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Premium Edition',
      badge: 'Premium',
      description: 'Incluye las expansiones Hot Wheels y Rally Adventure',
      includesAllDlcs: true,
      includedDlcNames: ['Hot Wheels', 'Rally Adventure']
    }
  ],
  'halo the master chief collection': [
    {
      name: 'Edición Base',
      badge: 'Base',
      description: 'Halo CE, Halo 2, Halo 3 y Halo 4',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Colección Completa',
      badge: 'Completa',
      description: 'Incluye además Halo: Reach y Halo 3: ODST',
      includesAllDlcs: true,
      includedDlcNames: ['Halo: Reach', 'Halo 3: ODST']
    }
  ],
  'pokemon scarlet': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Aventura base en Paldea',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición + El Tesoro Oculto del Área Cero',
      badge: 'Con DLC',
      description: 'Incluye La Máscara Turquesa y El Disco Índigo',
      includesAllDlcs: true,
      includedDlcNames: ['El Tesoro Oculto del Área Cero']
    }
  ],
  'pokemon violet': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Aventura base en Paldea',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición + El Tesoro Oculto del Área Cero',
      badge: 'Con DLC',
      description: 'Incluye La Máscara Turquesa y El Disco Índigo',
      includesAllDlcs: true,
      includedDlcNames: ['El Tesoro Oculto del Área Cero']
    }
  ],
  'pokemon sword': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Aventura base en Galar',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición + Pase de Expansión',
      badge: 'Con DLC',
      description: 'Incluye La Isla de la Armadura y Las Nieves de la Corona',
      includesAllDlcs: true,
      includedDlcNames: ['La Isla de la Armadura', 'Las Nieves de la Corona']
    }
  ],
  'pokemon shield': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Aventura base en Galar',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición + Pase de Expansión',
      badge: 'Con DLC',
      description: 'Incluye La Isla de la Armadura y Las Nieves de la Corona',
      includesAllDlcs: true,
      includedDlcNames: ['La Isla de la Armadura', 'Las Nieves de la Corona']
    }
  ],
  'xenoblade chronicles 2': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición + Torna ~ The Golden Country',
      badge: 'Pase',
      description: 'Incluye la precuela Torna ~ The Golden Country',
      includesAllDlcs: true,
      includedDlcNames: ['Torna ~ The Golden Country']
    }
  ],
  'xenoblade chronicles 3': [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Juego base',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición + Future Redeemed',
      badge: 'Pase',
      description: 'Incluye la historia de epílogo Future Redeemed',
      includesAllDlcs: true,
      includedDlcNames: ['Future Redeemed']
    }
  ]
};

/**
 * Obtiene la lista de ediciones disponibles o recomendadas para un videojuego.
 * Si el juego tiene DLCs, genera de forma inteligente las opciones de juego base vs ediciones completas/GOTY.
 */
export function getAvailableEditionsForGame(
  title: string = '',
  dlcs: DlcItem[] = []
): GameEditionOption[] {
  const norm = normalizeTitleKey(title);

  // 1. Coincidencia exacta o parcial en diccionario de títulos conocidos
  if (KNOWN_EDITIONS_BY_TITLE[norm]) {
    return KNOWN_EDITIONS_BY_TITLE[norm];
  }
  for (const [key, editions] of Object.entries(KNOWN_EDITIONS_BY_TITLE)) {
    if (norm.includes(key) || key.includes(norm)) {
      return editions;
    }
  }

  // 2. Si el juego tiene DLCs registrados en su lista
  const hasDlcs = Array.isArray(dlcs) && dlcs.length > 0;
  if (hasDlcs) {
    const dlcNames = dlcs.map((d) => d.name);
    return [
      {
        name: 'Edición Estándar',
        badge: 'Estándar',
        description: 'Juego base sin expansiones (DLCs pendientes)',
        includesAllDlcs: false,
        includedDlcNames: []
      },
      {
        name: 'Edición Completa / GOTY',
        badge: 'GOTY / Completa',
        description: `Incluye todos los DLCs (${dlcNames.join(', ')})`,
        includesAllDlcs: true,
        includedDlcNames: dlcNames
      },
      {
        name: 'Edición Deluxe / Especial',
        badge: 'Deluxe',
        description: 'Edición especial con expansiones',
        includesAllDlcs: true,
        includedDlcNames: dlcNames
      }
    ];
  }

  // 3. Juego sin DLCs conocidos
  return [
    {
      name: 'Edición Estándar',
      badge: 'Estándar',
      description: 'Versión base de lanzamiento',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición Deluxe',
      badge: 'Deluxe',
      description: 'Versión con extras digitales y cosméticos',
      includesAllDlcs: false,
      includedDlcNames: []
    },
    {
      name: 'Edición Coleccionista',
      badge: 'Coleccionista',
      description: 'Versión coleccionista física o digital',
      includesAllDlcs: false,
      includedDlcNames: []
    }
  ];
}

/**
 * Determina si una edición dada incluye un DLC específico por nombre o si incluye todos los DLCs.
 */
export function doesEditionIncludeDlc(
  editionName: string = '',
  dlcName: string = '',
  gameTitle: string = ''
): boolean {
  if (!editionName) return false;
  const normEdition = editionName.toLowerCase().trim();
  const normDlc = dlcName.toLowerCase().trim();

  // Si es explícitamente edición estándar, no incluye DLCs
  if (
    normEdition === 'edicion estandar' ||
    normEdition === 'edición estándar' ||
    normEdition === 'standard edition' ||
    normEdition === 'standard' ||
    normEdition === 'base'
  ) {
    return false;
  }

  // Comprobar con la lista conocida del juego si existe
  const available = getAvailableEditionsForGame(gameTitle);
  const matchedOpt = available.find(
    (opt) => opt.name.toLowerCase() === normEdition || opt.badge?.toLowerCase() === normEdition
  );

  if (matchedOpt) {
    if (matchedOpt.includesAllDlcs) return true;
    if (
      Array.isArray(matchedOpt.includedDlcNames) &&
      matchedOpt.includedDlcNames.some((n) => {
        const lower = n.toLowerCase();
        return normDlc.includes(lower) || lower.includes(normDlc);
      })
    ) {
      return true;
    }
  }

  // Heurística para ediciones personalizadas o escritas por el usuario
  const fullEditionKeywords = [
    'goty',
    'game of the year',
    'juego del ano',
    'juego del año',
    'complete',
    'completa',
    'ultimate',
    'definitiva',
    'definitive',
    'gold',
    'royal',
    'director',
    'master',
    'all in one',
    'todo en uno',
    'season pass',
    'pase de expansion',
    'expansion pass'
  ];

  if (fullEditionKeywords.some((kw) => normEdition.includes(kw))) {
    return true;
  }

  // Comprobar si el nombre del DLC está directamente mencionado en el nombre de la edición
  if (normDlc.length >= 3 && normEdition.includes(normDlc)) {
    return true;
  }

  return false;
}

/**
 * Aplica la versión/edición seleccionada sobre la lista de DLCs del juego.
 * Marca como jugados/completados (`completed: true`) aquellos DLCs incluidos en la versión,
 * o los desmarca si se selecciona la edición estándar.
 */
export function applyEditionToDlcs(
  editionName: string = '',
  currentDlcs: DlcItem[] = [],
  gameTitle: string = ''
): DlcItem[] {
  if (!Array.isArray(currentDlcs) || currentDlcs.length === 0) {
    return [];
  }

  const normEdition = editionName.toLowerCase().trim();
  const isStandard =
    normEdition === 'edicion estandar' ||
    normEdition === 'edición estándar' ||
    normEdition === 'standard edition' ||
    normEdition === 'standard' ||
    normEdition === 'base';

  return currentDlcs.map((dlc) => {
    const included = doesEditionIncludeDlc(editionName, dlc.name, gameTitle);
    if (included) {
      return { ...dlc, completed: true };
    }
    if (isStandard) {
      return { ...dlc, completed: false };
    }
    return { ...dlc };
  });
}
