import React from 'react';
import {
  AlertTriangle,
  Copy,
  Check,
  Download,
  History,
  RefreshCw,
} from 'lucide-react';
import {
  PROFILE_STORAGE_KEY,
  RecoverySnapshot,
  buildDiagnosticReport,
  loadRecoverySnapshots,
} from '../../services/safetyGuard';

interface AppErrorBoundaryState {
  error: Error | null;
  copied: boolean;
  latestSnapshot: RecoverySnapshot | null;
  hasRawProfile: boolean;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    error: null,
    copied: false,
    latestSnapshot: null,
    hasRawProfile: false,
  };

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return {
      error,
      latestSnapshot: loadRecoverySnapshots()[0] ?? null,
      hasRawProfile:
        typeof window !== 'undefined' && Boolean(localStorage.getItem(PROFILE_STORAGE_KEY)),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleRestoreSnapshot = () => {
    const snap = this.state.latestSnapshot;
    if (!snap) return;
    try {
      const restored = {
        ...snap.profile,
        updatedAt: Date.now(),
      };
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(restored));
      window.location.reload();
    } catch {
      window.location.reload();
    }
  };

  private handleDownloadEmergencyBackup = () => {
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return;
      const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hockey-manager-emergency-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Ignore download failure in restricted contexts
    }
  };

  private handleCopyDiagnostics = async () => {
    const report = buildDiagnosticReport({
      error: this.state.error,
      extraNote: 'Chyba zachycena přes AppErrorBoundary',
    });
    try {
      await navigator.clipboard.writeText(report);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2500);
    } catch {
      window.prompt('Zkopíruj diagnostiku chyby:', report.slice(0, 1500));
    }
  };

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    const { error, copied, latestSnapshot, hasRawProfile } = this.state;

    return (
      <div className="min-h-dvh w-full bg-[#050608] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-[390px] rounded-3xl bg-[#101319] border border-white/10 p-5 space-y-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-base font-bold leading-tight">
                Aplikace narazila na neočekávanou chybu
              </h1>
              <p className="text-xs text-slate-400 mt-1 leading-snug">
                Tvůj postup by měl zůstat bezpečně uložený v zařízení i v cloudu. Vyber akci pro bezpečnou obnovu:
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-black/40 border border-white/10 p-3 text-[11px] font-mono text-rose-300 break-words max-h-24 overflow-y-auto">
            {error.message || 'Neznámá chyba renderování'}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full rounded-full bg-[#0a9cff] hover:bg-[#1aa7ff] text-white font-bold text-xs py-2.5 px-4 flex items-center justify-center gap-2 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Znovu načíst aplikaci
            </button>

            {latestSnapshot && (
              <button
                type="button"
                onClick={this.handleRestoreSnapshot}
                className="w-full rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-semibold text-xs py-2.5 px-3 flex flex-col items-center gap-0.5 transition"
              >
                <span className="inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Vrátit poslední záchranný bod
                </span>
                <span className="text-[10px] font-mono text-emerald-200/80">
                  {latestSnapshot.reason} · {latestSnapshot.cardsCount} karet ·{' '}
                  {latestSnapshot.coins.toLocaleString('cs-CZ')} mincí
                </span>
              </button>
            )}

            {hasRawProfile && (
              <button
                type="button"
                onClick={this.handleDownloadEmergencyBackup}
                className="w-full rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-semibold text-xs py-2.5 px-3 flex items-center justify-center gap-2 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Stáhnout nouzovou zálohu (.json)
              </button>
            )}

            <button
              type="button"
              onClick={() => void this.handleCopyDiagnostics()}
              className="w-full rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-semibold text-xs py-2 px-3 flex items-center justify-center gap-2 transition"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Diagnostika zkopírována</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Zkopírovat diagnostiku chyby</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
