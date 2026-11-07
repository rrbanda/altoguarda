"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

const components: Components = {
  p({ children }) {
    return <p className="mb-3 last:mb-0">{children}</p>;
  },
  ul({ children }) {
    return (
      <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>
    );
  },
  ol({ children }) {
    return (
      <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0">
        {children}
      </ol>
    );
  },
  h2({ children }) {
    return (
      <h2 className="mb-2 mt-4 text-base font-semibold text-foreground first:mt-0">
        {children}
      </h2>
    );
  },
  h3({ children }) {
    return (
      <h3 className="mb-2 mt-3 text-sm font-semibold text-foreground first:mt-0">
        {children}
      </h3>
    );
  },
  blockquote({ children }) {
    return (
      <blockquote className="mb-3 border-l-2 border-border pl-3 text-muted-foreground last:mb-0">
        {children}
      </blockquote>
    );
  },
  code({ className, children }) {
    if (className) {
      return (
        <code className={`${className} font-mono text-[0.85em]`}>
          {children}
        </code>
      );
    }
    return (
      <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">
        {children}
      </code>
    );
  },
  pre({ children }) {
    return (
      <pre className="my-3 overflow-x-auto rounded-xl border border-border/70 bg-muted px-4 py-3 font-mono text-[12px] leading-relaxed text-foreground last:mb-0">
        {children}
      </pre>
    );
  },
  table({ children }) {
    return (
      <div className="mb-3 overflow-x-auto last:mb-0">
        <table className="w-full border-collapse text-left text-sm">
          {children}
        </table>
      </div>
    );
  },
  th({ children }) {
    return (
      <th className="border-b border-border px-2 py-1 font-medium text-foreground">
        {children}
      </th>
    );
  },
  td({ children }) {
    return (
      <td className="border-b border-border/60 px-2 py-1">{children}</td>
    );
  },
  strong({ children }) {
    return (
      <strong className="font-semibold text-foreground">{children}</strong>
    );
  },
};

export function BriefingMarkdown({ text }: { text: string }) {
  return (
    <div className="text-sm leading-relaxed text-secondary-foreground">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
