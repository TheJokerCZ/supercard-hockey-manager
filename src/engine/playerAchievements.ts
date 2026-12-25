import { OwnedCardInstance, PlayerCareerStats, PlayerTemplate } from '../types/game';

export type AchievementTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'LEGEND';
export type AchievementCategory = 'SCORING' | 'PHYSICAL' | 'GOALIE' | 'CAREER';

export interface PlayerAchievement {
  id: string;
  title: string;
  description: string;
  tier: AchievementTier;
  category: AchievementCategory;
  current: number;
  target: number;
  progressPct: number;
  unlocked: boolean;
}

function makeMilestone(
  id: string,
  title: string,
  description: string,
  tier: AchievementTier,
  category: AchievementCategory,
  current: number,
  target: number
): PlayerAchievement {
  const safeCurrent = Math.max(0, Math.floor(current));
  const safeTarget = Math.max(1, target);
  const unlocked = safeCurrent >= safeTarget;
  const progressPct = Math.min(100, Math.round((safeCurrent / safeTarget) * 100));
  return {
    id,
    title,
    description,
    tier,
    category,
    current: safeCurrent,
    target: safeTarget,
    progressPct,
    unlocked,
  };
}

export function evaluatePlayerAchievements(
  template: PlayerTemplate,
  career: PlayerCareerStats,
  instance?: OwnedCardInstance
): PlayerAchievement[] {
  const isPro = instance?.isPro ? 1 : 0;

  if (template.position === 'G') {
    return [
      makeMilestone('g-debut', 'Debut v brance', 'Odchytat první zápas za klub.', 'BRONZE', 'CAREER', career.gamesPlayed, 1),
      makeMilestone('g-win-1', 'První výhra', 'Vychytat první vítězství v kariéře.', 'BRONZE', 'GOALIE', career.wins, 1),
      makeMilestone('g-sv-50', 'Padesátka zákroků', 'Nasbírat 50 úspěšných zákroků.', 'SILVER', 'GOALIE', career.saves, 50),
      makeMilestone('g-so-1', 'Čisté konto', 'Udržet první nulu v zápase.', 'SILVER', 'GOALIE', career.shutouts, 1),
      makeMilestone('g-win-10', 'Vítězná opora', 'Dovedl tým k 10 výhrám.', 'GOLD', 'GOALIE', career.wins, 10),
      makeMilestone('g-sv-150', 'Opora týmu', 'Dosáhnout 150 úspěšných zákroků.', 'GOLD', 'GOALIE', career.saves, 150),
      makeMilestone('g-so-3', 'Neprůstřelná zeď', 'Vychytat 3 čistá konta.', 'GOLD', 'GOALIE', career.shutouts, 3),
      makeMilestone('g-shootout', 'Král nájezdů', 'Chytit 3 samostatné nájezdy.', 'SILVER', 'GOALIE', career.shootoutSaves, 3),
      makeMilestone('g-stars', 'Hvězda večera', 'Být 3× vyhlášen hvězdou zápasu.', 'GOLD', 'CAREER', career.starsCount, 3),
      makeMilestone('g-pro', 'Elitní PRO status', 'Vylepšit kartu hráče na úroveň PRO.', 'LEGEND', 'CAREER', isPro, 1),
    ];
  }

  const points = career.goals + career.assists;
  return [
    makeMilestone('s-debut', 'Debut v PIL', 'Odehrát první zápas za klub.', 'BRONZE', 'CAREER', career.gamesPlayed, 1),
    makeMilestone('s-gp-15', 'Železný muž', 'Odehrát 15 zápasů za klub.', 'SILVER', 'CAREER', career.gamesPlayed, 15),
    makeMilestone('s-gp-40', 'Klubová legenda', 'Odehrát 40 zápasů za klub.', 'GOLD', 'CAREER', career.gamesPlayed, 40),
    makeMilestone('s-g-1', 'První gól', 'Vstřelit svůj premiérový gól.', 'BRONZE', 'SCORING', career.goals, 1),
    makeMilestone('s-g-10', 'Kanonýr', 'Nasázet 10 kariérních gólů.', 'SILVER', 'SCORING', career.goals, 10),
    makeMilestone('s-g-25', 'Gólostroj', 'Překonat metu 25 gólů.', 'LEGEND', 'SCORING', career.goals, 25),
    makeMilestone('s-a-10', 'Tvůrce hry', 'Připsat si 10 asistencí.', 'SILVER', 'SCORING', career.assists, 10),
    makeMilestone('s-pts-20', 'Bodová mašina', 'Nasbírat 20 kanadských bodů (G+A).', 'GOLD', 'SCORING', points, 20),
    makeMilestone('s-gwg-2', 'Rozhodující střelec', 'Vstřelit 2 vítězné góly (GWG).', 'GOLD', 'SCORING', career.gwGoals, 2),
    makeMilestone('s-ppg-3', 'Přesilovkový kat', 'Skórovat 3× v přesilovce (PPG).', 'SILVER', 'SCORING', career.ppGoals, 3),
    makeMilestone('s-hit-15', 'Tvrdý hráč', 'Rozdat 15 bodyčeků (HIT).', 'BRONZE', 'PHYSICAL', career.hits, 15),
    makeMilestone('s-blk-12', 'Obětavý blokař', 'Zablokovat 12 střel soupeře (BLK).', 'SILVER', 'PHYSICAL', career.blocks, 12),
    makeMilestone('s-fo-25', 'Král buly', 'Vyhrát 25 vhazování.', 'SILVER', 'PHYSICAL', career.faceoffsWon, 25),
    makeMilestone('s-stars', 'Hvězda večera', 'Být 3× vyhlášen hvězdou zápasu.', 'GOLD', 'CAREER', career.starsCount, 3),
    makeMilestone('s-pro', 'Elitní PRO status', 'Vylepšit kartu hráče na úroveň PRO.', 'LEGEND', 'CAREER', isPro, 1),
  ];
}
