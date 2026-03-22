import { useEffect, useState } from "react";
import { useChatStore } from "../stores/chatStore";
import type { ModelOption } from "../types";

const GF_HREF =
  "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap";

function MappingGraphIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <circle cx="6" cy="6" r="2.25" className="fill-teal-400/90" />
      <circle cx="18" cy="7" r="2.25" className="fill-zinc-500" />
      <circle cx="8" cy="18" r="2.25" className="fill-zinc-500" />
      <circle cx="17" cy="17" r="2.25" className="fill-teal-500/70" />
      <path
        d="M8 7.5h5.5M13.5 7.5L10 16M10 16l-3 1.5M14.5 17l2-8"
        className="stroke-zinc-600"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M6 9l6 6 6-6"
        className="stroke-current"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Header() {
  const { selectedModel, setSelectedModel } = useChatStore();
  const [models, setModels] = useState<ModelOption[]>([]);

  useEffect(() => {
    if (!document.querySelector(`link[href="${GF_HREF}"]`)) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = GF_HREF;
      document.head.appendChild(link);
    }

    fetch("/api/models")
      .then((r) => r.json())
      .then((data: { models: ModelOption[] }) => setModels(data.models))
      .catch(() => {});
  }, []);

  return (
    <header
      className="relative isolate flex h-12 shrink-0 items-center justify-between bg-[#09090b]/85 px-5 backdrop-blur-md"
      style={{ fontFamily: "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif" }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-teal-400/35 to-transparent"
      />

      <div className="flex items-center gap-3">
        <span className="relative flex h-2 w-2" title="Connected">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/35" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.55)]" />
        </span>

        <div className="flex items-center gap-2 text-sm">
          <MappingGraphIcon className="shrink-0 opacity-90" />
          <span className="text-zinc-500">Mapping</span>
          <span className="text-zinc-600 select-none">/</span>
          <span className="font-medium tracking-tight text-zinc-100">Order to Cash</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative">
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="appearance-none rounded-full border border-zinc-700/45 bg-zinc-900/95 py-1.5 pl-3.5 pr-9 text-xs text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] outline-none transition-[border-color,box-shadow] cursor-pointer hover:border-zinc-600/60 focus:border-teal-500/45 focus:ring-1 focus:ring-teal-500/25"
            style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
            aria-label="Language model"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="pointer-events-none absolute right-2.5 top-1/2 z-10 -translate-y-1/2 text-zinc-500" />
        </div>
      </div>
    </header>
  );
}
