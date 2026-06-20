/**
 * App.tsx — ResumeMatch main application
 *
 * States: idle → loading → results | error
 *
 * Layout:
 *   Header
 *   Two-column input panel (Resume | Job Description)
 *     - each: textarea + UploadZone
 *   Analyze button
 *   Results panel (ScoreGauge + SkillChips + KeywordSuggestions)
 */

import { useState, useRef } from 'react';
import LandingHero from './components/LandingHero';
import UploadZone from './components/UploadZone';
import ScoreGauge from './components/ScoreGauge';
import SkillChips from './components/SkillChips';
import KeywordSuggestions from './components/KeywordSuggestions';
import FormattingIssues from './components/FormattingIssues';
import BulletRewriter from './components/BulletRewriter';
import { analyzeResume } from './lib/api';
import type { ScoreResult } from './lib/api';

// ── Types ──────────────────────────────────────────────────────────────────

type AppState = 'idle' | 'loading' | 'results' | 'error';

// ── Helpers ────────────────────────────────────────────────────────────────

const LOADING_STEPS = [
  'Parsing your documents…',
  'Extracting keywords from job description…',
  'Comparing skill sets…',
  'Generating suggested rewrites…',
  'Finalising score…',
];

function useLoadingMessage() {
  const [step, setStep] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const start = () => {
    setStep(0);
    intervalRef.current = setInterval(() => {
      setStep((s) => (s < LOADING_STEPS.length - 1 ? s + 1 : s));
    }, 1800);
  };

  const stop = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
  };

  return { message: LOADING_STEPS[step], start, stop };
}

// ── Component ──────────────────────────────────────────────────────────────

