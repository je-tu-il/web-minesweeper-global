import { useEffect, useState } from "react";
import { subscribeLeaderboard } from "@/lib/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { type LeaderboardEntry } from "@/types";
import { Award, Clock, Crown, Medal, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { useUiStore } from "@/store/uiStore";

const DIFFICULTIES = ["beginner", "intermediate", "expert"] as const;
const LABELS: Record<string, string> = {
  beginner: "Débutant",
  intermediate: "Intermédiaire",
  expert: "Expert",
};

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function Leaderboard() {
  const { userProfile } = useAuth();
  const [tab, setTab] = useState<string>("beginner");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    const unsub = subscribeLeaderboard(tab, setEntries, 20);
    return unsub;
  }, [tab]);

  return (
    <section
      aria-label="Classement mondial"
      className="tactical-panel rounded-[1.5rem] p-4"
    >
      <div className="mb-3 flex items-center gap-2">
        <Crown className="h-5 w-5 text-amber-300" aria-hidden="true" />
        <h2 className="font-display text-base tracking-wide text-white">Classement</h2>
      </div>

      {/* Tabs */}
      <div className="mb-3 flex gap-1 rounded-xl border border-white/[0.06] bg-slate-950/60 p-1" role="tablist" aria-label="Difficulté du classement">
        {DIFFICULTIES.map((d) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={tab === d}
            onClick={() => setTab(d)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
              tab === d
                ? "bg-amber-400/20 text-amber-200 shadow-inner"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {LABELS[d]}
          </button>
        ))}
      </div>

      {/* Entries */}
      <div className="space-y-1.5 max-h-80 overflow-y-auto pr-0.5">
        {entries.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">Aucun score enregistré.</p>
        ) : (
          entries.map((entry, i) => {
            const isMe = entry.uid === userProfile?.uid;
            return (
              <div
                key={entry.id || `${entry.uid}-${entry.time}-${i}`}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 transition ${
                  isMe
                    ? "border-cyan-300/30 bg-cyan-300/[0.08]"
                    : "border-white/[0.04] bg-white/[0.03] hover:bg-white/[0.06]"
                }`}
              >
                {/* Rang */}
                <div className="grid h-6 w-6 shrink-0 place-items-center text-xs font-bold">
                  {i === 0 ? (
                    <Crown className="h-4 w-4 text-amber-300" aria-label="1er" />
                  ) : i === 1 ? (
                    <Medal className="h-4 w-4 text-slate-200" aria-label="2e" />
                  ) : i === 2 ? (
                    <Award className="h-4 w-4 text-orange-400" aria-label="3e" />
                  ) : (
                    <span className="font-mono tabular-nums text-slate-400">{i + 1}</span>
                  )}
                </div>

                {/* Pseudo */}
                <div className="flex flex-1 items-center gap-2 overflow-hidden">
                  <Link
                    to={`/profile/${entry.uid}`}
                    className={`truncate text-sm font-medium hover:underline ${
                      isMe ? "text-cyan-200" : "text-white"
                    }`}
                  >
                    {entry.username}
                  </Link>
                  {!isMe && userProfile && (
                    <button
                      type="button"
                      onClick={() =>
                        useUiStore.getState().setActivePrivateChat({ uid: entry.uid, username: entry.username })
                      }
                      className="rounded p-1 text-slate-400 transition hover:bg-white/10 hover:text-cyan-300"
                      title={`Discuter avec ${entry.username}`}
                      aria-label={`Envoyer un message à ${entry.username}`}
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Temps */}
                <div className="flex items-center gap-1 text-xs">
                  <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  <span className="font-mono font-semibold tabular-nums text-amber-200">
                    {formatTime(entry.time)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
