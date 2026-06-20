/**
 * server.cjs — Local development API server
 *
 * Runs as a standalone Express server on port 3000, handling
 * /api/score by calling the Anthropic Claude API directly.
 * Vite (port 5173) proxies /api/* to this server.
 *
 * Usage:
 *   node server.cjs
 *   (in another terminal) npm run dev
 *
 * This is ONLY for local development. In production, the
 * api/score.ts Vercel function handles requests.
 */

const express = require('express');
const Anthropic = require('@anthropic-ai/sdk').default;
const mammoth = require('mammoth');
const multer = require('multer');
const path = require('path');

// Load .env.local
const fs = require('fs');
const envPath = path.join(__dirname, '.env.local');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

const app = express();
app.use(express.json({ limit: '4mb' }));

// In-memory multer for file uploads
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// CORS for Vite dev server
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  next();
});

// ── /api/parse-docx ──────────────────────────────────────────────────────────
app.post('/api/parse-docx', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }
  if (!req.file.originalname.endsWith('.docx')) {
    return res.status(400).json({ error: 'Only .docx files are supported.' });
  }
  try {
    const result = await mammoth.extractRawText({ buffer: req.file.buffer });
    const text = result.value.trim();
    if (!text) {
      return res.status(422).json({ error: 'No text could be extracted from the DOCX file.' });
    }
    console.log(`[parse-docx] ✓ Extracted ${text.length} chars from ${req.file.originalname}`);
    return res.status(200).json({ text });
  } catch (err) {
    return res.status(500).json({ error: `DOCX parsing failed: ${err.message}` });
  }
});


// ── Rate limiter ─────────────────────────────────────────────────────

const RL_WINDOW_MS = 60_000;
const _rl = new Map(); // ip → { count, windowStart }

function getIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return req.socket?.remoteAddress ?? 'unknown';
}

/** Returns error string if rate-limited, or null if ok */
function checkRateLimit(ip, max) {
  const now = Date.now();
  let e = _rl.get(ip);
  if (!e || now - e.windowStart > RL_WINDOW_MS) {
    _rl.set(ip, { count: 1, windowStart: now });
    return null;
  }
  e.count++;
  if (e.count > max) {
    const wait = Math.ceil((RL_WINDOW_MS - (now - e.windowStart)) / 1000);
    return `Too many requests — please wait ${wait} second${wait !== 1 ? 's' : ''} and try again.`;
  }
  return null;
}

// ── Score prompt ─────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are an expert ATS (Applicant Tracking System) resume analyzer. Compare the resume against the job description and return ONLY valid JSON — no prose, no markdown fences, no extra keys.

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
  Overall keyword + skills alignment as a percentage.

missing_hard_skills
  Technical skills, tools, frameworks, certifications required or strongly preferred by the JD that are absent from the resume.

missing_soft_skills
  Leadership, communication, collaboration, and other non-technical competencies the JD emphasizes that the resume doesn't reflect.

formatting_issues
  ATS-breaking patterns detectable from the extracted plain text:
  • Contact info appearing far from the top (suggests it was in a header ATS systems skip)
  • Missing standard section headers (Summary, Experience, Education, Skills)
  • Inconsistent date formatting across roles
  • Lines that abruptly restart mid-list (multi-column/table artifact)
  • Extremely long run-on text with no structure (text-box scraping artifact)
  • Non-ASCII decorative characters used heavily (> 4 per page equivalent)
  • Very long URLs (> 80 chars) that may break in PDF-to-text conversion
  • No measurable achievements in the experience section
  Each entry must be a specific, actionable sentence. Return [] if none detected.

top_3_keyword_gaps_with_suggested_bullets
  Up to 3 keywords from missing skills for which you can write a grounded suggested_bullet.
  Base each bullet strictly on experience already present in the resume — same employer, scope, metrics.
  Omit a keyword entirely if it can't be honestly grounded.`;

function stripCodeFences(raw) {
  return raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
}

function isValidScoreResult(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj;
  return (
    typeof r.match_score === 'number' &&
    r.match_score >= 0 && r.match_score <= 100 &&
    Array.isArray(r.missing_hard_skills) &&
    Array.isArray(r.missing_soft_skills) &&
    Array.isArray(r.formatting_issues) &&
    Array.isArray(r.top_3_keyword_gaps_with_suggested_bullets)
  );
}

