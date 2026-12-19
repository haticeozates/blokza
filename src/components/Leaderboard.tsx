import React, { useEffect, useState } from 'react';
import { Crown, Star, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../types/leaderboard';
import { getTopScores } from '../utils/firebase';
import { t, type Language } from '../utils/i18n';
import { getPlayerBadge, getPlayerBadgeLabel } from '../utils/rewards';
import { Modal } from './Modal';

/** Props accepted by `Leaderboard`. */
export interface LeaderboardProps {
  /** Closes the leaderboard dialog. */
  onClose: () => void;
  /** Active UI locale. */
  lang: Language;
}

/**
 * Lazy-loaded leaderboard modal displaying merged global archive entries,
 * device-local scores, and scaled target rivals with unmount-safe fetching.
 */
const Leaderboard: React.FC<LeaderboardProps> = ({ onClose, lang }) => {
  const copy = t[lang];
  const [scores, setScores] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getTopScores()
      .then((data) => {
        if (cancelled) return;
        setScores(data);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setScores([]);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const hasGlobalScores = scores.some((entry) => entry.source === 'global');

  const getSourceLabel = (source: LeaderboardEntry['source']): string => {
    if (source === 'local') return copy.sourceLocal;
    if (source === 'rival') return copy.sourceRival;
    return copy.sourceGlobal;
  };

  const renderBadge = (entry: LeaderboardEntry) => {
    const badge = getPlayerBadge(entry.blocksPlaced ?? 0);
    if (!badge) return null;
    const label = getPlayerBadgeLabel(badge, lang);

    if (badge === 'gold-crown') {
      return (
        <span
          className="player-badge leaderboard-badge player-badge-gold"
          title={label}
          aria-label={label}
        >
          <Crown size={14} fill="currentColor" aria-hidden="true" />
        </span>
      );
    }

    return (
      <span
        className="player-badge leaderboard-badge player-badge-silver"
        title={label}
        aria-label={label}
      >
        <Star size={14} fill="currentColor" aria-hidden="true" />
      </span>
    );
  };

  return (
    <Modal
      title={
        <>
          <Trophy size={22} aria-hidden="true" />
          <span>{copy.lbTitle}</span>
        </>
      }
      subtitle={loading ? undefined : hasGlobalScores ? copy.lbInfoWithGlobal : copy.lbInfoLocalOnly}
      closeLabel={copy.closeLabel}
      onClose={onClose}
    >
      {loading ? (
        <p className="leaderboard-loading" role="status" aria-live="polite">
          {copy.loading}
        </p>
      ) : scores.length === 0 ? (
        <p className="leaderboard-empty">{copy.noScoresYet}</p>
      ) : (
        <div className="leaderboard-list" role="list">
          {scores.map((entry, idx) => (
            <div
              key={entry.id ?? `${entry.source ?? 'global'}-${idx}`}
              role="listitem"
              className={`leaderboard-row ${entry.source === 'local' ? 'is-me' : ''}`}
            >
              <span className="leaderboard-rank">#{idx + 1}</span>
              <div className="leaderboard-meta">
                <span className="leaderboard-name">
                  <span>{entry.name}</span>
                  {renderBadge(entry)}
                </span>
                <span className="leaderboard-source">{getSourceLabel(entry.source)}</span>
              </div>
              <span className="leaderboard-score">{entry.score.toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
};

export default Leaderboard;
