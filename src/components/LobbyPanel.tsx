import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useUiStore } from "@/store/uiStore";
import { subscribeRooms, joinRoomTx, deleteRoom, leaveRoom, addGameToHistory, finishRound, markRecorded } from "@/lib/firestore";
import type { Room } from "@/types";
import { createEmptyGame } from "@/lib/gameEngine";
import { ChevronDown, Clock, Crosshair, Eye, Infinity as InfinityIcon, LogIn, LogOut, Play, Plus, Swords, Trash2, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { rtdb } from "@/lib/firebase";
import { ref as rtdbRef, get } from "firebase/database";

const modeIcons: Record<string, typeof Crosshair> = {
  solo: Crosshair,
  duel: Swords,
  "turn-based": Clock,
  coop: Users,
  endless: InfinityIcon,
};

const modeLabels: Record<string, string> = {
  solo: "Solo",
  duel: "Duel",
  "turn-based": "Tour par tour",
  coop: "Co-op",
  endless: "Endless",
};

const statusLabels: Record<string, string> = {
  waiting: "En attente",
  playing: "En cours",
  finished: "Terminée",
};

const statusColors: Record<string, string> = {
  waiting: "border border-amber-400/25 bg-amber-400/15 text-amber-200",
  playing: "border border-emerald-400/25 bg-emerald-400/15 text-emerald-200",
  finished: "border border-slate-400/20 bg-slate-400/15 text-slate-300",
};

export function LobbyPanel() {
  const { userProfile } = useAuth();
  const { setSelectedRoomId, setActivePanel, setShowCreateRoomModal } = useUiStore();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeRooms(setRooms);
    return unsub;
  }, []);

  const activeRooms = rooms.filter((r) =>
    r.status !== "finished" || (userProfile && r.players?.[userProfile.uid] && r.mode !== "solo" && r.mode !== "endless"));

  const handleJoin = async (room: Room) => {
    if (!userProfile) return;
    // Déjà dans la room (ex. après un F5) : on reprend simplement la partie, la grille est restaurée par useRoomSync.
    if (room.players && room.players[userProfile.uid]) {
      setSelectedRoomId(room.roomId);
      setActivePanel("game");
      return;
    }
    const res = await joinRoomTx(room.roomId, {
      uid: userProfile.uid,
      username: userProfile.username,
      score: 0,
      revealedCount: 0,
      result: "playing",
    }).catch((e) => { console.error(e); return "gone" as const; });
    if (res === "full") { toast.error("Cette partie est déjà complète."); return; }
    if (res === "gone") { toast.error("Cette partie n'existe plus."); return; }
    setSelectedRoomId(room.roomId);
    setActivePanel("game");
  };

  /** Y a-t-il un enjeu (partie réellement commencée) ? → pop-up « compte comme une défaite ». */
  const hasStakes = async (room: Room): Promise<boolean> => {
    if (!userProfile || room.status !== "playing") return false;
    if (room.mode !== "duel") return !!room.firstClick;
    try {
      const snap = await get(rtdbRef(rtdb, `liveRoom/${room.roomId}/state/${userProfile.uid}`));
      const st = snap.val();
      return !!st && (st.round ?? 0) === (room.round ?? 0) && (st.revealedCells?.length ?? 0) > 0;
    } catch { return true; }
  };

  const handleDeleteClick = async (roomId: string) => {
    const room = activeRooms.find((r) => r.roomId === roomId);
    if (room && (await hasStakes(room))) { setDeletingRoomId(roomId); return; }
    executeDelete(roomId, false);
  };

  const executeDelete = async (roomId: string, addDefeat: boolean = false) => {
    try {
      const room = activeRooms.find((r) => r.roomId === roomId);
      if (addDefeat && room && userProfile) {
        const other = Object.keys(room.players || {}).find((id) => id !== userProfile.uid);
        // En multijoueur, l'adversaire gagne par abandon (la room n'est pas supprimée sous ses pieds)
        if (other) {
          await finishRound(room.roomId, room.round ?? 0, { winner: room.mode === "coop" ? null : other, endReason: "surrender", surrenderedBy: userProfile.uid });
        }
        await markRecorded(room.roomId, userProfile.uid, room.round ?? 0, "lost").catch(() => {});
        await addGameToHistory(userProfile.uid, room, { ...createEmptyGame(room.gridConfig), result: "lost" }, 0);
        if (other) { await leaveRoom(room.roomId, userProfile.uid); }
      }

      const currentRoomId = useUiStore.getState().selectedRoomId;
      if (currentRoomId === roomId) {
        setSelectedRoomId(null);
        setActivePanel("lobby");
      }
      const stillThere = rooms.find((r) => r.roomId === roomId);
      const other = stillThere && userProfile ? Object.keys(stillThere.players || {}).find((id) => id !== userProfile.uid) : undefined;
      if (!(addDefeat && other)) await deleteRoom(roomId);
    } catch (e) {
      toast.error("Impossible de supprimer la partie (Permissions insuffisantes ?)");
      console.error(e);
    } finally {
      setDeletingRoomId(null);
    }
  };

  const handleLeave = async (roomId: string) => {
    if (userProfile) {
      await leaveRoom(roomId, userProfile.uid);
    }
  };

  const renderRoom = (room: Room) => {
    const ModeIcon = modeIcons[room.mode] || Crosshair;
    const playerCount = Object.keys(room.players || {}).length;
    const isCreator = room.createdBy === userProfile?.uid;
    const isInRoom = userProfile ? !!(room.players && room.players[userProfile.uid]) : false;
    const canJoin = room.status === "waiting" && playerCount < room.maxPlayers && !isInRoom;
    const creator = Object.values(room.players || {}).find((p) => p.uid === room.createdBy);
    const opponent = Object.values(room.players || {}).find((p) => p.uid !== room.createdBy);

    return (
      <div
        key={room.roomId}
        className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 transition hover:border-cyan-300/20 hover:bg-white/[0.06] sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-slate-900/80">
            <ModeIcon className="h-4 w-4 text-cyan-300" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-white">{modeLabels[room.mode] || room.mode}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusColors[room.status]}`}>
                {statusLabels[room.status]}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-slate-400">
              {room.mode === "duel" && opponent ? (
                <>
                  <Link to={`/profile/${creator?.uid}`} className="max-w-[96px] truncate text-cyan-300 hover:underline">
                    {creator?.username || "?"}
                  </Link>
                  <span className="mx-0.5 text-[10px] font-bold text-slate-500">VS</span>
                  <Link to={`/profile/${opponent.uid}`} className="max-w-[96px] truncate text-amber-300 hover:underline">
                    {opponent.username}
                  </Link>
                </>
              ) : creator ? (
                <Link to={`/profile/${creator.uid}`} className="max-w-[110px] truncate text-cyan-300 hover:underline">
                  {creator.username}
                </Link>
              ) : (
                "?"
              )}
              <span aria-hidden="true">·</span>
              <span className="shrink-0 font-mono tabular-nums">
                {room.gridConfig.width}×{room.gridConfig.height}
              </span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 font-mono tabular-nums">
                {playerCount}/{room.maxPlayers}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-auto">
          {isInRoom && room.roomId !== useUiStore.getState().selectedRoomId && (
            <button
              type="button"
              onClick={() => handleJoin(room)}
              className="rounded-lg border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-400/25"
            >
              <span className="flex items-center gap-1">
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Reprendre
              </span>
            </button>
          )}
          {canJoin && (
            <button
              type="button"
              onClick={() => handleJoin(room)}
              className="rounded-lg border border-cyan-300/30 bg-cyan-300/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/25"
            >
              <span className="flex items-center gap-1">
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Rejoindre
              </span>
            </button>
          )}
          {isCreator ? (
            <button
              type="button"
              onClick={() => handleDeleteClick(room.roomId)}
              className="grid h-8 w-8 place-items-center rounded-lg border border-red-400/25 bg-red-400/10 text-red-300 transition hover:bg-red-400/20"
              title="Supprimer la partie"
              aria-label="Supprimer la partie"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : isInRoom ? (
            <button
              type="button"
              onClick={() => handleLeave(room.roomId)}
              className="grid h-8 w-8 place-items-center rounded-lg border border-red-400/25 bg-red-400/10 text-red-300 transition hover:bg-red-400/20"
              title="Quitter la partie"
              aria-label="Quitter la partie"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {room.status === "playing" && !isInRoom && (
            <Link
              to={`/spectate/${room.roomId}`}
              className="grid h-8 w-8 place-items-center rounded-lg border border-white/15 bg-white/[0.06] text-slate-200 transition hover:bg-white/15"
              title="Observer en mode spectateur"
              aria-label="Observer la partie en mode spectateur"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    );
  };

  return (
    <section aria-label="Salon de jeu" className="tactical-panel rounded-[1.5rem] p-4">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-cyan-300" aria-hidden="true" />
          <h2 className="font-display text-base tracking-wide text-white">Salon de jeu</h2>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateRoomModal(true)}
          className="flex items-center gap-1.5 rounded-xl border border-cyan-300/30 bg-cyan-300/15 px-3 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-300/25"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Créer
        </button>
      </div>

      <div className="space-y-2">
        {(() => {
          const myRooms = activeRooms.filter((r) => userProfile && r.players && r.players[userProfile.uid] && r.status !== "finished");
          if (myRooms.length === 0) return null;
          return (
            <div className="mb-5">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                Mes parties
              </h3>
              <div className="space-y-2">
                {myRooms.map((room) => renderRoom(room))}
              </div>
            </div>
          );
        })()}

        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          Toutes les parties
        </h3>
        {activeRooms.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-slate-400">
            Aucune partie en cours.
            <br />
            Crée la première !
          </div>
        ) : (
          Object.entries((Object as any).groupBy(activeRooms, (r: Room) => r.createdBy)).map(([creatorId, creatorRooms]: [string, any]) => {
            if (!creatorRooms) return null;
            if (creatorRooms.length > 2) {
              const username =
                Object.values(creatorRooms[0].players || {}).find((p: any) => p.uid === creatorId)?.username || "Joueur";
              return (
                <details key={creatorId} className="group rounded-xl border border-white/[0.07] bg-white/[0.03]">
                  <summary className="flex cursor-pointer list-none items-center justify-between p-3 text-sm font-semibold text-white transition hover:bg-white/[0.04]">
                    <span>
                      Parties de {username} ({creatorRooms.length})
                    </span>
                    <ChevronDown
                      className="h-4 w-4 text-slate-400 transition-transform duration-200 group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="flex flex-col gap-2 p-2 pt-0">
                    {creatorRooms.map((room: Room) => renderRoom(room))}
                  </div>
                </details>
              );
            }
            return creatorRooms.map((room: Room) => renderRoom(room));
          })
        )}
      </div>

      {deletingRoomId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-room-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-sm rounded-[1.75rem] border border-red-500/35 bg-slate-950 p-6 shadow-2xl shadow-red-500/20 text-center">
            <h3 id="delete-room-title" className="mb-2 text-xl font-bold text-white">
              Supprimer la partie ?
            </h3>
            <p className="mb-6 text-sm text-slate-300">
              Attention ! Vous avez déjà commencé cette partie. La supprimer comptera comme une{" "}
              <strong className="text-red-400">DÉFAITE</strong>.
            </p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeletingRoomId(null)}
                className="rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => executeDelete(deletingRoomId, true)}
                className="rounded-xl border border-red-500/35 bg-red-500/20 px-5 py-2.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/30"
              >
                Oui, supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
