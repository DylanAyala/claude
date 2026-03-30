import { useState, useRef, useEffect, useCallback } from 'react'
import './App.css'

interface Page {
  id: string
  prompt: string
  html: string
  createdAt: Date
}

type ViewMode = 'preview' | 'code'

function truncate(str: string, n: number) {
  return str.length > n ? str.slice(0, n) + '…' : str
}

function timeAgo(date: Date) {
  const secs = Math.floor((Date.now() - date.getTime()) / 1000)
  if (secs < 60) return 'Ahora'
  if (secs < 3600) return `${Math.floor(secs / 60)}m`
  return `${Math.floor(secs / 3600)}h`
}

export default function App() {
  const [prompt, setPrompt] = useState('')
  const [pages, setPages] = useState<Page[]>([])
  const [selectedPage, setSelectedPage] = useState<Page | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [streamingHtml, setStreamingHtml] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('preview')
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const currentHtml = isLoading ? streamingHtml : selectedPage?.html ?? ''

  const generatePage = useCallback(async () => {
    if (!prompt.trim() || isLoading) return
    const userPrompt = prompt.trim()
    setPrompt('')
    setIsLoading(true)
    setStreamingHtml('')
    setSelectedPage(null)
    setError(null)
    setViewMode('preview')

    abortRef.current = new AbortController()

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: userPrompt }),
        signal: abortRef.current.signal,
      })

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? 'Error al conectar con el servidor')
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let accumulated = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const text = decoder.decode(value, { stream: true })
        for (const line of text.split('\n')) {
          if (!line.startsWith('data: ')) continue
          const payload = line.slice(6)
          if (payload === '[DONE]') continue
          try {
            const chunk: string = JSON.parse(payload)
            accumulated += chunk
            setStreamingHtml(accumulated)
          } catch {
            // ignore malformed SSE lines
          }
        }
      }

      const newPage: Page = {
        id: crypto.randomUUID(),
        prompt: userPrompt,
        html: accumulated,
        createdAt: new Date(),
      }
      setPages(prev => [newPage, ...prev])
      setSelectedPage(newPage)
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError((err as Error).message ?? 'Error desconocido')
      }
    } finally {
      setIsLoading(false)
      setStreamingHtml('')
    }
  }, [prompt, isLoading])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      generatePage()
    }
  }

  const handleCopy = () => {
    if (!currentHtml) return
    navigator.clipboard.writeText(currentHtml)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleStop = () => {
    abortRef.current?.abort()
  }

  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  const examplePrompts = [
    'Landing page para una cafetería artesanal con menú y horarios',
    'Dashboard de métricas con gráficos y estadísticas de ventas',
    'Portfolio personal minimalista para un diseñador UX',
    'Página de aterrizaje para una app de meditación',
  ]

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header-brand">
          <span className="brand-icon">✨</span>
          <div>
            <h1 className="brand-name">AI Page Builder</h1>
            <p className="brand-sub">Genera páginas web describiendo lo que necesitas</p>
          </div>
        </div>
        <div className="header-badge">
          <span className="badge-dot" />
          Claude Opus 4.6
        </div>
      </header>

      <div className="layout">
        {/* Sidebar */}
        <aside className="sidebar">
          <div className="sidebar-header">
            <span className="sidebar-title">Páginas generadas</span>
            <span className="sidebar-count">{pages.length}</span>
          </div>

          {pages.length === 0 && !isLoading && (
            <div className="sidebar-empty">
              <span>📋</span>
              <p>Tu historial aparecerá aquí</p>
            </div>
          )}

          {isLoading && (
            <div className="sidebar-item active generating">
              <div className="item-icon">
                <span className="spinner" />
              </div>
              <div className="item-info">
                <p className="item-prompt">{truncate(prompt || '…', 50)}</p>
                <p className="item-meta">Generando…</p>
              </div>
            </div>
          )}

          {pages.map(page => (
            <button
              key={page.id}
              className={`sidebar-item ${selectedPage?.id === page.id && !isLoading ? 'active' : ''}`}
              onClick={() => { setSelectedPage(page); setViewMode('preview') }}
            >
              <div className="item-icon">📄</div>
              <div className="item-info">
                <p className="item-prompt">{truncate(page.prompt, 50)}</p>
                <p className="item-meta">{timeAgo(page.createdAt)}</p>
              </div>
            </button>
          ))}
        </aside>

        {/* Main panel */}
        <main className="panel">
          {/* Prompt input */}
          <div className="prompt-section">
            <div className="prompt-box">
              <textarea
                ref={textareaRef}
                className="prompt-textarea"
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Describe la página web que quieres crear…"
                disabled={isLoading}
                rows={2}
              />
              <div className="prompt-actions">
                <span className="prompt-hint">⌘ + Enter para generar</span>
                {isLoading ? (
                  <button className="btn btn-stop" onClick={handleStop}>
                    ⏹ Detener
                  </button>
                ) : (
                  <button
                    className="btn btn-primary"
                    onClick={generatePage}
                    disabled={!prompt.trim()}
                  >
                    ✨ Generar
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="error-banner">
                <span>⚠️ {error}</span>
                <button onClick={() => setError(null)}>✕</button>
              </div>
            )}

            {/* Example prompts — only show when no pages yet */}
            {pages.length === 0 && !isLoading && (
              <div className="examples">
                <p className="examples-label">Prueba con estos ejemplos:</p>
                <div className="examples-grid">
                  {examplePrompts.map(ex => (
                    <button
                      key={ex}
                      className="example-chip"
                      onClick={() => setPrompt(ex)}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Preview area */}
          <div className="preview-section">
            {currentHtml ? (
              <>
                <div className="preview-toolbar">
                  <div className="toolbar-left">
                    <div className="tab-group">
                      <button
                        className={`tab ${viewMode === 'preview' ? 'active' : ''}`}
                        onClick={() => setViewMode('preview')}
                      >
                        🖥 Vista previa
                      </button>
                      <button
                        className={`tab ${viewMode === 'code' ? 'active' : ''}`}
                        onClick={() => setViewMode('code')}
                      >
                        {'</>'} Código
                      </button>
                    </div>
                    {isLoading && (
                      <div className="streaming-indicator">
                        <span className="pulse-dot" />
                        Generando en tiempo real…
                      </div>
                    )}
                  </div>
                  <button className="btn btn-ghost" onClick={handleCopy}>
                    {copied ? '✓ Copiado' : '⎘ Copiar HTML'}
                  </button>
                </div>

                {viewMode === 'preview' ? (
                  <iframe
                    className="preview-frame"
                    srcDoc={currentHtml}
                    title="Página generada"
                    sandbox="allow-scripts allow-same-origin"
                  />
                ) : (
                  <pre className="code-view">
                    <code>{currentHtml}</code>
                  </pre>
                )}
              </>
            ) : (
              <div className="preview-empty">
                <div className="empty-content">
                  <div className="empty-icon">🎨</div>
                  <h2>Tu página aparecerá aquí</h2>
                  <p>Escribe una descripción arriba y Claude generará una página web completa en tiempo real</p>
                  <div className="feature-list">
                    <div className="feature"><span>⚡</span> Generación en tiempo real con streaming</div>
                    <div className="feature"><span>🎨</span> Diseño profesional con CSS moderno</div>
                    <div className="feature"><span>📱</span> Responsive y listo para usar</div>
                    <div className="feature"><span>💾</span> Historial de páginas generadas</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
