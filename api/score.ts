/**
 * Vercel Serverless Function: /api/score
 *
 * Receives { resumeText, jobDescriptionText } from the client,
 * calls Claude claude-sonnet-4-6 with a structured JSON prompt,
 * parses and validates the response defensively, and returns it.
 *
 * The ANTHROPIC_API_KEY is stored in the environment and is
 * NEVER sent to or exposed to the client.
 *
 * RATE LIMITING
 * Simple in-memory sliding-window: 10 requests/min per IP on this endpoint.
 * Resets on Vercel cold starts (acceptable — prevents burst abuse within
 * a single warm instance). Returns 429 with a clear Retry-After message.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import Anthropic from '@anthropic-ai/sdk';

// ─── Schema ─────────────────────────────────────────────────────────────────

export interface KeywordGap {
  keyword: string;
  suggested_bullet: string;
}

export interface ScoreResult {
  match_score: number;
  missing_hard_skills: string[];
  missing_soft_skills: string[];
  formatting_issues: string[];
  top_3_keyword_gaps_with_suggested_bullets: KeywordGap[];
}

// ─── Rate limiter ─────────────────────────────────────────────────────────────

const RL_WINDOW_MS = 60_000;   // 1-minute window
const RL_MAX_SCORE = 10;       // max /api/score calls per window per IP

interface RLEntry { count: number; windowStart: number }
const _rl = new Map<string, RLEntry>();

function getClientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0].trim();
  if (Array.isArray(fwd) && fwd.length > 0) return fwd[0];
  return (req.socket as { remoteAddress?: string })?.remoteAddress ?? 'unknown';
}

/** Returns a user-facing error string if rate-limited, or null if ok. */
function checkRateLimit(ip: string, maxReq = RL_MAX_SCORE): string | null {
  const now = Date.now();
  let entry = _rl.get(ip);

  if (!entry || now - entry.windowStart > RL_WINDOW_MS) {
    entry = { count: 1, windowStart: now };
    _rl.set(ip, entry);
    return null;
  }

  entry.count++;
  if (entry.count > maxReq) {
    const waitSec = Math.ceil((RL_WINDOW_MS - (now - entry.windowStart)) / 1000);
    return `Too many requests — please wait ${waitSec} second${waitSec !== 1 ? 's' : ''} and try again.`;
  }
  return null;
}

// ─── Prompt ─────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are an expert ATS (Applicant Tracking System) resume analyzer. \
Compare the resume against the job description and return ONLY valid JSON — no prose, \
no markdown fences, no extra keys.

Schema (return exactly this structure):
{
  "match_score": number 0-100,
  "missing_hard_skills": string[],
  "missing_soft_skills": string[],
  "formatting_issues": string[],
  "top_3_keyword_gaps_with_suggested_bullets": [
    { "keyword": string, "suggested_bullet": string }
  ]
}

FIELD GUIDANCE
──────────────
match_score
  Overall keyword + skills alignment as a percentage (0 = no match, 100 = perfect).

missing_hard_skills
  Technical skills, tools, frameworks, certifications explicitly required or strongly
  preferred by the job description that are absent from the resume.

missing_soft_skills
  Leadership, communication, collaboration, and other non-technical competencies the
  JD emphasizes that the resume doesn't reflect.

formatting_issues
  ATS-breaking patterns detectable from the extracted plain text. Check for:
  • Contact info appearing far from the top of the text (suggests it was in a header
    that ATS systems typically skip or mis-parse)
  • Missing standard section headers (Summary/Objective, Experience, Education, Skills)
  • Dates formatted inconsistently across roles (e.g. "Jan 2020" vs "2020-01")
  • Lines that abruptly restart mid-list (common artifact of multi-column or table layout
    being flattened by ATS parsers)
  • Text that reads as a single extremely long run-on sentence with no structure (may
    indicate a text-box or shape that ATS scraped as one block)
  • Non-ASCII decorative characters (●, ■, ▶, →, ✓, ★) that render as boxes in some
    ATS parsers — flag only if used heavily (> 4 per page equivalent)
  • Very long URLs (> 80 chars) that may line-wrap and break in PDF-to-text conversion
  • No measurable achievements anywhere in the experience section
  Each entry must be a specific, actionable sentence. Return [] if none detected.