export default function App() {
  const [appState, setAppState] = useState<AppState>('idle');
  const [resumeText, setResumeText] = useState('');
  const [jobText, setJobText] = useState('');
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [fromCache, setFromCache] = useState(false);
  const { message: loadingMsg, start: startLoading, stop: stopLoading } = useLoadingMessage();
  const resultsRef = useRef<HTMLDivElement>(null);

  const canAnalyze =
    appState !== 'loading' && resumeText.trim().length >= 30 && jobText.trim().length >= 30;

  // ── Analyze handler ────────────────────────────────────────────────────

  const handleAnalyze = async () => {
    if (!canAnalyze) return;
    setAppState('loading');
    setResult(null);
    setErrorMsg('');
    setFromCache(false);
    startLoading();

    const response = await analyzeResume(resumeText, jobText);
    stopLoading();

    if (!response.ok) {
      setErrorMsg(response.error);
      setAppState('error');
      return;
    }

    setResult(response.data);
    setFromCache(response.fromCache);
    setAppState('results');

    // Scroll to results (skip on cache hit — already visible)
    if (!response.fromCache) {
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  };

  // ── Reset ──────────────────────────────────────────────────────────────

  const handleReset = () => {
    setAppState('idle');
    setResult(null);
    setErrorMsg('');
    setResumeText('');
    setJobText('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isLoading = appState === 'loading';

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-base)' }}>
      {/* ── Fixed background grid ───────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.7) 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />

      {/* ── Landing hero ─────────────────────────────────────────────── */}
      <LandingHero />

      {/* ── Divider ────────────────────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="max-w-5xl mx-auto px-6"
      >
        <div className="h-px bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
      </div>

      {/* ── Tool section ─────────────────────────────────────────────── */}
      <div id="tool" className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pb-24 pt-16">

        {/* ── Tool header ──────────────────────────────────────────── */}
        <header className="text-center mb-10 animate-fade-up">
          <h2
            className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-3 gradient-text"
            id="tool-heading"
          >
            ResumeMatch
          </h2>
          <p className="text-slate-500 max-w-lg mx-auto text-sm leading-relaxed">
            Upload or paste your resume and the job description below.
            Results appear in about 10 seconds.
          </p>
        </header>

        {/* ── Input Panel ───────────────────────────────────────────────── */}
        <div
          className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6"
          style={{ animationDelay: '0.1s', animationFillMode: 'both' }}
        >
          {/* Resume panel */}
          <InputPanel
            id="resume"
            title="Your Resume"
            icon={
              <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            }
            placeholder="Paste your resume text here, or upload a PDF / DOCX file above…"
            value={resumeText}
            onChange={setResumeText}
            onFileText={setResumeText}
            disabled={isLoading}
            uploadLabel="Resume"
          />

          {/* Job Description panel */}
          <InputPanel
            id="job-description"
            title="Job Description"
            icon={
              <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 14.15v4.25c0 1.094-.787 2.036-1.872 2.18-2.087.277-4.216.42-6.378.42s-4.291-.143-6.378-.42c-1.085-.144-1.872-1.086-1.872-2.18v-4.25m16.5 0a2.18 2.18 0 00.75-1.661V8.706c0-1.081-.768-2.015-1.837-2.175a48.114 48.114 0 00-3.413-.387m4.5 8.006c-.194.165-.42.295-.673.38A23.978 23.978 0 0112 15.75c-2.648 0-5.195-.429-7.577-1.22a2.016 2.016 0 01-.673-.38m0 0A2.18 2.18 0 013 12.489V8.706c0-1.081.768-2.015 1.837-2.175a48.111 48.111 0 013.413-.387m7.5 0V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25v.894m7.5 0a48.667 48.667 0 00-7.5 0" />
              </svg>
            }
            placeholder="Paste the job description here…"
            value={jobText}
            onChange={setJobText}
            onFileText={setJobText}
            disabled={isLoading}
            uploadLabel="Job Description"
          />
        </div>

        {/* ── Character counters ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-5 mb-6">
          <CharCounter text={resumeText} label="resume" />
          <CharCounter text={jobText} label="job description" />
        </div>

        {/* ── Analyze CTA ───────────────────────────────────────────────── */}
        <div className="flex flex-col items-center gap-4">
          <button
            id="analyze-btn"
            onClick={handleAnalyze}
            disabled={!canAnalyze}
            className="btn-primary w-full max-w-sm py-4 text-base flex items-center justify-center gap-3"
            aria-busy={isLoading}
          >
            {isLoading ? (
              <>
                <div className="spinner" />
                <span>{loadingMsg}</span>
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                </svg>
                Analyze Match
              </>
            )}
          </button>

          {!canAnalyze && !isLoading && (
            <p className="text-xs text-slate-600">
              Add your resume and job description (at least 30 chars each) to continue.
            </p>
          )}
        </div>

        {/* ── Error state ────────────────────────────────────────────────── */}
        {appState === 'error' && (
          <div className="mt-8 inline-error max-w-2xl mx-auto animate-fade-up" role="alert">
            <svg className="w-5 h-5 flex-shrink-0 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            <div>
              <p className="font-semibold mb-0.5">Analysis failed</p>
              <p>{errorMsg}</p>
            </div>
          </div>
        )}

        {/* ── Results Panel ────────────────────────────────────────────────── */}
        {appState === 'results' && result && (
          <div ref={resultsRef} className="mt-14 flex flex-col gap-8">
            {/* Section divider with optional cache badge */}
            <div className="flex items-center gap-4">
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-slate-700 to-transparent" />
              <div className="flex items-center gap-2">
                <span className="section-label">Analysis Results</span>
                {fromCache && (
                  <span
                    className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{
                      background: 'rgba(16,185,129,0.12)',
                      border: '1px solid rgba(16,185,129,0.25)',
                      color: '#34d399',
                    }}
                    title="Results served from session cache — no new API call was made"
                  >
                    <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                    </svg>
                    From cache
                  </span>
                )}
              </div>
              <div className="flex-1 h-px bg-gradient-to-r from-transparent via-slate-700 to-transparent" />
            </div>

            {/* Score + Skills grid */}
            <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-8 items-start">
              {/* Left: Score gauge */}
              <div className="glass-card p-8 flex flex-col items-center gap-2 min-w-[220px]">
                <p className="section-label mb-2">ATS Match Score</p>
                <ScoreGauge score={result.match_score} />
              </div>

              {/* Right: Missing skills (hard + soft only) */}
              <div className="glass-card p-6 flex flex-col gap-2">
                <p className="section-label mb-2">Skill Gaps</p>
                <SkillChips
                  hardSkills={result.missing_hard_skills}
                  softSkills={result.missing_soft_skills}
                />
              </div>
            </div>

            {/* ATS Formatting Check — its own card */}
            <div className="glass-card p-6">
              <FormattingIssues issues={result.formatting_issues} />
            </div>

            {/* Keyword gap bullets */}
            {result.top_3_keyword_gaps_with_suggested_bullets.length > 0 && (
              <div className="glass-card p-6">
                <KeywordSuggestions
                  gaps={result.top_3_keyword_gaps_with_suggested_bullets}
                />
              </div>
            )}

            {/* ── Bullet Rewriter ─────────────────────────────────────── */}
            <div className="glass-card p-6">
              <BulletRewriter
                missingKeywords={[
                  ...result.missing_hard_skills,
                  ...result.missing_soft_skills,
                ]}
              />
            </div>

            {/* Analyze again button */}
            <div className="flex justify-center pt-2">
              <button
                onClick={handleReset}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-medium transition-all"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#94a3b8',
                }}
                id="reset-btn"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                </svg>
                Analyze Another Resume
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="relative z-10 text-center pb-8 text-xs text-slate-700">
        ResumeMatch · AI analysis is a guide, not a guarantee · Always verify before applying
      </footer>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────

interface InputPanelProps {
  id: string;
  title: string;
  icon: React.ReactNode;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  onFileText: (v: string) => void;
  disabled: boolean;
  uploadLabel: string;
}

function InputPanel({
  id,
  title,
  icon,
  placeholder,
  value,
  onChange,
  onFileText,
  disabled,
  uploadLabel,
}: InputPanelProps) {
  return (
    <div className="glass-card p-5 flex flex-col gap-4 animate-fade-up">
      {/* Panel header */}
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="text-sm font-semibold text-slate-200">{title}</h2>
      </div>

      {/* Upload zone */}
      <UploadZone onText={onFileText} disabled={disabled} label={uploadLabel} />

      {/* Divider */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-slate-800" />
        <span className="text-[11px] text-slate-600 uppercase tracking-wider">or paste text</span>
        <div className="flex-1 h-px bg-slate-800" />
      </div>

      {/* Textarea */}
      <textarea
        id={`${id}-textarea`}
        className="resume-textarea"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        rows={10}
        aria-label={`${title} text input`}
      />
    </div>
  );
}

function CharCounter({ text, label }: { text: string; label: string }) {
  const len = text.trim().length;
  const color = len >= 30 ? 'text-emerald-600' : 'text-slate-700';
  return (
    <p className={`text-[11px] text-right ${color} transition-colors`}>
      {len.toLocaleString()} chars{len < 30 ? ` (need ${30 - len} more for ${label})` : ''}
    </p>
  );
}
