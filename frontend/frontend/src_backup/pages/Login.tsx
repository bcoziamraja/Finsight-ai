
import { useState } from 'react'

interface LoginProps {
  onLogin: (token: string) => void
}

function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setLoading(true)
    setMessage('')

    try {
      const response = await fetch(
        'http://127.0.0.1:8000/api/auth/login',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email,
            password: password,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        let errorMessage = 'Login failed. Please check your details.'

        if (typeof data.detail === 'string') {
          errorMessage = data.detail
        } else if (Array.isArray(data.detail)) {
          errorMessage = data.detail
            .map((item: { msg?: string }) => item.msg || 'Invalid input')
            .join(', ')
        }

        throw new Error(errorMessage)
      }

      if (!data.access_token) {
        throw new Error('Login response does not contain an access token.')
      }

      localStorage.setItem('access_token', data.access_token)

      onLogin(data.access_token)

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
    <div className="min-h-screen flex items-center justify-center bg-[#0B1120] p-6 text-white">

      <form
        onSubmit={handleLogin}
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#111827] p-8 shadow-xl"
      >

        {/* LOGO */}

        <div className="mb-8 text-center">

          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-cyan-500">
            <span className="text-2xl font-bold text-slate-950">
              F
            </span>
          </div>

          <h1 className="text-3xl font-bold">
            FinSight <span className="text-cyan-400">AI</span>
          </h1>

          <p className="mt-2 text-xs tracking-[3px] text-slate-500">
            FINANCIAL INTELLIGENCE
          </p>

        </div>

        {/* LOGIN TITLE */}

        <h2 className="text-xl font-semibold">
          Welcome Back
        </h2>

        <p className="mt-2 text-sm text-slate-400">
          Login to your financial intelligence dashboard.
        </p>

        {/* EMAIL */}

        <div className="mt-7">

          <label className="text-sm font-medium text-slate-300">
            Email Address
          </label>

          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none transition focus:border-cyan-400"
          />

        </div>

        {/* PASSWORD */}

        <div className="mt-5">

          <label className="text-sm font-medium text-slate-300">
            Password
          </label>

          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none transition focus:border-cyan-400"
          />

        </div>

        {/* ERROR MESSAGE */}

        {message && (
          <div className="mt-5 rounded-lg border border-red-500/20 bg-red-500/10 p-3">
            <p className="text-sm text-red-400">
              {message}
            </p>
          </div>
        )}

        {/* LOGIN BUTTON */}

        <button
          type="submit"
          disabled={loading}
          className="mt-7 w-full rounded-lg bg-cyan-500 p-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Logging in...' : 'Login'}
        </button>

        <p className="mt-6 text-center text-xs text-slate-500">
          Secure Financial Intelligence Platform
        </p>

      </form>

    </div>
  )
}

export default Login
