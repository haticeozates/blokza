import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Crown,
  Lock,
  Rocket,
  Shield,
  Star,
  Target,
  Unlock,
} from 'lucide-react';
import type { AchievementStatus } from '../utils/achievements';
import type { DailyHistoryEntry } from '../utils/dailyChallenge';
import { t, type Language } from '../utils/i18n';
import { createEmptyPlayerStats, type PlayerLifetimeStats } from '../utils/playerStats';
import { Modal } from './Modal';

/** Props accepted by `Quests`. */
export interface QuestsProps {
  /** Closes the quests dialog. */
  onClose: () => void;
  /** Cumulative blocks placed by the player. */
  blocksPlaced: number;
  /** Lifetime player statistics shown on the Stats tab. */
  playerStats?: PlayerLifetimeStats;
  /** Evaluated lifetime achievements shown on the Achievements tab. */
  achievements?: AchievementStatus[];
  /** Chronological 7-day daily play & score calendar shown on the Stats tab. */
  dailyHistory?: readonly DailyHistoryEntry[];
  /** Whether this week's automatic Streak Freeze protection is still available. */
  streakFreezeReady?: boolean;
  /** Active UI locale. */
  lang: Language;
}

type ModalTab = 'quests' | 'achievements' | 'stats';
type MilestoneRewardType = 'neon' | 'silver' | 'gold';

interface MilestoneQuest {
  id: number;
  rewardType: MilestoneRewardType;
  goal: number;
  titleKey: 'questRookieTitle' | 'questMasterTitle' | 'questLegendTitle';
  descKey: 'questRookieDesc' | 'questMasterDesc' | 'questLegendDesc';
  rewardKey: 'questRookieReward' | 'questMasterReward' | 'questLegendReward';
}

const QUEST_LINE: MilestoneQuest[] = [
  {
    id: 1,
    rewardType: 'neon',
    goal: 100,
    titleKey: 'questRookieTitle',
    descKey: 'questRookieDesc',
    rewardKey: 'questRookieReward',
  },
  {
    id: 2,
    rewardType: 'silver',
    goal: 500,
    titleKey: 'questMasterTitle',
    descKey: 'questMasterDesc',
    rewardKey: 'questMasterReward',
  },
  {
    id: 3,
    rewardType: 'gold',
    goal: 2000,
    titleKey: 'questLegendTitle',
    descKey: 'questLegendDesc',
    rewardKey: 'questLegendReward',
  },
];

const renderRewardIcon = (rewardType: MilestoneRewardType, isUnlocked: boolean) => {
  if (rewardType === 'gold') {
    return <Crown size={16} fill={isUnlocked ? 'currentColor' : 'none'} aria-hidden="true" />;
  }
  if (rewardType === 'silver') {
    return <Star size={16} fill={isUnlocked ? 'currentColor' : 'none'} aria-hidden="true" />;
  }
  return <Rocket size={16} aria-hidden="true" />;
};

/**
 * Lazy-loaded modal with segmented tabs switching between milestone quests
 * (`Görevler`) and lifetime gameplay statistics (`İstatistikler`).
 */
