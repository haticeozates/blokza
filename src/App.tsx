import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Home,
  Lightbulb,
  Mail,
  Play,
  RotateCw,
  Settings,
  Star,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameBoard, type FloatingTextItem } from './components/GameBoard';
import { GameOverModal, type ChallengeTarget } from './components/GameOverModal';
import { MainMenu } from './components/MainMenu';
import { Modal } from './components/Modal';
import { NameModal } from './components/NameModal';
import { ReviveModal } from './components/ReviveModal';
import { SettingsModal } from './components/SettingsModal';
import { DragGhost, ShapeTray } from './components/ShapeTray';
import { TutorialModal } from './components/TutorialModal';
import { useBoardDrag } from './hooks/useBoardDrag';
import { useCloudAuth } from './hooks/useCloudAuth';
import { useGameTimers } from './hooks/useGameTimers';
import { useMidnightRefresh } from './hooks/useMidnightRefresh';
import { usePlayerProgress } from './hooks/usePlayerProgress';
import { getDailyChallengeSeed } from './utils/dailyChallenge';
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
} from './utils/gameLogic';
import { t } from './utils/i18n';
import { saveLocalLeaderboardEntry } from './utils/localLeaderboard';
import { getOrCreatePlayerName } from './utils/playerIdentity';
import { applyReviveClear, getReviveClearCells } from './utils/revive';
import type { GameMode } from './utils/savedGame';
import { setSeed } from './utils/seededRandom';
import { sounds } from './utils/sounds';
import { safeStorage } from './utils/storage';

const Leaderboard = React.lazy(() => import('./components/Leaderboard'));
const Quests = React.lazy(() => import('./components/Quests'));

type ActiveModal = 'leaderboard' | 'quests' | 'settings' | 'contact' | 'exit' | 'name' | null;

interface HintHighlight {
  pieceIndex: number;
  cells: Set<string>;
}

const INITIAL_HINTS_PER_GAME = 3;
const ALL_CLEAR_BONUS = 1000;

