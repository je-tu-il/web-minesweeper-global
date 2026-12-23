/**
 * Synchronisation d'une room (solo / duel / co-op / tour par tour / endless).
 *
 * Principes :
 *  - La room Firestore est la source de vérité du cycle de vie (status, round, firstClick, winner…).
 *  - Chaque manche a un numéro `round` ; les états temps réel (RTDB) d'une autre manche sont ignorés
 *    → plus de mines / drapeaux de la partie précédente qui réapparaissent en revanche.
 *  - Les transitions sensibles (rejoindre, premier clic, fin de manche, revanche) passent par des
 *    transactions → plus de course entre les deux joueurs.
 *  - Après un F5, la grille est reconstruite (seed + premier clic) puis l'état du joueur est réappliqué.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { onValue, ref as rtdbRef } from "firebase/database";
import { toast } from "sonner";
import { rtdb } from "@/lib/firebase";
import {
  addAchievements, addGameToHistory, claimFirstClick, deleteRoom, finishRound, leaveRoom, markRecorded,
  startNewRound, submitScore, subscribeRoom, syncGameState, updateBestEndless, updateRoom,
} from "@/lib/firestore";
import {
  applySyncStates, createEmptyGame, endGameReveal, generateDuelBoard, generateFromFirstClick, touchesRevealed,
} from "@/lib/gameEngine";
import { checkAchievements } from "@/lib/achievements";
import { useGameStore } from "@/store/gameStore";
import { endlessConfig, type GameState, type PlayerSyncState, type Room, type UserProfile } from "@/types";

export const seedFor = (room: Room, uid: string) =>
  room.mode === "duel" && room.duelMode === "separate" ? room.seed + (room.createdBy === uid ? 0 : 1) : room.seed;

/** Grille commune (les révélations des autres s'affichent chez moi). En duel, chacun joue sa copie : c'est une course. */
export const isSharedBoard = (room: Room) => room.mode === "coop" || room.mode === "turn-based";

/** Résultat d'une manche terminée, du point de vue de `uid`. */
export function outcomeFor(room: Room, uid: string): "won" | "lost" {
  if (room.mode === "coop") return room.endReason === "win" ? "won" : "lost";
  return room.winner === uid ? "won" : "lost";
}

function buildBoard(room: Room, uid: string): GameState {
  const seed = seedFor(room, uid);
  if (room.mode === "duel") return { ...generateDuelBoard(room.gridConfig, seed), seed };
  const empty: GameState = { ...createEmptyGame(room.gridConfig), seed };
  return room.firstClick ? generateFromFirstClick(empty, room.firstClick) : empty;
}

const diffKeyOf = (g: GameState) => {
  const { width: w, height: h, mines: m } = g.config;
  if (w === 9 && h === 9 && m === 10) return "beginner";
  if (w === 16 && h === 16 && m === 40) return "intermediate";
  if (w === 30 && h === 16 && m === 99) return "expert";
  return "custom";
};

interface Options {
  roomId: string | null;
  profile: UserProfile | null;
  isTrap: boolean;
  onAchievements: (ids: string[]) => void;
  onLeft: () => void;
  refreshProfile: () => Promise<void>;
}

