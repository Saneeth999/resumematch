/**
 * api.ts — Client-side wrappers for the ResumeMatch API
 *
 * All Anthropic API calls happen server-side via Vercel functions.
 * This module constructs requests and normalises responses into
 * discriminated-union result types so callers always handle both paths.
 *
 * SESSION CACHE
 * analyzeResume() maintains an in-memory Map keyed by a hash of the
 * (resumeText, jobDescriptionText) pair. On a cache hit, the stored
 * ScoreResult is returned immediately — no network call is made.
 * The cache lives for the lifetime of the browser tab.
 */

// ─── Session cache ────────────────────────────────────────────────────────────

/**
 * djb2-inspired rolling hash over a string.
 * Fast, good distribution, good enough for a session dedup key.
 */
function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  }
  return h;
}

function makeCacheKey(resumeText: string, jdText: string): string {
  // Hash both full strings separately then XOR — avoids collisions from
  // simple concatenation when one string is a prefix of the other.
  const rHash = djb2(resumeText.trim());
  const jHash = djb2(jdText.trim());
  // Mix lengths in so "aaaa"+"b" ≠ "aaa"+"ab"
  return `${rHash ^ jHash}-${resumeText.trim().length}-${jdText.trim().length}`;
}

const _scoreCache = new Map<string, ScoreResult>();

// ─── Shared types ────────────────────────────────────────────────────────────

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

export interface RewriteResult {
  rewritten_bullet: string;
  change_summary: string;
}

interface ApiError {
  error: string;
}

// ─── Generic fetch helper ─────────────────────────────────────────────────────

type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: string };

async function postJSON<T>(url: string, body: unknown): Promise<ApiResponse<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (networkErr) {
    return {
      ok: false,
      error: `Network error — could not reach the server. ${
        networkErr instanceof Error ? networkErr.message : String(networkErr)
      }`,
    };
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    return { ok: false, error: `Server returned non-JSON (HTTP ${response.status}).` };
  }

  if (!response.ok) {
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? String((parsed as ApiError).error)
        : `Unexpected server error (HTTP ${response.status}).`;
    return { ok: false, error: errMsg };
  }

  return { ok: true, data: parsed as T };
}

// ─── Public API ───────────────────────────────────────────────────────────────

// AnalyzeResponse carries fromCache:true when returned from the session cache
export type AnalyzeResponse =
  | { ok: true; data: ScoreResult; fromCache: boolean }
  | { ok: false; error: string; fromCache: false };
export type RewriteResponse = ApiResponse<RewriteResult>;

/** POST /api/score — full resume analysis, with session-level caching */
export async function analyzeResume(
  resumeText: string,
  jobDescriptionText: string
): Promise<AnalyzeResponse> {
  const key = makeCacheKey(resumeText, jobDescriptionText);

  // ── Cache hit ──────────────────────────────────────────────────────────
  const cached = _scoreCache.get(key);
  if (cached) {
    console.debug('[api] cache hit — skipping API call');
    return { ok: true, data: cached, fromCache: true };
  }

  // ── Live call ──────────────────────────────────────────────────────────
  const result = await postJSON<ScoreResult>('/api/score', { resumeText, jobDescriptionText });
  if (result.ok) {
    _scoreCache.set(key, result.data);
    return { ok: true, data: result.data, fromCache: false };
  }
  return { ok: false, error: result.error, fromCache: false };
}

/**
 * POST /api/rewrite — rewrite a single bullet to surface 1–2 keywords naturally.
 * keywords: array of 1 or 2 strings from the missing-keyword lists.
 */
export function rewriteBullet(
  originalBullet: string,
  keywords: string[]
): Promise<RewriteResponse> {
  return postJSON<RewriteResult>('/api/rewrite', { originalBullet, keywords });
}