const parseInitialChallenge = (): {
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

function App() {
  const timers = useGameTimers();
  const { todayKey, weekKey, refreshDateKeys } = useMidnightRefresh();

  const initialSeedInfo = useMemo(() => parseInitialChallenge(), []);
  const [challengeTarget] = useState<ChallengeTarget | null>(() => initialSeedInfo.target);
  const [mySeed, setMySeed] = useState<number>(() => initialSeedInfo.seed);
  const [gameMode, setGameMode] = useState<GameMode>('classic');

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
  const [gameOver, setGameOver] = useState(false);
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'tutorial'>('menu');
  const [clearingCells, setClearingCells] = useState<Map<string, string | null>>(() => new Map());
  const [newlyPlacedCells, setNewlyPlacedCells] = useState<Set<string>>(() => new Set());
  const [hintState, setHintState] = useState<HintHighlight | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  const [isShaking, setIsShaking] = useState(false);
  const [floatingTexts, setFloatingTexts] = useState<FloatingTextItem[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const textIdCounter = useRef(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const [hasRevived, setHasRevived] = useState(false);
  const [bonusPowerupTarget, setBonusPowerupTarget] = useState<'rotate' | 'trash' | null>(null);
  const [isPreparingBonus, setIsPreparingBonus] = useState(false);
  const [bonusTimer, setBonusTimer] = useState(5);

  const [tutorialComplete, setTutorialComplete] = useState(false);
  const [showTutorialIntro, setShowTutorialIntro] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(1);

  const announce = useCallback((message: string) => setAnnouncement(message), []);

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

  const triggerShake = useCallback(() => {
    setIsShaking(true);
    timers.scheduleTimeout(() => setIsShaking(false), 160);
  }, [timers]);

  const progress = usePlayerProgress({
    todayKey,
    weekKey,
    onToast: addFloatingText,
    onAnnounce: announce,
  });

  const cloudAuth = useCloudAuth({
    lang: progress.lang,
    playerName: progress.playerName,
    xp: progress.xp,
    blocksPlaced: progress.blocksPlaced,
    onCloudProgressLoaded: progress.applyCloudProgress,
    onAnnounce: announce,
  });

  const copy = t[progress.lang];

  useEffect(() => {
    if (initialSeedInfo.invalid) announce(copy.challengeInvalid);
    const unlockSound = () => {
      sounds.unlock();
      if (sounds.isUnlocked) {
        window.removeEventListener('pointerdown', unlockSound);
        window.removeEventListener('touchstart', unlockSound);
        window.removeEventListener('click', unlockSound);
        window.removeEventListener('keydown', unlockSound);
      }
    };
    window.addEventListener('pointerdown', unlockSound, { passive: true });
    window.addEventListener('touchstart', unlockSound, { passive: true });
    window.addEventListener('click', unlockSound, { passive: true });
    window.addEventListener('keydown', unlockSound);
    return () => {
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('touchstart', unlockSound);
      window.removeEventListener('click', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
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
    (finalScore: number, updatedBlocks: number) => {
      setGameOver(true);
      setHintState(null);
      progress.discardActiveGame();
      progress.recordCompletedRun(finalScore);
      if (gameMode === 'daily') {
        progress.recordDailyScore(finalScore);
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
      announce(`${copy.gameOver} ${finalScore}`);
    },
    [announce, copy.gameOver, gameMode, progress],
  );

  const applyTutorialStep = useCallback((step: number) => {
    setTutorialStep(step);
    const next = buildTutorialState(step);
    setGrid(next.grid);
    setShapes(next.shapes);
  }, []);

  const attemptPlaceShape = useCallback(
    (shapeIndex: number, shape: Shape, boardRow: number, boardCol: number): boolean => {
      if (gameState === 'tutorial' && !isTutorialDropValid(tutorialStep, boardRow, boardCol)) {
        return false;
      }
      if (!canPlaceShape(grid, shape, boardRow, boardCol)) return false;

      setHintState(null);

      if (progress.isHapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(30);
      }
      const nextBlocksPlaced = progress.incrementBlocksPlaced();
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
      progress.addXp(10 + (clearedCount > 0 ? clearedCount * 100 * multiplier : 0));

      let nextCombo = 0;
      if (clearedCount > 0) {
        if (progress.isHapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([100, 50, 100]);
        }
        nextCombo = comboStreak + 1;
        setComboStreak(nextCombo);
        setRunLinesCleared((prev) => prev + clearedCount);
        setRunBestCombo((prev) => Math.max(prev, nextCombo));
        newScore += clearedCount * 250 * multiplier * nextCombo;
        sounds.playCrush();

        const isAllClear = isBoardEmpty(clearedGrid);
        if (isAllClear) {
          newScore += ALL_CLEAR_BONUS;
          sounds.playCombo(5);
          addFloatingText(copy.allClearToast);
          announce(copy.allClearToast);
          fireCelebrationConfetti(70, 90);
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

        if (gameState === 'playing') {
          progress.recordLinesCleared(clearedCount, nextCombo, isAllClear);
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

      if (gameState === 'playing') {
        progress.recordHighScore(newScore);
        if (gameMode === 'daily') {
          progress.recordDailyScore(newScore);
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
      progress.updateWeeklyStats((prev) => ({ ...prev, linesCleared: prev.linesCleared + clearedCount }));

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
        } else {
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
      addFloatingText,
      announce,
      applyTutorialStep,
      comboStreak,
      copy.allClearToast,
      copy.comboGreat,
      copy.comboPerfect,
      copy.comboText,
      copy.newRecordToast,
      gameMode,
      gameState,
      grid,
      handleGameOver,
      hasRevived,
      hintsLeft,
      mySeed,
      passedRecordThisRun,
      progress,
      runStartBest,
      score,
      shapes,
      timers,
      todayKey,
      triggerShake,
      tutorialStep,
    ],
  );

  const boardDrag = useBoardDrag({
    gameState,
    disabled: gameOver || activeModal !== null || showTutorialIntro,
    shapes,
    gridRef,
    timers,
    onPlaceShape: attemptPlaceShape,
  });

  const initializeRun = useCallback(
    (mode: GameMode) => {
      timers.clearAllTimeouts();
      boardDrag.resetInteraction();
      progress.discardActiveGame();
      const nextSeed =
        mode === 'daily'
          ? getDailyChallengeSeed(todayKey)
          : challengeTarget
            ? challengeTarget.seed
            : Date.now();
      setGameMode(mode);
      setMySeed(nextSeed);
      setSeed(nextSeed);
      setGrid(createEmptyGrid());
      setShapes(getRandomShapes(3));
      setScore(0);
      setComboStreak(0);
      setRunLinesCleared(0);
      setRunBestCombo(0);
      setRunStartBest(mode === 'daily' ? progress.dailyBestScore : progress.highScore);
      setPassedRecordThisRun(false);
      setHintsLeft(INITIAL_HINTS_PER_GAME);
      setGameOver(false);
      setHasRevived(false);
      setClearingCells(new Map());
      setNewlyPlacedCells(new Set());
      setHintState(null);
    },
    [boardDrag, challengeTarget, progress, timers, todayKey],
  );

  const resetGame = useCallback(() => {
    initializeRun(gameMode);
  }, [gameMode, initializeRun]);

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

  const resumeSavedGame = useCallback(() => {
    const saved = progress.savedGame;
    if (!saved) {
      startPlaying();
      return;
    }
    refreshDateKeys();
    timers.clearAllTimeouts();
    boardDrag.resetInteraction();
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
    setHasRevived(saved.hasRevived);
    setGameOver(false);
    setClearingCells(new Map());
    setNewlyPlacedCells(new Set());
    setHintState(null);
    setGameState('playing');
    sounds.playPop();
  }, [boardDrag, progress, refreshDateKeys, startPlaying, timers]);

  const startTutorial = useCallback(() => {
    timers.clearAllTimeouts();
    boardDrag.resetInteraction();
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
  }, [applyTutorialStep, boardDrag, progress, timers]);

  const handleReturnToMenu = useCallback(() => {
    timers.clearAllTimeouts();
    boardDrag.resetInteraction();
    setActiveModal(null);
    setGameOver(false);
    setHintState(null);
    setGameState('menu');
  }, [boardDrag, timers]);

  const handleUseSmartHint = useCallback(() => {
    if (hintsLeft <= 0 || gameOver || boardDrag.draggingShape !== null) return;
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

    if (gameState === 'playing') {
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
  }, [
    addFloatingText,
    announce,
    boardDrag.draggingShape,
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
  ]);

  const handleToggleSound = useCallback(() => {
    const next = !progress.isSoundEnabled;
    progress.setIsSoundEnabled(next);
    sounds.enabled = next;
    if (next) {
      sounds.unlock();
      sounds.playPop();
    }
  }, [progress]);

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

  const tutorialTooltip =
    gameState === 'tutorial' && !showTutorialIntro
      ? tutorialStep === 1
        ? copy.tutorialTooltip1
        : tutorialStep === 2
          ? copy.tutorialTooltip2
          : copy.tutorialTooltip3
      : null;

  const activeBestDisplay = gameMode === 'daily' ? progress.dailyBestScore : progress.highScore;
  const recordGoal = runStartBest > 0 ? runStartBest : activeBestDisplay;
  const recordPassed = runStartBest > 0 && score > runStartBest;
  const recordPercent =
    recordGoal > 0 ? Math.min(100, Math.round((score / recordGoal) * 100)) : 0;

  const sharedModals = (
    <>
      {activeModal === 'settings' ? (
        <SettingsModal
          lang={progress.lang}
          onChangeLang={progress.setLang}
          theme={progress.theme}
          onChangeTheme={progress.setTheme}
          blocksPlaced={progress.blocksPlaced}
          isSoundEnabled={progress.isSoundEnabled}
          onToggleSound={handleToggleSound}
          isMusicEnabled={progress.isMusicEnabled}
          onToggleMusic={progress.toggleMusic}
          soundVolume={progress.soundVolume}
          onChangeVolume={progress.setVolume}
          isHapticsEnabled={progress.isHapticsEnabled}
          onToggleHaptics={() => progress.setIsHapticsEnabled((prev) => !prev)}
          user={cloudAuth.user}
          isAuthBusy={cloudAuth.isAuthBusy}
          authStatusMessage={cloudAuth.statusMessage}
          authStatusTone={cloudAuth.statusTone}
          onSignIn={() => void cloudAuth.signIn()}
          onSignOut={() => void cloudAuth.signOut()}
          onDeleteAccountData={cloudAuth.deleteAccountData}
          onClose={() => setActiveModal(null)}
        />
      ) : null}

      {activeModal === 'name' ? (
        <NameModal
          lang={progress.lang}
          initialName={progress.playerName}
          onSave={(validatedName) => {
            progress.savePlayerName(validatedName);
            setActiveModal(null);
          }}
          onClose={() => setActiveModal(null)}
        />
      ) : null}

      {activeModal === 'contact' ? (
        <Modal
          title={<><Mail size={22} aria-hidden="true" /><span>{copy.contactUsTitle}</span></>}
          subtitle={copy.contactUsDesc}
          closeLabel={copy.closeLabel}
          onClose={() => setActiveModal(null)}
          actions={
            <button type="button" className="btn-primary" onClick={() => setActiveModal(null)}>
              {copy.contactUsBtn}
            </button>
          }
        >
          <a href="mailto:help.blockza@gmail.com" className="btn-secondary">
            <Mail size={18} aria-hidden="true" />
            <span>help.blockza@gmail.com</span>
          </a>
        </Modal>
      ) : null}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </>
  );

  if (gameState === 'menu') {
    return (
      <>
        <MainMenu
          lang={progress.lang}
          playerName={progress.playerName}
          blocksPlaced={progress.blocksPlaced}
          levelInfo={progress.levelInfo}
          nextReward={progress.nextReward}
          dailyStreak={progress.dailyStreak}
          dailyBestScore={progress.dailyBestScore}
          hasSavedGame={progress.savedGame !== null}
          user={cloudAuth.user}
          isAuthBusy={cloudAuth.isAuthBusy}
          authStatusMessage={cloudAuth.statusMessage}
          authStatusTone={cloudAuth.statusTone}
          onDismissAuthStatus={cloudAuth.clearStatus}
          challengeTarget={challengeTarget}
          dailyQuest={progress.dailyQuest}
          dailyProgress={progress.dailyProgress}
          dailyRewardClaimed={progress.dailyRewardClaimed}
          onClaimDailyReward={progress.claimDailyReward}
          weeklyChallenge={progress.weeklyChallenge}
          weeklyProgress={progress.weeklyProgress}
          weeklyRewardClaimed={progress.weeklyRewardClaimed}
          onClaimWeeklyReward={progress.claimWeeklyReward}
          showFirstRunNudge={progress.showFirstRunNudge}
          onStartPlaying={startPlaying}
          onResumeGame={resumeSavedGame}
          onStartDailyChallenge={startDailyChallenge}
          onStartTutorial={startTutorial}
          onOpenNameModal={() => setActiveModal('name')}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenQuests={() => setActiveModal('quests')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenContact={() => setActiveModal('contact')}
          onSignIn={() => void cloudAuth.signIn()}
          onSignOut={() => void cloudAuth.signOut()}
        />

        {activeModal === 'leaderboard' || activeModal === 'quests' ? (
          <ErrorBoundary lang={progress.lang} onReset={() => setActiveModal(null)}>
            <React.Suspense
              fallback={
                <div className="modal-overlay">
                  <div className="modal-loading" role="status">{copy.loading}</div>
                </div>
              }
            >
              {activeModal === 'leaderboard' ? (
                <Leaderboard onClose={() => setActiveModal(null)} lang={progress.lang} />
              ) : (
                <Quests
                  onClose={() => setActiveModal(null)}
                  blocksPlaced={progress.blocksPlaced}
                  playerStats={progress.playerStats}
                  lang={progress.lang}
                />
              )}
            </React.Suspense>
          </ErrorBoundary>
        ) : null}

        {sharedModals}
      </>
    );
  }

  return (
    <main
      className={`game-shell ${comboStreak >= 3 ? 'fire-mode-wrapper' : ''} ${boardDrag.draggingShape ? 'dragging-active' : ''}`}
      onPointerMove={boardDrag.handlePointerMove}
      onPointerUp={boardDrag.handlePointerUp}
      onPointerCancel={boardDrag.handlePointerUp}
      onPointerLeave={boardDrag.handlePointerUp}
    >
      <div className={`game-container ${isShaking ? 'shake' : ''}`}>
        <div className="game-topbar">
          <button
            type="button"
            className="icon-btn"
            aria-label={copy.returnToMenuAria}
            onClick={() => setActiveModal('exit')}
          >
            <Home size={22} aria-hidden="true" />
          </button>

          <div className="topbar-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label={progress.isSoundEnabled ? copy.quickMuteAria : copy.quickUnmuteAria}
              aria-pressed={!progress.isSoundEnabled}
              onClick={handleToggleSound}
            >
              {progress.isSoundEnabled ? (
                <Volume2 size={22} aria-hidden="true" />
              ) : (
                <VolumeX size={22} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={copy.settings}
              onClick={() => setActiveModal('settings')}
            >
              <Settings size={22} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="header">
          <div className="score-box">
            <span className="score-label">{copy.score}</span>
            <span className="score-value">{score.toLocaleString()}</span>
          </div>
          <div className="score-box">
            <span className="score-label">
              {gameMode === 'daily' ? copy.dailyBestLabel : copy.highScore}
            </span>
            <span className="score-value">{activeBestDisplay.toLocaleString()}</span>
          </div>
        </div>

        {gameState === 'playing' && recordGoal > 0 ? (
          <div className="record-progress-wrap">
            <div className="record-progress-header">
              <span>{recordPassed ? copy.recordBrokenLabel : copy.recordProgressLabel}</span>
              <span>{recordPercent}%</span>
            </div>
            <div
              className="record-progress-track"
              role="progressbar"
              aria-valuenow={recordPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={copy.recordProgressLabel}
            >
              <span
                className={`record-progress-fill ${recordPassed ? 'is-record' : ''}`}
                style={{ width: `${recordPercent}%` }}
              />
            </div>
          </div>
        ) : null}

        {comboStreak >= 3 ? (
          <div className="streak-counter" role="status">
            <Flame size={20} aria-hidden="true" />
            <span>{copy.comboText} x{comboStreak}</span>
          </div>
        ) : null}

        <GameBoard
          lang={progress.lang}
          boardRef={gridRef}
          grid={grid}
          comboStreak={comboStreak}
          previewShape={boardDrag.previewShape}
          previewPos={boardDrag.previewPos}
          keyboardCursor={boardDrag.keyboardCursor}
          clearingCells={clearingCells}
          newlyPlacedCells={newlyPlacedCells}
          hintCells={hintState?.cells}
          floatingTexts={floatingTexts}
          isTutorial={gameState === 'tutorial'}
          tutorialStep={tutorialStep}
          onCellSelect={boardDrag.handleCellSelect}
        />

        <ShapeTray
          lang={progress.lang}
          shapes={shapes}
          draggingIndex={boardDrag.draggingShape?.index ?? null}
          selectedIndex={boardDrag.selectedPieceIndex}
          hintPieceIndex={hintState?.pieceIndex ?? null}
          disabled={gameOver}
          tutorialTooltip={tutorialTooltip}
          onPointerDownShape={boardDrag.handlePointerDownShape}
          onToggleKeyboardSelect={boardDrag.handleToggleKeyboardPiece}
        />

        <div className="powerup-row">
          <button
            type="button"
            className="powerup-btn"
            aria-label={
              progress.rotateUses > 0
                ? `${copy.rotatePiecesAria} (${progress.rotateUses} ${copy.usesUnit})`
                : copy.earnRotateAria
            }
            disabled={boardDrag.draggingShape !== null || gameOver}
            onClick={() => {
              setHintState(null);
              if (progress.rotateUses > 0) {
                setShapes((prev) => prev.map((item) => (item ? rotateShape(item) : null)));
                progress.setRotateUses((prev) => prev - 1);
              } else {
                setBonusPowerupTarget('rotate');
                setIsPreparingBonus(true);
                setBonusTimer(5);
              }
            }}
          >
            <RotateCw size={22} aria-hidden="true" />
            <span className="powerup-badge" aria-hidden="true">
              {progress.rotateUses > 0 ? progress.rotateUses : <Star size={12} />}
            </span>
          </button>

          <button
            type="button"
            className="powerup-btn"
            aria-label={
              progress.trashUses > 0
                ? `${copy.replacePiecesAria} (${progress.trashUses} ${copy.usesUnit})`
                : copy.earnReplaceAria
            }
            disabled={boardDrag.draggingShape !== null || gameOver}
            onClick={() => {
              setHintState(null);
              if (progress.trashUses > 0) {
                setShapes((prev) => prev.map((item) => (item ? getRandomShape() : null)));
                progress.setTrashUses((prev) => prev - 1);
              } else {
                setBonusPowerupTarget('trash');
                setIsPreparingBonus(true);
                setBonusTimer(5);
              }
            }}
          >
            <Trash2 size={22} aria-hidden="true" />
            <span className="powerup-badge" aria-hidden="true">
              {progress.trashUses > 0 ? progress.trashUses : <Star size={12} />}
            </span>
          </button>

          {gameState === 'playing' ? (
            <button
              type="button"
              className="powerup-btn powerup-hint-btn"
              aria-label={`${copy.hintLabel} (${hintsLeft} ${copy.usesUnit})`}
              disabled={boardDrag.draggingShape !== null || gameOver || hintsLeft <= 0}
              onClick={handleUseSmartHint}
            >
              <Lightbulb size={22} aria-hidden="true" />
              <span className="powerup-badge" aria-hidden="true">
                {hintsLeft}
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {boardDrag.draggingShape ? (
        <DragGhost drag={boardDrag.draggingShape} ghostRef={boardDrag.dragGhostRef} />
      ) : null}

      {gameOver && !isPreparingBonus ? (
        <GameOverModal
          lang={progress.lang}
          mode={gameMode}
          dateKey={todayKey}
          score={score}
          highScore={activeBestDisplay}
          bestCombo={runBestCombo}
          linesCleared={runLinesCleared}
          hasRevived={hasRevived}
          challengeTarget={gameMode === 'classic' ? challengeTarget : null}
          onRevive={() => {
            setBonusPowerupTarget(null);
            setIsPreparingBonus(true);
            setBonusTimer(5);
          }}
          onRestart={resetGame}
          onShareChallenge={() => void copyChallengeLink()}
          onReturnToMenu={handleReturnToMenu}
        />
      ) : null}

      {tutorialComplete ? (
        <Modal
          title={<><Trophy size={24} aria-hidden="true" /><span>{copy.tutorialCongratsTitle}</span></>}
          subtitle={copy.tutorialCongratsDesc}
          closeLabel={copy.closeLabel}
          dismissible={false}
          actions={
            <button
              type="button"
              className="btn-play-huge"
              onClick={() => {
                setTutorialComplete(false);
                startPlaying();
              }}
            >
              <Play size={22} fill="currentColor" aria-hidden="true" />
              <span>{copy.tutorialPlayBtn}</span>
            </button>
          }
        >
          <p className="modal-note">{copy.tutorialKeyboardHint}</p>
        </Modal>
      ) : null}

      {showTutorialIntro ? (
        <TutorialModal lang={progress.lang} onClose={() => setShowTutorialIntro(false)} />
      ) : null}
      {isPreparingBonus ? (
        <ReviveModal
          lang={progress.lang}
          secondsRemaining={bonusTimer}
          targetPowerup={bonusPowerupTarget}
        />
      ) : null}

      {activeModal === 'exit' ? (
        <Modal
          title={<><Home size={22} aria-hidden="true" /><span>{copy.backToMenu}</span></>}
          subtitle={copy.backToMenuDesc}
          closeLabel={copy.closeLabel}
          onClose={() => setActiveModal(null)}
          actions={
            <>
              <button type="button" className="btn-secondary" onClick={() => setActiveModal(null)}>
                {copy.cancel}
              </button>
              <button type="button" className="btn-primary" onClick={handleReturnToMenu}>
                {copy.returnLabel}
              </button>
            </>
          }
        >
          <span className="sr-only">{copy.backToMenuDesc}</span>
        </Modal>
      ) : null}

      {sharedModals}
    </main>
  );
}

export default App;
