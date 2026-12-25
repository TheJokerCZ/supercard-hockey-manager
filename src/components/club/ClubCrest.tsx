import React from 'react';
import { CrestArchetype } from '../../types/game';

import kodiaksLogo from '../../assets/logos/kodiaks.webp';
import bladesLogo from '../../assets/logos/blades.webp';
import motorsLogo from '../../assets/logos/motors.webp';
import pumasLogo from '../../assets/logos/pumas.webp';
import nationalsLogo from '../../assets/logos/nationals.webp';
import centurionsLogo from '../../assets/logos/centurions.webp';
import stormLogo from '../../assets/logos/storm.webp';
import oaksLogo from '../../assets/logos/oaks.webp';
import cyclonesLogo from '../../assets/logos/cyclones.webp';
import cannonsLogo from '../../assets/logos/cannons.webp';
import demonsLogo from '../../assets/logos/demons.webp';
import tidesLogo from '../../assets/logos/tides.webp';
import marshalsLogo from '../../assets/logos/marshals.webp';
import aviatorsLogo from '../../assets/logos/aviators.webp';
import emperorsLogo from '../../assets/logos/emperors.webp';
import federalsLogo from '../../assets/logos/federals.webp';
import ravensLogo from '../../assets/logos/ravens.webp';
import blizzardLogo from '../../assets/logos/blizzard.webp';
import cometsLogo from '../../assets/logos/comets.webp';
import frontierLogo from '../../assets/logos/frontier.webp';
import prowlersLogo from '../../assets/logos/prowlers.webp';
import rhythmLogo from '../../assets/logos/rhythm.webp';
import mastodonsLogo from '../../assets/logos/mastodons.webp';
import pilotsLogo from '../../assets/logos/pilots.webp';
import mallardsLogo from '../../assets/logos/mallards.webp';
import blazeLogo from '../../assets/logos/blaze.webp';
import drillersLogo from '../../assets/logos/drillers.webp';
import crownsLogo from '../../assets/logos/crowns.webp';
import makosLogo from '../../assets/logos/makos.webp';
import leviathansLogo from '../../assets/logos/leviathans.webp';
import orcasLogo from '../../assets/logos/orcas.webp';
import paladinsLogo from '../../assets/logos/paladins.webp';

export const CLUB_LOGO_MAP: Record<CrestArchetype, string> = {
  kodiaks: kodiaksLogo,
  blades: bladesLogo,
  motors: motorsLogo,
  pumas: pumasLogo,
  nationals: nationalsLogo,
  centurions: centurionsLogo,
  storm: stormLogo,
  oaks: oaksLogo,
  cyclones: cyclonesLogo,
  cannons: cannonsLogo,
  demons: demonsLogo,
  tides: tidesLogo,
  marshals: marshalsLogo,
  aviators: aviatorsLogo,
  emperors: emperorsLogo,
  federals: federalsLogo,
  ravens: ravensLogo,
  blizzard: blizzardLogo,
  comets: cometsLogo,
  frontier: frontierLogo,
  prowlers: prowlersLogo,
  rhythm: rhythmLogo,
  mastodons: mastodonsLogo,
  pilots: pilotsLogo,
  mallards: mallardsLogo,
  blaze: blazeLogo,
  drillers: drillersLogo,
  crowns: crownsLogo,
  makos: makosLogo,
  leviathans: leviathansLogo,
  orcas: orcasLogo,
  paladins: paladinsLogo,
};

export const ALL_CREST_OPTIONS: { id: CrestArchetype; label: string }[] = [
  { id: 'kodiaks', label: 'Kodiaks' },
  { id: 'blades', label: 'Blades' },
  { id: 'motors', label: 'Motors' },
  { id: 'pumas', label: 'Pumas' },
  { id: 'nationals', label: 'Nationals' },
  { id: 'centurions', label: 'Centurions' },
  { id: 'storm', label: 'Storm' },
  { id: 'oaks', label: 'Oaks' },
  { id: 'cyclones', label: 'Cyclones' },
  { id: 'cannons', label: 'Cannons' },
  { id: 'demons', label: 'Demons' },
  { id: 'tides', label: 'Tides' },
  { id: 'marshals', label: 'Marshals' },
  { id: 'aviators', label: 'Aviators' },
  { id: 'emperors', label: 'Emperors' },
  { id: 'federals', label: 'Federals' },
  { id: 'ravens', label: 'Ravens' },
  { id: 'blizzard', label: 'Blizzard' },
  { id: 'comets', label: 'Comets' },
  { id: 'frontier', label: 'Frontier' },
  { id: 'prowlers', label: 'Prowlers' },
  { id: 'rhythm', label: 'Rhythm' },
  { id: 'mastodons', label: 'Mastodons' },
  { id: 'pilots', label: 'Pilots' },
  { id: 'mallards', label: 'Mallards' },
  { id: 'blaze', label: 'Blaze' },
  { id: 'drillers', label: 'Drillers' },
  { id: 'crowns', label: 'Crowns' },
  { id: 'makos', label: 'Makos' },
  { id: 'leviathans', label: 'Leviathans' },
  { id: 'orcas', label: 'Orcas' },
  { id: 'paladins', label: 'Paladins' },
];

const LEGACY_CREST_MAP: Record<string, CrestArchetype> = {
  bear: 'kodiaks',
  blade: 'blades',
  turbine: 'motors',
  puma: 'pumas',
  fleur: 'nationals',
  shield: 'centurions',
  bolt: 'storm',
  husky: 'oaks',
  cyclone: 'cyclones',
  star: 'comets',
  flame: 'blaze',
  anchor: 'tides',
  crown: 'crowns',
  hammer: 'aviators',
  wing: 'pilots',
  falcon: 'ravens',
  mountain: 'blizzard',
  wolf: 'prowlers',
  note: 'rhythm',
  drop: 'drillers',
  fin: 'makos',
  trident: 'leviathans',
  wave: 'orcas',
};

export function resolveCrestArchetype(value?: string | null): CrestArchetype {
  if (!value) return 'kodiaks';
  const key = value.trim().toLowerCase();
  if (key in CLUB_LOGO_MAP) {
    return key as CrestArchetype;
  }
  return LEGACY_CREST_MAP[key] ?? 'kodiaks';
}

interface ClubCrestProps {
  crest: CrestArchetype | string;
  primaryColor?: string;
  secondaryColor?: string;
  size?: number;
  className?: string;
}

export const ClubCrest: React.FC<ClubCrestProps> = ({
  crest,
  size = 40,
  className = '',
}) => {
  const resolved = resolveCrestArchetype(crest);
  const src = CLUB_LOGO_MAP[resolved];

  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain select-none pointer-events-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${className}`}
      aria-hidden="true"
    />
  );
};
