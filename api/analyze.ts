/**
 * Vercel Serverless Function: /api/analyze
 * 
 * This endpoint receives a resume and job description from the client,
 * proxies them to the Anthropic Claude API (with the API key stored securely),
 * and returns the analysis results.
 * 
 * The Anthropic API key is stored in ANTHROPIC_API_KEY environment variable
 * and is NEVER exposed to the client.
 */

import { VercelRequest, VercelResponse } from '@vercel/node'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { resume, jobDescription } = req.body

  // Validate inputs
  if (!resume || !jobDescription) {
    return res.status(400).json({ error: 'Missing resume or jobDescription' })
  }

  try {
    // TODO: Call Anthropic Claude API here with the ANTHROPIC_API_KEY
    // The key is secure in the environment variable, never sent to client
    
    // For now, just echo back a placeholder response
    const mockResponse = {
      score: 78,
      matchedKeywords: ['react', 'typescript', 'nodejs'],
      missingKeywords: ['aws', 'kubernetes', 'docker'],
      suggestions: [
        'Add AWS experience to your resume',
        'Highlight Kubernetes and container orchestration skills'
      ]
    }

    return res.status(200).json(mockResponse)
  } catch (error) {
    console.error('Error analyzing resume:', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
