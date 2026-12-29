
import { useEffect, useMemo, useState } from 'react'

import {
  Activity,
  ArrowUpRight,
  Bell,
  Bot,
  ChartNoAxesCombined,
  ChevronDown,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UploadCloud,
  X,
  GitCompareArrows,
} from 'lucide-react'

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import FinancialAnalysis from './pages/FinancialAnalysis'
import Chat from './pages/Chat'
import Documents from './pages/Documents'
import Login from './pages/Login'
import CompanyComparison from './pages/CompanyComparison'

const API_URL = 'https://finsight-ai-sys.onrender.com'

type Doc = {
  id: number
  filename: string
  uploaded_at?: string
}

type Analysis = {
  company_metadata?: {
    company_name?: string | null
    reporting_period?: string | null
    unit?: string | null
  }
  financial_metrics?: Record<string, number>
  financial_ratios?: Record<string, number>
  filename?: string
}

type User = {
  id: number
  full_name: string
  email: string
}

const navGroups = [
  {
    label: 'WORKSPACE',
    items: [
      { name: 'Dashboard', icon: LayoutDashboard },
      { name: 'Documents', icon: FileText },
      { name: 'AI Assistant', icon: Bot },
      { name: 'Financial Analysis', icon: ChartNoAxesCombined },
      { name: 'Company Comparison', icon: GitCompareArrows },
    ],
  },
  {
    label: 'MANAGE',
    items: [
      { name: 'Chat History', icon: MessageSquare },
      { name: 'Settings', icon: Settings },
    ],
  },
]

function money(value?: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—'
  }

  return value.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })
}

// --------------------------------------------------
// DASHBOARD
// --------------------------------------------------

