"use client"

import { Component, type ReactNode } from "react"

type AssistantGuardProps = { onFailure: () => void; children: ReactNode }

export class AssistantGuard extends Component<AssistantGuardProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  componentDidCatch(): void {
    this.props.onFailure()
  }

  render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}
