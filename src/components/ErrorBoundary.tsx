import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { storageRepository } from '../services/storageService';

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Catches unexpected rendering errors gracefully without exposing stack traces or white-screening.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  private handleRecover = () => {
    storageRepository.resetDemoData();
    this.setState({ hasError: false });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-12 max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-6 text-[var(--text-primary)] shadow-md"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-semibold">Something went wrong rendering CampusCharge</h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Local browser state can be restored cleanly without affecting external data.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={this.handleRecover}
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#065f46] px-4 py-2 text-xs font-medium text-white hover:bg-[#044e3a] dark:bg-[#059669]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Demo Data &amp; Reload</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
