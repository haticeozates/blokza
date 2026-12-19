import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardPosition } from '../components/GameBoard';
import { GRID_SIZE, type Shape } from '../utils/gameLogic';
import { sounds } from '../utils/sounds';
import type { GameTimersApi } from './useGameTimers';

/** Floating pointer-drag preview state rendered outside the board container. */
export interface DraggingShapeState {
  index: number;
  shape: Shape;
  x: number;
  y: number;
  cellWidth: number;
  gap: number;
}

/** Computes responsive vertical lift offset so fingers do not obscure the dragged shape. */
export const getDragLiftOffset = (): number => {
  if (window.innerWidth <= 420) return 28;
  if (window.innerWidth <= 768) return 34;
  return 30;
};

/** Computes top-left screen coordinates and dimensions for a dragged piece ghost. */
export const getDraggedShapePosition = (drag: DraggingShapeState) => {
  const rows = drag.shape.matrix.length;
  const cols = drag.shape.matrix[0]?.length ?? 1;
  const shapeWidth = cols * drag.cellWidth + (cols - 1) * drag.gap;
  const shapeHeight = rows * drag.cellWidth + (rows - 1) * drag.gap;
  return {
    left: drag.x - shapeWidth / 2,
    top: drag.y - shapeHeight - getDragLiftOffset(),
    rows,
    cols,
  };
};

/** Options supplied to `useBoardDrag`. */
export interface UseBoardDragOptions {
  /** Active screen mode (`'menu' | 'playing' | 'tutorial'`). */
  gameState: 'menu' | 'playing' | 'tutorial';
  /** Whether interactions are blocked (game over or modal open). */
  disabled: boolean;
  /** Active tray slots (`null` for used slots). */
  shapes: (Shape | null)[];
  /** Ref to the `.grid-board` DOM element. */
  gridRef: React.RefObject<HTMLDivElement | null>;
  /** Managed RAF timer helper. */
  timers: GameTimersApi;
  /** Callback attempting to place a piece at `(row, col)`. */
  onPlaceShape: (index: number, shape: Shape, row: number, col: number) => boolean;
}

/**
 * Encapsulates pointer drag-and-drop (with `hoverPosRef` for fresh drop coords
 * and RAF-throttled ghost transforms) AND WCAG 2.2 SC 2.5.7 keyboard placement
 * (`1-3` piece pick, arrows move, `Enter`/`Space` place, `Esc` cancel).
 */
