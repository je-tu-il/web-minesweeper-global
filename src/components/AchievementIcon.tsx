import type { ComponentProps } from "react";
import {
  Award,
  Bomb,
  Calendar,
  CloudRain,
  Compass,
  Crown,
  Eye,
  Flag,
  Flame,
  Gem,
  HelpCircle,
  Hourglass,
  Medal,
  Moon,
  ShieldCheck,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Zap,
} from "lucide-react";
import type { AchievementTier } from "@/types";

export function MineSvg({ className = "h-4 w-4", ...props }: ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="5.5" fill="currentColor" />
      <path
        d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.28 5.28l2.12 2.12M16.6 16.6l2.12 2.12M18.72 5.28l-2.12 2.12M7.4 16.6l-2.12 2.12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="10.2" cy="10.2" r="1.4" fill="rgba(255,255,255,0.65)" />
    </svg>
  );
}

export function FlagSvg({ className = "h-4 w-4", ...props }: ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path
        d="M6 3v18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M6.5 4.2l11.2 4.1c.6.22.6 1.08 0 1.3L6.5 13.7V4.2z"
        fill="currentColor"
      />
    </svg>
  );
}

export function TierBadgeIcon({
  tier,
  className = "h-4 w-4",
}: {
  tier: AchievementTier;
  className?: string;
}) {
  switch (tier) {
    case "diamond":
      return <Gem className={className} aria-hidden="true" />;
    case "gold":
      return <Crown className={className} aria-hidden="true" />;
    case "silver":
      return <Medal className={className} aria-hidden="true" />;
    case "bronze":
    default:
      return <Award className={className} aria-hidden="true" />;
  }
}

export function AchievementCategoryIcon({
  category,
  className = "h-5 w-5",
}: {
  category: "disarm" | "purist" | "speed" | "streak" | "total" | "playtime";
  className?: string;
}) {
  switch (category) {
    case "disarm":
      return <Trophy className={className} aria-hidden="true" />;
    case "purist":
      return <Flag className={className} aria-hidden="true" />;
    case "speed":
      return <Zap className={className} aria-hidden="true" />;
    case "streak":
      return <Flame className={className} aria-hidden="true" />;
    case "total":
      return <ShieldCheck className={className} aria-hidden="true" />;
    case "playtime":
      return <Timer className={className} aria-hidden="true" />;
  }
}

export function AchievementVectorIcon({
  id,
  tier,
  hidden = false,
  className = "h-6 w-6",
}: {
  id: string;
  tier?: AchievementTier;
  hidden?: boolean;
  className?: string;
}) {
  if (hidden) {
    return <HelpCircle className={className} aria-hidden="true" />;
  }

  switch (id) {
    case "win_beginner":
    case "win_intermediate":
    case "win_expert":
    case "win_custom_hard":
      return <TierBadgeIcon tier={tier || "gold"} className={className} />;
    case "no_flag":
    case "no_flag_beginner":
    case "no_flag_intermediate":
    case "no_flag_expert":
      return <Flag className={className} aria-hidden="true" />;
    case "click_revealed":
      return <Sparkles className={className} aria-hidden="true" />;
    case "speed_30":
    case "speed_beginner":
      return <Zap className={className} aria-hidden="true" />;
    case "speed_10":
    case "speed_intermediate":
    case "speed_expert":
    case "win_streak_3":
      return <Flame className={className} aria-hidden="true" />;
    case "win_streak_5":
    case "win_streak_10":
      return <Crown className={className} aria-hidden="true" />;
    case "win_total_50":
    case "win_total_100":
      return <Trophy className={className} aria-hidden="true" />;
    case "first_duel_win":
      return <Swords className={className} aria-hidden="true" />;
    case "first_spectate":
      return <Eye className={className} aria-hidden="true" />;
    case "playtime_1h":
    case "playtime_10h":
      return <Timer className={className} aria-hidden="true" />;
    case "playtime_100h":
      return <Hourglass className={className} aria-hidden="true" />;
    case "boom_chain":
      return <CloudRain className={className} aria-hidden="true" />;
    case "sweep":
      return <ShieldCheck className={className} aria-hidden="true" />;
    case "sunday_player":
      return <Calendar className={className} aria-hidden="true" />;
    case "insomniac":
      return <Moon className={className} aria-hidden="true" />;
    case "kamikaze":
    case "mystere_boom_first_click":
      return <Bomb className={className} aria-hidden="true" />;
    case "mystere_egirl":
      return <Sparkles className={className} aria-hidden="true" />;
    case "mystere_1":
      return <Compass className={className} aria-hidden="true" />;
    default:
      return <Award className={className} aria-hidden="true" />;
  }
}
