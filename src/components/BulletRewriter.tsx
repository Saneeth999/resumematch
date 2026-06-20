/**
 * BulletRewriter.tsx — Interactive "Rewrite this bullet" tool
 *
 * Flow:
 *   1. User pastes an existing resume bullet into the textarea
 *   2. Selects 1–2 missing keywords to weave in (chips from analysis results)
 *      OR types custom keywords if no missing keywords are available
 *   3. Clicks "Rewrite" → POST /api/rewrite
 *   4. Result shown as a before/after diff with:
 *      - Original bullet (red tint)  ↓  Rewritten bullet (green tint)
 *      - One-sentence change_summary explaining how the keyword was woven in
 *      - "Copy" button on the rewritten version
 *   5. Can iterate: tweak the bullet or swap keywords and rewrite again
 *
 * Grounding guarantee enforced server-side:
 *   Claude must not invent new claims — same employer, scope, metrics.
 */

import { useState, useCallback } from 'react';
import { rewriteBullet } from '../lib/api';
import type { RewriteResult } from '../lib/api';

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Single toggleable keyword chip */
function KwChip({
  label,
  active,
  disabled,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled && !active}
      className={[
        'kw-chip',
        active ? 'kw-chip--active' : '',
        disabled && !active ? 'kw-chip--disabled' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-pressed={active}
    >
      {active && (
        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      )}
      {label}
    </button>
  );
}

/** Copy-to-clipboard button with "Copied!" flash */
function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // execCommand fallback
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [text]);

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all flex-shrink-0"
      style={{
        background: copied ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.06)',
        border: `1px solid ${copied ? 'rgba(16,185,129,0.3)' : 'rgba(255,255,255,0.1)'}`,
        color: copied ? '#34d399' : '#94a3b8',
      }}
      aria-label={copied ? 'Copied!' : label}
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
          {label}
        </>
      )}
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface BulletRewriterProps {
  /** All missing hard + soft skills from the analysis — shown as selectable chips */
  missingKeywords: string[];
}

type RewriteState = 'idle' | 'loading' | 'done' | 'error';

