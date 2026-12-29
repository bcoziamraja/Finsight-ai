
import { useEffect, useState } from 'react'
import { Send, Bot, User, FileText, Loader2 } from 'lucide-react'

const API_URL = 'https://finsight-ai-sys.onrender.com'

interface Document {
  id: number
  filename: string
}

interface Source {
  page_number: number
  similarity?: number
}

export default function Chat() {
  const [documents, setDocuments] = useState<Document[]>([])
  const [documentId, setDocumentId] = useState('')
  const [question, setQuestion] = useState('')
  const [askedQuestion, setAskedQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [sources, setSources] = useState<Source[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const token = localStorage.getItem('access_token')

  useEffect(() => {
    const fetchDocuments = async () => {
      try {
        const response = await fetch(`${API_URL}/api/documents`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) {
          throw new Error('Unable to load documents')
        }

        const data = await response.json()

        // Remove duplicate document entries by ID
        const uniqueDocuments = Array.from(
          new Map(
            data.map((doc: Document) => [doc.id, doc])
          ).values()
        ) as Document[]

        setDocuments(uniqueDocuments)

        if (uniqueDocuments.length > 0) {
          setDocumentId(String(uniqueDocuments[0].id))
        }
      } catch (err) {
        setError('Failed to load documents. Please log in again.')
      }
    }

    if (token) fetchDocuments()
  }, [token])

  const askQuestion = async () => {
    if (!question.trim() || !documentId || loading) return

    const currentQuestion = question.trim()

    setAskedQuestion(currentQuestion)
    setAnswer('')
    setSources([])
    setError('')
    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/api/chat/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          document_id: Number(documentId),
          question: currentQuestion,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to get AI response')
      }

      setAnswer(data.answer || 'No answer received.')
      setSources(data.sources || [])
      setQuestion('')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">
          FinSight AI Assistant
        </h1>
        <p className="text-slate-500 mt-1">
          Ask questions about your financial reports.
        </p>
      </div>

      <div className="bg-white rounded-xl border p-5 mb-6">
        <label className="block font-semibold mb-2">
          Select Financial Document
        </label>

        <select
          value={documentId}
          onChange={(e) => setDocumentId(e.target.value)}
          className="w-full border rounded-lg p-3"
        >
          {documents.length === 0 && (
            <option value="">No documents available</option>
          )}

          {documents.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.filename}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-xl border p-6 min-h-80">
        <h2 className="font-bold text-lg mb-5">AI Conversation</h2>

        {!askedQuestion && !answer && !loading && (
          <div className="text-center text-slate-400 py-12">
            <Bot size={42} className="mx-auto mb-3" />
            Ask your first question about your financial report.
          </div>
        )}

        {askedQuestion && (
          <div className="flex gap-3 mb-6">
            <User className="text-blue-600 shrink-0" />
            <div>
              <p className="font-semibold text-slate-700">Your question</p>
              <p className="mt-1 text-slate-600">{askedQuestion}</p>
            </div>
          </div>
        )}

        {loading && (
          <div className="flex gap-3 text-blue-600 mb-5">
            <Loader2 className="animate-spin" />
            <span>FinSight AI is analyzing your report...</span>
          </div>
        )}

        {answer && (
          <div className="flex gap-3">
            <Bot className="text-emerald-600 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold text-slate-700">AI Answer</p>
              <p className="mt-2 whitespace-pre-wrap text-slate-600">
                {answer}
              </p>

              {sources.length > 0 && (
                <div className="mt-5 border-t pt-4">
                  <p className="font-semibold mb-2">
                    <FileText size={16} className="inline mr-2" />
                    Sources
                  </p>

                  {sources.map((source, index) => (
                    <div key={index} className="text-sm text-slate-500 mb-2">
                      Page {source.page_number}
                      {source.similarity !== undefined &&
                        ` · Similarity: ${(source.similarity * 100).toFixed(1)}%`}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {error && (
          <p className="text-red-600 mt-4">{error}</p>
        )}
      </div>

      <div className="flex gap-3 mt-4">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') askQuestion()
          }}
          placeholder="Ask about revenue, profit, financial ratios..."
          disabled={loading || documents.length === 0}
          className="flex-1 border rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
        />

        <button
          onClick={askQuestion}
          disabled={loading || !question.trim() || !documentId}
          className="bg-blue-600 text-white px-5 rounded-lg disabled:opacity-50"
        >
          <Send size={20} />
        </button>
      </div>
    </div>
  )
}
