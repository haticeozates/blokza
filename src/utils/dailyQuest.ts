export type DailyQuestMetric = 'bestScore' | 'linesCleared' | 'blocksPlaced';

export type LocalizedString = { tr: string; en: string };

export type DailyQuest = {
  id: string;
  title: LocalizedString;
  description: LocalizedString;
  metric: DailyQuestMetric;
  goal: number;
  reward: string;
};

export type DailyQuestStats = {
  bestScore: number;
  linesCleared: number;
  blocksPlaced: number;
};

const QUEST_POOL: Array<Omit<DailyQuest, 'id'>> = [
  {
    title: { tr: 'Skor Avcısı', en: 'Score Hunter' },
    description: { tr: 'Bugün tek oyunda 750 skora ulaş.', en: 'Reach 750 score in a single game today.' },
    metric: 'bestScore',
    goal: 750,
    reward: '+250 XP',
  },
  {
    title: { tr: 'Temiz Tahta', en: 'Clean Board' },
    description: { tr: 'Bugün toplam 6 satır veya sütun patlat.', en: 'Clear a total of 6 lines today.' },
    metric: 'linesCleared',
    goal: 6,
    reward: '+250 XP',
  },
  {
    title: { tr: 'Blok Ustası', en: 'Block Master' },
    description: { tr: 'Bugün 35 blok yerleştir.', en: 'Place 35 blocks today.' },
    metric: 'blocksPlaced',
    goal: 35,
    reward: '+250 XP',
  },
];

export const getLocalDateKey = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const hashDateKey = (dateKey: string): number => {
  return dateKey.split('').reduce((total, char) => total + char.charCodeAt(0), 0);
};

export const getDailyQuest = (dateKey = getLocalDateKey()): DailyQuest => {
  const quest = QUEST_POOL[hashDateKey(dateKey) % QUEST_POOL.length];
  return {
    ...quest,
    id: `daily-${quest.metric.replace(/[A-Z]/g, match => `-${match.toLowerCase()}`)}-${dateKey}`,
  };
};

export const getDailyQuestProgress = (quest: DailyQuest, stats: DailyQuestStats) => {
  const current = stats[quest.metric] ?? 0;
  const percent = Math.min(100, Math.round((current / quest.goal) * 100));
  return {
    current,
    percent,
    completed: current >= quest.goal,
  };
};

export const createEmptyDailyStats = (): DailyQuestStats => ({
  bestScore: 0,
  linesCleared: 0,
  blocksPlaced: 0,
});
