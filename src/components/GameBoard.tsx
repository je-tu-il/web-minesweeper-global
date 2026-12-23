import { useGameStore } from "@/store/gameStore";
import { resultLabel } from "@/lib/gameEngine";
import { Check, Flag, Hourglass, HelpCircle, Skull, Timer, Trophy, Zap } from "lucide-react";
import React, { useMemo, useRef, useEffect, useState } from "react";
import type { Cell, GridConfig, GameResult } from "@/types";
import { FlagSvg, MineSvg } from "@/components/AchievementIcon";

interface GameBoardProps {
  onCellClick: (cellId: string) => void;
  onCellRightClick: (cellId: string) => void;
  disabled?: boolean;
  isSpectator?: boolean;
  customCells?: Cell[];
  customConfig?: GridConfig;
  customResult?: GameResult;
  customExplodedCellId?: string;
  customTimer?: number;
  lowPerf?: boolean;
}

/* High-contrast tactical palette for Minesweeper numbers on dark surface */
const NUMBER_COLORS: Record<number, string> = {
  1: "#38bdf8",
  2: "#4ade80",
  3: "#f87171",
  4: "#a78bfa",
  5: "#fbbf24",
  6: "#2dd4bf",
  7: "#e2e8f0",
  8: "#94a3b8",
};

interface CellComponentProps {
  cell: Cell;
  cellSize: number;
  isExploded: boolean;
  disabled: boolean;
  isGameOver: boolean;
  lowPerf: boolean;
  onCellClick: (cellId: string) => void;
  onCellRightClick: (cellId: string) => void;
}

