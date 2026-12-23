import { useMemo } from "react";
import type { GridConfig } from "@/types";

interface MiniBoardProps {
  config: GridConfig;
  revealedCells: string[];
  flaggedCells: string[];
  explodedCellId?: string;
}

export function MiniBoard({ config, revealedCells, flaggedCells, explodedCellId }: MiniBoardProps) {
  const cells = useMemo(() => {
    return Array.from({ length: config.width * config.height }, (_, i) => {
      const x = i % config.width;
      const y = Math.floor(i / config.width);
      return `${x}:${y}`;
    });
  }, [config.width, config.height]);

  const revealedSet = useMemo(() => new Set(revealedCells), [revealedCells]);
  const flaggedSet = useMemo(() => new Set(flaggedCells), [flaggedCells]);

  const px = config.width <= 10 ? 12 : config.width <= 20 ? 8 : 4;

  return (
    <div
      role="img"
      aria-label={`Mini-plateau ${config.width} par ${config.height} : ${revealedCells.length} cases révélées, ${flaggedCells.length} drapeaux`}
      className="overflow-hidden rounded-xl border border-white/10 bg-slate-950 p-1.5 shadow-inner transition-all duration-300"
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${config.width}, ${px}px)`,
        gap: "1px",
        width: "fit-content",
      }}
    >
      {cells.map((id) => {
        const isRevealed = revealedSet.has(id);
        const isFlagged = flaggedSet.has(id);
        const isExploded = explodedCellId === id;

        let bg = "bg-slate-600/80";
        if (isExploded) bg = "bg-red-500";
        else if (isRevealed) bg = "bg-slate-900";
        else if (isFlagged) bg = "bg-amber-400";

        return (
          <div
            key={id}
            className={`rounded-[1px] ${bg}`}
            style={{ width: px, height: px }}
          />
        );
      })}
    </div>
  );
}
