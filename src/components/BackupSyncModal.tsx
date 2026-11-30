import React, { useRef, useState } from 'react';
import {
  X,
  Download,
  Upload,
  Cloud,
  Smartphone,
  HardDrive,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sparkles
} from 'lucide-react';
import { GameEntry } from '../types';
import {
  StorageMode,
  exportGamesBackup,
  importGamesBackup,
  getStorageMeta,
  resetToInitialCollection
} from '../services/gameStorage';

interface BackupSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  games: GameEntry[];
  storageMode: StorageMode;
  onGamesReplaced: (nextGames: GameEntry[], toastMsg: string) => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export const BackupSyncModal: React.FC<BackupSyncModalProps> = ({
  isOpen,
  onClose,
  games,
  storageMode,
  onGamesReplaced,
  canInstallPwa,
  onInstallPwa
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importStrategy, setImportStrategy] = useState<'replace' | 'merge'>('replace');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  if (!isOpen) return null;

  const meta = getStorageMeta();

  const formatDate = (iso: string | null) => {
    if (!iso) return 'Aún sin respaldo';
    try {
      return new Date(iso).toLocaleString('es', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
    } catch {
      return iso;
    }
  };

  const handleExport = () => {
    setError(null);
    const fileName = exportGamesBackup(games);
    setSuccessMsg(`Respaldo descargado: ${fileName}. Puedes subirlo a tu Google Drive.`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccessMsg(null);
    setBusy(true);

    try {
      const text = await file.text();
      const result = await importGamesBackup(text, importStrategy, games);
      const msg =
        importStrategy === 'replace'
          ? `¡Colección actualizada! Se cargaron ${result.importedCount} juegos desde el respaldo.`
          : `¡Combinación lista! Se agregaron ${result.addedCount} juegos nuevos (total: ${result.games.length}).`;

      onGamesReplaced(result.games, msg);
      setSuccessMsg(msg);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo de respaldo.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReset = async () => {
    setBusy(true);
    setError(null);
    try {
      const initial = await resetToInitialCollection();
      onGamesReplaced(
        initial,
        `Colección restaurada a la copia inicial (${initial.length} juegos).`
      );
      setConfirmReset(false);
      setSuccessMsg(`Se restauraron ${initial.length} juegos de la copia inicial.`);
    } catch {
      setError('No se pudo cargar la copia inicial.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-700/80 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-950 px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Respaldo y Sincronización
              </h2>
              <p className="text-[11px] text-slate-400">
                Lleva tu colección entre PC y Smartphone usando Google Drive
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Status badge */}
          <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {storageMode === 'server' ? (
                <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Smartphone className="w-4 h-4 text-sky-400 shrink-0" />
              )}
              <div>
                <div className="text-xs font-bold text-slate-100">
                  {storageMode === 'server'
                    ? 'Modo Servidor Local (PC)'
                    : 'Modo App Web Autónoma (Guardado en este dispositivo)'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {games.length} juegos guardados • Último respaldo: {formatDate(meta.lastBackupAt)}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* 1. Export */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Download className="w-4 h-4 text-indigo-400" />
                  1. Exportar copia de seguridad (.json)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Descarga tu lista completa de juegos para guardarla en Google Drive y abrirla en otro dispositivo.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-indigo-950/50 transition"
            >
              <Download className="w-4 h-4" />
              Descargar respaldo ({games.length} juegos)
            </button>
          </div>

          {/* 2. Import */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-400" />
                2. Importar respaldo desde Google Drive / Archivo
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Selecciona tu archivo <code className="text-slate-200">.json</code> (o <code className="text-slate-200">db.json</code>) para sincronizar este dispositivo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportStrategy('replace')}
                className={`p-2.5 rounded-xl border text-left transition ${
                  importStrategy === 'replace'
                    ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">Reemplazar todo</div>
                <div className="text-[10px] opacity-80">
                  Ideal al traer tu copia más reciente del otro dispositivo
                </div>
              </button>
              <button
                type="button"
                onClick={() => setImportStrategy('merge')}
                className={`p-2.5 rounded-xl border text-left transition ${
                  importStrategy === 'merge'
                    ? 'bg-indigo-500/15 border-indigo-400 text-indigo-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">Combinar (sin borrar)</div>
                <div className="text-[10px] opacity-80">
                  Mantiene los juegos actuales y agrega solo los nuevos
                </div>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <Upload className="w-4 h-4 text-emerald-400" />
              {busy ? 'Importando...' : 'Elegir archivo .json de respaldo'}
            </button>
          </div>

          {/* 3. Install as PWA */}
          <div className="bg-indigo-950/30 border border-indigo-500/30 rounded-2xl p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              Usar como App en tu Celular o PC (Sin Internet)
            </h3>
            {canInstallPwa ? (
              <button
                type="button"
                onClick={onInstallPwa}
                className="w-full py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
              >
                <Smartphone className="w-4 h-4" />
                Instalar Backlog Completionist en este dispositivo
              </button>
            ) : (
              <ul className="text-[11px] text-slate-300 space-y-1 list-disc pl-4">
                <li>
                  <strong>Android (Chrome):</strong> Toca el menú <strong>⋮</strong> arriba a la derecha → <strong>“Instalar aplicación”</strong> o <strong>“Añadir a pantalla de inicio”</strong>.
                </li>
                <li>
                  <strong>iPhone (Safari):</strong> Toca el botón <strong>Compartir</strong> abajo → <strong>“Añadir a pantalla de inicio”</strong>.
                </li>
              </ul>
            )}
          </div>

          {/* 4. Reset local snapshot (only in local mode) */}
          {storageMode === 'local' && (
            <div className="pt-1 flex items-center justify-between gap-3">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="text-[11px] text-slate-500 hover:text-amber-300 flex items-center gap-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Restaurar lista inicial precargada
                </button>
              ) : (
                <div className="w-full p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
                  <span>¿Restaurar los juegos iniciales? Se perderán cambios no respaldados.</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-semibold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleReset}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold"
                    >
                      Sí, restaurar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
