import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Shows what went wrong instead of a blank screen when a page crashes. Resets when the address changes. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page crashed:', error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="card m-5 flex flex-col items-start gap-3 p-5">
        <h2 className="text-lg font-extrabold">Something went wrong on this page</h2>
        <p className="text-sm text-muted">Try again, or go back to the tournaments. If it keeps happening, send this message to the Admin:</p>
        <code className="w-full overflow-x-auto rounded-[8px] bg-raised px-3 py-2 text-xs">{this.state.error.message}</code>
        <div className="flex gap-2">
          <button className="btn-primary" onClick={() => window.location.reload()}>Try again</button>
          <a href="/" className="btn-ghost">Tournaments</a>
        </div>
      </div>
    );
  }
}
