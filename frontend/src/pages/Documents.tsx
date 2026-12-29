
import { useEffect, useState } from 'react'
import { FileText, RefreshCw, Trash2 } from 'lucide-react'

const API = 'https://finsight-ai-sys.onrender.com'

interface Document {
  id: number
  filename: string
  uploaded_at?: string
}

function Documents() {
  const [documents, setDocuments] = useState<Document[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  // Load uploaded documents
  async function loadDocuments() {
    const token = localStorage.getItem('access_token')

    if (!token) {
      setMessage('Please login again.')
      return
    }

    try {
      const response = await fetch(`${API}/api/documents/`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        throw new Error(`Failed to load documents (${response.status})`)
      }

      const data = await response.json()

      setDocuments(Array.isArray(data) ? data : data.documents ?? [])
    } catch (error) {
      console.error('Load documents error:', error)
      setMessage(
        error instanceof Error
          ? error.message
          : 'Failed to load documents'
      )
    }
  }

  useEffect(() => {
    loadDocuments()
  }, [])

  // Upload and index PDF
  async function handleUpload() {
    if (!file) {
      setMessage('Please select a PDF first.')
      return
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setMessage('Please select a valid PDF file.')
      return
    }

    const token = localStorage.getItem('access_token')

    if (!token) {
      setMessage('Please login again.')
      return
    }

    setLoading(true)
    setMessage('Uploading PDF...')

    try {
      // STEP 1: Upload PDF
      console.log('STEP 1: Starting PDF upload')
      console.log('PDF name:', file.name)
      console.log(
        'PDF size in MB:',
        (file.size / (1024 * 1024)).toFixed(2)
      )

      const formData = new FormData()
      formData.append('file', file)

      const uploadResponse = await fetch(
        `${API}/api/documents/upload`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      )

      console.log('Upload HTTP status:', uploadResponse.status)

      const uploadData = await uploadResponse.json()

      console.log('STEP 1 RESPONSE:', uploadData)

      if (!uploadResponse.ok) {
        throw new Error(
          typeof uploadData.detail === 'string'
            ? uploadData.detail
            : 'PDF upload failed'
        )
      }

      const documentId = uploadData.document_id

      if (!documentId) {
        throw new Error(
          'Upload succeeded but document ID was not returned.'
        )
      }

      console.log('PDF uploaded successfully.')
      console.log('Document ID:', documentId)

      setMessage('PDF uploaded. Preparing document indexing...')

      // STEP 2: Index PDF
      console.log('STEP 2: Starting PDF indexing')
      console.log('Document ID:', documentId)

      const indexResponse = await fetch(
        `${API}/api/documents/${documentId}/index`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      console.log('Index HTTP status:', indexResponse.status)

      const indexData = await indexResponse.json()

      console.log('STEP 2 RESPONSE:', indexData)

      if (!indexResponse.ok) {
        throw new Error(
          typeof indexData.detail === 'string'
            ? indexData.detail
            : 'PDF uploaded, but indexing failed.'
        )
      }

      console.log('PDF indexing completed successfully.')
      console.log('Total chunks:', indexData.total_chunks)

      setMessage(
        `PDF uploaded and indexed successfully! Total chunks: ${
          indexData.total_chunks ?? 'Completed'
        }`
      )

      setFile(null)

      await loadDocuments()

    } catch (error) {
      console.error('UPLOAD OR INDEXING ERROR:', error)

      setMessage(
        error instanceof Error
          ? error.message
          : 'Upload or indexing failed'
      )
    } finally {
      setLoading(false)
    }
  }

  // Delete document
  async function handleDelete(id: number) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this document?'
    )

    if (!confirmed) return

    const token = localStorage.getItem('access_token')

    if (!token) {
      setMessage('Please login again.')
      return
    }

    try {
      const response = await fetch(`${API}/api/documents/${id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        throw new Error(`Delete failed (${response.status})`)
      }

      setMessage('Document deleted successfully!')

      await loadDocuments()

    } catch (error) {
      console.error('Delete error:', error)

      setMessage(
        error instanceof Error
          ? error.message
          : 'Delete failed'
      )
    }
  }

  return (
    <div className="space-y-6 text-white">

      <div>
        <h1 className="text-2xl font-bold">
          Financial Documents
        </h1>

        <p className="mt-2 text-slate-400">
          Upload and manage your financial reports.
        </p>
      </div>

      {/* Upload section */}
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">

        <h2 className="mb-5 text-lg font-semibold">
          Upload Financial Report
        </h2>

        <input
          type="file"
          accept=".pdf,application/pdf"
          onChange={(event) => {
            setFile(event.target.files?.[0] || null)
            setMessage('')
          }}
          className="block w-full text-sm text-slate-300"
        />

        {file && (
          <p className="mt-3 text-sm text-cyan-400">
            Selected: {file.name}
          </p>
        )}

        <button
          onClick={handleUpload}
          disabled={!file || loading}
          className="mt-5 rounded-lg bg-cyan-500 px-6 py-3 font-semibold text-slate-950 disabled:opacity-50"
        >
          {loading ? 'Processing PDF...' : 'Upload PDF'}
        </button>

        {message && (
          <p className="mt-4 text-sm text-cyan-400">
            {message}
          </p>
        )}

      </div>

      {/* Uploaded documents */}
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">

        <div className="mb-5 flex items-center justify-between">

          <div>
            <h2 className="text-lg font-semibold">
              Uploaded Documents
            </h2>

            <p className="mt-1 text-sm text-slate-400">
              Your uploaded financial reports
            </p>
          </div>

          <button
            onClick={loadDocuments}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm hover:bg-slate-800"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

        </div>

        {documents.length === 0 ? (

          <p className="py-8 text-center text-slate-400">
            No documents found. Upload your first PDF.
          </p>

        ) : (

          <div className="space-y-3">

            {documents.map((doc) => (

              <div
                key={doc.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-slate-800 p-4"
              >

                <div className="flex min-w-0 items-center gap-3">

                  <FileText
                    className="shrink-0 text-cyan-400"
                    size={24}
                  />

                  <div className="min-w-0">

                    <p className="truncate font-medium">
                      {doc.filename}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Uploaded:{' '}
                      {doc.uploaded_at
                        ? new Date(doc.uploaded_at).toLocaleDateString()
                        : 'Date unavailable'}
                    </p>

                  </div>

                </div>

                <button
                  onClick={() => handleDelete(doc.id)}
                  title="Delete document"
                  className="shrink-0 rounded-lg p-2 text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 size={18} />
                </button>

              </div>

            ))}

          </div>

        )}

      </div>

    </div>
  )
}

export default Documents
