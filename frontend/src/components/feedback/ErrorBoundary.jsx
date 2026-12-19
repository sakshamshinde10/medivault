import { Component } from 'react'
import { ErrorState } from './ErrorState'

/** Last line of defence: a render error shows a recoverable screen instead of a blank page. */
export class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="grid min-h-svh place-items-center">
        <ErrorState onRetry={() => this.setState({ error: null })} />
      </div>
    )
  }
}
