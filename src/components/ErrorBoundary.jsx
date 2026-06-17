import { Component } from 'react';

/**
 * ErrorBoundary — catches uncaught render/lifecycle errors in the subtree
 * and renders a graceful fallback instead of a blank white screen.
 *
 * Usage:
 *   <ErrorBoundary>
 *     <App />
 *   </ErrorBoundary>
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Caught error:', error, info);
  }

  handleReset = () => this.setState({ hasError: false, error: null });

  handleReload = () => window.location.reload();

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="error-boundary" role="alert">
        <div className="error-boundary__box">
          <span className="error-boundary__icon" aria-hidden="true" />
          <h2 className="error-boundary__title">應用程式發生錯誤</h2>
          <p className="error-boundary__desc">
            排座位幫手遇到無法自動恢復的畫面錯誤。請先嘗試重試畫面；若仍失敗，再重新整理並確認 Firebase 狀態。
          </p>
          {this.state.error?.message && (
            <pre className="error-boundary__detail">{this.state.error.message}</pre>
          )}
          <div className="error-boundary__actions">
            <button className="btn btn-secondary error-boundary__btn" type="button" onClick={this.handleReset}>
              重試畫面
            </button>
            <button className="btn btn-primary error-boundary__btn" type="button" onClick={this.handleReload}>
              重新整理
            </button>
          </div>
        </div>
      </div>
    );
  }
}
