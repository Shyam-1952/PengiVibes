import { Component, type ErrorInfo, type ReactNode } from 'react'

export class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PengiVibes UI error:', error, info)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="min-h-[100dvh] aurora-bg flex items-center justify-center p-6">
        <div className="max-w-md w-full glass-panel rounded-3xl p-7 text-center space-y-4">
          <div className="text-3xl">🎧</div>
          <h1 className="font-serif text-2xl font-semibold text-white">Something tripped up</h1>
          <p className="text-xs text-zinc-400 leading-relaxed break-words">{this.state.message}</p>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-10 px-5 rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 text-white text-sm font-semibold cursor-pointer"
            >
              Reload Room
            </button>
            <button
              type="button"
              onClick={() => {
                try { localStorage.removeItem('pengivibes_session_token') } catch { /* ignore */ }
                window.location.reload()
              }}
              className="h-10 px-4 rounded-xl glass-btn text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              Sign In Again
            </button>
          </div>
        </div>
      </div>
    )
  }
}
