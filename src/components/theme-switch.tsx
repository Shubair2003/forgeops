"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { THEME_COOKIE, type ThemePref } from "@/lib/theme";

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

/**
 * Light, dark, or follow the computer. "System" leaves data-theme unset, so the
 * CSS follows prefers-color-scheme and changes live when the computer switches.
 */
export function ThemeSwitch({ initial, compact = false }: { initial: ThemePref; compact?: boolean }) {
  const [pref, setPref] = useState<ThemePref>(initial);

  function choose(next: ThemePref) {
    setPref(next);
    const root = document.documentElement;
    if (next === "system") delete root.dataset.theme;
    else root.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <div role="radiogroup" aria-label="Appearance" className={cn("inline-flex shrink-0 rounded-lg border border-border bg-surface-2 p-0.5", compact ? "gap-0" : "gap-0.5")}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={compact ? `${label} theme` : undefined}
            title={compact ? (value === "system" ? "Match this computer's light or dark setting" : `${label} theme`) : undefined}
            onClick={() => choose(value)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-md text-fg-faint transition-colors hover:text-fg",
              compact ? "h-6 w-7" : "h-8 px-3 text-[12.5px]",
              selected && "bg-surface text-fg shadow-sm ring-1 ring-border",
            )}
          >
            <Icon size={compact ? 13 : 14} />
            {compact ? null : label}
          </button>
        );
      })}
    </div>
  );
}
