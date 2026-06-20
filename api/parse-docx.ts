/**
 * Vercel Serverless Function: /api/parse-docx
 *
 * Accepts a multipart/form-data upload with a DOCX file,
 * extracts the plain text using mammoth, and returns it.
 *
 * This keeps mammoth (a Node.js library) server-side only.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import mammoth from 'mammoth';
import { IncomingMessage } from 'http';

// Tell Vercel not to parse the body — we need raw bytes for multipart
export const config = {
  api: {
    bodyParser: false,
  },
};

// ─── Simple multipart parser ──────────────────────────────────────────────────

interface ParsedFile {
  filename: string;
  data: Buffer;
}

async function parseMultipart(req: IncomingMessage): Promise<ParsedFile | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const contentType = req.headers['content-type'] ?? '';
      const boundaryMatch = contentType.match(/boundary=(.+)$/);
      if (!boundaryMatch) return resolve(null);

      const boundary = boundaryMatch[1].trim();
      const delimiter = Buffer.from(`--${boundary}`);

      // Find the file part
      const parts = splitBuffer(body, delimiter);
      for (const part of parts) {
        const crlfcrlf = part.indexOf('\r\n\r\n');
        if (crlfcrlf === -1) continue;

        const headers = part.slice(0, crlfcrlf).toString();
        const filenameMatch = headers.match(/filename="([^"]+)"/);
        if (!filenameMatch) continue;

        const filename = filenameMatch[1];
        // File data starts after \r\n\r\n, ends before trailing \r\n
        let data = part.slice(crlfcrlf + 4);
        if (data.slice(-2).toString() === '\r\n') {
          data = data.slice(0, -2);
        }
        return resolve({ filename, data });
      }
      resolve(null);
    });
    req.on('error', reject);
  });
}

function splitBuffer(buf: Buffer, delimiter: Buffer): Buffer[] {
  const result: Buffer[] = [];
  let start = 0;
  while (start < buf.length) {
    const idx = buf.indexOf(delimiter, start);
    if (idx === -1) break;
    if (idx > start) result.push(buf.slice(start, idx));
    start = idx + delimiter.length;
    // Skip the \r\n after delimiter
    if (buf[start] === 0x0d && buf[start + 1] === 0x0a) start += 2;
  }
  return result;
}

// ─── Handler ──────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  let parsedFile: ParsedFile | null = null;
  try {
    parsedFile = await parseMultipart(req as unknown as IncomingMessage);
  } catch (err) {
    return res.status(400).json({ error: 'Failed to read uploaded file.' });
  }

  if (!parsedFile) {
    return res.status(400).json({ error: 'No file found in the upload.' });
  }

  if (!parsedFile.filename.endsWith('.docx')) {
    return res.status(400).json({ error: 'Only .docx files are supported.' });
  }

  try {
    const result = await mammoth.extractRawText({ buffer: parsedFile.data });
    const text = result.value.trim();
    if (!text) {
      return res.status(422).json({ error: 'No text could be extracted from the DOCX file. It may be empty or corrupted.' });
    }
    return res.status(200).json({ text });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return res.status(500).json({ error: `DOCX parsing failed: ${msg}` });
  }
}