top_3_keyword_gaps_with_suggested_bullets
  Up to 3 keywords from missing_hard_skills or missing_soft_skills for which you can
  write a grounded suggested_bullet. Base each bullet strictly on experience already
  present in the resume — same employer, same scope, same metrics. Do NOT invent
  employers, titles, numbers, or skills the candidate hasn't mentioned.
  Omit a keyword from this list entirely if it can't be honestly grounded.`;

// ─── Helpers ────────────────────────────────────────────────────────────────

function stripCodeFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
    .trim();
}

function isValidScoreResult(obj: unknown): obj is ScoreResult {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj as Record<string, unknown>;

  if (typeof r.match_score !== 'number' || r.match_score < 0 || r.match_score > 100) return false;
  if (!Array.isArray(r.missing_hard_skills)) return false;
  if (!Array.isArray(r.missing_soft_skills)) return false;
  if (!Array.isArray(r.formatting_issues)) return false;
  if (!Array.isArray(r.top_3_keyword_gaps_with_suggested_bullets)) return false;

  for (const gap of r.top_3_keyword_gaps_with_suggested_bullets as unknown[]) {
    if (
      !gap ||
      typeof gap !== 'object' ||
      typeof (gap as Record<string, unknown>).keyword !== 'string' ||
      typeof (gap as Record<string, unknown>).suggested_bullet !== 'string'
    ) {
      return false;
    }
  }

  return true;
}

// ─── Handler ────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  // ── Rate limiting ───────────────────────────────────────────────────────
  const ip = getClientIp(req);
  const rlError = checkRateLimit(ip);
  if (rlError) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({ error: rlError });
  }

  // ── Input validation ────────────────────────────────────────────────────
  const { resumeText, jobDescriptionText } = req.body as {
    resumeText?: unknown;
    jobDescriptionText?: unknown;
  };

  if (!resumeText || typeof resumeText !== 'string' || resumeText.trim().length < 30) {
    return res.status(400).json({ error: 'Resume text is missing or too short (min 30 chars).' });
  }
  if (
    !jobDescriptionText ||
    typeof jobDescriptionText !== 'string' ||
    jobDescriptionText.trim().length < 30
  ) {
    return res.status(400).json({ error: 'Job description is missing or too short (min 30 chars).' });
  }

  // ── API key check ───────────────────────────────────────────────────────
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server configuration error: ANTHROPIC_API_KEY is not set.' });
  }

  // ── Claude call ─────────────────────────────────────────────────────────
  const client = new Anthropic({ apiKey });

  let rawText: string;
  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: `RESUME:\n${resumeText.trim()}\n\nJOB DESCRIPTION:\n${jobDescriptionText.trim()}`,
        },
      ],
    });

    rawText = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');
  } catch (err: unknown) {
    console.error('[score] Claude API error:', err);
    const msg = err instanceof Error ? err.message : String(err);
    return res.status(502).json({ error: `Claude API call failed: ${msg}` });
  }

  // ── Parse & validate ────────────────────────────────────────────────────
  const cleaned = stripCodeFences(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    console.error('[score] JSON parse failed. Raw text:', rawText);
    return res.status(500).json({ error: 'The AI returned a non-JSON response. Please try again.' });
  }

  if (!isValidScoreResult(parsed)) {
    console.error('[score] Schema validation failed. Parsed:', parsed);
    return res.status(500).json({ error: 'AI response did not match expected schema. Please try again.' });
  }

  const result: ScoreResult = {
    match_score: Math.round(parsed.match_score),
    missing_hard_skills: parsed.missing_hard_skills.map(String),
    missing_soft_skills: parsed.missing_soft_skills.map(String),
    formatting_issues: parsed.formatting_issues.map(String),
    top_3_keyword_gaps_with_suggested_bullets:
      parsed.top_3_keyword_gaps_with_suggested_bullets.slice(0, 3).map((g) => ({
        keyword: String(g.keyword),
        suggested_bullet: String(g.suggested_bullet),
      })),
  };

  console.log(`[score] ✓ ${ip} → score ${result.match_score}/100`);
  return res.status(200).json(result);
}
