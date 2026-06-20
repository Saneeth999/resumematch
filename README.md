# ResumeMatch

A web app that analyzes how well your resume matches a job description using AI, and identifies missing keywords that could cause ATS rejection.

## Stack

- **Frontend:** React 18 + Vite + TypeScript + Tailwind CSS
- **Backend:** Vercel Functions (serverless)
- **File Parsing:** pdf-parse (PDFs) + mammoth (.docx files)
- **AI:** Anthropic Claude API (called securely from the backend)
- **Storage:** None (v1 is stateless, session-only)

## Project Structure

```
.
├── src/
│   ├── components/          # React components
│   ├── lib/
│   │   ├── parseFile.ts     # PDF/DOCX parsing utilities
│   │   └── api.ts           # Client-side API calls
│   ├── App.tsx              # Main app component
│   ├── main.tsx             # Entry point
│   └── index.css            # Tailwind CSS imports
├── api/
│   └── analyze.ts           # Vercel Function: POST /api/analyze
├── public/                  # Static assets
├── .env.example             # Example environment variables
├── .env.local               # Local environment (git-ignored)
├── tailwind.config.js       # Tailwind configuration
├── vite.config.ts           # Vite configuration
└── package.json             # Dependencies
```

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Environment Variables

Copy `.env.example` to `.env.local` and add your Anthropic API key:

```bash
cp .env.example .env.local
```

Then edit `.env.local`:
```
ANTHROPIC_API_KEY=your_actual_api_key_here
```

Get your API key from: https://console.anthropic.com/

### 3. Run Development Server

```bash
npm run dev
```

The app will be available at `http://localhost:5173`

### 4. Build for Production

```bash
npm run build
```

This generates optimized static files in `/dist`.

## Features (Roadmap)

- [ ] Resume file upload (PDF + DOCX support)
- [ ] Job description input (text)
- [ ] AI-powered match analysis
- [ ] Missing keywords identification
- [ ] ATS score calculation
- [ ] Suggested resume bullet rewrites
- [ ] Dark mode support

## API Routes

### POST /api/analyze

**Request:**
```json
{
  "resume": "string (resume text)",
  "jobDescription": "string (job description text)"
}
```

**Response:**
```json
{
  "score": 78,
  "matchedKeywords": ["react", "typescript"],
  "missingKeywords": ["aws", "kubernetes"],
  "suggestions": ["Add AWS experience..."]
}
```

## Security Notes

- The Anthropic API key is stored in `ANTHROPIC_API_KEY` environment variable
- It is **never** exposed to the client
- All AI calls go through the serverless backend (`/api/analyze`)
- Client never talks to the Anthropic API directly

## Deployment

This project is set up for deployment on **Vercel**:

1. Push to GitHub
2. Import project on Vercel
3. Add environment variable: `ANTHROPIC_API_KEY`
4. Deploy!

## License

MIT
