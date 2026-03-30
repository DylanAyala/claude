import express from 'express'
import cors from 'cors'
import Anthropic from '@anthropic-ai/sdk'

const app = express()
const PORT = 3001

const client = new Anthropic()

app.use(cors())
app.use(express.json())

const SYSTEM_PROMPT = `You are an expert web developer and UI/UX designer.
Generate complete, beautiful HTML pages based on user descriptions.

Rules:
- Return ONLY the complete HTML code — no markdown, no code fences, no explanations
- Include all CSS in a <style> tag in the <head>
- Use modern, visually stunning design with gradients, shadows, and smooth transitions
- Load Google Fonts and Font Awesome from CDN when useful
- Add subtle animations and hover effects
- Make pages fully responsive
- Include realistic placeholder content in Spanish (matching the language of the prompt)
- The output must be a complete valid HTML5 document that looks professional and polished`

app.post('/api/generate', async (req, res) => {
  const { prompt } = req.body as { prompt?: string }

  if (!prompt?.trim()) {
    res.status(400).json({ error: 'El prompt no puede estar vacío' })
    return
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()

  try {
    const stream = client.messages.stream({
      model: 'claude-opus-4-6',
      max_tokens: 8192,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt.trim() }],
    })

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        const chunk = event.delta.text
        res.write(`data: ${JSON.stringify(chunk)}\n\n`)
      }
    }

    res.write('data: [DONE]\n\n')
    res.end()
  } catch (err) {
    console.error('Error generating page:', err)
    const message =
      err instanceof Anthropic.APIError
        ? `API error ${err.status}: ${err.message}`
        : 'Error interno del servidor'
    res.write(`data: ${JSON.stringify({ error: message })}\n\n`)
    res.end()
  }
})

app.listen(PORT, () => {
  console.log(`\n🚀 Servidor en http://localhost:${PORT}`)
})
