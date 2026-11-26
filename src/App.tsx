import { saveLocalLeaderboardEntry } from './utils/localLeaderboard';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Play, Palette, RotateCw, Trash2, Target, Flame, Share2, Swords, Settings, Home, DoorClosed, DoorOpen, Volume2, VolumeX, Vibrate, VibrateOff, Mail, ChevronLeft, ChevronRight, HelpCircle, Globe, Star, Crown, ShieldCheck } from 'lucide-react';
import { 
  GRID_SIZE, createEmptyGrid, 
  getRandomShapes, getRandomShape, canPlaceShape, placeShape, 
  clearFullLines, checkGameOver, rotateShape
} from './utils/gameLogic';
import type { Grid, Shape } from './utils/gameLogic';
import { sounds } from './utils/sounds';
import { setSeed } from './utils/seededRandom';
import { applyReviveClear, getReviveClearCells } from './utils/revive';
import { createEmptyDailyStats, getDailyQuest, getDailyQuestProgress, getLocalDateKey, type DailyQuestStats } from './utils/dailyQuest';
import {
  deserializeWeeklyStats,
  getWeekKey,
  getWeeklyChallenge,
  getWeeklyChallengeProgress,
  type WeeklyChallengeStats,
} from './utils/weeklyChallenge';
import { shouldShowTutorialNudge } from './utils/onboarding';
import { t, type Language } from './utils/i18n';
import { getAvailableThemes, getInitialTheme, getThemeLabel, type Theme } from './utils/theme';
import { getOrCreatePlayerName, resolveEditablePlayerName } from './utils/playerIdentity';
import { getNextReward, getPlayerBadge, getPlayerBadgeLabel } from './utils/rewards';

const Leaderboard = React.lazy(() => import('./components/Leaderboard'));
const Quests = React.lazy(() => import('./components/Quests'));

type DraggingShape = {
  index: number;
  shape: Shape;
  x: number;
  y: number;
  cellWidth: number;
  gap: number;
};

const getDragLiftOffset = () => {
  if (window.innerWidth <= 420) return 28;
  if (window.innerWidth <= 768) return 34;
  return 30;
};

const getDraggedShapePosition = (drag: DraggingShape) => {
  const rows = drag.shape.matrix.length;
  const cols = drag.shape.matrix[0].length;
  const shapeWidth = cols * drag.cellWidth + (cols - 1) * drag.gap;
  const shapeHeight = rows * drag.cellWidth + (rows - 1) * drag.gap;

  return {
    left: drag.x - shapeWidth / 2,
    top: drag.y - shapeHeight - getDragLiftOffset(),
    rows,
    cols,
  };
};

