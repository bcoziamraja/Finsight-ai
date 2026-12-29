
import { useState, type FormEvent } from 'react'

interface LoginProps {
  onLogin: (token: string) => void
}

const API = 'https://finsight-ai-sys.onrender.com/api/auth'

function Login({ onLogin }: LoginProps) {
  const [isRegister, setIsRegister] = useState(false)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  function switchMode(register: boolean) {
    setIsRegister(register)
    setMessage('')
    setSuccess('')
    setPassword('')
    setConfirmPassword('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setMessage('')
    setSuccess('')

    if (isRegister && password !== confirmPassword) {
      setMessage('Passwords do not match.')
      return
    }

    if (isRegister && password.length < 8) {
      setMessage('Password must contain at least 8 characters.')
      return
    }

    setLoading(true)

    try {
      const endpoint = isRegister
        ? `${API}/register`
        : `${API}/login`

      const body = isRegister
        ? { full_name: fullName, email, password }
        : { email, password }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      const data = await response.json()

      if (!response.ok) {
        let errorMessage = isRegister
          ? 'Registration failed.'
          : 'Login failed. Please check your details.'

        if (typeof data.detail === 'string') {
          errorMessage = data.detail
        } else if (Array.isArray(data.detail)) {
          errorMessage = data.detail
            .map((item: { msg?: string }) => item.msg || 'Invalid input')
            .join(', ')
        }

        throw new Error(errorMessage)
      }

      if (isRegister) {
        setSuccess('Account created successfully! Please sign in.')
        setIsRegister(false)
        setPassword('')
        setConfirmPassword('')
        setFullName('')
      } else {
        if (!data.access_token) {
          throw new Error('Login response does not contain an access token.')
        }

        localStorage.setItem('access_token', data.access_token)
        onLogin(data.access_token)
      }

    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to connect to the server.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#101412] px-5 py-10 text-white">

      {/* STOCK MARKET BACKGROUND */}

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id="marketLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#376D4B" stopOpacity="0.05" />
              <stop offset="50%" stopColor="#63C98A" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#63C98A" stopOpacity="0.3" />
            </linearGradient>

            <linearGradient id="marketFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#63C98A" stopOpacity="0.17" />
              <stop offset="100%" stopColor="#63C98A" stopOpacity="0" />
            </linearGradient>

            <filter id="greenGlow">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {Array.from({ length: 15 }, (_, i) => (
            <line
              key={`h-${i}`}
              x1="0"
              y1={i * 70}
              x2="1440"
              y2={i * 70}
              stroke="#82958A"
              strokeOpacity="0.10"
            />
          ))}

          {Array.from({ length: 21 }, (_, i) => (
            <line
              key={`v-${i}`}
              x1={i * 72}
              y1="0"
              x2={i * 72}
              y2="900"
              stroke="#82958A"
              strokeOpacity="0.08"
            />
          ))}

          {Array.from({ length: 43 }, (_, i) => {
            const x = 20 + i * 34
            const top = 250 + Math.sin(i * 1.7) * 100 + (i % 5) * 9
            const height = 20 + (i % 4) * 10
            const up = i % 4 !== 0

            return (
              <g key={i} opacity="0.45">
                <line
                  x1={x}
                  y1={top - 16}
                  x2={x}
                  y2={top + height + 14}
                  stroke={up ? '#69BB84' : '#CE7770'}
                  strokeWidth="1.5"
                />
                <rect
                  x={x - 5}
                  y={top}
                  width="10"
                  height={height}
                  rx="1"
                  fill={up ? '#69BB84' : '#CE7770'}
                />
              </g>
            )
          })}

          <path
            d="M0 570 L65 535 L110 550 L155 490 L200 515 L250 445 L300 475 L350 420 L400 460 L450 390 L500 420 L550 360 L600 395 L650 330 L700 370 L750 300 L800 340 L850 285 L900 320 L950 250 L1000 290 L1050 220 L1100 255 L1150 195 L1200 235 L1250 165 L1300 205 L1350 145 L1440 175"
            fill="none"
            stroke="url(#marketLine)"
            strokeWidth="3"
            strokeLinecap="round"
            filter="url(#greenGlow)"
            strokeDasharray="1800"
            strokeDashoffset="1800"
            className="market-line"
          />

          <path
            d="M0 570 L65 535 L110 550 L155 490 L200 515 L250 445 L300 475 L350 420 L400 460 L450 390 L500 420 L550 360 L600 395 L650 330 L700 370 L750 300 L800 340 L850 285 L900 320 L950 250 L1000 290 L1050 220 L1100 255 L1150 195 L1200 235 L1250 165 L1300 205 L1350 145 L1440 175 L1440 900 L0 900 Z"
            fill="url(#marketFill)"
          />

          <circle r="5" fill="#8AE3A6" filter="url(#greenGlow)">
            <animateMotion
              dur="12s"
              repeatCount="indefinite"
              path="M0 570 L65 535 L110 550 L155 490 L200 515 L250 445 L300 475 L350 420 L400 460 L450 390 L500 420 L550 360 L600 395 L650 330 L700 370 L750 300 L800 340 L850 285 L900 320 L950 250 L1000 290 L1050 220 L1100 255 L1150 195 L1200 235 L1250 165 L1300 205 L1350 145 L1440 175"
            />
          </circle>
        </svg>

        <div className="absolute left-[-10%] top-[10%] h-[500px] w-[500px] rounded-full bg-emerald-600/10 blur-[150px] animate-pulse" />

        <div className="absolute bottom-[-20%] right-[10%] h-[450px] w-[450px] rounded-full bg-green-500/[0.07] blur-[140px]" />

        <div className="absolute inset-0 bg-[#101412]/55" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#101412]/50 via-transparent to-[#101412]/65" />
      </div>

      {/* PAGE CONTENT */}

      <div className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-2">

        {/* BRANDING */}

        <div className="hidden lg:block">
          <div className="mb-8 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-400/10">
              <span className="text-2xl font-bold text-emerald-400">F</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight">
              FinSight <span className="text-emerald-400">AI</span>
            </h1>
          </div>

          <p className="mb-3 text-sm font-medium uppercase tracking-[4px] text-emerald-400">
            Financial Report Intelligence
          </p>

          <h2 className="max-w-lg text-5xl font-semibold leading-tight tracking-tight text-white">
            Understand financial data with
            <span className="text-emerald-400"> intelligence.</span>
          </h2>

          <p className="mt-6 max-w-md text-base leading-7 text-slate-400">
            Analyze financial reports, explore company performance,
            and discover meaningful insights in one workspace.
          </p>

          <div className="mt-10 flex items-center gap-3 text-sm text-slate-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Financial intelligence workspace
          </div>
        </div>

        {/* AUTHENTICATION CARD */}

        <div className="mx-auto w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#171D19]/90 p-7 shadow-2xl shadow-black/50 backdrop-blur-xl sm:p-9">

          <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500">
              <span className="text-xl font-bold text-[#101412]">F</span>
            </div>

            <h1 className="text-2xl font-bold">
              FinSight <span className="text-emerald-400">AI</span>
            </h1>
          </div>

          <div className="mb-8">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[3px] text-emerald-400">
              FINANCIAL INTELLIGENCE
            </p>

            <h2 className="text-3xl font-semibold tracking-tight text-white">
              {isRegister ? 'Create account' : 'Welcome back'}
            </h2>

            <p className="mt-2 text-sm text-slate-400">
              {isRegister
                ? 'Create your account to access your workspace.'
                : 'Sign in to continue to your workspace.'}
            </p>
          </div>

          <form onSubmit={handleSubmit}>

            {isRegister && (
              <div className="mb-5">
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Full name
                </label>

                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-lg border border-[#3A463E] bg-[#111713]/90 px-4 py-3.5 text-white outline-none transition placeholder:text-slate-600 hover:border-emerald-500/50 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/10"
                />
              </div>
            )}

            <div className="mb-5">
              <label className="mb-2 block text-sm font-medium text-slate-300">
                Email address
              </label>

              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-lg border border-[#3A463E] bg-[#111713]/90 px-4 py-3.5 text-white outline-none transition placeholder:text-slate-600 hover:border-emerald-500/50 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/10"
              />
            </div>

            <div className="mb-5">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-medium text-slate-300">
                  Password
                </label>

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-xs text-emerald-400 transition hover:text-emerald-300"
                >
                  {showPassword ? 'Hide password' : 'Show password'}
                </button>
              </div>

              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isRegister ? 8 : undefined}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-[#3A463E] bg-[#111713]/90 px-4 py-3.5 text-white outline-none transition placeholder:text-slate-600 hover:border-emerald-500/50 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/10"
              />
            </div>

            {isRegister && (
              <div className="mb-5">
                <label className="mb-2 block text-sm font-medium text-slate-300">
                  Confirm password
                </label>

                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full rounded-lg border border-[#3A463E] bg-[#111713]/90 px-4 py-3.5 text-white outline-none transition placeholder:text-slate-600 hover:border-emerald-500/50 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/10"
                />
              </div>
            )}

            {message && (
              <div className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
                <p className="text-sm text-red-400">{message}</p>
              </div>
            )}

            {success && (
              <div className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
                <p className="text-sm text-emerald-400">{success}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-3.5 font-semibold text-[#0B1710] transition duration-300 hover:bg-emerald-400 hover:shadow-lg hover:shadow-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? isRegister ? 'Creating account...' : 'Signing in...'
                : isRegister ? 'Create account' : 'Sign in'}

              {!loading && <span className="text-lg">→</span>}
            </button>
          </form>

          {/* SWITCH LOGIN / REGISTER */}

          <div className="mt-8 border-t border-white/10 pt-6 text-center">
            <p className="text-sm text-slate-400">
              {isRegister
                ? 'Already have an account? '
                : "Don't have an account? "}

              <button
                type="button"
                onClick={() => switchMode(!isRegister)}
                className="font-medium text-emerald-400 transition hover:text-emerald-300"
              >
                {isRegister ? 'Sign in' : 'Create account'}
              </button>
            </p>

            <p className="mt-5 text-xs tracking-wide text-slate-600">
              FINANCIAL REPORT INTELLIGENCE
            </p>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes drawMarketLine {
          from { stroke-dashoffset: 1800; }
          to { stroke-dashoffset: 0; }
        }

        .market-line {
          animation: drawMarketLine 8s ease-in-out infinite alternate;
        }

        @media (prefers-reduced-motion: reduce) {
          .market-line {
            animation: none;
            stroke-dashoffset: 0;
          }
        }
      `}</style>
    </div>
  )
}

export default Login
