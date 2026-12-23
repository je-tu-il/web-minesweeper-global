import { useState, useEffect, useMemo } from "react";
import { getAllUsers } from "@/lib/firestore";
import { useAuth } from "@/contexts/AuthContext";
import type { UserProfile } from "@/types";
import { Crown, Medal, Award, Users, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { AuthBar } from "@/components/AuthBar";

const MEDAL_COLORS: Record<number, { bg: string; text: string; ring: string; icon: typeof Crown }> = {
  0: { bg: "border-amber-400/35 bg-gradient-to-br from-amber-400/12 to-amber-500/5", text: "text-amber-300", ring: "ring-amber-400/50", icon: Crown },
  1: { bg: "border-slate-300/35 bg-gradient-to-br from-slate-300/12 to-slate-400/5", text: "text-slate-200", ring: "ring-slate-300/50", icon: Medal },
  2: { bg: "border-orange-400/35 bg-gradient-to-br from-orange-400/12 to-orange-500/5", text: "text-orange-300", ring: "ring-orange-400/50", icon: Award },
};

export default function Community() {
  const { userProfile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getAllUsers()
      .then(setUsers)
      .finally(() => setLoading(false));
  }, []);

  const ranked = useMemo(() => {
    return users
      .filter((u) => u.username)
      .map((u) => {
        const w = u.stats?.totalWins ?? 0;
        const l = u.stats?.totalLosses ?? 0;
        const total = w + l;
        const rate = total > 0 ? w / total : 0;
        return { ...u, rate, total, w, l };
      })
      .sort((a, b) => (b.rate - a.rate !== 0 ? b.rate - a.rate : b.w - a.w));
  }, [users]);

  return (
    <div className="relative min-h-screen bg-[#050911] text-slate-100 flex flex-col">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(34,211,238,0.12),transparent_30%),radial-gradient(circle_at_80%_15%,rgba(245,158,11,0.10),transparent_28%)]" />
      <div className="tactical-grid-bg pointer-events-none fixed inset-0 opacity-60" />

      <div className="relative mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
        <AuthBar />
      </div>

      <main className="relative flex-1 container mx-auto max-w-4xl py-8 px-4 flex flex-col items-center">
        <div className="mb-4 w-full max-w-2xl">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 transition hover:text-cyan-300">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Retour au lobby
          </Link>
        </div>

        <div className="mb-8 text-center">
          <div className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-400/10 text-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.15)]">
            <Users className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="mb-2 font-display text-3xl tracking-tight text-white sm:text-4xl">Communauté</h1>
          <p className="text-sm text-slate-300">Classement officiel par taux de victoire</p>
        </div>

        <div className="tactical-panel w-full max-w-2xl rounded-[1.75rem] p-3">
          {loading ? (
            <div className="flex items-center justify-center py-24">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
            </div>
          ) : ranked.length === 0 ? (
            <p className="py-24 text-center text-slate-400">Aucun joueur inscrit pour le moment.</p>
          ) : (
            <div className="space-y-2 p-1">
              {ranked.map((player, idx) => {
                const isMe = player.uid === userProfile?.uid;
                const medal = MEDAL_COLORS[idx];
                const rateStr = (player.rate * 100).toFixed(1);
                const MedalIcon = medal?.icon;

                return (
                  <Link
                    to={`/profile/${player.uid}`}
                    key={player.uid}
                    className={`group flex items-center gap-4 rounded-2xl border px-4 py-3.5 sm:px-5 transition ${
                      medal
                        ? `${medal.bg} hover:brightness-110`
                        : isMe
                        ? "border-cyan-400/25 bg-cyan-400/[0.08] hover:bg-cyan-400/15"
                        : "border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.06]"
                    }`}
                  >
                    <div
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-black ${
                        medal ? `${medal.text} bg-white/[0.08]` : "bg-white/[0.05] text-slate-400"
                      }`}
                    >
                      {MedalIcon ? <MedalIcon className="h-5 w-5" aria-hidden="true" /> : `#${idx + 1}`}
                    </div>

                    <div
                      className={`grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full ring-2 ${
                        medal ? medal.ring : "ring-white/10"
                      } bg-gradient-to-br from-slate-700 to-slate-800 text-base font-bold text-white shadow-lg`}
                    >
                      {player.avatarUrl ? (
                        <img src={player.avatarUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        (player.username[0] ?? "?").toUpperCase()
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`truncate text-base font-bold ${medal ? medal.text : "text-white"}`}>
                          {player.username}
                        </span>
                        {isMe && (
                          <span className="rounded bg-cyan-400/20 px-2 py-0.5 text-[10px] font-black tracking-wider text-cyan-200">
                            VOUS
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2.5 font-mono text-xs font-medium text-slate-400">
                        <span>
                          <span className="text-emerald-300">{player.w}W</span>
                          <span className="mx-1 text-slate-500">/</span>
                          <span className="text-red-300">{player.l}L</span>
                        </span>
                        <span aria-hidden="true">•</span>
                        <span>{player.total} parties</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end justify-center">
                      <span
                        className={`font-mono text-xl font-black tabular-nums tracking-tight sm:text-2xl ${
                          medal ? medal.text : player.rate >= 0.6 ? "text-emerald-300" : "text-amber-200"
                        }`}
                      >
                        {rateStr}%
                      </span>
                      <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Win Rate
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
