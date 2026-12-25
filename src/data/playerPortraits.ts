/**
 * Registr vyříznutých (cutout) portrétů hráčů bez pozadí (.webp).
 * Každý nový soubor v `src/assets/portraits/<playerId>.webp` se automaticky
 * zaregistruje do celé hry (profil hráče, avatary, hlavička detailu karty).
 */
const portraitModules = import.meta.glob<string>('../assets/portraits/*.webp', {
  eager: true,
  import: 'default',
});

const PORTRAIT_BY_ID: Record<string, string> = {};

for (const [path, url] of Object.entries(portraitModules)) {
  const fileName = path.split('/').pop() ?? '';
  const playerId = fileName.replace(/\.webp$/i, '');
  if (playerId) {
    PORTRAIT_BY_ID[playerId] = url;
  }
}

export function getPlayerPortraitUrl(playerId: string): string | undefined {
  return PORTRAIT_BY_ID[playerId];
}

export function getPortraitCoverageStats(totalPlayers: number): {
  count: number;
  total: number;
  percent: number;
} {
  const count = Object.keys(PORTRAIT_BY_ID).length;
  return {
    count,
    total: totalPlayers,
    percent: totalPlayers > 0 ? Math.round((count / totalPlayers) * 100) : 0,
  };
}

export function getAllRegisteredPortraitIds(): string[] {
  return Object.keys(PORTRAIT_BY_ID);
}
