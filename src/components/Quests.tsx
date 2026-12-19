import React from 'react';
import { CheckCircle2, Crown, Lock, Rocket, Star, Target, Unlock } from 'lucide-react';
import { t, type Language } from '../utils/i18n';
import { Modal } from './Modal';

/** Props accepted by `Quests`. */
export interface QuestsProps {
  /** Closes the quests dialog. */
  onClose: () => void;
  /** Cumulative blocks placed by the player. */
  blocksPlaced: number;
  /** Active UI locale. */
  lang: Language;
}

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
 * Lazy-loaded milestone quests modal showing the active cumulative block target
 * and every unlockable theme/badge reward.
 */
const Quests: React.FC<QuestsProps> = ({ onClose, blocksPlaced, lang }) => {
  const copy = t[lang];
  const safeBlocks = Number.isFinite(blocksPlaced) ? Math.max(0, Math.floor(blocksPlaced)) : 0;
  const activeQuestIndex = QUEST_LINE.findIndex((quest) => safeBlocks < quest.goal);
  const isAllCompleted = activeQuestIndex === -1;
  const currentQuest = isAllCompleted ? QUEST_LINE[QUEST_LINE.length - 1] : QUEST_LINE[activeQuestIndex];
  const activePercent = Math.min(100, Math.round((safeBlocks / currentQuest.goal) * 100));

  return (
    <Modal
      title={
        <>
          <Target size={22} aria-hidden="true" />
          <span>{copy.questsTitle}</span>
        </>
      }
      closeLabel={copy.closeLabel}
      onClose={onClose}
    >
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
    </Modal>
  );
};

export default Quests;
