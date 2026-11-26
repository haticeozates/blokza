export type WeeklyChallengeMetric = 'scoreTotal' | 'linesCleared' | 'gamesPlayed';

export type LocalizedString = { tr: string; en: string };

export type WeeklyReward = {
  xp: number;
  rotate: number;
  trash: number;
};

export type WeeklyChallenge = {
  id: string;
  title: LocalizedString;
  description: LocalizedString;
  metric: WeeklyChallengeMetric;
  goal: number;
  reward: WeeklyReward;
  rewardLabel: LocalizedString;
};

export type WeeklyChallengeStats = {
  scoreTotal: number;
  linesCleared: number;
  gamesPlayed: number;
};

const WEEKLY_POOL: Array<Omit<WeeklyChallenge, 'id'>> = [
  {
    title: { tr: 'Haftalık Seri', en: 'Weekly Run' },
    description: { tr: 'Bu hafta toplam 25.000 skor topla.', en: 'Score 25,000 total points this week.' },
    metric: 'scoreTotal',
    goal: 25000,
    reward: { xp: 500, rotate: 2, trash: 2 },
    rewardLabel: { tr: '+500 XP, +2 döndür, +2 sil', en: '+500 XP, +2 rotate, +2 clear' },
  },
  {
    title: { tr: 'Tahta Kırıcı', en: 'Board Breaker' },
    description: { tr: 'Bu hafta 25 satır veya sütun patlat.', en: 'Clear 25 rows or columns this week.' },
    metric: 'linesCleared',
    goal: 25,
    reward: { xp: 500, rotate: 2, trash: 2 },
    rewardLabel: { tr: '+500 XP, +2 döndür, +2 sil', en: '+500 XP, +2 rotate, +2 clear' },
  },
  {
    title: { tr: 'Geri Dönüş', en: 'Comeback' },
    description: { tr: 'Bu hafta 8 oyun tamamla.', en: 'Finish 8 games this week.' },
    metric: 'gamesPlayed',
    goal: 8,
    reward: { xp: 500, rotate: 2, trash: 2 },
    rewardLabel: { tr: '+500 XP, +2 döndür, +2 sil', en: '+500 XP, +2 rotate, +2 clear' },
  },
];

const hashKey = (key: string): number => key.split('').reduce((total, char) => total + char.charCodeAt(0), 0);

export const getWeekKey = (date = new Date()): string => {
  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(date.getDate() + diffToMonday);
  const year = monday.getFullYear();
  const month = `${monday.getMonth() + 1}`.padStart(2, '0');
  const dayOfMonth = `${monday.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${dayOfMonth}`;
};

export const getWeeklyChallenge = (weekKey = getWeekKey()): WeeklyChallenge => {
  const challenge = WEEKLY_POOL[hashKey(weekKey) % WEEKLY_POOL.length];
  return {
    ...challenge,
    id: `weekly-${challenge.metric}-${weekKey}`,
  };
};

export const createEmptyWeeklyStats = (): WeeklyChallengeStats => ({
  scoreTotal: 0,
  linesCleared: 0,
  gamesPlayed: 0,
});

export const getWeeklyChallengeProgress = (challenge: WeeklyChallenge, stats: WeeklyChallengeStats) => {
  const current = Math.max(0, Math.floor(stats[challenge.metric] ?? 0));
  const percent = Math.min(100, Math.round((current / challenge.goal) * 100));
  return {
    current,
    percent,
    completed: current >= challenge.goal,
  };
};

export const deserializeWeeklyStats = (value: string | null): WeeklyChallengeStats => {
  if (!value) return createEmptyWeeklyStats();

  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object') return createEmptyWeeklyStats();

    return {
      scoreTotal: Math.max(0, Math.floor(Number(parsed.scoreTotal) || 0)),
      linesCleared: Math.max(0, Math.floor(Number(parsed.linesCleared) || 0)),
      gamesPlayed: Math.max(0, Math.floor(Number(parsed.gamesPlayed) || 0)),
    };
  } catch {
    return createEmptyWeeklyStats();
  }
};