app.post('/api/score', async (req, res) => {
  // Rate limit: 10 req/min per IP
  const ip = getIp(req);
  const rlError = checkRateLimit(ip, 10);
  if (rlError) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({ error: rlError });
  }

  const { resumeText, jobDescriptionText } = req.body || {};

  if (!resumeText || typeof resumeText !== 'string' || resumeText.trim().length < 30) {
    return res.status(400).json({ error: 'Resume text is missing or too short (min 30 chars).' });
  }
  if (!jobDescriptionText || typeof jobDescriptionText !== 'string' || jobDescriptionText.trim().length < 30) {
    return res.status(400).json({ error: 'Job description is missing or too short (min 30 chars).' });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set in .env.local' });
  }

  const client = new Anthropic({ apiKey });

  let rawText;
  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: `RESUME:\n${resumeText.trim()}\n\nJOB DESCRIPTION:\n${jobDescriptionText.trim()}`
        }
      ]
    });
    rawText = message.content
      .filter(b => b.type === 'text')
      .map(b => b.text)
      .join('');
  } catch (err) {
    console.error('[score] Claude API error:', err.message);
    return res.status(502).json({ error: `Claude API call failed: ${err.message}` });
  }

  const cleaned = stripCodeFences(rawText);
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    console.error('[score] JSON parse failed:', rawText);
    return res.status(500).json({ error: 'AI returned a non-JSON response. Please try again.' });
  }

  if (!isValidScoreResult(parsed)) {
    console.error('[score] Schema validation failed:', parsed);
    return res.status(500).json({ error: 'AI response did not match expected schema.' });
  }

  const result = {
    match_score: Math.round(parsed.match_score),
    missing_hard_skills: parsed.missing_hard_skills.map(String),
    missing_soft_skills: parsed.missing_soft_skills.map(String),
    formatting_issues: parsed.formatting_issues.map(String),
    top_3_keyword_gaps_with_suggested_bullets:
      parsed.top_3_keyword_gaps_with_suggested_bullets.slice(0, 3).map(g => ({
        keyword: String(g.keyword),
        suggested_bullet: String(g.suggested_bullet)
      }))
  };

  console.log(`[score] ✓ Score: ${result.match_score}/100`);
  return res.status(200).json(result);
});


const REWRITE_SYSTEM_PROMPT = `You are an expert resume writer. Your job is to rewrite a single resume bullet point so it naturally surfaces one or two specific keywords — without adding any information that wasn't in the original.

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

// ── /api/rewrite ──────────────────────────────────────────────────────────────
app.post('/api/rewrite', async (req, res) => {
  // Rate limit: 20 req/min per IP (rewrites are cheaper than full analysis)
  const ip = getIp(req);
  const rlError = checkRateLimit(ip, 20);
  if (rlError) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({ error: rlError });
  }

  const { originalBullet, keywords } = req.body || {};

  if (!originalBullet || typeof originalBullet !== 'string' || originalBullet.trim().length < 10) {
    return res.status(400).json({ error: 'Original bullet is missing or too short (min 10 chars).' });
  }
  if (!Array.isArray(keywords) || keywords.length === 0 || keywords.length > 2) {
    return res.status(400).json({ error: 'Provide 1–2 keywords to weave in.' });
  }
  const cleanKeywords = keywords.map(k => (typeof k === 'string' ? k.trim() : '')).filter(Boolean);
  if (cleanKeywords.length === 0) {
    return res.status(400).json({ error: 'At least one non-empty keyword is required.' });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set in .env.local' });
  }

  const client = new Anthropic({ apiKey });
  const userMessage = [
    `Original bullet:`,
    `"${originalBullet.trim()}"`,
    ``,
    `Keyword(s) to surface naturally: ${cleanKeywords.map(k => `"${k}"`).join(', ')}`,
  ].join('\n');

  let rawText;
  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 512,
      system: REWRITE_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMessage }],
    });
    rawText = message.content.filter(b => b.type === 'text').map(b => b.text).join('');
  } catch (err) {
    console.error('[rewrite] Claude API error:', err.message);
    return res.status(502).json({ error: `Claude API call failed: ${err.message}` });
  }

  const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return res.status(500).json({ error: 'AI returned a non-JSON response. Please try again.' });
  }

  if (!parsed || typeof parsed.rewritten_bullet !== 'string' || typeof parsed.change_summary !== 'string') {
    return res.status(500).json({ error: 'AI response did not match expected schema.' });
  }

  console.log(`[rewrite] ✓ "${cleanKeywords.join(', ')}" woven into bullet`);
  return res.status(200).json({
    rewritten_bullet: parsed.rewritten_bullet.trim(),
    change_summary: parsed.change_summary.trim(),
  });
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`\n✅ ResumeMatch API server running on http://localhost:${PORT}`);
  console.log('   Routes: /api/score  /api/parse-docx  /api/rewrite');
  console.log('   Start Vite in another terminal: npm run dev\n');
});

