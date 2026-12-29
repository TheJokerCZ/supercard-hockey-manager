import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Cloud,
  CloudOff,
  Coins,
  Download,
  Home,
  Layers,
  Library,
  RefreshCw,
  Shield,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { AppTab, RARITY_META } from './types/game';
import { calculateTeamPowerAndTier } from './engine/cardMath';
import { useGameStore } from './store/useGameStore';
import { usePwaInstall } from './hooks/usePwaInstall';
import { useAppUpdate } from './hooks/useAppUpdate';
import { useCloudAccount } from './hooks/useCloudAccount';
import { syncTestCupLeaderboard } from './services/leaderboardService';
import { ThemeProvider, useDesignTheme } from './themes/ThemeContext';
import { ClubCrest } from './components/club/ClubCrest';
import { DesignStudioModal } from './components/design/DesignStudioModal';
import { GameRulesModal } from './components/rules/GameRulesModal';
import { InstallAppModal } from './components/pwa/InstallAppModal';
import { UpdateBanner } from './components/pwa/UpdateBanner';
import { AccountModal } from './components/account/AccountModal';
import { CloudConflictModal } from './components/account/CloudConflictModal';
import { SanityAlertModal } from './components/account/SanityAlertModal';
import { OnboardingScreen } from './components/screens/OnboardingScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import { LineupScreen } from './components/screens/LineupScreen';
import { CardsScreen } from './components/screens/CardsScreen';
import { ShopScreen } from './components/screens/ShopScreen';
import { ClubScreen } from './components/screens/ClubScreen';

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'HOME', label: 'Přehled', icon: Home },
  { id: 'LINEUP', label: 'Sestava', icon: Layers },
  { id: 'CARDS', label: 'Karty', icon: Library },
  { id: 'SHOP', label: 'Obchod', icon: ShoppingBag },
  { id: 'CLUB', label: 'Klub', icon: Shield },
];

