import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Coins,
  Flame,
  Info,
  Layers,
  Lightbulb,
  Search,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  CARD_RULES,
  FATIGUE_PENALTY_RULES,
  GAME_FACTS,
  GLOSSARY_ITEMS,
  LINEUP_RULES,
  MATCH_MECHANICS_RULES,
  OVERVIEW_RULES,
  PILLAR_WEIGHT_NOTES,
  PRO_TIPS,
  REWARDS_RULES,
  RULES_SECTIONS,
  RuleEntry,
  RulesSectionId,
} from '../../data/gameRules';
import type { KeyMomentScenarioMeta } from '../../engine/matchMoments';

interface GameRulesModalProps {
  onClose: () => void;
  initialSection?: RulesSectionId;
}

const SECTION_ICON: Record<RulesSectionId, React.ComponentType<{ className?: string }>> = {
  OVERVIEW: BookOpen,
  CARDS: Sparkles,
  ATTRS: Info,
  LINEUP: Layers,
  MATCH: Swords,
  FATIGUE: Flame,
  REWARDS: Coins,
  GLOSSARY: Trophy,
};

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function matchesQuery(q: string, ...parts: Array<string | undefined>): boolean {
  if (!q) return true;
  const hay = normalizeText(parts.filter(Boolean).join(' '));
  return hay.includes(q);
}

