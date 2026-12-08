import React from 'react';
import { isFirestoreInternalAssertionError } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  requiresReload: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '', requiresReload: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let msg = error?.message || 'An unexpected arcane disruption occurred.';
    let requiresReload = isFirestoreInternalAssertionError(error);
    try {
      const parsed = JSON.parse(msg);
      if (parsed && typeof parsed.error === 'string') {
        if (isFirestoreInternalAssertionError(parsed.error)) {
          requiresReload = true;
          msg = 'The real-time sync stream needs a quick reload to reconnect cleanly.';
        } else if (parsed.error.includes('Quota exceeded')) {
          msg = 'Firestore daily quota exceeded. Offline Campaign AI and 2P Local remain playable.';
        } else if (parsed.error.includes('permission') || parsed.error.includes('PERMISSION_DENIED')) {
          msg = `Access denied during ${parsed.operationType || 'database'} sync (${parsed.path || 'sanctum'}). Please sign in again with Google.`;
        } else {
          msg = parsed.error;
        }
      }
    } catch {
      if (requiresReload) {
        msg = 'The real-time sync stream needs a quick reload to reconnect cleanly.';
      }
    }
    return { hasError: true, errorMessage: msg, requiresReload };
  }

  componentDidCatch(error: Error) {
    console.error('Sanctum ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#0b0a10] text-[#faf5e8] flex items-center justify-center p-6">
          <div className="w-full max-w-[440px] bg-[#151124] border-2 border-[#ff5c39] p-6 shadow-[0_12px_0_#07050c] space-y-4 text-center">
            <div className="text-xs font-mono-tabular uppercase tracking-widest text-[#ff5c39]">
              Sanctum Barrier Triggered
            </div>
            <h1 className="font-display font-extrabold text-xl text-[#faf5e8]">
              Connection Interrupted
            </h1>
            <p className="text-xs text-[#dfd3b8] leading-relaxed">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                if (this.state.requiresReload) {
                  window.location.reload();
                } else {
                  this.setState({ hasError: false, errorMessage: '', requiresReload: false });
                }
              }}
              className="px-6 py-2.5 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-widest border-2 border-[#fff3c4] cursor-pointer"
            >
              {this.state.requiresReload ? 'Reload Sanctum' : 'Return to Sanctum'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
