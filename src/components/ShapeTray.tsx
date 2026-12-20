import React from 'react';
import { getDraggedShapePosition, type DraggingShapeState } from '../hooks/useBoardDrag';
import type { Shape } from '../utils/gameLogic';
import { t, type Language } from '../utils/i18n';
import { BlockSymbol } from './BlockSymbol';

/** Props accepted by `ShapeTray`. */
export interface ShapeTrayProps {
  /** Active UI locale. */
  lang: Language;
  /** Up to 3 tray piece slots (`null` for already-placed slots). */
  shapes: (Shape | null)[];
  /** Index of the piece currently being pointer-dragged, or `null`. */
  draggingIndex: number | null;
  /** Index of the piece currently selected via keyboard, or `null`. */
  selectedIndex: number | null;
  /** Optional index of the piece highlighted by the Smart Hint feature. */
  hintPieceIndex?: number | null;
  /** When `true`, renders geometric symbols inside tray blocks for colorblind clarity. */
  symbolMode?: boolean;
  /** Whether pointer/keyboard selection is currently disabled (e.g., game over). */
  disabled: boolean;
  /** Optional tutorial tooltip text rendered above the tray. */
  tutorialTooltip?: string | null;
  /** Starts pointer dragging for the piece at `index`. */
  onPointerDownShape: (event: React.PointerEvent, index: number, shape: Shape) => void;
  /** Toggles keyboard selection for the piece at `index` (WCAG 2.2 SC 2.5.7). */
  onToggleKeyboardSelect: (index: number) => void;
}

/**
 * Memoized tray displaying up to 3 playable shapes with both pointer drag and
 * keyboard button selection (`Enter` / `Space` / `1-3`).
 */
export const ShapeTray: React.FC<ShapeTrayProps> = React.memo(
  ({
    lang,
    shapes,
    draggingIndex,
    selectedIndex,
    hintPieceIndex = null,
    symbolMode = false,
    disabled,
    tutorialTooltip,
    onPointerDownShape,
    onToggleKeyboardSelect,
  }) => {
    const copy = t[lang];

    return (
      <div className="shapes-container">
        {tutorialTooltip ? (
          <div className="tutorial-tooltip" role="status" aria-live="polite">
            {tutorialTooltip}
          </div>
        ) : null}

        {shapes.map((shape, idx) => {
          const isDragging = draggingIndex === idx;
          const isSelected = selectedIndex === idx;
          const isHinted = hintPieceIndex === idx;
          const rows = shape?.matrix.length ?? 0;
          const cols = shape?.matrix[0]?.length ?? 0;

          if (!shape) {
            return <div key={idx} className="shape-wrapper" aria-hidden="true" />;
          }

          return (
            <div
              key={idx}
              role="button"
              tabIndex={disabled ? -1 : 0}
              aria-pressed={isSelected}
              aria-disabled={disabled}
              aria-label={`${copy.ariaPieceLabel} ${idx + 1} (${rows}×${cols})`}
              className={`shape-wrapper ${isDragging ? 'dragging' : ''} ${isSelected ? 'keyboard-selected' : ''} ${isHinted ? 'hint-selected' : ''}`}
              onPointerDown={(event) => {
                if (!disabled) {
                  onPointerDownShape(event, idx, shape);
                }
              }}
              onKeyDown={(event) => {
                if (disabled) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onToggleKeyboardSelect(idx);
                }
              }}
            >
              <div
                className="shape-preview"
                style={{
                  gridTemplateColumns: `repeat(${cols}, min(5vw, 22px))`,
                  gridTemplateRows: `repeat(${rows}, min(5vw, 22px))`,
                }}
              >
                {shape.matrix.map((row, r) =>
                  row.map((cell, c) => (
                    <div
                      key={`${r}-${c}`}
                      className={`shape-block ${cell ? '' : 'is-empty'}`}
                      style={cell ? { backgroundColor: shape.color } : undefined}
                    >
                      {symbolMode && cell ? <BlockSymbol color={shape.color} /> : null}
                    </div>
                  )),
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  },
);

ShapeTray.displayName = 'ShapeTray';

/** Props accepted by `DragGhost`. */
export interface DragGhostProps {
  drag: DraggingShapeState;
  ghostRef: React.RefObject<HTMLDivElement | null>;
  /** When `true`, mirrors colorblind symbols inside the floating drag ghost. */
  symbolMode?: boolean;
}

/** GPU-composited floating drag ghost synced via `translate3d`. */
export const DragGhost: React.FC<DragGhostProps> = ({ drag, ghostRef, symbolMode = false }) => {
  const { cellWidth, gap, shape } = drag;
  const { rows, cols, left, top } = getDraggedShapePosition(drag);
  return (
    <div
      ref={ghostRef}
      className="drag-ghost"
      aria-hidden="true"
      style={{ transform: `translate3d(${left}px, ${top}px, 0)` }}
    >
      <div
        className="shape-preview"
        style={{
          gap: `${gap}px`,
          gridTemplateColumns: `repeat(${cols}, ${cellWidth}px)`,
          gridTemplateRows: `repeat(${rows}, ${cellWidth}px)`,
        }}
      >
        {shape.matrix.map((row, r) =>
          row.map((cell, c) => (
            <div
              key={`${r}-${c}`}
              className={`shape-block ${cell ? '' : 'is-empty'}`}
              style={cell ? { backgroundColor: shape.color } : undefined}
            >
              {symbolMode && cell ? <BlockSymbol color={shape.color} /> : null}
            </div>
          )),
        )}
      </div>
    </div>
  );
};

export default ShapeTray;