export default function BulletRewriter({ missingKeywords }: BulletRewriterProps) {
  const [bullet, setBullet] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [customKw, setCustomKw] = useState('');
  const [rewriteState, setRewriteState] = useState<RewriteState>('idle');
  const [result, setResult] = useState<RewriteResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  // Track what was submitted so the diff always shows the original that was sent
  const [submittedBullet, setSubmittedBullet] = useState('');

  // ── Keyword selection ────────────────────────────────────────────────────
  const MAX_SELECTED = 2;

  const toggleKeyword = (kw: string) => {
    setSelected((prev) => {
      if (prev.includes(kw)) return prev.filter((k) => k !== kw);
      if (prev.length >= MAX_SELECTED) return prev; // cap at 2
      return [...prev, kw];
    });
  };

  // Effective keywords: selected chips + any custom keyword text
  const effectiveKeywords = (): string[] => {
    const kws = [...selected];
    const custom = customKw.trim();
    if (custom && !kws.includes(custom)) kws.push(custom);
    return kws.slice(0, MAX_SELECTED);
  };

  const canSubmit =
    rewriteState !== 'loading' &&
    bullet.trim().length >= 10 &&
    effectiveKeywords().length >= 1;

  // ── Submit ───────────────────────────────────────────────────────────────
  const handleRewrite = async () => {
    if (!canSubmit) return;
    const kws = effectiveKeywords();
    setSubmittedBullet(bullet.trim());
    setRewriteState('loading');
    setResult(null);
    setErrorMsg('');

    const response = await rewriteBullet(bullet.trim(), kws);

    if (!response.ok) {
      setErrorMsg(response.error);
      setRewriteState('error');
      return;
    }
    setResult(response.data);
    setRewriteState('done');
  };

  const handleReset = () => {
    setRewriteState('idle');
    setResult(null);
    setErrorMsg('');
  };

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="animate-fade-up" style={{ animationFillMode: 'both' }}>

      {/* ── Section header ─────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 mb-5">
        <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
        </svg>
        <h3 className="text-sm font-semibold text-slate-300">Rewrite a Bullet</h3>
        <span className="text-[11px] text-slate-600 ml-1">
          — weave in missing keywords without fabricating anything
        </span>
      </div>

      <div className="flex flex-col gap-4">

        {/* ── Step 1: Paste bullet ──────────────────────────────────────── */}
        <div>
          <label htmlFor="bullet-input" className="section-label block mb-2">
            Step 1 — paste your original bullet
          </label>
          <textarea
            id="bullet-input"
            className="resume-textarea"
            rows={3}
            placeholder="e.g. Built and deployed REST APIs using Node.js that served 20,000 daily users…"
            value={bullet}
            onChange={(e) => {
              setBullet(e.target.value);
              if (rewriteState === 'done' || rewriteState === 'error') handleReset();
            }}
            disabled={rewriteState === 'loading'}
          />
          <p className="text-[11px] text-slate-700 mt-1">
            {bullet.trim().length} chars{bullet.trim().length < 10 ? ' (need at least 10)' : ''}
          </p>
        </div>

        {/* ── Step 2: Pick keywords ─────────────────────────────────────── */}
        <div>
          <label className="section-label block mb-2">
            Step 2 — pick 1–2 keywords to weave in&nbsp;
            <span className="normal-case font-normal text-slate-600">
              ({selected.length}/{MAX_SELECTED} selected)
            </span>
          </label>

          {/* Chips from analysis */}
          {missingKeywords.length > 0 ? (
            <div className="flex flex-wrap gap-2 mb-3">
              {missingKeywords.map((kw) => (
                <KwChip
                  key={kw}
                  label={kw}
                  active={selected.includes(kw)}
                  disabled={selected.length >= MAX_SELECTED}
                  onClick={() => toggleKeyword(kw)}
                />
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-600 mb-3">No missing keywords from analysis — type one below.</p>
          )}

          {/* Custom keyword fallback / override */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder={selected.length >= MAX_SELECTED ? 'Max 2 keywords selected' : 'Or type a custom keyword…'}
              value={customKw}
              onChange={(e) => {
                setCustomKw(e.target.value);
                if (rewriteState === 'done' || rewriteState === 'error') handleReset();
              }}
              disabled={rewriteState === 'loading' || selected.length >= MAX_SELECTED}
              className="flex-1 px-3 py-2 rounded-lg text-sm transition-all outline-none"
              style={{
                background: 'rgba(0,0,0,0.25)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: '#f1f5f9',
                fontSize: '0.8rem',
              }}
              onFocus={(e) => {
                e.target.style.borderColor = 'rgba(124,58,237,0.4)';
                e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.1)';
              }}
              onBlur={(e) => {
                e.target.style.borderColor = 'rgba(255,255,255,0.08)';
                e.target.style.boxShadow = 'none';
              }}
            />
            {customKw.trim() && (
              <button
                type="button"
                onClick={() => setCustomKw('')}
                className="text-slate-600 hover:text-slate-400 transition-colors text-xs"
                aria-label="Clear custom keyword"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* ── Step 3: Rewrite button ────────────────────────────────────── */}
        <button
          id="rewrite-btn"
          type="button"
          onClick={handleRewrite}
          disabled={!canSubmit}
          className="btn-primary py-3 px-6 text-sm flex items-center justify-center gap-2 self-start"
          style={{ minWidth: 160 }}
        >
          {rewriteState === 'loading' ? (
            <>
              <div className="spinner-sm" />
              Rewriting…
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
              </svg>
              Rewrite Bullet
            </>
          )}
        </button>

        {/* ── Error ────────────────────────────────────────────────────── */}
        {rewriteState === 'error' && (
          <div className="inline-error" role="alert">
            <svg className="w-4 h-4 flex-shrink-0 text-red-400 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            <div>
              <p className="font-medium mb-0.5">Rewrite failed</p>
              <p>{errorMsg}</p>
            </div>
          </div>
        )}

        {/* ── Result: before / after diff ──────────────────────────────── */}
        {rewriteState === 'done' && result && (
          <div className="flex flex-col gap-3 animate-fade-up">
            <div className="rewriter-divider">
              <span className="text-[11px] text-slate-600 uppercase tracking-wider font-semibold">Result</span>
            </div>

            {/* Before */}
            <div className="diff-before">
              <p className="diff-label">Original</p>
              <p>{submittedBullet}</p>
            </div>

            {/* Arrow */}
            <div className="flex justify-center">
              <svg className="w-5 h-5 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3" />
              </svg>
            </div>

            {/* After */}
            <div className="diff-after">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <p className="diff-label">Rewritten</p>
                  <p>{result.rewritten_bullet}</p>
                </div>
                <CopyButton text={result.rewritten_bullet} label="Copy rewrite" />
              </div>
            </div>

            {/* Change summary */}
            <div
              className="flex items-start gap-2 px-3 py-2.5 rounded-lg text-[12px] text-slate-400 leading-relaxed"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              <svg className="w-3.5 h-3.5 text-violet-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
              </svg>
              <span><span className="text-violet-400 font-medium">What changed:</span> {result.change_summary}</span>
            </div>

            {/* Disclaimer */}
            <p className="text-[11px] text-slate-700">
              ✦ Verify this rewrite is accurate before using it — you know your experience better than any AI.
            </p>

            {/* Try another */}
            <button
              type="button"
              onClick={handleReset}
              className="self-start flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-400 transition-colors mt-1"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
              Try a different bullet or keyword
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
