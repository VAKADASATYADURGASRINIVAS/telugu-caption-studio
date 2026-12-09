import React from "react";
import { Clapperboard, Moon, Sparkles, Sun } from "lucide-react";
import { formatTimecode } from "../utils/timeFormat";

export default function TopBar({
  audioName,
  audioDuration,
  isDemoMode,
  backendHealth,
  activeProviderUsed,
  onLoadDemo,
  theme = "dark",
  onToggleTheme,
}) {
  const isBackendReachable = backendHealth?.status === "ok";
  const availableProviders = backendHealth?.providers_available || [];
  const hasAnyKey = availableProviders.length > 0;

  let statusDotClass = "bg-[var(--studio-muted)]/60";
  let statusText = "Offline / Demo Ready";
  if (isBackendReachable && hasAnyKey) {
    statusDotClass = "bg-[#10B981]";
    statusText = `API Ready (${availableProviders
      .map((p) => (p === "gemini" ? "Gemini" : "Groq"))
      .join(" + ")})`;
  } else if (isBackendReachable && !hasAnyKey) {
    statusDotClass = "bg-[#F59E0B]";
    statusText = "Add Keys in backend/.env";
  }

  return (
    <header className="h-[52px] shrink-0 bg-[var(--studio-panel)] border-b border-[var(--studio-border)] px-4 lg:px-6 flex items-center justify-between gap-4 transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-8 w-8 rounded-md bg-[var(--studio-accent-tint)] border border-[#EAB308]/35 flex items-center justify-center shrink-0">
          <Clapperboard className="w-4 h-4 text-[var(--studio-accent-text)]" />
        </div>
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-[var(--studio-text)] truncate">
            VaniScreen Studio
          </h1>
          <span className="hidden sm:inline text-[11px] text-[var(--studio-muted)] tracking-wide">
            Editorial Chroma Caption Suite
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {audioName && (
          <div className="hidden md:flex items-center gap-2.5 px-3 py-1 rounded-md bg-[var(--studio-surface)] border border-[var(--studio-border)] text-xs">
            <span className="text-[var(--studio-text)] font-medium max-w-[180px] truncate">
              {audioName}
            </span>
            <span className="text-[var(--studio-border-strong)]">|</span>
            <span className="font-mono text-[var(--studio-accent-text)] tabular-nums">
              {formatTimecode(audioDuration)}
            </span>
            {isDemoMode ? (
              <span className="text-[10px] font-medium text-[var(--studio-accent-text)]">
                Demo
              </span>
            ) : activeProviderUsed ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#10B981]">
                <Sparkles className="w-2.5 h-2.5" />
                {activeProviderUsed === "gemini" ? "Gemini" : "Groq"}
              </span>
            ) : null}
          </div>
        )}

        <div
          className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-[var(--studio-surface)] border border-[var(--studio-border)] text-xs"
          title={
            isBackendReachable
              ? hasAnyKey
                ? `Configured providers: ${availableProviders.join(", ")}`
                : "FastAPI running; configure GEMINI_API_KEY or GROQ_API_KEY in backend/.env"
              : "FastAPI backend offline — Demo & Offline Canvas Export ready"
          }
        >
          <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} />
          <span className="text-[var(--studio-muted)] hidden sm:inline">
            {statusText}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === "dark" ? "Switch to Bright theme" : "Switch to Dark theme"}
          aria-label={theme === "dark" ? "Switch to Bright theme" : "Switch to Dark theme"}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-hover)] text-[var(--studio-text)] border border-[var(--studio-border)] transition-colors"
        >
          {theme === "dark" ? (
            <>
              <Sun className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
              <span className="hidden sm:inline">Bright</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
              <span className="hidden sm:inline">Dark</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onLoadDemo}
          className="px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-hover)] text-[var(--studio-text)] border border-[var(--studio-border)] transition-colors"
        >
          Load Demo
        </button>
      </div>
    </header>
  );
}
