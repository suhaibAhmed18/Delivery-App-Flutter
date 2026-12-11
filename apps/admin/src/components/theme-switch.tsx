import { Monitor, Moon, Sun } from "lucide-react";
import { cookies } from "next/headers";

import { setTheme } from "@/app/actions/theme";
import { parseTheme, THEME_COOKIE, type Theme } from "@/lib/theme";

import { cn } from "./ui/cn";

const OPTIONS: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: "system", label: "Automatic", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

/** Automatic, light or dark; works without JavaScript too. */
export async function ThemeSwitch({ className }: { className?: string }) {
  const current = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <form action={setTheme} className={className}>
      <fieldset className="inline-flex rounded-full bg-surface p-1 shadow-card">
        <legend className="sr-only">Appearance</legend>
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="submit"
            name="theme"
            value={value}
            aria-pressed={current === value}
            title={label}
            className={cn(
              "inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-[13px] font-bold transition-colors",
              current === value ? "bg-foreground text-background" : "text-muted hover:text-foreground",
            )}
          >
            <Icon aria-hidden className="size-4" strokeWidth={2.25} />
            <span className="sr-only sm:not-sr-only">{label}</span>
          </button>
        ))}
      </fieldset>
    </form>
  );
}
