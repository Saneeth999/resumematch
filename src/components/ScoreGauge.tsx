/**
 * ScoreGauge.tsx — Animated circular SVG gauge for match_score
 *
 * Shows 0-100 with:
 *   - Red  arc for score < 50
 *   - Amber arc for 50-74
 *   - Green arc for 75+
 * The arc animates from 0 to the target value on mount.
 */

import { useEffect, useRef, useState } from 'react';

interface ScoreGaugeProps {
  score: number; // 0-100
}

function scoreColor(score: number): string {
  if (score >= 75) return '#10b981'; // emerald
  if (score >= 50) return '#f59e0b'; // amber
  return '#ef4444'; // red
}

function scoreLabel(score: number): string {
  if (score >= 75) return 'Strong Match';
  if (score >= 50) return 'Moderate Match';
  return 'Weak Match';
}

export default function ScoreGauge({ score }: ScoreGaugeProps) {
  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));

  // SVG dimensions
  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const r = 78;
  const strokeWidth = 12;
  const circumference = 2 * Math.PI * r; // ≈ 490

  // Animate dashoffset from 0 → target
  const [displayedOffset, setDisplayedOffset] = useState(circumference);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const targetOffset = circumference - (clampedScore / 100) * circumference;
    const startOffset = circumference;
    const duration = 1400; // ms
    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out cubic
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const currentOffset = startOffset + (targetOffset - startOffset) * easedProgress;
      setDisplayedOffset(currentOffset);
      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      }
    };

    animFrameRef.current = requestAnimationFrame(animate);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [clampedScore, circumference]);

  const color = scoreColor(clampedScore);
  const label = scoreLabel(clampedScore);

  // Displayed counter (integer, animates up)
  const [displayedScore, setDisplayedScore] = useState(0);
  useEffect(() => {
    const duration = 1200;
    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      setDisplayedScore(Math.round(easedProgress * clampedScore));
      if (progress < 1) requestAnimationFrame(animate);
    };

    requestAnimationFrame(animate);
  }, [clampedScore]);

  return (
    <div className="flex flex-col items-center gap-4 animate-fade-up">
      <div className="relative">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          aria-label={`Match score: ${clampedScore} out of 100`}
          role="img"
        >
          {/* Glow filter */}
          <defs>
            <filter id="gauge-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="arc-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={color} stopOpacity="0.7" />
              <stop offset="100%" stopColor={color} />
            </linearGradient>
          </defs>

          {/* Track ring */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={strokeWidth}
          />

          {/* Active arc */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={displayedOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
            filter="url(#gauge-glow)"
          />

          {/* Score number */}
          <text
            x={cx}
            y={cy - 8}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={color}
            fontSize="42"
            fontWeight="800"
            fontFamily="Inter, sans-serif"
          >
            {displayedScore}
          </text>

          {/* /100 */}
          <text
            x={cx}
            y={cy + 26}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="rgba(255,255,255,0.3)"
            fontSize="13"
            fontFamily="Inter, sans-serif"
          >
            out of 100
          </text>
        </svg>

        {/* Subtle outer ring glow */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${color}14 30%, transparent 70%)`,
          }}
        />
      </div>

      {/* Label badge */}
      <div
        className="px-4 py-1.5 rounded-full text-sm font-semibold"
        style={{
          background: `${color}22`,
          border: `1px solid ${color}55`,
          color: color,
        }}
      >
        {label}
      </div>
    </div>
  );
}
