import { useAuth } from "@/contexts/AuthContext";
import { Bomb, LogOut, Shield, Users } from "lucide-react";
import { Link } from "react-router-dom";

export function AuthBar() {
  const { user, userProfile, isLoading, signInWithGoogle, logout } = useAuth();

  if (isLoading) {
    return (
      <header className="tactical-panel mb-4 flex items-center justify-between rounded-2xl px-4 py-3 sm:px-5">
        <Link to="/" className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-300 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.28)]">
            <Bomb className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="font-display text-base tracking-wide text-white sm:text-lg">
            Minesweeper Global
          </span>
        </Link>
        <div className="h-8 w-32 animate-pulse rounded-xl bg-white/10" aria-hidden="true" />
      </header>
    );
  }

  if (!user || !userProfile) {
    return (
      <header className="tactical-panel mb-4 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
        <Link to="/" className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-300 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.28)]">
            <Bomb className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="font-display text-base tracking-wide text-white sm:text-lg">
            Minesweeper Global
          </span>
        </Link>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="rounded-xl border border-cyan-300/30 bg-cyan-300/15 px-4 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/25"
        >
          Se connecter avec Google
        </button>
      </header>
    );
  }

  const initial = (userProfile.username || user.displayName || "?")[0].toUpperCase();
  const { totalWins, totalLosses } = userProfile.stats || { totalWins: 0, totalLosses: 0 };

  return (
    <header className="tactical-panel mb-4 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
      <Link
        to="/"
        className="group flex min-w-0 items-center gap-3 transition-transform duration-150 hover:scale-[1.01]"
      >
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-300 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.25)] transition-shadow group-hover:shadow-[0_0_26px_rgba(34,211,238,0.4)]">
          <Bomb className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.26em] text-cyan-200/80 transition-colors group-hover:text-cyan-200">
            Minesweeper Global
          </p>
          <p className="truncate text-sm font-bold text-white">
            {userProfile.username || "Sans pseudo"}
          </p>
        </div>
      </Link>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <div
          className="hidden items-center gap-2 rounded-xl border border-white/[0.08] bg-slate-950/60 px-3 py-1.5 font-mono text-xs font-semibold tabular-nums sm:flex"
          aria-label={`${totalWins} victoires, ${totalLosses} défaites`}
        >
          <span className="text-emerald-300">{totalWins}W</span>
          <span className="text-slate-500">/</span>
          <span className="text-red-300">{totalLosses}L</span>
        </div>

        <Link
          to="/community"
          className="grid h-9 w-9 place-items-center rounded-xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-200 transition hover:bg-cyan-300/20 hover:border-cyan-300/40"
          title="Communauté"
          aria-label="Communauté"
        >
          <Users className="h-4 w-4" aria-hidden="true" />
        </Link>

        {userProfile.role === "admin" && (
          <Link
            to="/admin"
            className="grid h-9 w-9 place-items-center rounded-xl border border-amber-300/25 bg-amber-300/10 text-amber-200 transition hover:bg-amber-300/20 hover:border-amber-300/40"
            title="Administration"
            aria-label="Dashboard Admin"
          >
            <Shield className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}

        <div className="relative">
          <Link
            to="/profile"
            className="grid h-9 w-9 overflow-hidden place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 text-sm font-bold text-slate-950 ring-2 ring-cyan-300/30 transition hover:scale-105 hover:ring-cyan-300/60"
            title="Mon Profil"
            aria-label="Mon Profil"
          >
            {userProfile.avatarUrl ? (
              <img
                src={userProfile.avatarUrl}
                alt={`Avatar de ${userProfile.username || "utilisateur"}`}
                className="h-full w-full object-cover"
              />
            ) : (
              initial
            )}
          </Link>
          <span
            className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#050911] bg-emerald-400"
            title="En ligne"
            aria-label="En ligne"
          />
        </div>

        <button
          type="button"
          onClick={logout}
          className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 transition hover:bg-red-500/15 hover:border-red-400/30 hover:text-red-200"
          title="Déconnexion"
          aria-label="Déconnexion"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
