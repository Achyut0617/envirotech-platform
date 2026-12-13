import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

// Catches rendering crashes so one broken page never blanks the whole app.
// A failed lazy-load (usually a new version was deployed) triggers one automatic reload.
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI error', error, info.componentStack);
    const chunkFailed = /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(error.message);
    if (chunkFailed && !sessionStorage.getItem('reloaded-after-deploy')) {
      sessionStorage.setItem('reloaded-after-deploy', '1');
      window.location.reload();
    }
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <AlertTriangle className="h-10 w-10 text-amber-500" />
        <h2 className="text-lg font-semibold">Something went wrong on this page</h2>
        <p className="max-w-md text-sm text-slate-500">The rest of the app still works. Reload to try again.</p>
        <button className="rounded-lg bg-brand-700 px-4 py-2 text-sm text-white" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
