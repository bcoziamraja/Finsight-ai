
import { useEffect, useState } from 'react'
import {
  GitCompareArrows,
  UploadCloud,
  FileText,
  TrendingUp,
  Building2,
  Sparkles,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'

const API_URL = 'https://finsight-ai-sys.onrender.com'

type DocumentItem = {
  id: number
  filename: string
}

type ComparisonResult = {
  company_a: {
    document_id: number
    company_name: string
    financial_year: string
    reporting_period: string
    reporting_basis: string
    unit: string
    financial_metrics: Record<string, number | null>
    financial_ratios: Record<string, number | null>
  }
  company_b: {
    document_id: number
    company_name: string
    financial_year: string
    reporting_period: string
    reporting_basis: string
    unit: string
    financial_metrics: Record<string, number | null>
    financial_ratios: Record<string, number | null>
  }
  comparison: {
    financial_comparisons: Record<string, {
      company_a_value: number | null
      company_b_value: number | null
      difference: number | null
      higher_value_company: string | null
    }>
    ratio_comparisons: Record<string, {
      company_a_value: number | null
      company_b_value: number | null
    }>
  }
  warnings: string[]
  ai_insights: string
}

type Mode = 'existing' | 'mixed' | 'upload'

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '12px',
  borderRadius: '9px',
  border: '1px solid #34445f',
  background: '#111c30',
  color: '#e7edf8',
  outline: 'none',
  boxSizing: 'border-box',
}

const cardStyle: React.CSSProperties = {
  background: '#111c30',
  border: '1px solid #263751',
  borderRadius: '14px',
  padding: '20px',
}

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—'
  }

  return value.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })
}

