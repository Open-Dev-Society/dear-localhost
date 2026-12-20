"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("newsforum-theme", dark ? "dark" : "light");
    } catch {}
  }
  if (compact) {
    return (
      <button
        type="button"
        className="icon-btn"
        onClick={toggle}
        aria-label="Toggle light or dark mode"
        title="Toggle light or dark mode"
      >
        <Moon aria-hidden className="dark:hidden" size={18} />
        <Sun aria-hidden className="hidden dark:block" size={18} />
      </button>
    );
  }
  return (
    <button type="button" className="theme-option" onClick={toggle}>
      <Moon aria-hidden className="dark:hidden" size={17} />
      <Sun aria-hidden className="hidden dark:block" size={17} />
      <span className="dark:hidden">Dark mode</span>
      <span className="hidden dark:inline">Light mode</span>
    </button>
  );
}
