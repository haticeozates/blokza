import React from 'react';
import {
  Calendar,
  Crown,
  DoorClosed,
  DoorOpen,
  Flame,
  HelpCircle,
  Mail,
  Pencil,
  Play,
  Puzzle,
  RotateCcw,
  Settings,
  Star,
  Swords,
  Target,
  Trophy,
  WifiOff,
  Zap,
} from 'lucide-react';
import type { AuthStatusTone } from '../hooks/useCloudAuth';
import type { DailyQuest, DailyQuestProgress } from '../utils/dailyQuest';
import type { DailyStreakState } from '../utils/dailyStreak';
import type { AuthUserSummary } from '../utils/firebase';
import { t, type Language } from '../utils/i18n';
import { getPlayerBadge, getPlayerBadgeLabel, type NextReward } from '../utils/rewards';
import type { WeeklyChallenge, WeeklyChallengeProgress } from '../utils/weeklyChallenge';
import type { ChallengeTarget } from './GameOverModal';

/** Level computation metadata rendered in the menu profile bar. */
export interface LevelInfo {
  /** Current player level (`>= 1`). */
  level: number;
  /** Localized rank title. */
  title: string;
  /** Progress percentage toward next level (`0..100`). */
  progress: number;
  /** XP earned within the current level. */
  currentLevelXp: number;
  /** XP required to advance to the next level. */
  xpNeeded: number;
}

/** Props accepted by `MainMenu`. */
export interface MainMenuProps {
  /** Active UI locale. */
  lang: Language;
  /** Current player display name. */
  playerName: string;
  /** Cumulative blocks placed (for badge display). */
  blocksPlaced: number;
  /** Computed level and XP bar data. */
  levelInfo: LevelInfo;
  /** Next badge milestone descriptor, or `null` when maxed. */
  nextReward: NextReward;
  /** Current daily play streak record. */
  dailyStreak?: DailyStreakState;
  /** Best score achieved on today's Daily Board (`0` if not played yet). */
  dailyBestScore?: number;
  /** Best score achieved in 60s Blitz mode (`0` if not played yet). */
  blitzBestScore?: number;
  /** Whether a resumable in-progress game exists in storage. */
  hasSavedGame?: boolean;
  /** Whether the browser currently reports an offline network state. */
  isOffline?: boolean;
  /** Number of Mini Puzzles solved by the player (`0..12`). */
  completedPuzzlesCount?: number;
  /** Total available Mini Puzzles (`12`). */
  totalPuzzlesCount?: number;
  /** Signed-in Firebase user summary, or `null` for guest mode. */
  user: AuthUserSummary | null;
  /** Whether an auth operation is currently running. */
  isAuthBusy: boolean;
  /** Optional auth/account banner message. */
  authStatusMessage: string | null;
  /** Tone for `authStatusMessage`. */
  authStatusTone: AuthStatusTone;
  /** Dismisses `authStatusMessage`. */
  onDismissAuthStatus: () => void;
  /** Active friend challenge target from URL params, if any. */
  challengeTarget: ChallengeTarget | null;
  /** Today's daily quest definition. */
  dailyQuest: DailyQuest;
  /** Progress toward today's daily quest. */
  dailyProgress: DailyQuestProgress;
  /** Whether today's daily reward was already claimed. */
  dailyRewardClaimed: boolean;
  /** Claims today's daily quest reward. */
  onClaimDailyReward: () => void;
  /** Current week's challenge definition. */
  weeklyChallenge: WeeklyChallenge;
  /** Progress toward this week's challenge. */
  weeklyProgress: WeeklyChallengeProgress;
  /** Whether this week's reward was already claimed. */
  weeklyRewardClaimed: boolean;
  /** Claims this week's challenge reward. */
  onClaimWeeklyReward: () => void;
  /** Whether to show the first-run tutorial prompt. */
  showFirstRunNudge: boolean;
  /** Starts a fresh classic game session. */
  onStartPlaying: () => void;
  /** Resumes the saved in-progress game session. */
  onResumeGame?: () => void;
  /** Starts today's deterministic Daily Board challenge. */
  onStartDailyChallenge?: () => void;
  /** Starts a 60-second Blitz mode arcade run. */
  onStartBlitzMode?: () => void;
  /** Opens the 12 Mini Puzzles selector modal. */
  onOpenMiniPuzzles?: () => void;
  /** Starts the interactive tutorial. */
  onStartTutorial: () => void;
  /** Opens the name edit dialog. */
  onOpenNameModal: () => void;
  /** Opens the leaderboard modal. */
  onOpenLeaderboard: () => void;
  /** Opens the quests & stats modal. */
  onOpenQuests: () => void;
  /** Opens the settings modal. */
  onOpenSettings: () => void;
  /** Opens the contact modal. */
  onOpenContact: () => void;
  /** Triggers Google Sign-In. */
  onSignIn: () => void;
  /** Triggers Google Sign-Out. */
  onSignOut: () => void;
}

