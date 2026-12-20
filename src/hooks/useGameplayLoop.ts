import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FloatingTextItem } from '../components/GameBoard';
import type { ChallengeTarget } from '../components/GameOverModal';
import { getDailyChallengeSeed } from '../utils/dailyChallenge';
import {
  GRID_SIZE,
  buildTutorialState,
  canPlaceShape,
  checkGameOver,
  clearFullLines,
  createEmptyGrid,
  findBestMove,
  getRandomShape,
  getRandomShapes,
  isBoardEmpty,
  isTutorialDropValid,
  placeShape,
  rotateShape,
  type Grid,
  type Shape,
} from '../utils/gameLogic';
import { t } from '../utils/i18n';
import { saveLocalLeaderboardEntry } from '../utils/localLeaderboard';
import {
  cloneMiniPuzzleGrid,
  getMiniPuzzleById,
  type MiniPuzzle,
} from '../utils/miniPuzzles';
import { getOrCreatePlayerName } from '../utils/playerIdentity';
import { applyReviveClear, getReviveClearCells } from '../utils/revive';
import type { GameMode } from '../utils/savedGame';
import { setSeed } from '../utils/seededRandom';
import { sounds } from '../utils/sounds';
import { safeStorage } from '../utils/storage';
import type { GameTimersApi } from './useGameTimers';
import type { usePlayerProgress } from './usePlayerProgress';

/** Playable modes supported by `useGameplayLoop` (Blitz & Puzzle runs never overwrite saved games). */
export type PlayMode = GameMode | 'blitz' | 'puzzle';

/** Visual multi-line / All-Clear celebration banner categories. */
export type CelebrationBannerType = 'double' | 'triple' | 'mega' | 'allclear';

/** Resolution status of an active Mini Puzzle run. */
export type PuzzleStatus = 'playing' | 'won' | 'lost' | null;

/** Single-step undo snapshot captured immediately prior to a valid piece placement. */
interface UndoSnapshot {
  grid: Grid;
  shapes: (Shape | null)[];
  score: number;
  comboStreak: number;
  runLinesCleared: number;
  runBestCombo: number;
}

/** Active smart-hint highlight state targeting one tray piece and its target cells. */
export interface HintHighlight {
  /** Zero-based index of the recommended piece in the tray. */
  pieceIndex: number;
  /** Set of `"row-col"` cell keys where the piece should be dropped. */
  cells: Set<string>;
}

/** Player progress controller type returned by `usePlayerProgress`. */
export type PlayerProgressApi = ReturnType<typeof usePlayerProgress>;

/** Options supplied to `useGameplayLoop`. */
export interface UseGameplayLoopOptions {
  /** Reactive local calendar date key (`YYYY-MM-DD`). */
  todayKey: string;
  /** Refreshes local date/week keys on run start/resume. */
  refreshDateKeys: () => void;
  /** Managed timer & RAF helper with automatic unmount cleanup. */
  timers: GameTimersApi;
  /** Persisted player progress and preference controller. */
  progress: PlayerProgressApi;
  /** Screen-reader live region announcer. */
  announce: (message: string) => void;
  /** Resets active pointer/keyboard drag interaction. */
  resetDragInteraction: () => void;
  /** Floating toast callback shared with `usePlayerProgress`. */
  addFloatingText: (text: string) => void;
  /** Optional pause signal (e.g., modal open) halting the Blitz countdown timer. */
  isPaused?: boolean;
}

const INITIAL_HINTS_PER_GAME = 3;
const INITIAL_UNDOS_PER_GAME = 2;
const ALL_CLEAR_BONUS = 1000;
const BLITZ_INITIAL_SECONDS = 60;
const BLITZ_LINE_BONUS_SECONDS = 3;
const BLITZ_MAX_SECONDS = 99;
const BLITZ_REVIVE_BONUS_SECONDS = 15;

/**
 * Parses and validates optional `?challenge=<seed>&score=<score>` URL parameters.
 *
 * @returns Validated challenge target (or `null`), active seed, and invalid-param flag.
 */
export const parseInitialChallenge = (): {
  target: ChallengeTarget | null;
  seed: number;
  invalid: boolean;
} => {
  const params = new URLSearchParams(window.location.search);
  const rawSeed = params.get('challenge');
  const rawScore = params.get('score');
  if (rawSeed === null && rawScore === null) {
    return { target: null, seed: Date.now(), invalid: false };
  }
  const parsedSeed = Number.parseInt(rawSeed ?? '', 10);
  const parsedScore = Number.parseInt(rawScore ?? '', 10);
  if (
    Number.isFinite(parsedSeed) &&
    parsedSeed > 0 &&
    Number.isFinite(parsedScore) &&
    parsedScore >= 0 &&
    parsedScore <= 999_999
  ) {
    return { target: { seed: parsedSeed, score: parsedScore }, seed: parsedSeed, invalid: false };
  }
  return { target: null, seed: Date.now(), invalid: true };
};

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const fireCelebrationConfetti = (particleCount: number, spread = 75): void => {
  if (prefersReducedMotion()) return;
  void import('canvas-confetti').then(({ default: fireConfetti }) => {
    fireConfetti({
      particleCount,
      spread,
      origin: { y: 0.55 },
      ticks: 110,
      colors: ['#66f2d5', '#ffd166', '#ff7a88', '#9d7bff'],
    });
  });
};

