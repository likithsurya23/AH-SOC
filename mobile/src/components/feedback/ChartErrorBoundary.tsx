import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from './ErrorState';

interface ChartErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ChartErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ChartErrorBoundary extends Component<
  ChartErrorBoundaryProps,
  ChartErrorBoundaryState
> {
  state: ChartErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ChartErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Chart renderer failed to initialize.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is captured in state for graceful UI fallback
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <ErrorState
          title="Interactive chart unavailable"
          message={
            this.state.errorMessage ||
            'The Skia chart renderer is not available in this runtime.'
          }
          onRetry={this.handleRetry}
        />
      );
    }

    return this.props.children;
  }
}
