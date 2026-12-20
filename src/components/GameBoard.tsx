import React, { useMemo } from 'react';
import type { CelebrationBannerType } from '../hooks/useGameplayLoop';
import { canPlaceShape, clearFullLines, placeShape, type Grid, type Shape } from '../utils/gameLogic';
import { t, type Language } from '../utils/i18n';
import { BlockSymbol } from './BlockSymbol';

/** Grid coordinate on the 8×8 board. */
export interface BoardPosition {
  /** Zero-based row index (`0..7`). */
  row: number;
  /** Zero-based column index (`0..7`). */
  col: number;
}

/** Floating feedback label rendered above the board. */
export interface FloatingTextItem {
  /** Unique numeric ID. */
  id: number;
  /** Localized message text. */
  text: string;
}

/** Props accepted by `GameBoard`. */
export interface GameBoardProps {
  /** Active UI locale for cell accessibility labels. */
  lang: Language;
  /** Ref forwarded to the `.grid-board` element for pointer hit-testing. */
  boardRef: React.RefObject<HTMLDivElement | null>;
  /** Current 8×8 puzzle grid. */
  grid: Grid;
  /** Active combo streak count (`>= 3` activates fire-mode styling). */
  comboStreak: number;
  /** Active piece being dragged or placed via keyboard, if any. */
  previewShape: Shape | null;
  /** Active hover or keyboard anchor coordinate, if any. */
  previewPos: BoardPosition | null;
  /** Active keyboard cursor cell (when using keyboard placement mode). */
  keyboardCursor: BoardPosition | null;
  /** Map of `"row-col"` keys currently playing crush/shatter animation. */
  clearingCells: Map<string, string | null>;
  /** Optional `"row-col"` keys freshly placed to trigger spring pop feedback. */
  newlyPlacedCells?: ReadonlySet<string>;
  /** Optional `"row-col"` keys highlighted by the Smart Hint feature. */
  hintCells?: ReadonlySet<string>;
  /** Floating combo/toast feedback elements. */
  floatingTexts: FloatingTextItem[];
  /** Optional multi-line / All-Clear celebration banner displayed centered on the board. */
  celebrationBanner?: CelebrationBannerType | null;
  /** When `true`, renders high-contrast geometric symbols inside filled cells for colorblind clarity. */
  symbolMode?: boolean;
  /** Whether the interactive tutorial mode is active. */
  isTutorial: boolean;
  /** Current tutorial step (`1..3`). */
  tutorialStep: number;
  /** Invoked when a cell is clicked/tapped during keyboard placement mode. */
  onCellSelect?: (row: number, col: number) => void;
}

const SHARD_INDICES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const isTutorialTargetCell = (
  isTutorial: boolean,
  tutorialStep: number,
  cell: string | null,
  row: number,
  col: number,
): boolean => {
  if (!isTutorial || cell !== null) return false;
  if (tutorialStep === 1) return row >= 3 && row <= 4 && col >= 3 && col <= 4;
  if (tutorialStep === 2) return row === 6 && col >= 2 && col <= 4;
  if (tutorialStep === 3) return row >= 4 && row <= 6 && col >= 3 && col <= 5;
  return false;
};

/**
 * Memoized 8×8 puzzle board supporting pointer hover previews, non-color
 * redundant valid/invalid placement indicators, line-clear previews, shatter
 * effects, placement spring pops, smart-hint markers, and keyboard cursor focus.
 */
