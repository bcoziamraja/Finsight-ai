
import { useState } from 'react'

import {
  LayoutDashboard,
  FileText,
  Bot,
  ChartNoAxesCombined,
  MessageSquare,
  Settings,
  Bell,
  Search,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
  ArrowUpRight,
  ChevronDown,
  LogOut,
} from 'lucide-react'

import FinancialAnalysis from './pages/FinancialAnalysis'
import Chat from './pages/Chat'
import Documents from './pages/Documents'
import Login from './pages/Login'

function App() {
  const [token, setToken] = useState(
    () => localStorage.getItem('access_token') || ''
  )

  const [activeMenu, setActiveMenu] = useState('Dashboard')

  function handleLogout() {
    localStorage.removeItem('access_token')
    setToken('')
    setActiveMenu('Dashboard')
  }

  // Show login page if user is not authenticated
  if (!token) {
    return <Login onLogin={setToken} />
  }

  // Sidebar menu items
  const menuItems = [
    { name: 'Dashboard', icon: LayoutDashboard },
    { name: 'Documents', icon: FileText },
    { name: 'AI Assistant', icon: Bot },
    { name: 'Financial Analysis', icon: ChartNoAxesCombined },
    { name: 'Chat History', icon: MessageSquare },
    { name: 'Settings', icon: Settings },
  ]

  // Dashboard cards
  const overviewCards = [
    {
      title: 'Total Documents',
      value: '24',
      change: '+4 this month',
      icon: FileText,
    },
    {
      title: 'Companies Analyzed',
      value: '08',
      change: '+2 this month',
      icon: Users,
    },
    {
      title: 'Reports Generated',
      value: '16',
      change: '+6 this month',
      icon: ChartNoAxesCombined,
    },
    {
      title: 'AI Queries',
      value: '128',
      change: '+18 this week',
      icon: Bot,
    },
  ]

  // Sample chart data
  const chartData = [
    { month: 'Jan', height: 40 },
    { month: 'Feb', height: 60 },
    { month: 'Mar', height: 48 },
    { month: 'Apr', height: 75 },
    { month: 'May', height: 65 },
    { month: 'Jun', height: 90 },
    { month: 'Jul', height: 78 },
    { month: 'Aug', height: 95 },
  ]

  return (
    <div className="min-h-screen bg-[#0B1120] text-white flex">

      {/* SIDEBAR */}

      <aside className="w-64 bg-[#111827] border-r border-slate-800/80 p-6 hidden md:flex flex-col">

        <div className="mb-10">
          <div className="flex items-center gap-3">

            <div className="w-10 h-10 rounded-xl bg-cyan-500 flex items-center justify-center">
              <ChartNoAxesCombined className="text-slate-950" size={23} />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-wide">
                FinSight <span className="text-cyan-400">AI</span>
              </h1>

              <p className="text-[10px] tracking-[2px] text-slate-500">
                FINANCIAL INTELLIGENCE
              </p>
            </div>

          </div>
        </div>

        <p className="text-xs text-slate-500 font-semibold mb-4 tracking-wider">
          WORKSPACE
        </p>

        {/* NAVIGATION */}

        <nav className="space-y-2 flex-1">

          {menuItems.map((item) => {
            const Icon = item.icon
            const active = activeMenu === item.name

            return (
              <button
                key={item.name}
                onClick={() => setActiveMenu(item.name)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition ${
                  active
                    ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon size={19} />
                <span>{item.name}</span>
              </button>
            )
          })}

        </nav>

        {/* AI PROMOTION CARD */}

        <div className="bg-gradient-to-br from-cyan-500/15 to-blue-500/5 border border-cyan-500/20 rounded-xl p-4">

          <div className="flex items-center gap-2 mb-3">
            <Sparkles size={17} className="text-cyan-400" />
            <p className="font-semibold text-sm">FinSight AI</p>
          </div>

          <p className="text-xs text-slate-400 leading-5">
            Intelligent financial insights powered by Agentic RAG.
          </p>

          <button
            onClick={() => setActiveMenu('AI Assistant')}
            className="mt-4 w-full bg-cyan-500 text-slate-950 font-semibold text-xs py-2.5 rounded-lg hover:bg-cyan-400"
          >
            Explore AI Assistant
          </button>

        </div>

        {/* USER ACCOUNT */}

        <div className="mt-6 pt-5 border-t border-slate-800">

          <div className="flex items-center gap-3">

            <div className="w-10 h-10 bg-cyan-500/20 text-cyan-400 rounded-full flex items-center justify-center font-bold">
              H
            </div>

            <div className="flex-1">
              <p className="text-sm font-semibold">User Account</p>
              <p className="text-xs text-slate-500">Financial Analyst</p>
            </div>

            <button
              onClick={handleLogout}
              title="Logout"
              className="text-slate-400 hover:text-red-400"
            >
              <LogOut size={18} />
            </button>

          </div>
        </div>

      </aside>

      {/* MAIN CONTENT */}

      <main className="flex-1 min-w-0 p-5 md:p-8">

        {/* HEADER */}

        <header className="flex flex-wrap justify-between items-center gap-5 mb-9">

          <div>
            <p className="text-xs text-slate-500 mb-2">
              FINANCIAL WORKSPACE / {activeMenu.toUpperCase()}
            </p>

            <h2 className="text-2xl md:text-3xl font-bold">
              {activeMenu === 'Dashboard'
                ? 'Dashboard Overview'
                : activeMenu}
            </h2>

            <p className="text-sm text-slate-400 mt-2">
              Welcome back! Here's your financial intelligence overview.
            </p>
          </div>

          <div className="flex items-center gap-3">

            <button className="p-3 rounded-xl bg-[#111827] border border-slate-800 text-slate-400 hover:text-white">
              <Search size={19} />
            </button>

            <button className="p-3 rounded-xl bg-[#111827] border border-slate-800 text-slate-400 hover:text-white">
              <Bell size={19} />
            </button>

            <button className="flex items-center gap-2 p-2 rounded-xl bg-[#111827] border border-slate-800">
              <div className="w-8 h-8 rounded-lg bg-cyan-500 text-slate-950 flex items-center justify-center font-bold">
                H
              </div>

              <ChevronDown size={15} className="text-slate-400" />
            </button>

          </div>
        </header>

        {/* PAGE CONTENT */}

        {activeMenu === 'Documents' ? (

          <Documents />

        ) : activeMenu === 'AI Assistant' ? (

          <Chat />

        ) : activeMenu === 'Financial Analysis' ? (

          <FinancialAnalysis />

        ) : activeMenu === 'Dashboard' ? (

          <>

            {/* OVERVIEW CARDS */}

            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-8">

              {overviewCards.map((card) => {
                const Icon = card.icon

                return (
                  <div
                    key={card.title}
                    className="bg-[#111827] border border-slate-800 rounded-2xl p-6 hover:border-cyan-500/30 transition"
                  >

                    <div className="flex justify-between items-center">

                      <p className="text-sm text-slate-400">
                        {card.title}
                      </p>

                      <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400">
                        <Icon size={20} />
                      </div>

                    </div>

                    <h3 className="text-3xl font-bold mt-5">
                      {card.value}
                    </h3>

                    <div className="flex items-center gap-2 mt-3">
                      <TrendingUp size={14} className="text-green-400" />

                      <p className="text-xs text-green-400">
                        {card.change}
                      </p>
                    </div>

                  </div>
                )
              })}

            </section>

            {/* CHART AND AI INSIGHTS */}

            <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-8">

              {/* FINANCIAL CHART */}

              <div className="xl:col-span-2 bg-[#111827] border border-slate-800 rounded-2xl p-6">

                <div className="flex justify-between items-center mb-8">

                  <div>
                    <h3 className="text-lg font-semibold">
                      Financial Overview
                    </h3>

                    <p className="text-xs text-slate-500 mt-2">
                      Sample revenue visualization
                    </p>
                  </div>

                  <button className="text-xs bg-slate-800 px-4 py-2 rounded-lg text-slate-300">
                    Monthly <ChevronDown size={13} className="inline ml-1" />
                  </button>

                </div>

                <div className="flex items-end justify-around h-56 gap-3 border-b border-slate-800 pb-2">

                  {chartData.map((bar) => (
                    <div
                      key={bar.month}
                      className="flex flex-col items-center justify-end h-full gap-3 flex-1"
                    >

                      <div
                        style={{ height: `${bar.height}%` }}
                        className="w-full max-w-12 rounded-t-lg bg-gradient-to-t from-cyan-600 to-cyan-400 hover:from-blue-500 hover:to-cyan-300 transition"
                      />

                      <span className="text-xs text-slate-500">
                        {bar.month}
                      </span>

                    </div>
                  ))}

                </div>

                <p className="text-xs text-slate-500 mt-5">
                  Illustrative data only. Actual financial figures will be connected later.
                </p>

              </div>

              {/* AI INSIGHTS */}

              <div className="bg-gradient-to-br from-[#12283a] to-[#111827] border border-cyan-500/20 rounded-2xl p-6">

                <div className="flex items-center gap-3 mb-6">

                  <div className="p-3 bg-cyan-500/10 rounded-xl">
                    <Sparkles className="text-cyan-400" size={22} />
                  </div>

                  <div>
                    <h3 className="font-semibold">AI Insights</h3>

                    <p className="text-xs text-slate-500">
                      Powered by FinSight AI
                    </p>
                  </div>

                </div>

                <p className="text-sm text-slate-300 leading-7">
                  Upload your financial reports and let FinSight AI
                  analyze company performance, financial ratios,
                  revenue trends and important financial indicators.
                </p>

                <div className="mt-6 p-4 bg-slate-900/60 rounded-xl border border-slate-700/50">

                  <p className="text-xs text-cyan-400 font-semibold mb-2">
                    GET STARTED
                  </p>

                  <p className="text-xs text-slate-400 leading-5">
                    Start by uploading an annual or quarterly financial report.
                  </p>

                </div>

                <button
                  onClick={() => setActiveMenu('AI Assistant')}
                  className="mt-5 w-full flex items-center justify-center gap-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold py-3 rounded-xl text-sm"
                >
                  Ask FinSight AI
                  <ArrowUpRight size={17} />
                </button>

              </div>

            </section>

            {/* RECENT DOCUMENTS */}

            <section className="bg-[#111827] border border-slate-800 rounded-2xl p-6">

              <div className="flex flex-wrap justify-between items-center gap-3 mb-6">

                <div>
                  <h3 className="text-lg font-semibold">
                    Recent Documents
                  </h3>

                  <p className="text-xs text-slate-500 mt-1">
                    Recently analyzed financial reports
                  </p>
                </div>

                <button
                  onClick={() => setActiveMenu('Documents')}
                  className="text-cyan-400 text-sm hover:text-cyan-300"
                >
                  View All <ArrowUpRight size={15} className="inline ml-1" />
                </button>

              </div>

              <div className="overflow-x-auto">

                <table className="w-full text-sm text-left">

                  <thead className="text-xs text-slate-500 border-b border-slate-800">
                    <tr>
                      <th className="py-4">DOCUMENT</th>
                      <th className="py-4">COMPANY</th>
                      <th className="py-4">REPORT TYPE</th>
                      <th className="py-4">STATUS</th>
                    </tr>
                  </thead>

                  <tbody className="text-slate-300">

                    <tr className="border-b border-slate-800/70">

                      <td className="py-5">
                        <FileText className="text-cyan-400 inline mr-3" size={19} />
                        q1-2027.pdf
                      </td>

                      <td>Infosys</td>
                      <td>Quarterly Report</td>

                      <td>
                        <span className="text-green-400 bg-green-400/10 px-3 py-1 rounded-full text-xs">
                          Indexed
                        </span>
                      </td>

                    </tr>

                    <tr>

                      <td className="py-5">
                        <FileText className="text-cyan-400 inline mr-3" size={19} />
                        Annual Report.pdf
                      </td>

                      <td>TCS</td>
                      <td>Annual Report</td>

                      <td>
                        <span className="text-yellow-400 bg-yellow-400/10 px-3 py-1 rounded-full text-xs">
                          Sample
                        </span>
                      </td>

                    </tr>

                  </tbody>

                </table>

              </div>

            </section>

          </>

        ) : (

          /* OTHER PAGES */

          <section className="bg-[#111827] border border-slate-800 rounded-2xl p-10 text-center">

            <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/10 flex items-center justify-center mb-5">
              <Sparkles size={30} className="text-cyan-400" />
            </div>

            <h3 className="text-xl font-semibold">
              {activeMenu}
            </h3>

            <p className="text-sm text-slate-400 mt-3 max-w-md mx-auto">
              This section is part of the FinSight AI platform.
              We'll implement its functionality and connect it to your backend in the upcoming steps.
            </p>

            {activeMenu === 'Documents' && (
              <button
                onClick={() => setActiveMenu('Documents')}
                className="mt-6 bg-cyan-500 text-slate-950 px-5 py-3 rounded-xl font-semibold"
              >
                <Plus size={16} className="inline mr-2" />
                Upload Document
              </button>
            )}

          </section>

        )}

        {/* FOOTER */}

        <footer className="text-center text-xs text-slate-600 mt-10">
          FinSight AI © 2026 | Intelligent Financial Report Analysis
        </footer>

      </main>

    </div>
  )
}

export default App