/**
 * Owns core Blokza gameplay state and orchestration: board & piece lifecycle,
 * scoring, combos, All-Clear bonuses, mid-run new-record celebrations, Smart Hint,
 * auto-save & resume, Daily Board seeding, interactive tutorial steps, revive/power-up
 * countdowns, and game-over resolution.
 *
 * @param options - Dependencies injected by `App`.
 * @returns Reactive gameplay state and action handlers.
 */
export function useGameplayLoop({
  todayKey,
  refreshDateKeys,
  timers,
  progress,
  announce,
  resetDragInteraction,
  addFloatingText,
  isPaused = false,
}: UseGameplayLoopOptions) {
  const initialSeedInfo = useMemo(() => parseInitialChallenge(), []);
  const [challengeTarget] = useState<ChallengeTarget | null>(() => initialSeedInfo.target);
  const [mySeed, setMySeed] = useState<number>(() => initialSeedInfo.seed);
  const [gameMode, setGameMode] = useState<PlayMode>('classic');

  const [grid, setGrid] = useState<Grid>(() => createEmptyGrid());
  const [shapes, setShapes] = useState<(Shape | null)[]>(() => {
    setSeed(initialSeedInfo.seed);
    return getRandomShapes(3);
  });
  const [score, setScore] = useState(0);
  const [comboStreak, setComboStreak] = useState(0);
  const [runLinesCleared, setRunLinesCleared] = useState(0);
  const [runBestCombo, setRunBestCombo] = useState(0);
  const [runStartBest, setRunStartBest] = useState(0);
  const [passedRecordThisRun, setPassedRecordThisRun] = useState(false);
  const [hintsLeft, setHintsLeft] = useState(INITIAL_HINTS_PER_GAME);
  const [undosLeft, setUndosLeft] = useState(INITIAL_UNDOS_PER_GAME);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [blitzSecondsLeft, setBlitzSecondsLeft] = useState(BLITZ_INITIAL_SECONDS);
  const [gameOver, setGameOver] = useState(false);
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'tutorial'>('menu');
  const [clearingCells, setClearingCells] = useState<Map<string, string | null>>(() => new Map());
  const [newlyPlacedCells, setNewlyPlacedCells] = useState<Set<string>>(() => new Set());
  const [hintState, setHintState] = useState<HintHighlight | null>(null);
  const [celebrationBanner, setCelebrationBanner] = useState<CelebrationBannerType | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  const [activePuzzle, setActivePuzzle] = useState<MiniPuzzle | null>(null);
  const [puzzleQueue, setPuzzleQueue] = useState<Shape[]>([]);
  const [puzzleMovesLeft, setPuzzleMovesLeft] = useState(0);
  const [puzzleStatus, setPuzzleStatus] = useState<PuzzleStatus>(null);
  const [puzzleLinesCleared, setPuzzleLinesCleared] = useState(0);

  const [hasRevived, setHasRevived] = useState(false);
  const [bonusPowerupTarget, setBonusPowerupTarget] = useState<'rotate' | 'trash' | null>(null);
  const [isPreparingBonus, setIsPreparingBonus] = useState(false);
  const [bonusTimer, setBonusTimer] = useState(5);

  const [tutorialComplete, setTutorialComplete] = useState(false);
  const [showTutorialIntro, setShowTutorialIntro] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(1);

  const copy = t[progress.lang];

  const triggerShake = useCallback(() => {
    setIsShaking(true);
    timers.scheduleTimeout(() => setIsShaking(false), 160);
  }, [timers]);

  useEffect(() => {
    if (initialSeedInfo.invalid) announce(copy.challengeInvalid);
  }, [announce, copy.challengeInvalid, initialSeedInfo.invalid]);

  // 5-second bonus / revive preparation countdown (ad-SDK placeholder)
  useEffect(() => {
    if (!isPreparingBonus) return;
    if (bonusTimer > 0) {
      const interval = setInterval(() => setBonusTimer((prev) => Math.max(0, prev - 1)), 1000);
      return () => clearInterval(interval);
    }

    setIsPreparingBonus(false);
    if (bonusPowerupTarget) {
      if (bonusPowerupTarget === 'rotate') progress.setRotateUses((prev) => prev + 1);
      if (bonusPowerupTarget === 'trash') progress.setTrashUses((prev) => prev + 1);
      setBonusPowerupTarget(null);
      addFloatingText(copy.powerupAddedToast);
      announce(copy.powerupAddedToast);
      sounds.playCombo(1);
      return;
    }

    setHasRevived(true);
    setGameOver(false);
    setUndoSnapshot(null);
    if (gameMode === 'blitz') {
      setBlitzSecondsLeft((prev) => Math.min(BLITZ_MAX_SECONDS, prev + BLITZ_REVIVE_BONUS_SECONDS));
    }
    const cellsToClear = getReviveClearCells(grid);
    if (cellsToClear.length === 0) return;

    const map = new Map<string, string | null>();
    cellsToClear.forEach((key) => map.set(key, 'var(--p-gold)'));
    setClearingCells(map);
    addFloatingText(copy.lastChanceToast);
    announce(copy.lastChanceToast);
    sounds.playCrush();
    triggerShake();
    if (progress.isHapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([80, 40, 120]);
    }
    fireCelebrationConfetti(Math.min(80, cellsToClear.length * 4), 75);
    timers.scheduleTimeout(() => {
      setGrid((prev) => {
        const cleared = applyReviveClear(prev, cellsToClear);
        if (gameMode === 'classic' || gameMode === 'daily') {
          progress.persistActiveGame({
            mode: gameMode,
            ...(gameMode === 'daily' ? { dateKey: todayKey } : {}),
            seed: mySeed,
            grid: cleared,
            shapes,
            score,
            comboStreak,
            hasRevived: true,
            hintsLeft,
            updatedAt: Date.now(),
          });
        }
        return cleared;
      });
      setClearingCells(new Map());
    }, 420);
  }, [
    addFloatingText,
    announce,
    bonusPowerupTarget,
    bonusTimer,
    comboStreak,
    copy.lastChanceToast,
    copy.powerupAddedToast,
    gameMode,
    grid,
    hintsLeft,
    isPreparingBonus,
    mySeed,
    progress,
    score,
    shapes,
    timers,
    todayKey,
    triggerShake,
  ]);

  const handleGameOver = useCallback(
    (finalScore: number, updatedBlocks: number, reasonToast?: string) => {
      setGameOver(true);
      setHintState(null);
      setUndoSnapshot(null);
      sounds.playGameOver();
      if (reasonToast) {
        addFloatingText(reasonToast);
      }
      if (gameMode === 'classic' || gameMode === 'daily') {
        progress.discardActiveGame();
      }
      progress.recordCompletedRun(finalScore);
      if (gameMode === 'daily') {
        progress.recordDailyScore(finalScore);
      } else if (gameMode === 'blitz') {
        progress.recordBlitzScore(finalScore);
      }
      progress.updateWeeklyStats((prev) => ({
        ...prev,
        gamesPlayed: prev.gamesPlayed + 1,
        scoreTotal: prev.scoreTotal + Math.max(0, finalScore),
      }));
      if (finalScore > 0) {
        const savedName = getOrCreatePlayerName(safeStorage);
        progress.setPlayerName(savedName);
        saveLocalLeaderboardEntry(safeStorage, savedName, finalScore, updatedBlocks);
      }
      announce(`${reasonToast ? `${reasonToast} ` : ''}${copy.gameOver} ${finalScore}`);
    },
    [addFloatingText, announce, copy.gameOver, gameMode, progress],
  );

  // 60-second Blitz countdown timer (pauses cleanly while a modal or revive countdown is open)
  useEffect(() => {
    if (
      gameState !== 'playing' ||
      gameMode !== 'blitz' ||
      gameOver ||
      isPreparingBonus ||
      isPaused
    ) {
      return;
    }
    const interval = setInterval(() => {
      setBlitzSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [gameMode, gameOver, gameState, isPaused, isPreparingBonus]);

  useEffect(() => {
    if (
      gameState === 'playing' &&
      gameMode === 'blitz' &&
      !gameOver &&
      !isPreparingBonus &&
      blitzSecondsLeft === 0
    ) {
      handleGameOver(score, progress.blocksPlaced, copy.blitzTimeUp);
    }
  }, [
    blitzSecondsLeft,
    copy.blitzTimeUp,
    gameMode,
    gameOver,
    gameState,
    handleGameOver,
    isPreparingBonus,
    progress.blocksPlaced,
    score,
  ]);

  const applyTutorialStep = useCallback((step: number) => {
    setTutorialStep(step);
    const next = buildTutorialState(step);
    setGrid(next.grid);
    setShapes(next.shapes);
  }, []);

  const attemptPlaceShape = useCallback(
    (shapeIndex: number, shape: Shape, boardRow: number, boardCol: number): boolean => {
      if (gameMode === 'puzzle' && puzzleStatus !== 'playing') {
        return false;
      }
      if (gameState === 'tutorial' && !isTutorialDropValid(tutorialStep, boardRow, boardCol)) {
        return false;
      }
      if (!canPlaceShape(grid, shape, boardRow, boardCol)) return false;

      const isPuzzleRun = gameState === 'playing' && gameMode === 'puzzle' && activePuzzle !== null;
      setHintState(null);

      if (gameState === 'playing' && !isPuzzleRun) {
        setUndoSnapshot({
          grid: grid.map((row) => [...row]),
          shapes: shapes.map((item) =>
            item ? { matrix: item.matrix.map((row) => [...row]), color: item.color } : null,
          ),
          score,
          comboStreak,
          runLinesCleared,
          runBestCombo,
        });
      }

      if (progress.isHapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(30);
      }
      const nextBlocksPlaced = isPuzzleRun ? progress.blocksPlaced : progress.incrementBlocksPlaced();
      let newGrid = placeShape(grid, shape, boardRow, boardCol);
      sounds.playPop();

      const placedKeys = new Set<string>();
      for (let r = 0; r < shape.matrix.length; r++) {
        for (let c = 0; c < shape.matrix[r].length; c++) {
          if (shape.matrix[r][c]) {
            placedKeys.add(`${boardRow + r}-${boardCol + c}`);
          }
        }
      }

      const newShapes = [...shapes];
      newShapes[shapeIndex] = null;
      const cellCount = placedKeys.size;
      let newScore = score + cellCount * 25;
      const { newGrid: clearedGrid, clearedCount, clearedRows, clearedCols } =
        clearFullLines(newGrid);

      const multiplier = clearedCount > 1 ? clearedCount : 1;
      if (!isPuzzleRun) {
        progress.addXp(10 + (clearedCount > 0 ? clearedCount * 100 * multiplier : 0));
      }

      let nextCombo = 0;
      if (clearedCount > 0) {
        if (progress.isHapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([100, 50, 100]);
        }
        nextCombo = comboStreak + 1;
        setComboStreak(nextCombo);
        if (!isPuzzleRun) {
          setRunLinesCleared((prev) => prev + clearedCount);
          setRunBestCombo((prev) => Math.max(prev, nextCombo));
        }
        newScore += clearedCount * 250 * multiplier * nextCombo;
        sounds.playCrush();

        const isAllClear = isBoardEmpty(clearedGrid);
        const nextBanner: CelebrationBannerType | null = isAllClear
          ? 'allclear'
          : clearedCount >= 4
            ? 'mega'
            : clearedCount === 3
              ? 'triple'
              : clearedCount === 2
                ? 'double'
                : null;
        if (nextBanner) {
          setCelebrationBanner(nextBanner);
          timers.scheduleTimeout(() => setCelebrationBanner(null), 1100);
        }

        if (isAllClear) {
          newScore += ALL_CLEAR_BONUS;
          if (!isPuzzleRun) {
            sounds.playAllClear();
            addFloatingText(copy.allClearToast);
            announce(copy.allClearToast);
            fireCelebrationConfetti(70, 90);
          }
        } else if (nextCombo > 1) {
          sounds.playCombo(nextCombo);
          const comboToast = `${copy.comboText} x${nextCombo}!`;
          addFloatingText(comboToast);
          announce(comboToast);
        } else if (clearedCount >= 2) {
          const multiToast = clearedCount === 2 ? copy.comboGreat : copy.comboPerfect;
          addFloatingText(multiToast);
          announce(multiToast);
        }

        if (gameState === 'playing' && !isPuzzleRun) {
          progress.recordLinesCleared(clearedCount, nextCombo, isAllClear);
          if (gameMode === 'blitz') {
            const timeBonus = clearedCount * BLITZ_LINE_BONUS_SECONDS;
            setBlitzSecondsLeft((prev) => Math.min(BLITZ_MAX_SECONDS, prev + timeBonus));
            addFloatingText(copy.blitzTimeBonus.replace('{s}', String(timeBonus)));
          }
        }

        triggerShake();

        const clearing = new Map<string, string | null>();
        clearedRows.forEach((r) => {
          for (let c = 0; c < GRID_SIZE; c++) {
            clearing.set(`${r}-${c}`, newGrid[r][c]);
            placedKeys.delete(`${r}-${c}`);
          }
        });
        clearedCols.forEach((c) => {
          for (let r = 0; r < GRID_SIZE; r++) {
            clearing.set(`${r}-${c}`, newGrid[r][c]);
            placedKeys.delete(`${r}-${c}`);
          }
        });
        setClearingCells(clearing);
        timers.scheduleTimeout(() => setClearingCells(new Map()), 520);
        newGrid = clearedGrid;
      } else {
        setComboStreak(0);
      }

      if (placedKeys.size > 0) {
        setNewlyPlacedCells(placedKeys);
        timers.scheduleTimeout(() => setNewlyPlacedCells(new Set()), 300);
      }

      setGrid(newGrid);
      setScore(newScore);

      if (isPuzzleRun) {
        const nextMovesLeft = Math.max(0, puzzleMovesLeft - 1);
        const nextPuzzleLines = puzzleLinesCleared + clearedCount;
        let nextQueue = puzzleQueue;
        const nextTray = [...newShapes];
        if (nextQueue.length > 0) {
          nextTray[shapeIndex] = nextQueue[0];
          nextQueue = nextQueue.slice(1);
        }
        setPuzzleMovesLeft(nextMovesLeft);
        setPuzzleLinesCleared(nextPuzzleLines);
        setPuzzleQueue(nextQueue);
        setShapes(nextTray);

        const goalMet =
          activePuzzle.goalType === 'clear_lines'
            ? nextPuzzleLines >= activePuzzle.goalTarget
            : activePuzzle.goalType === 'all_clear'
              ? clearedCount > 0 && isBoardEmpty(newGrid)
              : clearedCount >= activePuzzle.goalTarget;

        if (goalMet) {
          setPuzzleStatus('won');
          progress.markPuzzleDone(activePuzzle.id);
          sounds.playAllClear();
          fireCelebrationConfetti(80, 90);
          announce(copy.puzzleWonTitle);
        } else if (
          nextMovesLeft <= 0 ||
          nextTray.every((slot) => slot === null) ||
          checkGameOver(newGrid, nextTray)
        ) {
          setPuzzleStatus('lost');
          sounds.playGameOver();
          announce(copy.puzzleLostTitle);
        }
        return true;
      }

      if (gameState === 'playing') {
        if (gameMode === 'daily') {
          progress.recordDailyScore(newScore);
        } else if (gameMode === 'blitz') {
          progress.recordBlitzScore(newScore);
        } else {
          progress.recordHighScore(newScore);
        }
        if (!passedRecordThisRun && runStartBest > 0 && newScore > runStartBest) {
          setPassedRecordThisRun(true);
          addFloatingText(copy.newRecordToast);
          announce(copy.newRecordToast);
          sounds.playCombo(3);
          fireCelebrationConfetti(60, 80);
        }
      }

      progress.updateDailyStats((prev) => ({
        blocksPlaced: prev.blocksPlaced + 1,
        linesCleared: prev.linesCleared + clearedCount,
        bestScore: Math.max(prev.bestScore, newScore),
      }));
      progress.updateWeeklyStats((prev) => ({
        ...prev,
        linesCleared: prev.linesCleared + clearedCount,
      }));

      if (gameState === 'tutorial') {
        setShapes(newShapes);
        timers.scheduleTimeout(() => {
          if (tutorialStep === 1) applyTutorialStep(2);
          else if (tutorialStep === 2) applyTutorialStep(3);
          else setTutorialComplete(true);
        }, clearedCount > 0 ? 750 : 300);
      } else {
        const finalShapes = newShapes.every((slot) => slot === null)
          ? getRandomShapes(3, newGrid)
          : newShapes;
        setShapes(finalShapes);
        if (checkGameOver(newGrid, finalShapes)) {
          handleGameOver(newScore, nextBlocksPlaced);
        } else if (gameMode === 'classic' || gameMode === 'daily') {
          progress.persistActiveGame({
            mode: gameMode,
            ...(gameMode === 'daily' ? { dateKey: todayKey } : {}),
            seed: mySeed,
            grid: newGrid,
            shapes: finalShapes,
            score: newScore,
            comboStreak: nextCombo,
            hasRevived,
            hintsLeft,
            updatedAt: Date.now(),
          });
        }
      }
      return true;
    },
    [
      activePuzzle,
      addFloatingText,
      announce,
      applyTutorialStep,
      comboStreak,
      copy.allClearToast,
      copy.blitzTimeBonus,
      copy.comboGreat,
      copy.comboPerfect,
      copy.comboText,
      copy.newRecordToast,
      copy.puzzleLostTitle,
      copy.puzzleWonTitle,
      gameMode,
      gameState,
      grid,
      handleGameOver,
      hasRevived,
      hintsLeft,
      mySeed,
      passedRecordThisRun,
      progress,
      puzzleLinesCleared,
      puzzleMovesLeft,
      puzzleQueue,
      puzzleStatus,
      runBestCombo,
      runLinesCleared,
      runStartBest,
      score,
      shapes,
      timers,
      todayKey,
      triggerShake,
      tutorialStep,
    ],
  );

  const initializeRun = useCallback(
    (mode: GameMode | 'blitz') => {
      timers.clearAllTimeouts();
      resetDragInteraction();
      if (mode === 'classic' || mode === 'daily') {
        progress.discardActiveGame();
      }
      const nextSeed =
        mode === 'daily'
          ? getDailyChallengeSeed(todayKey)
          : mode === 'classic' && challengeTarget
            ? challengeTarget.seed
            : Date.now();
      setActivePuzzle(null);
      setPuzzleQueue([]);
      setPuzzleMovesLeft(0);
      setPuzzleLinesCleared(0);
      setPuzzleStatus(null);
      setCelebrationBanner(null);
      setGameMode(mode);
      setMySeed(nextSeed);
      setSeed(nextSeed);
      setGrid(createEmptyGrid());
      setShapes(getRandomShapes(3));
      setScore(0);
      setComboStreak(0);
      setRunLinesCleared(0);
      setRunBestCombo(0);
      setRunStartBest(
        mode === 'daily'
          ? progress.dailyBestScore
          : mode === 'blitz'
            ? progress.blitzBestScore
            : progress.highScore,
      );
      setPassedRecordThisRun(false);
      setHintsLeft(INITIAL_HINTS_PER_GAME);
      setUndosLeft(INITIAL_UNDOS_PER_GAME);
      setUndoSnapshot(null);
      setBlitzSecondsLeft(BLITZ_INITIAL_SECONDS);
      setGameOver(false);
      setHasRevived(false);
      setClearingCells(new Map());
      setNewlyPlacedCells(new Set());
      setHintState(null);
    },
    [challengeTarget, progress, resetDragInteraction, timers, todayKey],
  );

  const startMiniPuzzle = useCallback(
    (id: number) => {
      const puzzle = getMiniPuzzleById(id);
      if (!puzzle) return;
      timers.clearAllTimeouts();
      resetDragInteraction();
      const clonedPieces = puzzle.pieces.map((item) => ({
        matrix: item.matrix.map((row) => [...row]),
        color: item.color,
      }));
      const initialTray: (Shape | null)[] = [
        clonedPieces[0] ?? null,
        clonedPieces[1] ?? null,
        clonedPieces[2] ?? null,
      ];
      setGameMode('puzzle');
      setActivePuzzle(puzzle);
      setGrid(cloneMiniPuzzleGrid(puzzle));
      setShapes(initialTray);
      setPuzzleQueue(clonedPieces.slice(3));
      setPuzzleMovesLeft(puzzle.maxMoves);
      setPuzzleLinesCleared(0);
      setPuzzleStatus('playing');
      setScore(0);
      setComboStreak(0);
      setRunLinesCleared(0);
      setRunBestCombo(0);
      setRunStartBest(0);
      setPassedRecordThisRun(false);
      setUndoSnapshot(null);
      setGameOver(false);
      setHasRevived(false);
      setClearingCells(new Map());
      setNewlyPlacedCells(new Set());
      setHintState(null);
      setCelebrationBanner(null);
      setGameState('playing');
      sounds.playPop();
    },
    [resetDragInteraction, timers],
  );

  const retryMiniPuzzle = useCallback(() => {
    if (activePuzzle) {
      startMiniPuzzle(activePuzzle.id);
    }
  }, [activePuzzle, startMiniPuzzle]);

  const resetGame = useCallback(() => {
    if (gameMode === 'puzzle') {
      retryMiniPuzzle();
      return;
    }
    initializeRun(gameMode);
  }, [gameMode, initializeRun, retryMiniPuzzle]);

  const startPlaying = useCallback(() => {
    refreshDateKeys();
    initializeRun('classic');
    progress.recordGameStart();
    progress.recordGameDay();
    setGameState('playing');
    sounds.playPop();
  }, [initializeRun, progress, refreshDateKeys]);

  const startDailyChallenge = useCallback(() => {
    refreshDateKeys();
    initializeRun('daily');
    progress.recordGameStart();
    progress.recordGameDay();
    setGameState('playing');
    sounds.playPop();
  }, [initializeRun, progress, refreshDateKeys]);

  const startBlitzMode = useCallback(() => {
    refreshDateKeys();
    initializeRun('blitz');
    progress.recordGameStart();
    progress.recordGameDay();
    setGameState('playing');
    sounds.playPop();
  }, [initializeRun, progress, refreshDateKeys]);

  const resumeSavedGame = useCallback(() => {
    const saved = progress.savedGame;
    if (!saved) {
      startPlaying();
      return;
    }
    refreshDateKeys();
    timers.clearAllTimeouts();
    resetDragInteraction();
    setGameMode(saved.mode);
    setMySeed(saved.seed);
    setSeed(saved.seed);
    setGrid(saved.grid);
    setShapes(saved.shapes);
    setScore(saved.score);
    setComboStreak(saved.comboStreak);
    setRunLinesCleared(0);
    setRunBestCombo(saved.comboStreak);
    const baseline = saved.mode === 'daily' ? progress.dailyBestScore : progress.highScore;
    setRunStartBest(baseline);
    setPassedRecordThisRun(baseline > 0 && saved.score > baseline);
    setHintsLeft(saved.hintsLeft);
    setUndosLeft(INITIAL_UNDOS_PER_GAME);
    setUndoSnapshot(null);
    setHasRevived(saved.hasRevived);
    setGameOver(false);
    setClearingCells(new Map());
    setNewlyPlacedCells(new Set());
    setHintState(null);
    setGameState('playing');
    sounds.playPop();
  }, [progress, refreshDateKeys, resetDragInteraction, startPlaying, timers]);

  const startTutorial = useCallback(() => {
    timers.clearAllTimeouts();
    resetDragInteraction();
    sounds.playPop();
    progress.markTutorialSeen();
    setGameState('tutorial');
    setTutorialComplete(false);
    setShowTutorialIntro(true);
    setGameOver(false);
    setScore(0);
    setHintState(null);
    setNewlyPlacedCells(new Set());
    applyTutorialStep(1);
  }, [applyTutorialStep, progress, resetDragInteraction, timers]);

  const returnToMenu = useCallback(() => {
    timers.clearAllTimeouts();
    resetDragInteraction();
    setGameOver(false);
    setHintState(null);
    setCelebrationBanner(null);
    setActivePuzzle(null);
    setPuzzleQueue([]);
    setPuzzleStatus(null);
    setGameState('menu');
  }, [resetDragInteraction, timers]);

  const nextMiniPuzzle = useCallback(() => {
    if (!activePuzzle) return;
    const next = getMiniPuzzleById(activePuzzle.id + 1);
    if (next) {
      startMiniPuzzle(next.id);
    } else {
      returnToMenu();
    }
  }, [activePuzzle, returnToMenu, startMiniPuzzle]);

  const useSmartHint = useCallback(
    (isDragging: boolean) => {
      if (hintsLeft <= 0 || gameOver || isDragging) return;
      const suggestion = findBestMove(grid, shapes);
      if (!suggestion) {
        addFloatingText(copy.noHintAvailable);
        announce(copy.noHintAvailable);
        return;
      }
      const targetShape = shapes[suggestion.shapeIndex];
      if (!targetShape) return;

      const cells = new Set<string>();
      for (let r = 0; r < targetShape.matrix.length; r++) {
        for (let c = 0; c < targetShape.matrix[r].length; c++) {
          if (targetShape.matrix[r][c]) {
            cells.add(`${suggestion.row + r}-${suggestion.col + c}`);
          }
        }
      }

      const nextHintsLeft = hintsLeft - 1;
      setHintsLeft(nextHintsLeft);
      setHintState({ pieceIndex: suggestion.shapeIndex, cells });
      sounds.playPickup();
      announce(copy.hintUsed);

      if (gameState === 'playing' && (gameMode === 'classic' || gameMode === 'daily')) {
        progress.persistActiveGame({
          mode: gameMode,
          ...(gameMode === 'daily' ? { dateKey: todayKey } : {}),
          seed: mySeed,
          grid,
          shapes,
          score,
          comboStreak,
          hasRevived,
          hintsLeft: nextHintsLeft,
          updatedAt: Date.now(),
        });
      }

      timers.scheduleTimeout(() => setHintState(null), 2200);
    },
    [
      addFloatingText,
      announce,
      comboStreak,
      copy.hintUsed,
      copy.noHintAvailable,
      gameMode,
      gameOver,
      gameState,
      grid,
      hasRevived,
      hintsLeft,
      mySeed,
      progress,
      score,
      shapes,
      timers,
      todayKey,
    ],
  );

  const useUndoMove = useCallback(
    (isDragging: boolean) => {
      if (
        gameState !== 'playing' ||
        gameOver ||
        isDragging ||
        undosLeft <= 0 ||
        !undoSnapshot
      ) {
        return;
      }

      timers.clearAllTimeouts();
      resetDragInteraction();
      setHintState(null);
      setClearingCells(new Map());
      setNewlyPlacedCells(new Set());
      setGrid(undoSnapshot.grid);
      setShapes(undoSnapshot.shapes);
      setScore(undoSnapshot.score);
      setComboStreak(undoSnapshot.comboStreak);
      setRunLinesCleared(undoSnapshot.runLinesCleared);
      setRunBestCombo(undoSnapshot.runBestCombo);
      setUndosLeft((prev) => prev - 1);
      setUndoSnapshot(null);
      sounds.playPickup();
      addFloatingText(copy.undoUsed);
      announce(copy.undoUsed);

      if (gameMode === 'classic' || gameMode === 'daily') {
        progress.persistActiveGame({
          mode: gameMode,
          ...(gameMode === 'daily' ? { dateKey: todayKey } : {}),
          seed: mySeed,
          grid: undoSnapshot.grid,
          shapes: undoSnapshot.shapes,
          score: undoSnapshot.score,
          comboStreak: undoSnapshot.comboStreak,
          hasRevived,
          hintsLeft,
          updatedAt: Date.now(),
        });
      }
    },
    [
      addFloatingText,
      announce,
      copy.undoUsed,
      gameMode,
      gameOver,
      gameState,
      hasRevived,
      hintsLeft,
      mySeed,
      progress,
      resetDragInteraction,
      timers,
      todayKey,
      undoSnapshot,
      undosLeft,
    ],
  );

  const useRotatePowerup = useCallback(() => {
    setHintState(null);
    if (progress.rotateUses > 0) {
      setUndoSnapshot(null);
      setShapes((prev) => prev.map((item) => (item ? rotateShape(item) : null)));
      progress.setRotateUses((prev) => prev - 1);
    } else {
      setBonusPowerupTarget('rotate');
      setIsPreparingBonus(true);
      setBonusTimer(5);
    }
  }, [progress]);

  const useTrashPowerup = useCallback(() => {
    setHintState(null);
    if (progress.trashUses > 0) {
      setUndoSnapshot(null);
      setShapes((prev) => prev.map((item) => (item ? getRandomShape() : null)));
      progress.setTrashUses((prev) => prev - 1);
    } else {
      setBonusPowerupTarget('trash');
      setIsPreparingBonus(true);
      setBonusTimer(5);
    }
  }, [progress]);

  const startReviveBonus = useCallback(() => {
    setBonusPowerupTarget(null);
    setIsPreparingBonus(true);
    setBonusTimer(5);
  }, []);

  const copyChallengeLink = useCallback(async () => {
    const link = `${window.location.origin}?challenge=${mySeed}&score=${score}`;
    try {
      await navigator.clipboard.writeText(link);
      addFloatingText(copy.copySuccess);
      announce(copy.copySuccess);
    } catch {
      addFloatingText(copy.copyError);
      announce(copy.copyError);
    }
  }, [addFloatingText, announce, copy.copyError, copy.copySuccess, mySeed, score]);

  const activeBestDisplay =
    gameMode === 'daily'
      ? progress.dailyBestScore
      : gameMode === 'blitz'
        ? progress.blitzBestScore
        : progress.highScore;
  const recordGoal = runStartBest > 0 ? runStartBest : activeBestDisplay;
  const recordPassed = runStartBest > 0 && score > runStartBest;
  const recordPercent =
    recordGoal > 0 ? Math.min(100, Math.round((score / recordGoal) * 100)) : 0;

  const tutorialTooltip =
    gameState === 'tutorial' && !showTutorialIntro
      ? tutorialStep === 1
        ? copy.tutorialTooltip1
        : tutorialStep === 2
          ? copy.tutorialTooltip2
          : copy.tutorialTooltip3
      : null;

  return {
    challengeTarget,
    mySeed,
    gameMode,
    grid,
    shapes,
    score,
    comboStreak,
    runLinesCleared,
    runBestCombo,
    hintsLeft,
    undosLeft,
    canUndo:
      gameState === 'playing' &&
      gameMode !== 'puzzle' &&
      !gameOver &&
      undosLeft > 0 &&
      undoSnapshot !== null,
    blitzSecondsLeft,
    activePuzzle,
    puzzleMovesLeft,
    puzzleStatus,
    puzzleLinesCleared,
    celebrationBanner,
    gameOver,
    gameState,
    clearingCells,
    newlyPlacedCells,
    hintState,
    isShaking,
    hasRevived,
    bonusPowerupTarget,
    isPreparingBonus,
    bonusTimer,
    tutorialComplete,
    setTutorialComplete,
    showTutorialIntro,
    setShowTutorialIntro,
    tutorialStep,
    tutorialTooltip,
    activeBestDisplay,
    recordGoal,
    recordPassed,
    recordPercent,
    attemptPlaceShape,
    resetGame,
    startPlaying,
    startDailyChallenge,
    startBlitzMode,
    startMiniPuzzle,
    retryMiniPuzzle,
    nextMiniPuzzle,
    resumeSavedGame,
    startTutorial,
    returnToMenu,
    useSmartHint,
    useUndoMove,
    useRotatePowerup,
    useTrashPowerup,
    startReviveBonus,
    copyChallengeLink,
  };
}

/**
 * Helper hook managing transient floating feedback toasts above the puzzle board.
 *
 * @param timers - Managed timer helper ensuring automatic cleanup on unmount.
 * @returns Floating text list and `addFloatingText` trigger.
 */
export function useFloatingTexts(timers: GameTimersApi) {
  const [floatingTexts, setFloatingTexts] = useState<FloatingTextItem[]>([]);
  const textIdCounter = useRef(0);

  const addFloatingText = useCallback(
    (text: string) => {
      const id = textIdCounter.current++;
      setFloatingTexts((prev) => [...prev, { id, text }]);
      timers.scheduleTimeout(
        () => setFloatingTexts((prev) => prev.filter((item) => item.id !== id)),
        900,
      );
    },
    [timers],
  );

  return { floatingTexts, addFloatingText };
}
