/**
 * KeywordSuggestions.tsx — Top-3 keyword gap cards with suggested bullets
 *
 * Each card shows:
 *   - The missing keyword (badge)
 *   - A rewritten bullet point grounded in the candidate's actual resume
 *   - A "Copy" button
 *
 * The copy button switches to "Copied!" momentarily.
 */

import { useState } from 'react';

interface KeywordGap {
  keyword: string;
  suggested_bullet: string;
}

interface KeywordSuggestionsProps {
  gaps: KeywordGap[];
}

function BulletCard({ gap, index }: { gap: KeywordGap; index: number }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(gap.suggested_bullet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers without clipboard API
      const textarea = document.createElement('textarea');
      textarea.value = gap.suggested_bullet;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="bullet-card animate-fade-up"
      style={{ animationDelay: `${index * 100}ms`, animationFillMode: 'both' }}
    >
      {/* Keyword badge */}
      <div className="flex items-center justify-between mb-3 gap-3">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-violet-500/15 border border-violet-500/30 text-violet-300">
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
          </svg>
          {gap.keyword}
        </span>

        {/* Copy button */}
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all"
          style={{
            background: copied ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255,255,255,0.06)',
            border: `1px solid ${copied ? 'rgba(16, 185, 129, 0.3)' : 'rgba(255,255,255,0.1)'}`,
            color: copied ? '#34d399' : '#94a3b8',
          }}
          aria-label={`Copy suggested bullet for ${gap.keyword}`}
        >
          {copied ? (
            <>
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
              Copied!
            </>
          ) : (
            <>
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
              </svg>
              Copy
            </>
          )}
        </button>
      </div>

      {/* Bullet text */}
      <p className="text-sm text-slate-300 leading-relaxed pl-2 border-l-2 border-violet-500/40">
        {gap.suggested_bullet}
      </p>

      {/* Disclaimer */}
      <p className="text-[11px] text-slate-600 mt-2">
        ✦ Grounded in your existing resume — verify accuracy before using.
      </p>
    </div>
  );
}

export default function KeywordSuggestions({ gaps }: KeywordSuggestionsProps) {
  if (!gaps || gaps.length === 0) return null;

  return (
    <div className="animate-fade-up" style={{ animationFillMode: 'both' }}>
      <div className="flex items-center gap-2 mb-4">
        <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18" />
        </svg>
        <h3 className="text-sm font-semibold text-slate-300">AI-Suggested Bullet Rewrites</h3>
        <span className="text-[11px] text-slate-600 ml-1">
          — based strictly on your existing experience
        </span>
      </div>

      <div className="flex flex-col gap-3">
        {gaps.map((gap, i) => (
          <BulletCard key={`${gap.keyword}-${i}`} gap={gap} index={i} />
        ))}
      </div>
    </div>
  );
}
