import React, { useMemo, useState } from 'react';
import { Grid2X2, Grid3X3, Search, X } from 'lucide-react';
import {
  OwnedCardInstance,
  PlayerTemplate,
  Position,
  UserClubProfile,
  createEmptyCareerStats,
} from '../../types/game';
import { CLUBS } from '../../data/clubs';
import { PLAYERS, getPlayerById } from '../../data/players';
import {
  CARD_SERIES_LIST,
  CardSeriesId,
  getCardSeriesFromOvr,
} from '../../data/cardSeries';
import { getActiveInstanceIds, getEffectiveCardStats } from '../../engine/cardMath';
import { HockeyCard } from '../card/HockeyCard';
import { CardDetailModal, InspectableCardItem } from '../card/CardDetailModal';

interface CardsScreenProps {
  profile: UserClubProfile;
}

type ViewMode = 'OWNED' | 'CATALOG';
type PosFilter = 'ALL' | Position;
type SeriesFilter = 'ALL' | CardSeriesId;
type SortKey = 'OVR' | 'PTS' | 'GOALS' | 'SHOTS' | 'HITS' | 'BLOCKS' | 'PIM' | 'FO' | 'SV';

export const CardsScreen: React.FC<CardsScreenProps> = ({ profile }) => {
  const [mode, setMode] = useState<ViewMode>('OWNED');
  const [columns, setColumns] = useState<2 | 3>(2);
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<PosFilter>('ALL');
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('ALL');
  const [clubFilter, setClubFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('OVR');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const activeIds = useMemo(() => getActiveInstanceIds(profile), [profile]);

  const duplicateCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const inst of profile.collection) {
      map[inst.templateId] = (map[inst.templateId] || 0) + 1;
    }
    return map;
  }, [profile.collection]);

  const sortedClubs = useMemo(
    () => [...CLUBS].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    []
  );

  const getMetricValue = (inst: OwnedCardInstance | undefined, ovr: number): number => {
    if (!inst || sortBy === 'OVR') return ovr;
    const c = inst.careerStats ?? createEmptyCareerStats();
    switch (sortBy) {
      case 'PTS':
        return c.goals + c.assists;
      case 'GOALS':
        return c.goals;
      case 'SHOTS':
        return c.shots;
      case 'HITS':
        return c.hits;
      case 'BLOCKS':
        return c.blocks;
      case 'PIM':
        return c.pim;
      case 'FO':
        return c.faceoffsTaken > 0 ? (c.faceoffsWon / c.faceoffsTaken) * 100 : -1;
      case 'SV':
        return c.shotsAgainst > 0 ? (c.saves / c.shotsAgainst) * 100 : -1;
    }
  };

  const getMetricLabel = (inst: OwnedCardInstance): string => {
    const c = inst.careerStats ?? createEmptyCareerStats();
    switch (sortBy) {
      case 'PTS':
        return `${c.goals + c.assists} B (${c.goals}+${c.assists})`;
      case 'GOALS':
        return `${c.goals} G`;
      case 'SHOTS':
        return `${c.shots} S`;
      case 'HITS':
        return `${c.hits} HIT`;
      case 'BLOCKS':
        return `${c.blocks} BLK`;
      case 'PIM':
        return `${c.pim} TM`;
      case 'FO':
        return c.faceoffsTaken > 0
          ? `${Math.round((c.faceoffsWon / c.faceoffsTaken) * 100)}% buly`
          : '0 buly';
      case 'SV':
        return c.shotsAgainst > 0
          ? `${((c.saves / c.shotsAgainst) * 100).toFixed(1)}% SV`
          : '—';
      default:
        return '';
    }
  };

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (mode === 'OWNED') {
      return profile.collection
        .map((inst) => {
          const tpl = getPlayerById(inst.templateId);
          if (!tpl) return null;
          const eff = getEffectiveCardStats(tpl, inst);
          const seriesId = getCardSeriesFromOvr(eff.ovr, inst.isPro);
          return { template: tpl, instance: inst, ovr: eff.ovr, seriesId };
        })
        .filter(
          (
            x
          ): x is {
            template: PlayerTemplate;
            instance: OwnedCardInstance;
            ovr: number;
            seriesId: CardSeriesId;
          } => {
            if (!x) return false;
            if (posFilter !== 'ALL' && x.template.position !== posFilter) return false;
            if (seriesFilter !== 'ALL' && x.seriesId !== seriesFilter) return false;
            if (clubFilter !== 'ALL' && x.template.clubId !== clubFilter) return false;
            if (q && !x.template.fullName.toLowerCase().includes(q)) return false;
            return true;
          }
        )
        .sort(
          (a, b) =>
            getMetricValue(b.instance, b.ovr) - getMetricValue(a.instance, a.ovr) ||
            b.ovr - a.ovr
        );
    }

    return PLAYERS.map((tpl) => {
      const eff = getEffectiveCardStats(tpl);
      const seriesId = getCardSeriesFromOvr(eff.ovr, false);
      return { template: tpl, instance: undefined, ovr: eff.ovr, seriesId };
    })
      .filter((x) => {
        if (posFilter !== 'ALL' && x.template.position !== posFilter) return false;
        if (seriesFilter !== 'ALL' && x.seriesId !== seriesFilter) return false;
        if (clubFilter !== 'ALL' && x.template.clubId !== clubFilter) return false;
        if (q && !x.template.fullName.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.ovr - a.ovr);
  }, [mode, profile.collection, search, posFilter, seriesFilter, clubFilter, sortBy]);

  const uniqueOwnedCount = Object.keys(duplicateCounts).length;
  const displayedItems = useMemo(() => visibleItems.slice(0, 100), [visibleItems]);
  const inspectItems = useMemo<InspectableCardItem[]>(
    () =>
      displayedItems.map((item) => ({
        key: item.instance?.instanceId ?? item.template.id,
        template: item.template,
        instance: item.instance,
        contextLabel: mode === 'OWNED' ? 'Moje sbírka' : 'Katalog ligy',
      })),
    [displayedItems, mode]
  );
  const selectedItem =
    selectedIndex !== null && inspectItems[selectedIndex]
      ? inspectItems[selectedIndex]
      : null;

  return (
    <div className="px-4 py-3.5 space-y-3 pb-6">
      <div className="grid grid-cols-2 border-b border-[var(--border-color)]">
        <button
          onClick={() => {
            setMode('OWNED');
          }}
          className={`py-2.5 text-[12.5px] transition ${
            mode === 'OWNED'
              ? 't-text font-bold border-b-2 border-white'
              : 't-text-muted font-medium hover:t-text-sec'
          }`}
        >
          Moje sbírka ({profile.collection.length})
        </button>
        <button
          onClick={() => {
            setMode('CATALOG');
          }}
          className={`py-2.5 text-[12.5px] transition ${
            mode === 'CATALOG'
              ? 't-text font-bold border-b-2 border-white'
              : 't-text-muted font-medium hover:t-text-sec'
          }`}
        >
          Katalog ligy ({PLAYERS.length})
        </button>
      </div>

      <div className="flex items-center justify-between text-[11px] px-0.5 gap-2">
        <span className="t-text-muted truncate">
          Unikátních:{' '}
          <strong className="t-text font-mono-num">
            {uniqueOwnedCount}/{PLAYERS.length}
          </strong>{' '}
          · <strong className="t-accent-text font-mono-num">{visibleItems.length}</strong>
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {mode === 'OWNED' && (
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="t-input px-2 py-1 text-[10.5px] font-semibold"
            >
              <option value="OVR">OVR ▾</option>
              <option value="PTS">Body ▾</option>
              <option value="GOALS">Góly ▾</option>
              <option value="SHOTS">Střely ▾</option>
              <option value="HITS">Hity ▾</option>
              <option value="BLOCKS">Bloky ▾</option>
              <option value="PIM">Tresty (TM) ▾</option>
              <option value="FO">Buly % ▾</option>
              <option value="SV">Gólmani SV % ▾</option>
            </select>
          )}
          <div className="inline-flex items-center gap-0.5 p-0.5 t-segmented">
            <button
              onClick={() => {
                setColumns(2);
              }}
              className={`p-1 rounded-md transition ${columns === 2 ? 't-btn-primary' : 't-text-muted'}`}
              title="2 sloupce"
            >
              <Grid2X2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => {
                setColumns(3);
              }}
              className={`p-1 rounded-md transition ${columns === 3 ? 't-btn-primary' : 't-text-muted'}`}
              title="3 sloupce"
            >
              <Grid3X3 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_128px] gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 t-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Hledat jméno..."
            className="w-full t-input pl-8 pr-7 py-2 text-xs"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 t-text-muted"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={clubFilter}
          onChange={(e) => setClubFilter(e.target.value)}
          className="t-input px-2 py-2 text-xs font-medium truncate"
        >
          <option value="ALL">Všechny kluby</option>
          {sortedClubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {(
          [
            ['ALL', 'Vše'],
            ['F', 'Útočníci'],
            ['D', 'Obránci'],
            ['G', 'Brankáři'],
          ] as Array<[PosFilter, string]>
        ).map(([val, label]) => (
          <button
            key={val}
            onClick={() => {
              setPosFilter(val);
            }}
            className={`py-1.5 text-[11px] font-semibold ${
              posFilter === val ? 't-chip-active' : 't-chip'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => {
            setSeriesFilter('ALL');
          }}
          className={`px-2.5 py-1 text-[10.5px] font-semibold ${
            seriesFilter === 'ALL' ? 't-chip-active' : 't-chip'
          }`}
        >
          Všechny série
        </button>
        {CARD_SERIES_LIST.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setSeriesFilter(s.id);
            }}
            className={`px-2.5 py-1 text-[10.5px] font-semibold inline-flex items-center gap-1 ${
              seriesFilter === s.id ? 't-chip-active' : 't-chip'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: s.accentHex }} />
            {s.shortName}
          </button>
        ))}
      </div>

      {visibleItems.length === 0 ? (
        <div className="t-panel py-12 text-center px-4">
          <p className="font-heading text-sm font-bold t-text">Žádné karty neodpovídají filtru</p>
          <p className="text-xs t-text-muted mt-1">
            Zkus upravit hledání nebo přepnout na Katalog ligy.
          </p>
        </div>
      ) : (
        <div className={`grid gap-2.5 pt-1 ${columns === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {displayedItems.map((item, idx) => {
            const key = item.instance?.instanceId ?? item.template.id;
            const dup = duplicateCounts[item.template.id] ?? 0;
            const inLineup = item.instance ? activeIds.has(item.instance.instanceId) : false;
            const cond = item.instance?.condition;
            const isOut = cond && cond.status !== 'HEALTHY' && cond.gamesRemaining > 0;
            const metricText = item.instance && sortBy !== 'OVR' ? getMetricLabel(item.instance) : '';

            return (
              <div key={key} className="flex flex-col gap-1">
                <HockeyCard
                  template={item.template}
                  instance={item.instance}
                  size={columns === 2 ? 'grid' : 'slot'}
                  duplicateCount={mode === 'OWNED' ? dup : 0}
                  isInLineup={inLineup}
                  onClick={() => setSelectedIndex(idx)}
                />
                {(metricText || isOut) && (
                  <div className="flex items-center justify-between px-1 text-[9.5px] font-mono-num">
                    <span className="font-bold t-accent-text">{metricText}</span>
                    {isOut && (
                      <span className="text-rose-400 font-bold">
                        {cond.status === 'SUSPENDED'
                          ? `Stop ${cond.gamesRemaining}z`
                          : cond.status === 'SHAKEN'
                          ? 'Šrám'
                          : `Zraněn ${cond.gamesRemaining}z`}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {visibleItems.length > 100 && (
        <p className="text-center text-[11px] t-text-muted pt-1">
          Zobrazeno prvních 100 karet — zúž výběr podle klubu nebo série.
        </p>
      )}

      {selectedItem && selectedIndex !== null && (
        <CardDetailModal
          template={selectedItem.template}
          instance={selectedItem.instance}
          items={inspectItems}
          currentIndex={selectedIndex}
          onSelectIndex={setSelectedIndex}
          onClose={() => setSelectedIndex(null)}
        />
      )}
    </div>
  );
};
