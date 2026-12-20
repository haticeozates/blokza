import React, { useState } from 'react';
import { BarChart3, CheckCircle2, Crown, Lock, Rocket, Star, Target, Unlock } from 'lucide-react';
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
  /** Active UI locale. */
  lang: Language;
}

type ModalTab = 'quests' | 'stats';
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
  lang,
}) => {
  const copy = t[lang];
  const [activeTab, setActiveTab] = useState<ModalTab>('quests');

  const safeBlocks = Number.isFinite(blocksPlaced) ? Math.max(0, Math.floor(blocksPlaced)) : 0;
  const activeQuestIndex = QUEST_LINE.findIndex((quest) => safeBlocks < quest.goal);
  const isAllCompleted = activeQuestIndex === -1;
  const currentQuest = isAllCompleted ? QUEST_LINE[QUEST_LINE.length - 1] : QUEST_LINE[activeQuestIndex];
  const activePercent = Math.min(100, Math.round((safeBlocks / currentQuest.goal) * 100));

  return (
    <Modal
      title={
        <>
          {activeTab === 'quests' ? (
            <Target size={22} aria-hidden="true" />
          ) : (
            <BarChart3 size={22} aria-hidden="true" />
          )}
          <span>{activeTab === 'quests' ? copy.questsTitle : copy.tabStats}</span>
        </>
      }
      closeLabel={copy.closeLabel}
      onClose={onClose}
    >
      <div className="modal-tabs" role="tablist" aria-label={copy.questsTitle}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'quests'}
          className={`modal-tab ${activeTab === 'quests' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('quests')}
        >
          <Target size={16} aria-hidden="true" />
          <span>{copy.tabQuests}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'stats'}
          className={`modal-tab ${activeTab === 'stats' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          <BarChart3 size={16} aria-hidden="true" />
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
      ) : (
        <div role="tabpanel" className="quests-section">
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
