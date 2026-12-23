import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Bomb } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-[#050911] px-4 text-slate-100">
      <div className="tactical-grid-bg pointer-events-none fixed inset-0 opacity-60" />
      <div className="tactical-panel relative w-full max-w-md rounded-[1.75rem] p-8 text-center">
        <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-red-400/30 bg-red-400/15 text-red-300">
          <Bomb className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mb-2 font-display text-5xl text-white">404</h1>
        <p className="mb-6 text-base text-slate-300">Zone introuvable — secteur non cartographié.</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-6 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-200"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Retour au lobby
        </Link>
      </div>
    </main>
  );
};

export default NotFound;
