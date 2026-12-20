/**
 * Root view coordinator for Blokza.
 *
 * Composes persisted player progress (`usePlayerProgress`), lazy cloud auth
 * (`useCloudAuth`), gameplay orchestration (`useGameplayLoop`), pointer/keyboard
 * interaction (`useBoardDrag`), and accessible modal dialogs.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Flame,
  Home,
  Lightbulb,
  Mail,
  Play,
  Puzzle,
  RotateCcw,
  RotateCw,
  Settings,
  Star,
  Timer,
  Trash2,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameBoard } from './components/GameBoard';
import { GameOverModal } from './components/GameOverModal';
import { MainMenu } from './components/MainMenu';
import { Modal } from './components/Modal';
import { NameModal } from './components/NameModal';
import { ReviveModal } from './components/ReviveModal';
import { SettingsModal } from './components/SettingsModal';
import { DragGhost, ShapeTray } from './components/ShapeTray';
import { TutorialModal } from './components/TutorialModal';
import { useAnimatedNumber } from './hooks/useAnimatedNumber';
import { useBoardDrag } from './hooks/useBoardDrag';
import { useCloudAuth } from './hooks/useCloudAuth';
import { useFloatingTexts, useGameplayLoop } from './hooks/useGameplayLoop';
import { useGameTimers } from './hooks/useGameTimers';
import { useMidnightRefresh } from './hooks/useMidnightRefresh';
import { usePlayerProgress } from './hooks/usePlayerProgress';
import { usePwaInstall } from './hooks/usePwaInstall';
import { t } from './utils/i18n';
import { MINI_PUZZLES } from './utils/miniPuzzles';
import { sounds } from './utils/sounds';

const Leaderboard = React.lazy(() => import('./components/Leaderboard'));
const Quests = React.lazy(() => import('./components/Quests'));
const MiniPuzzlesModal = React.lazy(() => import('./components/MiniPuzzlesModal'));

type ActiveModal =
  | 'leaderboard'
  | 'quests'
  | 'puzzles'
  | 'settings'
  | 'contact'
  | 'exit'
  | 'name'
  | null;

/**
 * Top-level Blokza shell switching cleanly between `MainMenu` and the interactive
 * gameplay/tutorial canvas while managing shared accessible modals.
 */
