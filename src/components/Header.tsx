import { Activity, BarChart3, Database, SlidersHorizontal } from "lucide-react";
import type { DatasetBundle } from "../types";

export type TabId = "board" | "audit" | "planner" | "data";

const TABS: { id: TabId; label: string; icon: typeof Activity }[] = [
  { id: "board", label: "Roster Board", icon: Activity },
  { id: "audit", label: "Model Audit", icon: BarChart3 },
  { id: "planner", label: "Minute-Cap Planner", icon: SlidersHorizontal },
  { id: "data", label: "Data & Method", icon: Database },
];

export function Header({
  tab,
  onTab,
  dataset,
  flaggedCount,
}: {
  tab: TabId;
  onTab: (t: TabId) => void;
  dataset: DatasetBundle;
  flaggedCount: number;
}) {
  return (
    <header className="site-header">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="header-inner">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 44 44" aria-hidden="true">
            <rect width="44" height="44" rx="11" />
            <path d="M7 31 L15 24 L22 27 L30 12 L37 17" />
            <circle cx="30" cy="12" r="3.2" />
          </svg>
          <div className="brand-text">
            <span className="brand-name">Loadline</span>
            <span className="brand-kicker">Workload &amp; Hazard Lab</span>
          </div>
        </div>

        <nav className="tab-nav" role="tablist" aria-label="Workspace">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                className={`tab-btn ${tab === t.id ? "is-active" : ""}`}
                onClick={() => onTab(t.id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="header-meta">
          <span className="meta-pill meta-pill-local" title="All computation happens in your browser; no data is uploaded.">
            <span className="dot" aria-hidden="true" /> Local only
          </span>
          <span className="meta-pill meta-pill-team" title={dataset.title}>
            {dataset.teamName}
          </span>
          <span className="meta-pill meta-pill-flag" title="Players above the elevated 7-day hazard threshold">
            {flaggedCount} flagged
          </span>
        </div>
      </div>
    </header>
  );
}
