import { notFound } from "next/navigation";
import { getSharedAnalysis } from "@/lib/services/analysis-share-service";

interface ResultPayload {
  summary?: string;
  technicalAnalysis?: string;
  fundamentalAnalysis?: string;
  sentimentAnalysis?: string;
  newsAnalysis?: string;
  bullCase?: string;
  bearCase?: string;
  riskAssessment?: string;
  entryZone?: string;
  stopArea?: string;
  targetArea?: string;
  rewardToRisk?: number;
  [key: string]: unknown;
}

const CONVICTION_COLORS: Record<string, string> = {
  STRONG_BUY: "bg-profit/20 text-profit",
  BUY: "bg-profit/10 text-profit",
  HOLD: "bg-amber-500/10 text-amber-500",
  UNDERWEIGHT: "bg-orange-500/10 text-orange-500",
  SELL: "bg-loss/10 text-loss",
  REVIEW: "bg-muted text-muted-foreground",
  WAIT: "bg-amber-500/10 text-amber-500",
  AVOID_NEW_LONG: "bg-loss/10 text-loss",
  SHORT_CANDIDATE: "bg-loss/10 text-loss",
};

export default async function SharedAnalysisPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const analysis = await getSharedAnalysis(token);

  if (!analysis) notFound();

  const result = (analysis.resultPayload ?? {}) as ResultPayload;
  const conviction = analysis.convictionRating ?? "REVIEW";
  const convictionStyle =
    CONVICTION_COLORS[conviction] ?? CONVICTION_COLORS.REVIEW;

  const sections = [
    { title: "Summary", content: result.summary },
    { title: "Technical Analysis", content: result.technicalAnalysis },
    { title: "Fundamental Analysis", content: result.fundamentalAnalysis },
    { title: "Sentiment", content: result.sentimentAnalysis },
    { title: "News", content: result.newsAnalysis },
    { title: "Bull Case", content: result.bullCase },
    { title: "Bear Case", content: result.bearCase },
    { title: "Risk Assessment", content: result.riskAssessment },
  ].filter((s) => s.content);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <header className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <h1 className="text-3xl font-bold tracking-tight">
            {analysis.symbol}
          </h1>
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${convictionStyle}`}
          >
            {conviction.replace(/_/g, " ")}
          </span>
        </div>
        {analysis.setupType && (
          <p className="text-sm text-muted-foreground">
            Setup: {analysis.setupType}
          </p>
        )}
        {analysis.completedAt && (
          <p className="text-xs text-muted-foreground mt-1">
            Analyzed{" "}
            {new Date(analysis.completedAt).toLocaleDateString("en-US", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </p>
        )}
      </header>

      {(result.entryZone || result.stopArea || result.targetArea) && (
        <div className="mb-8 grid grid-cols-3 gap-4">
          {result.entryZone && (
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="text-xs text-muted-foreground">Entry Zone</div>
              <div className="text-lg font-medium">{result.entryZone}</div>
            </div>
          )}
          {result.stopArea && (
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="text-xs text-muted-foreground">Stop</div>
              <div className="text-lg font-medium text-loss">
                {result.stopArea}
              </div>
            </div>
          )}
          {result.targetArea && (
            <div className="rounded-lg border border-border/50 bg-card p-3">
              <div className="text-xs text-muted-foreground">Target</div>
              <div className="text-lg font-medium text-profit">
                {result.targetArea}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="space-y-6">
        {sections.map((section) => (
          <div key={section.title}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {section.title}
            </h2>
            <div className="prose prose-sm dark:prose-invert max-w-none text-foreground/90">
              <p className="whitespace-pre-wrap">{section.content}</p>
            </div>
          </div>
        ))}
      </div>

      {analysis.transcriptExcerpt && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
            View analysis transcript
          </summary>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-muted/50 p-4 text-xs whitespace-pre-wrap">
            {analysis.transcriptExcerpt}
          </pre>
        </details>
      )}

      <footer className="mt-12 border-t border-border/50 pt-6 text-center text-xs text-muted-foreground">
        <p>
          Powered by{" "}
          <span className="font-medium text-foreground">Altoguarda</span>
          {" — "}AI-powered swing trading analysis
        </p>
        <p className="mt-1">
          This analysis is for informational purposes only and does not
          constitute investment advice.
        </p>
      </footer>
    </div>
  );
}