export const GameBoard: React.FC<GameBoardProps> = React.memo(
  ({
    lang,
    boardRef,
    grid,
    comboStreak,
    previewShape,
    previewPos,
    keyboardCursor,
    clearingCells,
    newlyPlacedCells,
    hintCells,
    floatingTexts,
    celebrationBanner = null,
    symbolMode = false,
    isTutorial,
    tutorialStep,
    onCellSelect,
  }) => {
    const copy = t[lang];
    const celebrationText =
      celebrationBanner === 'allclear'
        ? copy.celebrationAllClear
        : celebrationBanner === 'mega'
          ? copy.celebrationMega
          : celebrationBanner === 'triple'
            ? copy.celebrationTriple
            : celebrationBanner === 'double'
              ? copy.celebrationDouble
              : null;

    const previewInfo = useMemo(() => {
      const previewClearedRows = new Set<number>();
      const previewClearedCols = new Set<number>();
      const valid = Boolean(
        previewShape &&
          previewPos &&
          canPlaceShape(grid, previewShape, previewPos.row, previewPos.col),
      );

      if (previewShape && previewPos && valid) {
        const tempGrid = placeShape(grid, previewShape, previewPos.row, previewPos.col);
        const { clearedRows, clearedCols } = clearFullLines(tempGrid);
        clearedRows.forEach((r) => previewClearedRows.add(r));
        clearedCols.forEach((c) => previewClearedCols.add(c));
      }

      return { valid, previewClearedRows, previewClearedCols };
    }, [grid, previewPos, previewShape]);

    return (
      <div
        ref={boardRef}
        className={`grid-board ${comboStreak >= 3 ? 'fire-mode' : ''}`}
        role="grid"
        aria-label={copy.ariaBoardLabel}
      >
        <div className="floating-text-container" aria-hidden="true">
          {floatingTexts.map((item) => (
            <div key={item.id} className="floating-text">
              {item.text}
            </div>
          ))}
        </div>

        {celebrationText ? (
          <div className={`celebration-banner is-${celebrationBanner}`} aria-hidden="true">
            {celebrationText}
          </div>
        ) : null}

        {grid.map((row, r) =>
          row.map((cell, c) => {
            const cellKey = `${r}-${c}`;
            const isTutorialTarget = isTutorialTargetCell(isTutorial, tutorialStep, cell, r, c);
            const isPreviewClearing =
              previewInfo.previewClearedRows.has(r) || previewInfo.previewClearedCols.has(c);

            let isHoverTarget = false;
            if (previewShape && previewPos) {
              const dr = r - previewPos.row;
              const dc = c - previewPos.col;
              const matrix = previewShape.matrix;
              if (dr >= 0 && dr < matrix.length && dc >= 0 && dc < matrix[dr].length && matrix[dr][dc]) {
                isHoverTarget = true;
              }
            }

            const clearedColor = clearingCells.get(cellKey);
            const isClearing = Boolean(clearedColor);
            const isNewlyPlaced = Boolean(cell && !isClearing && newlyPlacedCells?.has(cellKey));
            const isHintTarget = Boolean(!cell && !isClearing && hintCells?.has(cellKey));
            const isKeyboardCursor =
              keyboardCursor !== null && keyboardCursor.row === r && keyboardCursor.col === c;

            const classNames = [
              'grid-cell',
              cell ? 'filled' : '',
              isNewlyPlaced ? 'newly-placed' : '',
              isHintTarget ? 'hint-target' : '',
              isClearing ? 'clearing' : '',
              isHoverTarget ? 'hover-target' : '',
              isHoverTarget && previewInfo.valid ? 'valid-target' : '',
              isHoverTarget && !previewInfo.valid ? 'invalid-target' : '',
              isPreviewClearing ? 'preview-clearing' : '',
              isTutorialTarget ? 'tutorial-pulse' : '',
              isKeyboardCursor ? 'keyboard-cursor' : '',
            ]
              .filter(Boolean)
              .join(' ');

            const statusLabel = isHoverTarget
              ? previewInfo.valid
                ? copy.ariaValidDrop
                : copy.ariaInvalidDrop
              : cell
                ? copy.ariaFilledCell
                : copy.ariaEmptyCell;

            return (
              <div
                key={cellKey}
                role="gridcell"
                aria-label={`${copy.ariaCellLabel} ${r + 1}-${c + 1}, ${statusLabel}`}
                className={classNames}
                style={!isClearing && cell ? { backgroundColor: cell } : undefined}
                onClick={onCellSelect ? () => onCellSelect(r, c) : undefined}
              >
                {symbolMode && cell && !isClearing ? <BlockSymbol color={cell} /> : null}
                {isClearing ? (
                  <>
                    <div className="crush-ring" aria-hidden="true" />
                    <div className="crush-flash" aria-hidden="true" />
                    {SHARD_INDICES.map((shardIndex) => (
                      <div
                        key={shardIndex}
                        className={`shatter-piece shard-${shardIndex}`}
                        aria-hidden="true"
                        style={{
                          backgroundColor:
                            clearedColor && clearedColor.length <= 2
                              ? `var(--color-${clearedColor})`
                              : clearedColor || 'var(--p-gold)',
                        }}
                      />
                    ))}
                  </>
                ) : null}
              </div>
            );
          }),
        )}
      </div>
    );
  },
);

GameBoard.displayName = 'GameBoard';

export default GameBoard;