const CellComponent = React.memo(({ cell, cellSize, isExploded, disabled, isGameOver, lowPerf, onCellClick, onCellRightClick }: CellComponentProps) => {
  const isRevealed = cell.status === "revealed";
  const isMine = cell.hasMine;
  const num = cell.adjacentMines;
  const isMineWithFlag = isMine && isRevealed && cell.mark === "flag";
  const isMineNoFlag = isMine && isRevealed && cell.mark !== "flag";

  const iconSize = cellSize > 34 ? "h-4 w-4" : "h-3.5 w-3.5";

  const stateDescription = isRevealed
    ? isMine
      ? isMineWithFlag
        ? "mine désamorcée"
        : "mine"
      : num > 0
      ? `${num} mines adjacentes`
      : "case vide"
    : cell.mark === "flag"
    ? "drapeau"
    : cell.mark === "question"
    ? "marque interrogation"
    : "cachée";

  return (
    <button
      type="button"
      onClick={() => !disabled && onCellClick(cell.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!disabled) onCellRightClick(cell.id);
      }}
      disabled={disabled || isGameOver}
      style={{
        width: cellSize,
        height: cellSize,
        fontSize: cellSize > 34 ? 16 : 13,
        color: isRevealed && !isMine && num > 0 ? NUMBER_COLORS[num] : undefined,
      }}
      className={[
        "relative select-none font-mono font-bold flex items-center justify-center rounded-md focus-visible:z-20",
        !lowPerf && "transition-all duration-150",
        // Hidden cell: beveled tactical tile
        !isRevealed && [
          lowPerf
            ? "bg-slate-700 border border-slate-600"
            : "bg-gradient-to-br from-slate-700/95 to-slate-800/95 border border-slate-500/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_2px_4px_rgba(0,0,0,0.45)]",
          !disabled && !lowPerf && "hover:from-slate-600 hover:to-slate-700 hover:border-cyan-400/80 hover:shadow-[0_0_12px_rgba(34,211,238,0.28)] active:scale-95 active:shadow-inner",
          !disabled && lowPerf && "hover:bg-slate-600",
        ].filter(Boolean).join(" "),
        // Revealed safe cell
        isRevealed && !isMine && (lowPerf ? "bg-[#090f1d] border border-white/[0.06]" : "bg-[#090f1d] border border-white/[0.06] shadow-[inset_0_2px_5px_rgba(0,0,0,0.65)]"),
        // Exploded mine
        isExploded && (lowPerf ? "bg-red-600 border border-red-400 text-white" : "bg-red-500 border border-red-300 text-white shadow-[0_0_18px_rgba(239,68,68,0.65)] z-10 scale-105"),
        // Correctly flagged mine on game over
        isMineWithFlag && !isExploded && (lowPerf ? "bg-emerald-700/60 border border-emerald-500/50 text-emerald-200" : "bg-emerald-500/25 border border-emerald-400/50 shadow-[inset_0_2px_5px_rgba(0,0,0,0.7)] text-emerald-300"),
        // Unflagged mine on game over
        isMineNoFlag && !isExploded && (lowPerf ? "bg-red-700/50 border border-red-500/50 text-red-200" : "bg-red-500/35 border border-red-500/50 shadow-[inset_0_2px_5px_rgba(0,0,0,0.7)] text-red-200"),
        // Cursor state
        disabled || isGameOver ? "cursor-default" : "cursor-pointer",
        disabled && !isGameOver ? "opacity-80" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-label={`Cellule ${cell.x + 1},${cell.y + 1} (${stateDescription})`}
    >
      {isRevealed ? (
        isMine ? (
          isMineWithFlag ? (
            <Check className={iconSize} strokeWidth={2.75} aria-hidden="true" />
          ) : (
            <MineSvg className={iconSize} />
          )
        ) : num > 0 ? (
          <span className="flex items-center justify-center font-extrabold leading-none">{num}</span>
        ) : null
      ) : cell.mark === "flag" ? (
        <FlagSvg className={`${iconSize} text-rose-400 drop-shadow-[0_0_4px_rgba(244,63,94,0.45)]`} />
      ) : cell.mark === "question" ? (
        <HelpCircle className={`${iconSize} text-amber-300`} strokeWidth={2.4} aria-hidden="true" />
      ) : null}
    </button>
  );
});

export function GameBoard({
  onCellClick,
  onCellRightClick,
  disabled = false,
  isSpectator = false,
  customCells,
  customConfig,
  customResult,
  customExplodedCellId,
  customTimer,
  lowPerf = false,
}: GameBoardProps) {
  const store = useGameStore();
  const game = customCells ? {
    cells: customCells,
    config: customConfig!,
    result: customResult || "playing",
    explodedCellId: customExplodedCellId
  } : store.game;
  const timer = customTimer !== undefined ? customTimer : store.timer;
  const { cells, config, result, explodedCellId } = game;

  const revealedCount = useMemo(() => cells.filter((c) => c.status === "revealed").length, [cells]);
  const flagsCount = useMemo(() => cells.filter((c) => c.mark === "flag").length, [cells]);
  const safeCells = config.width * config.height - config.mines;
  const progressPct = safeCells > 0 ? Math.min(100, Math.round((revealedCount / safeCells) * 100)) : 0;

  const minutes = Math.floor(timer / 60);
  const seconds = timer % 60;

  // Auto-reduce perf on large grids
  const isLargeGrid = config.width * config.height > 600;
  const effectiveLowPerf = lowPerf || isLargeGrid;

  const cellSize = config.width <= 9 ? 42 : config.width <= 16 ? 34 : 28;

  const containerRef = useRef<HTMLDivElement>(null);
  const [baseScale, setBaseScale] = useState(1);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const availableWidth = entry.contentRect.width;
        const boardWidth = config.width * cellSize + (config.width - 1) * 2;
        const scaleWidth = boardWidth > availableWidth ? availableWidth / boardWidth : 1;
        setBaseScale(Math.min(scaleWidth, 1));
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [config.width, config.height, cellSize]);

  return (
    <section
      aria-label="Plateau de démineur"
      className="tactical-panel rounded-[1.75rem] p-4 sm:p-5 w-full"
    >
      {/* HUD Stats Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-slate-950/75 px-3 py-1.5 text-sm shadow-inner"
            title="Temps écoulé"
          >
            <Timer className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums text-white">
              {minutes}:{seconds.toString().padStart(2, "0")}
            </span>
          </div>
          <div
            className="flex items-center gap-2 rounded-xl border border-amber-400/20 bg-slate-950/75 px-3 py-1.5 text-sm shadow-inner"
            title="Drapeaux posés / Mines totales"
          >
            <Flag className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums text-slate-200">
              {flagsCount}/{config.mines}
            </span>
          </div>
          <div
            className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-slate-950/75 px-3 py-1.5 text-sm shadow-inner"
            title="Progression des cases sûres"
          >
            <Zap className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums text-slate-200">
              {revealedCount}/{safeCells}
            </span>
            <span className="text-xs font-mono text-emerald-300/80 hidden sm:inline">
              ({progressPct}%)
            </span>
          </div>
        </div>

        {result !== "playing" && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-2 rounded-xl px-4 py-1.5 text-sm font-bold ${
              result === "won"
                ? "border border-emerald-400/35 bg-emerald-400/15 text-emerald-200 shadow-[0_0_20px_rgba(52,211,153,0.18)]"
                : "border border-red-400/35 bg-red-400/15 text-red-200 shadow-[0_0_20px_rgba(248,113,113,0.18)]"
            }`}
          >
            {result === "won" ? (
              <Trophy className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Skull className="h-4 w-4" aria-hidden="true" />
            )}
            {resultLabel(result)}
          </div>
        )}
      </div>

      {/* Subtle progress bar */}
      <div className="mb-4 h-1 w-full overflow-hidden rounded-full bg-slate-900/90">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            result === "lost"
              ? "bg-red-500"
              : result === "won"
              ? "bg-emerald-400"
              : "bg-gradient-to-r from-cyan-400 to-emerald-400"
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Grid */}
      <div className="relative flex justify-center w-full" ref={containerRef}>
        {disabled && game.result === "playing" && !isSpectator && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-slate-950/35 backdrop-blur-[2px]">
            <div className="flex items-center gap-2 rounded-full border border-amber-300/25 bg-slate-900/90 px-4 py-2 text-sm font-bold text-amber-200 shadow-xl backdrop-blur">
              <Hourglass className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>Tour de l'adversaire…</span>
            </div>
          </div>
        )}

        <div
          className={`mx-auto origin-top rounded-xl bg-slate-950/80 p-1.5 border border-white/[0.06] shadow-inner ${
            !effectiveLowPerf ? "transition-transform duration-200" : ""
          }`}
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${config.width}, ${cellSize}px)`,
            gap: "2px",
            width: "fit-content",
            transform: `scale(${baseScale})`,
          }}
        >
          {cells.map((cell) => (
            <CellComponent
              key={cell.id}
              cell={cell}
              cellSize={cellSize}
              isExploded={explodedCellId === cell.id}
              disabled={disabled}
              isGameOver={result !== "playing"}
              lowPerf={effectiveLowPerf}
              onCellClick={onCellClick}
              onCellRightClick={onCellRightClick}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