export function useRoomSync({ roomId, profile, isTrap, onAchievements, onLeft, refreshProfile }: Options) {
  const uid = profile?.uid ?? null;
  const [room, setRoom] = useState<Room | null>(null);
  const [states, setStates] = useState<Record<string, PlayerSyncState>>({});
  const roomRef = useRef<Room | null>(null);
  const statesRef = useRef<Record<string, PlayerSyncState>>({});
  const boardKey = useRef("");
  const finishing = useRef("");
  const recording = useRef("");
  const profileRef = useRef(profile);
  profileRef.current = profile;

  /* ── Réconciliation : construit / met à jour la grille locale depuis la room + RTDB ── */
  const reconcile = useCallback(() => {
    const r = roomRef.current;
    if (!r || !uid) return;
    const round = r.round ?? 0;
    const key = `${r.roomId}:${round}`;
    if (r.status === "waiting") { boardKey.current = ""; return; }

    const all = statesRef.current;
    const sameRound = (s?: PlayerSyncState) => !!s && (s.round ?? 0) === round;
    const mine = sameRound(all[uid]) ? all[uid] : null;
    const store = useGameStore.getState();
    let g = store.game;
    let fresh = false;

    if (boardKey.current !== key) {
      g = buildBoard(r, uid);
      boardKey.current = key;
      fresh = true;
      if (mine) g = applySyncStates(g, [mine], { clearMarks: true, explodedLoses: true });
    } else if (!g.firstClickDone && r.firstClick && r.mode !== "duel") {
      g = generateFromFirstClick(g, r.firstClick); // un autre joueur a fait le premier clic
    }

    if (isSharedBoard(r)) {
      const shared = Object.entries(all).filter(([, s]) => sameRound(s)).map(([, s]) => s);
      g = applySyncStates(g, shared, { clearMarks: true });
    }

    if (r.status === "finished" && g.result === "playing") g = endGameReveal(g, outcomeFor(r, uid) === "won");

    if (fresh || g !== store.game) {
      const elapsed = r.startedAt ? Math.max(0, Math.floor(((r.finishedAt ?? Date.now()) - r.startedAt) / 1000)) : 0;
      useGameStore.setState({
        game: g,
        mode: r.mode,
        isTrap,
        ...(fresh ? { timer: elapsed } : {}),
        isTimerRunning: g.result === "playing" && r.status === "playing" && (g.firstClickDone && !!r.startedAt || r.mode === "duel"),
      });
    }
  }, [uid, isTrap]);

  /* ── Abonnements ── */
  useEffect(() => {
    roomRef.current = null; setRoom(null); boardKey.current = "";
    if (!roomId || !uid) return;
    return subscribeRoom(roomId, (r) => {
      roomRef.current = r; setRoom(r);
      if (!r) { toast.info("Cette partie n'existe plus."); onLeft(); return; }
      reconcile();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, uid, reconcile]);

  useEffect(() => {
    statesRef.current = {}; setStates({});
    if (!roomId || !uid) return;
    return onValue(rtdbRef(rtdb, `liveRoom/${roomId}/state`), (snap) => {
      statesRef.current = snap.val() || {}; setStates(statesRef.current);
      reconcile();
    });
  }, [roomId, uid, reconcile]);

  /* ── Envoi de mon état ── */
  const push = useCallback((g: GameState) => {
    const r = roomRef.current;
    if (!r || !uid) return;
    syncGameState(
      r.roomId, uid,
      g.cells.filter((c) => c.status === "revealed").map((c) => c.id),
      g.cells.filter((c) => c.mark === "flag").map((c) => c.id),
      g.cells.filter((c) => c.mark === "question").map((c) => c.id),
      g.explodedCellId, r.round ?? 0,
    ).catch(console.error);
  }, [uid]);

  /* ── Comptabilisation du résultat (historique, stats, succès, leaderboard) : une fois par manche ── */
  const record = useCallback(async (r: Room, result: "won" | "lost") => {
    const p = profileRef.current;
    if (!p) return;
    const round = r.round ?? 0;
    const key = `${r.roomId}:${round}`;
    if (recording.current === key || r.players?.[p.uid]?.recordedRound === round) return;
    recording.current = key;
    const { game, timer } = useGameStore.getState();
    const g = { ...game, result };
    try {
      await markRecorded(r.roomId, p.uid, round, result).catch(() => {});
      await addGameToHistory(p.uid, r, g, timer);
      const unlocked = checkAchievements(p, g, timer, r.mode);
      if (unlocked.length) { await addAchievements(p.uid, unlocked); onAchievements(unlocked); }
      if (r.mode === "endless") await updateBestEndless(p.uid, Math.max(1, (r.endlessLevel ?? 1) - (result === "lost" ? 1 : 0)));
      const diff = diffKeyOf(g);
      if (result === "won" && r.mode === "solo" && diff !== "custom") {
        await submitScore({ uid: p.uid, username: p.username, time: timer, difficulty: diff, gridConfig: g.config, date: Date.now() });
        toast.success(`Score de ${timer}s ajouté au classement !`);
      }
      refreshProfile();
    } catch (e) { console.error(e); }
  }, [onAchievements, refreshProfile]);

  /* ── Fin de manche : déclenchée par MON résultat local ── */
  const game = useGameStore((s) => s.game);
  useEffect(() => {
    const r = roomRef.current;
    if (!r || !uid || r.status !== "playing" || game.result === "playing") return;
    const round = r.round ?? 0;
    const key = `${r.roomId}:${round}`;
    if (boardKey.current !== key || finishing.current === key) return;
    finishing.current = key;
    const won = game.result === "won";
    const other = Object.keys(r.players || {}).find((id) => id !== uid) ?? null;

    if (r.mode === "endless" && won) {
      const next = (r.endlessLevel ?? 1) + 1;
      toast.success(`Niveau ${r.endlessLevel ?? 1} déminé ! Niveau ${next}…`);
      setTimeout(() => startNewRound(r.roomId, { status: "playing", gridConfig: endlessConfig(next), endlessLevel: next }).catch(console.error), 1200);
      return;
    }
    let winner: string | null = won ? uid : null;
    if (!won && (r.mode === "duel" || r.mode === "turn-based")) winner = other;
    finishRound(r.roomId, round, { winner, endReason: won ? "win" : "mine" }).catch(console.error);
  }, [game.result, uid]);

  /* ── Quand la manche est terminée (par moi ou par l'autre) : on comptabilise ── */
  useEffect(() => {
    if (!room || !uid || room.status !== "finished" || !room.players?.[uid]) return;
    record(room, outcomeFor(room, uid));
  }, [room, uid, record]);

  /* ── Expiration d'une proposition de revanche (30 s) ── */
  useEffect(() => {
    if (!room || room.rematchProposal !== uid) return;
    const t = setTimeout(() => updateRoom(room.roomId, { rematchProposal: null }).catch(() => {}), 30000);
    return () => clearTimeout(t);
  }, [room, uid]);

  /* ── Actions ── */
  const reveal = useCallback(async (cellId: string) => {
    const r = roomRef.current;
    const store = useGameStore.getState();
    const g = store.game;
    if (!r || !uid || r.status !== "playing" || g.result !== "playing") return;
    if (r.mode === "turn-based" && r.turn !== uid) return;
    const cell = g.cells.find((c) => c.id === cellId);
    if (!cell) return;

    if (g.config.pureLogic && g.firstClickDone && cell.status === "hidden" && !touchesRevealed(g, cellId)) {
      toast.info("Mode pure logique : joue à partir de la zone déjà ouverte (aucun coup au hasard nécessaire).");
      return;
    }

    if (!g.firstClickDone && r.mode !== "duel" && !isTrap) {
      let fc = { x: cell.x, y: cell.y };
      try { fc = await claimFirstClick(r.roomId, r.round ?? 0, fc); }
      catch { updateRoom(r.roomId, { firstClick: fc, startedAt: Date.now() }).catch(() => {}); }
      const current = useGameStore.getState().game;
      useGameStore.setState({ game: generateFromFirstClick(current, fc) });
    }

    const next = useGameStore.getState().handleReveal(cellId);
    push(next);
    if (r.mode === "turn-based" && next.result === "playing") {
      const other = Object.keys(r.players || {}).find((id) => id !== uid);
      if (other) updateRoom(r.roomId, { turn: other }).catch(console.error);
    }
  }, [uid, isTrap, push]);

  const flag = useCallback((cellId: string) => {
    const r = roomRef.current;
    if (!r || r.status !== "playing") return;
    if (r.mode === "turn-based" && r.turn !== uid) return;
    push(useGameStore.getState().handleFlag(cellId));
  }, [uid, push]);

  const proposeRematch = useCallback(() => {
    const r = roomRef.current;
    if (!r || !uid) return;
    if (r.rematchProposal && r.rematchProposal !== uid) return acceptRematch();
    updateRoom(r.roomId, { rematchProposal: uid }).then(() => toast.info("Proposition de revanche envoyée")).catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const acceptRematch = useCallback(() => {
    const r = roomRef.current;
    if (!r) return;
    const endless = r.mode === "endless";
    startNewRound(r.roomId, endless ? { status: "playing", gridConfig: endlessConfig(1), endlessLevel: 1 } : { status: "playing" }).catch(console.error);
  }, []);

  /** Refuser la revanche : je quitte, la room repasse « en attente » et réapparaît dans le salon. */
  const refuseRematch = useCallback(async () => {
    const r = roomRef.current;
    if (r && uid) await startNewRound(r.roomId, { status: "waiting", removeUid: uid }).catch(console.error);
    onLeft();
  }, [uid, onLeft]);

  /** Rouvrir la room aux autres joueurs (adversaire parti / a abandonné). */
  const reopenRoom = useCallback(() => {
    const r = roomRef.current;
    if (!r) return;
    startNewRound(r.roomId, { status: "waiting" }).then(() => toast.info("Room rouverte : un joueur peut la rejoindre.")).catch(console.error);
  }, []);

  /** Abandon : la manche est donnée à l'adversaire, je quitte la room. Sans pénalité si rien n'est joué. */
  const surrender = useCallback(async (penalty: boolean) => {
    const r = roomRef.current;
    if (!r || !uid) { onLeft(); return; }
    const others = Object.keys(r.players || {}).filter((id) => id !== uid);
    if (r.mode === "solo" || r.mode === "endless" || others.length === 0) {
      if (penalty && r.status === "playing") {
        useGameStore.setState((s) => ({ game: endGameReveal(s.game, false), isTimerRunning: false }));
        await finishRound(r.roomId, r.round ?? 0, { winner: null, endReason: "surrender", surrenderedBy: uid }).catch(() => {});
        await record({ ...r, status: "finished" }, "lost");
      }
      await deleteRoom(r.roomId).catch(console.error);
      onLeft();
      return;
    }
    if (penalty && r.status === "playing") {
      await finishRound(r.roomId, r.round ?? 0, {
        winner: r.mode === "coop" ? null : others[0], endReason: "surrender", surrenderedBy: uid,
      }).catch(console.error);
      await record({ ...r, status: "finished" }, "lost");
    } else if (r.status === "playing") {
      // Partie pas encore commencée : la room repasse en attente pour l'autre joueur, sans défaite.
      await startNewRound(r.roomId, { status: "waiting", removeUid: uid }).catch(console.error);
      onLeft();
      return;
    }
    await leaveRoom(r.roomId, uid).catch(console.error);
    onLeft();
  }, [uid, onLeft, record]);

  const backToLobby = useCallback(async () => {
    const r = roomRef.current;
    if (r && uid && (r.mode === "solo" || r.mode === "endless") && r.status === "finished") await deleteRoom(r.roomId).catch(() => {});
    else if (r && uid && r.status === "finished" && Object.keys(r.players || {}).length <= 1) await deleteRoom(r.roomId).catch(() => {});
    else if (r && uid && r.status === "finished") await leaveRoom(r.roomId, uid).catch(() => {});
    onLeft();
  }, [uid, onLeft]);

  /** Revendiquer la victoire quand l'adversaire est déconnecté depuis longtemps. */
  const claimVictory = useCallback(() => {
    const r = roomRef.current;
    if (!r || !uid) return;
    finishRound(r.roomId, r.round ?? 0, { winner: r.mode === "coop" ? null : uid, endReason: "timeout" }).catch(console.error);
  }, [uid]);

  return {
    room, states, reveal, flag, proposeRematch, acceptRematch, refuseRematch, reopenRoom, surrender, backToLobby, claimVictory,
  };
}
