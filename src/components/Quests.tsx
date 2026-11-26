import React from 'react';
import { Target, X, Unlock, Lock, CheckCircle2, Star, Crown, Rocket } from 'lucide-react';
import { t, type Language } from '../utils/i18n';

interface QuestsProps {
  onClose: () => void;
  blocksPlaced: number;
  lang: Language;
}

const QUEST_LINE = [
  { id: 1, rewardType: 'space' as const, title: { tr: 'Çaylak Mimar', en: 'Rookie Architect' }, desc: { tr: '100 adet blok yerleştir.', en: 'Place 100 blocks.' }, goal: 100, reward: { tr: 'Uzay Teması', en: 'Space Theme' } },
  { id: 2, rewardType: 'silver' as const, title: { tr: 'Usta İnşaatçı', en: 'Master Builder' }, desc: { tr: '500 adet blok yerleştir.', en: 'Place 500 blocks.' }, goal: 500, reward: { tr: 'Gümüş Yıldız', en: 'Silver Star' } },
  { id: 3, rewardType: 'gold' as const, title: { tr: 'Efsane', en: 'Legend' }, desc: { tr: '2000 adet blok yerleştir.', en: 'Place 2000 blocks.' }, goal: 2000, reward: { tr: 'Altın Taç', en: 'Gold Crown' } }
];

const renderRewardIcon = (rewardType: 'space' | 'silver' | 'gold', isUnlocked: boolean) => {
  const color = isUnlocked ? '#00FFCC' : '#aaa';
  if (rewardType === 'gold') return <Crown size={17} color={color} fill={isUnlocked ? color : 'none'} />;
  if (rewardType === 'silver') return <Star size={17} color={color} fill={isUnlocked ? color : 'none'} />;
  return <Rocket size={17} color={color} />;
};

const Quests: React.FC<QuestsProps> = ({ onClose, blocksPlaced, lang }) => {
  // Find current active quest
  const activeQuestIndex = QUEST_LINE.findIndex(q => blocksPlaced < q.goal);
  const isAllCompleted = activeQuestIndex === -1;
  const currentQuest = isAllCompleted ? QUEST_LINE[QUEST_LINE.length - 1] : QUEST_LINE[activeQuestIndex];

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1000 }}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: '90%', maxWidth: 400, padding: 32 }}>
        <button aria-label={lang === "tr" ? "Kapat" : "Close"} onClick={onClose} style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}>
          <X size={24} />
        </button>
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24, fontSize: 24, margin: 0 }}>
          <Target color="#00FFFF" /> {t[lang].questsTitle}
        </h2>
        
        {/* Active Quest */}
        <div style={{ background: 'rgba(255,255,255,0.05)', padding: 16, borderRadius: 12, marginBottom: 16, border: '1px solid rgba(0, 255, 255, 0.2)' }}>
          <h3 style={{ margin: '0 0 8px 0', fontSize: 16, display: 'flex', justifyContent: 'space-between' }}>
            <span>{t[lang].questsNext}: {currentQuest.title[lang]}</span>
            {isAllCompleted && <CheckCircle2 size={18} color="#00FFCC" />}
          </h3>
          <p style={{ margin: 0, fontSize: 14, color: '#aaa', marginBottom: 12 }}>{currentQuest.desc[lang]}</p>
          
          <div style={{ background: 'rgba(0,0,0,0.5)', height: 10, borderRadius: 5, overflow: 'hidden' }}>
            <div style={{ 
              width: `${Math.min(100, (blocksPlaced / currentQuest.goal) * 100)}%`, 
              background: isAllCompleted ? '#00FFCC' : 'linear-gradient(90deg, #00FFFF, #00FFCC)', 
              height: '100%',
              transition: 'width 0.5s ease'
            }} />
          </div>
          <p style={{ margin: '8px 0 0 0', fontSize: 12, textAlign: 'right', color: isAllCompleted ? '#00FFCC' : '#fff' }}>
            {blocksPlaced} / {currentQuest.goal}
          </p>
        </div>

        {/* Rewards / Unlockables */}
        <div style={{ background: 'rgba(255,255,255,0.05)', padding: 16, borderRadius: 12 }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: 16 }}>{t[lang].questsRewards}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {QUEST_LINE.map((quest) => {
              const isUnlocked = blocksPlaced >= quest.goal;
              return (
                <div key={quest.id} style={{ display: 'flex', alignItems: 'center', gap: 12, opacity: isUnlocked ? 1 : 0.5 }}>
                  {isUnlocked ? <Unlock size={16} color="#00FFCC"/> : <Lock size={16} color="#aaa"/>}
                  {renderRewardIcon(quest.rewardType, isUnlocked)}
                  <span style={{ fontSize: 14, color: isUnlocked ? '#00FFCC' : '#aaa' }}>
                    {quest.reward[lang]} {isUnlocked ? `(${t[lang].questsUnlocked})` : `(${quest.goal} ${t[lang].questsBlock})`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
};

export default Quests;
