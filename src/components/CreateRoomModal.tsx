import { useState, useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useUiStore } from "@/store/uiStore";
import { createRoom, joinRoom, getGlobalSettings } from "@/lib/firestore";
import { GRID_PRESETS, endlessConfig, type RoomMode, type GridConfig } from "@/types";
import { Crosshair, Swords, Clock, X, Settings2, ShieldCheck, Users, Infinity as InfinityIcon } from "lucide-react";
import { collection, query, where, getDocs } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import { toast } from "sonner";

const modes: { value: RoomMode; label: string; desc: string; icon: typeof Crosshair }[] = [
  { value: "solo", label: "Solo", desc: "Contre le chrono", icon: Crosshair },
  { value: "duel", label: "Duel", desc: "Course 1v1", icon: Swords },
  { value: "turn-based", label: "Tour par tour", desc: "Un clic chacun", icon: Clock },
  { value: "coop", label: "Co-op", desc: "Grille partagée", icon: Users },
  { value: "endless", label: "Endless", desc: "Niveaux sans fin", icon: InfinityIcon },
];

const difficulties = Object.entries(GRID_PRESETS).map(([key, value]) => ({
  key,
  label: value.label,
}));
difficulties.push({ key: "custom", label: "Personnalisé" });

export function CreateRoomModal() {
  const { userProfile, isBanned } = useAuth();
  const { setShowCreateRoomModal, setSelectedRoomId, setActivePanel } = useUiStore();

  const [selectedMode, setSelectedMode] = useState<RoomMode>("solo");
  const [duelMode, setDuelMode] = useState<"shared" | "separate">("shared");
  const [selectedDifficulty, setSelectedDifficulty] = useState("beginner");

  const [customWidth, setCustomWidth] = useState("10");
  const [customHeight, setCustomHeight] = useState("10");
  const [customMines, setCustomMines] = useState("15");
  const [pureLogic, setPureLogic] = useState(true);

  const [loading, setLoading] = useState(false);

  const config: GridConfig = useMemo(() => {
    if (selectedMode === "endless") return { ...endlessConfig(1), pureLogic };
    let finalConfig: GridConfig = GRID_PRESETS[selectedDifficulty];
    if (selectedDifficulty === "custom") {
      const w = Math.max(5, Math.min(50, parseInt(customWidth) || 10));
      const h = Math.max(5, Math.min(50, parseInt(customHeight) || 10));
      const maxMines = w * h - 9;
      const m = Math.max(1, Math.min(maxMines, parseInt(customMines) || 15));
      finalConfig = { width: w, height: h, mines: m };
    }
    return { ...finalConfig, pureLogic };
  }, [selectedMode, selectedDifficulty, customWidth, customHeight, customMines, pureLogic]);

  const handleCreate = async () => {
    if (!userProfile) return;
    setLoading(true);

    try {
      const [settings, activeRoomsSnap] = await Promise.all([
        getGlobalSettings(),
        getDocs(query(collection(firestore, "rooms"), where("createdBy", "==", userProfile.uid), where("status", "in", ["waiting", "playing"]))),
      ]);
      const limit = userProfile.maxActiveRooms ?? settings.maxActiveGames;
      if (activeRoomsSnap.size >= limit) {
        toast.error(`Vous ne pouvez pas avoir plus de ${limit} parties en cours.`);
        setLoading(false);
        return;
      }

      const seed = Math.floor(Math.random() * 2147483647);
      const isSoloLike = selectedMode === "solo" || selectedMode === "endless";
      const maxPlayers = isSoloLike ? 1 : 2;

      const roomId = await createRoom({
        mode: selectedMode,
        status: isSoloLike ? "playing" : "waiting",
        round: 0,
        startedAt: null,
        ...(selectedMode === "endless" && { endlessLevel: 1 }),
        gridConfig: config,
        seed,
        players: {},
        turn: userProfile.uid,
        createdBy: userProfile.uid,
        createdAt: Date.now(),
        maxPlayers,
        winner: null,
        ...(selectedMode === "duel" && { duelMode: duelMode }),
      });

      await joinRoom(roomId, userProfile.uid, {
        uid: userProfile.uid,
        username: userProfile.username,
        score: 0,
        revealedCount: 0,
        result: "playing",
      });

      // La grille est construite par useRoomSync dès que la room est reçue.
      setSelectedRoomId(roomId);
      setActivePanel("game");
      setShowCreateRoomModal(false);
    } catch (err) {
      console.error("Erreur création room:", err);
    }
    setLoading(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setShowCreateRoomModal(false)}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-[1.75rem] border border-white/15 bg-slate-950/95 p-6 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="create-room-title" className="font-display text-xl tracking-wide text-white">
            Créer une partie
          </h2>
          <button
            type="button"
            onClick={() => setShowCreateRoomModal(false)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Fermer la fenêtre"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Mode */}
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-slate-400">Mode de jeu</p>
        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {modes.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setSelectedMode(m.value)}
              aria-pressed={selectedMode === m.value}
              className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 transition ${
                selectedMode === m.value
                  ? "border-cyan-300/45 bg-cyan-300/15 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.12)]"
                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.06]"
              }`}
            >
              <m.icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-xs font-bold">{m.label}</span>
              <span className="hidden text-center text-[10px] leading-tight text-slate-400 sm:block">
                {m.desc}
              </span>
            </button>
          ))}
        </div>

        {selectedMode === "duel" && (
          <div className="mb-5 space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Type de Duel</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDuelMode("shared")}
                aria-pressed={duelMode === "shared"}
                className={`flex flex-1 flex-col items-center gap-1 rounded-xl border p-3 transition ${
                  duelMode === "shared"
                    ? "border-cyan-300/45 bg-cyan-300/15 text-cyan-100"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
                }`}
              >
                <span className="text-sm font-semibold">Même grille</span>
                <span className="text-center text-[11px] text-slate-400">Bataille Royale</span>
              </button>
              <button
                type="button"
                onClick={() => setDuelMode("separate")}
                aria-pressed={duelMode === "separate"}
                className={`flex flex-1 flex-col items-center gap-1 rounded-xl border p-3 transition ${
                  duelMode === "separate"
                    ? "border-amber-300/45 bg-amber-300/15 text-amber-100"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
                }`}
              >
                <span className="text-sm font-semibold">Côte à côte</span>
                <span className="text-center text-[11px] text-slate-400">Course de vitesse</span>
              </button>
            </div>
          </div>
        )}

        {selectedMode === "endless" && (
          <p className="mb-5 rounded-xl border border-cyan-300/20 bg-cyan-300/10 p-3 text-xs text-cyan-100">
            Mode Endless : chaque grille déminée lance automatiquement un niveau plus grand et plus dense.
            Une mine et la série s'arrête — ton meilleur niveau est enregistré sur ton profil.
          </p>
        )}
        {selectedMode !== "endless" && <>
        {/* Difficulté */}
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-slate-400">Difficulté</p>
        <div className="mb-5 flex flex-wrap gap-2">
          {difficulties.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => setSelectedDifficulty(d.key)}
              aria-pressed={selectedDifficulty === d.key}
              className={`min-w-[88px] flex-1 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                selectedDifficulty === d.key
                  ? "border-amber-300/45 bg-amber-300/15 text-amber-100"
                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:bg-white/[0.06]"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Custom Grid Controls */}
        {selectedDifficulty === "custom" && (
          <div className="mb-5 space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Settings2 className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              Paramètres personnalisés
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <label htmlFor="custom-width-input">Largeur</label>
                <input
                  id="custom-width-input"
                  type="number"
                  min="5"
                  max="50"
                  value={customWidth}
                  onChange={(e) => setCustomWidth(e.target.value)}
                  className="w-16 rounded-md border border-white/15 bg-black/50 px-2 py-1 text-right font-mono text-white outline-none focus:border-cyan-300/60"
                />
              </div>
              <input
                type="range"
                min="5"
                max="50"
                aria-label="Largeur de la grille"
                value={customWidth}
                onChange={(e) => setCustomWidth(e.target.value)}
                className="w-full cursor-pointer accent-cyan-400"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <label htmlFor="custom-height-input">Hauteur</label>
                <input
                  id="custom-height-input"
                  type="number"
                  min="5"
                  max="50"
                  value={customHeight}
                  onChange={(e) => setCustomHeight(e.target.value)}
                  className="w-16 rounded-md border border-white/15 bg-black/50 px-2 py-1 text-right font-mono text-white outline-none focus:border-cyan-300/60"
                />
              </div>
              <input
                type="range"
                min="5"
                max="50"
                aria-label="Hauteur de la grille"
                value={customHeight}
                onChange={(e) => setCustomHeight(e.target.value)}
                className="w-full cursor-pointer accent-cyan-400"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <label htmlFor="custom-mines-input">
                  Mines (max {Math.max(1, (parseInt(customWidth) || 10) * (parseInt(customHeight) || 10) - 9)})
                </label>
                <input
                  id="custom-mines-input"
                  type="number"
                  min="1"
                  max={Math.max(1, (parseInt(customWidth) || 10) * (parseInt(customHeight) || 10) - 9)}
                  value={customMines}
                  onChange={(e) => setCustomMines(e.target.value)}
                  className="w-16 rounded-md border border-white/15 bg-black/50 px-2 py-1 text-right font-mono text-red-300 outline-none focus:border-red-400/60"
                />
              </div>
              <input
                type="range"
                min="1"
                max={Math.max(1, (parseInt(customWidth) || 10) * (parseInt(customHeight) || 10) - 9)}
                aria-label="Nombre de mines"
                value={customMines}
                onChange={(e) => setCustomMines(e.target.value)}
                className="w-full cursor-pointer accent-red-400"
              />
            </div>
          </div>
        )}

        </>}
        {/* Options additionnelles */}
        <div className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
          <div className="flex flex-col">
            <span className="flex items-center gap-1.5 text-sm font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              Mode Pure Logique
            </span>
            <span className="text-xs text-slate-400">Pas de hasard (50/50). 100% déductible.</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={pureLogic}
            aria-label="Activer le mode Pure Logique"
            onClick={() => setPureLogic(!pureLogic)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              pureLogic ? "bg-cyan-400" : "bg-slate-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-slate-950 transition-transform ${
                pureLogic ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Résumé */}
        <div className="mb-5 rounded-xl border border-white/[0.06] bg-white/[0.04] p-3 text-center font-mono text-sm text-slate-300">
          <span className="font-bold text-white">{config.width}×{config.height}</span> —{" "}
          <span className="font-bold text-red-300">{config.mines} mines</span>
        </div>

        <button
          type="button"
          onClick={handleCreate}
          disabled={loading}
          className="w-full rounded-xl bg-cyan-300 py-3 font-bold text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.22)] transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading ? "Création…" : "Lancer la partie"}
        </button>
      </div>
    </div>
  );
}
