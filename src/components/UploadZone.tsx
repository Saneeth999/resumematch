/**
 * UploadZone.tsx — Drag-and-drop + click-to-upload file zone
 *
 * Accepts PDF, DOCX, and TXT files.
 * Parses client-side and calls `onText` with extracted plain text.
 * All errors are surfaced as inline UI messages — never silently swallowed.
 */

import { useRef, useState, DragEvent, ChangeEvent } from 'react';
import { parseFile, isSupportedFile } from '../lib/parseFile';

interface UploadZoneProps {
  /** Called with the extracted text when parsing succeeds */
  onText: (text: string) => void;
  /** Disabled while analysis is running */
  disabled?: boolean;
  /** Label shown in the drop area */
  label?: string;
}

export default function UploadZone({ onText, disabled = false, label = 'Resume' }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState<
    | { type: 'idle' }
    | { type: 'parsing'; name: string }
    | { type: 'done'; name: string }
    | { type: 'error'; message: string }
  >({ type: 'idle' });

  // ── Drag handlers ────────────────────────────────────────────────────────
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  };

  // ── Click-to-open ────────────────────────────────────────────────────────
  const handleClick = () => {
    if (!disabled) inputRef.current?.click();
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    // Reset so the same file can be re-selected
    e.target.value = '';
  };

  // ── Core parsing logic ───────────────────────────────────────────────────
  const processFile = async (file: File) => {
    if (!isSupportedFile(file)) {
      setStatus({
        type: 'error',
        message: `"${file.name}" is not supported. Please use PDF, DOCX, or TXT.`,
      });
      return;
    }

    setStatus({ type: 'parsing', name: file.name });

    try {
      const text = await parseFile(file);
      if (!text.trim()) {
        setStatus({
          type: 'error',
          message: `No text could be extracted from "${file.name}". Try copy-pasting instead.`,
        });
        return;
      }
      setStatus({ type: 'done', name: file.name });
      onText(text);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : `Failed to read "${file.name}". Try copy-pasting instead.`;
      setStatus({ type: 'error', message });
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────
  const isParsing = status.type === 'parsing';

  return (
    <div className="flex flex-col gap-2">
      {/* Drop target */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={`Upload ${label} file`}
        onClick={handleClick}
        onKeyDown={(e) => e.key === 'Enter' && handleClick()}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`upload-zone flex flex-col items-center justify-center gap-2 py-5 px-4 text-center select-none ${
          isDragging ? 'drag-over' : ''
        } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
        style={{ minHeight: 88 }}
      >
        {isParsing ? (
          <>
            <div className="spinner" />
            <span className="text-xs text-slate-400">
              Parsing <span className="text-violet-400 font-medium">{status.name}</span>…
            </span>
          </>
        ) : status.type === 'done' ? (
          <>
            {/* success icon */}
            <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-xs text-slate-400">
              <span className="text-emerald-400 font-medium">{status.name}</span> — click to replace
            </span>
          </>
        ) : (
          <>
            {/* upload icon */}
            <svg className="w-6 h-6 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
            </svg>
            <div className="text-xs text-slate-500">
              <span className="text-violet-400 font-medium">Click to upload</span> or drag & drop
            </div>
            <div className="text-[11px] text-slate-600">PDF · DOCX · TXT</div>
          </>
        )}

        {/* Hidden native file input */}
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          onChange={handleInputChange}
          disabled={disabled || isParsing}
        />
      </div>

      {/* Inline error (never silently swallowed) */}
      {status.type === 'error' && (
        <div className="inline-error" role="alert">
          <svg className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
          <span>{status.message}</span>
        </div>
      )}
    </div>
  );
}
