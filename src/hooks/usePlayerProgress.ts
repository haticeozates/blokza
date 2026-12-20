import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  readDailyBestScore,
  readDailyHistory,
  saveDailyBestScore,
} from '../utils/dailyChallenge';
import {
  evaluateAchievements,
  syncUnlockedAchievements,
} from '../utils/achievements';
import {
  deserializeDailyStats,
  getDailyQuest,
  getDailyQuestProgress,
  type DailyQuestStats,
} from '../utils/dailyQuest';
import {
  isStreakFreezeReady,
  readDailyStreak,
  recordDailyPlay,
  type DailyStreakState,
} from '../utils/dailyStreak';
import type { CloudUserProgress } from '../utils/firebase';
import { t, type Language } from '../utils/i18n';
import { markPuzzleCompleted, readCompletedPuzzleIds } from '../utils/miniPuzzles';
import { shouldShowTutorialNudge } from '../utils/onboarding';
import { getOrCreatePlayerName, PLAYER_NAME_STORAGE_KEY } from '../utils/playerIdentity';
import {
  readPlayerStats,
  recordLineStats,
  recordRunStats,
  type PlayerLifetimeStats,
} from '../utils/playerStats';
import { computeLevelInfo, getNextReward } from '../utils/rewards';
import {
  clearActiveGame,
  loadActiveGame,
  saveActiveGame,
  type SavedGameState,
} from '../utils/savedGame';
import { sounds } from '../utils/sounds';
import { safeStorage } from '../utils/storage';
import { getInitialTheme, type Theme } from '../utils/theme';
import {
  readBlockStyle,
  readSymbolMode,
  saveBlockStyle,
  saveSymbolMode,
  type BlockStyle,
} from '../utils/visualPrefs';
import {
  deserializeWeeklyStats,
  getWeeklyChallenge,
  getWeeklyChallengeProgress,
  type WeeklyChallengeStats,
} from '../utils/weeklyChallenge';

const resolveInitialLang = (): Language => {
  const saved = safeStorage.getItem('bb_lang');
  if (saved === 'tr' || saved === 'en') return saved;
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('tr')
    ? 'tr'
    : 'en';
};

/** Options supplied to `usePlayerProgress`. */
export interface UsePlayerProgressOptions {
  /** Reactive local day key (`YYYY-MM-DD`). */
  todayKey: string;
  /** Reactive local Monday week key (`YYYY-MM-DD`). */
  weekKey: string;
  /** Floating toast callback for level-up / quest / daily streak feedback. */
  onToast: (message: string) => void;
  /** Screen-reader announcement callback. */
  onAnnounce: (message: string) => void;
}

/**
 * Owns persisted player identity, preferences (theme, locale, audio/music/volume,
 * haptics), power-up inventory, XP/leveling, daily/weekly quests, daily streaks,
 * daily board best score, lifetime stats, and resumable game state.
 */
