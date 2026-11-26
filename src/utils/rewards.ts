export type PlayerBadge = 'silver-star' | 'gold-crown';

export type NextReward = {
  target: number;
  current: number;
  remaining: number;
  percent: number;
  label: {
    tr: string;
    en: string;
  };
} | null;

export const getPlayerBadge = (blocksPlaced: number): PlayerBadge | null => {
  if (blocksPlaced >= 2000) return 'gold-crown';
  if (blocksPlaced >= 500) return 'silver-star';
  return null;
};

export const getPlayerBadgeLabel = (badge: PlayerBadge, lang: 'tr' | 'en') => {
  if (badge === 'gold-crown') return lang === 'tr' ? 'Altın Taç' : 'Gold Crown';
  return lang === 'tr' ? 'Gümüş Yıldız' : 'Silver Star';
};

export const getNextReward = (blocksPlaced: number): NextReward => {
  const current = Math.max(0, Math.floor(blocksPlaced));
  const target = current < 500 ? 500 : current < 2000 ? 2000 : null;
  if (!target) return null;

  return {
    target,
    current,
    remaining: target - current,
    percent: Math.min(100, Math.round((current / target) * 100)),
    label: target === 500
      ? { tr: 'Gümüş Yıldız', en: 'Silver Star' }
      : { tr: 'Altın Taç', en: 'Gold Crown' },
  };
};