const Quests: React.FC<QuestsProps> = ({
  onClose,
  blocksPlaced,
  playerStats = createEmptyPlayerStats(),
  achievements = [],
  dailyHistory = [],
  streakFreezeReady = true,
  lang,
}) => {
  const copy = t[lang];
  const [activeTab, setActiveTab] = useState<ModalTab>('quests');

  const safeBlocks = Number.isFinite(blocksPlaced) ? Math.max(0, Math.floor(blocksPlaced)) : 0;
  const activeQuestIndex = QUEST_LINE.findIndex((quest) => safeBlocks < quest.goal);
  const isAllCompleted = activeQuestIndex === -1;
  const currentQuest = isAllCompleted ? QUEST_LINE[QUEST_LINE.length - 1] : QUEST_LINE[activeQuestIndex];
  const activePercent = Math.min(100, Math.round((safeBlocks / currentQuest.goal) * 100));
  const unlockedCount = achievements.filter((item) => item.unlocked).length;

  return (
    <Modal
      title={
        <>
          {activeTab === 'quests' ? (
            <Target size={22} aria-hidden="true" />
          ) : activeTab === 'achievements' ? (
            <Award size={22} aria-hidden="true" />
          ) : (
            <BarChart3 size={22} aria-hidden="true" />
          )}
          <span>
            {activeTab === 'quests'
              ? copy.questsTitle
              : activeTab === 'achievements'
                ? copy.tabAchievements
                : copy.tabStats}
          </span>
        </>
      }
      closeLabel={copy.closeLabel}
      onClose={onClose}
    >
      <div className="modal-tabs modal-tabs-3" role="tablist" aria-label={copy.questsTitle}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'quests'}
          className={`modal-tab ${activeTab === 'quests' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('quests')}
        >
          <Target size={15} aria-hidden="true" />
          <span>{copy.tabQuests}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'achievements'}
          className={`modal-tab ${activeTab === 'achievements' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('achievements')}
        >
          <Award size={15} aria-hidden="true" />
          <span>{copy.tabAchievements}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'stats'}
          className={`modal-tab ${activeTab === 'stats' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          <BarChart3 size={15} aria-hidden="true" />
          <span>{copy.tabStats}</span>
        </button>
      </div>

      {activeTab === 'quests' ? (
        <div role="tabpanel" className="quests-section">
          <section className="quests-section" aria-label={copy.questsNext}>
            <h3 className="quests-section-title">{copy.questsNext}</h3>
            <div className={`quest-card ${isAllCompleted ? 'is-claimed' : ''}`}>
              <div className="quest-info">
                <div className="quest-title">
                  <span>{copy[currentQuest.titleKey]}</span>
                  {isAllCompleted ? <CheckCircle2 size={18} aria-hidden="true" /> : null}
                </div>
                <p className="quest-desc">{copy[currentQuest.descKey]}</p>
              </div>

              <div
                className="quest-progress-bar"
                role="progressbar"
                aria-valuenow={Math.min(safeBlocks, currentQuest.goal)}
                aria-valuemin={0}
                aria-valuemax={currentQuest.goal}
              >
                <span className="quest-progress-fill" style={{ width: `${activePercent}%` }} />
              </div>

              <span className="modal-note">
                {safeBlocks.toLocaleString()} / {currentQuest.goal.toLocaleString()} {copy.questsBlock}
              </span>
            </div>
          </section>

          <section className="quests-section" aria-label={copy.questsRewards}>
            <h3 className="quests-section-title">{copy.questsRewards}</h3>
            {QUEST_LINE.map((quest) => {
              const isUnlocked = safeBlocks >= quest.goal;
              return (
                <div key={quest.id} className={`quest-card ${isUnlocked ? 'is-claimed' : ''}`}>
                  <div className="quest-info">
                    <div className="quest-title">
                      <span>{copy[quest.rewardKey]}</span>
                      {isUnlocked ? (
                        <Unlock size={16} aria-hidden="true" />
                      ) : (
                        <Lock size={16} aria-hidden="true" />
                      )}
                    </div>
                    <p className="quest-desc">{copy[quest.descKey]}</p>
                  </div>

                  <span className="quest-reward-tag">
                    {renderRewardIcon(quest.rewardType, isUnlocked)}
                    <span>
                      {isUnlocked
                        ? copy.questsUnlocked
                        : `${quest.goal.toLocaleString()} ${copy.questsBlock}`}
                    </span>
                  </span>
                </div>
              );
            })}
          </section>
        </div>
      ) : activeTab === 'achievements' ? (
        <div role="tabpanel" className="quests-section">
          <p className="modal-note">
            {copy.achievementsCountLabel}:{' '}
            <strong>
              {unlockedCount} / {achievements.length}
            </strong>
          </p>
          {achievements.map((item) => (
            <div
              key={item.id}
              className={`quest-card ${item.unlocked ? 'is-claimed' : ''}`}
            >
              <div className="quest-info">
                <div className="quest-title">
                  <span>{copy[item.titleKey]}</span>
                  {item.unlocked ? (
                    <CheckCircle2 size={18} aria-hidden="true" />
                  ) : (
                    <Lock size={16} aria-hidden="true" />
                  )}
                </div>
                <p className="quest-desc">{copy[item.descKey]}</p>
              </div>

              <div
                className="quest-progress-bar"
                role="progressbar"
                aria-valuenow={item.current}
                aria-valuemin={0}
                aria-valuemax={item.target}
              >
                <span className="quest-progress-fill" style={{ width: `${item.percent}%` }} />
              </div>

              <span className="quest-reward-tag">
                {item.unlocked ? (
                  <Award size={15} aria-hidden="true" />
                ) : (
                  <Lock size={14} aria-hidden="true" />
                )}
                <span>
                  {item.unlocked
                    ? copy.achievementUnlockedBadge
                    : `${item.current.toLocaleString()} / ${item.target.toLocaleString()}`}
                </span>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div role="tabpanel" className="quests-section">
          {dailyHistory.length > 0 ? (
            <section className="calendar-7-card" aria-label={copy.calendarLast7Days}>
              <div className="calendar-7-header">
                <span className="quests-section-title calendar-7-title">
                  <Calendar size={14} aria-hidden="true" />
                  <span>{copy.calendarLast7Days}</span>
                </span>
                <span
                  className={`freeze-pill ${streakFreezeReady ? 'is-ready' : ''}`}
                  title={`${copy.streakFreezeLabel}: ${streakFreezeReady ? copy.streakFreezeReady : copy.streakFreezeUsed}`}
                >
                  <Shield size={13} aria-hidden="true" />
                  <span>
                    {copy.streakFreezeLabel}:{' '}
                    {streakFreezeReady ? copy.streakFreezeReady : copy.streakFreezeUsed}
                  </span>
                </span>
              </div>

              <div className="calendar-7-strip">
                {dailyHistory.map((day) => {
                  const dayNum = day.dateKey.slice(8, 10);
                  const statusText = day.played ? copy.calendarPlayed : copy.calendarMissed;
                  const scoreNote =
                    day.score > 0 ? ` — ${copy.scoreLabel}: ${day.score.toLocaleString()}` : '';
                  const todayNote = day.isToday ? ` (${copy.calendarToday})` : '';
                  const ariaText = `${day.dateKey}${todayNote}: ${statusText}${scoreNote}`;

                  return (
                    <div
                      key={day.dateKey}
                      className={`calendar-day-tile ${day.played ? 'is-played' : ''} ${day.isToday ? 'is-today' : ''}`}
                      title={ariaText}
                      aria-label={ariaText}
                    >
                      <span className="calendar-day-num">{dayNum}</span>
                      <span className="calendar-day-mark" aria-hidden="true">
                        {day.played ? <Check size={13} /> : '·'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          <div className="stats-grid">
            <div className="stat-tile">
              <span className="stat-tile-value">{playerStats.gamesPlayed.toLocaleString()}</span>
              <span className="stat-tile-label">{copy.statsGamesPlayed}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-value">
                {playerStats.totalLinesCleared.toLocaleString()}
              </span>
              <span className="stat-tile-label">{copy.statsLinesCleared}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-value">x{playerStats.bestCombo}</span>
              <span className="stat-tile-label">{copy.statsBestCombo}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-value">{playerStats.allClears.toLocaleString()}</span>
              <span className="stat-tile-label">{copy.statsAllClears}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-value">{playerStats.totalScore.toLocaleString()}</span>
              <span className="stat-tile-label">{copy.statsTotalScore}</span>
            </div>
          </div>

          {playerStats.gamesPlayed === 0 ? (
            <p className="modal-note">{copy.statsEmpty}</p>
          ) : null}
        </div>
      )}
    </Modal>
  );
};

export default Quests;
