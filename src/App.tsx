import { useEffect, useMemo, useState } from "react";
import { buildDefaultDataset } from "./data/cohort";
import { engineerDataset } from "./engine/features";
import { assessPlayerRow, trainHazardModel } from "./engine/model";
import { loadStaffCaps, saveStaffCaps } from "./lib/storage";
import type { DatasetBundle } from "./types";
import { Audit } from "./components/Audit";
import { Board } from "./components/Board";
import { DataMethod } from "./components/DataMethod";
import { Header, type TabId } from "./components/Header";
import { Planner } from "./components/Planner";

export default function App() {
  const [dataset, setDataset] = useState<DatasetBundle>(() => buildDefaultDataset());
  const [tab, setTab] = useState<TabId>("board");
  const [selectedId, setSelectedId] = useState<string>("p01");
  const [customCaps, setCustomCaps] = useState<Record<string, number>>(() => loadStaffCaps());

  const engineered = useMemo(() => engineerDataset(dataset), [dataset]);
  const model = useMemo(() => trainHazardModel(engineered.modelingRows), [engineered]);

  const assessments = useMemo(
    () =>
      dataset.players
        .map((p) => assessPlayerRow(model, engineered.latestByPlayer[p.id]))
        .filter((a) => a.row !== undefined)
        .sort((a, b) => b.probability7d - a.probability7d),
    [dataset, model, engineered]
  );

  useEffect(() => {
    if (assessments.length > 0 && !assessments.some((a) => a.player.id === selectedId)) {
      setSelectedId(assessments[0].player.id);
    }
  }, [assessments, selectedId]);

  const flaggedCount = assessments.filter((a) => a.tier !== "low").length;

  const handleTab = (t: TabId) => {
    setTab(t);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const handleOpenPlanner = (id: string) => {
    setSelectedId(id);
    handleTab("planner");
  };

  const handleSaveCap = (id: string, minutes: number) => {
    setCustomCaps((prev) => {
      const next = { ...prev, [id]: Math.max(0, Math.min(48, Math.round(minutes))) };
      saveStaffCaps(next);
      return next;
    });
  };

  const handleResetCap = (id: string) => {
    setCustomCaps((prev) => {
      const next = { ...prev };
      delete next[id];
      saveStaffCaps(next);
      return next;
    });
  };

  const handleReplace = (bundle: DatasetBundle) => {
    setDataset(bundle);
    setCustomCaps({});
    saveStaffCaps({});
    setTab("board");
  };

  const handleResetDemo = () => {
    setDataset(buildDefaultDataset());
    setCustomCaps({});
    saveStaffCaps({});
    setTab("board");
  };

  return (
    <>
      <Header tab={tab} onTab={handleTab} dataset={dataset} flaggedCount={flaggedCount} />
      <main id="main" className="page">
        {tab === "board" && (
          <Board
            dataset={dataset}
            assessments={assessments}
            byPlayer={engineered.byPlayer}
            model={model}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onOpenPlanner={handleOpenPlanner}
          />
        )}
        {tab === "audit" && <Audit model={model} />}
        {tab === "planner" && (
          <Planner
            dataset={dataset}
            model={model}
            assessments={assessments}
            byPlayer={engineered.byPlayer}
            selectedId={selectedId}
            onSelectPlayer={setSelectedId}
            customCaps={customCaps}
            onSaveCap={handleSaveCap}
            onResetCap={handleResetCap}
          />
        )}
        {tab === "data" && (
          <DataMethod
            dataset={dataset}
            model={model}
            isCustom={Boolean(dataset.isCustomUpload)}
            onReplace={handleReplace}
            onReset={handleResetDemo}
          />
        )}
      </main>
    </>
  );
}
