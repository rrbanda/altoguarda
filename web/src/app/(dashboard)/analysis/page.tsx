"use client";

import "./analysis-stage.css";

import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { AnalysisBriefPage } from "@/components/analysis/AnalysisBriefPage";

export default function AnalysisPage() {
  return (
    <Suspense fallback={<AnalysisPageSkeleton />}>
      <AnalysisBriefPage />
    </Suspense>
  );
}

function AnalysisPageSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-32" />
        <Skeleton className="mt-1.5 h-4 w-64" />
      </div>
      <Skeleton className="h-48 w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-xl" />
    </div>
  );
}
