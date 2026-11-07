"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
  data_sources?: string[];
  data_timestamp?: string;
  scoring_method?: string;
}

function AnalystPhaseDetail({
  report,
  phase,
}: {
  report: AnalystReport;
  phase: PhaseConfig;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className={cn("text-base font-bold uppercase tracking-wide", phase.color)}>
          {phase.label}
        </h3>
        {report.score && (
          <span className="text-base font-bold tabular-nums text-foreground">{report.score}</span>
        )}
      </div>
      <blockquote className="analysis-magazine__pullquote">{report.summary}</blockquote>
      {report.signals && report.signals.length > 0 && (
        <div className="analysis-magazine__signals">
          {report.signals.map((s, i) => {
            const label =
              typeof s === "string"
                ? s
                : typeof s === "object" && s !== null
                  ? (s as Record<string, unknown>).signal ??
                    (s as Record<string, unknown>).name ??
                    JSON.stringify(s)
                  : String(s);
            return (
              <span key={i} className="analysis-magazine__signal">
                {String(label)}
              </span>
            );
          })}
        </div>
      )}
      {(report.data_sources || report.data_timestamp || report.scoring_method) && (
        <details className="mt-3 group">
          <summary className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/60 cursor-pointer select-none hover:text-muted-foreground transition-colors">
            Data provenance
          </summary>
          <div className="mt-2 space-y-1.5 text-sm text-muted-foreground/70">
            {report.data_sources && report.data_sources.length > 0 && (
              <p>
                <span className="font-medium text-muted-foreground/80">Sources:</span>{" "}
                {report.data_sources.join(", ")}
              </p>
            )}
            {report.data_timestamp && (
              <p>
                <span className="font-medium text-muted-foreground/80">Retrieved:</span>{" "}
                {new Date(report.data_timestamp).toLocaleString()}
              </p>
            )}
            {report.scoring_method && (
              <p>
                <span className="font-medium text-muted-foreground/80">Scoring:</span>{" "}
                {report.scoring_method}
              </p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

function DebatePhaseDetail({ entry }: { entry: AnalysisEntry }) {
  return (
    <div className="space-y-5">
      <h3 className="text-base font-bold uppercase tracking-wide text-foreground/90">
        Bull / Bear debate
      </h3>
      {(entry.bullCase || entry.bearCase) && (
        <div className="analysis-magazine__debate">
          {entry.bullCase && (
            <div className="analysis-magazine__debate-col analysis-magazine__debate-col--bull">
              <p className="text-[11px] font-bold uppercase tracking-wider text-profit mb-3">
                Bull Case
              </p>
              <p className="analysis-magazine__prose">{entry.bullCase}</p>
            </div>
          )}
          {entry.bearCase && (
            <div className="analysis-magazine__debate-col analysis-magazine__debate-col--bear">
              <p className="text-[11px] font-bold uppercase tracking-wider text-loss mb-3">
                Bear Case
              </p>
              <p className="analysis-magazine__prose">{entry.bearCase}</p>
            </div>
          )}
        </div>
      )}
      {entry.debateSummary && (
        <div className="analysis-magazine__synthesis">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Synthesis
          </span>
          <p className="mt-2 analysis-magazine__prose">{entry.debateSummary}</p>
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
    <div className="space-y-5">
      <h3 className="text-base font-bold uppercase tracking-wide text-foreground/90">
        Risk panel
      </h3>
      <div className="analysis-magazine__risk-grid">
        {perspectives.map(({ key, data, label }) => (
          <div key={key} className="analysis-magazine__risk-panel">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                {label}
              </span>
              <span className="text-[11px] font-bold uppercase text-foreground/80 text-right leading-tight">
                {data!.recommendation}
              </span>
            </div>
            <p className="analysis-magazine__prose flex-1">{data!.reasoning}</p>
          </div>
        ))}
      </div>
      {assessment.consensus && (
        <div className="analysis-magazine__synthesis">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Consensus
          </span>
          <p className="mt-2 analysis-magazine__prose">{assessment.consensus}</p>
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
    <div className="space-y-4">
      <h3 className="text-base font-bold uppercase tracking-wide text-foreground/90">
        Past lessons
      </h3>
      <div className="space-y-4">
        {lessons.map((lesson, i) => {
          const rMult = Number(lesson.rMultiple) || 0;
          return (
            <blockquote key={i} className="analysis-magazine__pullquote">
              <span className="block text-[11px] font-bold uppercase tracking-wide text-muted-foreground mb-1.5">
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
  const filled = PHASES.filter((p) => phaseHasData(entry, p.key));

  const [selectedTab, setSelectedTab] = useState<PhaseKey>(() => {
    if (activePhase && phaseHasData(entry, activePhase)) return activePhase;
    return firstFilledPhase(entry) ?? filled[0]?.key ?? "technical";
  });

  useEffect(() => {
    if (activePhase && phaseHasData(entry, activePhase) && activePhase !== selectedTab) {
      setSelectedTab(activePhase);
    }
  }, [activePhase, entry, selectedTab]);

  useEffect(() => {
    if (!phaseHasData(entry, selectedTab)) {
      const first = firstFilledPhase(entry);
      if (first) {
        setSelectedTab(first);
        onSelectPhase(first);
      }
    }
  }, [entry, selectedTab, onSelectPhase]);

  if (filled.length === 0) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.1 }}
      className="analysis-magazine"
      aria-label="Evidence"
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Evidence
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {filled.length}/{PHASES.length} perspectives
        </span>
      </div>

      {/* Tab bar */}
      <div className="evidence-tab-bar">
        {filled.map((phase) => {
          const metric = phaseMetric(entry, phase.key);
          const Icon = phase.icon;
          const isActive = selectedTab === phase.key;

          return (
            <button
              key={phase.key}
              type="button"
              onClick={() => {
                setSelectedTab(phase.key);
                onSelectPhase(phase.key);
              }}
              className={cn(
                "evidence-tab",
                isActive && "evidence-tab--active"
              )}
              aria-selected={isActive}
              role="tab"
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="evidence-tab__label">{phase.label}</span>
              {metric && (
                <span className={cn(
                  "evidence-tab__metric",
                  isActive && "text-foreground"
                )}>
                  {metric}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="evidence-tab-content">
        <AnimatePresence mode="wait">
          <motion.div
            key={selectedTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <PhaseDetail entry={entry} phase={selectedTab} />
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
