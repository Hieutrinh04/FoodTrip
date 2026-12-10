import { Component } from 'react'

/** Keep landmark information usable if the renderer or its lazy chunk fails. */
export default class SceneBoundary extends Component {
  state = { failed: false, resetKey: this.props.resetKey }

  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch() { this.props.onError?.() }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.resetKey ? { failed: false, resetKey: props.resetKey } : null
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
