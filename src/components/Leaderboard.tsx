import React, { useState, useEffect } from 'react';
import { Crown, Star, Trophy, X } from 'lucide-react';
import { getTopScores, type LeaderboardEntry } from '../utils/firebase';
import { t, type Language } from '../utils/i18n';
import { getPlayerBadge, getPlayerBadgeLabel } from '../utils/rewards';

interface LeaderboardProps {
  onClose: () => void;
  lang: Language;
}

const Leaderboard: React.FC<LeaderboardProps> = ({ onClose, lang }) => {
  const [scores, setScores] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getTopScores().then(data => {
      setScores(data);
      setLoading(false);
    });
  }, []);

  const hasGlobalScores = scores.some(score => score.source === 'global');

  const getSourceLabel = (source: LeaderboardEntry['source']) => {
    if (source === 'local') return lang === 'tr' ? 'Bu cihaz' : 'This device';
    if (source === 'rival') return lang === 'tr' ? 'Yakın rakip' : 'Nearby rival';
    return lang === 'tr' ? 'Global arşiv' : 'Global archive';
  };

  const renderBadge = (entry: LeaderboardEntry) => {
    const badge = getPlayerBadge(entry.blocksPlaced || 0);
    if (!badge) return null;
    const label = getPlayerBadgeLabel(badge, lang);

    if (badge === 'gold-crown') {
      return (
        <span className="player-badge leaderboard-badge player-badge-gold" title={label} aria-label={label}>
          <Crown size={15} fill="currentColor" />
        </span>
      );
    }

    return (
      <span className="player-badge leaderboard-badge player-badge-silver" title={label} aria-label={label}>
        <Star size={14} fill="currentColor" />
      </span>
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1000, position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ background: 'var(--bg-color-2)', borderRadius: '16px', width: '90%', maxWidth: 400, padding: 32, position: 'relative', border: '1px solid var(--grid-border)', color: 'var(--text-primary)' }}>
        <button aria-label={lang === "tr" ? "Kapat" : "Close"} onClick={onClose} style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer' }}>
          <X size={24} />
        </button>
        <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24, fontSize: 24, margin: '0 0 24px 0' }}>
          <Trophy color="#FFD166" /> {t[lang].lbTitle}
        </h2>

        {loading ? <p style={{ textAlign: 'center', color: 'var(--text-primary)' }}>Yükleniyor...</p> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto', paddingRight: 8 }}>
            <p style={{ margin: '0 0 8px', color: 'rgba(255,255,255,0.66)', fontSize: 12, lineHeight: 1.35 }}>
              {hasGlobalScores
                ? (lang === 'tr' ? 'Global arşiv, bu cihazdaki skorlar ve yakın rakipler birlikte gösterilir. Yeni skorlar bu cihazda saklanır.' : 'The global archive, device scores and nearby rivals are shown together. New scores stay on this device.')
                : (lang === 'tr' ? 'Global skorlar şu an yüklenemedi. Bu cihazdaki skorlar ve yakın rakipler gösteriliyor.' : 'Global scores could not load right now. This device and nearby rivals are shown.')}
            </p>
            {scores.length === 0 ? (
              <p style={{ textAlign: 'center', color: '#aaa', fontStyle: 'italic', margin: '20px 0' }}>{t[lang].lbNoScores}</p>
            ) : (
              scores.map((score, idx) => (
                <div key={score.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: 'rgba(255,255,255,0.05)', borderRadius: 8, borderLeft: idx < 3 ? `4px solid ${idx === 0 ? '#FFD166' : idx === 1 ? '#E0E0E0' : '#CD7F32'}` : '4px solid transparent' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ color: '#aaa', width: 20, textAlign: 'center' }}>#{idx + 1}</span>
                    <span style={{ fontWeight: 'bold', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {score.name}
                      {renderBadge(score)}
                    </span>
                    <small style={{ color: 'rgba(255,255,255,0.45)', fontWeight: 700 }}>{getSourceLabel(score.source)}</small>
                  </div>
                  <span style={{ color: '#FFD166', fontWeight: 'bold' }}>{score.score.toLocaleString()}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Leaderboard;