function Dashboard({
  onNavigate,
}: {
  onNavigate: (page: string) => void
}) {
  const [documents, setDocuments] = useState<Doc[]>([])
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const token = localStorage.getItem('access_token')

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const response = await fetch(
          `${API_URL}/api/documents`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        )

        if (!response.ok) {
          throw new Error('Could not load your documents.')
        }

        const data = await response.json()

        const docs: Doc[] = Array.isArray(data)
          ? data
          : data.documents || []

        const unique = Array.from(
          new Map(
            docs.map((doc) => [doc.id, doc])
          ).values()
        )

        if (cancelled) return

        setDocuments(unique)

        if (unique.length) {
          const result = await fetch(
            `${API_URL}/api/documents/${unique[0].id}/analysis`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          )

          if (result.ok && !cancelled) {
            setAnalysis(await result.json())
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load dashboard data.'
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    if (token) {
      load()
    } else {
      setLoading(false)
    }

    return () => {
      cancelled = true
    }
  }, [token])

  const metrics = analysis?.financial_metrics || {}
  const ratios = analysis?.financial_ratios || {}

  const chartData = useMemo(() => {
    const rows: {
      period: string
      revenue: number | null
      profit: number | null
    }[] = []

    if (typeof metrics.previous_revenue === 'number') {
      rows.push({
        period: 'Previous',
        revenue: metrics.previous_revenue,
        profit: null,
      })
    }

    if (typeof metrics.revenue === 'number') {
      rows.push({
        period:
          analysis?.company_metadata?.reporting_period ||
          'Current',
        revenue: metrics.revenue,
        profit: metrics.net_profit ?? null,
      })
    }

    return rows
  }, [metrics, analysis])

  const unit =
    analysis?.company_metadata?.unit || 'Report units'

  const cards = [
    {
      label: 'Documents uploaded',
      value: String(documents.length),
      note: 'Your workspace library',
      icon: FileText,
      tone: 'blue',
    },
    {
      label: 'Latest revenue',
      value: money(metrics.revenue),
      note: unit,
      icon: TrendingUp,
      tone: 'cyan',
    },
    {
      label: 'Net profit',
      value: money(metrics.net_profit),
      note: unit,
      icon: Activity,
      tone: 'violet',
    },
    {
      label: 'Revenue growth',
      value:
        typeof ratios.revenue_growth === 'number'
          ? `${ratios.revenue_growth.toFixed(2)}%`
          : '—',
      note: 'Latest analyzed report',
      icon: ArrowUpRight,
      tone: 'green',
    },
  ]

  return (
    <div className="dashboard-page">

      <div className="welcome-row">
        <div>
          <div className="eyebrow">
            <span className="live-dot" />
            YOUR FINANCIAL WORKSPACE
          </div>

          <h2>Good to see you again.</h2>

          <p>
            Here’s the latest snapshot from your financial documents.
          </p>
        </div>

        <button
          className="primary-button"
          onClick={() => onNavigate('Documents')}
        >
          <Plus size={17} />
          Upload report
        </button>
      </div>

      {error && (
        <div className="notice notice-error">
          {error}
        </div>
      )}

      <div className="stat-grid">
        {cards.map((card) => {
          const Icon = card.icon

          return (
            <article className="stat-card" key={card.label}>
              <div className="stat-top">
                <span>{card.label}</span>

                <span className={`stat-icon ${card.tone}`}>
                  <Icon size={19} />
                </span>
              </div>

              <div className="stat-value">
                {loading ? '…' : card.value}
              </div>

              <div className="stat-note">
                {card.note}
              </div>
            </article>
          )
        })}
      </div>

      <div className="dashboard-grid">

        <section className="panel performance-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">
                REPORT INTELLIGENCE
              </span>

              <h3>Financial performance</h3>

              <p>
                {analysis?.company_metadata?.company_name ||
                  'Your latest analyzed report'}
              </p>
            </div>

            <span className="subtle-pill">
              <Activity size={13} />
              Extracted data
            </span>
          </div>

          {chartData.length ? (
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart
                  data={chartData}
                  margin={{
                    top: 12,
                    right: 10,
                    left: -18,
                    bottom: 0,
                  }}
                >
                  <defs>
                    <linearGradient
                      id="revenueFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#22d3ee"
                        stopOpacity={0.28}
                      />

                      <stop
                        offset="95%"
                        stopColor="#22d3ee"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    stroke="#243149"
                    strokeDasharray="4 5"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="period"
                    tick={{
                      fill: '#8290a8',
                      fontSize: 12,
                    }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <YAxis
                    tick={{
                      fill: '#8290a8',
                      fontSize: 11,
                    }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <Tooltip
                    contentStyle={{
                      background: '#111c30',
                      border: '1px solid #2a3b56',
                      borderRadius: 12,
                      color: '#e7edf8',
                    }}
                  />

                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name={`Revenue (${unit})`}
                    stroke="#22d3ee"
                    strokeWidth={3}
                    fill="url(#revenueFill)"
                  />

                  <Area
                    type="monotone"
                    dataKey="profit"
                    name={`Net profit (${unit})`}
                    stroke="#818cf8"
                    strokeWidth={2}
                    fill="transparent"
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty-chart">
              <ChartNoAxesCombined size={30} />

              <strong>
                No financial trend available yet
              </strong>

              <span>
                Upload a report and run financial analysis to
                populate this chart.
              </span>

              <button
                className="text-button"
                onClick={() => onNavigate('Documents')}
              >
                Go to documents <ArrowUpRight size={14} />
              </button>
            </div>
          )}

          <div className="chart-footnote">
            {analysis
              ? `Source: ${analysis.filename || 'selected report'} · ${
                  analysis.company_metadata?.reporting_period ||
                  'Reporting period not identified'
                }`
              : 'Charts use extracted report figures only; no sample financial values are shown.'}
          </div>
        </section>

        <section className="panel insight-panel">
          <div className="insight-orb">
            <Sparkles size={22} />
          </div>

          <span className="eyebrow">
            YOUR AI ANALYST
          </span>

          <h3>Turn reports into decisions.</h3>

          <p>
            Ask questions about revenue, profitability, balance
            sheets and report details. Answers are grounded in
            your uploaded documents.
          </p>

          <div className="insight-tags">
            <span>Evidence-backed answers</span>
            <span>Page citations</span>
            <span>Financial ratios</span>
          </div>

          <button
            className="primary-button full-button"
            onClick={() => onNavigate('AI Assistant')}
          >
            Open AI assistant <ArrowUpRight size={16} />
          </button>
        </section>
      </div>

      <section className="panel documents-panel">

        <div className="panel-heading">
          <div>
            <span className="eyebrow">
              YOUR LIBRARY
            </span>

            <h3>Recent documents</h3>

            <p>
              Reports available in your private workspace
            </p>
          </div>

          <button
            className="text-button"
            onClick={() => onNavigate('Documents')}
          >
            View all <ArrowUpRight size={15} />
          </button>
        </div>

        {loading ? (
          <div className="list-empty">
            Loading documents…
          </div>
        ) : documents.length ? (
          <div className="document-list">
            {documents.slice(0, 5).map((doc) => (
              <div className="document-row" key={doc.id}>

                <div className="document-file-icon">
                  <FileText size={19} />
                </div>

                <div className="document-name">
                  <strong>{doc.filename}</strong>

                  <span>
                    {doc.uploaded_at
                      ? new Date(doc.uploaded_at).toLocaleDateString()
                      : `Document #${doc.id}`}
                  </span>
                </div>

                <span className="status-pill">
                  <span />
                  Available
                </span>

                <button
                  className="row-action"
                  onClick={() => onNavigate('Financial Analysis')}
                  aria-label={`Analyze ${doc.filename}`}
                >
                  <ArrowUpRight size={17} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="list-empty">
            <UploadCloud size={25} />

            <strong>No documents uploaded yet</strong>

            <span>
              Upload a quarterly or annual report to begin.
            </span>

            <button
              className="text-button"
              onClick={() => onNavigate('Documents')}
            >
              Upload your first report <ArrowUpRight size={14} />
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

// --------------------------------------------------
// MAIN APPLICATION
// --------------------------------------------------

function App() {

  const [token, setToken] = useState(
    () => localStorage.getItem('access_token') || ''
  )

  // Logged-in user information
  const [user, setUser] = useState<User | null>(null)

  const [activeMenu, setActiveMenu] = useState('Dashboard')

  const [mobileOpen, setMobileOpen] = useState(false)

  const [searchOpen, setSearchOpen] = useState(false)

  const [query, setQuery] = useState('')

  // Fetch logged-in user details
  useEffect(() => {
    let cancelled = false

    async function loadUser() {
      try {
        const response = await fetch(
          `${API_URL}/api/auth/me`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        )

        if (!response.ok) {
          throw new Error('Could not load user profile')
        }

        const data: User = await response.json()

        if (!cancelled) {
          setUser(data)
        }
      } catch (error) {
        if (!cancelled) {
          console.error('User profile error:', error)
        }
      }
    }

    if (token) {
      setUser(null)
      loadUser()
    } else {
      setUser(null)
    }

    return () => {
      cancelled = true
    }
  }, [token])

  function handleLogout() {
    localStorage.removeItem('access_token')

    setToken('')
    setUser(null)
    setActiveMenu('Dashboard')
  }

  if (!token) {
    return (
      <Login
        onLogin={(newToken) => {
          localStorage.setItem('access_token', newToken)
          setToken(newToken)
        }}
      />
    )
  }

  const userInitial =
    user?.full_name?.trim()?.charAt(0).toUpperCase() || 'U'

  const pageDescription: Record<string, string> = {
    Dashboard:
      'A clear view of your financial intelligence workspace.',

    Documents:
      'Upload, organize and manage your financial reports.',

    'AI Assistant':
      'Ask questions and get evidence-backed answers from your reports.',

    'Financial Analysis':
      'Explore extracted financial metrics, ratios and AI insights.',

    'Company Comparison':
      'Compare financial performance across companies using AI-powered analysis.',

    'Chat History':
      'Your previous conversations will appear here.',

    Settings:
      'Manage your FinSight workspace preferences.',
  }

  const navigate = (page: string) => {
    setActiveMenu(page)
    setMobileOpen(false)
  }

  // --------------------------------------------------
  // PAGE RENDERING
  // --------------------------------------------------

  return (
    <div className="app-shell">

      {mobileOpen && (
        <button
          className="mobile-scrim"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        />
      )}

      {/* SIDEBAR */}

      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>

        <div className="brand-lockup">

          <div className="brand-mark">
            <ChartNoAxesCombined size={22} />
          </div>

          <div>
            <strong>
              FinSight<span> AI</span>
            </strong>

            <small>
              FINANCIAL INTELLIGENCE
            </small>
          </div>

          <button
            className="mobile-close"
            onClick={() => setMobileOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace-label">
          WORKSPACE
          <span className="workspace-line" />
        </div>

        <nav className="side-nav">

          {navGroups.map((group) => (
            <div className="nav-group" key={group.label}>

              <div className="nav-group-label">
                {group.label}
              </div>

              {group.items.map((item) => {
                const Icon = item.icon

                return (
                  <button
                    key={item.name}
                    onClick={() => navigate(item.name)}
                    className={`nav-item ${
                      activeMenu === item.name ? 'active' : ''
                    }`}
                  >
                    <Icon size={18} />

                    <span>{item.name}</span>

                    {activeMenu === item.name && (
                      <span className="nav-active-mark" />
                    )}
                  </button>
                )
              })}
            </div>
          ))}

        </nav>

        {/* SIDEBAR BOTTOM */}

        <div className="sidebar-bottom">

          <div className="security-card">

            <div className="security-icon">
              <ShieldCheck size={17} />
            </div>

            <strong>Your data stays private</strong>

            <p>
              Workspace documents are protected by
              account-based access.
            </p>
          </div>

          <div className="account-row">

            <div className="avatar">
              {userInitial}
            </div>

            <div className="account-info">
              <strong>
                {user?.full_name || 'Loading...'}
              </strong>

              <span>
                {user?.email || 'Personal workspace'}
              </span>
            </div>

            <button
              onClick={handleLogout}
              title="Log out"
              className="logout-button"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="main-area">

        {/* TOPBAR */}

        <header className="topbar">

          <div className="topbar-left">

            <button
              className="mobile-menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={21} />
            </button>

            <div className="breadcrumb">
              Workspace
              <span>/</span>
              <strong>{activeMenu}</strong>
            </div>
          </div>

          <div className="topbar-actions">

            <div className={`top-search ${
              searchOpen ? 'search-open' : ''
            }`}>

              {searchOpen && (
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search this workspace…"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSearchOpen(false)
                    }
                  }}
                />
              )}

              <button
                onClick={() => {
                  setSearchOpen(!searchOpen)
                  setQuery('')
                }}
                aria-label="Search"
              >
                <Search size={18} />
              </button>
            </div>

            <span className="topbar-divider" />

            <button
              className="icon-button notification-button"
              aria-label="Notifications"
            >
              <Bell size={18} />
              <i />
            </button>

            <div className="top-avatar">
              {userInitial}
            </div>

            <ChevronDown
              size={14}
              className="muted-icon"
            />
          </div>
        </header>

        {/* PAGE HEADING */}

        <div className="page-heading">

          <div>
            <div className="eyebrow">
              FINSIGHT AI
              <span>/</span>
              {activeMenu.toUpperCase()}
            </div>

            <h1>
              {activeMenu === 'Dashboard'
                ? 'Dashboard overview'
                : activeMenu}
            </h1>

            <p>
              {pageDescription[activeMenu]}
            </p>
          </div>

          {activeMenu === 'Documents' && (
            <button
              className="primary-button"
              onClick={() =>
                window.scrollTo({
                  top: 0,
                  behavior: 'smooth',
                })
              }
            >
              <Plus size={16} />
              Manage documents
            </button>
          )}
        </div>

        {/* PAGE CONTENT */}

        <div className="page-content">

          {activeMenu === 'Dashboard' ? (
            <Dashboard onNavigate={navigate} />
          ) : activeMenu === 'Documents' ? (
            <Documents />
          ) : activeMenu === 'AI Assistant' ? (
            <Chat />
          ) : activeMenu === 'Financial Analysis' ? (
            <FinancialAnalysis />
          ) : activeMenu === 'Company Comparison' ? (
            <CompanyComparison />
          ) : (
            <section className="panel placeholder-panel">

              <div className="placeholder-icon">
                {activeMenu === 'Chat History'
                  ? <MessageSquare size={25} />
                  : <Settings size={25} />}
              </div>

              <span className="eyebrow">
                COMING INTO FOCUS
              </span>

              <h2>{activeMenu}</h2>

              <p>
                {activeMenu === 'Chat History'
                  ? 'Your chat history API is available in the backend. We can connect the conversation list and restore previous sessions in the next implementation step.'
                  : 'Workspace preferences and profile controls can be added here without changing your existing authentication flow.'}
              </p>

              {activeMenu === 'Chat History' && (
                <button
                  className="primary-button"
                  onClick={() => navigate('AI Assistant')}
                >
                  Start a conversation
                  <ArrowUpRight size={16} />
                </button>
              )}
            </section>
          )}

        </div>

        {/* FOOTER */}

        <footer className="app-footer">
          <span>
            © {new Date().getFullYear()} FinSight AI
          </span>

          <span>
            Financial intelligence, with evidence.
          </span>
        </footer>

      </main>
    </div>
  )
}

export default App
