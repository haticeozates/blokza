import React from 'react';
import { getColorSymbolIndex } from '../utils/visualPrefs';

/** Props accepted by `BlockSymbol`. */
export interface BlockSymbolProps {
  /** Theme CSS color token string (`var(--color-1)`..`var(--color-6)`). */
  color: string | null | undefined;
}

/**
 * Renders a crisp, high-contrast geometric SVG symbol inside a filled block cell
 * for colorblind accessibility, paired with the theme's `--on-color-*` ink token.
 */
export const BlockSymbol: React.FC<BlockSymbolProps> = ({ color }) => {
  const symbolIndex = getColorSymbolIndex(color);
  if (symbolIndex === null) return null;
  const inkVar = `var(--on-color-${symbolIndex + 1})`;

  return (
    <svg
      viewBox="0 0 16 16"
      className="cell-symbol"
      aria-hidden="true"
      style={{ color: inkVar }}
    >
      {symbolIndex === 0 ? (
        <polygon points="8,2 14,8 8,14 2,8" fill="currentColor" />
      ) : symbolIndex === 1 ? (
        <circle cx="8" cy="8" r="5" fill="currentColor" />
      ) : symbolIndex === 2 ? (
        <polygon points="8,2.5 14,13.5 2,13.5" fill="currentColor" />
      ) : symbolIndex === 3 ? (
        <rect x="3" y="3" width="10" height="10" rx="1.5" fill="currentColor" />
      ) : symbolIndex === 4 ? (
        <polygon
          points="8,1.8 9.9,5.8 14.3,6.4 11.1,9.5 11.9,13.9 8,11.8 4.1,13.9 4.9,9.5 1.7,6.4 6.1,5.8"
          fill="currentColor"
        />
      ) : (
        <path
          d="M6.2 2.5h3.6v3.7h3.7v3.6H9.8v3.7H6.2V9.8H2.5V6.2h3.7z"
          fill="currentColor"
        />
      )}
    </svg>
  );
};

export default BlockSymbol;