function formatLabel(value: string) {
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function CompanyComparison() {
  const [mode, setMode] = useState<Mode>('existing')

  const [documents, setDocuments] = useState<DocumentItem[]>([])

  const [documentA, setDocumentA] = useState('')
  const [documentB, setDocumentB] = useState('')

  const [fileA, setFileA] = useState<File | null>(null)
  const [fileB, setFileB] = useState<File | null>(null)
  const [mixedFile, setMixedFile] = useState<File | null>(null)

  const [result, setResult] = useState<ComparisonResult | null>(null)

  const [loading, setLoading] = useState(false)
  const [documentsLoading, setDocumentsLoading] = useState(true)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const token = localStorage.getItem('access_token')

  // Load existing documents
  useEffect(() => {
    async function loadDocuments() {
      try {
        const response = await fetch(`${API_URL}/api/documents`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) {
          throw new Error('Could not load existing documents.')
        }

        const data = await response.json()

        const docs = Array.isArray(data)
          ? data
          : data.documents || []

        setDocuments(docs)
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load documents.'
        )
      } finally {
        setDocumentsLoading(false)
      }
    }

    if (token) {
      loadDocuments()
    } else {
      setDocumentsLoading(false)
      setError('Please log in again.')
    }
  }, [token])

  function resetResult() {
    setResult(null)
    setError('')
    setSuccess('')
  }

  function appendFile(
    form: FormData,
    fieldName: string,
    file: File
  ) {
    form.append(fieldName, file)
  }

  async function handleCompare() {
    resetResult()

    if (!token) {
      setError('Authentication token not found. Please log in again.')
      return
    }

    const form = new FormData()

    let endpoint = ''

    if (mode === 'existing') {
      if (!documentA || !documentB) {
        setError('Please select both company documents.')
        return
      }

      if (documentA === documentB) {
        setError('Please select two different documents.')
        return
      }

      form.append('company_a_document_id', documentA)
      form.append('company_b_document_id', documentB)

      endpoint = '/api/comparison/compare-existing'
    }

    else if (mode === 'mixed') {
      if (!documentA || !mixedFile) {
        setError('Select an existing document and upload another PDF.')
        return
      }

      if (!mixedFile.name.toLowerCase().endsWith('.pdf')) {
        setError('Please upload a PDF file.')
        return
      }

      form.append('existing_document_id', documentA)
      appendFile(form, 'new_file', mixedFile)

      endpoint = '/api/comparison/compare-mixed'
    }

    else {
      if (!fileA || !fileB) {
        setError('Please upload both company PDF reports.')
        return
      }

      if (
        !fileA.name.toLowerCase().endsWith('.pdf') ||
        !fileB.name.toLowerCase().endsWith('.pdf')
      ) {
        setError('Only PDF files are allowed.')
        return
      }

      appendFile(form, 'company_a_file', fileA)
      appendFile(form, 'company_b_file', fileB)

      endpoint = '/api/comparison/compare-upload'
    }

    try {
      setLoading(true)

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: form,
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || 'Financial comparison failed.'
        )
      }

      setResult(data)
      setSuccess('Financial comparison completed successfully.')

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong.'
      )
    } finally {
      setLoading(false)
    }
  }

  function handleModeChange(newMode: Mode) {
    setMode(newMode)
    resetResult()
  }

  const financialComparisons =
    result?.comparison?.financial_comparisons || {}

  const ratioComparisons =
    result?.comparison?.ratio_comparisons || {}

  return (
    <div style={{ color: '#e7edf8', display: 'grid', gap: '22px' }}>

      {/* Heading */}
      <section>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '8px',
        }}>
          <GitCompareArrows size={27} color="#22d3ee" />
          <h2 style={{ margin: 0, fontSize: '23px' }}>
            Company Financial Comparison
          </h2>
        </div>

        <p style={{ color: '#94a3b8', margin: 0 }}>
          Compare financial reports and understand company performance
          using FinSight AI.
        </p>
      </section>

      {/* Comparison modes */}
      <section style={cardStyle}>
        <h3 style={{ marginTop: 0 }}>Choose comparison method</h3>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
        }}>
          {[
            {
              id: 'existing' as Mode,
              title: 'Existing vs Existing',
              description: 'Select two uploaded reports',
            },
            {
              id: 'mixed' as Mode,
              title: 'Existing vs New',
              description: 'Select one and upload another',
            },
            {
              id: 'upload' as Mode,
              title: 'New vs New',
              description: 'Upload two new reports',
            },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => handleModeChange(item.id)}
              style={{
                textAlign: 'left',
                padding: '16px',
                borderRadius: '10px',
                cursor: 'pointer',
                color: '#e7edf8',
                background:
                  mode === item.id ? '#18364b' : '#0b1526',
                border:
                  mode === item.id
                    ? '1px solid #22d3ee'
                    : '1px solid #34445f',
              }}
            >
              <GitCompareArrows size={20} color="#22d3ee" />

              <h4 style={{ margin: '10px 0 5px' }}>
                {item.title}
              </h4>

              <span style={{ color: '#94a3b8', fontSize: '12px' }}>
                {item.description}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Company selection */}
      <section style={cardStyle}>
        <h3 style={{ marginTop: 0 }}>Select financial reports</h3>

        {mode === 'existing' && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '18px',
          }}>
            <div>
              <label>Company A – Existing PDF</label>

              <select
                value={documentA}
                onChange={(e) => setDocumentA(e.target.value)}
                style={inputStyle}
                disabled={documentsLoading}
              >
                <option value="">Select document</option>

                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename} (#{doc.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label>Company B – Existing PDF</label>

              <select
                value={documentB}
                onChange={(e) => setDocumentB(e.target.value)}
                style={inputStyle}
                disabled={documentsLoading}
              >
                <option value="">Select document</option>

                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename} (#{doc.id})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {mode === 'mixed' && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '18px',
          }}>
            <div>
              <label>Company A – Existing PDF</label>

              <select
                value={documentA}
                onChange={(e) => setDocumentA(e.target.value)}
                style={inputStyle}
                disabled={documentsLoading}
              >
                <option value="">Select existing document</option>

                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename} (#{doc.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label>Company B – New PDF</label>

              <label style={{
                ...inputStyle,
                display: 'flex',
                gap: '10px',
                alignItems: 'center',
                cursor: 'pointer',
                marginTop: '5px',
              }}>
                <UploadCloud color="#22d3ee" />
                {mixedFile ? mixedFile.name : 'Choose PDF file'}

                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  hidden
                  onChange={(e) =>
                    setMixedFile(e.target.files?.[0] || null)
                  }
                />
              </label>
            </div>
          </div>
        )}

        {mode === 'upload' && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '18px',
          }}>
            <div>
              <label>Company A – Upload PDF</label>

              <label style={{
                ...inputStyle,
                display: 'flex',
                gap: '10px',
                alignItems: 'center',
                cursor: 'pointer',
                marginTop: '5px',
              }}>
                <FileText color="#22d3ee" />
                {fileA ? fileA.name : 'Choose first PDF'}

                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  hidden
                  onChange={(e) =>
                    setFileA(e.target.files?.[0] || null)
                  }
                />
              </label>
            </div>

            <div>
              <label>Company B – Upload PDF</label>

              <label style={{
                ...inputStyle,
                display: 'flex',
                gap: '10px',
                alignItems: 'center',
                cursor: 'pointer',
                marginTop: '5px',
              }}>
                <FileText color="#22d3ee" />
                {fileB ? fileB.name : 'Choose second PDF'}

                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  hidden
                  onChange={(e) =>
                    setFileB(e.target.files?.[0] || null)
                  }
                />
              </label>
            </div>
          </div>
        )}

        <button
          onClick={handleCompare}
          disabled={loading || documentsLoading}
          style={{
            marginTop: '22px',
            padding: '13px 22px',
            background: '#0891b2',
            color: 'white',
            border: 'none',
            borderRadius: '9px',
            fontWeight: 600,
            cursor: loading ? 'wait' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '9px',
          }}
        >
          {loading
            ? <Loader2 size={18} />
            : <GitCompareArrows size={18} />}

          {loading ? 'Analyzing reports...' : 'Compare companies'}
        </button>

        {documentsLoading && (
          <p style={{ color: '#94a3b8' }}>Loading your documents...</p>
        )}

        {error && (
          <div style={{
            marginTop: '16px',
            padding: '12px',
            background: '#421c2b',
            borderRadius: '8px',
            color: '#fca5a5',
            display: 'flex',
            gap: '8px',
          }}>
            <AlertCircle size={19} />
            {error}
          </div>
        )}

        {success && (
          <div style={{
            marginTop: '16px',
            padding: '12px',
            background: '#123a31',
            borderRadius: '8px',
            color: '#86efac',
            display: 'flex',
            gap: '8px',
          }}>
            <CheckCircle2 size={19} />
            {success}
          </div>
        )}
      </section>

      {/* Results */}
      {result && (
        <>
          <section style={cardStyle}>
            <h3 style={{ marginTop: 0 }}>Company overview</h3>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '15px',
            }}>
              {[result.company_a, result.company_b].map((company) => (
                <div
                  key={company.document_id}
                  style={{
                    background: '#0b1526',
                    border: '1px solid #34445f',
                    borderRadius: '10px',
                    padding: '17px',
                  }}
                >
                  <Building2 color="#22d3ee" size={23} />

                  <h3>{company.company_name}</h3>

                  <p style={{ color: '#94a3b8', fontSize: '13px' }}>
                    Document ID: {company.document_id}
                  </p>

                  <p>{company.reporting_period || company.financial_year}</p>

                  <p style={{ color: '#94a3b8', fontSize: '13px' }}>
                    {company.reporting_basis} · {company.unit}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Financial comparison table */}
          <section style={cardStyle}>
            <h3 style={{ marginTop: 0 }}>
              <TrendingUp size={20} style={{ verticalAlign: 'middle' }} />
              {' '}Financial comparison
            </h3>

            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'left',
              }}>
                <thead>
                  <tr style={{ color: '#94a3b8' }}>
                    <th style={{ padding: '12px' }}>Metric</th>
                    <th style={{ padding: '12px' }}>Company A</th>
                    <th style={{ padding: '12px' }}>Company B</th>
                    <th style={{ padding: '12px' }}>Difference</th>
                  </tr>
                </thead>

                <tbody>
                  {Object.entries(financialComparisons).map(([key, item]) => (
                    <tr key={key} style={{
                      borderTop: '1px solid #263751',
                    }}>
                      <td style={{ padding: '13px' }}>
                        {formatLabel(key)}
                      </td>

                      <td style={{ padding: '13px' }}>
                        {formatNumber(item.company_a_value)}
                      </td>

                      <td style={{ padding: '13px' }}>
                        {formatNumber(item.company_b_value)}
                      </td>

                      <td style={{ padding: '13px' }}>
                        {formatNumber(item.difference)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Ratio comparison */}
          <section style={cardStyle}>
            <h3 style={{ marginTop: 0 }}>Financial ratio comparison</h3>

            <div style={{ overflowX: 'auto' }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'left',
              }}>
                <thead>
                  <tr style={{ color: '#94a3b8' }}>
                    <th style={{ padding: '12px' }}>Ratio</th>
                    <th style={{ padding: '12px' }}>Company A</th>
                    <th style={{ padding: '12px' }}>Company B</th>
                  </tr>
                </thead>

                <tbody>
                  {Object.entries(ratioComparisons).map(([key, item]) => (
                    <tr key={key} style={{
                      borderTop: '1px solid #263751',
                    }}>
                      <td style={{ padding: '13px' }}>
                        {formatLabel(key)}
                      </td>

                      <td style={{ padding: '13px' }}>
                        {formatNumber(item.company_a_value)}
                        {item.company_a_value !== null ? '%' : ''}
                      </td>

                      <td style={{ padding: '13px' }}>
                        {formatNumber(item.company_b_value)}
                        {item.company_b_value !== null ? '%' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p style={{ color: '#94a3b8', fontSize: '12px' }}>
              Percentage-based ratios are shown as percentages.
              Liabilities-to-equity and current ratio are multiples.
            </p>
          </section>

          {/* Warnings */}
          {result.warnings?.length > 0 && (
            <section style={{
              ...cardStyle,
              borderColor: '#a16207',
            }}>
              <h3>Comparison warnings</h3>

              {result.warnings.map((warning, index) => (
                <p key={index} style={{ color: '#fbbf24' }}>
                  <AlertCircle size={16} style={{
                    verticalAlign: 'middle',
                  }} />
                  {' '}{warning}
                </p>
              ))}
            </section>
          )}

          {/* AI Insights */}
          <section style={{
            ...cardStyle,
            borderColor: '#155e75',
          }}>
            <h3 style={{
              display: 'flex',
              alignItems: 'center',
              gap: '9px',
              color: '#67e8f9',
            }}>
              <Sparkles size={22} />
              FinSight AI – Financial Insights
            </h3>

            <div style={{
              lineHeight: 1.8,
              whiteSpace: 'pre-wrap',
              color: '#dbeafe',
            }}>
              {result.ai_insights}
            </div>
          </section>
        </>
      )}
    </div>
  )
}

export default CompanyComparison
