# 🎮 GameVault & LaunchBox — Gestión de Videojuegos, IGDB & Launcher

Plataforma web local todo-en-uno para registrar tu colección de videojuegos, consultar duraciones (**Time-To-Beat**) conectada a **Internet Game Database (IGDB API v4)** y lanzar tus juegos de **PC (.exe)**, **Steam** y **Emuladores + ROMs** al estilo **LaunchBox / Playnite**.

---

## ✨ Características Principales

### 1. Registro de Videojuegos en 4 Estados (con distinción 100% vs Parcial)
- **1) Terminados**:
  - 🏆 **Terminado 100% (Complecionista / Platino)**
  - ✅ **Terminado Parcial (Historia Principal completada)**
- **2) Jugando** (en progreso activo)
- **3) Pendientes por jugar** (Backlog)
- **4) Abandonados** (con notas o motivo de pausa)

### 2. Integración con Internet Game Database (IGDB API v4) + Duración (Time-To-Beat)
- Consulta en vivo los endpoints oficiales `https://api.igdb.com/v4/games` y `https://api.igdb.com/v4/game_time_to_beats` mediante credenciales de Twitch Developer (`Client ID` y `Client Secret`).
- Incluye un **Catálogo IGDB Precargado** de más de 35 juegos icónicos para que puedas probar y usar todas las funciones de inmediato sin necesidad de configurar llaves.
- Muestra para cada juego y para el total filtrado en pantalla los **3 tiempos de duración**:
  1. **Historia Principal** (`main`)
  2. **Principal + Extras** (`mainExtra`)
  3. **Complecionista (100%)** (`completionist`)

### 3. Filtros por Plataforma y Ordenamiento Multi-Criterio
- **Filtro por Plataforma con contadores de pendientes**:
  - Incluye consulta rápida para ver, por ejemplo, **cuántos juegos de PS5 tienes pendientes por jugar** y cuántas horas exactas te tomaría terminarlos en modo Historia, Principal + Extras o Complecionista.
- **Ordenamiento Ascendente / Descendente por**:
  - Duración: **1) Historia Principal**, **2) Principal + Extras**, **3) Complecionista (100%)**
  - **Calificación IGDB** y **Calificación Personal**
  - **Horas Jugadas**
  - **Año de Lanzamiento**, **Fecha de Registro** y **Orden Alfabético (A-Z)**
- **Dos Vistas**: Cuadrícula de Pósters estilo LaunchBox y Tabla Comparativa de Duración.

### 4. Launcher Estilo LaunchBox (Emuladores, ROMs, Steam y Ejecutables PC)
- **Gestor de Emuladores**: 12 perfiles preconfigurados (**PCSX2**, **Dolphin**, **Ryujinx**, **RPCS3**, **DuckStation**, **PPSSPP**, **RetroArch**, **Cemu**, **mGBA**, **Project64**, **Snes9x**, **Xenia**) con rutas `.exe` y plantillas de argumentos personalizables (`-fullscreen -batch "{rom}"`).
- **Escáner e Importador de Carpetas de ROMs**: Escanea cualquier carpeta de tu PC, limpia los nombres de archivo, vincula carátulas y tiempos de duración con IGDB y deja cada ROM lista para ejecutarse con su emulador.
- **Escáner Automático de Steam**: Detecta automáticamente los juegos instalados en tus librerías locales de Steam (`libraryfolders.vdf` y `appmanifest_*.acf`) y los lanza mediante `steam://rungameid/<id>`.
- **Vinculación de Ejecutables PC (`.exe`) + Explorador de Archivos Visual**: Navega por tus discos locales (`C:\`, `D:\`, etc.) directamente desde la interfaz sin escribir rutas a mano.
- **Seguimiento Automático del Tiempo Jugado**: Al lanzar un juego, inicia un cronómetro en tiempo real y suma automáticamente las horas jugadas al finalizar la sesión.

---

## 🚀 Cómo Iniciar

```bash
npm install
npm run dev
```

Luego abre en tu navegador: **http://localhost:3000**