export function usePlayerProgress({
  todayKey,
  weekKey,
  onToast,
  onAnnounce,
}: UsePlayerProgressOptions) {
  const [highScore, setHighScore] = useState(() =>
    safeStorage.getInt('blockBlastHighScore', 0, 0, 999_999),
  );
  const [rotateUses, setRotateUses] = useState(() => safeStorage.getInt('bb_rotate_uses', 3, 0, 999));
  const [trashUses, setTrashUses] = useState(() => safeStorage.getInt('bb_trash_uses', 3, 0, 999));
  const [blocksPlaced, setBlocksPlaced] = useState(() =>
    safeStorage.getInt('bb_blocks', 0, 0, 5_000_000),
  );
  const [xp, setXp] = useState(() => safeStorage.getInt('bb_xp', 0, 0, 10_000_000));
  const [playerName, setPlayerName] = useState(() => getOrCreatePlayerName(safeStorage));

  const [theme, setTheme] = useState<Theme>(() => getInitialTheme(safeStorage.getItem('bb_theme')));
  const [lang, setLang] = useState<Language>(resolveInitialLang);
  const [isSoundEnabled, setIsSoundEnabled] = useState(
    () => safeStorage.getItem('bb_sound') !== 'false',
  );
  const [isMusicEnabled, setIsMusicEnabledState] = useState(() => sounds.musicEnabled);
  const [soundVolume, setSoundVolume] = useState(() => sounds.volume);
  const [isHapticsEnabled, setIsHapticsEnabled] = useState(
    () => safeStorage.getItem('bb_haptics') !== 'false',
  );
  const [blockStyle, setBlockStyle] = useState<BlockStyle>(() => readBlockStyle(safeStorage));
  const [symbolMode, setSymbolMode] = useState<boolean>(() => readSymbolMode(safeStorage));
  const [completedPuzzleIds, setCompletedPuzzleIds] = useState<number[]>(() =>
    readCompletedPuzzleIds(safeStorage),
  );
  const [tutorialSeen, setTutorialSeen] = useState(
    () => safeStorage.getItem('bb_tutorial_seen') === 'true',
  );
  const [gamesStarted, setGamesStarted] = useState(() =>
    safeStorage.getInt('bb_games_started', 0, 0, 1_000_000),
  );

  const [dailyStreak, setDailyStreak] = useState<DailyStreakState>(() =>
    readDailyStreak(safeStorage),
  );
  const [dailyBestScore, setDailyBestScore] = useState<number>(() =>
    readDailyBestScore(todayKey, safeStorage),
  );
  const [blitzBestScore, setBlitzBestScore] = useState<number>(() =>
    safeStorage.getInt('bb_blitz_best_v1', 0, 0, 999_999),
  );
  const [playerStats, setPlayerStats] = useState<PlayerLifetimeStats>(() =>
    readPlayerStats(safeStorage),
  );
  const [savedGame, setSavedGame] = useState<SavedGameState | null>(() =>
    loadActiveGame(safeStorage),
  );

  const dailyQuest = useMemo(() => getDailyQuest(todayKey), [todayKey]);
  const weeklyChallenge = useMemo(() => getWeeklyChallenge(weekKey), [weekKey]);

  const [dailyStats, setDailyStats] = useState<DailyQuestStats>(() =>
    deserializeDailyStats(safeStorage.getItem(`bb_daily_stats_${todayKey}`)),
  );
  const [dailyRewardClaimed, setDailyRewardClaimed] = useState(
    () => safeStorage.getItem(`bb_daily_claimed_${dailyQuest.id}`) === 'true',
  );
  const [weeklyStats, setWeeklyStats] = useState<WeeklyChallengeStats>(() =>
    deserializeWeeklyStats(safeStorage.getItem(`bb_weekly_stats_${weekKey}`)),
  );
  const [weeklyRewardClaimed, setWeeklyRewardClaimed] = useState(
    () => safeStorage.getItem(`bb_weekly_claimed_${weeklyChallenge.id}`) === 'true',
  );

  const levelInfo = useMemo(() => computeLevelInfo(xp, lang), [xp, lang]);
  const nextReward = useMemo(() => getNextReward(blocksPlaced), [blocksPlaced]);
  const dailyProgress = useMemo(
    () => getDailyQuestProgress(dailyQuest, dailyStats),
    [dailyQuest, dailyStats],
  );
  const weeklyProgress = useMemo(
    () => getWeeklyChallengeProgress(weeklyChallenge, weeklyStats),
    [weeklyChallenge, weeklyStats],
  );
  const showFirstRunNudge = shouldShowTutorialNudge({ tutorialSeen, gamesStarted });

  const dailyHistory = useMemo(
    () =>
      readDailyHistory(todayKey, 7, safeStorage, dailyStreak.recentDates ?? []).map((entry) =>
        entry.isToday
          ? {
              ...entry,
              score: Math.max(entry.score, dailyBestScore),
              played: entry.played || dailyBestScore > 0,
            }
          : entry,
      ),
    [todayKey, dailyBestScore, dailyStreak.recentDates],
  );
  const streakFreezeReady = useMemo(
    () => isStreakFreezeReady(dailyStreak, todayKey),
    [dailyStreak, todayKey],
  );

  const achievementInput = useMemo(
    () => ({
      gamesPlayed: playerStats.gamesPlayed,
      totalLinesCleared: playerStats.totalLinesCleared,
      bestCombo: playerStats.bestCombo,
      allClears: playerStats.allClears,
      highScore,
      bestStreak: dailyStreak.bestStreak,
      dailyBestScore,
      blocksPlaced,
    }),
    [
      blocksPlaced,
      dailyBestScore,
      dailyStreak.bestStreak,
      highScore,
      playerStats.allClears,
      playerStats.bestCombo,
      playerStats.gamesPlayed,
      playerStats.totalLinesCleared,
    ],
  );

  const achievements = useMemo(
    () => evaluateAchievements(achievementInput),
    [achievementInput],
  );

  useEffect(() => {
    const { newlyUnlocked } = syncUnlockedAchievements(achievementInput, safeStorage);
    if (newlyUnlocked.length === 0) return;
    const prefix = t[lang].achievementUnlockedToast;
    newlyUnlocked.forEach((badge) => {
      const toast = `${prefix}: ${t[lang][badge.titleKey]}`;
      onToast(toast);
      onAnnounce(toast);
    });
    sounds.playCombo(2);
  }, [achievementInput, lang, onAnnounce, onToast]);

  useEffect(() => {
    setDailyStats(deserializeDailyStats(safeStorage.getItem(`bb_daily_stats_${todayKey}`)));
    setDailyRewardClaimed(safeStorage.getItem(`bb_daily_claimed_${dailyQuest.id}`) === 'true');
    setDailyStreak(readDailyStreak(safeStorage));
    setDailyBestScore(readDailyBestScore(todayKey, safeStorage));
    const currentSaved = loadActiveGame(safeStorage);
    if (currentSaved?.mode === 'daily' && currentSaved.dateKey !== todayKey) {
      clearActiveGame(safeStorage);
      setSavedGame(null);
    } else {
      setSavedGame(currentSaved);
    }

    const lastDate = safeStorage.getItem('bb_last_powerup_date');
    if (lastDate !== todayKey) {
      safeStorage.setItem('bb_last_powerup_date', todayKey);
      if (lastDate !== null) {
        setRotateUses((prev) => prev + 3);
        setTrashUses((prev) => prev + 3);
      }
    }
  }, [todayKey, dailyQuest.id]);

  useEffect(() => {
    setWeeklyStats(deserializeWeeklyStats(safeStorage.getItem(`bb_weekly_stats_${weekKey}`)));
    setWeeklyRewardClaimed(
      safeStorage.getItem(`bb_weekly_claimed_${weeklyChallenge.id}`) === 'true',
    );
  }, [weekKey, weeklyChallenge.id]);

  useEffect(() => {
    document.documentElement.lang = lang;
    safeStorage.setItem('bb_lang', lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    safeStorage.setItem('bb_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-block-style', blockStyle);
    saveBlockStyle(blockStyle, safeStorage);
  }, [blockStyle]);

  useEffect(() => {
    document.documentElement.setAttribute('data-symbol-mode', String(symbolMode));
    saveSymbolMode(symbolMode, safeStorage);
  }, [symbolMode]);

  useEffect(() => {
    sounds.enabled = isSoundEnabled;
    sounds.musicEnabled = isMusicEnabled;
    safeStorage.setItem('bb_sound', String(isSoundEnabled));
    safeStorage.setItem('bb_haptics', String(isHapticsEnabled));
    safeStorage.setItem('bb_rotate_uses', String(rotateUses));
    safeStorage.setItem('bb_trash_uses', String(trashUses));
  }, [isSoundEnabled, isMusicEnabled, isHapticsEnabled, rotateUses, trashUses]);

  useEffect(() => {
    const lastRewarded = safeStorage.getInt('bb_last_rewarded_level', 1, 1, 9999);
    if (levelInfo.level > lastRewarded) {
      safeStorage.setItem('bb_last_rewarded_level', String(levelInfo.level));
      if (xp > 0) {
        setRotateUses((prev) => prev + 2);
        setTrashUses((prev) => prev + 2);
        const toast = t[lang].levelUpToast;
        onToast(toast);
        onAnnounce(toast);
        sounds.playCombo(2);
      }
    }
  }, [lang, levelInfo.level, onAnnounce, onToast, xp]);

  const addXp = useCallback((delta: number) => {
    setXp((prev) => {
      const next = prev + delta;
      safeStorage.setItem('bb_xp', String(next));
      return next;
    });
  }, []);

  const incrementBlocksPlaced = useCallback((): number => {
    const next = blocksPlaced + 1;
    setBlocksPlaced(next);
    safeStorage.setItem('bb_blocks', String(next));
    return next;
  }, [blocksPlaced]);

  const recordHighScore = useCallback(
    (candidateScore: number) => {
      if (candidateScore > highScore) {
        setHighScore(candidateScore);
        safeStorage.setItem('blockBlastHighScore', String(candidateScore));
      }
    },
    [highScore],
  );

  const recordGameDay = useCallback(() => {
    const result = recordDailyPlay(todayKey, safeStorage);
    setDailyStreak(result.state);
    if (result.freezeSavedStreak) {
      const freezeToast = t[lang].streakFreezeSavedToast;
      onToast(freezeToast);
      onAnnounce(freezeToast);
    }
    if (result.bonusAwarded) {
      setRotateUses((prev) => prev + 1);
      setTrashUses((prev) => prev + 1);
      if (!result.freezeSavedStreak) {
        const toast = t[lang].dailyWelcomeBonus;
        onToast(toast);
        onAnnounce(toast);
      }
      sounds.playCombo(2);
    }
    return result;
  }, [lang, onAnnounce, onToast, todayKey]);

  const markPuzzleDone = useCallback((id: number) => {
    const next = markPuzzleCompleted(id, safeStorage);
    setCompletedPuzzleIds(next);
    return next;
  }, []);

  const recordDailyScore = useCallback(
    (candidateScore: number) => {
      const nextBest = saveDailyBestScore(todayKey, candidateScore, safeStorage);
      setDailyBestScore(nextBest);
      return nextBest;
    },
    [todayKey],
  );

  const recordBlitzScore = useCallback(
    (candidateScore: number) => {
      const safe = Number.isFinite(candidateScore)
        ? Math.min(999_999, Math.max(0, Math.floor(candidateScore)))
        : 0;
      setBlitzBestScore((prev) => {
        if (safe <= prev) return prev;
        safeStorage.setItem('bb_blitz_best_v1', String(safe));
        return safe;
      });
    },
    [],
  );

  const recordLinesCleared = useCallback(
    (lines: number, combo: number, isAllClear: boolean) => {
      const next = recordLineStats(lines, combo, isAllClear, safeStorage);
      setPlayerStats(next);
      return next;
    },
    [],
  );

  const recordCompletedRun = useCallback((score: number) => {
    const next = recordRunStats({ score }, safeStorage);
    setPlayerStats(next);
    return next;
  }, []);

  const persistActiveGame = useCallback((state: SavedGameState) => {
    if (saveActiveGame(state, safeStorage)) {
      setSavedGame(state);
    }
  }, []);

  const discardActiveGame = useCallback(() => {
    clearActiveGame(safeStorage);
    setSavedGame(null);
  }, []);

  const updateDailyStats = useCallback(
    (updater: (stats: DailyQuestStats) => DailyQuestStats) => {
      setDailyStats((prev) => {
        const next = updater(prev);
        safeStorage.setItem(`bb_daily_stats_${todayKey}`, JSON.stringify(next));
        return next;
      });
    },
    [todayKey],
  );

  const updateWeeklyStats = useCallback(
    (updater: (stats: WeeklyChallengeStats) => WeeklyChallengeStats) => {
      setWeeklyStats((prev) => {
        const next = updater(prev);
        safeStorage.setItem(`bb_weekly_stats_${weekKey}`, JSON.stringify(next));
        return next;
      });
    },
    [weekKey],
  );

  const claimDailyReward = useCallback(() => {
    if (!dailyProgress.completed || dailyRewardClaimed) return;
    addXp(250);
    setDailyRewardClaimed(true);
    safeStorage.setItem(`bb_daily_claimed_${dailyQuest.id}`, 'true');
    onToast('+250 XP');
    onAnnounce('+250 XP');
    sounds.playCombo(1);
  }, [addXp, dailyProgress.completed, dailyQuest.id, dailyRewardClaimed, onAnnounce, onToast]);

  const claimWeeklyReward = useCallback(() => {
    if (!weeklyProgress.completed || weeklyRewardClaimed) return;
    const { reward } = weeklyChallenge;
    addXp(reward.xp);
    setRotateUses((prev) => prev + reward.rotate);
    setTrashUses((prev) => prev + reward.trash);
    setWeeklyRewardClaimed(true);
    safeStorage.setItem(`bb_weekly_claimed_${weeklyChallenge.id}`, 'true');
    const toast = t[lang].weeklyRewardToast;
    onToast(toast);
    onAnnounce(toast);
    sounds.playCombo(2);
  }, [addXp, lang, onAnnounce, onToast, weeklyChallenge, weeklyProgress.completed, weeklyRewardClaimed]);

  const applyCloudProgress = useCallback((reconciled: CloudUserProgress) => {
    setXp(reconciled.xp);
    safeStorage.setItem('bb_xp', String(reconciled.xp));
    setBlocksPlaced(reconciled.blocksPlaced);
    safeStorage.setItem('bb_blocks', String(reconciled.blocksPlaced));
    if (reconciled.name) {
      setPlayerName(reconciled.name);
      safeStorage.setItem(PLAYER_NAME_STORAGE_KEY, reconciled.name);
    }
  }, []);

  const savePlayerName = useCallback((validatedName: string) => {
    safeStorage.setItem(PLAYER_NAME_STORAGE_KEY, validatedName);
    setPlayerName(validatedName);
  }, []);

  const setVolume = useCallback((nextVolume: number) => {
    sounds.volume = nextVolume;
    setSoundVolume(sounds.volume);
  }, []);

  const toggleMusic = useCallback(() => {
    setIsMusicEnabledState((prev) => {
      const next = !prev;
      sounds.musicEnabled = next;
      return next;
    });
  }, []);

  const recordGameStart = useCallback(() => {
    setGamesStarted((prev) => {
      const next = prev + 1;
      safeStorage.setItem('bb_games_started', String(next));
      return next;
    });
  }, []);

  const markTutorialSeen = useCallback(() => {
    setTutorialSeen(true);
    safeStorage.setItem('bb_tutorial_seen', 'true');
  }, []);

  return {
    highScore,
    rotateUses,
    setRotateUses,
    trashUses,
    setTrashUses,
    blocksPlaced,
    xp,
    playerName,
    setPlayerName,
    theme,
    setTheme,
    lang,
    setLang,
    isSoundEnabled,
    setIsSoundEnabled,
    isMusicEnabled,
    toggleMusic,
    soundVolume,
    setVolume,
    isHapticsEnabled,
    setIsHapticsEnabled,
    blockStyle,
    setBlockStyle,
    symbolMode,
    setSymbolMode,
    completedPuzzleIds,
    markPuzzleDone,
    dailyStreak,
    dailyHistory,
    streakFreezeReady,
    dailyBestScore,
    blitzBestScore,
    achievements,
    playerStats,
    savedGame,
    dailyQuest,
    dailyProgress,
    dailyRewardClaimed,
    weeklyChallenge,
    weeklyProgress,
    weeklyRewardClaimed,
    levelInfo,
    nextReward,
    showFirstRunNudge,
    addXp,
    incrementBlocksPlaced,
    recordHighScore,
    recordGameDay,
    recordDailyScore,
    recordBlitzScore,
    recordLinesCleared,
    recordCompletedRun,
    persistActiveGame,
    discardActiveGame,
    updateDailyStats,
    updateWeeklyStats,
    claimDailyReward,
    claimWeeklyReward,
    applyCloudProgress,
    savePlayerName,
    recordGameStart,
    markTutorialSeen,
  };
}