function App() {
  const timers = useGameTimers();
  const { todayKey, weekKey, refreshDateKeys } = useMidnightRefresh();
  const { floatingTexts, addFloatingText } = useFloatingTexts(timers);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [announcement, setAnnouncement] = useState('');
  const gridRef = useRef<HTMLDivElement>(null);
  const resetDragRef = useRef<() => void>(() => {});

  const announce = useCallback((message: string) => setAnnouncement(message), []);
  const resetDragInteraction = useCallback(() => resetDragRef.current(), []);

  const progress = usePlayerProgress({
    todayKey,
    weekKey,
    onToast: addFloatingText,
    onAnnounce: announce,
  });

  const pwaInstall = usePwaInstall();

  const cloudAuth = useCloudAuth({
    lang: progress.lang,
    playerName: progress.playerName,
    xp: progress.xp,
    blocksPlaced: progress.blocksPlaced,
    onCloudProgressLoaded: progress.applyCloudProgress,
    onAnnounce: announce,
  });

  const game = useGameplayLoop({
    todayKey,
    refreshDateKeys,
    timers,
    progress,
    announce,
    resetDragInteraction,
    addFloatingText,
    isPaused: activeModal !== null,
  });

  const isPuzzleResolved = game.puzzleStatus === 'won' || game.puzzleStatus === 'lost';
  const animatedScore = useAnimatedNumber(game.score);

  const boardDrag = useBoardDrag({
    gameState: game.gameState,
    disabled: game.gameOver || isPuzzleResolved || activeModal !== null || game.showTutorialIntro,
    shapes: game.shapes,
    gridRef,
    timers,
    onPlaceShape: game.attemptPlaceShape,
  });
  resetDragRef.current = boardDrag.resetInteraction;

  const copy = t[progress.lang];

  useEffect(() => {
    if (
      game.gameState !== 'playing' ||
      game.gameMode === 'puzzle' ||
      game.gameOver ||
      activeModal !== null
    ) {
      return;
    }
    const handleUndoShortcut = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const key = event.key.toLowerCase();
      if (key !== 'z') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || (!event.altKey && !event.shiftKey)) {
        event.preventDefault();
        game.useUndoMove(boardDrag.draggingShape !== null);
      }
    };
    window.addEventListener('keydown', handleUndoShortcut);
    return () => window.removeEventListener('keydown', handleUndoShortcut);
  }, [activeModal, boardDrag.draggingShape, game]);

  useEffect(() => {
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
  }, []);

  const handleToggleSound = useCallback(() => {
    const next = !progress.isSoundEnabled;
    progress.setIsSoundEnabled(next);
    sounds.enabled = next;
    if (next) {
      sounds.unlock();
      sounds.playPop();
    }
  }, [progress]);

  const handleReturnToMenu = useCallback(() => {
    setActiveModal(null);
    game.returnToMenu();
  }, [game]);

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
          blockStyle={progress.blockStyle}
          onChangeBlockStyle={progress.setBlockStyle}
          symbolMode={progress.symbolMode}
          onToggleSymbolMode={() => progress.setSymbolMode((prev) => !prev)}
          canInstallPwa={pwaInstall.canInstall}
          isPwaInstalled={pwaInstall.isInstalled}
          onInstallPwa={() => void pwaInstall.promptInstall()}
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
          onSave={(name) => {
            progress.savePlayerName(name);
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

      <div className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
    </>
  );

  if (game.gameState === 'menu') {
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
          blitzBestScore={progress.blitzBestScore}
          hasSavedGame={progress.savedGame !== null}
          isOffline={pwaInstall.isOffline}
          completedPuzzlesCount={progress.completedPuzzleIds.length}
          totalPuzzlesCount={MINI_PUZZLES.length}
          user={cloudAuth.user}
          isAuthBusy={cloudAuth.isAuthBusy}
          authStatusMessage={cloudAuth.statusMessage}
          authStatusTone={cloudAuth.statusTone}
          onDismissAuthStatus={cloudAuth.clearStatus}
          challengeTarget={game.challengeTarget}
          dailyQuest={progress.dailyQuest}
          dailyProgress={progress.dailyProgress}
          dailyRewardClaimed={progress.dailyRewardClaimed}
          onClaimDailyReward={progress.claimDailyReward}
          weeklyChallenge={progress.weeklyChallenge}
          weeklyProgress={progress.weeklyProgress}
          weeklyRewardClaimed={progress.weeklyRewardClaimed}
          onClaimWeeklyReward={progress.claimWeeklyReward}
          showFirstRunNudge={progress.showFirstRunNudge}
          onStartPlaying={game.startPlaying}
          onResumeGame={game.resumeSavedGame}
          onStartDailyChallenge={game.startDailyChallenge}
          onStartBlitzMode={game.startBlitzMode}
          onOpenMiniPuzzles={() => setActiveModal('puzzles')}
          onStartTutorial={game.startTutorial}
          onOpenNameModal={() => setActiveModal('name')}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenQuests={() => setActiveModal('quests')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenContact={() => setActiveModal('contact')}
          onSignIn={() => void cloudAuth.signIn()}
          onSignOut={() => void cloudAuth.signOut()}
        />

        {activeModal === 'leaderboard' || activeModal === 'quests' || activeModal === 'puzzles' ? (
          <ErrorBoundary lang={progress.lang} onReset={() => setActiveModal(null)}>
            <React.Suspense
              fallback={<div className="modal-overlay"><div className="modal-loading" role="status">{copy.loading}</div></div>}
            >
              {activeModal === 'leaderboard' ? (
                <Leaderboard onClose={() => setActiveModal(null)} lang={progress.lang} />
              ) : activeModal === 'puzzles' ? (
                <MiniPuzzlesModal
                  lang={progress.lang}
                  completedPuzzleIds={progress.completedPuzzleIds}
                  onSelectPuzzle={(id) => {
                    setActiveModal(null);
                    game.startMiniPuzzle(id);
                  }}
                  onClose={() => setActiveModal(null)}
                />
              ) : (
                <Quests
                  onClose={() => setActiveModal(null)}
                  blocksPlaced={progress.blocksPlaced}
                  playerStats={progress.playerStats}
                  achievements={progress.achievements}
                  dailyHistory={progress.dailyHistory}
                  streakFreezeReady={progress.streakFreezeReady}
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
      className={`game-shell ${game.comboStreak >= 3 ? 'fire-mode-wrapper' : ''} ${boardDrag.draggingShape ? 'dragging-active' : ''}`}
      onPointerMove={boardDrag.handlePointerMove}
      onPointerUp={boardDrag.handlePointerUp}
      onPointerCancel={boardDrag.handlePointerUp}
      onPointerLeave={boardDrag.handlePointerUp}
    >
      <div className={`game-container ${game.isShaking ? 'shake' : ''}`}>
        <div className="game-topbar">
          <button type="button" className="icon-btn" aria-label={copy.returnToMenuAria} onClick={() => setActiveModal('exit')}>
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
              {progress.isSoundEnabled ? <Volume2 size={22} aria-hidden="true" /> : <VolumeX size={22} aria-hidden="true" />}
            </button>
            <button type="button" className="icon-btn" aria-label={copy.settings} onClick={() => setActiveModal('settings')}>
              <Settings size={22} aria-hidden="true" />
            </button>
          </div>
        </div>

        {game.gameMode === 'puzzle' && game.activePuzzle ? (
          <div className="puzzle-hud-pill" role="status">
            <div className="puzzle-hud-info">
              <span className="puzzle-hud-title">
                <Puzzle size={15} aria-hidden="true" />
                <span>
                  #{game.activePuzzle.id} {game.activePuzzle.title[progress.lang]}
                </span>
              </span>
              <span className="puzzle-hud-goal">
                {game.activePuzzle.goalType === 'all_clear'
                  ? copy.puzzleGoalAllClear
                  : game.activePuzzle.goalType === 'combo'
                    ? copy.puzzleGoalCombo.replace('{n}', String(game.activePuzzle.goalTarget))
                    : `${copy.puzzleGoalLines.replace('{n}', String(game.activePuzzle.goalTarget))} (${game.puzzleLinesCleared}/${game.activePuzzle.goalTarget})`}
              </span>
            </div>
            <span className="puzzle-hud-moves">
              {game.puzzleMovesLeft} {copy.puzzleMovesLeft}
            </span>
          </div>
        ) : (
          <div className="header">
            <div className="score-box">
              <span className="score-label">{copy.score}</span>
              <span className="score-value">{animatedScore.toLocaleString()}</span>
            </div>
            <div className="score-box">
              <span className="score-label">
                {game.gameMode === 'daily'
                  ? copy.dailyBestLabel
                  : game.gameMode === 'blitz'
                    ? copy.blitzBestLabel
                    : copy.highScore}
              </span>
              <span className="score-value">{game.activeBestDisplay.toLocaleString()}</span>
            </div>
          </div>
        )}

        {game.gameState === 'playing' && game.gameMode === 'blitz' ? (
          <div
            className={`blitz-timer-pill ${game.blitzSecondsLeft <= 10 ? 'is-urgent' : ''}`}
            role="timer"
            aria-live="off"
            aria-label={`${copy.modeBlitz}: ${Math.floor(game.blitzSecondsLeft / 60)}:${String(game.blitzSecondsLeft % 60).padStart(2, '0')}`}
          >
            {game.blitzSecondsLeft <= 10 ? (
              <AlertTriangle size={16} aria-hidden="true" />
            ) : (
              <Timer size={16} aria-hidden="true" />
            )}
            <span>
              {Math.floor(game.blitzSecondsLeft / 60)}:
              {String(game.blitzSecondsLeft % 60).padStart(2, '0')}
            </span>
          </div>
        ) : null}

        {game.gameState === 'playing' && game.gameMode !== 'puzzle' && game.recordGoal > 0 ? (
          <div className="record-progress-wrap">
            <div className="record-progress-header">
              <span>{game.recordPassed ? copy.recordBrokenLabel : copy.recordProgressLabel}</span>
              <span>{game.recordPercent}%</span>
            </div>
            <div
              className="record-progress-track"
              role="progressbar"
              aria-valuenow={game.recordPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={copy.recordProgressLabel}
            >
              <span className={`record-progress-fill ${game.recordPassed ? 'is-record' : ''}`} style={{ width: `${game.recordPercent}%` }} />
            </div>
          </div>
        ) : null}

        {game.comboStreak >= 3 ? (
          <div className="streak-counter" role="status">
            <Flame size={20} aria-hidden="true" />
            <span>{copy.comboText} x{game.comboStreak}</span>
          </div>
        ) : null}

        <GameBoard
          lang={progress.lang}
          boardRef={gridRef}
          grid={game.grid}
          comboStreak={game.comboStreak}
          previewShape={boardDrag.previewShape}
          previewPos={boardDrag.previewPos}
          keyboardCursor={boardDrag.keyboardCursor}
          clearingCells={game.clearingCells}
          newlyPlacedCells={game.newlyPlacedCells}
          hintCells={game.hintState?.cells}
          floatingTexts={floatingTexts}
          celebrationBanner={game.celebrationBanner}
          symbolMode={progress.symbolMode}
          isTutorial={game.gameState === 'tutorial'}
          tutorialStep={game.tutorialStep}
          onCellSelect={boardDrag.handleCellSelect}
        />

        <ShapeTray
          lang={progress.lang}
          shapes={game.shapes}
          draggingIndex={boardDrag.draggingShape?.index ?? null}
          selectedIndex={boardDrag.selectedPieceIndex}
          hintPieceIndex={game.hintState?.pieceIndex ?? null}
          symbolMode={progress.symbolMode}
          disabled={game.gameOver || isPuzzleResolved}
          tutorialTooltip={game.tutorialTooltip}
          onPointerDownShape={boardDrag.handlePointerDownShape}
          onToggleKeyboardSelect={boardDrag.handleToggleKeyboardPiece}
        />

        {game.gameMode !== 'puzzle' ? (
          <div className="powerup-row">
            <button
              type="button"
              className="powerup-btn"
              aria-label={progress.rotateUses > 0 ? `${copy.rotatePiecesAria} (${progress.rotateUses} ${copy.usesUnit})` : copy.earnRotateAria}
              disabled={boardDrag.draggingShape !== null || game.gameOver}
              onClick={game.useRotatePowerup}
            >
              <RotateCw size={22} aria-hidden="true" />
              <span className="powerup-badge" aria-hidden="true">{progress.rotateUses > 0 ? progress.rotateUses : <Star size={12} />}</span>
            </button>

            <button
              type="button"
              className="powerup-btn"
              aria-label={progress.trashUses > 0 ? `${copy.replacePiecesAria} (${progress.trashUses} ${copy.usesUnit})` : copy.earnReplaceAria}
              disabled={boardDrag.draggingShape !== null || game.gameOver}
              onClick={game.useTrashPowerup}
            >
              <Trash2 size={22} aria-hidden="true" />
              <span className="powerup-badge" aria-hidden="true">{progress.trashUses > 0 ? progress.trashUses : <Star size={12} />}</span>
            </button>

            {game.gameState === 'playing' ? (
              <>
                <button
                  type="button"
                  className="powerup-btn powerup-undo-btn"
                  aria-label={`${copy.undoLabel} (${game.undosLeft} ${copy.usesUnit})`}
                  disabled={boardDrag.draggingShape !== null || !game.canUndo}
                  onClick={() => game.useUndoMove(boardDrag.draggingShape !== null)}
                >
                  <Undo2 size={22} aria-hidden="true" />
                  <span className="powerup-badge" aria-hidden="true">{game.undosLeft}</span>
                </button>

                <button
                  type="button"
                  className="powerup-btn powerup-hint-btn"
                  aria-label={`${copy.hintLabel} (${game.hintsLeft} ${copy.usesUnit})`}
                  disabled={boardDrag.draggingShape !== null || game.gameOver || game.hintsLeft <= 0}
                  onClick={() => game.useSmartHint(boardDrag.draggingShape !== null)}
                >
                  <Lightbulb size={22} aria-hidden="true" />
                  <span className="powerup-badge" aria-hidden="true">{game.hintsLeft}</span>
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {boardDrag.draggingShape ? (
        <DragGhost
          drag={boardDrag.draggingShape}
          ghostRef={boardDrag.dragGhostRef}
          symbolMode={progress.symbolMode}
        />
      ) : null}

      {game.gameMode === 'puzzle' && game.activePuzzle && isPuzzleResolved ? (
        <Modal
          title={
            game.puzzleStatus === 'won' ? (
              <>
                <Trophy size={22} aria-hidden="true" />
                <span>{copy.puzzleWonTitle}</span>
              </>
            ) : (
              <>
                <Puzzle size={22} aria-hidden="true" />
                <span>{copy.puzzleLostTitle}</span>
              </>
            )
          }
          subtitle={game.puzzleStatus === 'won' ? copy.puzzleWonDesc : copy.puzzleLostDesc}
          closeLabel={copy.closeLabel}
          dismissible={false}
          actions={
            <>
              {game.puzzleStatus === 'won' && game.activePuzzle.id < MINI_PUZZLES.length ? (
                <button type="button" className="btn-primary" onClick={game.nextMiniPuzzle}>
                  <span>{copy.puzzleNextBtn}</span>
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                className={game.puzzleStatus === 'lost' ? 'btn-primary' : 'btn-secondary'}
                onClick={game.retryMiniPuzzle}
              >
                <RotateCcw size={17} aria-hidden="true" />
                <span>{copy.retry}</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  game.returnToMenu();
                  setActiveModal('puzzles');
                }}
              >
                <Puzzle size={17} aria-hidden="true" />
                <span>{copy.puzzleListBtn}</span>
              </button>
              <button type="button" className="btn-ghost" onClick={handleReturnToMenu}>
                <Home size={17} aria-hidden="true" />
                <span>{copy.returnLabel}</span>
              </button>
            </>
          }
        >
          <p className="modal-note">
            #{game.activePuzzle.id} {game.activePuzzle.title[progress.lang]} ·{' '}
            {copy.miniPuzzlesSolved}: {progress.completedPuzzleIds.length} / {MINI_PUZZLES.length}
          </p>
        </Modal>
      ) : null}

      {game.gameOver && !game.isPreparingBonus ? (
        <GameOverModal
          lang={progress.lang}
          mode={game.gameMode}
          dateKey={todayKey}
          score={game.score}
          highScore={game.activeBestDisplay}
          bestCombo={game.runBestCombo}
          linesCleared={game.runLinesCleared}
          hasRevived={game.hasRevived}
          challengeTarget={game.gameMode === 'classic' ? game.challengeTarget : null}
          onRevive={game.startReviveBonus}
          onRestart={game.resetGame}
          onShareChallenge={() => void game.copyChallengeLink()}
          onReturnToMenu={handleReturnToMenu}
        />
      ) : null}

      {game.tutorialComplete ? (
        <Modal
          title={<><Trophy size={24} aria-hidden="true" /><span>{copy.tutorialCongratsTitle}</span></>}
          subtitle={copy.tutorialCongratsDesc}
          closeLabel={copy.closeLabel}
          dismissible={false}
          actions={
            <button type="button" className="btn-play-huge" onClick={() => { game.setTutorialComplete(false); game.startPlaying(); }}>
              <Play size={22} fill="currentColor" aria-hidden="true" />
              <span>{copy.tutorialPlayBtn}</span>
            </button>
          }
        >
          <p className="modal-note">{copy.tutorialKeyboardHint}</p>
        </Modal>
      ) : null}

      {game.showTutorialIntro ? <TutorialModal lang={progress.lang} onClose={() => game.setShowTutorialIntro(false)} /> : null}
      {game.isPreparingBonus ? <ReviveModal lang={progress.lang} secondsRemaining={game.bonusTimer} targetPowerup={game.bonusPowerupTarget} /> : null}

      {activeModal === 'exit' ? (
        <Modal
          title={<><Home size={22} aria-hidden="true" /><span>{copy.backToMenu}</span></>}
          subtitle={copy.backToMenuDesc}
          closeLabel={copy.closeLabel}
          onClose={() => setActiveModal(null)}
          actions={
            <>
              <button type="button" className="btn-secondary" onClick={() => setActiveModal(null)}>{copy.cancel}</button>
              <button type="button" className="btn-primary" onClick={handleReturnToMenu}>{copy.returnLabel}</button>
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
