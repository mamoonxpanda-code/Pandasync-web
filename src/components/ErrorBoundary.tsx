import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = 'An unexpected error occurred while loading this view.';
    if (error?.message) {
      try {
        const parsed = JSON.parse(error.message);
        if (parsed.error && parsed.operationType) {
          readable = parsed.error.includes('insufficient permissions')
            ? 'You do not have permission to perform this action or view this private data.'
            : parsed.error;
        } else {
          readable = error.message;
        }
      } catch {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('PandaSync ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#060A17] text-slate-100 flex items-center justify-center p-6">
          <div className="glass-surface rounded-2xl max-w-md w-full p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center mx-auto mb-5">
              <AlertTriangle className="w-6 h-6 text-amber-400" />
            </div>
            <h1 className="text-xl font-semibold text-white mb-2">Something went wrong</h1>
            <p className="text-sm text-slate-400 leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Return to PandaSync
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
