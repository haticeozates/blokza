import { random } from './seededRandom';

export type Grid = (string | null)[][];
export type Shape = {
  matrix: boolean[][];
  color: string;
};

export const GRID_SIZE = 8;

export const createEmptyGrid = (): Grid => {
  return Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(null));
};

// Daha düz (flat) ve göz yormayan modern pastel renkler
// Temalara göre dinamik değişebilmesi için CSS değişkenleri kullanıyoruz
const colors = [
  'var(--color-1)',
  'var(--color-2)',
  'var(--color-3)',
  'var(--color-4)',
  'var(--color-5)',
  'var(--color-6)',
];

export const SHAPES: Shape[] = [
  // --- 1. Kare (Square) Şekiller ---
  { matrix: [[true]], color: colors[0] }, // 1x1
  { matrix: [[true, true], [true, true]], color: colors[1] }, // 2x2
  { matrix: [[true, true, true], [true, true, true], [true, true, true]], color: colors[2] }, // 3x3

  // --- 2. Çizgi (Line) Şekiller ---
  { matrix: [[true, true]], color: colors[3] }, // 1x2 yatay
  { matrix: [[true], [true]], color: colors[3] }, // 1x2 dikey
  { matrix: [[true, true, true]], color: colors[4] }, // 1x3 yatay
  { matrix: [[true], [true], [true]], color: colors[4] }, // 1x3 dikey
  { matrix: [[true, true, true, true]], color: colors[5] }, // 1x4 yatay
  { matrix: [[true], [true], [true], [true]], color: colors[5] }, // 1x4 dikey
  { matrix: [[true, true, true, true, true]], color: colors[0] }, // 1x5 yatay
  { matrix: [[true], [true], [true], [true], [true]], color: colors[0] }, // 1x5 dikey

  // --- 3. Küçük L (2x2) Şekiller ---
  { matrix: [[true, false], [true, true]], color: colors[0] }, // Sol Alt
  { matrix: [[false, true], [true, true]], color: colors[1] }, // Sağ Alt
  { matrix: [[true, true], [true, false]], color: colors[2] }, // Sol Üst
  { matrix: [[true, true], [false, true]], color: colors[3] }, // Sağ Üst

  // --- 4. Büyük L (3x3) Şekiller ---
  { matrix: [[true, false, false], [true, false, false], [true, true, true]], color: colors[4] }, // Sol Alt Uzun
  { matrix: [[false, false, true], [false, false, true], [true, true, true]], color: colors[5] }, // Sağ Alt Uzun
  { matrix: [[true, true, true], [true, false, false], [true, false, false]], color: colors[0] }, // Sol Üst Uzun
  { matrix: [[true, true, true], [false, false, true], [false, false, true]], color: colors[1] }, // Sağ Üst Uzun

  // --- 5. Orta L (3x2 / 2x3) Şekiller ---
  { matrix: [[true, false], [true, false], [true, true]], color: colors[2] }, // 3x2 Sol Alt
  { matrix: [[false, true], [false, true], [true, true]], color: colors[3] }, // 3x2 Sağ Alt
  { matrix: [[true, true], [true, false], [true, false]], color: colors[4] }, // 3x2 Sol Üst
  { matrix: [[true, true], [false, true], [false, true]], color: colors[5] }, // 3x2 Sağ Üst
  { matrix: [[true, true, true], [true, false, false]], color: colors[0] }, // 2x3 Sol Üst
  { matrix: [[true, true, true], [false, false, true]], color: colors[1] }, // 2x3 Sağ Üst
  { matrix: [[true, false, false], [true, true, true]], color: colors[2] }, // 2x3 Sol Alt
  { matrix: [[false, false, true], [true, true, true]], color: colors[3] }, // 2x3 Sağ Alt

  // --- 6. T Şekilleri (T-Shapes) ---
  { matrix: [[true, true, true], [false, true, false]], color: colors[4] }, // T Aşağı
  { matrix: [[false, true, false], [true, true, true]], color: colors[5] }, // T Yukarı
  { matrix: [[true, false], [true, true], [true, false]], color: colors[0] }, // T Sağa
  { matrix: [[false, true], [true, true], [false, true]], color: colors[1] }, // T Sola

  // --- 7. Z ve S Şekilleri (Z / S Shapes) ---
  { matrix: [[true, true, false], [false, true, true]], color: colors[0] }, // Z Yatay
  { matrix: [[false, true, true], [true, true, false]], color: colors[1] }, // S Yatay
  { matrix: [[true, false], [true, true], [false, true]], color: colors[2] }, // Z Dikey
  { matrix: [[false, true], [true, true], [true, false]], color: colors[3] }, // S Dikey

  // --- 8. Çapraz / Merdiven (Diagonal) Şekiller ---
  { matrix: [[true, false], [false, true]], color: colors[4] }, // 2'li Çapraz Sol
  { matrix: [[false, true], [true, false]], color: colors[5] }, // 2'li Çapraz Sağ
  { matrix: [[true, false, false], [false, true, false], [false, false, true]], color: colors[0] }, // 3'lü Çapraz Sol
  { matrix: [[false, false, true], [false, true, false], [true, false, false]], color: colors[1] }, // 3'lü Çapraz Sağ
];