export function useBoardDrag({
  gameState,
  disabled,
  shapes,
  gridRef,
  timers,
  onPlaceShape,
}: UseBoardDragOptions) {
  const [draggingShape, setDraggingShape] = useState<DraggingShapeState | null>(null);
  const [hoverPos, setHoverPos] = useState<BoardPosition | null>(null);
  const [selectedPieceIndex, setSelectedPieceIndex] = useState<number | null>(null);
  const [keyboardCursor, setKeyboardCursor] = useState<BoardPosition>({ row: 3, col: 3 });

  const dragGhostRef = useRef<HTMLDivElement>(null);
  const dragLatestRef = useRef<DraggingShapeState | null>(null);
  const dragGridRectRef = useRef<DOMRect | null>(null);
  const hoverPosRef = useRef<BoardPosition | null>(null);

  const resetInteraction = useCallback(() => {
    timers.cancelFrame();
    dragLatestRef.current = null;
    dragGridRectRef.current = null;
    hoverPosRef.current = null;
    setDraggingShape(null);
    setHoverPos(null);
    setSelectedPieceIndex(null);
  }, [timers]);

  useEffect(() => {
    if (gameState === 'menu' || disabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === '1' || event.key === '2' || event.key === '3') {
        const idx = Number(event.key) - 1;
        if (shapes[idx]) {
          sounds.playPickup();
          setSelectedPieceIndex((prev) => (prev === idx ? null : idx));
        }
        return;
      }
      if (selectedPieceIndex === null) return;
      const activeShape = shapes[selectedPieceIndex];
      if (!activeShape) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        setSelectedPieceIndex(null);
        return;
      }

      const maxRow = Math.max(0, GRID_SIZE - activeShape.matrix.length);
      const maxCol = Math.max(0, GRID_SIZE - (activeShape.matrix[0]?.length ?? 1));

      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setKeyboardCursor((prev) => ({
          row: Math.max(0, prev.row - 1),
          col: Math.min(maxCol, prev.col),
        }));
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setKeyboardCursor((prev) => ({
          row: Math.min(maxRow, prev.row + 1),
          col: Math.min(maxCol, prev.col),
        }));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setKeyboardCursor((prev) => ({
          row: Math.min(maxRow, prev.row),
          col: Math.max(0, prev.col - 1),
        }));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setKeyboardCursor((prev) => ({
          row: Math.min(maxRow, prev.row),
          col: Math.min(maxCol, prev.col + 1),
        }));
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (onPlaceShape(selectedPieceIndex, activeShape, keyboardCursor.row, keyboardCursor.col)) {
          setSelectedPieceIndex(null);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled, gameState, keyboardCursor, onPlaceShape, selectedPieceIndex, shapes]);

  const handlePointerDownShape = useCallback(
    (event: React.PointerEvent, index: number, shape: Shape) => {
      if (disabled || !gridRef.current) return;
      const gridRect = gridRef.current.getBoundingClientRect();
      const styles = window.getComputedStyle(gridRef.current);
      const gap =
        Number.parseFloat(styles.columnGap || styles.gap || '0') ||
        (window.innerWidth >= 768 ? 4 : 3);
      const cellWidth = (gridRect.width - (GRID_SIZE - 1) * gap) / GRID_SIZE;
      const dragState: DraggingShapeState = {
        index,
        shape,
        x: event.clientX,
        y: event.clientY,
        cellWidth,
        gap,
      };

      event.preventDefault();
      if (event.currentTarget instanceof HTMLElement && event.currentTarget.setPointerCapture) {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      sounds.playPickup();
      setSelectedPieceIndex(null);
      dragGridRectRef.current = gridRect;
      dragLatestRef.current = dragState;
      setDraggingShape(dragState);
    },
    [disabled, gridRef],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent) => {
      const drag = dragLatestRef.current;
      const gridRect = dragGridRectRef.current;
      if (!drag || !gridRect) return;

      const nextDrag = { ...drag, x: event.clientX, y: event.clientY };
      dragLatestRef.current = nextDrag;

      timers.scheduleFrame(() => {
        const latest = dragLatestRef.current;
        const ghost = dragGhostRef.current;
        if (!latest || !ghost) return;
        const { left, top } = getDraggedShapePosition(latest);
        ghost.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      });

      const { cellWidth, gap, shape } = nextDrag;
      const cols = shape.matrix[0]?.length ?? 1;
      const shapeWidth = cols * cellWidth + (cols - 1) * gap;
      const shapeHeight = shape.matrix.length * cellWidth + (shape.matrix.length - 1) * gap;
      const relativeX = event.clientX - shapeWidth / 2 - gridRect.left;
      const relativeY = event.clientY - shapeHeight - getDragLiftOffset() - gridRect.top;
      const isNearBoard =
        relativeX > -shapeWidth &&
        relativeY > -shapeHeight &&
        relativeX < gridRect.width + shapeWidth &&
        relativeY < gridRect.height + shapeHeight;

      const nextHover = isNearBoard
        ? {
            row: Math.round(relativeY / (cellWidth + gap)),
            col: Math.round(relativeX / (cellWidth + gap)),
          }
        : null;

      hoverPosRef.current = nextHover;
      setHoverPos((prev) =>
        prev?.row === nextHover?.row && prev?.col === nextHover?.col ? prev : nextHover,
      );
    },
    [timers],
  );

  const handlePointerUp = useCallback(() => {
    const activeDrag = dragLatestRef.current;
    if (!activeDrag) return;
    if (hoverPosRef.current) {
      onPlaceShape(activeDrag.index, activeDrag.shape, hoverPosRef.current.row, hoverPosRef.current.col);
    }
    timers.cancelFrame();
    dragLatestRef.current = null;
    dragGridRectRef.current = null;
    hoverPosRef.current = null;
    setDraggingShape(null);
    setHoverPos(null);
  }, [onPlaceShape, timers]);

  const handleToggleKeyboardPiece = useCallback(
    (index: number) => {
      if (!shapes[index]) return;
      setSelectedPieceIndex((prev) => (prev === index ? null : index));
    },
    [shapes],
  );

  const handleCellSelect = useCallback(
    (row: number, col: number) => {
      if (selectedPieceIndex === null) return;
      const shape = shapes[selectedPieceIndex];
      if (!shape) return;
      setKeyboardCursor({ row, col });
      if (onPlaceShape(selectedPieceIndex, shape, row, col)) {
        setSelectedPieceIndex(null);
      }
    },
    [onPlaceShape, selectedPieceIndex, shapes],
  );

  const activeKeyboardShape = selectedPieceIndex !== null ? shapes[selectedPieceIndex] : null;
  const previewShape = draggingShape ? draggingShape.shape : activeKeyboardShape;
  const previewPos = draggingShape ? hoverPos : activeKeyboardShape ? keyboardCursor : null;

  return {
    draggingShape,
    dragGhostRef,
    selectedPieceIndex,
    keyboardCursor: activeKeyboardShape ? keyboardCursor : null,
    previewShape,
    previewPos,
    resetInteraction,
    handlePointerDownShape,
    handlePointerMove,
    handlePointerUp,
    handleToggleKeyboardPiece,
    handleCellSelect,
  };
}