function AppInner() {
  const { themeId, themeMeta, openStudio } = useDesignTheme();
  const {
    profile,
    storageWarning,
    snapshots,
    createClub,
    updateClubIdentity,
    assignCardToSlot,
    clearSlot,
    clearLineup,
    updateSpecialTeams,
    updateCaptaincy,
    updateTactics,
    autoOptimizeLineup,
    openPack,
    addCoins,
    claimTestCupStarterBonus,
    recordMatchResult,
    replaceProfile,
    stampOwnerUid,
    createManualSnapshot,
    restoreSnapshot,
    clearSnapshots,
    exportProfileJson,
    importProfileJson,
    resetClub,
  } = useGameStore();

  const pwaInstall = usePwaInstall();
  const account = useCloudAccount({
    profile,
    replaceProfile,
    stampOwnerUid,
    resetClub,
    clearSnapshots,
  });
  const appUpdate = useAppUpdate({
    beforeReload: async () => {
      await account.syncNow();
    },
  });
  const [tab, setTab] = useState<AppTab>('HOME');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<'SIGNIN' | 'REGISTER'>('SIGNIN');
  const mainRef = useRef<HTMLElement>(null);

  const openAccountModal = (mode: 'SIGNIN' | 'REGISTER' = 'SIGNIN') => {
    setAccountModalMode(mode);
    setAccountModalOpen(true);
  };

  const handleCreateClub = (input: Parameters<typeof createClub>[0]) => {
    createClub(input, account.isPermanentAccount ? account.user?.uid : undefined);
  };

  const handleOpenPack = (templateIds: string[], cost: number, packName?: string) => {
    if (!account.isPermanentAccount) {
      openAccountModal('REGISTER');
      return [];
    }
    return openPack(templateIds, cost, packName);
  };

  const handleClaimTestCupStarterBonus = () => {
    if (!account.isPermanentAccount) {
      openAccountModal('REGISTER');
      return;
    }
    claimTestCupStarterBonus();
  };

  const handleRecordMatchResult = (payload: Parameters<typeof recordMatchResult>[0]) => {
    if (!account.isPermanentAccount) {
      return;
    }
    recordMatchResult(payload);
  };

  const handleAddCoins = (amount: number) => {
    if (!account.isPermanentAccount || !account.isAdmin) {
      return;
    }
    addCoins(amount);
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    if (!account.isPermanentAccount || !account.user) {
      openAccountModal('SIGNIN');
      return;
    }
    account.allowIntentionalOverwrite();
    restoreSnapshot(snapshotId);
  };

  const handleImportJson = (jsonText: string) => {
    if (!account.isPermanentAccount || !account.user) {
      openAccountModal('SIGNIN');
      return { ok: false, error: 'Pro obnovu zálohy se nejprve přihlas.' };
    }
    const res = importProfileJson(jsonText, account.user.uid);
    if (res.ok) {
      account.allowIntentionalOverwrite();
    }
    return res;
  };

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  const power = useMemo(() => {
    if (!profile) return null;
    return calculateTeamPowerAndTier(profile);
  }, [profile]);

  const syncKey = profile?.testCup10
    ? `${profile.testCup10.gamesPlayed}:${profile.testCup10.points}:${profile.testCup10.goalsFor}:${profile.testCup10.goalsAgainst}:${profile.clubName}:${profile.shortCode}:${profile.crest}:${profile.primaryColor}`
    : '';

  useEffect(() => {
    if (
      !account.isPermanentAccount ||
      !account.user ||
      account.isHydratingCloud ||
      !profile ||
      profile.ownerUid !== account.user.uid ||
      !power ||
      !profile.testCup10 ||
      profile.testCup10.gamesPlayed <= 0
    ) {
      return;
    }
    void syncTestCupLeaderboard(profile, power.avgOvr);
  }, [syncKey, account.isPermanentAccount, account.user?.uid, account.isHydratingCloud, profile?.ownerUid]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!profile || !power) {
    return (
      <div data-theme={themeId} className="t-outer-bg min-h-dvh">
        <UpdateBanner appUpdate={appUpdate} />
        <OnboardingScreen
          onCreateClub={handleCreateClub}
          account={account}
          onOpenAccount={(mode) => openAccountModal(mode)}
          isCheckingCloud={!account.authReady || account.isHydratingCloud}
        />
        <DesignStudioModal />
        {accountModalOpen && (
          <AccountModal
            account={account}
            profile={null}
            initialMode={accountModalMode}
            onImportJson={handleImportJson}
            onClose={() => setAccountModalOpen(false)}
          />
        )}
        {account.pendingConflict && (
          <CloudConflictModal
            conflict={account.pendingConflict}
            onResolve={account.resolveConflict}
          />
        )}
        {account.sanityAlert && (
          <SanityAlertModal
            alert={account.sanityAlert}
            onResolve={account.resolveSanityAlert}
          />
        )}
      </div>
    );
  }

  const tierMeta = RARITY_META[power.tier];
  const navMode = themeMeta.navPlacement;

  const cloudBtnStyle =
    account.syncStatus === 'ERROR'
      ? 'text-rose-400'
      : account.syncStatus === 'OFFLINE'
      ? 'text-amber-300'
      : account.syncStatus === 'SYNCING'
      ? 'text-[#0a9cff]'
      : account.isPermanentAccount
      ? 'text-emerald-400'
      : 'text-amber-300';

  const cloudBtnTitle =
    account.syncStatus === 'SYNCING'
      ? 'Ukládám klub do cloudu…'
      : account.syncStatus === 'ERROR'
      ? 'Chyba cloudové synchronizace'
      : account.syncStatus === 'OFFLINE'
      ? 'Offline režim — klikni pro správu účtu'
      : account.isPermanentAccount
      ? 'Účet propojen a zálohován v cloudu'
      : 'Nepřihlášen — klikni pro přihlášení nebo registraci';

  return (
    <div
      data-theme={themeId}
      className="t-outer-bg min-h-dvh w-full flex items-center justify-center sm:p-4"
    >
      <div className="t-app-shell w-full max-w-[430px] h-dvh sm:h-[868px] sm:max-h-[95dvh] sm:rounded-[30px] flex flex-col overflow-hidden relative">
        {/* Sticky Header */}
        <header className="t-header shrink-0 pt-safe z-20">
          <div className="px-4 h-[56px] flex items-center justify-between gap-2">
            <button
              onClick={() => {
                setTab('CLUB');
              }}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <ClubCrest
                crest={profile.crest}
                primaryColor={profile.primaryColor}
                secondaryColor={profile.secondaryColor}
                size={32}
              />
              <div className="min-w-0">
                <p className="font-heading text-[15px] font-bold t-text truncate leading-tight">
                  {profile.clubName}
                </p>
                <p className="text-[11px] t-text-muted leading-none mt-0.5 font-mono-num">
                  {tierMeta.label} · OVR {power.avgOvr || '—'}
                </p>
              </div>
            </button>

            <div className="shrink-0 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openAccountModal(account.isPermanentAccount ? 'SIGNIN' : 'REGISTER')}
                className={`w-8 h-8 rounded-full t-panel-inset flex items-center justify-center hover:opacity-90 transition ${cloudBtnStyle}`}
                title={cloudBtnTitle}
                aria-label={cloudBtnTitle}
              >
                {account.syncStatus === 'SYNCING' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : account.syncStatus === 'OFFLINE' || account.syncStatus === 'ERROR' ? (
                  <CloudOff className="w-3.5 h-3.5" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
              </button>

              {!pwaInstall.isStandalone && (
                <button
                  type="button"
                  onClick={() => void pwaInstall.triggerInstall()}
                  className="w-8 h-8 rounded-full t-panel-inset flex items-center justify-center text-[#0a9cff] hover:opacity-90 transition"
                  title="Nainstalovat aplikaci do telefonu"
                  aria-label="Nainstalovat aplikaci do telefonu"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setRulesOpen(true);
                }}
                className="w-8 h-8 rounded-full t-panel-inset flex items-center justify-center t-text-sec hover:t-text hover:opacity-90 transition"
                title="Pravidla a herní systém"
                aria-label="Pravidla a herní systém"
              >
                <BookOpen className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  openStudio();
                }}
                className="inline-flex items-center gap-1 rounded-full t-accent-pill px-2.5 py-1.5 text-[11px] font-semibold hover:opacity-90 transition"
                title="Zobrazit 5 nových sérií karet"
              >
                <Sparkles className="w-3 h-3" />
                <span>5 sérií</span>
              </button>

              <button
                onClick={() => {
                  setTab('SHOP');
                }}
                className="inline-flex items-center gap-1.5 rounded-full t-panel-inset px-2.5 py-1.5 text-xs font-semibold t-text hover:opacity-90 transition"
              >
                <Coins className="w-3.5 h-3.5 t-accent-text" />
                <span className="font-mono-num text-xs font-bold leading-none">
                  {profile.coins.toLocaleString('cs-CZ')}
                </span>
              </button>
            </div>
          </div>

          {/* 5th Theme Extra GM Status Strip in Header */}
          {navMode === 'bottom-slab' && (
            <div className="px-4 pb-2 flex items-center justify-between text-[10.5px] font-mono-num t-text-muted border-t border-[var(--border-color)] pt-1.5">
              <span>Strop ${power.capUsed.toFixed(1)}M / ${power.capLimit.toFixed(1)}M</span>
              <span>Sestava {power.assignedCount}/20</span>
              <span className="t-accent-text font-semibold">Chemie +{power.totalChemistryPoints}</span>
            </div>
          )}

          {/* 3rd Theme: TOP SEGMENTED NAVIGATION (Desktop Manager style!) */}
          {navMode === 'top-segmented' && (
            <div className="px-3 pb-2.5">
              <div className="grid grid-cols-5 p-0.5 t-segmented">
                {NAV_ITEMS.map(({ id, label }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        setTab(id);
                      }}
                      className={`py-1.5 text-[11px] font-semibold rounded-[8px] transition truncate px-1 ${
                        active ? 't-btn-primary' : 't-text-muted hover:opacity-80'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </header>

        <UpdateBanner appUpdate={appUpdate} />

        {/* Unregistered Preview Mode Banner */}
        {!account.isPermanentAccount && (
          <div className="shrink-0 px-3 py-2 bg-[#0a9cff]/14 border-b border-[#0a9cff]/35 flex items-center justify-between gap-2 text-[10.5px] text-sky-100">
            <span className="leading-snug flex-1 min-w-0">
              Nepřihlášený režim — pro otevírání balíčků, zápasy a odměny se přihlas nebo zaregistruj.
            </span>
            <button
              type="button"
              onClick={() => openAccountModal('REGISTER')}
              className="shrink-0 rounded-full bg-white text-black px-2.5 py-1 text-[10px] font-extrabold hover:bg-slate-100 transition"
            >
              Přihlásit / Registrovat
            </button>
          </div>
        )}

        {/* Storage Quota Warning Strip */}
        {storageWarning && (
          <div className="shrink-0 px-3 py-1.5 bg-amber-500/15 border-b border-amber-500/35 flex items-center gap-2 text-[10.5px] text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate flex-1">{storageWarning}</span>
            <button
              type="button"
              onClick={() => openAccountModal('SIGNIN')}
              className="font-bold underline shrink-0"
            >
              Záloha
            </button>
          </div>
        )}

        {/* Scrollable Screen Body */}
        <main
          ref={mainRef}
          className={`flex-1 overflow-y-auto overflow-x-hidden ${
            navMode === 'bottom-dock' ? 'pb-20' : ''
          }`}
        >
          {tab === 'HOME' && (
            <HomeScreen
              profile={profile}
              power={power}
              isAdmin={account.isAdmin}
              isRegistered={account.isPermanentAccount}
              onRequireAuth={() => openAccountModal('REGISTER')}
              onNavigate={setTab}
              onClaimTestCupStarterBonus={handleClaimTestCupStarterBonus}
              onRecordMatchResult={handleRecordMatchResult}
            />
          )}
          {tab === 'LINEUP' && (
            <LineupScreen
              profile={profile}
              onAssignSlot={assignCardToSlot}
              onClearSlot={clearSlot}
              onClearLineup={clearLineup}
              onUpdateSpecialTeams={updateSpecialTeams}
              onUpdateCaptaincy={updateCaptaincy}
              onUpdateTactics={updateTactics}
              onAutoOptimize={autoOptimizeLineup}
            />
          )}
          {tab === 'CARDS' && <CardsScreen profile={profile} />}
          {tab === 'SHOP' && (
            <ShopScreen
              profile={profile}
              isAdmin={account.isAdmin}
              isRegistered={account.isPermanentAccount}
              onRequireAuth={() => openAccountModal('REGISTER')}
              onOpenPack={handleOpenPack}
              onAddCoins={handleAddCoins}
            />
          )}
          {tab === 'CLUB' && (
            <ClubScreen
              profile={profile}
              pwaInstall={pwaInstall}
              appUpdate={appUpdate}
              account={account}
              onOpenAccount={() => openAccountModal(account.isPermanentAccount ? 'SIGNIN' : 'REGISTER')}
              onUpdateIdentity={updateClubIdentity}
              onAddCoins={handleAddCoins}
              onResetClub={() => {
                void account.resetClubWithCloud();
                setTab('HOME');
              }}
            />
          )}
        </main>

        {/* Navigation Variations for bottom layouts */}
        {navMode === 'bottom-capsule' ? (
          /* NHL Broadcast OLED Bottom Capsule Navigation */
          <nav className="t-nav shrink-0 pb-safe z-20">
            <div className="grid grid-cols-5 h-[62px] px-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setTab(id);
                    }}
                    className="flex flex-col items-center justify-center gap-0.5 transition"
                  >
                    <span
                      className={`w-12 h-7 rounded-full flex items-center justify-center transition ${
                        active ? 'bg-[#2a2d32] text-white' : 'text-[#7b8089]'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <span
                      className={`text-[10px] leading-none ${
                        active ? 'text-white font-semibold' : 'text-[#7b8089] font-medium'
                      }`}
                    >
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        ) : navMode === 'bottom-dock' ? (
          /* Floating Pill Dock (Slate Command) */
          <div className="absolute inset-x-3 bottom-3 pb-safe z-20 pointer-events-none">
            <nav className="pointer-events-auto grid grid-cols-5 h-[54px] rounded-full border border-[var(--border-strong)] bg-[var(--nav-bg)] backdrop-blur-xl shadow-2xl px-1.5">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setTab(id);
                    }}
                    className={`my-1.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition ${
                      active ? 't-btn-primary' : 't-text-muted'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[9px] font-semibold leading-none">{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        ) : navMode !== 'top-segmented' ? (
          /* Standard / Underlined / Slab Bottom Nav */
          <nav className="t-nav shrink-0 pb-safe z-20">
            <div className="grid grid-cols-5 h-[58px]">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setTab(id);
                    }}
                    className={`relative flex flex-col items-center justify-center gap-1 transition ${
                      active ? 't-text font-semibold' : 't-text-muted'
                    }`}
                  >
                    {active && (
                      <span
                        className={`absolute ${
                          navMode === 'bottom-underline' ? 'bottom-0 inset-x-4 h-[2.5px]' : 'top-0 inset-x-4 h-[2px]'
                        }`}
                        style={{ backgroundColor: 'var(--accent)' }}
                      />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] ${
                        active && navMode === 'bottom-slab' ? 't-accent-text' : ''
                      }`}
                    />
                    <span className="text-[10px] leading-none">{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        ) : null}

        <DesignStudioModal sampleTemplate={power.starTemplate} />
        {rulesOpen && <GameRulesModal onClose={() => setRulesOpen(false)} />}
        {pwaInstall.modalOpen && (
          <InstallAppModal
            isIos={pwaInstall.isIos}
            isStandalone={pwaInstall.isStandalone}
            onClose={pwaInstall.closeModal}
          />
        )}
        {accountModalOpen && (
          <AccountModal
            account={account}
            profile={profile}
            initialMode={accountModalMode}
            snapshots={snapshots}
            onCreateSnapshot={() => createManualSnapshot()}
            onRestoreSnapshot={handleRestoreSnapshot}
            onExportJson={exportProfileJson}
            onImportJson={handleImportJson}
            onClose={() => setAccountModalOpen(false)}
          />
        )}
        {account.pendingConflict && (
          <CloudConflictModal
            conflict={account.pendingConflict}
            onResolve={account.resolveConflict}
          />
        )}
        {account.sanityAlert && (
          <SanityAlertModal
            alert={account.sanityAlert}
            onResolve={account.resolveSanityAlert}
          />
        )}
      </div>
    </div>
  );
}

const LazyDev25DDemoPage = import.meta.env.DEV
  ? React.lazy(() => import('./components/match/Dev25DDemoPage'))
  : null;

export default function App() {
  if (
    LazyDev25DDemoPage &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('demo25d') === '1'
  ) {
    return (
      <React.Suspense
        fallback={
          <div className="min-h-dvh bg-[#040a16] text-sky-200 flex items-center justify-center text-sm">
            Načítám 2.5D porovnání…
          </div>
        }
      >
        <LazyDev25DDemoPage />
      </React.Suspense>
    );
  }

  return (
    <ThemeProvider>
      <AppInner />
    </ThemeProvider>
  );
}
