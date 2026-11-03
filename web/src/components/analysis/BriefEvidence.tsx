"use client";

import { useEffect } from "react";
import { cn } from "@/lib/utils";
import {
  PHASES,
  firstFilledPhase,
  phaseHasData,
  phaseMetric,
  type AnalysisEntry,
  type PhaseConfig,
  type PhaseKey,
} from "./phases";

interface AnalystReport {
  summary: string;
  signals?: string[];
  score?: string;
}

function AnalystPhaseDetail({
  report,
  phase,
}: {
  report: AnalystReport;
  phase: PhaseConfig;
}) {
  return (
    <div className="analysis-phase-crossfade space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className={cn("text-sm font-bold uppercase tracking-wide", phase.color)}>
          {phase.label}
        </h3>
        {report.score && (
          <span className="text-sm font-bold tabular-nums text-foreground">{report.score}</span>
        )}
      </div>
      <blockquote className="analysis-magazine__pullquote">{report.summary}</blockquote>
      {report.signals && report.signals.length > 0 && (
        <div className="analysis-magazine__signals">
          {report.signals.map((s, i) => (
            <span key={i} className="analysis-magazine__signal">
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function DebatePhaseDetail({ entry }: { entry: AnalysisEntry }) {
  return (
    <div className="analysis-phase-crossfade space-y-4">
      <h3 className="text-sm font-bold uppercase tracking-wide text-foreground/90">
        Bull / Bear debate
      </h3>
      {(entry.bullCase || entry.bearCase) && (
        <div className="analysis-magazine__debate">
          {entry.bullCase && (
            <div className="analysis-magazine__debate-col analysis-magazine__debate-col--bull">
              <p className="text-[10px] font-bold uppercase tracking-wider text-profit mb-2">
                Bull
              </p>
              <p className="analysis-magazine__prose">{entry.bullCase}</p>
            </div>
          )}
          {entry.bearCase && (
            <div className="analysis-magazine__debate-col analysis-magazine__debate-col--bear">
              <p className="text-[10px] font-bold uppercase tracking-wider text-loss mb-2">
                Bear
              </p>
              <p className="analysis-magazine__prose">{entry.bearCase}</p>
            </div>
          )}
        </div>
      )}
      {entry.debateSummary && (
        <div className="analysis-magazine__synthesis">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Synthesis
          </span>
          <p className="mt-1 analysis-magazine__prose">{entry.debateSummary}</p>
        </div>
      )}
    </div>
  );
}

function RiskPhaseDetail({
  assessment,
}: {
  assessment: NonNullable<AnalysisEntry["riskAssessment"]>;
}) {
  const perspectives = [
    { key: "aggressive", data: assessment.aggressive, label: "Aggressive" },
    { key: "conservative", data: assessment.conservative, label: "Conservative" },
    { key: "neutral", data: assessment.neutral, label: "Neutral" },
  ].filter((p) => p.data);

  return (
    <div className="analysis-phase-crossfade space-y-4">
      <h3 className="text-sm font-bold uppercase tracking-wide text-foreground/90">
        Risk panel
      </h3>
      <div className="analysis-magazine__risk-grid">
        {perspectives.map(({ key, data, label }) => (
          <div key={key} className="analysis-magazine__risk-panel">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                {label}
              </span>
              <span className="text-[10px] font-bold uppercase text-foreground/80 text-right leading-tight">
                {data!.recommendation}
              </span>
            </div>
            <p className="analysis-magazine__prose flex-1">{data!.reasoning}</p>
          </div>
        ))}
      </div>
      {assessment.consensus && (
        <div className="analysis-magazine__synthesis">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Consensus
          </span>
          <p className="mt-1 analysis-magazine__prose">{assessment.consensus}</p>
        </div>
      )}
    </div>
  );
}

function LessonsPhaseDetail({
  lessons,
}: {
  lessons: NonNullable<AnalysisEntry["pastLessonsUsed"]>;
}) {
  return (
    <div className="analysis-phase-crossfade space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wide text-foreground/90">
        Past lessons
      </h3>
      <div className="space-y-3">
        {lessons.map((lesson, i) => {
          const rMult = Number(lesson.rMultiple) || 0;
          return (
            <blockquote key={i} className="analysis-magazine__pullquote">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-1">
                {lesson.symbol} · {lesson.setupType} · {rMult >= 0 ? "+" : ""}
                {rMult.toFixed(1)}R · {lesson.thesisOutcome}
              </span>
              {lesson.lesson}
            </blockquote>
          );
        })}
      </div>
    </div>
  );
}

function PhaseDetail({ entry, phase }: { entry: AnalysisEntry; phase: PhaseKey }) {
  const config = PHASES.find((p) => p.key === phase);
  if (!config) return null;

  switch (phase) {
    case "technical":
      return entry.analystReports?.technical ? (
        <AnalystPhaseDetail report={entry.analystReports.technical} phase={config} />
      ) : null;
    case "fundamental":
      return entry.analystReports?.fundamental ? (
        <AnalystPhaseDetail report={entry.analystReports.fundamental} phase={config} />
      ) : null;
    case "sentiment":
      return entry.analystReports?.sentiment ? (
        <AnalystPhaseDetail report={entry.analystReports.sentiment} phase={config} />
      ) : null;
    case "news":
      return entry.analystReports?.news ? (
        <AnalystPhaseDetail report={entry.analystReports.news} phase={config} />
      ) : null;
    case "debate":
      return <DebatePhaseDetail entry={entry} />;
    case "risk":
      return entry.riskAssessment ? (
        <RiskPhaseDetail assessment={entry.riskAssessment} />
      ) : null;
    case "lessons":
      return entry.pastLessonsUsed && entry.pastLessonsUsed.length > 0 ? (
        <LessonsPhaseDetail lessons={entry.pastLessonsUsed} />
      ) : null;
  }
}

export function BriefEvidence({
  entry,
  activePhase,
  onSelectPhase,
}: {
  entry: AnalysisEntry;
  activePhase: PhaseKey | null;
  onSelectPhase: (key: PhaseKey) => void;
}) {
  useEffect(() => {
    if (activePhase && phaseHasData(entry, activePhase)) return;
    const first = firstFilledPhase(entry);
    if (first) onSelectPhase(first);
  }, [entry, activePhase, onSelectPhase]);

  const filled = PHASES.filter((p) => phaseHasData(entry, p.key));
  if (filled.length === 0) return null;

  const current = activePhase && phaseHasData(entry, activePhase) ? activePhase : filled[0].key;

  return (
    <section className="analysis-magazine" aria-label="Evidence">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Evidence
        </span>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {filled.length}/{PHASES.length}
        </span>
      </div>
      <div className="analysis-magazine__tabs" role="tablist">
        {PHASES.map((phase) => {
          const has = phaseHasData(entry, phase.key);
          const isActive = current === phase.key;
          const metric = phaseMetric(entry, phase.key);
          return (
            <button
              key={phase.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={!has}
              onClick={() => has && onSelectPhase(phase.key)}
              className={cn(
                "analysis-magazine__tab",
                isActive && "analysis-magazine__tab--active",
                !has && "opacity-40 cursor-not-allowed"
              )}
              title={phase.description}
            >
              {phase.shortLabel}
              {metric ? ` · ${metric}` : ""}
            </button>
          );
        })}
      </div>
      <div key={current} className="analysis-magazine__body">
        <PhaseDetail entry={entry} phase={current} />
      </div>
    </section>
  );
}
