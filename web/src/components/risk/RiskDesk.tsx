"use client";

import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { useRisk, useKillSwitch } from "@/lib/hooks/use-risk";
import { RiskCommandBar } from "./RiskCommandBar";
import { RiskSummaryRail } from "./RiskSummaryRail";
import { RiskDashboard } from "./RiskDashboard";
import { RiskWhatIf } from "./RiskWhatIf";
import { RiskActionBar } from "./RiskActionBar";
import { KillSwitchModal } from "./KillSwitchModal";

type StageView = "dashboard" | "what-if";

export function RiskDesk() {
  const { data, error, isLoading } = useRisk();
  const killSwitch = useKillSwitch();
  const [showKillModal, setShowKillModal] = useState(false);
  const [stageView, setStageView] = useState<StageView>("dashboard");
  const [snapshotLoading, setSnapshotLoading] = useState(false);

  const killSwitchActive = killSwitch.data?.active ?? false;

  async function handleSnapshot() {
    setSnapshotLoading(true);
    try {
      await fetch("/api/risk/snapshot", { method: "POST" });
    } catch { /* non-fatal */ }
    setSnapshotLoading(false);
  }

  if (error) {
    return (
      <div className="risk-desk">
        <div className="risk-atmosphere" />
        <div className="flex items-center justify-center flex-1">
          <EmptyState
            icon={ShieldAlert}
            title="Failed to load risk data"
            description={error.message || "An error occurred. Please try again."}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="risk-desk">
      <div className="risk-atmosphere" />

      <RiskCommandBar
        data={data}
        killSwitchActive={killSwitchActive}
        onKillSwitchClick={() => setShowKillModal(true)}
      />

      <div className="risk-desk__body">
        {data ? (
          <>
            <RiskSummaryRail data={data} />
            <div className="risk-desk__stage">
              {stageView === "dashboard" ? (
                <RiskDashboard data={data} isLoading={isLoading} />
              ) : (
                <RiskWhatIf />
              )}
            </div>
          </>
        ) : (
          <>
            <div className="risk-desk__rail">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="risk-metric" style={{ minHeight: 80 }}>
                  <div className="risk-metric__label" style={{ width: "60%", height: 10, background: "var(--border)", borderRadius: 4, opacity: 0.4 }} />
                  <div className="risk-metric__value" style={{ width: "40%", height: 18, marginTop: 8, background: "var(--border)", borderRadius: 4, opacity: 0.3 }} />
                </div>
              ))}
            </div>
            <div className="risk-desk__stage" />
          </>
        )}
      </div>

      <RiskActionBar
        killSwitchActive={killSwitchActive}
        onKillSwitchClick={() => setShowKillModal(true)}
        onWhatIfClick={() => setStageView(stageView === "what-if" ? "dashboard" : "what-if")}
        onSnapshot={handleSnapshot}
        snapshotLoading={snapshotLoading}
      />

      {showKillModal && (
        <KillSwitchModal
          active={killSwitchActive}
          onConfirm={async () => {
            await killSwitch.toggle.trigger({ action: killSwitchActive ? "deactivate" : "activate" });
            killSwitch.mutate();
            setShowKillModal(false);
          }}
          onClose={() => setShowKillModal(false)}
        />
      )}
    </div>
  );
}
