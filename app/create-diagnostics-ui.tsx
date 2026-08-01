"use client";

import { Component, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { formatDiagnosticReport, sanitizeDiagnosticText, type CreateDiagnosticEvent, type DiagnosticDetails } from "./create-diagnostics";

type CreateDiagnosticsOverlayProps = {
  enabled: boolean;
  open: boolean;
  events: CreateDiagnosticEvent[];
  context: DiagnosticDetails;
  onOpen: () => void;
  onClose: () => void;
  onClear: () => void;
  onCopyResult: (copied: boolean) => void;
};

export function CreateDiagnosticsOverlay({ enabled, open, events, context, onOpen, onClose, onClear, onCopyResult }: CreateDiagnosticsOverlayProps) {
  const report = useMemo(() => formatDiagnosticReport(events, context), [context, events]);
  const reportRef = useRef<HTMLTextAreaElement>(null);
  const [copyStatus, setCopyStatus] = useState("Copy diagnostics");

  if (!enabled) return null;
  if (!open) return <button type="button" className="create-debug-peek" onClick={onOpen} aria-label="Show temporary Create Table diagnostics">Show debug</button>;

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(report);
      } else {
        throw new Error("Clipboard API unavailable");
      }
      setCopyStatus("Copied — send this text back");
      onCopyResult(true);
    } catch {
      onCopyResult(false);
      const textarea = reportRef.current;
      setCopyStatus("Copy failed — text is selected; use Copy or screenshot");
      window.requestAnimationFrame(() => {
        textarea?.focus();
        textarea?.select();
      });
    }
  };

  return <aside className="create-debug-panel" role="dialog" aria-labelledby="create-debug-title" aria-describedby="create-debug-help">
    <div className="create-debug-header">
      <div><span className="eyebrow">Temporary debug</span><h2 id="create-debug-title">Create Table diagnostics</h2></div>
      <button type="button" className="icon-button" onClick={onClose} aria-label="Hide temporary diagnostics">×</button>
    </div>
    <p id="create-debug-help" className="create-debug-help">Copy or screenshot this sanitized log and send it back. It is safe to select manually if clipboard access is blocked.</p>
    <div className="create-debug-actions">
      <button type="button" className="button button--small button--primary" onClick={() => { void copy(); }}>{copyStatus}</button>
      <button type="button" className="button button--small" onClick={onClear}>Clear log</button>
      <button type="button" className="button button--small" onClick={onClose}>Hide panel</button>
    </div>
    <textarea ref={reportRef} className="create-debug-report" value={report} readOnly aria-label="Copyable Create Table diagnostic report" onFocus={(event) => event.currentTarget.select()} />
    <p className="create-debug-status" aria-live="polite">{events.length} event{events.length === 1 ? "" : "s"} recorded · {copyStatus}</p>
  </aside>;
}

type CreateDiagnosticsErrorBoundaryProps = {
  children: ReactNode;
  onRenderError: (details: DiagnosticDetails) => void;
};

type CreateDiagnosticsErrorBoundaryState = {
  error: Error | null;
};

export class CreateDiagnosticsErrorBoundary extends Component<CreateDiagnosticsErrorBoundaryProps, CreateDiagnosticsErrorBoundaryState> {
  state: CreateDiagnosticsErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): CreateDiagnosticsErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error ?? "Unknown render error")) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onRenderError({
      errorName: sanitizeDiagnosticText(error.name, 80),
      errorMessage: sanitizeDiagnosticText(error.message, 180),
      componentStack: sanitizeDiagnosticText(info.componentStack, 180),
    });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <main className="app-shell start-screen"><div className="safe-wrap"><section className="frame waiting-card create-debug-fallback"><span className="eyebrow">Temporary debug capture</span><h1>Green Felt Club could not render this screen.</h1><p>Use the diagnostics panel to copy the error details, then reload this page.</p><button type="button" className="button button--primary button--full" onClick={() => window.location.reload()}>Reload page</button></section></div></main>;
  }
}
