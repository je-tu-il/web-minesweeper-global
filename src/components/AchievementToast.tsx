import { useEffect, useState } from "react";
import { getAchievementDef } from "@/lib/achievements";
import { TIER_COLORS, type AchievementTier } from "@/types";
import { AchievementVectorIcon } from "@/components/AchievementIcon";

interface AchievementToastProps {
  achievementIds: string[];
  onDone: () => void;
}

const tierGlows: Record<AchievementTier, string> = {
  bronze: "shadow-[0_0_30px_rgba(205,127,50,0.35)]",
  silver: "shadow-[0_0_30px_rgba(192,192,192,0.35)]",
  gold: "shadow-[0_0_32px_rgba(255,215,0,0.4)]",
  diamond: "shadow-[0_0_40px_rgba(185,242,255,0.45)]",
};

export function AchievementToast({ achievementIds, onDone }: AchievementToastProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (currentIndex >= achievementIds.length) {
      onDone();
      return;
    }

    setVisible(true);
    const hideTimer = setTimeout(() => setVisible(false), 2800);
    const nextTimer = setTimeout(() => setCurrentIndex((i) => i + 1), 3200);

    return () => {
      clearTimeout(hideTimer);
      clearTimeout(nextTimer);
    };
  }, [currentIndex, achievementIds.length, onDone]);

  if (currentIndex >= achievementIds.length) return null;

  const achievement = getAchievementDef(achievementIds[currentIndex]);
  if (!achievement) return null;

  const tierColor = TIER_COLORS[achievement.tier];
  const glow = tierGlows[achievement.tier];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 z-[100] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2"
    >
      <div
        className={`flex items-center gap-4 rounded-2xl border bg-slate-950/95 px-5 py-4 backdrop-blur-xl transition-all duration-500 ${glow} ${
          visible ? "translate-y-0 opacity-100 scale-100" : "translate-y-4 opacity-0 scale-95"
        }`}
        style={{ borderColor: `${tierColor}55` }}
      >
        <div
          className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border"
          style={{ backgroundColor: `${tierColor}18`, borderColor: `${tierColor}40`, color: tierColor }}
        >
          <AchievementVectorIcon id={achievement.id} tier={achievement.tier} className="h-6 w-6" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: tierColor }}>
            Succès débloqué
          </p>
          <p className="truncate text-base font-bold text-white">{achievement.name}</p>
          <p className="text-xs text-slate-300">{achievement.description}</p>
        </div>

        <div
          className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
          style={{ backgroundColor: `${tierColor}20`, color: tierColor }}
        >
          {achievement.tier}
        </div>
      </div>
    </div>
  );
}
