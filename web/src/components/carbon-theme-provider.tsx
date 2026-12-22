import { createSignal, createEffect, createContext, useContext, on, onMount, onCleanup, type JSX } from "solid-js";
import { createRef } from "@/lib/solid-ref";
import { GlobalTheme } from "@/carbon";

// Same themes as the LXC dashboard: pure white in light mode, Gray 100 in dark mode.
type DashTheme = "white" | "g100";

type ThemeContextValue = {
  theme: DashTheme;
  isDark: boolean;
  toggleTheme: () => void;
};

// v2 holds only a choice made with the theme button (the first key held an automatic "white").
// KEEP IN SYNC with public/theme-init.js, which applies a saved dark theme before the first paint.
const STORAGE_KEY = "kmerhosting-dash-theme-v2";
const ThemeContext = createContext<ThemeContextValue | null>(null);

function preferredTheme(): DashTheme {
  if (typeof window === "undefined") return "white";
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "white" || saved === "g100") return saved;
  // Earlier versions saved g10/g90; keep the user's light or dark choice.
  if (saved === "g10") return "white";
  if (saved === "g90") return "g100";
  // The dashboard defaults to light. Dark is used only after an explicit user choice.
  return "white";
}

export function CarbonThemeProvider(props: { children: JSX.Element }) {
  // Keep the server render and the browser's first render identical. Reading
  // localStorage in the state initializer can otherwise cause a hydration
  // mismatch for users who saved dark mode.
  const [theme, setTheme] = createSignal<DashTheme>("white");
  const hydratedRef = createRef(false);

  onMount(() => {
    const timer = window.setTimeout(() => {
      const savedTheme = preferredTheme();
      hydratedRef.current = true;
      setTheme(savedTheme);
      document.documentElement.dataset.carbonTheme = savedTheme;
      document.documentElement.style.colorScheme = savedTheme === "g100" ? "dark" : "light";
    }, 0);
    onCleanup(() => window.clearTimeout(timer));
  });

  createEffect(on([theme], () => {
    if (!hydratedRef.current) return;
    document.documentElement.dataset.carbonTheme = theme();
    document.documentElement.style.colorScheme = theme() === "g100" ? "dark" : "light";
    window.localStorage.setItem(STORAGE_KEY, theme());
  }));

  // Getters: whatever reads the theme from the context follows changes.
  const value: ThemeContextValue = {
    get theme() {
      return theme();
    },
    get isDark() {
      return theme() === "g100";
    },
    toggleTheme: () => setTheme((current) => (current === "g100" ? "white" : "g100")),
  };

  return (
    <ThemeContext.Provider value={value}>
      <GlobalTheme theme={theme()}>{props.children}</GlobalTheme>
    </ThemeContext.Provider>
  );
}

export function useDashTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useDashTheme must be used inside CarbonThemeProvider");
  return value;
}
