/**
 * LandingHero.tsx — Above-the-fold marketing section
 *
 * Explains the ATS problem, builds trust, and drives the visitor
 * to click "Check Your Resume" which scrolls to the tool.
 *
 * Design: full-width dark glassmorphism with animated stat counters,
 * a bold headline, social-proof badges, and a single clear CTA.
 */

import { useEffect, useRef, useState } from 'react';

// ─── Animated number counter ──────────────────────────────────────────────────

function useCountUp(target: number, duration = 1400, startWhen = false) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!startWhen) return;
    const start = performance.now();
    let raf: number;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * target));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, startWhen]);

  return value;
}

function StatCard({
  value,
  suffix,
  label,
  sublabel,
  color,
  started,
}: {
  value: number;
  suffix: string;
  label: string;
  sublabel: string;
  color: string;
  started: boolean;
}) {
  const displayed = useCountUp(value, 1600, started);

  return (
    <div
      className="flex flex-col items-center gap-1 px-6 py-5 rounded-2xl"
      style={{
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.07)',
      }}
    >
      <span
        className="text-4xl font-extrabold tracking-tight tabular-nums"
        style={{ color }}
      >
        {displayed}
        {suffix}
      </span>
      <span className="text-sm font-semibold text-slate-300 text-center">{label}</span>
      <span className="text-[11px] text-slate-600 text-center leading-snug">{sublabel}</span>
    </div>
  );
}

// ─── Feature pill ─────────────────────────────────────────────────────────────

function FeaturePill({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div
      className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm text-slate-400"
      style={{
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      {icon}
      <span>{text}</span>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function LandingHero() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [statsStarted, setStatsStarted] = useState(false);

  // Start counters when the section enters viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStatsStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scrollToTool = () => {
    const el = document.getElementById('tool');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section
      ref={sectionRef}
      aria-label="About ResumeMatch"
      className="relative overflow-hidden"
      style={{ padding: '80px 0 72px' }}
    >
      {/* Background glow orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[900px] h-[500px] opacity-[0.12]"
        style={{ background: 'radial-gradient(ellipse at top, #7c3aed 0%, transparent 65%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-40 -left-40 w-[500px] h-[500px] opacity-[0.05]"
        style={{ background: 'radial-gradient(circle, #6d28d9 0%, transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-40 -right-40 w-[500px] h-[500px] opacity-[0.05]"
        style={{ background: 'radial-gradient(circle, #2563eb 0%, transparent 70%)' }}
      />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6">

        {/* ── Eyebrow label ──────────────────────────────────────────────── */}
        <div className="flex justify-center mb-6 animate-fade-up">
          <div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold tracking-widest uppercase"
            style={{
              background: 'rgba(124,58,237,0.12)',
              border: '1px solid rgba(124,58,237,0.3)',
              color: '#a78bfa',
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
            AI-Powered Resume Analysis
          </div>
        </div>

        {/* ── Headline ───────────────────────────────────────────────────── */}
        <div
          className="text-center mb-6 animate-fade-up"
          style={{ animationDelay: '0.08s', animationFillMode: 'both' }}
        >
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.08] mb-5">
            <span className="gradient-text">Most resumes</span>
            <br />
            <span className="text-slate-100">never reach a human.</span>
          </h1>
          <p className="text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Industry estimates suggest{' '}
            <span className="text-slate-200 font-semibold">
              the majority of applications are filtered out by ATS software
            </span>{' '}
            before a recruiter ever sees them — often simply because of missing keywords or
            formatting that breaks the parser.
          </p>
        </div>

        {/* ── Stats row ──────────────────────────────────────────────────── */}
        <div
          className="grid grid-cols-3 gap-4 mb-10 animate-fade-up"
          style={{ animationDelay: '0.15s', animationFillMode: 'both' }}
        >
          <StatCard
            value={75}
            suffix="%"
            label="of resumes rejected by ATS"
            sublabel="before a human reads them*"
            color="#f472b6"
            started={statsStarted}
          />
          <StatCard
            value={10}
            suffix="s"
            label="to get your match score"
            sublabel="powered by Claude claude-sonnet-4-6"
            color="#a78bfa"
            started={statsStarted}
          />
          <StatCard
            value={3}
            suffix="+"
            label="actionable bullet rewrites"
            sublabel="grounded in your real experience"
            color="#34d399"
            started={statsStarted}
          />
        </div>

        {/* ── CTA ────────────────────────────────────────────────────────── */}
        <div
          className="flex flex-col items-center gap-4 mb-12 animate-fade-up"
          style={{ animationDelay: '0.22s', animationFillMode: 'both' }}
        >
          <button
            id="hero-cta"
            onClick={scrollToTool}
            className="btn-primary py-4 px-10 text-base font-bold flex items-center gap-2.5 group"
            style={{ fontSize: '1rem', borderRadius: '14px' }}
          >
            Check Your Resume
            <svg
              className="w-5 h-5 transition-transform group-hover:translate-y-0.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
            </svg>
          </button>
          <p className="text-xs text-slate-600">
            Free · No sign-up · Your data never stored
          </p>
        </div>

        {/* ── What it does ───────────────────────────────────────────────── */}
        <div
          className="animate-fade-up"
          style={{ animationDelay: '0.28s', animationFillMode: 'both' }}
        >
          <p className="text-[11px] uppercase tracking-widest text-slate-700 text-center mb-4 font-semibold">
            What you get
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <FeaturePill
              icon={
                <svg className="w-4 h-4 text-indigo-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              }
              text="ATS match score 0–100"
            />
            <FeaturePill
              icon={
                <svg className="w-4 h-4 text-violet-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" />
                </svg>
              }
              text="Missing hard & soft skills"
            />
            <FeaturePill
              icon={
                <svg className="w-4 h-4 text-amber-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              }
              text="ATS formatting warnings"
            />
            <FeaturePill
              icon={
                <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                </svg>
              }
              text="AI bullet rewrites — no fabrication"
            />
            <FeaturePill
              icon={
                <svg className="w-4 h-4 text-sky-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                </svg>
              }
              text="API key server-side only"
            />
          </div>
        </div>

        {/* ── Stat disclaimer ────────────────────────────────────────────── */}
        <p
          className="text-center text-[10px] text-slate-700 mt-8 animate-fade-up"
          style={{ animationDelay: '0.32s', animationFillMode: 'both' }}
        >
          * 75% is a commonly cited industry estimate, not a verified academic figure. Sources
          vary; the takeaway is that keyword and formatting alignment matters significantly.
        </p>
      </div>
    </section>
  );
}
