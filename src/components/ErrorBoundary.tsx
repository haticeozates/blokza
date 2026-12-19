import React from 'react';
import { t, type Language } from '../utils/i18n';

/**
 * Props accepted by `ErrorBoundary`.
 */
export interface ErrorBoundaryProps {
  /** Subtree protected by this boundary. */
  children: React.ReactNode;
  /** Optional explicit locale; falls back to `<html lang>` when omitted. */
  lang?: Language;
  /** Optional reset callback invoked when the user clicks the retry button. */
  onReset?: () => void;
  /** When `true`, reloads the page if no `onReset` callback is supplied. */
  reloadOnRetry?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

function resolveDocumentLanguage(explicitLang?: Language): Language {
  if (explicitLang) return explicitLang;
  if (typeof document !== 'undefined' && document.documentElement.lang.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'tr';
}

/**
 * Accessible React error boundary that catches render and lazy-chunk failures
 * across the app or modal subtrees and presents a localized recovery card.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Blokza ErrorBoundary caught an error:', error, info.componentStack);
  }

  private readonly handleRetry = (): void => {
    this.setState({ hasError: false });
    if (this.props.onReset) {
      this.props.onReset();
      return;
    }
    if (this.props.reloadOnRetry && typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = resolveDocumentLanguage(this.props.lang);
    const copy = t[lang];

    return (
      <div className="error-boundary" role="alert" aria-live="assertive">
        <div className="error-boundary-card">
          <h2>{copy.errorBoundaryTitle}</h2>
          <p>{copy.errorBoundaryDesc}</p>
          <button type="button" className="btn-primary" onClick={this.handleRetry}>
            {copy.errorBoundaryRetry}
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
