/**
 * parseFile.ts — Client-side file text extraction
 *
 * PDF  → pdfjs-dist  (browser-native) + scanned-PDF detection
 * DOCX → /api/parse-docx  (server-side via mammoth)
 * TXT  → FileReader  (native)
 */

import * as pdfjsLib from 'pdfjs-dist';
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';

// Point pdfjs to its worker — Vite resolves this URL at build time.
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).href;

// ─── Public API ──────────────────────────────────────────────────────────────

export function isSupportedFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    file.name.endsWith('.pdf') ||
    file.name.endsWith('.docx') ||
    file.name.endsWith('.txt')
  );
}

export async function parseFile(file: File): Promise<string> {
  const isPdf = file.type === 'application/pdf' || file.name.endsWith('.pdf');
  const isDocx =
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    file.name.endsWith('.docx');
  const isTxt = file.type === 'text/plain' || file.name.endsWith('.txt');

  if (isPdf) return parsePdf(file);
  if (isDocx) return parseDocxViaServer(file);
  if (isTxt) return parseTxt(file);

  throw new Error(
    `Unsupported file type: "${file.name}". Please upload a PDF, DOCX, or TXT file.`
  );
}

// ─── Scanned / garbled PDF detection ─────────────────────────────────────────

/**
 * Analyzes extracted PDF text for signs of a scanned image or
 * badly-encoded font that produces unreadable output.
 *
 * Returns a user-facing error string if garbled, or null if text looks valid.
 */
function detectScannedOrGarbled(text: string): string | null {
  const t = text.trim();

  // 1. (cid:XX) sequences — pdfjs can't decode the font, text will be gibberish
  const cidCount = (t.match(/\(cid:\d+\)/g) ?? []).length;
  if (cidCount > 5) {
    return (
      'This PDF uses embedded fonts that couldn\'t be decoded — ' +
      'it may be a scanned image or use a non-standard font. ' +
      'Try a text-based PDF or paste your resume text directly.'
    );
  }

  // 2. Near-empty extraction — scanned images produce no selectable text
  if (t.length < 120) {
    return (
      'This looks like a scanned image PDF — very little text could be extracted. ' +
      'Try a text-based PDF or paste your resume text directly.'
    );
  }

  // 3. Letter ratio too low — garbled encoding produces mostly symbols/numbers
  const letters = (t.match(/[a-zA-Z]/g) ?? []).length;
  const letterRatio = letters / t.length;
  if (letterRatio < 0.30) {
    return (
      'The text extracted from this PDF appears garbled (mostly non-alphabetic characters). ' +
      'It may be a scanned image or have incompatible encoding. ' +
      'Try a text-based PDF or paste your resume text directly.'
    );
  }

  // 4. Too few real words — even if characters look ok, no meaningful content
  const realWords = (t.match(/[a-zA-Z]{3,}/g) ?? []).length;
  if (realWords < 15) {
    return (
      'This PDF doesn\'t contain enough readable text to analyze — ' +
      'it may be a scanned image. Try a text-based PDF or paste your resume text directly.'
    );
  }

  return null; // text is fine
}

// ─── PDF via pdfjs-dist (browser-native) ─────────────────────────────────────

async function parsePdf(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item: TextItem | TextMarkedContent) => ('str' in item ? item.str : ''))
      .join(' ');
    pages.push(pageText);
  }

  const text = pages.join('\n').replace(/\s{3,}/g, ' ').trim();

  // Check for scanned / garbled output — throw a specific, helpful error
  const scanError = detectScannedOrGarbled(text);
  if (scanError) throw new Error(scanError);

  return text;
}

// ─── DOCX via server-side mammoth ─────────────────────────────────────────────

async function parseDocxViaServer(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);

  let response: Response;
  try {
    response = await fetch('/api/parse-docx', {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new Error('Network error while uploading DOCX. Please check your connection.');
  }

  if (!response.ok) {
    let errMsg = `Server error (${response.status})`;
    try {
      const body = await response.json() as { error?: string };
      if (body.error) errMsg = body.error;
    } catch { /* ignore */ }
    throw new Error(errMsg);
  }

  const result = await response.json() as { text?: string; error?: string };
  if (!result.text) {
    throw new Error('Could not extract text from DOCX. The file may be empty or corrupted.');
  }
  return result.text;
}

// ─── Plain text via FileReader ────────────────────────────────────────────────

function parseTxt(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve((e.target?.result as string) ?? '');
    reader.onerror = () => reject(new Error('Failed to read text file.'));
    reader.readAsText(file, 'utf-8');
  });
}
