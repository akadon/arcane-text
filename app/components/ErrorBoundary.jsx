import { Component } from 'react';
import { logTelemetry } from '../../ai/routing/telemetry-client.js';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    logTelemetry('issues', {
      kind: 'react_crash',
      level: 'error',
      message: String(error?.message || error || 'React render crash').slice(0, 500),
      stack: String(error?.stack || '').slice(0, 1800),
      componentStack: String(info?.componentStack || '').slice(0, 1200),
    });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="setup-screen">
          <div className="setup-panel">
            <h1 style={{ color: 'var(--danger)' }}>Something went wrong</h1>
            <p style={{ color: 'var(--text2)' }}>{this.state.error.message}</p>
            <button className="btn-primary" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
