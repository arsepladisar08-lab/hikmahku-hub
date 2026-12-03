import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan tak terduga pada aplikasi.'
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="flex min-h-screen items-center justify-center p-6"
          style={{ backgroundColor: 'var(--bg-base)', color: 'var(--text-primary)' }}
        >
          <div
            className="w-full max-w-md border p-6 text-center shadow-md"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border-2"
              style={{
                backgroundColor: 'var(--danger-soft-bg)',
                color: 'var(--danger-soft-text)',
                borderColor: 'var(--border-subtle)'
              }}
            >
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-extrabold">Terjadi Gangguan Tampilan</h1>
            <p className="mt-1.5 text-xs" style={{ color: 'var(--text-helper)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 px-4 text-xs font-extrabold"
              style={{ backgroundColor: 'var(--accent-solid)', color: 'var(--accent-text-on-solid)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Muat Ulang Tampilan
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
