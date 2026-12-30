import { useEffect, useRef, useState } from 'react'
import {
  TrendingUp,
  DollarSign,
  Wallet,
  Building2,
  RefreshCw,
  AlertCircle,
  BarChart3,
  Sparkles,
  Download,
  CheckCircle2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas-pro'

const API_URL = 'https://finsight-hqt5.onrender.com' // Copy new backend URL


interface Analysis {
  document_id: number
  filename: string
  company_metadata: {
    company_name: string | null
    financial_year: string | null
    reporting_period: string | null
    unit: string | null
  }
  financial_metrics: Record<string, number>
  financial_ratios: Record<string, number>
}

interface Document {
  id: number
  filename: string
}

interface InsightSource {
  page_number: number
  similarity_score: number
}

interface FinancialInsights {
  document_id: number
  company_name: string
  financial_year: string
  reporting_period: string
  unit: string
  financial_metrics: Record<string, number>
  financial_ratios: Record<string, number>
  ai_insights: string
  sources: InsightSource[]
}

function renderInlineText(text: string) {
  return text.split(/(\*\*.*?\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      )
    }
    return part
  })
}

function FormattedReport({ content }: { content: string }) {
  return (
    <div className="space-y-3 text-sm leading-7 text-slate-700">
      {content.split('\n').map((line, index) => {
        const trimmed = line.trim()

        if (!trimmed) return <div key={index} className="h-1" />

        const heading = trimmed.match(/^(#{1,3})\s+(.+)$/)

        if (heading) {
          return (
            <h3
              key={index}
              className="text-base font-bold text-slate-900 pt-3 pb-1 border-b border-slate-100"
            >
              {renderInlineText(heading[2].replace(/\*\*/g, ''))}
            </h3>
          )
        }

        const numberedHeading = trimmed.match(/^\*{0,2}\d+\.\s+(.+?)\*{0,2}$/)

        if (numberedHeading) {
          return (
            <h3 key={index} className="text-base font-bold text-slate-900 pt-3">
              {renderInlineText(numberedHeading[1].replace(/\*\*/g, ''))}
            </h3>
          )
        }

        if (/^[-*]\s+/.test(trimmed)) {
          return (
            <div key={index} className="flex gap-3 pl-2">
              <span className="text-blue-600 font-bold">•</span>
              <p className="flex-1">
                {renderInlineText(trimmed.replace(/^[-*]\s+/, ''))}
              </p>
            </div>
          )
        }

        if (/^\d+\.\s+/.test(trimmed)) {
          return (
            <div key={index} className="flex gap-3 pl-2">
              <span className="font-semibold text-blue-700">
                {trimmed.match(/^\d+/)?.[0]}.
              </span>
              <p className="flex-1">
                {renderInlineText(trimmed.replace(/^\d+\.\s+/, ''))}
              </p>
            </div>
          )
        }

        return <p key={index}>{renderInlineText(trimmed)}</p>
      })}
    </div>
  )
}

export default function FinancialAnalysis() {
  const [documents, setDocuments] = useState<Document[]>([])
  const [documentId, setDocumentId] = useState('')
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [loading, setLoading] = useState(false)
  const [insightLoading, setInsightLoading] = useState(false)
  const [pdfLoading, setPdfLoading] = useState(false)
  const [error, setError] = useState('')
  const [insightError, setInsightError] = useState('')
  const [pdfError, setPdfError] = useState('')
  const [insights, setInsights] = useState<FinancialInsights | null>(null)

  const reportRef = useRef<HTMLDivElement>(null)
  const token = localStorage.getItem('access_token')

  useEffect(() => {
    const loadDocuments = async () => {
      try {
        const response = await fetch(`${API_URL}/api/documents`, {
          headers: { Authorization: `Bearer ${token}` },
        })

        if (!response.ok) throw new Error('Unable to load documents')

        const data = await response.json()

        const uniqueDocuments = Array.from(
          new Map(data.map((doc: Document) => [doc.id, doc])).values()
        ) as Document[]

        setDocuments(uniqueDocuments)

        if (uniqueDocuments.length > 0) {
          setDocumentId(String(uniqueDocuments[0].id))
        }
      } catch {
        setError('Failed to load documents.')
      }
    }

    if (token) loadDocuments()
  }, [token])

  useEffect(() => {
    if (!documentId || !token) {
      setAnalysis(null)
      return
    }

    const loadAnalysis = async () => {
      setLoading(true)
      setError('')
      setAnalysis(null)
      setInsights(null)
      setInsightError('')
      setPdfError('')

      try {
        const response = await fetch(
          `${API_URL}/api/documents/${documentId}/analysis`,
          { headers: { Authorization: `Bearer ${token}` } }
        )

        if (!response.ok) throw new Error('Unable to load financial analysis')

        setAnalysis(await response.json())
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong')
      } finally {
        setLoading(false)
      }
    }

    loadAnalysis()
  }, [documentId, token])

  const generateInsights = async () => {
    if (!documentId || !token) {
      setInsightError('Please select a financial document.')
      return
    }

    setInsightLoading(true)
    setInsightError('')
    setInsights(null)

    try {
      const response = await fetch(`${API_URL}/api/chat/financial-insights`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          document_id: Number(documentId),
          question: 'Generate a complete financial performance analysis.',
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to generate AI financial insights.')
      }

      setInsights(data)
    } catch (err) {
      setInsightError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while generating insights.'
      )
    } finally {
      setInsightLoading(false)
    }
  }

  // Download the financial report as a multi-page PDF.
  const downloadPDF = async () => {
    if (!reportRef.current || !analysis || !insights) {
      setPdfError('Generate AI insights before downloading the report.')
      return
    }

    setPdfLoading(true)
    setPdfError('')

    try {
      const canvas = await html2canvas(reportRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      })

      if (!canvas.width || !canvas.height) {
        throw new Error('The report image is empty. Please try again.')
      }

      const pdf = new jsPDF('p', 'mm', 'a4')
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 10
      const printableWidth = pageWidth - margin * 2
      const printableHeight = pageHeight - margin * 2

      const pagePixelHeight = Math.floor(
        (printableHeight / printableWidth) * canvas.width
      )

      let sourceY = 0
      let pageNumber = 0

      while (sourceY < canvas.height) {
        const sliceHeight = Math.min(
          pagePixelHeight,
          canvas.height - sourceY
        )

        const pageCanvas = document.createElement('canvas')
        pageCanvas.width = canvas.width
        pageCanvas.height = sliceHeight

        const context = pageCanvas.getContext('2d')

        if (!context) {
          throw new Error('Could not prepare PDF page image.')
        }

        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, pageCanvas.width, pageCanvas.height)

        context.drawImage(
          canvas,
          0,
          sourceY,
          canvas.width,
          sliceHeight,
          0,
          0,
          canvas.width,
          sliceHeight
        )

        // Convert the page to JPEG instead of PNG.
        const pageImage = pageCanvas.toDataURL('image/jpeg', 0.92)

        if (!pageImage.startsWith('data:image/jpeg;base64,')) {
          throw new Error('Could not convert the report page into an image.')
        }

        if (pageNumber > 0) {
          pdf.addPage()
        }

        const imageHeight = (sliceHeight * printableWidth) / canvas.width

        pdf.addImage(
          pageImage,
          'JPEG',
          margin,
          margin,
          printableWidth,
          imageHeight
        )

        sourceY += sliceHeight
        pageNumber += 1
      }

      const company = (
        analysis.company_metadata.company_name || 'Financial_Report'
      ).replace(/[^a-zA-Z0-9_-]/g, '_')

      const period = (
        analysis.company_metadata.reporting_period || 'Analysis'
      ).replace(/[^a-zA-Z0-9_-]/g, '_')

      pdf.save(`${company}_${period}_Financial_Report.pdf`)
    } catch (err) {
      console.error('PDF download error:', err)

      setPdfError(
        err instanceof Error
          ? err.message
          : 'Unable to download PDF report.'
      )
    } finally {
      setPdfLoading(false)
    }
  }

  const metrics = analysis?.financial_metrics
  const ratios = analysis?.financial_ratios
  const metadata = analysis?.company_metadata
  const unit = metadata?.unit || 'Unit unavailable'

  const revenueChartData = [
    { period: 'Previous Revenue', revenue: metrics?.previous_revenue ?? 0 },
    { period: 'Current Revenue', revenue: metrics?.revenue ?? 0 },
  ]

  const profitabilityChartData = [
    { metric: 'Revenue', amount: metrics?.revenue ?? 0 },
    { metric: 'Operating Profit', amount: metrics?.operating_profit ?? 0 },
    { metric: 'Net Profit', amount: metrics?.net_profit ?? 0 },
  ]

  const cards = [
    {
      title: 'Total Revenue',
      value: metrics?.revenue,
      icon: DollarSign,
      color: 'text-blue-600',
    },
    {
      title: 'Operating Profit',
      value: metrics?.operating_profit,
      icon: TrendingUp,
      color: 'text-emerald-600',
    },
    {
      title: 'Net Profit',
      value: metrics?.net_profit,
      icon: Wallet,
      color: 'text-purple-600',
    },
    {
      title: 'Total Assets',
      value: metrics?.total_assets,
      icon: Building2,
      color: 'text-orange-600',
    },
  ]

  const ratioLabels: Record<string, string> = {
    revenue_growth: 'Revenue Growth',
    operating_profit_margin: 'Operating Profit Margin',
    net_profit_margin: 'Net Profit Margin',
    liabilities_to_equity: 'Liabilities to Equity',
    current_ratio: 'Current Ratio',
  }

  const formatRatio = (key: string, value: number) => {
    const formatted = value.toFixed(2)

    return key.includes('margin') || key === 'revenue_growth'
      ? `${formatted}%`
      : formatted
  }

  return (
    <div className="p-6 space-y-6 text-slate-800">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Financial Analysis
        </h1>
        <p className="text-slate-600 mt-1">
          Analyze financial metrics and ratios from your uploaded reports.
        </p>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <label className="block font-semibold mb-2 text-slate-800">
          Select Financial Document
        </label>

        <select
          value={documentId}
          onChange={(e) => setDocumentId(e.target.value)}
          className="w-full border border-slate-300 rounded-lg p-3 text-slate-800 bg-white"
        >
          {documents.length === 0 && (
            <option value="">No documents available</option>
          )}

          {documents.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.filename} (ID: {doc.id})
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <div className="bg-white p-8 rounded-xl text-center">
          <RefreshCw className="animate-spin mx-auto mb-3 text-blue-600" />
          <p className="text-slate-600">Loading financial analysis...</p>
        </div>
      )}

      {error && (
        <div className="bg-red-50 text-red-700 p-4 rounded-xl flex gap-2">
          <AlertCircle size={20} />
          {error}
        </div>
      )}

      {analysis && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-5">
              <Building2 className="text-blue-600" size={30} />

              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {metadata?.company_name || 'Company name unavailable'}
                </h2>

                <p className="text-sm text-slate-600">
                  {metadata?.reporting_period || 'Reporting period unavailable'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                ['Financial Year', metadata?.financial_year],
                ['Reporting Period', metadata?.reporting_period],
                ['Financial Unit', unit],
              ].map(([label, value]) => (
                <div key={label} className="bg-slate-50 p-4 rounded-lg">
                  <p className="text-sm text-slate-600">{label}</p>
                  <h3 className="font-bold text-lg mt-1 text-slate-900">
                    {value || 'N/A'}
                  </h3>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-lg font-bold mb-4 text-slate-900">
              Financial Overview
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {cards.map((card) => {
                const Icon = card.icon

                return (
                  <div
                    key={card.title}
                    className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm"
                  >
                    <div className="flex justify-between">
                      <p className="text-sm text-slate-600">{card.title}</p>
                      <Icon className={card.color} />
                    </div>

                    <h3 className="text-2xl font-bold mt-4 text-slate-900">
                      {card.value !== undefined
                        ? card.value.toLocaleString('en-IN')
                        : 'N/A'}
                    </h3>

                    <p className="text-xs text-slate-500 mt-1">{unit}</p>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-2">
              Revenue Comparison
            </h2>

            <p className="text-sm text-slate-600 mb-5">
              Previous revenue compared with current revenue ({unit})
            </p>

            {metrics?.previous_revenue !== undefined &&
            metrics?.revenue !== undefined ? (
              <div className="w-full h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="period" />
                    <YAxis />
                    <Tooltip
                      formatter={(value) =>
                        `${Number(value).toLocaleString('en-IN')} ${unit}`
                      }
                    />
                    <Legend />
                    <Bar
                      dataKey="revenue"
                      name="Revenue"
                      fill="#2563eb"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-slate-600">
                Previous and current revenue data are required to display this
                chart.
              </p>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-2">
              Profitability Comparison
            </h2>

            <p className="text-sm text-slate-600 mb-5">
              Revenue, operating profit and net profit ({unit})
            </p>

            <div className="w-full h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profitabilityChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="metric" />
                  <YAxis />
                  <Tooltip
                    formatter={(value) =>
                      `${Number(value).toLocaleString('en-IN')} ${unit}`
                    }
                  />
                  <Legend />
                  <Bar
                    dataKey="amount"
                    name="Financial Amount"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-900">
              <BarChart3 className="text-blue-600" />
              Financial Ratios
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(ratios || {}).map(([key, value]) => (
                <div
                  key={key}
                  className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm"
                >
                  <p className="text-slate-600 text-sm">
                    {ratioLabels[key] || key}
                  </p>

                  <h3 className="text-3xl font-bold text-blue-700 mt-3">
                    {formatRatio(key, value)}
                  </h3>
                </div>
              ))}

              {Object.keys(ratios || {}).length === 0 && (
                <p className="text-slate-600">No financial ratios available.</p>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="text-purple-600" size={25} />

                  <h2 className="text-xl font-bold text-slate-900">
                    AI Financial Insights
                  </h2>
                </div>

                <p className="text-sm text-slate-600 mt-2">
                  Generate an AI-powered analysis of your uploaded financial
                  report.
                </p>
              </div>

              <button
                onClick={generateInsights}
                disabled={insightLoading || loading || !documentId}
                className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white px-5 py-3 rounded-lg font-semibold transition"
              >
                {insightLoading ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    Analyzing Report...
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    Generate AI Insights
                  </>
                )}
              </button>
            </div>

            {insightError && (
              <div className="mt-5 bg-red-50 text-red-700 p-4 rounded-lg flex gap-2">
                <AlertCircle size={20} />
                <p>{insightError}</p>
              </div>
            )}

            {insightLoading && (
              <div className="mt-6 bg-purple-50 rounded-xl p-8 text-center">
                <Sparkles
                  className="mx-auto text-purple-600 animate-pulse mb-3"
                  size={35}
                />

                <h3 className="font-bold text-purple-900">
                  AI is analyzing your financial report
                </h3>

                <p className="text-sm text-purple-700 mt-2">
                  Analyzing financial performance, ratios, strengths and
                  concerns...
                </p>
              </div>
            )}

            {insights && (
              <>
                <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="bg-purple-50 border border-purple-100 rounded-xl p-4 flex-1">
                    <h3 className="font-bold text-purple-900 flex items-center gap-2">
                      <CheckCircle2 size={19} />
                      Analysis Generated Successfully
                    </h3>

                    <p className="text-sm text-purple-800 mt-1">
                      {insights.company_name} | {insights.reporting_period}
                    </p>
                  </div>

                  <button
                    onClick={downloadPDF}
                    disabled={pdfLoading}
                    className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white px-5 py-3 rounded-lg font-semibold transition"
                  >
                    {pdfLoading ? (
                      <>
                        <RefreshCw size={18} className="animate-spin" />
                        Preparing PDF...
                      </>
                    ) : (
                      <>
                        <Download size={18} />
                        Download PDF
                      </>
                    )}
                  </button>
                </div>

                {pdfError && (
                  <div className="mt-4 bg-red-50 text-red-700 p-4 rounded-lg flex gap-2">
                    <AlertCircle size={20} />
                    {pdfError}
                  </div>
                )}

                {/* This section is captured for the PDF download. */}
                <div
                  ref={reportRef}
                  className="mt-6 bg-white p-5 sm:p-7 border border-slate-200 rounded-xl space-y-5"
                >
                  <div className="border-b-2 border-blue-600 pb-4">
                    <p className="text-sm font-semibold text-blue-700">
                      FINSIGHT AI
                    </p>

                    <h2 className="text-2xl font-bold text-slate-900 mt-2">
                      Financial Performance Report
                    </h2>

                    <p className="text-slate-600 mt-2">
                      {insights.company_name} | {insights.reporting_period}
                    </p>

                    <p className="text-sm text-slate-500 mt-1">
                      Financial Year: {insights.financial_year} | Unit:{' '}
                      {insights.unit}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      ['Revenue', insights.financial_metrics?.revenue],
                      [
                        'Operating Profit',
                        insights.financial_metrics?.operating_profit,
                      ],
                      ['Net Profit', insights.financial_metrics?.net_profit],
                      ['Total Assets', insights.financial_metrics?.total_assets],
                    ].map(([label, value]) => (
                      <div
                        key={String(label)}
                        className="bg-slate-50 rounded-lg p-4"
                      >
                        <p className="text-sm text-slate-600">{label}</p>

                        <p className="text-xl font-bold text-slate-900 mt-1">
                          {typeof value === 'number'
                            ? value.toLocaleString('en-IN')
                            : 'N/A'}
                        </p>

                        <p className="text-xs text-slate-500">{insights.unit}</p>
                      </div>
                    ))}
                  </div>

                  <div>
                    <h3 className="font-bold text-slate-900 mb-3">
                      Financial Ratios
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {Object.entries(insights.financial_ratios || {}).map(
                        ([key, value]) => (
                          <div
                            key={key}
                            className="border border-slate-200 rounded-lg p-3"
                          >
                            <p className="text-sm text-slate-600">
                              {ratioLabels[key] || key}
                            </p>

                            <p className="text-lg font-bold text-blue-700">
                              {formatRatio(key, value)}
                            </p>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-bold text-lg text-slate-900 mb-3">
                      AI Financial Analysis
                    </h3>

                    <FormattedReport content={insights.ai_insights} />
                  </div>

                  <div className="border-t border-slate-200 pt-4">
                    <h3 className="font-bold text-slate-900 mb-3">
                      Report Sources
                    </h3>

                    {insights.sources?.length ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {insights.sources.map((source, index) => (
                          <div
                            key={`${source.page_number}-${index}`}
                            className="bg-slate-50 border border-slate-200 rounded-lg p-3"
                          >
                            <p className="font-semibold text-slate-800">
                              Page {source.page_number}
                            </p>

                            <p className="text-xs text-slate-500 mt-1">
                              Similarity:{' '}
                              {(source.similarity_score * 100).toFixed(1)}%
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">
                        No source pages returned.
                      </p>
                    )}
                  </div>

                  <p className="text-xs text-slate-500 border-t border-slate-200 pt-4">
                    Disclaimer: This report is for informational purposes.
                    Verify figures against the original financial statements.
                    It is not an investment recommendation.
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h2 className="font-bold mb-3 text-slate-900">
              Report Information
            </h2>

            <p className="text-slate-700">
              Company: {metadata?.company_name || 'N/A'}
            </p>

            <p className="text-slate-700">Document: {analysis.filename}</p>

            <p className="text-slate-700">
              Document ID: {analysis.document_id}
            </p>

            <p className="text-xs text-slate-500 mt-3">
              Values are displayed as extracted from the uploaded report.
            </p>
          </div>
        </>
      )}
    </div>
  )
}