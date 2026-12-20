import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error, info) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('PartBridge ErrorBoundary caught:', error, info);
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="surface-card p-6 rounded-2xl border border-[#7A2E2E]/25 bg-[#7A2E2E]/5 space-y-3">
          <div className="flex items-center gap-2 text-[#6B2323] font-bold text-sm">
            <AlertTriangle className="w-4 h-4" />
            <span>{this.props.label || 'Module failed to render'}</span>
          </div>
          <p className="text-xs text-[#4C453C]">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#24211D] text-[#F6F3EE] text-xs font-bold hover:bg-[#7D5A3B] transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