const BRAND_LETTERS = [
  { char: 'B', color: 'var(--color-1)' },
  { char: 'L', color: 'var(--color-2)' },
  { char: 'O', color: 'var(--color-3)' },
  { char: 'K', color: 'var(--color-4)' },
  { char: 'Z', color: 'var(--color-5)' },
  { char: 'A', color: 'var(--color-6)' },
] as const;

/**
 * Accessible Blokza main menu featuring strict heading hierarchy (`<h1>` BLOKZA
 * hero first), streak pill, Resume/Play primary CTA, Daily Board button, calm
 * secondary navigation grid, profile/XP progress bar, and daily/weekly cards.
 */
export const MainMenu: React.FC<MainMenuProps> = ({
  lang,
  playerName,
  blocksPlaced,
  levelInfo,
  nextReward,
  dailyStreak,
  dailyBestScore = 0,
  blitzBestScore = 0,
  hasSavedGame = false,
  isOffline = false,
  completedPuzzlesCount = 0,
  totalPuzzlesCount = 12,
  user,
  isAuthBusy,
  authStatusMessage,
  authStatusTone,
  onDismissAuthStatus,
  challengeTarget,
  dailyQuest,
  dailyProgress,
  dailyRewardClaimed,
  onClaimDailyReward,
  weeklyChallenge,
  weeklyProgress,
  weeklyRewardClaimed,
  onClaimWeeklyReward,
  showFirstRunNudge,
  onStartPlaying,
  onResumeGame,
  onStartDailyChallenge,
  onStartBlitzMode,
  onOpenMiniPuzzles,
  onStartTutorial,
  onOpenNameModal,
  onOpenLeaderboard,
  onOpenQuests,
  onOpenSettings,
  onOpenContact,
  onSignIn,
  onSignOut,
}) => {
  const copy = t[lang];
  const badge = getPlayerBadge(blocksPlaced);
  const badgeLabel = badge ? getPlayerBadgeLabel(badge, lang) : null;
  const activeStreak = dailyStreak?.currentStreak ?? 0;

  return (
    <main className="main-menu">
      <div className="menu-actions">
        {isOffline ? (
          <span className="offline-pill" role="status">
            <WifiOff size={14} aria-hidden="true" />
            <span>{copy.offlineBadge}</span>
          </span>
        ) : null}

        {activeStreak > 0 ? (
          <span
            className="streak-pill"
            aria-label={`${copy.dailyStreakLabel}: ${activeStreak} ${copy.daysUnit}`}
          >
            <Flame size={14} aria-hidden="true" />
            <span>
              {activeStreak} {copy.daysUnit}
            </span>
          </span>
        ) : null}

        {user ? (
          <button
            type="button"
            className="account-gate-btn account-gate-btn-open"
            disabled={isAuthBusy}
            aria-label={copy.authSignOut}
            title={copy.authSignOut}
            onClick={onSignOut}
          >
            <DoorOpen size={22} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="account-gate-btn account-gate-btn-closed"
            disabled={isAuthBusy}
            aria-label={copy.authSignIn}
            title={copy.authSignIn}
            onClick={onSignIn}
          >
            <DoorClosed size={22} aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          className="settings-round-btn"
          aria-label={copy.settings}
          title={copy.settings}
          onClick={onOpenSettings}
        >
          <Settings size={22} aria-hidden="true" />
        </button>
      </div>

      {authStatusMessage ? (
        <div
          className={`status-banner ${authStatusTone === 'error' ? 'status-banner--error' : 'status-banner--info'}`}
          role="status"
        >
          <span>{authStatusMessage}</span>
          <button type="button" className="btn-ghost" onClick={onDismissAuthStatus}>
            {copy.closeLabel}
          </button>
        </div>
      ) : null}

      {challengeTarget ? (
        <div className="menu-challenge-banner" role="status">
          <strong>
            <Swords size={16} aria-hidden="true" /> {copy.challengeTitle}
          </strong>
          <span>
            {copy.targetScore}: <strong>{challengeTarget.score.toLocaleString()}</strong>
          </span>
        </div>
      ) : null}

      <section className="menu-hero">
        <h1 className="menu-brand-title" aria-label={copy.brandName}>
          {BRAND_LETTERS.map((item, idx) => (
            <span key={idx} style={{ color: item.color }} aria-hidden="true">
              {item.char}
            </span>
          ))}
        </h1>
        <p className="menu-tagline">{copy.blocks}</p>

        <div className="menu-primary-cta">
          {hasSavedGame && onResumeGame ? (
            <div className="menu-resume-row">
              <button type="button" className="btn-play-huge" onClick={onResumeGame}>
                <Play size={24} fill="currentColor" aria-hidden="true" />
                <span>{copy.resumeGame}</span>
              </button>
              <button type="button" className="btn-secondary" onClick={onStartPlaying}>
                <RotateCcw size={16} aria-hidden="true" />
                <span>{copy.newGame}</span>
              </button>
            </div>
          ) : (
            <button type="button" className="btn-play-huge" onClick={onStartPlaying}>
              <Play size={26} fill="currentColor" aria-hidden="true" />
              <span>{copy.play}</span>
            </button>
          )}

          {onStartDailyChallenge || onStartBlitzMode || onOpenMiniPuzzles ? (
            <div className={`menu-modes-row ${onOpenMiniPuzzles ? 'is-three-col' : ''}`}>
              {onStartDailyChallenge ? (
                <button
                  type="button"
                  className="btn-daily-challenge"
                  onClick={onStartDailyChallenge}
                >
                  <span className="mode-btn-title">
                    <Calendar size={15} aria-hidden="true" /> {copy.dailyBoard}
                  </span>
                  <small>
                    {dailyBestScore > 0
                      ? `${copy.dailyBestLabel}: ${dailyBestScore.toLocaleString()}`
                      : copy.dailyBoardSubtitle}
                  </small>
                </button>
              ) : null}

              {onStartBlitzMode ? (
                <button
                  type="button"
                  className="btn-blitz-mode"
                  onClick={onStartBlitzMode}
                >
                  <span className="mode-btn-title">
                    <Zap size={15} aria-hidden="true" /> {copy.blitzShortLabel}
                  </span>
                  <small>
                    {blitzBestScore > 0
                      ? `${copy.blitzBestLabel}: ${blitzBestScore.toLocaleString()}`
                      : copy.blitzSubtitle}
                  </small>
                </button>
              ) : null}

              {onOpenMiniPuzzles ? (
                <button
                  type="button"
                  className="btn-puzzle-mode"
                  onClick={onOpenMiniPuzzles}
                >
                  <span className="mode-btn-title">
                    <Puzzle size={15} aria-hidden="true" /> {copy.miniPuzzlesBtn}
                  </span>
                  <small>
                    {copy.miniPuzzlesSolved}: {completedPuzzlesCount}/{totalPuzzlesCount}
                  </small>
                </button>
              ) : null}
            </div>
          ) : null}

          {showFirstRunNudge ? (
            <div className="tutorial-nudge">
              <span>{copy.tutorialInvite}</span>
              <button type="button" onClick={onStartTutorial}>
                <HelpCircle size={16} aria-hidden="true" />
                <span>{copy.tutorialButton}</span>
              </button>
            </div>
          ) : null}

          <button type="button" className="menu-tutorial-link" onClick={onStartTutorial}>
            <HelpCircle size={18} aria-hidden="true" />
            <span>{copy.howToPlay}</span>
          </button>
        </div>

        <nav className="menu-secondary-grid" aria-label={copy.brandName}>
          <button type="button" className="menu-secondary-btn" onClick={onOpenLeaderboard}>
            <Trophy size={18} aria-hidden="true" />
            <span>{copy.leaderboard}</span>
          </button>
          <button type="button" className="menu-secondary-btn" onClick={onOpenQuests}>
            <Target size={18} aria-hidden="true" />
            <span>{copy.quests}</span>
          </button>
          <button type="button" className="menu-secondary-btn" onClick={onOpenSettings}>
            <Settings size={18} aria-hidden="true" />
            <span>{copy.settings}</span>
          </button>
          <button type="button" className="menu-secondary-btn" onClick={onOpenContact}>
            <Mail size={18} aria-hidden="true" />
            <span>{copy.contact}</span>
          </button>
        </nav>

        <div className="daily-card daily-card-primary">
          <div className="daily-card-header">
            <Target size={15} aria-hidden="true" />
            <span>{copy.dailyTarget}</span>
          </div>
          <strong>{dailyQuest.title[lang]}</strong>
          <span>{dailyQuest.description[lang]}</span>
          <div
            className="daily-progress-bar"
            role="progressbar"
            aria-valuenow={dailyProgress.current}
            aria-valuemin={0}
            aria-valuemax={dailyQuest.goal}
          >
            <span style={{ width: `${dailyProgress.percent}%` }} />
          </div>
          <div className="daily-card-row">
            <small>
              {dailyProgress.current} / {dailyQuest.goal} • {dailyQuest.reward}
            </small>
            {dailyProgress.completed && !dailyRewardClaimed ? (
              <button type="button" className="daily-claim-btn" onClick={onClaimDailyReward}>
                {copy.claimReward}
              </button>
            ) : null}
            {dailyRewardClaimed ? <small className="daily-claimed">{copy.rewardClaimed}</small> : null}
          </div>
        </div>

        <div className="menu-progress-grid compact-summary-grid">
          <div className="metric-card">
            <div className="metric-card-header">
              <Flame size={15} aria-hidden="true" />
              <span>{copy.weeklyLabel}</span>
            </div>
            <strong>{weeklyChallenge.title[lang]}</strong>
            <small>
              {weeklyProgress.current.toLocaleString()} / {weeklyChallenge.goal.toLocaleString()}
            </small>
            <div
              className="daily-progress-bar weekly-progress-bar"
              role="progressbar"
              aria-valuenow={weeklyProgress.current}
              aria-valuemin={0}
              aria-valuemax={weeklyChallenge.goal}
            >
              <span style={{ width: `${weeklyProgress.percent}%` }} />
            </div>
            {weeklyProgress.completed && !weeklyRewardClaimed ? (
              <button type="button" className="mini-claim-btn" onClick={onClaimWeeklyReward}>
                {copy.claimShort}
              </button>
            ) : (
              <span className="metric-reward">
                {weeklyRewardClaimed ? copy.rewardClaimed : weeklyChallenge.rewardLabel[lang]}
              </span>
            )}
          </div>

          {nextReward ? (
            <div className="metric-card">
              <div className="metric-card-header">
                <Crown size={15} aria-hidden="true" />
                <span>{copy.badgeLabel}</span>
              </div>
              <strong>{copy[nextReward.labelKey]}</strong>
              <small>
                {nextReward.current.toLocaleString()} / {nextReward.target.toLocaleString()}
              </small>
              <div
                className="daily-progress-bar next-reward-progress"
                role="progressbar"
                aria-valuenow={nextReward.current}
                aria-valuemin={0}
                aria-valuemax={nextReward.target}
              >
                <span style={{ width: `${nextReward.percent}%` }} />
              </div>
              <span className="metric-reward">
                {nextReward.remaining.toLocaleString()} {copy.blocksRemaining}
              </span>
            </div>
          ) : null}
        </div>
      </section>

      <section className="menu-profile-bar" aria-label={copy.nameLabel}>
        <div className="menu-profile-info">
          <div className="menu-profile-name">
            <span>{playerName}</span>
            {badge && badgeLabel ? (
              <span
                className={`player-badge ${badge === 'gold-crown' ? 'player-badge-gold' : 'player-badge-silver'}`}
                title={badgeLabel}
                aria-label={badgeLabel}
              >
                {badge === 'gold-crown' ? (
                  <Crown size={16} fill="currentColor" aria-hidden="true" />
                ) : (
                  <Star size={16} fill="currentColor" aria-hidden="true" />
                )}
              </span>
            ) : null}
          </div>
          <span className="menu-profile-level">
            {copy.levelLabel} {levelInfo.level} — {levelInfo.title} ({levelInfo.currentLevelXp} /{' '}
            {levelInfo.xpNeeded} {copy.xpLabel})
          </span>
          <div
            className="daily-progress-bar"
            role="progressbar"
            aria-valuenow={Math.round(levelInfo.progress)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ width: `${Math.min(100, Math.round(levelInfo.progress))}%` }} />
          </div>
        </div>

        <button
          type="button"
          className="name-edit-btn"
          aria-label={copy.editNameLabel}
          title={copy.editNameLabel}
          onClick={onOpenNameModal}
        >
          <Pencil size={18} aria-hidden="true" />
        </button>
      </section>
    </main>
  );
};

export default MainMenu;
