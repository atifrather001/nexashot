import { Component, type ReactNode } from "react";

interface Props { children: ReactNode; fallback?: ReactNode; label?: string }
interface State { failed: boolean }

/** Keeps a decorative or optional subtree from taking the whole window down. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn(`NexaShot: ${this.props.label ?? "component"} failed`, error);
  }

  render() {
    if (this.state.failed) return this.props.fallback ?? null;
    return this.props.children;
  }
}
