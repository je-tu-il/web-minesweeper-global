import type { UserProfile } from "@/types";
import { Trophy, Skull, TrendingUp } from "lucide-react";

interface PlayerStatsProps {
  profile: UserProfile;
}

export function PlayerStats({ profile }: PlayerStatsProps) {
  const { totalWins, totalLosses } = profile.stats || { totalWins: 0, totalLosses: 0 };
  const total = totalWins + totalLosses;
  const winRate = total > 0 ? Math.round((totalWins / total) * 100) : 0;

  return (
    <section
      aria-label="Statistiques personnelles"
      className="tactical-panel rounded-[1.5rem] p-4"
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200/80">
          Statistiques
        </h3>
        <span className="font-mono text-[11px] tabular-nums text-slate-400">
          {total} {total > 1 ? "parties" : "partie"}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <div className="flex flex-col items-center gap-1 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.05] p-3">
          <Trophy className="h-4 w-4 text-emerald-300" aria-hidden="true" />
          <span className="font-mono text-lg font-bold tabular-nums text-white">{totalWins}</span>
          <span className="text-[11px] font-medium text-slate-300">Victoires</span>
        </div>
        <div className="flex flex-col items-center gap-1 rounded-xl border border-red-400/15 bg-red-400/[0.05] p-3">
          <Skull className="h-4 w-4 text-red-300" aria-hidden="true" />
          <span className="font-mono text-lg font-bold tabular-nums text-white">{totalLosses}</span>
          <span className="text-[11px] font-medium text-slate-300">Défaites</span>
        </div>
        <div className="flex flex-col items-center gap-1 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] p-3">
          <TrendingUp className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <span className="font-mono text-lg font-bold tabular-nums text-white">{winRate}%</span>
          <span className="text-[11px] font-medium text-slate-300">Ratio</span>
        </div>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-slate-900"
        role="progressbar"
        aria-valuenow={winRate}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Taux de victoire : ${winRate}%`}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-500"
          style={{ width: `${winRate}%` }}
        />
      </div>
    </section>
  );
}
