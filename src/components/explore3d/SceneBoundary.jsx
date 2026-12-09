import { Component } from 'react'

/** Keep landmark information usable if the renderer or its lazy chunk fails. */
export default class SceneBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch() { this.props.onError?.() }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
