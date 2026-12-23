import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useUiStore } from "@/store/uiStore";
import { useGameStore } from "@/store/gameStore";
import { subscribeUserPresence } from "@/lib/firestore";
import { useRoomSync, outcomeFor } from "@/hooks/useRoomSync";
import { AuthBar } from "@/components/AuthBar";
import { GameBoard } from "@/components/GameBoard";
import { LobbyPanel } from "@/components/LobbyPanel";

import { CreateRoomModal } from "@/components/CreateRoomModal";
import { UsernameModal } from "@/components/UsernameModal";
import { PlayerStats } from "@/components/PlayerStats";
import { Leaderboard } from "@/components/Leaderboard";
import { MiniBoard } from "@/components/MiniBoard";
import { AchievementToast } from "@/components/AchievementToast";
import { Bomb, Swords, Clock, Crosshair, MessageCircle, LayoutGrid, Flag, Zap, Eye, Hourglass, PanelLeftClose, PanelLeftOpen, Plus, RotateCcw, LogOut } from "lucide-react";
import { toast } from "sonner";
import { rtdb } from "@/lib/firebase";
import { ref as rtdbRef, onValue } from "firebase/database";
import { Link } from "react-router-dom";

const Index = () => {
  const { user, userProfile, isLoading, isBanned, signInWithGoogle, signInAsGuest, refreshProfile } = useAuth();
  const { activePanel, selectedRoomId, showUsernameModal, showCreateRoomModal, setActivePanel, setSelectedRoomId, setShowUsernameModal } = useUiStore();
  const { game, tickTimer, isTimerRunning } = useGameStore();

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const gameBoardRef = useRef<HTMLDivElement>(null);

  const [newAchievements, setNewAchievements] = useState<string[]>([]);
  const [isLeftOpen, setIsLeftOpen] = useState(true);
  const [spectatorCount, setSpectatorCount] = useState(0);
  const [showSurrenderConfirm, setShowSurrenderConfirm] = useState(false);
  const [opponentOnline, setOpponentOnline] = useState(true);
  const [opponentOfflineSince, setOpponentOfflineSince] = useState<number | null>(null);
  const [, forceTick] = useState(0);

  const goLobby = useCallback(() => {
    setSelectedRoomId(null);
    setActivePanel("lobby");
  }, [setSelectedRoomId, setActivePanel]);

  const sync = useRoomSync({
    roomId: selectedRoomId,
    profile: userProfile,
    isTrap: isBanned,
    onAchievements: setNewAchievements,
    onLeft: goLobby,
    refreshProfile,
  });
  const room = sync.room;

  // Derived state
  const isInGame = activePanel === "game" && selectedRoomId;
  const isMyTurn = !room || room.mode !== "turn-based" || room.turn === userProfile?.uid;
  const opponentUid = room ? Object.keys(room.players || {}).find((id) => id !== userProfile?.uid) : undefined;
  const opponentInfo = room && opponentUid ? room.players[opponentUid] : null;
  const opponentState = opponentUid ? sync.states[opponentUid] : undefined;
  const opponentStateValid = !!opponentState && (opponentState.round ?? 0) === (room?.round ?? 0);
  const opponentRevealed = opponentStateValid ? opponentState?.revealedCells ?? [] : [];
  const opponentFlagged = opponentStateValid ? opponentState?.flaggedCells ?? [] : [];
  const isFinished = room?.status === "finished";
  const isMulti = !!room && room.mode !== "solo" && room.mode !== "endless";
  const myOutcome = room && userProfile && isFinished ? outcomeFor(room, userProfile.uid) : null;

  // Timer
  useEffect(() => {
    if (isTimerRunning) {
      timerRef.current = setInterval(tickTimer, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTimerRunning, tickTimer]);

  // Track spectators
  useEffect(() => {
    if (!selectedRoomId) {
      setSpectatorCount(0);
      return;
    }
    const specRef = rtdbRef(rtdb, `liveRoom/${selectedRoomId}/spectators`);
    const unsub = onValue(specRef, (snap) => {
      setSpectatorCount(snap.exists() ? Object.keys(snap.val()).length : 0);
    });
    return () => unsub();
  }, [selectedRoomId]);

  // Présence de l'adversaire (déconnexion → possibilité de réclamer la victoire)
  useEffect(() => {
    if (!opponentUid || !isMulti) { setOpponentOnline(true); setOpponentOfflineSince(null); return; }
    return subscribeUserPresence(opponentUid, (st) => {
      setOpponentOnline(st === "online");
      setOpponentOfflineSince(st === "online" ? null : Date.now());
    });
  }, [opponentUid, isMulti]);
  useEffect(() => {
    if (!opponentOfflineSince) return;
    const t = setInterval(() => forceTick((x) => x + 1), 5000);
    return () => clearInterval(t);
  }, [opponentOfflineSince]);
  const canClaimVictory = isMulti && room?.status === "playing" && room.mode !== "coop" && !opponentOnline
    && !!opponentOfflineSince && Date.now() - opponentOfflineSince > 45000;

  // Toasts de fin de manche
  const lastEndToast = useRef("");
  useEffect(() => {
    if (!room || !userProfile || room.status !== "finished") return;
    const key = `${room.roomId}:${room.round ?? 0}`;
    if (lastEndToast.current === key) return;
    lastEndToast.current = key;
    const won = outcomeFor(room, userProfile.uid) === "won";
    if (room.endReason === "surrender" && room.surrenderedBy !== userProfile.uid) toast.success("L'adversaire a abandonné : victoire !");
    else if (room.endReason === "timeout") toast.info(won ? "Adversaire déconnecté : victoire !" : "Partie terminée (déconnexion).");
    else if (room.mode === "duel") toast.info(won ? "Vous avez gagné le duel !" : "L'adversaire a gagné le duel.");
    else if (room.mode === "coop") toast.info(won ? "Grille déminée ensemble !" : "Boum ! Quelqu'un a touché une mine.");
    else if (room.mode === "turn-based") toast.info(won ? "Victoire !" : "Défaite !");
  }, [room, userProfile]);

  // Prompt for username on first login
  useEffect(() => {
    if (userProfile && !userProfile.username) {
      setShowUsernameModal(true);
    }
  }, [userProfile, setShowUsernameModal]);

  // Scroll to game board when game starts
  useEffect(() => {
    if (isInGame && game.result === "playing" && gameBoardRef.current) {
      gameBoardRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [isInGame, game.result, game.firstClickDone]);

  const { reveal, flag } = sync;
  const onCellClick = useCallback((cellId: string) => { reveal(cellId); }, [reveal]);
  const onCellRightClick = useCallback((cellId: string) => { flag(cellId); }, [flag]);

  /** La partie a-t-elle réellement commencé pour moi ? (sinon : quitter sans pénalité, sans pop-up) */
  const myState = userProfile ? sync.states[userProfile.uid] : undefined;
  const hasStakes = !!room && room.status === "playing" && game.result === "playing" && (
    room.mode === "duel"
      ? !!myState && (myState.round ?? 0) === (room.round ?? 0)
      : game.firstClickDone
  );

  const handleSurrenderClick = () => {
    if (!hasStakes) { sync.surrender(false); return; }
    setShowSurrenderConfirm(true);
  };
  const confirmSurrender = () => { setShowSurrenderConfirm(false); sync.surrender(true); };
  const cancelSurrender = () => setShowSurrenderConfirm(false);

  // ── Loading ──
  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#050911]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-300 border-t-transparent" />
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
            Initialisation…
          </span>
        </div>
      </main>
    );
  }

  // ── Not logged in ──
  if (!user || !userProfile) {
    return (
      <main className="mines-intro relative min-h-screen overflow-hidden bg-[#050911] text-slate-100">
        <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_18%_12%,rgba(34,211,238,0.20),transparent_32%),radial-gradient(circle_at_84%_18%,rgba(245,158,11,0.14),transparent_28%),linear-gradient(145deg,rgba(15,23,42,0.25),rgba(5,9,17,0.98))]" />
        <div className="tactical-grid-bg pointer-events-none fixed inset-0 opacity-70" />

        <div className="relative mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-4 py-16">
          <div className="mb-7 grid h-20 w-20 place-items-center rounded-3xl border border-cyan-300/40 bg-cyan-300 text-slate-950 shadow-[0_0_45px_rgba(34,211,238,0.32)]">
            <Bomb className="h-10 w-10" aria-hidden="true" />
          </div>
          <p className="mb-3 rounded-full border border-cyan-300/25 bg-cyan-300/10 px-4 py-1 text-xs font-bold uppercase tracking-[0.35em] text-cyan-200">
            Minesweeper Global
          </p>
          <h1 className="mb-4 text-center font-display text-4xl tracking-tight text-white sm:text-6xl">
            Competitive Minefield Protocol
          </h1>
          <p className="mb-10 max-w-lg text-center text-base text-slate-300">
            Démineur compétitif en temps réel. Solo, duel, co-op ou tour par tour. Chat en direct et classement mondial.
          </p>

          <div className="flex w-full max-w-md flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="flex items-center justify-center gap-2.5 rounded-2xl border border-cyan-300/45 bg-cyan-300 px-7 py-4 font-bold text-slate-950 shadow-[0_0_36px_rgba(34,211,238,0.28)] transition hover:bg-cyan-200 hover:shadow-[0_0_52px_rgba(34,211,238,0.45)]"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z" />
              </svg>
              Se connecter avec Google
            </button>
            <button
              type="button"
              onClick={signInAsGuest}
              className="rounded-2xl border border-white/20 bg-white/[0.06] px-6 py-4 font-bold text-white shadow-lg transition hover:border-white/35 hover:bg-white/[0.12]"
            >
              Mode Démo / Invité
            </button>
          </div>

          <div className="mines-quick-stats mt-14 grid w-full max-w-2xl grid-cols-1 sm:grid-cols-3">
            {[
              { icon: Crosshair, label: "4 Modes de jeu", desc: "Solo · Duel · Co-op · Tour par tour" },
              { icon: MessageCircle, label: "Chat en direct", desc: "Global, salle et messages privés" },
              { icon: Swords, label: "Compétitif", desc: "Classements, stats et succès" },
            ].map((f) => (
              <div
                key={f.label}
                className="tactical-panel flex flex-col items-center gap-2 rounded-2xl p-4 text-center"
              >
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-300/15 text-cyan-300">
                  <f.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="text-sm font-bold text-white">{f.label}</span>
                <span className="text-xs text-slate-300">{f.desc}</span>
              </div>
            ))}
          </div>

          <div className="mt-12 text-xs font-medium text-slate-400">
            <a href="https://www.netlify.com" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-cyan-300">
              This site is powered by Netlify
            </a>
          </div>
        </div>
      </main>
    );
  }

  // ── Logged in ──

  return (
    <main className="min-h-screen overflow-hidden bg-[#050911] text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(34,211,238,0.14),transparent_30%),radial-gradient(circle_at_84%_18%,rgba(245,158,11,0.09),transparent_26%)]" />
      <div className="tactical-grid-bg pointer-events-none fixed inset-0 opacity-60" />

      <div className="relative mx-auto max-w-7xl px-4 py-4 sm:px-6">
        <AuthBar />
        {newAchievements.length > 0 && (
          <AchievementToast achievementIds={newAchievements} onDone={() => setNewAchievements([])} />
        )}

        {/* UI Modals */}
        {showUsernameModal && <UsernameModal />}
        {showCreateRoomModal && <CreateRoomModal />}

        {/* Surrender Confirm Modal */}
        {showSurrenderConfirm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="surrender-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-sm rounded-[1.75rem] border border-red-500/35 bg-slate-950 p-6 text-center shadow-2xl shadow-red-500/20">
              <h3 id="surrender-modal-title" className="mb-2 font-display text-xl text-white">
                Abandonner la partie ?
              </h3>
              <p className="mb-6 text-sm text-slate-300">
                Attention ! Vous avez déjà commencé cette partie. La quitter comptera comme une{" "}
                <strong className="text-red-400">DÉFAITE</strong>.
              </p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={cancelSurrender}
                  className="rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirmSurrender}
                  className="rounded-xl border border-red-500/35 bg-red-500/20 px-5 py-2.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/30"
                >
                  Oui, abandonner
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile tabs */}
        <div className="mb-4 flex gap-2 lg:hidden" role="tablist" aria-label="Navigation principale">
          <button
            type="button"
            role="tab"
            aria-selected={activePanel === "lobby"}
            onClick={() => setActivePanel("lobby")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
              activePanel === "lobby"
                ? "border-cyan-300/40 bg-cyan-300/15 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
            }`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            Lobby
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activePanel === "game"}
            onClick={() => setActivePanel("game")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
              activePanel === "game"
                ? "border-cyan-300/40 bg-cyan-300/15 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200"
            }`}
          >
            <Bomb className="h-4 w-4" aria-hidden="true" />
            Partie
          </button>
        </div>

        <div className={`mines-layout grid gap-4${isLeftOpen ? " mines-layout--with-lobby" : ""}`}>
          {/* Left: Lobby */}
          <aside className={`space-y-4 ${activePanel !== "lobby" ? "hidden lg:block" : ""}`}>
            {isLeftOpen ? (
              <div className="space-y-4">
                <div className="hidden lg:flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsLeftOpen(false)}
                    className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
                    title="Réduire le panneau latéral"
                    aria-label="Réduire le panneau latéral"
                  >
                    <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
                    Réduire
                  </button>
                </div>
                <LobbyPanel />
                <PlayerStats profile={userProfile} />
                <Leaderboard />
              </div>
            ) : (
              <div className="tactical-panel hidden h-full w-12 flex-col items-center rounded-[1.5rem] py-4 lg:flex">
                <button
                  type="button"
                  onClick={() => setIsLeftOpen(true)}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.05] text-cyan-200 transition hover:bg-cyan-300/20"
                  title="Déplier le salon"
                  aria-label="Déplier le salon"
                >
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </aside>

          {/* Center: Game */}
          <div className={`min-w-0 ${activePanel !== "game" && activePanel !== "lobby" ? "hidden lg:block" : activePanel === "lobby" ? "hidden lg:block" : ""}`}>
            {!isInGame ? (
              <div className="tactical-panel flex h-full min-h-[420px] flex-col items-center justify-center rounded-[1.75rem] p-8 sm:p-12 text-center">
                <div className="mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-300">
                  <Bomb className="h-8 w-8" aria-hidden="true" />
                </div>
                <h2 className="mb-2 font-display text-2xl tracking-wide text-white">Prêt à jouer ?</h2>
                <p className="mb-7 max-w-sm text-sm text-slate-300">
                  Crée une partie solo ou multijoueur, ou rejoins une room active dans le salon.
                </p>
                <button
                  type="button"
                  onClick={() => useUiStore.getState().setShowCreateRoomModal(true)}
                  className="flex items-center gap-2 rounded-xl bg-cyan-300 px-6 py-3 font-bold text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.22)] transition hover:bg-cyan-200"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Créer une partie
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Room info bar */}
                {room && (
                  <div className="tactical-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-sm">
                      <span className="rounded-lg border border-cyan-300/25 bg-cyan-300/10 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-cyan-200">
                        {room.mode === "solo" ? "Solo" : room.mode === "endless" ? `Endless · Niveau ${room.endlessLevel ?? 1}` : room.mode === "duel" ? "Duel" : room.mode === "coop" ? "Co-op" : "Tour par tour"}
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-300">
                        {room.gridConfig.width}×{room.gridConfig.height} · {room.gridConfig.mines} mines
                      </span>
                    </div>

                    {room.mode === "turn-based" && room.status === "playing" && (
                      <div
                        className={`rounded-full border px-3 py-1 text-xs font-bold ${
                          isMyTurn
                            ? "border-emerald-400/30 bg-emerald-400/15 text-emerald-200"
                            : "border-amber-400/30 bg-amber-400/15 text-amber-200"
                        }`}
                      >
                        {isMyTurn ? "C'est votre tour" : `Tour de ${opponentInfo?.username || "..."}`}
                      </div>
                    )}

                    {room.mode !== "solo" && room.status === "waiting" && (
                      <div className="rounded-full border border-amber-400/30 bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200 animate-pulse">
                        En attente d'un adversaire…
                      </div>
                    )}

                    {opponentInfo && isMulti && room.status === "playing" && (
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-slate-400">vs</span>
                        <Link
                          to={`/profile/${Object.keys(room.players).find((uid) => uid !== userProfile.uid)}`}
                          className="font-semibold text-cyan-200 transition-colors hover:text-cyan-100 hover:underline"
                        >
                          {opponentInfo.username}
                        </Link>
                        <span className="text-xs text-slate-400">
                          {!opponentOnline ? "(déconnecté)" : opponentInfo.result !== "playing" ? "(Terminé)" : "(En jeu)"}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Spectator Global Counter */}
                {spectatorCount > 0 && (
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-900/85 px-3.5 py-1.5 font-mono text-xs font-semibold text-white shadow-lg backdrop-blur-md">
                    <Eye className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                    <span>{spectatorCount} spectateur{spectatorCount > 1 ? "s" : ""}</span>
                  </div>
                )}

                {/* Board */}
                {room?.status === "waiting" && room.mode !== "solo" ? (
                  <div className="tactical-panel flex flex-col items-center justify-center rounded-[1.75rem] p-14 text-center">
                    <div className="mb-4 h-10 w-10 animate-spin rounded-full border-2 border-cyan-300 border-t-transparent" />
                    <p className="font-display text-lg text-white">En attente d'un adversaire</p>
                    <p className="mt-1 text-sm text-slate-400">Partagez le lien de votre room</p>
                  </div>
                ) : (
                  <div ref={gameBoardRef} className="flex min-w-0 max-w-full flex-col items-center gap-6 xl:flex-row xl:items-start xl:justify-center">
                    <div className="min-w-0 max-w-full">
                      <GameBoard
                        onCellClick={onCellClick}
                        onCellRightClick={onCellRightClick}
                        disabled={!isMyTurn}
                        lowPerf={userProfile.lowPerformance}
                      />
                    </div>

                    {/* Opponent Progress in Duel (Shared) */}
                    {room?.mode === "duel" && room.duelMode === "shared" && opponentInfo && (
                      <div className="tactical-panel flex flex-col items-center justify-center gap-2 rounded-2xl p-4 xl:self-start">
                        <span className="text-[11px] font-bold uppercase tracking-widest text-slate-300">
                          Avancée de {opponentInfo.username}
                        </span>
                        <div className="flex gap-4 font-mono text-sm font-bold">
                          <span className="flex items-center gap-1.5 text-amber-300">
                            <Flag className="h-4 w-4" aria-hidden="true" /> {opponentFlagged.length}
                          </span>
                          <span className="flex items-center gap-1.5 text-emerald-300">
                            <Zap className="h-4 w-4" aria-hidden="true" /> {opponentRevealed.length}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Opponent MiniMap in Duel (Separate only) */}
                    {room?.mode === "duel" && room.duelMode === "separate" && opponentInfo && (
                      <div className="tactical-panel flex flex-col items-center gap-3 rounded-[1.5rem] p-5">
                        <div className="flex flex-col items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-widest text-slate-300">
                            Progression de {opponentInfo.username}
                          </span>
                          <div className="flex gap-4 font-mono text-xs font-bold">
                            <span className="flex items-center gap-1 text-amber-300">
                              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                              {opponentFlagged.length}
                            </span>
                            <span className="flex items-center gap-1 text-emerald-300">
                              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                              {opponentRevealed.length}
                            </span>
                          </div>
                        </div>
                        <MiniBoard
                          config={room.gridConfig}
                          revealedCells={opponentRevealed}
                          flaggedCells={opponentFlagged}
                          explodedCellId={opponentStateValid ? opponentState?.explodedCellId : undefined}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Game actions — pilotées par l'état de la room (identique pour tous les joueurs) */}
                {isFinished && room ? (
                  <div className="flex flex-col items-center gap-3">
                    <p className={`font-display text-lg ${myOutcome === "won" ? "text-emerald-300" : "text-red-300"}`}>
                      {room.mode === "endless"
                        ? `Fin de la série : niveau ${room.endlessLevel ?? 1} atteint`
                        : myOutcome === "won"
                          ? room.endReason === "surrender" ? "Victoire — l'adversaire a abandonné" : "Victoire !"
                          : "Défaite"}
                    </p>
                    {isMulti && !opponentInfo ? (
                      <div className="flex flex-wrap justify-center gap-3">
                        <button type="button" onClick={sync.reopenRoom}
                          className="flex items-center gap-2 rounded-xl border border-cyan-300/35 bg-cyan-300/15 px-5 py-2.5 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/25">
                          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Recréer une partie (ouverte aux joueurs)
                        </button>
                        <button type="button" onClick={sync.backToLobby}
                          className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10">
                          <LogOut className="h-4 w-4" aria-hidden="true" /> Retour au lobby
                        </button>
                      </div>
                    ) : isMulti && room.rematchProposal && room.rematchProposal !== userProfile.uid ? (
                      <div className="flex flex-col items-center gap-3">
                        <p className="text-sm font-bold text-cyan-200">{opponentInfo?.username || "L'adversaire"} propose une revanche !</p>
                        <div className="flex justify-center gap-3">
                          <button type="button" onClick={sync.acceptRematch}
                            className="rounded-xl border border-emerald-500/35 bg-emerald-500/20 px-5 py-2.5 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/30">
                            Accepter la revanche
                          </button>
                          <button type="button" onClick={sync.refuseRematch}
                            className="rounded-xl border border-red-500/35 bg-red-500/20 px-5 py-2.5 text-sm font-semibold text-red-200 transition hover:bg-red-500/30">
                            Refuser
                          </button>
                        </div>
                      </div>
                    ) : isMulti && room.rematchProposal === userProfile.uid ? (
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <div className="flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-5 py-2.5 text-sm font-semibold text-cyan-200">
                          <Hourglass className="h-4 w-4" aria-hidden="true" />
                          <span>Revanche proposée, en attente de {opponentInfo?.username || "l'adversaire"}… (30 s)</span>
                        </div>
                        <button type="button" onClick={sync.backToLobby}
                          className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10">
                          <LogOut className="h-4 w-4" aria-hidden="true" /> Retour au lobby
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap justify-center gap-3">
                        <button type="button" onClick={isMulti ? sync.proposeRematch : sync.acceptRematch}
                          className="flex items-center gap-2 rounded-xl border border-cyan-300/35 bg-cyan-300/15 px-5 py-2.5 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/25">
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          {isMulti ? "Proposer une revanche" : room.mode === "endless" ? "Nouvelle série" : "Nouvelle partie"}
                        </button>
                        <button type="button" onClick={sync.backToLobby}
                          className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10">
                          <LogOut className="h-4 w-4" aria-hidden="true" /> Retour au lobby
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {canClaimVictory && (
                      <button type="button" onClick={sync.claimVictory}
                        className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-400/20">
                        <Swords className="h-4 w-4" aria-hidden="true" /> Adversaire déconnecté — réclamer la victoire
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSurrenderClick}
                      className="flex items-center gap-2 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm font-semibold text-red-300 transition hover:bg-red-400/20"
                    >
                      <Flag className="h-4 w-4" aria-hidden="true" />
                      {hasStakes ? "Abandonner" : "Quitter"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <footer className="mt-10 text-center text-xs font-medium text-slate-400">
          <a href="https://www.netlify.com" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-cyan-300">
            This site is powered by Netlify
          </a>
        </footer>
      </div>
    </main>
  );
};

export default Index;





