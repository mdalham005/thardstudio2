import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  scope?: 'app' | 'panel';
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isPanel = this.props.scope === 'panel';

    return (
      <div
        role="alert"
        className={
          isPanel
            ? 'rounded-2xl border border-red-200 bg-white p-8 text-center space-y-4'
            : 'min-h-dvh w-full bg-neutral-50 flex items-center justify-center p-6'
        }
      >
        <div className={isPanel ? 'max-w-md mx-auto space-y-4' : 'max-w-md w-full rounded-[24px] border border-neutral-200 bg-white p-8 text-center shadow-sm space-y-4'}>
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 inline-flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-neutral-950">
              {isPanel ? 'This section ran into an error' : 'Something went wrong'}
            </h2>
            <p className="text-sm text-neutral-600 leading-relaxed">
              {isPanel
                ? 'Try reloading this view or switch to another tab from the sidebar.'
                : 'An unexpected error interrupted this page. Try again or return to the homepage.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Try again</span>
            </button>
            {isPanel ? null : (
              <a
                href="/"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50 transition-colors"
              >
                Go home
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }
}
