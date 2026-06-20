/**
 * Vercel Serverless Function: /api/rewrite
 *
 * Receives { originalBullet, keywords: string[] } from the client.
 * Asks Claude to rewrite the bullet to surface the keywords naturally —
 * without inventing any new claims, metrics, employers, or titles.
 *
 * Returns { rewritten_bullet, change_summary }
 *
 * The ANTHROPIC_API_KEY is stored in the environment and is
 * NEVER sent to or exposed to the client.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import Anthropic from '@anthropic-ai/sdk';

// ─── Schema ──────────────────────────────────────────────────────────────────

export interface RewriteResult {
  rewritten_bullet: string;
  change_summary: string;
}

// ─── Prompt ──────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are an expert resume writer. Your job is to rewrite a single resume bullet point so it naturally surfaces one or two specific keywords — without adding any information that wasn't in the original.

STRICT RULES (violating any of these is a failure):
1. Preserve every factual claim in the original — same employer, same role, same project, same scope, same metrics, same timeframe. Do NOT invent new numbers, tools, outcomes, or employers.
2. The keyword must be woven in so it reads as natural English — not appended, not bolded, not inserted awkwardly. A human recruiter should not feel it was "stuffed" in.
3. If the keyword genuinely cannot be inserted without fabricating something, return the original bullet unchanged and explain why in change_summary.
4. Keep the result to one concise bullet point (≤ 2 lines). Do not split it into multiple bullets.
5. Maintain standard resume style: third-person implied subject, active voice, past tense for completed work.
6. Return ONLY valid JSON matching this schema, no other text:

{
  "rewritten_bullet": string,
  "change_summary": string  // one sentence explaining what changed and how the keyword was integrated
}`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function stripCodeFences(raw: string): string {
  return raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
}

function isValidRewriteResult(obj: unknown): obj is RewriteResult {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj as Record<string, unknown>;
  return typeof r.rewritten_bullet === 'string' && typeof r.change_summary === 'string';
}

// ─── Handler ─────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  // ── Input validation ────────────────────────────────────────────────────
  const { originalBullet, keywords } = req.body as {
    originalBullet?: unknown;
    keywords?: unknown;
  };

  if (!originalBullet || typeof originalBullet !== 'string' || originalBullet.trim().length < 10) {
    return res.status(400).json({ error: 'Original bullet is missing or too short (min 10 chars).' });
  }

  if (!Array.isArray(keywords) || keywords.length === 0 || keywords.length > 2) {
    return res.status(400).json({ error: 'Provide 1–2 keywords to weave in.' });
  }

  const cleanKeywords = keywords
    .map((k) => (typeof k === 'string' ? k.trim() : ''))
    .filter(Boolean);

  if (cleanKeywords.length === 0) {
    return res.status(400).json({ error: 'At least one non-empty keyword is required.' });
  }

  // ── API key ─────────────────────────────────────────────────────────────
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Server configuration error: ANTHROPIC_API_KEY is not set.' });
  }

  const client = new Anthropic({ apiKey });

  const userMessage = [
    `Original bullet:`,
    `"${originalBullet.trim()}"`,
    ``,
    `Keyword(s) to surface naturally: ${cleanKeywords.map((k) => `"${k}"`).join(', ')}`,
  ].join('\n');

  // ── Claude call ─────────────────────────────────────────────────────────
  let rawText: string;
  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 512,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMessage }],
    });

    rawText = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');
  } catch (err: unknown) {
    console.error('[rewrite] Claude API error:', err);
    const msg = err instanceof Error ? err.message : String(err);
    return res.status(502).json({ error: `Claude API call failed: ${msg}` });
  }

  // ── Parse & validate ────────────────────────────────────────────────────
  const cleaned = stripCodeFences(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    console.error('[rewrite] JSON parse failed. Raw:', rawText);
    return res.status(500).json({ error: 'AI returned a non-JSON response. Please try again.' });
  }

  if (!isValidRewriteResult(parsed)) {
    console.error('[rewrite] Schema validation failed:', parsed);
    return res.status(500).json({ error: 'AI response did not match expected schema. Please try again.' });
  }

  const result: RewriteResult = {
    rewritten_bullet: parsed.rewritten_bullet.trim(),
    change_summary: parsed.change_summary.trim(),
  };

  console.log(`[rewrite] ✓ "${cleanKeywords.join(', ')}" woven into bullet`);
  return res.status(200).json(result);
}
