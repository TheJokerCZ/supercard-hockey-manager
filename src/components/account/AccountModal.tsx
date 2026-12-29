import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Coins,
  Copy,
  Download,
  History,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { UserClubProfile } from '../../types/game';
import type { CloudAccountState } from '../../hooks/useCloudAccount';
import { buildDiagnosticReport, type RecoverySnapshot } from '../../services/safetyGuard';

interface AccountModalProps {
  account: CloudAccountState;
  profile: UserClubProfile | null;
  initialMode?: 'SIGNIN' | 'REGISTER';
  snapshots?: RecoverySnapshot[];
  onCreateSnapshot?: () => boolean;
  onRestoreSnapshot?: (id: string) => void;
  onExportJson?: () => string | null;
  onImportJson?: (jsonText: string) => { ok: boolean; error?: string };
  onClose: () => void;
}

const GoogleGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

function formatSyncTime(ts: number | null): string {
  if (!ts) return 'zatím neuloženo';
  return new Date(ts).toLocaleTimeString('cs-CZ', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function isGmailInput(email: string): boolean {
  const lower = email.trim().toLowerCase();
  return lower.endsWith('@gmail.com') || lower.endsWith('@googlemail.com');
}

export const AccountModal: React.FC<AccountModalProps> = ({
  account,
  profile,
  initialMode = 'SIGNIN',
  snapshots = [],
  onCreateSnapshot,
  onRestoreSnapshot,
  onExportJson,
  onImportJson,
  onClose,
}) => {
  const [modalTab, setModalTab] = useState<'ACCOUNT' | 'SNAPSHOTS' | 'LEDGER'>('ACCOUNT');
  const [authMode, setAuthMode] = useState<'SIGNIN' | 'REGISTER'>(
    initialMode === 'REGISTER' ? 'REGISTER' : 'SIGNIN'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showLinkPassword, setShowLinkPassword] = useState(false);
  const [linkPassword, setLinkPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [diagCopied, setDiagCopied] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err' | 'warn'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasGoogle = Boolean(account.user?.providerIds.includes('google.com'));
  const hasPassword = Boolean(account.user?.providerIds.includes('password'));
  const showGmailHint = authMode === 'REGISTER' && isGmailInput(email);

  const handleCopyDiagnostics = async () => {
    const report = buildDiagnosticReport({
      extraNote: `syncStatus=${account.syncStatus}, isPermanent=${account.isPermanentAccount}`,
    });
    try {
      await navigator.clipboard.writeText(report);
      setDiagCopied(true);
      setMessage({ kind: 'ok', text: 'Diagnostika pro podporu byla zkopírována do schránky.' });
      window.setTimeout(() => setDiagCopied(false), 2500);
    } catch {
      window.prompt('Zkopíruj diagnostiku:', report.slice(0, 1500));
    }
  };

  const handleCreateManualSnapshot = () => {
    if (!onCreateSnapshot) return;
    const ok = onCreateSnapshot();
    if (ok) {
      setMessage({ kind: 'ok', text: 'Záchranný bod byl vytvořen.' });
    }
  };

  const handleRestoreSnap = (snap: RecoverySnapshot) => {
    if (!onRestoreSnapshot) return;
    const ok = window.confirm(
      `Obnovit stav z „${snap.reason}“ (${snap.cardsCount} karet, ${snap.coins.toLocaleString('cs-CZ')} mincí)? Současný stav se předtím uloží jako další záchranný bod.`
    );
    if (!ok) return;
    onRestoreSnapshot(snap.id);
    setMessage({ kind: 'ok', text: 'Klub byl úspěšně obnoven ze záchranného bodu.' });
  };

  const handleGoogleAction = async () => {
    setBusy(true);
    setMessage(null);

    if (authMode === 'SIGNIN') {
      const res = await account.signInExistingGoogle();
      setBusy(false);
      if (res.ok) {
        onClose();
        return;
      }
      if (res.status === 'NOT_REGISTERED') {
        setAuthMode('REGISTER');
        if (res.attemptedEmail) setEmail(res.attemptedEmail);
        setMessage({
          kind: 'warn',
          text:
            res.error ??
            'Tento Google účet ještě není zaregistrovaný. Přepnul jsem na záložku „Registrace“.',
        });
      } else if (res.status === 'NEEDS_PASSWORD_LINK') {
        setAuthMode('SIGNIN');
        if (res.attemptedEmail) setEmail(res.attemptedEmail);
        setMessage({
          kind: 'warn',
          text:
            res.error ??
            'Tento e-mail už má účet s heslem. Zadej heslo níže a účty se propojí.',
        });
      } else if (res.status !== 'CANCELLED' && res.error) {
        setMessage({ kind: 'err', text: res.error });
      }
      return;
    }

    // REGISTER mode
    const res = await account.registerGoogle();
    setBusy(false);
    if (res.ok) {
      onClose();
      return;
    }
    if (res.status === 'NEEDS_PASSWORD_LINK') {
      setAuthMode('SIGNIN');
      if (res.attemptedEmail) setEmail(res.attemptedEmail);
      setMessage({
        kind: 'warn',
        text:
          res.error ??
          'Tento e-mail už má účet s heslem. Přepnul jsem na „Přihlásit se“ — zadej heslo jednou a propojí se s Google.',
      });
    } else if (res.status !== 'CANCELLED' && res.error) {
      setMessage({ kind: 'err', text: res.error });
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setMessage({ kind: 'err', text: 'Vyplň prosím e-mail i heslo.' });
      return;
    }
    setBusy(true);
    setMessage(null);

    if (authMode === 'REGISTER') {
      const res = await account.registerEmail(email, password);
      setBusy(false);
      if (res.ok) {
        setPassword('');
        setMessage({
          kind: 'ok',
          text: res.verificationEmailSent
            ? 'Účet byl úspěšně vytvořen! Na tvůj e-mail jsme poslali potvrzovací odkaz (zkontroluj i SPAM / Hromadné).'
            : 'Účet byl úspěšně vytvořen a je připraven pro tvůj klub.',
        });
      } else if (res.status === 'EMAIL_IN_USE') {
        setAuthMode('SIGNIN');
        setMessage({
          kind: 'warn',
          text:
            res.error ??
            'Tento e-mail už je zaregistrovaný. Přepnul jsem formulář na „Přihlásit se“ — zadej heslo.',
        });
      } else {
        setMessage({ kind: 'err', text: res.error ?? 'Registrace se nezdařila.' });
      }
      return;
    }

    const res = await account.signInEmail(email, password);
    setBusy(false);
    if (res.ok) {
      setPassword('');
      onClose();
    } else {
      setMessage({ kind: 'err', text: res.error ?? 'Přihlášení se nezdařilo.' });
    }
  };

  const handleLinkGoogleProvider = async () => {
    setBusy(true);
    setMessage(null);
    const res = await account.linkGoogleProvider();
    setBusy(false);
    if (res.ok) {
      setMessage({
        kind: 'ok',
        text: 'Google účet byl propojen! Nyní se můžeš přihlašovat e-mailem i jedním kliknutím přes Google do stejného klubu.',
      });
    } else if (res.error) {
      setMessage({ kind: 'err', text: res.error });
    }
  };

  const handleLinkPasswordProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (linkPassword.length < 6) {
      setMessage({ kind: 'err', text: 'Heslo musí mít alespoň 6 znaků.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    const res = await account.linkPasswordProvider(linkPassword);
    setBusy(false);
    if (res.ok) {
      setLinkPassword('');
      setShowLinkPassword(false);
      setMessage({
        kind: 'ok',
        text: 'Heslo bylo nastaveno! Od teď se můžeš přihlašovat jak přes Google, tak e-mailem a heslem do stejného účtu.',
      });
    } else if (res.error) {
      setMessage({ kind: 'err', text: res.error });
    }
  };

  const handleForgotPassword = async (targetEmail?: string) => {
    const trimmed = (targetEmail ?? email).trim();
    if (!trimmed) {
      setMessage({ kind: 'warn', text: 'Nejdřív zadej svůj e-mail do pole výše.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    const res = await account.resetPassword(trimmed);
    setBusy(false);
    if (res.ok) {
      setMessage({
        kind: 'ok',
        text: `Pokud pro ${trimmed} existuje účet s heslem, poslali jsme na něj odkaz pro obnovení hesla (zkontroluj i složku SPAM / Hromadné). Pokud ses dříve registroval přes Google, přihlas se tlačítkem Google výše.`,
      });
    } else {
      setMessage({ kind: 'err', text: res.error ?? 'Nepodařilo se odeslat e-mail.' });
    }
  };

  const handleSendVerification = async () => {
    setBusy(true);
    setMessage(null);
    const res = await account.sendVerificationEmail();
    setBusy(false);
    if (res.ok) {
      setMessage({
        kind: 'ok',
        text: res.alreadyVerified
          ? 'Tvůj e-mail už je úspěšně ověřený.'
          : 'Potvrzovací e-mail byl odeslán. Zkontroluj doručenou poštu i složku SPAM / Hromadné a po kliknutí na odkaz klepni na Zkontrolovat ověření.',
      });
    } else {
      setMessage({
        kind: 'err',
        text: res.error ?? 'Nepodařilo se odeslat potvrzovací e-mail.',
      });
    }
  };

  const handleRefreshVerification = async () => {
    setBusy(true);
    setMessage(null);
    const res = await account.refreshVerificationStatus();
    setBusy(false);
    if (res.error) {
      setMessage({ kind: 'err', text: res.error });
    } else if (res.verified) {
      setMessage({ kind: 'ok', text: 'E-mail byl úspěšně ověřen!' });
    } else {
      setMessage({
        kind: 'warn',
        text: 'E-mail zatím není potvrzený — klikni na odkaz v doručeném e-mailu a zkus to znovu.',
      });
    }
  };

  const handleManualSync = async () => {
    setBusy(true);
    setMessage(null);
    const ok = await account.syncNow();
    setBusy(false);
    if (ok) {
      setMessage({ kind: 'ok', text: 'Klub byl úspěšně synchronizován do cloudu.' });
    } else if (account.syncError) {
      setMessage({ kind: 'err', text: account.syncError });
    }
  };

  const handleSwitchAccount = async () => {
    setBusy(true);
    setMessage(null);
    setShowLinkPassword(false);
    await account.signOutAndClear();
    setBusy(false);
    setAuthMode('SIGNIN');
    setModalTab('ACCOUNT');
    setMessage({
      kind: 'ok',
      text: 'Odhlášeno. Můžeš se nyní přihlásit nebo zaregistrovat s jiným účtem.',
    });
  };

  const handleSignOut = async () => {
    const confirmed = window.confirm(
      'Odhlásit se z tohoto zařízení? Tvůj klub zůstane bezpečně uložený v cloudu a kdykoli ho znovu načteš přihlášením.'
    );
    if (!confirmed) return;
    setBusy(true);
    await account.signOutAndClear();
    setBusy(false);
    onClose();
  };

  const handleDownloadBackup = () => {
    if (!onExportJson) return;
    const json = onExportJson();
    if (!json) {
      setMessage({ kind: 'err', text: 'Není co zálohovat — nejdřív založ klub.' });
      return;
    }
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `hockey-manager-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setMessage({ kind: 'ok', text: 'Záloha klubu byla stažena jako JSON soubor.' });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImportJson) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportJson(text);
      if (res.ok) {
        setMessage({ kind: 'ok', text: 'Záloha byla úspěšně obnovena a uložena.' });
      } else {
        setMessage({ kind: 'err', text: res.error ?? 'Obnovení zálohy se nezdařilo.' });
      }
    };
    reader.onerror = () => {
      setMessage({ kind: 'err', text: 'Soubor se nepodařilo přečíst.' });
    };
    reader.readAsText(file, 'utf-8');
  };

  const syncBadge = (() => {
    if (!account.isPermanentAccount) {
      return {
        text: 'Nepřihlášen — pro hraní a odměny se přihlas',
        cls: 'text-amber-300',
        icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
      };
    }
    switch (account.syncStatus) {
      case 'SYNCING':
        return {
          text: 'Ukládám do cloudu…',
          cls: 'text-[#0a9cff]',
          icon: <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />,
        };
      case 'SYNCED':
        return {
          text: `Uloženo v cloudu · ${formatSyncTime(account.lastSyncedAt)}`,
          cls: 'text-emerald-400',
          icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
        };
      case 'OFFLINE':
        return {
          text: 'Offline režim (uloženo lokálně)',
          cls: 'text-amber-300',
          icon: <CloudOff className="w-3.5 h-3.5 shrink-0" />,
        };
      case 'ERROR':
        return {
          text: 'Chyba synchronizace',
          cls: 'text-rose-400',
          icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
        };
      default:
        return {
          text: 'Přihlášen · připraveno k uložení klubu',
          cls: 'text-emerald-400',
          icon: <Cloud className="w-3.5 h-3.5 shrink-0" />,
        };
    }
  })();

  const showBackupTools = account.isPermanentAccount && (onExportJson || onImportJson);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-subtle-pop"
      onClick={onClose}
    >
      <div
        className="t-modal w-full max-w-[390px] max-h-[90dvh] overflow-y-auto p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                account.isPermanentAccount
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                  : 'bg-[#0a9cff]/15 border-[#0a9cff]/35 text-[#0a9cff]'
              }`}
            >
              {account.isPermanentAccount ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <UserPlus className="w-5 h-5" />
              )}
            </span>
            <div>
              <h3 className="font-heading text-base font-bold t-text leading-tight">
                Účet a cloudová záloha
              </h3>
              <p className="text-[11px] t-text-muted mt-0.5">{account.providerLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
            aria-label="Zavřít"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Card */}
        <div className="t-panel-inset p-3 space-y-1.5">
          <div className={`flex items-center gap-1.5 text-[11.5px] font-semibold ${syncBadge.cls}`}>
            {syncBadge.icon}
            <span>{syncBadge.text}</span>
          </div>
          {account.isPermanentAccount && account.user?.email && (
            <div className="space-y-1.5">
              <p className="text-xs t-text font-medium break-all flex items-center gap-1.5 flex-wrap">
                <span>{account.user.email}</span>
                {account.isEmailVerified ? (
                  <span className="inline-block rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 px-1.5 py-0.5 text-[9px] font-bold tracking-wider">
                    Ověřeno
                  </span>
                ) : (
                  <span className="inline-block rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 px-1.5 py-0.5 text-[9px] font-bold tracking-wider">
                    Neověřeno
                  </span>
                )}
                {account.isAdmin && (
                  <span className="inline-block rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 px-1.5 py-0.5 text-[9px] font-bold tracking-wider">
                    ADMIN
                  </span>
                )}
              </p>

              {/* Linked provider chips */}
              <div className="flex flex-wrap gap-1">
                {hasGoogle && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/20 px-2 py-0.5 text-[9.5px] font-semibold t-text">
                    <GoogleGlyph className="w-2.5 h-2.5" />
                    Google
                  </span>
                )}
                {hasPassword && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#0a9cff]/15 border border-[#0a9cff]/35 px-2 py-0.5 text-[9.5px] font-semibold text-[#7dd3fc]">
                    <Mail className="w-2.5 h-2.5" />
                    E-mail + heslo
                  </span>
                )}
              </div>

              {account.isEmailPasswordUser && !account.isEmailVerified && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-2 space-y-1.5">
                  <p className="text-[10.5px] text-amber-200 leading-snug">
                    E-mail zatím není potvrzený. Ověř ho odkazem z e-mailu (zkontroluj i složku SPAM / Hromadné).
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSendVerification()}
                      className="t-chip px-2 py-1 rounded-md text-[10px] font-semibold hover:opacity-90 transition disabled:opacity-60"
                    >
                      Znovu poslat potvrzovací e-mail
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRefreshVerification()}
                      className="t-btn-ghost px-2 py-1 rounded-md text-[10px] font-semibold t-accent-text hover:opacity-90 transition disabled:opacity-60"
                    >
                      Zkontrolovat ověření
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {account.isPermanentAccount && account.user && (
            <p className="text-[10px] font-mono-num t-text-muted">
              ID účtu: {account.user.uid.slice(0, 8)}…{account.user.uid.slice(-4)}
            </p>
          )}
          {!account.isPermanentAccount && (
            <p className="text-[11px] t-text-muted leading-snug pt-0.5">
              Bez přihlášení nelze otevírat balíčky, hrát zápasy ani ukládat odměny. Přihlas se nebo si zdarma vytvoř účet.
            </p>
          )}
          {account.syncError && account.syncStatus === 'ERROR' && (
            <p className="text-[11px] text-rose-300 leading-snug">{account.syncError}</p>
          )}
        </div>

        {/* Feedback Banner */}
        {message && (
          <div
            className={`rounded-xl px-3 py-2 text-[11.5px] leading-snug border ${
              message.kind === 'ok'
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                : message.kind === 'warn'
                ? 'bg-amber-500/12 border-amber-500/35 text-amber-200'
                : 'bg-rose-500/12 border-rose-500/35 text-rose-300'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Section Tabs only for signed-in users with a club */}
        {account.isPermanentAccount && profile && (
          <div className="grid grid-cols-3 p-0.5 t-segmented">
            <button
              type="button"
              onClick={() => {
                setModalTab('ACCOUNT');
                setMessage(null);
              }}
              className={`py-1.5 text-[10.5px] font-semibold rounded-[8px] transition truncate px-1 ${
                modalTab === 'ACCOUNT' ? 't-btn-primary' : 't-text-muted hover:t-text'
              }`}
            >
              Účet & Cloud
            </button>
            <button
              type="button"
              onClick={() => {
                setModalTab('SNAPSHOTS');
                setMessage(null);
              }}
              className={`py-1.5 text-[10.5px] font-semibold rounded-[8px] transition truncate px-1 ${
                modalTab === 'SNAPSHOTS' ? 't-btn-primary' : 't-text-muted hover:t-text'
              }`}
            >
              Body ({snapshots.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setModalTab('LEDGER');
                setMessage(null);
              }}
              className={`py-1.5 text-[10.5px] font-semibold rounded-[8px] transition truncate px-1 ${
                modalTab === 'LEDGER' ? 't-btn-primary' : 't-text-muted hover:t-text'
              }`}
            >
              Mince ({profile.economyLedger?.length ?? 0})
            </button>
          </div>
        )}

        {account.isPermanentAccount && profile && modalTab === 'SNAPSHOTS' ? (
          <div className="space-y-3">
            {onCreateSnapshot && (
              <button
                type="button"
                onClick={handleCreateManualSnapshot}
                className="w-full nhl-cta-pill py-2.5 text-xs flex items-center justify-center gap-1.5"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Vytvořit záchranný bod nyní
              </button>
            )}
            <p className="text-[10.5px] t-text-muted leading-snug">
              Aplikace automaticky ukládá až 4 poslední body obnovy před balíčky, zápasy a importem. Kdyby se něco pokazilo, můžeš se jedním klikem vrátit.
            </p>
            {snapshots.length === 0 ? (
              <div className="t-panel-inset p-4 text-center text-xs t-text-muted">
                Zatím nejsou uložené žádné záchranné body.
              </div>
            ) : (
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                {snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="t-panel-inset p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-bold t-text truncate flex items-center gap-1">
                        <History className="w-3 h-3 text-[#0a9cff] shrink-0" />
                        <span className="truncate">{snap.reason}</span>
                      </p>
                      <p className="text-[10px] font-mono-num t-text-muted mt-0.5">
                        {new Date(snap.createdAt).toLocaleString('cs-CZ', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {snap.cardsCount} karet · {snap.matchesCount} Z
                      </p>
                      <p className="text-[10px] font-mono-num text-amber-300 mt-0.5">
                        {snap.coins.toLocaleString('cs-CZ')} mincí
                      </p>
                    </div>
                    {onRestoreSnapshot && (
                      <button
                        type="button"
                        onClick={() => handleRestoreSnap(snap)}
                        className="shrink-0 t-chip px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold inline-flex items-center gap-1 hover:opacity-90 transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Obnovit
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : account.isPermanentAccount && profile && modalTab === 'LEDGER' ? (
          <div className="space-y-2.5">
            <p className="text-[10.5px] t-text-muted leading-snug">
              Přehled posledních pohybů mincí a získaných karet (max. 50 záznamů).
            </p>
            {(profile.economyLedger?.length ?? 0) === 0 ? (
              <div className="t-panel-inset p-4 text-center text-xs t-text-muted">
                Zatím bez zaznamenaných transakcí.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[290px] overflow-y-auto pr-0.5">
                {profile.economyLedger!.map((tx) => (
                  <div
                    key={tx.id}
                    className="t-panel-inset px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold t-text truncate">{tx.label}</p>
                      <p className="text-[9.5px] font-mono-num t-text-muted mt-0.5">
                        {new Date(tx.at).toLocaleString('cs-CZ', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {tx.cardsDelta > 0 ? ` · +${tx.cardsDelta} karet` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono-num">
                      <span
                        className={`text-xs font-extrabold inline-flex items-center gap-0.5 ${
                          tx.deltaCoins > 0
                            ? 'text-emerald-400'
                            : tx.deltaCoins < 0
                            ? 'text-amber-300'
                            : 't-text-muted'
                        }`}
                      >
                        {tx.deltaCoins > 0 ? `+${tx.deltaCoins}` : tx.deltaCoins}
                        <Coins className="w-3 h-3" />
                      </span>
                      <span className="block text-[9.5px] t-text-muted">
                        Zůstatek {tx.balanceAfter.toLocaleString('cs-CZ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Permanent Account Actions */}
            {account.isPermanentAccount ? (
              <div className="space-y-2.5">
                {!profile && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full nhl-cta-pill py-2.5 text-xs flex items-center justify-center gap-2"
                  >
                    Pokračovat k založení klubu
                  </button>
                )}

                {profile && (
                  <button
                    type="button"
                    disabled={busy || account.syncStatus === 'SYNCING'}
                    onClick={() => void handleManualSync()}
                    className="w-full nhl-cta-pill py-2.5 text-xs flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${account.syncStatus === 'SYNCING' ? 'animate-spin' : ''}`}
                    />
                    Synchronizovat nyní
                  </button>
                )}

                {/* Link Google provider for Email+Password accounts */}
                {!hasGoogle && (
                  <div className="rounded-xl bg-[#0a9cff]/10 border border-[#0a9cff]/30 p-3 space-y-2">
                    <p className="text-[10.5px] text-sky-100 leading-snug">
                      Propoj si svůj Google účet se stejným e-mailem — poté se přihlásíš oběma způsoby do stejného klubu bez duplicit.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleLinkGoogleProvider()}
                      className="w-full rounded-full bg-white text-[#111827] font-semibold text-xs py-2 px-3 flex items-center justify-center gap-2 hover:bg-slate-100 transition disabled:opacity-60"
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-700" />
                      ) : (
                        <GoogleGlyph className="w-3.5 h-3.5" />
                      )}
                      Propojit i přihlášení přes Google
                    </button>
                  </div>
                )}

                {/* Link Email+Password for Google-only accounts */}
                {hasGoogle && !hasPassword && (
                  <div className="space-y-2">
                    {!showLinkPassword ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setShowLinkPassword(true);
                          setMessage(null);
                        }}
                        className="w-full t-chip py-2.5 text-xs font-semibold rounded-full flex items-center justify-center gap-2 hover:opacity-90 transition disabled:opacity-60"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Nastavit heslo pro přihlášení e-mailem
                      </button>
                    ) : (
                      <form
                        onSubmit={(e) => void handleLinkPasswordProvider(e)}
                        className="t-panel-inset p-3 space-y-2"
                      >
                        <p className="text-[10.5px] t-text-muted leading-snug">
                          Nastav heslo pro <strong className="t-text">{account.user?.email}</strong> — zůstane to stále jeden účet i klub.
                        </p>
                        <input
                          type="password"
                          autoComplete="new-password"
                          value={linkPassword}
                          onChange={(e) => setLinkPassword(e.target.value)}
                          placeholder="Nové heslo (min. 6 znaků)"
                          minLength={6}
                          className="w-full t-input px-3 py-2 text-xs"
                          required
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={busy}
                            className="flex-1 nhl-cta-pill py-2 text-xs disabled:opacity-60"
                          >
                            Uložit heslo
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowLinkPassword(false);
                              setLinkPassword('');
                            }}
                            className="t-btn-ghost px-3 py-2 text-xs"
                          >
                            Zrušit
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {hasPassword && account.user?.email && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleForgotPassword(account.user?.email ?? undefined)}
                    className="w-full t-chip py-2.5 text-xs font-semibold rounded-full flex items-center justify-center gap-2 hover:opacity-90 transition disabled:opacity-60"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Změnit heslo (poslat odkaz na e-mail)
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSwitchAccount()}
                    className="t-btn-ghost py-2.5 text-[11.5px] flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Přepnout účet
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSignOut()}
                    className="t-btn-ghost py-2.5 text-[11.5px] flex items-center justify-center gap-1.5 disabled:opacity-60"
                    style={{ color: 'var(--danger-ink)' }}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Odhlásit se
                  </button>
                </div>
              </div>
            ) : (
              /* Signed-Out explicit Sign-In / Register Form */
              <div className="space-y-3">
                {/* Mode Switch */}
                <div className="grid grid-cols-2 p-0.5 t-segmented">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('SIGNIN');
                      setMessage(null);
                    }}
                    className={`py-1.5 text-[11.5px] font-semibold rounded-[8px] transition ${
                      authMode === 'SIGNIN' ? 't-btn-primary' : 't-text-muted hover:t-text'
                    }`}
                  >
                    Přihlásit se
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('REGISTER');
                      setMessage(null);
                    }}
                    className={`py-1.5 text-[11.5px] font-semibold rounded-[8px] transition ${
                      authMode === 'REGISTER' ? 't-btn-primary' : 't-text-muted hover:t-text'
                    }`}
                  >
                    Registrace
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleAction()}
                  className="w-full rounded-full bg-white text-[#111827] font-semibold text-xs py-2.5 px-4 flex items-center justify-center gap-2 hover:bg-slate-100 transition disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                  ) : (
                    <GoogleGlyph className="w-4 h-4" />
                  )}
                  {authMode === 'SIGNIN'
                    ? 'Přihlásit se přes Google'
                    : 'Registrovat přes Google'}
                </button>

                <div className="flex items-center gap-2 py-0.5">
                  <span className="flex-1 h-px bg-white/10" />
                  <span className="text-[10px] t-text-muted uppercase tracking-wider">nebo e-mail</span>
                  <span className="flex-1 h-px bg-white/10" />
                </div>

                <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-2.5">
                  <label className="block">
                    <span className="text-[10.5px] font-medium t-text-muted">E-mail</span>
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="trener@email.cz"
                      className="mt-1 w-full t-input px-3 py-2 text-xs"
                      required
                    />
                  </label>

                  {showGmailHint && (
                    <div className="rounded-xl bg-[#0a9cff]/10 border border-[#0a9cff]/30 px-3 py-2 text-[10.5px] text-sky-100 leading-snug">
                      Používáš Gmail — můžeš se registrovat heslem níže nebo tlačítkem Google výše. I při pozdějším přihlášení přes Google se načte stejný účet.
                    </div>
                  )}

                  <label className="block">
                    <span className="text-[10.5px] font-medium t-text-muted">Heslo</span>
                    <input
                      type="password"
                      autoComplete={authMode === 'REGISTER' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Alespoň 6 znaků"
                      minLength={6}
                      className="mt-1 w-full t-input px-3 py-2 text-xs"
                      required
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full nhl-cta-pill py-2.5 text-xs flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Mail className="w-3.5 h-3.5" />
                    )}
                    {authMode === 'REGISTER' ? 'Vytvořit účet' : 'Přihlásit se a načíst klub'}
                  </button>

                  {authMode === 'SIGNIN' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleForgotPassword()}
                      className="w-full text-[11px] t-accent-text hover:underline py-1"
                    >
                      Zapomenuté heslo?
                    </button>
                  )}
                </form>
              </div>
            )}

            {/* Offline JSON Backup Fallback (signed-in users only) & Diagnostics */}
            {showBackupTools && (
              <div className="pt-3 border-t border-[var(--border-color)] space-y-2">
                <p className="text-[10.5px] font-semibold t-text-muted">
                  Ruční záloha do souboru (JSON)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {profile && onExportJson && (
                    <button
                      type="button"
                      onClick={handleDownloadBackup}
                      className="t-chip py-2 px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-semibold hover:opacity-90 transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Stáhnout zálohu
                    </button>
                  )}
                  {onImportJson && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={`t-chip py-2 px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-semibold hover:opacity-90 transition ${
                        !(profile && onExportJson) ? 'col-span-2' : ''
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Obnovit zálohu
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyDiagnostics()}
                  className="w-full t-btn-ghost py-1.5 px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-[10.5px] font-medium"
                >
                  {diagCopied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-300">Diagnostika zkopírována</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Zkopírovat diagnostiku pro podporu</span>
                    </>
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