const RuleCard: React.FC<{
  entry: RuleEntry;
  defaultOpen?: boolean;
  forceOpen?: boolean;
}> = ({ entry, defaultOpen = true, forceOpen = false }) => {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = forceOpen || open;

  return (
    <div className="t-panel overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:opacity-95 transition"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-heading text-[13px] font-bold t-text leading-snug">
            {entry.title}
          </span>
          {entry.badge && (
            <span className="shrink-0 rounded-full t-accent-pill px-2 py-0.5 font-mono-num text-[9px] font-extrabold leading-none">
              {entry.badge}
            </span>
          )}
        </div>
        {!forceOpen &&
          (isOpen ? (
            <ChevronUp className="w-4 h-4 t-text-muted shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 t-text-muted shrink-0" />
          ))}
      </button>

      {isOpen && (
        <div className="px-3.5 pb-3.5 space-y-2 border-t border-[var(--border-color)] pt-2.5">
          <p className="text-[11.5px] t-text-sec leading-relaxed">{entry.description}</p>

          {entry.formula && (
            <div className="t-panel-inset px-3 py-2 font-mono-num text-[11px] font-bold t-accent-text text-center">
              {entry.formula}
            </div>
          )}

          {entry.bullets && entry.bullets.length > 0 && (
            <ul className="space-y-1.5 pt-0.5">
              {entry.bullets.map((b, i) => (
                <li key={i} className="flex items-start gap-2 text-[11.5px] t-text-sec leading-snug">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0 mt-[6px]"
                    style={{ backgroundColor: 'var(--accent-link)' }}
                  />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

const MOMENT_CONTEXT_BADGE: Record<
  KeyMomentScenarioMeta['context'],
  { label: string; cls: string }
> = {
  USER_ATTACK: {
    label: 'Útok',
    cls: 'bg-sky-500/15 border border-sky-400/35 text-sky-400',
  },
  USER_DEFENSE: {
    label: 'Obrana',
    cls: 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-400',
  },
  USER_GOALIE: {
    label: 'Brankář',
    cls: 'bg-amber-500/15 border border-amber-400/35 text-amber-400',
  },
};

export const GameRulesModal: React.FC<GameRulesModalProps> = ({
  onClose,
  initialSection = 'OVERVIEW',
}) => {
  const [section, setSection] = useState<RulesSectionId>(initialSection);
  const [searchRaw, setSearchRaw] = useState('');
  const [attrTab, setAttrTab] = useState<'SKATER' | 'GOALIE'>('SKATER');

  const q = useMemo(() => normalizeText(searchRaw.trim()), [searchRaw]);
  const isSearching = q.length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filterEntries = (list: RuleEntry[]) =>
    list.filter((e) =>
      matchesQuery(q, e.title, e.badge, e.description, e.formula, ...(e.bullets ?? []))
    );

  const fOverview = useMemo(() => filterEntries(OVERVIEW_RULES), [q]);
  const fCards = useMemo(() => filterEntries(CARD_RULES), [q]);
  const fLineup = useMemo(() => filterEntries(LINEUP_RULES), [q]);
  const fMatch = useMemo(() => filterEntries(MATCH_MECHANICS_RULES), [q]);
  const fFatigue = useMemo(() => filterEntries(FATIGUE_PENALTY_RULES), [q]);
  const fRewards = useMemo(() => filterEntries(REWARDS_RULES), [q]);

  const fSeries = useMemo(
    () =>
      GAME_FACTS.series.filter((s) =>
        matchesQuery(q, s.name, s.shortName, s.ovrRangeLabel, s.editionBadge, s.description)
      ),
    [q]
  );

  const fRarities = useMemo(
    () =>
      GAME_FACTS.rarities.filter((r) =>
        matchesQuery(q, r.label, r.shortLabel, String(r.minOvr), String(r.maxOvr))
      ),
    [q]
  );

  const fSkaterPillars = useMemo(
    () =>
      GAME_FACTS.skaterPillars
        .map((p) => ({
          ...p,
          subStats: p.subStats.filter((s) =>
            matchesQuery(q, p.code, p.label, p.description, s.code, s.label, s.hint)
          ),
        }))
        .filter((p) => p.subStats.length > 0),
    [q]
  );

  const fGoaliePillars = useMemo(
    () =>
      GAME_FACTS.goaliePillars
        .map((p) => ({
          ...p,
          subStats: p.subStats.filter((s) =>
            matchesQuery(q, p.code, p.label, p.description, s.code, s.label, s.hint)
          ),
        }))
        .filter((p) => p.subStats.length > 0),
    [q]
  );

  const fSingleMoments = useMemo(
    () =>
      GAME_FACTS.singleMoments.filter((m) =>
        matchesQuery(
          q,
          m.title,
          m.subtitle,
          ...m.userStatCodes,
          ...m.oppStatCodes,
          ...m.recommendedSlots
        )
      ),
    [q]
  );

  const fComboMoments = useMemo(
    () =>
      GAME_FACTS.comboMoments.filter((m) =>
        matchesQuery(
          q,
          m.title,
          m.subtitle,
          m.slot1Label,
          m.slot2Label,
          ...m.userStatCodes,
          ...m.oppStatCodes,
          ...(m.slot2StatCodes ?? []),
          ...(m.opp2StatCodes ?? [])
        )
      ),
    [q]
  );

  const fGlossary = useMemo(
    () => GLOSSARY_ITEMS.filter((g) => matchesQuery(q, g.term, g.meaning)),
    [q]
  );

  const fTips = useMemo(() => PRO_TIPS.filter((t) => matchesQuery(q, t)), [q]);

  const totalSearchHits =
    fOverview.length +
    fCards.length +
    fSeries.length +
    fRarities.length +
    fSkaterPillars.length +
    fGoaliePillars.length +
    fLineup.length +
    fMatch.length +
    fSingleMoments.length +
    fComboMoments.length +
    fFatigue.length +
    fRewards.length +
    fGlossary.length +
    fTips.length;

  const showSection = (id: RulesSectionId) => isSearching || section === id;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4 animate-subtle-pop"
      onClick={onClose}
    >
      <div
        className="t-modal w-full max-w-[430px] h-dvh sm:h-[840px] sm:max-h-[92dvh] sm:rounded-[26px] rounded-none flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 pt-safe px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl t-accent-pill flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-heading text-[15px] font-extrabold t-text truncate leading-tight">
                Pravidla a herní systém
              </h2>
              <p className="text-[10.5px] t-text-muted leading-tight mt-0.5">
                Kompletní průvodce · PIL {GAME_FACTS.clubCount} klubů · {GAME_FACTS.playerCount} karet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
            aria-label="Zavřít pravidla"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Section Tabs */}
        <div className="shrink-0 px-3.5 pt-2.5 pb-2 border-b border-[var(--border-color)] space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 t-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchRaw}
              onChange={(e) => setSearchRaw(e.target.value)}
              placeholder="Hledat v pravidlech (např. buly, boost, teč, zranění)…"
              className="w-full t-input pl-8 pr-8 py-2 text-[12px]"
            />
            {searchRaw && (
              <button
                type="button"
                onClick={() => setSearchRaw('')}
                className="w-6 h-6 rounded-md t-btn-ghost flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2"
                aria-label="Vymazat hledání"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {!isSearching && (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {RULES_SECTIONS.map((tab) => {
                const Icon = SECTION_ICON[tab.id];
                const active = section === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSection(tab.id)}
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold transition ${
                      active ? 't-chip-active' : 't-chip hover:opacity-90'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isSearching && (
            <p className="text-[10.5px] t-text-muted font-mono-num px-0.5">
              Výsledky pro „{searchRaw.trim()}“: {totalSearchHits}
            </p>
          )}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 pb-6">
          {isSearching && totalSearchHits === 0 && (
            <div className="t-panel p-6 text-center space-y-1.5">
              <Search className="w-6 h-6 mx-auto t-text-muted opacity-60" />
              <p className="font-heading text-sm font-bold t-text">Nic nenalezeno</p>
              <p className="text-xs t-text-muted">
                Zkus kratší výraz, třeba „chemie“, „strop“, „nájezd“, „únava“ nebo „PRO“.
              </p>
            </div>
          )}

          {/* 1. OVERVIEW */}
          {showSection('OVERVIEW') && fOverview.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider t-text-muted px-0.5">
                Základy hry
              </h3>

              {!isSearching && (
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="t-panel-inset py-2 px-1">
                    <p className="font-mono-num text-sm font-extrabold t-text">
                      {GAME_FACTS.clubCount}
                    </p>
                    <p className="text-[9.5px] t-text-muted">Klubů</p>
                  </div>
                  <div className="t-panel-inset py-2 px-1">
                    <p className="font-mono-num text-sm font-extrabold t-accent-text">
                      {GAME_FACTS.playerCount}
                    </p>
                    <p className="text-[9.5px] t-text-muted">Karet</p>
                  </div>
                  <div className="t-panel-inset py-2 px-1">
                    <p className="font-mono-num text-sm font-extrabold t-text">
                      ${GAME_FACTS.salaryCap.toFixed(1)}M
                    </p>
                    <p className="text-[9.5px] t-text-muted">Strop</p>
                  </div>
                  <div className="t-panel-inset py-2 px-1">
                    <p className="font-mono-num text-sm font-extrabold t-text">
                      {GAME_FACTS.goalHornsCount}
                    </p>
                    <p className="text-[9.5px] t-text-muted">Sirén</p>
                  </div>
                </div>
              )}

              {fOverview.map((entry) => (
                <RuleCard key={entry.title} entry={entry} forceOpen={isSearching} />
              ))}
            </section>
          )}

          {/* 2. CARDS & COLLECTION */}
          {showSection('CARDS') &&
            (fCards.length > 0 || fSeries.length > 0 || fRarities.length > 0) && (
              <section className="space-y-2.5">
                <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider t-text-muted px-0.5">
                  Karty, série & levelování
                </h3>

                {fSeries.length > 0 && (
                  <div className="t-panel p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-[13px] font-bold t-text">
                        5 sběratelských sérií karet
                      </span>
                      <span className="font-mono-num text-[9.5px] t-text-muted">
                        LIMITACE /xxx
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {fSeries.map((s) => (
                        <div
                          key={s.id}
                          className="t-panel-inset p-2.5 flex items-start gap-2.5"
                        >
                          <span
                            className="w-2.5 self-stretch rounded-full shrink-0"
                            style={{ backgroundColor: s.accentHex }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-heading text-[12px] font-bold t-text truncate">
                                {s.name}
                              </span>
                              <span className="font-mono-num text-[10px] font-bold t-accent-text shrink-0">
                                {s.ovrRangeLabel} · /{s.serialMax}
                              </span>
                            </div>
                            <p className="text-[10.5px] t-text-muted leading-snug mt-0.5">
                              {s.description}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {fRarities.length > 0 && (
                  <div className="t-panel p-3.5 space-y-2">
                    <span className="font-heading text-[13px] font-bold t-text block">
                      7 tierů vzácnosti (tým i karty)
                    </span>
                    <div className="space-y-1.5">
                      {fRarities.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-2 t-panel-inset px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: r.barColor }}
                            />
                            <span className="text-[11.5px] font-bold t-text truncate">
                              {r.label}
                            </span>
                          </div>
                          <span className="font-mono-num text-[10.5px] font-semibold t-text-sec shrink-0">
                            {r.minOvr}–{r.maxOvr} OVR
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {fCards.map((entry) => (
                  <RuleCard key={entry.title} entry={entry} forceOpen={isSearching} />
                ))}
              </section>
            )}

          {/* 3. ATTRIBUTES */}
          {showSection('ATTRS') &&
            (fSkaterPillars.length > 0 || fGoaliePillars.length > 0) && (
              <section className="space-y-2.5">
                <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider t-text-muted px-0.5">
                  Atributy hráčů (24) a brankářů (18)
                </h3>

                {!isSearching && (
                  <div className="grid grid-cols-2 p-0.5 t-segmented">
                    <button
                      type="button"
                      onClick={() => setAttrTab('SKATER')}
                      className={`py-1.5 text-[11.5px] font-bold rounded-[8px] transition ${
                        attrTab === 'SKATER' ? 't-btn-primary' : 't-text-muted'
                      }`}
                    >
                      Hráč v poli (24)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttrTab('GOALIE')}
                      className={`py-1.5 text-[11.5px] font-bold rounded-[8px] transition ${
                        attrTab === 'GOALIE' ? 't-btn-primary' : 't-text-muted'
                      }`}
                    >
                      Brankář (18)
                    </button>
                  </div>
                )}

                {(isSearching || attrTab === 'SKATER') &&
                  fSkaterPillars.map((pillar) => (
                    <div key={`sk-${pillar.key}`} className="t-panel p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono-num text-[10px] font-extrabold t-accent-text mr-1.5">
                            {pillar.code}
                          </span>
                          <span className="font-heading text-[12.5px] font-bold t-text">
                            {pillar.label}
                          </span>
                        </div>
                        <span className="font-mono-num text-[9.5px] t-text-muted shrink-0">
                          Hráč
                        </span>
                      </div>
                      <p className="text-[10.5px] t-text-muted leading-snug">
                        {pillar.description}
                      </p>
                      <div className="space-y-1.5">
                        {pillar.subStats.map((s) => (
                          <div
                            key={s.key}
                            className="t-panel-inset px-2.5 py-2 flex items-start gap-2"
                          >
                            <span className="font-mono-num text-[9.5px] font-extrabold t-accent-pill px-1.5 py-0.5 rounded shrink-0 mt-0.5">
                              {s.code}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[11.5px] font-bold t-text leading-tight">
                                {s.label}
                              </p>
                              <p className="text-[10.5px] t-text-muted leading-snug mt-0.5">
                                {s.hint}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                {(isSearching || attrTab === 'GOALIE') &&
                  fGoaliePillars.map((pillar) => (
                    <div key={`g-${pillar.key}`} className="t-panel p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono-num text-[10px] font-extrabold t-accent-text mr-1.5">
                            {pillar.code}
                          </span>
                          <span className="font-heading text-[12.5px] font-bold t-text">
                            {pillar.label}
                          </span>
                        </div>
                        <span className="font-mono-num text-[9.5px] t-text-muted shrink-0">
                          Brankář
                        </span>
                      </div>
                      <p className="text-[10.5px] t-text-muted leading-snug">
                        {pillar.description}
                      </p>
                      <div className="space-y-1.5">
                        {pillar.subStats.map((s) => (
                          <div
                            key={s.key}
                            className="t-panel-inset px-2.5 py-2 flex items-start gap-2"
                          >
                            <span className="font-mono-num text-[9.5px] font-extrabold t-accent-pill px-1.5 py-0.5 rounded shrink-0 mt-0.5">
                              {s.code}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[11.5px] font-bold t-text leading-tight">
                                {s.label}
                              </p>
                              <p className="text-[10.5px] t-text-muted leading-snug mt-0.5">
                                {s.hint}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                {!isSearching && (
                  <RuleCard
                    entry={{
                      title: 'Jak se počítá 6 hlavních pilířů na kartě',
                      description:
                        'Hodnoty pilířů na přední straně karty jsou váženým průměrem příslušných sub-atributů podle přirozené pozice hráče:',
                      bullets: PILLAR_WEIGHT_NOTES,
                    }}
                    defaultOpen={false}
                  />
                )}
              </section>
            )}

          {/* 4. LINEUP & CHEMISTRY */}
          {showSection('LINEUP') && fLineup.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider t-text-muted px-0.5">
                Sestava, chemie & taktika
              </h3>
              {fLineup.map((entry) => (
                <RuleCard key={entry.title} entry={entry} forceOpen={isSearching} />
              ))}
            </section>
          )}

          {/* 5. MATCH & KEY MOMENTS */}
          {showSection('MATCH') &&
            (fMatch.length > 0 || fSingleMoments.length > 0 || fComboMoments.length > 0) && (
              <section className="space-y-2.5">
                <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider t-text-muted px-0.5">
                  Zápasový systém & klíčové momenty
                </h3>

                {!isSearching && (
                  <div className="t-panel p-3.5 space-y-2">
                    <span className="font-heading text-[13px] font-bold t-text block">
                      3 režimy délky zápasu
                    </span>
                    <div className="space-y-1.5">
                      {GAME_FACTS.matchPresets.map((p) => (
                        <div
                          key={p.mode}
                          className="t-panel-inset px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-[12px] font-bold t-text">{p.label}</p>
                            <p className="text-[10px] t-text-muted">
                              {p.momentsRange[0]}–{p.momentsRange[1]} momentů / tř. · OT:{' '}
                              {p.otMoments} · Kombo: {Math.round(p.comboChance * 100)} % ·{' '}
                              {p.boostTokensPerMatch} Boosty
                            </p>
                          </div>
                          <span className="font-mono-num text-[10px] font-bold t-accent-text shrink-0">
                            {p.durationLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {fMatch.map((entry) => (
                  <RuleCard key={entry.title} entry={entry} forceOpen={isSearching} />
                ))}

                {fSingleMoments.length > 0 && (
                  <div className="t-panel p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-[13px] font-bold t-text">
                        1-karetní klíčové momenty ({fSingleMoments.length})
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {fSingleMoments.map((m) => {
                        const ctx = MOMENT_CONTEXT_BADGE[m.context];
                        return (
                          <div key={m.kind} className="t-panel-inset p-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11.5px] font-bold t-text truncate">
                                {m.title}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${ctx.cls}`}
                              >
                                {ctx.label}
                              </span>
                            </div>
                            <p className="text-[10.5px] t-text-muted leading-snug">
                              {m.subtitle}
                            </p>
                            <p className="font-mono-num text-[9.5px] t-text-sec">
                              Ty: <strong className="t-accent-text">{m.userStatCodes.join(' + ')}</strong>{' '}
                              vs. Soupeř: <strong>{m.oppStatCodes.join(' + ')}</strong>
                              {' · '}Doporučení: {m.recommendedSlots.join('/')}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {fComboMoments.length > 0 && (
                  <div className="t-panel p-3.5 space-y-2">
                    <span className="font-heading text-[13px] font-bold t-text block">
                      2-karetní kombo momenty ({fComboMoments.length})
                    </span>
                    <div className="space-y-1.5">
                      {fComboMoments.map((m) => {
                        const ctx = MOMENT_CONTEXT_BADGE[m.context];
                        return (
                          <div key={m.kind} className="t-panel-inset p-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11.5px] font-bold t-text truncate">
                                {m.title}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${ctx.cls}`}
                              >
                                2× {ctx.label}
                              </span>
                            </div>
                            <p className="text-[10.5px] t-text-muted leading-snug">
                              {m.subtitle}
                            </p>
                            <div className="font-mono-num text-[9.5px] t-text-sec space-y-0.5">
                              <p>
                                {m.slot1Label ?? '1. karta'}:{' '}
                                <strong className="t-accent-text">
                                  {m.userStatCodes.join(' + ')}
                                </strong>{' '}
                                vs. {m.oppStatCodes.join(' + ')}
                              </p>
                              {m.slot2StatCodes && m.opp2StatCodes && (
                                <p>
                                  {m.slot2Label ?? '2. karta'}:{' '}
                                  <strong className="t-accent-text">
                                    {m.slot2StatCodes.join(' + ')}
                                  </strong>{' '}
                                  vs. {m.opp2StatCodes.join(' + ')}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}

          {/* 6. FATIGUE, PENALTIES & INJURIES */}
          {showSection('FATIGUE') && fFatigue.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider t-text-muted px-0.5">
                Únava, tresty & zranění
              </h3>
              {fFatigue.map((entry) => (
                <RuleCard key={entry.title} entry={entry} forceOpen={isSearching} />
              ))}
            </section>
          )}

          {/* 7. OT, SHOOTOUT & REWARDS */}
          {showSection('REWARDS') && fRewards.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider t-text-muted px-0.5">
                Prodloužení, nájezdy, odměny & obchod
              </h3>
              {fRewards.map((entry) => (
                <RuleCard key={entry.title} entry={entry} forceOpen={isSearching} />
              ))}
            </section>
          )}

          {/* 8. GLOSSARY & TIPS */}
          {showSection('GLOSSARY') && (fGlossary.length > 0 || fTips.length > 0) && (
            <section className="space-y-2.5">
              <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider t-text-muted px-0.5">
                Slovník zkratek & tipy
              </h3>

              {fTips.length > 0 && (
                <div className="t-panel p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 font-heading text-[13px] font-bold t-text">
                    <Lightbulb className="w-4 h-4 text-amber-400" />
                    <span>Praktické tipy manažera</span>
                  </div>
                  <ul className="space-y-1.5">
                    {fTips.map((tip, idx) => (
                      <li
                        key={idx}
                        className="t-panel-inset px-2.5 py-2 text-[11px] t-text-sec leading-snug flex items-start gap-2"
                      >
                        <span className="font-mono-num text-[10px] font-extrabold text-amber-400 shrink-0 mt-0.5">
                          {idx + 1}.
                        </span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {fGlossary.length > 0 && (
                <div className="t-panel p-3.5 space-y-2">
                  <span className="font-heading text-[13px] font-bold t-text block">
                    Slovník pojmů a zkratek
                  </span>
                  <div className="space-y-1.5">
                    {fGlossary.map((g) => (
                      <div
                        key={g.term}
                        className="t-panel-inset px-2.5 py-2 flex items-start gap-2.5"
                      >
                        <span className="font-mono-num text-[10px] font-extrabold t-accent-text w-[92px] shrink-0 pt-0.5">
                          {g.term}
                        </span>
                        <span className="text-[11px] t-text-sec leading-snug flex-1">
                          {g.meaning}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 py-2.5 border-t border-[var(--border-color)] pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="w-full t-btn-primary py-2.5 text-xs font-bold"
          >
            Zavřít pravidla
          </button>
        </div>
      </div>
    </div>
  );
};
