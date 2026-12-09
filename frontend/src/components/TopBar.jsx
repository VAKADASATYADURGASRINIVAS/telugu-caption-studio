import React from "react";
import { Clapperboard, Sparkles } from "lucide-react";
import { formatTimecode } from "../utils/timeFormat";

export default function TopBar({
  audioName,
  audioDuration,
  isDemoMode,
  backendHealth,
  activeProviderUsed,
  onLoadDemo,
}) {
  const isBackendReachable = backendHealth?.status === "ok";
  const availableProviders = backendHealth?.providers_available || [];
  const hasAnyKey = availableProviders.length > 0;

  let statusDotClass = "bg-[#9AA3B2]/60";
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
    <header className="h-[52px] shrink-0 bg-[#12151B] border-b border-white/[0.08] px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-8 w-8 rounded-md bg-[#EAB308]/12 border border-[#EAB308]/30 flex items-center justify-center shrink-0">
          <Clapperboard className="w-4 h-4 text-[#EAB308]" />
        </div>
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-[#F4F6F8] truncate">
            VaniScreen Studio
          </h1>
          <span className="hidden sm:inline text-[11px] text-[#9AA3B2] tracking-wide">
            Editorial Chroma Caption Suite
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {audioName && (
          <div className="hidden md:flex items-center gap-2.5 px-3 py-1 rounded-md bg-[#171B22] border border-white/[0.06] text-xs">
            <span className="text-[#F4F6F8] font-medium max-w-[180px] truncate">
              {audioName}
            </span>
            <span className="text-white/15">|</span>
            <span className="font-mono text-[#EAB308] tabular-nums">
              {formatTimecode(audioDuration)}
            </span>
            {isDemoMode ? (
              <span className="text-[10px] font-medium text-[#EAB308]">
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
          className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#171B22] border border-white/[0.06] text-xs"
          title={
            isBackendReachable
              ? hasAnyKey
                ? `Configured providers: ${availableProviders.join(", ")}`
                : "FastAPI running; configure GEMINI_API_KEY or GROQ_API_KEY in backend/.env"
              : "FastAPI backend offline — Demo & Offline Canvas Export ready"
          }
        >
          <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} />
          <span className="text-[#9AA3B2] hidden sm:inline">{statusText}</span>
        </div>

        <button
          type="button"
          onClick={onLoadDemo}
          className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#171B22] hover:bg-[#1E242E] text-[#F4F6F8] border border-white/[0.08] transition-colors"
        >
          Load Demo
        </button>
      </div>
    </header>
  );
}