function App() {
  const [grid, setGrid] = useState<Grid>(createEmptyGrid());
  const [shapes, setShapes] = useState<(Shape | null)[]>([]);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'tutorial'>('menu');
  const [clearingCells, setClearingCells] = useState<Map<string, string | null>>(new Map());
  
  // Yeni Özellikler (Kombo, Güçlendiriciler, Görevler)
  const [comboStreak, setComboStreak] = useState(0);
  const [rotateUses, setRotateUses] = useState(() => parseInt(localStorage.getItem('bb_rotate_uses') || '3'));
  const [trashUses, setTrashUses] = useState(() => parseInt(localStorage.getItem('bb_trash_uses') || '3'));
  
  const [blocksPlaced, setBlocksPlaced] = useState(() => parseInt(localStorage.getItem('bb_blocks') || '0'));
  const [showQuests, setShowQuests] = useState(false);
  
  // V2: Animasyon ve UI Durumları
  const [isShaking, setIsShaking] = useState(false);
  const [floatingTexts, setFloatingTexts] = useState<{id: number, text: string}[]>([]);
  const textIdCounter = useRef(0);
  
  // V3: Temalar & Liderlik Tablosu
  const [theme, setTheme] = useState<Theme>(() => getInitialTheme(localStorage.getItem('bb_theme')));
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  
  // V2: XP ve Meydan Okuma
  const [xp, setXp] = useState(() => parseInt(localStorage.getItem('bb_xp') || '0'));
  const [playerName, setPlayerName] = useState(() => getOrCreatePlayerName(localStorage));
  const [challengeTarget, setChallengeTarget] = useState<{ seed: number, score: number } | null>(null);
  const [mySeed, setMySeed] = useState<number | null>(null);
  
  // V4: Auth & Settings
  const [user, setUser] = useState<any>(null);
  const [isSoundEnabled, setIsSoundEnabled] = useState(localStorage.getItem('bb_sound') !== 'false');
  const [isHapticsEnabled, setIsHapticsEnabled] = useState(localStorage.getItem('bb_haptics') !== 'false');
  const [showSettings, setShowSettings] = useState(false);
  const [showContact, setShowContact] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [pendingScoreToSave, setPendingScoreToSave] = useState<number | null>(null);
  
  // Dil Durumu (Varsayılan olarak sistem dili, değilse İngilizce)
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('bb_lang');
    if (saved === 'tr' || saved === 'en') return saved;
    const sysLang = navigator.language.toLowerCase();
    return sysLang.startsWith('tr') ? 'tr' : 'en';
  });

  // V8: Revive & Tutorial
  const [hasRevived, setHasRevived] = useState(false);
  const [bonusPowerupTarget, setBonusPowerupTarget] = useState<'rotate'|'trash'|null>(null);
  const [isPreparingBonus, setIsPreparingBonus] = useState(false);
  const [bonusTimer, setBonusTimer] = useState(5);
  // showTutorial state'i artık bir game state olduğu için bunu siliyoruz.
  const [tutorialComplete, setTutorialComplete] = useState(false);
  const [showTutorialIntro, setShowTutorialIntro] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(1);
  const [todayKey] = useState(() => getLocalDateKey());
  const dailyQuest = getDailyQuest(todayKey);
  const [dailyStats, setDailyStats] = useState<DailyQuestStats>(() => {
    const saved = localStorage.getItem(`bb_daily_stats_${getLocalDateKey()}`);
    if (!saved) return createEmptyDailyStats();
    try {
      return { ...createEmptyDailyStats(), ...JSON.parse(saved) };
    } catch {
      return createEmptyDailyStats();
    }
  });
  const [dailyRewardClaimed, setDailyRewardClaimed] = useState(() => localStorage.getItem(`bb_daily_claimed_${dailyQuest.id}`) === 'true');
  const [weekKey] = useState(() => getWeekKey());
  const weeklyChallenge = getWeeklyChallenge(weekKey);
  const [weeklyStats, setWeeklyStats] = useState<WeeklyChallengeStats>(() => (
    deserializeWeeklyStats(localStorage.getItem(`bb_weekly_stats_${weekKey}`))
  ));
  const [weeklyRewardClaimed, setWeeklyRewardClaimed] = useState(() => localStorage.getItem(`bb_weekly_claimed_${weeklyChallenge.id}`) === 'true');
  const [tutorialSeen, setTutorialSeen] = useState(() => localStorage.getItem('bb_tutorial_seen') === 'true');
  const [gamesStarted, setGamesStarted] = useState(() => parseInt(localStorage.getItem('bb_games_started') || '0', 10));
  const dailyProgress = getDailyQuestProgress(dailyQuest, dailyStats);
  const weeklyProgress = getWeeklyChallengeProgress(weeklyChallenge, weeklyStats);
  const showFirstRunNudge = shouldShowTutorialNudge({ tutorialSeen, gamesStarted });

  const getLevelInfo = useCallback((currentXp: number) => {
    let level = 1;
    let xpNeeded = 100;
    let accumulated = 0;
    while (currentXp >= accumulated + xpNeeded) {
      accumulated += xpNeeded;
      level++;
      xpNeeded = Math.floor(xpNeeded * 1.5);
    }
    const currentLevelXp = currentXp - accumulated;
    const progress = (currentLevelXp / xpNeeded) * 100;
    
    let title = t[lang].rankRookie;
    if (level >= 5) title = t[lang].rankBreaker;
    if (level >= 10) title = t[lang].rankMaster;
    if (level >= 20) title = t[lang].rankLegend;
    if (level >= 50) title = t[lang].rankGod;
    
    return { level, title, progress, currentLevelXp, xpNeeded };
  }, [lang]);

  const gridRef = useRef<HTMLDivElement>(null);
  const dragGhostRef = useRef<HTMLDivElement>(null);
  const dragLatestRef = useRef<DraggingShape | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const dragGridRectRef = useRef<DOMRect | null>(null);

  // Sürükleme State'i
  const [draggingShape, setDraggingShape] = useState<DraggingShape | null>(null);
  
  const [hoverPos, setHoverPos] = useState<{ row: number; col: number } | null>(null);

  useEffect(() => {
    // Challenge kontrolü
    const urlParams = new URLSearchParams(window.location.search);
    const cSeed = urlParams.get('challenge');
    const cScore = urlParams.get('score');
    if (cSeed && cScore) {
      setChallengeTarget({ seed: parseInt(cSeed), score: parseInt(cScore) });
    } else {
      const newSeed = Date.now();
      setMySeed(newSeed);
      setSeed(newSeed);
    }

    setShapes(getRandomShapes(3));
    const saved = localStorage.getItem('blockBlastHighScore');
    if (saved) setHighScore(parseInt(saved, 10));

    // Auth Listener
    let isMounted = true;
    let unsubscribe = () => {};
    Promise.all([
      import('./utils/firebase'),
      import('firebase/auth'),
    ]).then(([firebase, authModule]) => {
      if (!isMounted) return;
      unsubscribe = authModule.onAuthStateChanged(firebase.auth, async (currentUser) => {
        setUser(currentUser);
        if (currentUser) {
          const progress = await firebase.getUserProgress(currentUser.uid);
          if (progress) {
            setXp(progress.xp || 0);
            setBlocksPlaced(progress.blocksPlaced || 0);
            if (progress.name) {
              localStorage.setItem('blockBlastPlayerName', progress.name);
              setPlayerName(progress.name);
            }
          }
        }
      });
    });

    const initSound = () => {
      sounds.init();
      window.removeEventListener('pointerdown', initSound);
    };
    window.addEventListener('pointerdown', initSound);
    
    return () => {
      isMounted = false;
      unsubscribe();
      window.removeEventListener('pointerdown', initSound);
    };
  }, []);

  useEffect(() => {
    if (user) {
      import('./utils/firebase').then(({ saveUserProgress }) => {
        saveUserProgress(user.uid, { name: playerName, xp, blocksPlaced });
      });
    }
  }, [user, xp, blocksPlaced, playerName]);

  useEffect(() => {
    sounds.enabled = isSoundEnabled;
    localStorage.setItem('bb_sound', isSoundEnabled.toString());
  }, [isSoundEnabled]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('bb_theme', theme);
  }, [theme]);

  // Sync Powerups to LocalStorage
  useEffect(() => {
    localStorage.setItem('bb_rotate_uses', rotateUses.toString());
  }, [rotateUses]);
  
  useEffect(() => {
    localStorage.setItem('bb_trash_uses', trashUses.toString());
  }, [trashUses]);

  // Daily Powerup Reset
  useEffect(() => {
    const today = getLocalDateKey();
    const lastDate = localStorage.getItem('bb_last_powerup_date');
    if (lastDate !== today) {
      localStorage.setItem('bb_last_powerup_date', today);
      if (lastDate !== null) { // Sadece tamamen yeni oyuncu degilse
        setRotateUses(p => p + 3);
        setTrashUses(p => p + 3);
      }
    }
  }, []);

  // Level Up Reward Logic
  useEffect(() => {
    const currentLevelInfo = getLevelInfo(xp);
    const lastRewarded = parseInt(localStorage.getItem('bb_last_rewarded_level') || '1');
    if (currentLevelInfo.level > lastRewarded) {
      localStorage.setItem('bb_last_rewarded_level', currentLevelInfo.level.toString());
      if (lastRewarded !== 1 || xp > 0) { // İlk açılışta gereksiz tetiklenmeyi önle
        setRotateUses(p => p + 2);
        setTrashUses(p => p + 2);
        addFloatingText(lang === 'tr' ? 'SEVİYE ATLANDI! +2 GÜÇLENDİRİCİ' : 'LEVEL UP! +2 POWERUPS');
        sounds.playCombo();
      }
    }
  }, [xp, lang, getLevelInfo]);

  useEffect(() => {
    let interval: any;
    if (isPreparingBonus && bonusTimer > 0) {
      interval = setInterval(() => {
        setBonusTimer(prev => prev - 1);
      }, 1000);
    } else if (isPreparingBonus && bonusTimer === 0) {
      setIsPreparingBonus(false);
      
      if (bonusPowerupTarget) {
        if (bonusPowerupTarget === 'rotate') setRotateUses(p => p + 1);
        if (bonusPowerupTarget === 'trash') setTrashUses(p => p + 1);
        setBonusPowerupTarget(null);
        addFloatingText(lang === 'tr' ? '+1 GÜÇLENDİRİCİ' : '+1 POWERUP');
        sounds.playCombo();
      } else {
        setHasRevived(true);
        setGameOver(false);
        const cellsToClear = getReviveClearCells(grid);
        
        if (cellsToClear.length > 0) {
          const map = new Map(); cellsToClear.forEach(c => map.set(c, '#FFD166')); setClearingCells(map);
          addFloatingText(lang === 'tr' ? 'SON ŞANS!' : 'LAST CHANCE!');
          sounds.playCrush();
          triggerShake();
          if (isHapticsEnabled && navigator.vibrate) navigator.vibrate([80, 40, 120]);
          confetti({
            particleCount: Math.min(80, cellsToClear.length * 4),
            spread: 75,
            origin: { y: 0.55 },
            ticks: 110,
            colors: ['#66f2d5', '#ffd166', '#ff7a88', '#9d7bff']
          });
          setTimeout(() => {
            setGrid(prev => applyReviveClear(prev, cellsToClear));
            setClearingCells(new Map());
          }, 420);
        }
      }
    }
    return () => clearInterval(interval);
  }, [isPreparingBonus, bonusTimer, grid, isHapticsEnabled, bonusPowerupTarget, lang]);

  useEffect(() => {
    localStorage.setItem('bb_haptics', isHapticsEnabled.toString());
  }, [isHapticsEnabled]);

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('bb_theme', theme);
  }, [theme]);

  const addFloatingText = (text: string) => {
    const id = textIdCounter.current++;
    setFloatingTexts(prev => [...prev, { id, text }]);
    setTimeout(() => {
      setFloatingTexts(prev => prev.filter(t => t.id !== id));
    }, 500);
  };

  const triggerShake = () => {
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 100);
  };

  const updateDailyStats = (updater: (stats: DailyQuestStats) => DailyQuestStats) => {
    setDailyStats(prev => {
      const next = updater(prev);
      localStorage.setItem(`bb_daily_stats_${todayKey}`, JSON.stringify(next));
      return next;
    });
  };

  const updateWeeklyStats = (updater: (stats: WeeklyChallengeStats) => WeeklyChallengeStats) => {
    setWeeklyStats(prev => {
      const next = updater(prev);
      localStorage.setItem(`bb_weekly_stats_${weekKey}`, JSON.stringify(next));
      return next;
    });
  };

  const claimDailyReward = () => {
    if (!dailyProgress.completed || dailyRewardClaimed) return;
    const nextXp = xp + 250;
    setXp(nextXp);
    localStorage.setItem('bb_xp', nextXp.toString());
    setDailyRewardClaimed(true);
    localStorage.setItem(`bb_daily_claimed_${dailyQuest.id}`, 'true');
    addFloatingText('+250 XP');
    sounds.playCombo();
  };

  const claimWeeklyReward = () => {
    if (!weeklyProgress.completed || weeklyRewardClaimed) return;
    const { reward } = weeklyChallenge;
    const nextXp = xp + reward.xp;
    setXp(nextXp);
    setRotateUses(prev => prev + reward.rotate);
    setTrashUses(prev => prev + reward.trash);
    localStorage.setItem('bb_xp', nextXp.toString());
    setWeeklyRewardClaimed(true);
    localStorage.setItem(`bb_weekly_claimed_${weeklyChallenge.id}`, 'true');
    addFloatingText(lang === 'tr' ? 'HAFTALIK ÖDÜL!' : 'WEEKLY REWARD!');
    sounds.playCombo();
  };

  const startPlaying = () => {
    resetGame();
    const nextGamesStarted = gamesStarted + 1;
    setGamesStarted(nextGamesStarted);
    localStorage.setItem('bb_games_started', nextGamesStarted.toString());
    setGameState('playing');
    sounds.playPop();
  };

  const signInWithGoogle = async () => {
    const [{ auth, googleProvider }, { signInWithPopup }] = await Promise.all([
      import('./utils/firebase'),
      import('firebase/auth'),
    ]);
    await signInWithPopup(auth, googleProvider);
  };

  const signOutUser = async () => {
    const [{ auth }, { signOut }] = await Promise.all([
      import('./utils/firebase'),
      import('firebase/auth'),
    ]);
    await signOut(auth);
  };

  const openNameModal = (scoreToSave: number | null = null) => {
    setNameDraft(playerName);
    setPendingScoreToSave(scoreToSave);
    setShowNameModal(true);
  };

  const saveNameModal = () => {
    const finalName = resolveEditablePlayerName(nameDraft, playerName);
    localStorage.setItem('blockBlastPlayerName', finalName);
    setPlayerName(finalName);
    setShowNameModal(false);

    if (pendingScoreToSave !== null) {
      saveLocalLeaderboardEntry(localStorage, finalName, pendingScoreToSave, readCurrentBlocksPlaced());
      setPendingScoreToSave(null);
    }
  };

  const readCurrentBlocksPlaced = () => parseInt(localStorage.getItem('bb_blocks') || `${blocksPlaced}`, 10);

  const copyChallengeLink = async () => {
    const link = `${window.location.origin}?challenge=${mySeed}&score=${score}`;
    try {
      await navigator.clipboard.writeText(link);
      addFloatingText(lang === 'tr' ? 'LİNK KOPYALANDI!' : 'LINK COPIED!');
    } catch {
      addFloatingText(lang === 'tr' ? 'KOPYALANAMADI' : 'COPY FAILED');
    }
  };

  const renderPlayerBadge = () => {
    const badge = getPlayerBadge(blocksPlaced);
    if (!badge) return null;
    const label = getPlayerBadgeLabel(badge, lang);

    if (badge === 'gold-crown') {
      return (
        <span className="player-badge player-badge-gold" title={label} aria-label={label}>
          <Crown size={20} fill="currentColor" />
        </span>
      );
    }

    return (
      <span className="player-badge player-badge-silver" title={label} aria-label={label}>
        <Star size={19} fill="currentColor" />
      </span>
    );
  };

  const handlePointerDown = (e: React.PointerEvent, index: number, shape: Shape | null) => {
    if (!shape || gameOver || !gridRef.current) return;
    
    const gridRect = gridRef.current.getBoundingClientRect();
    const styles = window.getComputedStyle(gridRef.current);
    const gap = Number.parseFloat(styles.columnGap || styles.gap || '0') || (window.innerWidth >= 768 ? 4 : 3);
    const cellWidth = (gridRect.width - (GRID_SIZE - 1) * gap) / GRID_SIZE;
    const dragState = {
      index,
      shape,
      x: e.clientX,
      y: e.clientY,
      cellWidth,
      gap,
    };

    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragGridRectRef.current = gridRect;
    dragLatestRef.current = dragState;

    setDraggingShape(dragState);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragLatestRef.current;
    const gridRect = dragGridRectRef.current;
    if (!drag || !gridRect) return;

    const nextDrag = { ...drag, x: e.clientX, y: e.clientY };
    dragLatestRef.current = nextDrag;

    if (dragFrameRef.current === null) {
      dragFrameRef.current = requestAnimationFrame(() => {
        dragFrameRef.current = null;
        const latest = dragLatestRef.current;
        const ghost = dragGhostRef.current;
        if (!latest || !ghost) return;
        const { left, top } = getDraggedShapePosition(latest);
        ghost.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      });
    }

    const { cellWidth, gap, shape } = nextDrag;
    
    const rows = shape.matrix.length;
    const cols = shape.matrix[0].length;
    
    const shapeWidth = cols * cellWidth + (cols - 1) * gap;
    const shapeHeight = rows * cellWidth + (rows - 1) * gap;
    
    const shapeLeft = e.clientX - shapeWidth / 2;
    const shapeTop = e.clientY - shapeHeight - getDragLiftOffset();
    
    const relativeX = shapeLeft - gridRect.left;
    const relativeY = shapeTop - gridRect.top;
    
    const col = Math.round(relativeX / (cellWidth + gap));
    const row = Math.round(relativeY / (cellWidth + gap));
    const isNearBoard =
      relativeX > -shapeWidth &&
      relativeY > -shapeHeight &&
      relativeX < gridRect.width + shapeWidth &&
      relativeY < gridRect.height + shapeHeight;
    const nextHover = isNearBoard ? { row, col } : null;
    
    setHoverPos(prev => {
      if (!prev && !nextHover) return prev;
      if (prev && nextHover && prev.row === nextHover.row && prev.col === nextHover.col) return prev;
      return nextHover;
    });
  };

  const handlePointerUp = () => {
    const activeDrag = dragLatestRef.current || draggingShape;
    if (!activeDrag) return;
    
    if (hoverPos) {
      const { row: boardRow, col: boardCol } = hoverPos;
      const { shape, index } = activeDrag;
      
      if (gameState === 'tutorial') {
        let valid = false;
        if (tutorialStep === 1 && boardRow === 3 && boardCol === 3) valid = true;
        if (tutorialStep === 2 && boardRow === 6 && boardCol === 2) valid = true;
        if (tutorialStep === 3 && boardRow === 4 && boardCol === 3) valid = true;
        
        if (!valid) {
          // Eğitim modunda sadece belirlenen noktaya bırakılabilir
          dragLatestRef.current = null;
          dragGridRectRef.current = null;
          setDraggingShape(null);
          setHoverPos(null);
          return;
        }
      }

      if (canPlaceShape(grid, shape, boardRow, boardCol)) {
        if (isHapticsEnabled && navigator.vibrate) navigator.vibrate(30);
        setBlocksPlaced(prev => {
          const val = prev + 1;
          localStorage.setItem('bb_blocks', val.toString());
          return val;
        });

        let newGrid = placeShape(grid, shape, boardRow, boardCol);
        
        sounds.playPop();
        
        const newShapes = [...shapes];
        newShapes[index] = null;
        
        let blocks = 0;
        shape.matrix.forEach(r => r.forEach(c => blocks += c ? 1 : 0));
        let baseScore = blocks * 25; // Skor 10'dan 25'e çıkarıldı
        let newScore = score + baseScore;
        
        const { newGrid: clearedGrid, clearedCount, clearedRows, clearedCols } = clearFullLines(newGrid);
        
        // XP Kazanımı (Blok Başına 10 XP)
        setXp(prev => {
          const newXp = prev + 10;
          localStorage.setItem('bb_xp', newXp.toString());
          return newXp;
        });
        
        if (clearedCount > 0) {
          if (isHapticsEnabled && navigator.vibrate) navigator.vibrate([100, 50, 100]);
          setComboStreak(prev => prev + 1);
          
          const multiplier = clearedCount > 1 ? clearedCount : 1;
          const comboBonus = comboStreak + 1;
          const pointsEarned = clearedCount * 250 * multiplier * comboBonus;
          
          newScore += pointsEarned;
          
          // Satır patlatma için Bonus XP (Satır başına 100 * Çarpan)
          setXp(prev => {
            const newXp = prev + (clearedCount * 100 * multiplier);
            localStorage.setItem('bb_xp', newXp.toString());
            return newXp;
          });
          
          sounds.playCrush();
          if (comboStreak + 1 > 1) {
            addFloatingText(`COMBO x${comboStreak + 1}!`);
          } else if (clearedCount >= 2) {
            addFloatingText(clearedCount === 2 ? (lang === 'tr' ? 'HARİKA!' : 'GREAT!') : (lang === 'tr' ? 'MÜKEMMEL!' : 'PERFECT!'));
          }
          triggerShake();
          

          // Tutorial transition is now handled below outside the cleared check

          const clearing = new Map<string, string | null>();
          clearedRows.forEach(r => {
            for(let c=0; c<GRID_SIZE; c++) clearing.set(`${r}-${c}`, newGrid[r][c]);
          });
          clearedCols.forEach(c => {
            for(let r=0; r<GRID_SIZE; r++) clearing.set(`${r}-${c}`, newGrid[r][c]);
          });
          setClearingCells(clearing);
          setTimeout(() => setClearingCells(new Map()), 520);
          
          newGrid = clearedGrid;
        } else {
          setComboStreak(0);
        }
        
        setGrid(newGrid);
        setScore(newScore);
        updateDailyStats(prev => ({
          blocksPlaced: prev.blocksPlaced + 1,
          linesCleared: prev.linesCleared + clearedCount,
          bestScore: Math.max(prev.bestScore, newScore),
        }));
        updateWeeklyStats(prev => ({
          ...prev,
          linesCleared: prev.linesCleared + clearedCount,
        }));
        if (newScore > highScore) {
          setHighScore(newScore);
          localStorage.setItem('blockBlastHighScore', newScore.toString());
        }
        
        if (gameState === 'tutorial') {
          // Eğitim modundaysa, adım geçişini ayarla ve rastgele şekil üretme
          setTimeout(() => {
            if (tutorialStep === 1) setupTutorialStep(2);
            else if (tutorialStep === 2) setupTutorialStep(3);
            else if (tutorialStep === 3) setTutorialComplete(true);
          }, clearedCount > 0 ? 800 : 300); // Patlama varsa 800ms, yoksa 300ms bekle
          
          // Mevcut şekli kaybet ama yeni rastgele şekiller ÜRETME
          setShapes(newShapes);
        } else {
          if (newShapes.every(s => s === null)) {
            const nextShapes = getRandomShapes(3, newGrid);
            setShapes(nextShapes);
            if (checkGameOver(newGrid, nextShapes)) handleGameOver(newScore);
          } else {
            setTimeout(() => {
              if (checkGameOver(newGrid, newShapes)) handleGameOver(newScore);
            }, 100);
            setShapes(newShapes);
          }
        }
      }
    }
    
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current);
      dragFrameRef.current = null;
    }
    dragLatestRef.current = null;
    dragGridRectRef.current = null;
    setDraggingShape(null);
    setHoverPos(null);
  };

  const handleGameOver = (finalScore: number) => {
    setGameOver(true);
    updateWeeklyStats(prev => ({
      ...prev,
      gamesPlayed: prev.gamesPlayed + 1,
      scoreTotal: prev.scoreTotal + Math.max(0, finalScore),
    }));
    if (finalScore > 0) {
      setTimeout(() => {
        const savedName = getOrCreatePlayerName(localStorage);
        setPlayerName(savedName);
        saveLocalLeaderboardEntry(localStorage, savedName, finalScore, readCurrentBlocksPlaced());
      }, 500);
    }
  };

  const resetGame = () => {
    setGrid(createEmptyGrid());
    setShapes(getRandomShapes(3));
    setScore(0);
    setGameOver(false);
    setComboStreak(0);
    // setRotateUses(3); (No longer reset on game over)
    // setTrashUses(3);
    setHasRevived(false);
  };

  const setupTutorialStep = (step: number) => {
    setTutorialStep(step);
    if (step === 1) {
      setGrid(createEmptyGrid());
      const tutShape = { matrix: [[true, true], [true, true]], color: 'var(--color-2)' };
      setShapes([null, tutShape, null]);
    } else if (step === 2) {
      const tGrid = createEmptyGrid();
      for (let c = 0; c < GRID_SIZE; c++) {
        if (c < 2 || c > 4) tGrid[6][c] = 'var(--color-1)';
      }
      setGrid(tGrid);
      const tutShape = { matrix: [[true, true, true]], color: 'var(--color-4)' };
      setShapes([null, tutShape, null]);
    } else if (step === 3) {
      const tGrid = createEmptyGrid();
      // Row 6 full except cols 3,4,5
      for (let c = 0; c < GRID_SIZE; c++) {
        if (c < 3 || c > 5) tGrid[6][c] = 'var(--color-5)';
      }
      // Col 4 full except rows 4,5,6
      for (let r = 0; r < GRID_SIZE; r++) {
        if (r < 4 || r > 6) tGrid[r][4] = 'var(--color-6)';
      }
      setGrid(tGrid);
      const tutShape = { matrix: [[true, true, true], [true, true, true], [true, true, true]], color: 'var(--color-3)' };
      setShapes([null, tutShape, null]);
    }
  };

  const startTutorial = () => {
    sounds.playPop();
    setTutorialSeen(true);
    localStorage.setItem('bb_tutorial_seen', 'true');
    setGameState('tutorial');
    setTutorialComplete(false);
    setShowTutorialIntro(true);
    setScore(0);
    setupTutorialStep(1);
  };
  const renderSettingsModal = () => {
    if (!showSettings) return null;
    return (
      <div className="modal-overlay" style={{zIndex: 1000}} onClick={() => setShowSettings(false)}>
        <div className="modal-content settings-modal" onClick={e => e.stopPropagation()} style={{ width: '90%', maxWidth: 320, textAlign: 'center' }}>
          <h2 style={{marginTop: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8}}>
            <Settings size={28} color="#00ffcc" /> {t[lang].settings}
          </h2>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, margin: '24px 0 16px', padding: '16px', background: 'rgba(255,255,255,0.1)', borderRadius: 12 }}>
            <span style={{ fontSize: 16, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><ShieldCheck size={18}/> {lang === 'tr' ? 'Gizlilik' : 'Privacy'}</span>
            <a
              href="/privacy.html"
              target="_blank"
              rel="noreferrer"
              style={{ color: '#00ffcc', fontSize: 14, fontWeight: 700, textDecoration: 'none' }}
            >
              {lang === 'tr' ? 'Gizlilik politikasını aç' : 'Open privacy policy'}
            </a>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, margin: '0 0 16px', padding: '16px', background: 'rgba(255,255,255,0.1)', borderRadius: 12 }}>
            <span style={{ fontSize: 16, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><Palette size={18}/> {t[lang].themeSelection}</span>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button aria-label={lang === "tr" ? "Önceki tema" : "Previous theme"} onClick={(e) => {
                e.stopPropagation();
                const themes = getAvailableThemes(blocksPlaced);
                const nextIndex = themes.indexOf(theme) === 0 ? themes.length - 1 : themes.indexOf(theme) - 1;
                setTheme(themes[nextIndex]);
              }} style={{ background: 'transparent', border: 'none', color: 'white', cursor: 'pointer' }}>
                <ChevronLeft size={24} />
              </button>
              <span style={{ fontSize: 14, fontWeight: 'bold' }}>{getThemeLabel(theme, lang).toUpperCase()}</span>
              <button aria-label={lang === "tr" ? "Sonraki tema" : "Next theme"} onClick={(e) => {
                e.stopPropagation();
                const themes = getAvailableThemes(blocksPlaced);
                const nextIndex = (themes.indexOf(theme) + 1) % themes.length;
                setTheme(themes[nextIndex]);
              }} style={{ background: 'transparent', border: 'none', color: 'white', cursor: 'pointer' }}>
                <ChevronRight size={24} />
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.2)', padding: '16px', borderRadius: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <Globe color="#a78bfa" size={20} />
                      <span style={{ fontSize: '16px' }}>{t[lang].language}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', background: 'rgba(0,0,0,0.3)', padding: '4px', borderRadius: '8px' }}>
                      <button 
                        onClick={() => { setLang('tr'); localStorage.setItem('bb_lang', 'tr'); }} 
                        style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', background: lang === 'tr' ? '#a78bfa' : 'transparent', color: lang === 'tr' ? 'black' : 'white', cursor: 'pointer', fontWeight: 'bold' }}
                      >
                        TR
                      </button>
                      <button 
                        onClick={() => { setLang('en'); localStorage.setItem('bb_lang', 'en'); }} 
                        style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', background: lang === 'en' ? '#a78bfa' : 'transparent', color: lang === 'en' ? 'black' : 'white', cursor: 'pointer', fontWeight: 'bold' }}
                      >
                        EN
                      </button>
                    </div>
                  </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 16px', padding: '16px', background: 'rgba(255,255,255,0.1)', borderRadius: 12 }}>
            <span style={{ fontSize: 18, fontWeight: 600 }}>{t[lang].sound}</span>
            <button aria-label={t[lang].sound} aria-pressed={isSoundEnabled} onClick={() => setIsSoundEnabled(!isSoundEnabled)} style={{ background: 'none', border: 'none', cursor: 'pointer', transition: 'transform 0.2s' }} onMouseOver={e => e.currentTarget.style.transform='scale(1.2)'} onMouseOut={e => e.currentTarget.style.transform='scale(1)'}>
              {isSoundEnabled ? <Volume2 size={28} color="#00ffcc" /> : <VolumeX size={28} color="#ff4444" />}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '0 0 24px', padding: '16px', background: 'rgba(255,255,255,0.1)', borderRadius: 12 }}>
            <span style={{ fontSize: 18, fontWeight: 600 }}>{t[lang].haptics}</span>
            <button aria-label={t[lang].haptics} aria-pressed={isHapticsEnabled} onClick={() => setIsHapticsEnabled(!isHapticsEnabled)} style={{ background: 'none', border: 'none', cursor: 'pointer', transition: 'transform 0.2s' }} onMouseOver={e => e.currentTarget.style.transform='scale(1.2)'} onMouseOut={e => e.currentTarget.style.transform='scale(1)'}>
              {isHapticsEnabled ? <Vibrate size={28} color="#00ffcc" /> : <VibrateOff size={28} color="#ff4444" />}
            </button>
          </div>

          <button className="btn-restart" onClick={() => setShowSettings(false)} style={{ width: '100%', padding: '16px', fontSize: 18, borderRadius: 16 }}>
            {t[lang].saveAndClose}
          </button>
        </div>
      </div>
    );
  };

  const renderNameModal = () => {
    if (!showNameModal) return null;

    return (
      <div className="modal-overlay" style={{ zIndex: 10000 }} onClick={() => {
        setShowNameModal(false);
        setPendingScoreToSave(null);
      }}>
        <div className="modal-content name-modal" onClick={e => e.stopPropagation()} style={{ width: '90%', maxWidth: 340, textAlign: 'center' }}>
          <h2 style={{ marginTop: 0, color: '#00ffcc' }}>
            {pendingScoreToSave === null
              ? (lang === 'tr' ? 'Kullanıcı Adı' : 'Player Name')
              : t[lang].lbSubmit}
          </h2>
          <p style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14, lineHeight: 1.45, marginBottom: 18 }}>
            {pendingScoreToSave === null
              ? (lang === 'tr' ? 'Liderlik tablosunda görünecek adını seç.' : 'Choose the name shown on the leaderboard.')
              : (lang === 'tr' ? 'Oyun bitti. Liderlik tablosunda görünecek adını yaz.' : 'Game over. Enter the name shown on the leaderboard.')}
          </p>
          <input
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            maxLength={18}
            autoFocus
            placeholder={lang === 'tr' ? 'Oyuncu adı' : 'Player name'}
            style={{
              width: '100%',
              padding: '14px 16px',
              borderRadius: 14,
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(0,0,0,0.28)',
              color: 'white',
              fontSize: 16,
              fontFamily: 'Outfit, sans-serif',
              marginBottom: 16,
              outline: 'none',
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveNameModal();
            }}
          />
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="btn-restart"
              onClick={() => {
                setShowNameModal(false);
                setPendingScoreToSave(null);
              }}
              style={{ flex: 1, padding: '12px 14px', background: 'rgba(255,255,255,0.12)' }}
            >
              {t[lang].close}
            </button>
            <button className="btn-restart" onClick={saveNameModal} style={{ flex: 1, padding: '12px 14px' }}>
              {pendingScoreToSave === null ? (lang === 'tr' ? 'KAYDET' : 'SAVE') : t[lang].lbSubmitBtn.toUpperCase()}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderExitConfirm = () => {
    if (!showExitConfirm) return null;

    return (
      <div className="modal-overlay" style={{ zIndex: 10000 }} onClick={() => setShowExitConfirm(false)}>
        <div className="modal-content confirm-modal" onClick={e => e.stopPropagation()} style={{ width: '90%', maxWidth: 340, textAlign: 'center' }}>
          <Home size={42} color="#FFD166" style={{ marginBottom: 12 }} />
          <h2 style={{ margin: '0 0 10px' }}>{lang === 'tr' ? 'Ana Menüye Dön?' : 'Return to Menu?'}</h2>
          <p style={{ color: 'rgba(255,255,255,0.72)', fontSize: 14, lineHeight: 1.45, marginBottom: 22 }}>
            {lang === 'tr'
              ? 'Mevcut oyun skorun sıfırlanacak.'
              : 'Your current run score will be reset.'}
          </p>
          <div className="confirm-actions" style={{ display: 'flex', gap: 10 }}>
            <button
              className="btn-restart"
              onClick={() => setShowExitConfirm(false)}
              style={{ flex: 1, padding: '12px 14px', background: 'rgba(255,255,255,0.12)' }}
            >
              {t[lang].close}
            </button>
            <button
              className="btn-restart"
              onClick={() => {
                setShowExitConfirm(false);
                setGameState('menu');
              }}
              style={{ flex: 1, padding: '12px 14px' }}
            >
              {lang === 'tr' ? 'DÖN' : 'RETURN'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const prepareBonusContinue = () => {
    setIsPreparingBonus(true);
    setBonusTimer(5);
  };

  if (gameState === 'menu') {
    const { level, title, progress, currentLevelXp, xpNeeded } = getLevelInfo(xp);
    const nextReward = getNextReward(blocksPlaced);

    return (
      <div className="menu-screen" style={{ width: '100vw', minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px 0' }}>
        
        <div className="menu-profile menu-profile-card" style={{ width: '300px', marginBottom: '24px', textAlign: 'center' }}>
           <h3 style={{ margin: 0, color: 'var(--color-3)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '24px' }}>
             {playerName}
             {renderPlayerBadge()}
             <button onClick={() => openNameModal()} style={{background: 'none', border: 'none', fontSize: '16px', cursor: 'pointer', padding: '4px'}} aria-label={lang === 'tr' ? 'Kullanıcı adını düzenle' : 'Edit player name'}>✏️</button>
           </h3>
           <h4 style={{ margin: '4px 0 8px 0', color: 'rgba(255,255,255,0.8)', fontWeight: 'normal' }}>{t[lang].level} {level} - {title}</h4>
           <div style={{ background: 'rgba(255,255,255,0.1)', height: '12px', borderRadius: '6px', margin: '8px 0', overflow: 'hidden' }}>
             <div style={{ width: `${progress}%`, height: '100%', background: 'linear-gradient(90deg, #ff00cc, #3333ff)', transition: 'width 0.3s' }} />
           </div>
           <small style={{ color: 'rgba(255,255,255,0.5)' }}>{currentLevelXp} / {xpNeeded} XP</small>
        </div>

        <div className="menu-actions" style={{ position: 'absolute', top: 24, right: 24, display: 'flex', gap: 12, zIndex: 50 }}>
          {user ? (
            <button onClick={signOutUser} className="account-gate-btn account-gate-btn-open" aria-label={lang === "tr" ? "Çıkış yap" : "Sign out"} title={lang === "tr" ? "Çıkış yap" : "Sign out"}>
              <DoorOpen size={23} />
            </button>
          ) : (
            <button onClick={signInWithGoogle} className="account-gate-btn account-gate-btn-closed" aria-label={lang === "tr" ? "Google ile giriş yap" : "Sign in with Google"} title={lang === "tr" ? "Google ile giriş yap" : "Sign in with Google"}>
              <DoorClosed size={23} />
            </button>
          )}
          <button className="settings-round-btn" onClick={() => setShowSettings(true)} style={{ width: '52px', height: '52px', padding: 0, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(10px)', transition: 'all 0.3s' }} aria-label={t[lang].settings} title={t[lang].settings} onMouseOver={e => e.currentTarget.style.transform = 'scale(1.1) rotate(45deg)'} onMouseOut={e => e.currentTarget.style.transform = 'scale(1) rotate(0deg)'}>
            <Settings size={23} color="white" />
          </button>
        </div>

        {challengeTarget && (
          <div style={{ background: 'rgba(255,0,0,0.2)', border: '1px solid red', padding: '12px', borderRadius: '8px', marginBottom: '16px', textAlign: 'center' }}>
            <h4 style={{ margin: 0, color: '#ffaaaa' }}><Swords size={16} style={{display:'inline', verticalAlign:'middle', marginRight: 4}}/> {lang === 'tr' ? 'MEYDAN OKUMA' : 'CHALLENGE'}</h4>
            <p style={{ margin: '4px 0 0 0', fontSize: '14px' }}>{lang === 'tr' ? 'Hedef Skor' : 'Target Score'}: <strong style={{fontSize: '18px'}}>{challengeTarget.score}</strong></p>
          </div>
        )}

        <div className="menu-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-color-3)', padding: '22px 18px', borderRadius: '24px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)', width: '90%', maxWidth: '400px', margin: '0 auto' }}>
          <h1 className="game-title blockza-title" style={{ fontSize: '42px', fontWeight: 800, textAlign: 'center', marginBottom: '6px', lineHeight: '1.1' }}>
            <span style={{color: 'var(--color-1)'}}>B</span>
            <span style={{color: 'var(--color-2)'}}>L</span>
            <span style={{color: 'var(--color-3)'}}>O</span>
            <span style={{color: 'var(--color-4)'}}>C</span>
            <span style={{color: 'var(--color-5)'}}>K</span>
            <span style={{color: 'var(--color-6)'}}>Z</span>
            <span style={{color: 'var(--color-1)'}}>A</span>
          </h1>
          <p className="main-subtitle" style={{ color: 'var(--text-secondary)', marginBottom: '18px', fontSize: '17px' }}>{t[lang].blocks}</p>

          <div className="daily-card daily-card-primary">
            <div className="daily-card-header">
              <Target size={16} /> {t[lang].dailyTarget}
            </div>
            <strong>{dailyQuest.title[lang]}</strong>
            <span>{dailyQuest.description[lang]}</span>
            <div className="daily-progress-bar">
              <span style={{ width: `${dailyProgress.percent}%` }} />
            </div>
            <small>{dailyProgress.current} / {dailyQuest.goal} • {dailyQuest.reward}</small>
            {dailyProgress.completed && !dailyRewardClaimed && (
              <button className="daily-claim-btn" onClick={claimDailyReward}>
                {t[lang].claimReward.toUpperCase()}
              </button>
            )}
            {dailyRewardClaimed && <small className="daily-claimed">{t[lang].rewardClaimed}</small>}
          </div>

          <div className="menu-progress-grid compact-summary-grid">
            <div className="metric-card metric-card-weekly">
              <div className="metric-card-header">
                <Flame size={15} /> {lang === 'tr' ? 'Haftalık' : 'Weekly'}
              </div>
              <strong>{weeklyChallenge.title[lang]}</strong>
              <small>{weeklyProgress.current} / {weeklyChallenge.goal}</small>
              <div className="daily-progress-bar weekly-progress-bar">
                <span style={{ width: `${weeklyProgress.percent}%` }} />
              </div>
              {weeklyProgress.completed && !weeklyRewardClaimed ? (
                <button className="mini-claim-btn" onClick={claimWeeklyReward}>
                  {lang === 'tr' ? 'Al' : 'Claim'}
                </button>
              ) : (
                <span className="metric-reward">{weeklyRewardClaimed ? t[lang].rewardClaimed : weeklyChallenge.rewardLabel[lang]}</span>
              )}
            </div>

            {nextReward && (
              <div className="metric-card metric-card-badge">
                <div className="metric-card-header">
                  <Crown size={15} /> {lang === 'tr' ? 'Rozet' : 'Badge'}
                </div>
                <strong>{nextReward.label[lang]}</strong>
                <small>{nextReward.current} / {nextReward.target}</small>
                <div className="daily-progress-bar next-reward-progress">
                  <span style={{ width: `${nextReward.percent}%` }} />
                </div>
                <span className="metric-reward">
                  {lang === 'tr' ? `${nextReward.remaining} blok kaldı` : `${nextReward.remaining} left`}
                </span>
              </div>
            )}
          </div>
          
          <button className="btn-play-huge menu-primary-play" onClick={startPlaying}>
            <Play size={28} fill="currentColor" /> {t[lang].play}
          </button>

          {showFirstRunNudge && (
            <div className="tutorial-nudge">
              <span>İlk kez mi? 30 saniyelik öğreticiyle başla.</span>
              <button onClick={startTutorial}>
                <HelpCircle size={16} /> {lang === 'tr' ? 'ÖĞRETİCİ' : 'TUTORIAL'}
              </button>
            </div>
          )}
          
          <button className="btn-play-huge" style={{ background: 'linear-gradient(45deg, var(--color-2), var(--color-5))', marginTop: 12, padding: '12px 30px', fontSize: 18 }} onClick={startTutorial}>
            <HelpCircle size={20} /> {t[lang].howToPlay}
          </button>
          <div className="menu-button-grid" style={{ display: 'flex', gap: '16px', marginTop: '16px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button 
              onClick={() => setShowLeaderboard(true)}
              className="btn-restart"
              style={{ padding: '12px 20px', fontSize: '14px', display: 'flex', gap: '8px', alignItems: 'center', background: 'linear-gradient(45deg, var(--color-4), var(--color-1))', color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.3)' }}
            >
              <Trophy size={18} /> {t[lang].leaderboard}
            </button>
            <button 
              onClick={() => setShowQuests(true)}
              className="btn-restart"
              style={{ padding: '12px 20px', fontSize: '14px', display: 'flex', gap: '8px', alignItems: 'center', background: 'linear-gradient(45deg, var(--color-5), var(--color-2))', color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.3)' }}
            >
              <Target size={18} /> {t[lang].quests}
            </button>
            <button 
              onClick={() => {
                const themes = getAvailableThemes(blocksPlaced);
                setTheme(themes[(themes.indexOf(theme) + 1) % themes.length]);
              }}
              className="btn-restart"
              style={{ padding: '12px 20px', fontSize: '14px', display: 'flex', gap: '8px', alignItems: 'center', background: 'linear-gradient(45deg, var(--color-6), var(--color-3))', color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.3)' }}
            >
              <Palette size={18} /> {t[lang].theme}
            </button>
            <button 
              onClick={() => setShowContact(true)}
              className="btn-restart"
              style={{ padding: '12px 20px', fontSize: '14px', display: 'flex', gap: '8px', alignItems: 'center', background: 'linear-gradient(45deg, var(--color-1), var(--color-4))', color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.3)' }}
            >
              <Mail size={18} /> {t[lang].contact}
            </button>
          </div>
        </div>

        <React.Suspense fallback={<div className="modal-overlay"><div className="modal-loading">Yükleniyor...</div></div>}>
          {showLeaderboard && <Leaderboard onClose={() => setShowLeaderboard(false)} lang={lang} />}
          {showQuests && <Quests onClose={() => setShowQuests(false)} blocksPlaced={blocksPlaced} lang={lang} />}
        </React.Suspense>
        
        {/* Settings Modal (Called via helper function below) */}
        {renderSettingsModal()}
        {renderNameModal()}


        {/* Contact / Write to Us Modal */}
        {showContact && (
          <div className="modal-overlay" onClick={() => setShowContact(false)}>
            <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: '90%', maxWidth: 350, textAlign: 'center' }}>
              <div style={{ width: 80, height: 80, margin: '0 auto 16px', background: 'linear-gradient(45deg, #118AB2, #06D6A0)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 20px rgba(6,214,160,0.3)' }}>
                <Mail size={40} color="white" />
              </div>
              <h2 style={{marginTop: 0, marginBottom: 16}}>{t[lang].contactUsTitle}</h2>
              <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 15, marginBottom: 24, lineHeight: 1.5 }}>
                {t[lang].contactUsDesc}
              </p>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
                <a href="mailto:help.blockza@gmail.com" className="btn-restart" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, background: 'rgba(255,255,255,0.1)', color: 'white' }}>
                  <Mail size={20} /> help.blockza@gmail.com
                </a>
              </div>

              <button className="btn-restart" onClick={() => setShowContact(false)} style={{ width: '100%' }}>
                {t[lang].contactUsBtn}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }



  return (
    <div 
      className={`game-shell ${comboStreak >= 3 ? 'fire-mode-wrapper' : ''} ${draggingShape ? 'dragging-active' : ''}`}
      style={{ width: '100vw', minHeight: '100dvh', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '8px' }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      <div className="game-container" style={{ transform: isShaking ? 'translate(2px, 2px)' : 'none', position: 'relative' }}>
        
        {/* Top Navbar */}
        <div className="game-topbar" style={{ display: 'flex', justifyContent: 'space-between', width: '100%', padding: '16px 24px', position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50, boxSizing: 'border-box' }}>
          <button 
            aria-label={lang === "tr" ? "Ana menüye dön" : "Return to main menu"}
            onClick={() => {
              setShowExitConfirm(true);
            }} 
            style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: 'white', padding: '12px', borderRadius: '50%', cursor: 'pointer', backdropFilter: 'blur(10px)' }}
          >
            <Home size={24} />
          </button>

          <button 
            aria-label={t[lang].settings}
            onClick={() => setShowSettings(true)}
            style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: 'white', padding: '12px', borderRadius: '50%', cursor: 'pointer', backdropFilter: 'blur(10px)' }}
          >
            <Settings size={24} />
          </button>
        </div>

        <div className="header" style={{ marginTop: '66px' }}>
          <div className="score-box">
            <span className="score-label">{t[lang].score}</span>
            <span className="score-value">{score}</span>
          </div>
          <div className="score-box">
            <span className="score-label">{t[lang].highScore}</span>
            <span className="score-value" style={{ color: 'var(--color-3)' }}>{highScore}</span>
          </div>
        </div>

        {comboStreak >= 3 && (
          <div className="streak-counter">
            <Flame size={24} color="#ffaa00" /> KOMBO x{comboStreak}
          </div>
        )}
        
        <div className={`grid-board ${comboStreak >= 3 ? 'fire-mode' : ''}`} ref={gridRef} style={{ position: 'relative' }}>
          
          <div className="floating-text-container">
            {floatingTexts.map(ft => (
              <div key={ft.id} className="floating-text">{ft.text}</div>
            ))}
          </div>

          {(() => {
            let previewClearedRows = new Set<number>();
            let previewClearedCols = new Set<number>();
            const hoverPlacementValid = !!(draggingShape && hoverPos && canPlaceShape(grid, draggingShape.shape, hoverPos.row, hoverPos.col));
            if (draggingShape && hoverPos) {
              if (hoverPlacementValid) {
                const tempGrid = placeShape(grid, draggingShape.shape, hoverPos.row, hoverPos.col);
                const { clearedRows, clearedCols } = clearFullLines(tempGrid);
                clearedRows.forEach(cr => previewClearedRows.add(cr));
                clearedCols.forEach(cc => previewClearedCols.add(cc));
              }
            }

            return grid.map((row, r) => 
              row.map((cell, c) => {
                let isHoverTarget = false;
                let isValidPlacement = false;
                let isTutorialTarget = false;
              if (gameState === 'tutorial' && !cell) {
                if (tutorialStep === 1 && r >= 3 && r <= 4 && c >= 3 && c <= 4) isTutorialTarget = true;
                if (tutorialStep === 2 && r === 6 && c >= 2 && c <= 4) isTutorialTarget = true;
                if (tutorialStep === 3 && r >= 4 && r <= 6 && c >= 3 && c <= 5) isTutorialTarget = true;
              }
              
              let isPreviewClearing = previewClearedRows.has(r) || previewClearedCols.has(c);
              
              if (draggingShape && hoverPos) {
                const dr = r - hoverPos.row;
                const dc = c - hoverPos.col;
                const mat = draggingShape.shape.matrix;
                if (dr >= 0 && dr < mat.length && dc >= 0 && dc < mat[dr].length) {
                  if (mat[dr][dc]) {
                    isHoverTarget = true;
                    isValidPlacement = hoverPlacementValid;
                  }
                }
              }
              
              const clearedColor = clearingCells.get(`${r}-${c}`);
              const isClearing = !!clearedColor;
              
              return (
                <div 
                  key={`${r}-${c}`}
                  className={`grid-cell ${cell ? 'filled' : ''} ${isClearing ? 'clearing' : ''} ${isHoverTarget ? 'hover-target' : ''} ${isHoverTarget && isValidPlacement ? 'valid-target' : ''} ${isHoverTarget && !isValidPlacement ? 'invalid-target' : ''} ${isPreviewClearing ? 'preview-clearing' : ''} ${isTutorialTarget ? 'tutorial-pulse' : ''}`}
                  style={{ 
                    position: 'relative',
                    backgroundColor: isClearing ? 'transparent' : (cell || (isHoverTarget ? undefined : (isPreviewClearing ? 'rgba(255, 255, 255, 0.15)' : undefined))),
                    boxShadow: isClearing ? 'none' : (cell ? `inset 3px 3px 6px rgba(255,255,255,0.5), inset -3px -3px 6px rgba(0,0,0,0.4), 1px 1px 3px rgba(0,0,0,0.3)` : (isTutorialTarget ? 'inset 0 0 15px rgba(0, 255, 204, 0.8)' : undefined)),
                    border: isTutorialTarget ? '2px dashed #00ffcc' : 'none',
                    filter: isPreviewClearing && cell ? 'brightness(1.5)' : 'none',
                    transform: isPreviewClearing && cell ? 'scale(0.92)' : 'none',
                    transition: draggingShape ? 'none' : 'background-color 80ms ease, transform 80ms ease, filter 80ms ease'
                  }}
                >
                  {isClearing && (
                    <>
                      <div className="crush-ring" />
                      <div className="crush-flash" />
                      {Array.from({ length: 9 }, (_, pieceIndex) => (
                        <div
                          key={pieceIndex}
                          className={`shatter-piece shard-${pieceIndex + 1}`}
                          style={{ backgroundColor: clearedColor && clearedColor.length <= 2 ? `var(--color-${clearedColor})` : (clearedColor || '#FFD166') }}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })
            );
          })()}
          
          {/* Game Over Screen */}
          {gameOver && (
            <div className="game-over-overlay">
              <h2 className="game-over-title">{t[lang].gameOver.toUpperCase()}</h2>
              
              {challengeTarget ? (
                <div style={{textAlign: 'center', marginBottom: '24px'}}>
                  {score > challengeTarget.score ? (
                    <h3 style={{color: '#00ffcc', margin: '0 0 8px 0'}}>{lang === 'tr' ? 'MEYDAN OKUMAYI KAZANDIN!' : 'CHALLENGE WON!'} 🎉</h3>
                  ) : (
                    <h3 style={{color: '#ff4444', margin: '0 0 8px 0'}}>{lang === 'tr' ? 'MEYDAN OKUMAYI KAYBETTİN!' : 'CHALLENGE LOST!'} 😢</h3>
                  )}
                  <p style={{margin: 0, fontSize: '16px'}}>
                    {lang === 'tr' ? 'Senin Skorun' : 'Your Score'}: <strong>{score}</strong>
                    <br/>
                    {lang === 'tr' ? 'Hedef Skor' : 'Target Score'}: <strong>{challengeTarget.score}</strong>
                  </p>
                </div>
              ) : (
                <div style={{textAlign: 'center', marginBottom: '24px'}}>
                  <button className="btn-restart" onClick={() => {
                    copyChallengeLink();
                  }} style={{ background: 'linear-gradient(45deg, #ff9900, #ff0055)', display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 20px', margin: '0 auto' }}>
                    <Share2 size={18} /> {lang === 'tr' ? 'ARKADAŞINA MEYDAN OKU' : 'CHALLENGE A FRIEND'}
                  </button>
                  <small style={{display: 'block', marginTop: '8px', color: 'rgba(255,255,255,0.6)'}}>
                    {lang === 'tr' ? 'Skorunu geçmesi için ona bir link yolla!' : 'Send a link and invite them to beat your score!'}
                  </small>
                </div>
              )}

              <div className="game-over-buttons">
                {!hasRevived && (
                  <button className="btn-bonus" onClick={prepareBonusContinue}>
                    <Star size={18} /> {lang === 'tr' ? 'ÜCRETSİZ SON ŞANS' : 'FREE LAST CHANCE'}
                  </button>
                )}
                <button className="btn-restart" onClick={resetGame}>
                  <Play size={18} /> {lang === 'tr' ? 'YENİDEN BAŞLA' : 'RESTART'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="shapes-container" style={{ position: 'relative' }}>
          {gameState === 'tutorial' && !showTutorialIntro && (
            <div className="tutorial-tooltip" style={{
              position: 'absolute',
              top: '-50px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: '#00ffcc',
              color: '#000',
              padding: '10px 20px',
              borderRadius: '20px',
              fontWeight: 'bold',
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 15px rgba(0,255,204,0.4)',
              animation: 'tutorialTooltipPulse 1.5s infinite ease-in-out',
              pointerEvents: 'none',
              zIndex: 10
            }}>
              {tutorialStep === 1 && t[lang].tutorialTooltip1}
              {tutorialStep === 2 && t[lang].tutorialTooltip2}
              {tutorialStep === 3 && t[lang].tutorialTooltip3}
            </div>
          )}
          {shapes.map((shape, idx) => (
            <div 
              key={idx}
              className={`shape-wrapper ${draggingShape?.index === idx ? 'dragging' : ''}`}
              onPointerDown={(e) => handlePointerDown(e, idx, shape)}
              style={{ opacity: draggingShape?.index === idx ? 0 : 1 }}
            >
              {shape && (
                <div 
                  className="shape-preview"
                  style={{ 
                    display: 'grid',
                    gap: '2px',
                    gridTemplateColumns: `repeat(${shape.matrix[0].length}, min(5vw, 22px))`,
                    gridTemplateRows: `repeat(${shape.matrix.length}, min(5vw, 22px))`
                  }}
                >
                  {shape.matrix.map((row, r) => 
                    row.map((cell, c) => (
                      <div 
                        key={`${r}-${c}`}
                        className="shape-block"
                        style={{ 
                          backgroundColor: cell ? shape.color : 'transparent',
                          boxShadow: cell ? `inset 2px 2px 5px rgba(255,255,255,0.6), inset -2px -2px 5px rgba(0,0,0,0.4), 1px 1px 2px rgba(0,0,0,0.2)` : 'none'
                        }}
                      />
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Güçlendiriciler (Power-ups) */}
        <div className="powerup-row" style={{ display: 'flex', gap: '24px', marginTop: '16px', alignItems: 'center' }}>
          <button 
            className="powerup-btn"
            aria-label={rotateUses > 0 ? (lang === "tr" ? `Parçaları döndür (${rotateUses} hak)` : `Rotate pieces (${rotateUses} uses)`) : (lang === "tr" ? "Döndürme hakkı kazan" : "Earn a rotate use")}
            disabled={draggingShape !== null}
            onClick={() => {
              if (rotateUses > 0) {
                 setShapes(prev => prev.map(s => s ? rotateShape(s) : null));
                 setRotateUses(prev => prev - 1);
              } else {
                 setBonusPowerupTarget('rotate');
                 setIsPreparingBonus(true);
                 setBonusTimer(5);
              }
            }}
          >
            <RotateCw size={24} />
            {rotateUses > 0 ? (
              <span style={{ position: 'absolute', top: -5, right: -5, background: 'var(--color-1)', color: 'white', borderRadius: '50%', padding: '2px 6px', fontSize: 12, fontWeight: 'bold' }}>{rotateUses}</span>
            ) : (
              <span style={{ position: 'absolute', top: -8, right: -8, background: '#222', borderRadius: '50%', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 5px rgba(0,0,0,0.5)' }}>
                <Star size={14} color="#00ffcc" />
              </span>
            )}
          </button>
          
          <button 
            className="powerup-btn"
            aria-label={trashUses > 0 ? (lang === "tr" ? `Parçaları değiştir (${trashUses} hak)` : `Replace pieces (${trashUses} uses)`) : (lang === "tr" ? "Değiştirme hakkı kazan" : "Earn a replace use")}
            disabled={draggingShape !== null}
            onClick={() => {
              if (trashUses > 0) {
                 setShapes(prev => prev.map(s => s ? getRandomShape() : null));
                 setTrashUses(prev => prev - 1);
              } else {
                 setBonusPowerupTarget('trash');
                 setIsPreparingBonus(true);
                 setBonusTimer(5);
              }
            }}
          >
            <Trash2 size={24} />
            {trashUses > 0 ? (
              <span style={{ position: 'absolute', top: -5, right: -5, background: 'var(--color-1)', color: 'white', borderRadius: '50%', padding: '2px 6px', fontSize: 12, fontWeight: 'bold' }}>{trashUses}</span>
            ) : (
              <span style={{ position: 'absolute', top: -8, right: -8, background: '#222', borderRadius: '50%', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 5px rgba(0,0,0,0.5)' }}>
                <Star size={14} color="#00ffcc" />
              </span>
            )}
          </button>
        </div>

      </div>

      <React.Suspense fallback={<div className="modal-overlay"><div className="modal-loading">Yükleniyor...</div></div>}>
        {showLeaderboard && <Leaderboard onClose={() => setShowLeaderboard(false)} lang={lang} />}
      </React.Suspense>

      {/* Sürüklenen Parça (Sabit Pozisyonlu, Konteyner Dışında) */}
      {draggingShape && (() => {
        const { cellWidth, gap, shape } = draggingShape;
        const { rows, cols, left, top } = getDraggedShapePosition(draggingShape);

        return (
          <div 
            ref={dragGhostRef}
            className="drag-ghost"
            style={{
              position: 'fixed',
              left: 0,
              top: 0,
              transform: `translate3d(${left}px, ${top}px, 0)`,
              pointerEvents: 'none',
              zIndex: 9999,
            }}
          >
            <div 
              className="shape-preview"
              style={{ 
                gap: `${gap}px`,
                gridTemplateColumns: `repeat(${cols}, ${cellWidth}px)`,
                gridTemplateRows: `repeat(${rows}, ${cellWidth}px)`
              }}
            >
              {shape.matrix.map((row, r) => 
                row.map((cell, c) => (
                  <div 
                    key={`${r}-${c}`}
                    className="shape-block"
                    style={{ 
                      backgroundColor: cell ? draggingShape.shape.color : 'transparent',
                      boxShadow: cell ? `inset 3px 3px 6px rgba(255,255,255,0.5), inset -3px -3px 6px rgba(0,0,0,0.4), 2px 2px 4px rgba(0,0,0,0.3)` : 'none',
                      width: '100%', 
                      height: '100%'
                    }}
                  />
                ))
              )}
            </div>
          </div>
        );
      })()}

      {/* Tutorial Complete Screen */}
      {tutorialComplete && (
        <div className="game-over-overlay">
          <div className="tutorial-complete-card" style={{ textAlign: 'center', background: 'var(--bg-color-3)', padding: '40px', borderRadius: '24px', boxShadow: '0 20px 50px rgba(0,0,0,0.5)', maxWidth: '90%', width: '400px' }}>
            <Trophy size={64} color="#FFD166" style={{ marginBottom: 20 }} />
            <h2 style={{ fontSize: 32, fontWeight: 800, color: '#00ffcc', margin: '0 0 16px 0' }}>{t[lang].tutorialCongratsTitle}</h2>
            <p style={{ color: 'rgba(255,255,255,0.8)', fontSize: 18, lineHeight: 1.5, marginBottom: 30 }}>
              {t[lang].tutorialCongratsDesc}
            </p>
            <button className="btn-play-huge" onClick={() => {
              setTutorialComplete(false);
              startPlaying();
            }}>
              <Play size={24} fill="currentColor" /> {t[lang].play}
            </button>
          </div>
        </div>
      )}

      {/* Tutorial Intro Modal */}
      {showTutorialIntro && (
        <div className="modal-overlay" onClick={() => setShowTutorialIntro(false)} style={{ zIndex: 9999 }}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: '90%', maxWidth: 400 }}>
            <h2 style={{marginTop: 0, textAlign: 'center', color: '#00ffcc'}}>{t[lang].howToPlayTitle || "How to Play?"}</h2>
            <div style={{ textAlign: 'left', lineHeight: '1.6', fontSize: 16 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 15 }}>
                <span>✅</span>
                <span>{t[lang].howToPlayStep1}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 15 }}>
                <span>✅</span>
                <span>{t[lang].howToPlayStep2}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 15 }}>
                <span>✅</span>
                <span><span dangerouslySetInnerHTML={{ __html: t[lang].howToPlayStep3 }} /></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 15 }}>
                <span>❌</span>
                <span>{t[lang].howToPlayStep4}</span>
              </div>
            </div>
            <button className="btn-play" style={{ marginTop: 20, width: '100%', padding: 15 }} onClick={() => setShowTutorialIntro(false)}>
              {t[lang].howToPlayBtn}
            </button>
          </div>
        </div>
      )}

      {isPreparingBonus && (
        <div className="modal-overlay" style={{ zIndex: 9999, background: 'rgba(0,0,0,0.95)' }}>
          <div style={{ color: 'white', textAlign: 'center' }}>
            <Star size={64} color="#ff00cc" style={{ marginBottom: 20 }} />
            <h2 style={{ fontSize: 28, marginBottom: 10 }}>
              {bonusPowerupTarget
                ? (lang === 'tr' ? 'Bonus Hazırlanıyor' : 'Bonus Preparing')
                : (lang === 'tr' ? 'Son Şans Hazırlanıyor' : 'Last Chance Preparing')}
            </h2>
            <p style={{ fontSize: 18, color: '#aaa', marginBottom: 30 }}>
              {bonusPowerupTarget
                ? (lang === 'tr' ? 'Ücretsiz güçlendirici birazdan eklenecek.' : 'Your free power-up will be added soon.')
                : (lang === 'tr' ? 'Kilitlenen bloklar birazdan kırılacak.' : 'Blocked cells will clear in a moment.')}
            </p>
            <div style={{ fontSize: 48, fontWeight: 'bold', color: '#00ffcc' }}>{bonusTimer}</div>
          </div>
        </div>
      )}

      {renderSettingsModal()}
      {renderNameModal()}
      {renderExitConfirm()}

    </div>
  );
}

export default App;