export const getRandomShapes = (count: number = 3, grid?: Grid): (Shape | null)[] => {
  let bestShapes: Shape[] = [];
  
  // Önce her birinin TEK BAŞINA sığabildiği 3 şekil bulmaya çalışalım (Adaletli Dağıtım)
  for (let attempt = 0; attempt < 50; attempt++) {
    const shapes: Shape[] = [];
    for (let i = 0; i < count; i++) {
      const randomIndex = Math.floor(random() * SHAPES.length);
      shapes.push(SHAPES[randomIndex]);
    }
    
    bestShapes = shapes;
    
    if (!grid) return shapes; // İlk açılışta boş grid ise direkt ver
    
    let allFit = true;
    for (const shape of shapes) {
      if (!shape) continue;
      let shapeFits = false;
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (canPlaceShape(grid, shape, r, c)) {
            shapeFits = true;
            break;
          }
        }
        if (shapeFits) break;
      }
      if (!shapeFits) {
        allFit = false;
        break;
      }
    }
    
    if (allFit) {
      return shapes;
    }
  }
  
  // 50 denemeye rağmen 3'ü birden sığmıyorsa, en az 1 tanesinin sığdığı eski sisteme dön
  for (let attempt = 0; attempt < 20; attempt++) {
    const shapes: Shape[] = [];
    for (let i = 0; i < count; i++) {
      const randomIndex = Math.floor(random() * SHAPES.length);
      shapes.push(SHAPES[randomIndex]);
    }
    
    bestShapes = shapes;
    
    if (!grid || !checkGameOver(grid, shapes)) {
      return shapes;
    }
  }
  
  return bestShapes;
};

// Check if a shape can be placed on the grid at (row, col)
export const canPlaceShape = (grid: Grid, shape: Shape, startRow: number, startCol: number): boolean => {
  const matrix = shape.matrix;
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        const gridRow = startRow + r;
        const gridCol = startCol + c;
        if (
          gridRow < 0 || gridRow >= GRID_SIZE ||
          gridCol < 0 || gridCol >= GRID_SIZE ||
          grid[gridRow][gridCol] !== null
        ) {
          return false;
        }
      }
    }
  }
  return true;
};

// Place shape on grid and return the new grid
export const placeShape = (grid: Grid, shape: Shape, startRow: number, startCol: number): Grid => {
  const newGrid = grid.map(row => [...row]);
  const matrix = shape.matrix;
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        newGrid[startRow + r][startCol + c] = shape.color;
      }
    }
  }
  return newGrid;
};

// Check and clear full rows/cols
export const clearFullLines = (grid: Grid): { newGrid: Grid, clearedCount: number, clearedRows: number[], clearedCols: number[] } => {
  const rowsToClear = new Set<number>();
  const colsToClear = new Set<number>();

  for (let r = 0; r < GRID_SIZE; r++) {
    if (grid[r].every(cell => cell !== null)) {
      rowsToClear.add(r);
    }
  }

  for (let c = 0; c < GRID_SIZE; c++) {
    let colFull = true;
    for (let r = 0; r < GRID_SIZE; r++) {
      if (grid[r][c] === null) {
        colFull = false;
        break;
      }
    }
    if (colFull) {
      colsToClear.add(c);
    }
  }

  const newGrid = grid.map(row => [...row]);
  let blocksCleared = 0;

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (rowsToClear.has(r) || colsToClear.has(c)) {
        if (newGrid[r][c] !== null) {
          newGrid[r][c] = null;
          blocksCleared++;
        }
      }
    }
  }

  const clearedCount = rowsToClear.size + colsToClear.size;
  return { newGrid, clearedCount, clearedRows: Array.from(rowsToClear), clearedCols: Array.from(colsToClear) };
};

// Check if any of the given shapes can be placed ANYWHERE on the grid
export const checkGameOver = (grid: Grid, shapes: (Shape | null)[]): boolean => {
  if (shapes.every(s => s === null)) return false; // Waiting for new shapes
  
  for (const shape of shapes) {
    if (!shape) continue;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (canPlaceShape(grid, shape, r, c)) {
          return false; // Can still play
        }
      }
    }
  }
  return true; // None of the shapes can be placed
};

export const getRandomShape = (): Shape => {
  const randomIndex = Math.floor(random() * SHAPES.length);
  return SHAPES[randomIndex];
};

export const rotateShape = (shape: Shape): Shape => {
  const matrix = shape.matrix;
  const rows = matrix.length;
  const cols = matrix[0].length;
  const newMatrix: boolean[][] = [];

  for (let c = 0; c < cols; c++) {
    newMatrix[c] = [];
    for (let r = 0; r < rows; r++) {
      newMatrix[c][r] = matrix[rows - 1 - r][c];
    }
  }

  return { matrix: newMatrix, color: shape.color };
};
