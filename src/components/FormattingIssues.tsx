/**
 * FormattingIssues.tsx — Dedicated ATS formatting check results card
 *
 * Shows a distinct panel for formatting_issues returned by Claude:
 *   - Each issue is an expandable row with a warning icon
 *   - "All clear" state if no issues found
 *   - Separate from keyword/skill gaps so it's immediately scannable
 *
 * Formatting issues are problems that break real ATS parsers regardless of
 * keywords — multi-column layouts, missing section headers, garbled tables,
 * inconsistent dates, heavy use of non-ASCII symbols, etc.
 */

import { useState } from 'react';

interface FormattingIssuesProps {
  issues: string[];
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Amber-tinted row for each individual formatting issue */
function IssueRow({ text, index }: { text: string; index: number }) {
  return (
    <div
      className="flex items-start gap-3 px-4 py-3 rounded-xl animate-fade-up"
      style={{
        animationDelay: `${index * 70}ms`,
        animationFillMode: 'both',
        background: 'rgba(245, 158, 11, 0.07)',
        border: '1px solid rgba(245, 158, 11, 0.18)',
      }}
    >
      {/* Warning triangle icon */}
      <svg
        className="w-4 h-4 flex-shrink-0 mt-0.5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        style={{ color: '#f59e0b' }}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
        />
      </svg>
      <p className="text-sm leading-relaxed" style={{ color: '#fcd34d' }}>
        {text}
      </p>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function FormattingIssues({ issues }: FormattingIssuesProps) {
  const [expanded, setExpanded] = useState(true);
  const hasIssues = issues.length > 0;

  return (
    <div className="animate-fade-up" style={{ animationFillMode: 'both' }}>
      {/* ── Section header ──────────────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center gap-2 mb-4 group"
        aria-expanded={expanded}
        aria-controls="formatting-issues-list"
      >
        {/* Icon changes based on status */}
        {hasIssues ? (
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            style={{ color: '#f59e0b' }}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
            />
          </svg>
        ) : (
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            style={{ color: '#34d399' }}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        )}

        <h3 className="text-sm font-semibold text-slate-300 text-left">
          ATS Formatting Check
        </h3>

        {/* Badge */}
        <span
          className="ml-1 text-xs font-bold px-2 py-0.5 rounded-full"
          style={{
            background: hasIssues ? 'rgba(245,158,11,0.15)' : 'rgba(52,211,153,0.15)',
            color: hasIssues ? '#f59e0b' : '#34d399',
          }}
        >
          {hasIssues ? `${issues.length} issue${issues.length !== 1 ? 's' : ''}` : 'Clean'}
        </span>

        {/* Collapse chevron */}
        <svg
          className="w-4 h-4 ml-auto text-slate-600 transition-transform duration-200"
          style={{ transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)' }}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {/* ── Content ─────────────────────────────────────────────────────── */}
      {expanded && (
        <div id="formatting-issues-list">
          {hasIssues ? (
            <div className="flex flex-col gap-2">
              {issues.map((issue, i) => (
                <IssueRow key={`fmt-${i}`} text={issue} index={i} />
              ))}

              {/* Context note */}
              <p className="text-[11px] text-slate-700 mt-1 pl-1">
                ⓘ These patterns are inferred from the extracted text and may not reflect your
                original document exactly. Verify each flag against your actual resume file.
              </p>
            </div>
          ) : (
            /* All-clear state */
            <div
              className="flex items-center gap-3 px-4 py-3 rounded-xl animate-fade-in"
              style={{
                background: 'rgba(52, 211, 153, 0.06)',
                border: '1px solid rgba(52, 211, 153, 0.2)',
              }}
            >
              <span className="text-xl">✅</span>
              <div>
                <p className="text-sm font-medium text-emerald-400">No ATS formatting issues detected</p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Standard section headers, consistent dates, and clean structure found.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
