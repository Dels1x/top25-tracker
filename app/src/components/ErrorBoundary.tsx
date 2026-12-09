import { Component, type ErrorInfo, type ReactNode } from "react";
import styles from "./ErrorBoundary.module.css";

interface ErrorBoundaryProps {
  /** Changing this (e.g. switching tab or person) clears a caught error. */
  resetKey: string;
  children: ReactNode;
}

/**
 * A lazily loaded view's code failed to download - typically because the
 * site was redeployed while this tab was open, so the old chunk names are
 * gone. React caches the failed import, so only a page reload recovers.
 */
function isChunkLoadError(error: Error): boolean {
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(
    error.message
  );
}

interface ErrorBoundaryState {
  error: Error | null;
  errorKey: string | null;
}

/**
 * Keeps a crash inside one view from blanking the whole page: the rest of
 * the site (nav, person switcher) stays usable, and moving to another tab or
 * person, or pressing "Try again", re-renders the view.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, errorKey: null };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState
  ): Partial<ErrorBoundaryState> | null {
    if (state.error && state.errorKey === null) return { errorKey: props.resetKey };
    if (state.error && state.errorKey !== props.resetKey) return { error: null, errorKey: null };
    return null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("View crashed:", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const needsReload = isChunkLoadError(error);
    return (
      <div className={styles.wrap} role="alert">
        <p className={styles.title}>Something went wrong on this page.</p>
        <p className={styles.detail}>
          {needsReload ? "The site was updated since you opened it." : error.message}
        </p>
        <button
          type="button"
          className={styles.button}
          onClick={() =>
            needsReload ? window.location.reload() : this.setState({ error: null, errorKey: null })
          }
        >
          {needsReload ? "Reload" : "Try again"}
        </button>
      </div>
    );
  }
}
