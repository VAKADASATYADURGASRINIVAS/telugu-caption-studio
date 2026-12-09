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

  let statusDotClass = "bg-[#9CA3AF]";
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
    <header className="h-[54px] shrink-0 bg-[#16191F] border-b border-white/[0.08] px-4 lg:px-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="h-8 w-8 rounded-lg bg-[#EAB308]/15 border border-[#EAB308]/35 flex items-center justify-center shrink-0">
          <Clapperboard className="w-4 h-4 text-[#EAB308]" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold tracking-tight text-[#F3F4F6] truncate">
              VaniScreen Studio
            </h1>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#1D2129] text-[#9CA3AF] border border-white/[0.06]">
              Telugu Chroma Suite
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {audioName && (
          <div className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#1D2129] border border-white/[0.07] text-xs">
            <span className="text-[#F3F4F6] font-medium max-w-[180px] truncate">
              {audioName}
            </span>
            <span className="text-white/20">•</span>
            <span className="font-mono text-[#EAB308] tabular-nums">
              {formatTimecode(audioDuration)}
            </span>
            {isDemoMode ? (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#EAB308]/15 text-[#EAB308]">
                Demo Audio
              </span>
            ) : activeProviderUsed ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#10B981]/15 text-[#10B981]">
                <Sparkles className="w-2.5 h-2.5" />
                {activeProviderUsed === "gemini" ? "Gemini" : "Groq"}
              </span>
            ) : null}
          </div>
        )}

        <div
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#1D2129] border border-white/[0.07] text-xs"
          title={
            isBackendReachable
              ? hasAnyKey
                ? `Configured providers: ${availableProviders.join(", ")}`
                : "FastAPI running, configure GEMINI_API_KEY or GROQ_API_KEY in backend/.env"
              : "FastAPI backend offline — Demo & Offline Canvas Export ready"
          }
        >
          <span className={`w-2 h-2 rounded-full ${statusDotClass}`} />
          <span className="text-[#9CA3AF] hidden sm:inline">{statusText}</span>
        </div>

        <button
          type="button"
          onClick={onLoadDemo}
          className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#1D2129] hover:bg-[#252A34] text-[#F3F4F6] border border-white/[0.08] transition-colors"
        >
          Load Demo
        </button>
      </div>
    </header>
  );
}
