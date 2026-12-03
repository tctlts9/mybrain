/**
 * ============================================================================
 * FILE: PolyominoSquarePage.tsx — TRANG LUYỆN TẬP XẾP KHỐI VUÔNG (SQUARE BLOCK)
 * ============================================================================
 * Công việc của file:
 * 1. Hiển thị trò chơi xếp các mảnh khối zíc-zắc (polyomino) màu cam rực rỡ vào
 *    khay vuông màu xanh ngọc mint kích thước 5×5 đến 8×8 qua 5 cấp độ (30 màn
 *    đã kiểm chứng toán học lấp kín 100% không trùng ô).
 * 2. Hỗ trợ hai kiểu thao tác trực quan: chọn mảnh + chạm vào lưới để đặt
 *    (có bóng xem trước hợp lệ/trùng ô) HOẶC kéo-thả trực tiếp bằng chuột/cảm ứng.
 * 3. Hỗ trợ xoay ±90°, lật gương, nhấc mảnh về khay, gợi ý thông minh, phím tắt
 *    (R / Mũi tên để xoay, F để lật, Delete để gỡ) và kiểm tra thắng theo mọi
 *    cách lấp kín hợp lệ.
 * 4. Cổng Bắt đầu trước khi hiện đề & bấm giờ, lưu Top 3 kỷ lục theo từng cấp độ.
 * ============================================================================
 */
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Sparkles,
  Lightbulb,
  Pause,
  Play,
  BookOpen,
  X,
  History,
  Trash2,
  Blocks,
  RefreshCw,
  ArrowUpFromLine,
} from 'lucide-react';
import { useLanguage } from '../../context/translations';
import { playSpeakerChime } from '../../utils/mental-math-voice';
// ============================================================================
// TYPES, POLYOMINO MATH & 30 VERIFIED PUZZLE LEVELS
// ============================================================================
export type SquareBlockDifficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'master';

interface CellCoord {
  r: number;
  c: number;
}

interface RawPuzzleSpec {
  id: string;
  tier: SquareBlockDifficulty;
  size: number;
  nameVi: string;
  nameEn: string;
  grid: string[];
}

interface PolyPieceDef {
  id: string; // 'a'..'g'
  index: number;
  baseCells: CellCoord[]; // normalized to minR=0, minC=0
  solutionCells: CellCoord[]; // original solution placement in N x N grid
  solutionMinR: number;
  solutionMinC: number;
  fill: string;
  edgeLight: string;
  edgeDark: string;
}

interface PolyPieceRuntime {
  id: string;
  rotSteps: number; // 0 | 1 | 2 | 3 (90 deg steps clockwise)
  flipped: boolean;
  placedAnchor: CellCoord | null; // top-left of transformed bounding box on board
}

interface DifficultyMeta {
  id: SquareBlockDifficulty;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}

type GameStatus = 'idle' | 'running' | 'paused' | 'completed';

interface SquareBlockRecord {
  id: string;
  difficulty: SquareBlockDifficulty;
  puzzleNameVi: string;
  puzzleNameEn: string;
  timeMs: number;
  moves: number;
  hintsUsed: number;
  createdAt: number;
}

const RECORDS_STORAGE_KEY = 'polyomino_square_records_v1';

export const SQUARE_BLOCK_DIFFICULTIES: DifficultyMeta[] = [
  {
    id: 'easy',
    labelVi: 'Dễ',
    labelEn: 'Easy',
    descVi: '6 màn 5×5 · 4 mảnh zíc-zắc kinh điển dễ làm quen',
    descEn: '6 boards (5×5) · Classic 4 interlocking zigzag pieces',
  },
  {
    id: 'medium',
    labelVi: 'TB',
    labelEn: 'Medium',
    descVi: '6 màn 6×6 · 5 mảnh bậc thang đòi hỏi xoay linh hoạt',
    descEn: '6 boards (6×6) · 5 stepped pieces with tricky turns',
  },
  {
    id: 'hard',
    labelVi: 'Khó',
    labelEn: 'Hard',
    descVi: '6 màn 6×6 · 6 mảnh gài khít thử thách tư duy không gian',
    descEn: '6 boards (6×6) · 6 tightly interlocking spatial pieces',
  },
  {
    id: 'expert',
    labelVi: 'Chuyên gia',
    labelEn: 'Expert',
    descVi: '6 màn 7×7 · 6 đại khối zíc-zắc nhiều góc khuất',
    descEn: '6 boards (7×7) · 6 sweeping zigzag matrices',
  },
  {
    id: 'master',
    labelVi: 'Siêu Trí tuệ',
    labelEn: 'Master',
    descVi: '6 màn 8×8 · 7 khối đa giác phức hợp đỉnh cao',
    descEn: '6 boards (8×8) · 7 complex multi-branching polyominoes',
  },
];

// Vivid tangerine-orange sculptural palette inspired directly by the physical tray puzzle
const ORANGE_PIECE_PALETTE = [
  { fill: '#ff6d1f', edgeLight: '#ffb380', edgeDark: '#c2410c' },
  { fill: '#f97316', edgeLight: '#fed7aa', edgeDark: '#9a3412' },
  { fill: '#fb8500', edgeLight: '#ffd180', edgeDark: '#b45309' },
  { fill: '#ea580c', edgeLight: '#fdba74', edgeDark: '#7c2d12' },
  { fill: '#ff7b29', edgeLight: '#ffc9a3', edgeDark: '#b83e0b' },
  { fill: '#f59e0b', edgeLight: '#fde68a', edgeDark: '#b45309' },
  { fill: '#ff5c1a', edgeLight: '#ffad85', edgeDark: '#9f2a06' },
];

// 30 Mathematically Verified N x N Zigzag Square Partitions (6 per tier)
const SQUARE_PUZZLE_SPECS: RawPuzzleSpec[] = [
  // EASY: 5x5, 4 interlocking pieces
  {
    id: 'e1',
    tier: 'easy',
    size: 5,
    nameVi: '4 Mảnh Zíc Zắc',
    nameEn: '4-Piece Zigzag',
    grid: ['daabb', 'ddaab', 'daabb', 'dcabc', 'dcccc'],
  },
  {
    id: 'e2',
    tier: 'easy',
    size: 5,
    nameVi: '4 Mảnh Bậc Thang',
    nameEn: '4-Piece Staircase',
    grid: ['ccccc', 'caaaa', 'aadab', 'ddddb', 'dbbbb'],
  },
  {
    id: 'e3',
    tier: 'easy',
    size: 5,
    nameVi: '4 Mảnh Chữ Chi',
    nameEn: '4-Piece Interlock',
    grid: ['ccccc', 'aaaac', 'dabaa', 'dbbbb', 'ddddb'],
  },
  {
    id: 'e4',
    tier: 'easy',
    size: 5,
    nameVi: '4 Mảnh Móc Câu',
    nameEn: '4-Piece Hook',
    grid: ['bbddd', 'bbbdd', 'bbaaa', 'cccca', 'cccaa'],
  },
  {
    id: 'e5',
    tier: 'easy',
    size: 5,
    nameVi: '4 Mảnh Góc Xoay',
    nameEn: '4-Piece Corner Fold',
    grid: ['dcccc', 'ddccc', 'ddbbb', 'ddbba', 'aaaaa'],
  },
  {
    id: 'e6',
    tier: 'easy',
    size: 5,
    nameVi: '4 Mảnh Chữ T Ngược',
    nameEn: '4-Piece T-Lock',
    grid: ['aaaaa', 'cacca', 'cccdb', 'ddddb', 'ddbbb'],
  },

  // MEDIUM: 6x6, 5 interlocking pieces
  {
    id: 'm1',
    tier: 'medium',
    size: 6,
    nameVi: '5 Mảnh Zíc Zắc',
    nameEn: '5-Piece Zigzag',
    grid: ['cccccc', 'ddddce', 'adadee', 'adadbe', 'adabbe', 'aaaabb'],
  },
  {
    id: 'm2',
    tier: 'medium',
    size: 6,
    nameVi: 'Bậc Thang Kép',
    nameEn: 'Double Steps',
    grid: ['aeeeec', 'abedec', 'abbdec', 'aabddc', 'abbdcc', 'aabddc'],
  },
  {
    id: 'm3',
    tier: 'medium',
    size: 6,
    nameVi: 'Xoắn Ốc Cam',
    nameEn: 'Amber Spiral',
    grid: ['eeeeaa', 'eaeaad', 'eaaadd', 'ebbbdb', 'cbcbbb', 'cccccc'],
  },
  {
    id: 'm4',
    tier: 'medium',
    size: 6,
    nameVi: '5 Mảnh Đan Chéo',
    nameEn: '5-Piece Weave',
    grid: ['cbbbaa', 'ccbaaa', 'ccbbaa', 'cddeee', 'cdddee', 'cddeee'],
  },
  {
    id: 'm5',
    tier: 'medium',
    size: 6,
    nameVi: 'Nhịp Thang 6×6',
    nameEn: 'Six-Step Cadence',
    grid: ['bbbaaa', 'ccbbaa', 'ccbbaa', 'ccccee', 'eeeeed', 'dddddd'],
  },
  {
    id: 'm6',
    tier: 'medium',
    size: 6,
    nameVi: 'Ngũ Khối Góc Cạnh',
    nameEn: 'Angular Pentad',
    grid: ['daaeee', 'daaeee', 'daccee', 'daaccc', 'dabcbb', 'ddbbbb'],
  },

  // HARD: 6x6, 6 interlocking pieces
  {
    id: 'h1',
    tier: 'hard',
    size: 6,
    nameVi: 'Lục Khối Gài',
    nameEn: 'Six-Piece Lock',
    grid: ['ffaeec', 'faaecc', 'fdaeec', 'bdaedc', 'bddddc', 'bbbbbc'],
  },
  {
    id: 'h2',
    tier: 'hard',
    size: 6,
    nameVi: 'Răng Cưa 6 Mảnh',
    nameEn: '6-Piece Sawtooth',
    grid: ['aaaaae', 'cafdae', 'cffdee', 'ccfdde', 'cffbdd', 'cbbbbb'],
  },
  {
    id: 'h3',
    tier: 'hard',
    size: 6,
    nameVi: 'Mê Cung Vuông',
    nameEn: 'Square Labyrinth',
    grid: ['bddddd', 'bbdede', 'bfeeee', 'bfccca', 'bfcaca', 'bffaaa'],
  },
  {
    id: 'h4',
    tier: 'hard',
    size: 6,
    nameVi: '6 Mảnh Chốt Khóa',
    nameEn: 'Keystone Hexad',
    grid: ['fffffb', 'fdddbb', 'ddedbb', 'cceeeb', 'caaeee', 'ccaaaa'],
  },
  {
    id: 'h5',
    tier: 'hard',
    size: 6,
    nameVi: 'Khớp Nối Phức Hợp',
    nameEn: 'Compound Joint',
    grid: ['fbbbbb', 'fffbaa', 'fffbaa', 'ddceea', 'ddceea', 'dcccee'],
  },
  {
    id: 'h6',
    tier: 'hard',
    size: 6,
    nameVi: 'Lục Khối Zíc Zắc',
    nameEn: '6-Piece Zigzag Lock',
    grid: ['ebbbbb', 'eeecbc', 'eecccc', 'fddddd', 'ffdaaa', 'ffaaaa'],
  },

  // EXPERT: 7x7, 6 interlocking pieces
  {
    id: 'x1',
    tier: 'expert',
    size: 7,
    nameVi: 'Đại Bậc Thang 7×7',
    nameEn: 'Grand 7×7 Steps',
    grid: [
      'abbbbbd',
      'aaaabdd',
      'accbbde',
      'afccbde',
      'affccde',
      'afccdde',
      'ffffeee',
    ],
  },
  {
    id: 'x2',
    tier: 'expert',
    size: 7,
    nameVi: 'Hợp Khối Zíc Zắc',
    nameEn: 'Zigzag Matrix',
    grid: [
      'ddddaff',
      'dcdaaaf',
      'cccccaf',
      'bbcbcaf',
      'ebbbbaf',
      'ebbeaaf',
      'eeeeeef',
    ],
  },
  {
    id: 'x3',
    tier: 'expert',
    size: 7,
    nameVi: 'Ma Trận 6 Khối',
    nameEn: '6-Block Matrix',
    grid: [
      'fffffff',
      'efbbdaa',
      'efbddda',
      'eebbdaa',
      'ebbcdda',
      'eebcdaa',
      'eccccca',
    ],
  },
  {
    id: 'x4',
    tier: 'expert',
    size: 7,
    nameVi: 'Bảy Hàng Gài Khít',
    nameEn: 'Seven-Row Interlock',
    grid: [
      'eeedddd',
      'eeedddd',
      'ebbdaaa',
      'ebaaaaa',
      'bbbfffa',
      'ccbbfff',
      'ccccccf',
    ],
  },
  {
    id: 'x5',
    tier: 'expert',
    size: 7,
    nameVi: 'Xoáy Lục Khối 7×7',
    nameEn: '7×7 Vortex Hexad',
    grid: [
      'aaaaaaa',
      'aadddbb',
      'ddddbbc',
      'eeedbbc',
      'eeebbcc',
      'eefffcc',
      'fffffcc',
    ],
  },
  {
    id: 'x6',
    tier: 'expert',
    size: 7,
    nameVi: 'Cầu Nối Bậc Thang',
    nameEn: 'Stepped Bridge 7×7',
    grid: [
      'fffcccc',
      'fffccaa',
      'efccaaa',
      'efddaaa',
      'eeddbbb',
      'eeddbbb',
      'eeeddbb',
    ],
  },

  // MASTER: 8x8, 7 interlocking pieces
  {
    id: 's1',
    tier: 'master',
    size: 8,
    nameVi: 'Siêu Khối 8×8 #1',
    nameEn: 'Master 8×8 #1',
    grid: [
      'ccfddddb',
      'cfffdadb',
      'ccfgdadb',
      'cffgaabb',
      'ccfggaab',
      'cgggeabb',
      'cgeeeaab',
      'ggeeeeee',
    ],
  },
  {
    id: 's2',
    tier: 'master',
    size: 8,
    nameVi: 'Siêu Khối 8×8 #2',
    nameEn: 'Master 8×8 #2',
    grid: [
      'bbbbbbbb',
      'cbeeeebg',
      'ceeefeeg',
      'cffffegg',
      'ccfaffgg',
      'caaaaffd',
      'ccccaafd',
      'caaaaddd',
    ],
  },
  {
    id: 's3',
    tier: 'master',
    size: 8,
    nameVi: 'Đỉnh Cao 7 Mảnh',
    nameEn: '7-Piece Pinnacle',
    grid: [
      'ffgggggd',
      'fggegdgd',
      'ffaedddd',
      'faaecdcd',
      'faeecdcc',
      'faaecccb',
      'faeeecbb',
      'faaebbbb',
    ],
  },
  {
    id: 's4',
    tier: 'master',
    size: 8,
    nameVi: 'Siêu Khối 8×8 #4',
    nameEn: 'Master 8×8 #4',
    grid: [
      'bffgggcc',
      'bbfgggcc',
      'bffgdggc',
      'bfffddcc',
      'bbffdddc',
      'ebbbdddc',
      'eebaaadd',
      'eeeeaaaa',
    ],
  },
  {
    id: 's5',
    tier: 'master',
    size: 8,
    nameVi: 'Siêu Khối 8×8 #5',
    nameEn: 'Master 8×8 #5',
    grid: [
      'dddddbbf',
      'cccddbbf',
      'ccccbbff',
      'accabffe',
      'aaaaffee',
      'aaaeeeee',
      'agaeggge',
      'ggggggge',
    ],
  },
  {
    id: 's6',
    tier: 'master',
    size: 8,
    nameVi: 'Thiên La Địa Võng',
    nameEn: 'Master Grid Citadel',
    grid: [
      'eeeeeeee',
      'geffffae',
      'ggfffcaa',
      'gggfccaa',
      'gdgdbcca',
      'gdgdbcca',
      'ddddbcca',
      'ddbbbbba',
    ],
  },
];

// ============================================================================
// POLYOMINO GEOMETRY HELPERS
// ============================================================================
const parsePuzzlePieces = (spec: RawPuzzleSpec): PolyPieceDef[] => {
  const byId = new Map<string, CellCoord[]>();
  for (let r = 0; r < spec.size; r++) {
    const row = spec.grid[r];
    for (let c = 0; c < spec.size; c++) {
      const ch = row[c];
      const list = byId.get(ch) ?? [];
      list.push({ r, c });
      byId.set(ch, list);
    }
  }
  const sortedIds = Array.from(byId.keys()).sort();
  return sortedIds.map((id, idx) => {
    const cells = byId.get(id)!;
    const minR = Math.min(...cells.map((p) => p.r));
    const minC = Math.min(...cells.map((p) => p.c));
    const palette = ORANGE_PIECE_PALETTE[idx % ORANGE_PIECE_PALETTE.length];
    return {
      id,
      index: idx,
      baseCells: cells.map((p) => ({ r: p.r - minR, c: p.c - minC })),
      solutionCells: cells,
      solutionMinR: minR,
      solutionMinC: minC,
      ...palette,
    };
  });
};

const transformPolyCells = (
  baseCells: CellCoord[],
  rotSteps: number,
  flipped: boolean
): { cells: CellCoord[]; rows: number; cols: number } => {
  let pts = baseCells.map((p) => ({
    r: p.r,
    c: flipped ? -p.c : p.c,
  }));
  const steps = ((rotSteps % 4) + 4) % 4;
  for (let s = 0; s < steps; s++) {
    // 90° clockwise: (r, c) -> (c, -r)
    pts = pts.map((p) => ({ r: p.c, c: -p.r }));
  }
  const minR = Math.min(...pts.map((p) => p.r));
  const maxR = Math.max(...pts.map((p) => p.r));
  const minC = Math.min(...pts.map((p) => p.c));
  const maxC = Math.max(...pts.map((p) => p.c));
  return {
    cells: pts.map((p) => ({ r: p.r - minR, c: p.c - minC })),
    rows: maxR - minR + 1,
    cols: maxC - minC + 1,
  };
};

const createInitialRuntime = (
  pieces: PolyPieceDef[],
  difficulty: SquareBlockDifficulty
): Record<string, PolyPieceRuntime> => {
  const out: Record<string, PolyPieceRuntime> = {};
  const scrambles =
    difficulty === 'easy'
      ? [0]
      : difficulty === 'medium'
        ? [1, 2, 3, 0, 1]
        : [1, 3, 2, 1, 2, 3, 1];
  pieces.forEach((p, idx) => {
    out[p.id] = {
      id: p.id,
      rotSteps: difficulty === 'easy' ? 0 : scrambles[idx % scrambles.length],
      flipped: false,
      placedAnchor: null,
    };
  });
  return out;
};

// ============================================================================
// TIMING & TOP-3 RECORDS HELPERS
// ============================================================================
const formatDurationClock = (ms: number): string => {
  const safe = Math.max(0, ms);
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(
    centis
  ).padStart(2, '0')}`;
};

const capToTop3PerTier = (list: SquareBlockRecord[]): SquareBlockRecord[] => {
  const grouped = new Map<SquareBlockDifficulty, SquareBlockRecord[]>();
  for (const item of list) {
    const arr = grouped.get(item.difficulty) ?? [];
    arr.push(item);
    grouped.set(item.difficulty, arr);
  }
  const result: SquareBlockRecord[] = [];
  for (const meta of SQUARE_BLOCK_DIFFICULTIES) {
    const bucket = grouped.get(meta.id) ?? [];
    bucket.sort((a, b) => a.timeMs - b.timeMs || b.createdAt - a.createdAt);
    result.push(...bucket.slice(0, 3));
  }
  return result;
};

const loadStoredRecords = (): SquareBlockRecord[] => {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return capToTop3PerTier(parsed);
  } catch {
    return [];
  }
};

// ============================================================================
// COMPONENT: MINI / SCULPTED POLYOMINO RENDERER
// ============================================================================
interface PolyPiecePreviewProps {
  cells: CellCoord[];
  rows: number;
  cols: number;
  fill: string;
  edgeLight: string;
  edgeDark: string;
  maxPx?: number;
}

const PolyPiecePreview: React.FC<PolyPiecePreviewProps> = ({
  cells,
  rows,
  cols,
  fill,
  edgeLight,
  edgeDark,
  maxPx = 68,
}) => {
  const cellSet = useMemo(
    () => new Set(cells.map((c) => `${c.r},${c.c}`)),
    [cells]
  );
  const unit = Math.min(18, Math.floor(maxPx / Math.max(rows, cols, 3)));
  const w = cols * unit;
  const h = rows * unit;

  return (
    <svg
      width={w + 4}
      height={h + 4}
      viewBox={`-2 -2 ${w + 4} ${h + 4}`}
      className="overflow-visible pointer-events-none select-none"
    >
      {cells.map(({ r, c }) => {
        const x = c * unit;
        const y = r * unit;
        const hasRight = cellSet.has(`${r},${c + 1}`);
        const hasDown = cellSet.has(`${r + 1},${c}`);
        return (
          <g key={`${r}-${c}`}>
            <rect
              x={x + 0.5}
              y={y + 0.5}
              width={unit - 1}
              height={unit - 1}
              rx={2.5}
              fill={fill}
              stroke={edgeDark}
              strokeWidth={1}
            />
            {hasRight && (
              <rect
                x={x + unit - 2}
                y={y + 1.5}
                width={4}
                height={unit - 3}
                fill={fill}
              />
            )}
            {hasDown && (
              <rect
                x={x + 1.5}
                y={y + unit - 2}
                width={unit - 3}
                height={4}
                fill={fill}
              />
            )}
            <line
              x1={x + 2}
              y1={y + 2}
              x2={x + unit - 2}
              y2={y + 2}
              stroke={edgeLight}
              strokeWidth={1.2}
              strokeLinecap="round"
              opacity={0.75}
            />
          </g>
        );
      })}
    </svg>
  );
};

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================
interface PolyominoSquarePageProps {
  onBack: () => void;
}

export const PolyominoSquarePage: React.FC<PolyominoSquarePageProps> = ({ onBack }) => {
  const { tr, language } = useLanguage();
  const isVi = language === 'vi';

  const [difficulty, setDifficulty] = useState<SquareBlockDifficulty>('easy');
  const [levelIdx, setLevelIdx] = useState<number>(0);

  const tierPuzzles = useMemo(
    () => SQUARE_PUZZLE_SPECS.filter((p) => p.tier === difficulty),
    [difficulty]
  );
  const puzzle = tierPuzzles[levelIdx % tierPuzzles.length] ?? SQUARE_PUZZLE_SPECS[0];
  const pieceDefs = useMemo(() => parsePuzzlePieces(puzzle), [puzzle]);

  const [runtime, setRuntime] = useState<Record<string, PolyPieceRuntime>>(() =>
    createInitialRuntime(pieceDefs, difficulty)
  );
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(
    () => pieceDefs[0]?.id ?? null
  );
  const [hoverCell, setHoverCell] = useState<CellCoord | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const [status, setStatus] = useState<GameStatus>('idle');
  const [moves, setMoves] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isSoundOn, setIsSoundOn] = useState(true);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<SquareBlockDifficulty | 'all'>('all');
  const [records, setRecords] = useState<SquareBlockRecord[]>(() => loadStoredRecords());
  const [isNewRecord, setIsNewRecord] = useState(false);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const accumulatedRef = useRef<number>(0);

  const diffMeta = useMemo(
    () =>
      SQUARE_BLOCK_DIFFICULTIES.find((d) => d.id === difficulty) ??
      SQUARE_BLOCK_DIFFICULTIES[0],
    [difficulty]
  );

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    startTimeRef.current = performance.now();
    timerRef.current = window.setInterval(() => {
      setElapsedMs(accumulatedRef.current + (performance.now() - startTimeRef.current));
    }, 30);
  }, [stopTimer]);

  useEffect(() => {
    return () => stopTimer();
  }, [stopTimer]);

  const loadLevel = useCallback(
    (targetDiff: SquareBlockDifficulty, targetLevelIdx: number) => {
      stopTimer();
      accumulatedRef.current = 0;
      const list = SQUARE_PUZZLE_SPECS.filter((p) => p.tier === targetDiff);
      const nextSpec = list[targetLevelIdx % list.length] ?? SQUARE_PUZZLE_SPECS[0];
      const nextDefs = parsePuzzlePieces(nextSpec);
      setDifficulty(targetDiff);
      setLevelIdx(targetLevelIdx % list.length);
      setRuntime(createInitialRuntime(nextDefs, targetDiff));
      setSelectedPieceId(nextDefs[0]?.id ?? null);
      setHoverCell(null);
      setDraggingId(null);
      setStatus('idle');
      setMoves(0);
      setHintsUsed(0);
      setElapsedMs(0);
      setIsNewRecord(false);
    },
    [stopTimer]
  );

  const resetBoardOnly = useCallback(() => {
    stopTimer();
    accumulatedRef.current = 0;
    setRuntime(createInitialRuntime(pieceDefs, difficulty));
    setSelectedPieceId(pieceDefs[0]?.id ?? null);
    setHoverCell(null);
    setDraggingId(null);
    setStatus('idle');
    setMoves(0);
    setHintsUsed(0);
    setElapsedMs(0);
    setIsNewRecord(false);
  }, [pieceDefs, difficulty, stopTimer]);

  const handleVictory = useCallback(
    (finalTimeMs: number, finalMoves: number, finalHints: number) => {
      stopTimer();
      setElapsedMs(finalTimeMs);
      setStatus('completed');
      setHoverCell(null);
      setDraggingId(null);

      const newEntry: SquareBlockRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        difficulty,
        puzzleNameVi: puzzle.nameVi,
        puzzleNameEn: puzzle.nameEn,
        timeMs: finalTimeMs,
        moves: finalMoves,
        hintsUsed: finalHints,
        createdAt: Date.now(),
      };

      setRecords((prev) => {
        const sameTier = prev.filter((r) => r.difficulty === difficulty);
        const prevBest =
          sameTier.length > 0 ? Math.min(...sameTier.map((r) => r.timeMs)) : Infinity;
        setIsNewRecord(finalTimeMs < prevBest);
        const updated = capToTop3PerTier([...prev, newEntry]);
        try {
          localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });

      if (isSoundOn) playSpeakerChime('correct');
    },
    [difficulty, puzzle, isSoundOn, stopTimer]
  );

  // Build lookup grid of currently occupied cells (excluding an optional pieceId)
  const buildOccupancyMap = useCallback(
    (
      state: Record<string, PolyPieceRuntime>,
      excludeId?: string | null
    ): Map<string, string> => {
      const map = new Map<string, string>();
      for (const def of pieceDefs) {
        if (def.id === excludeId) continue;
        const rt = state[def.id];
        if (!rt || !rt.placedAnchor) continue;
        const xformed = transformPolyCells(def.baseCells, rt.rotSteps, rt.flipped);
        for (const cell of xformed.cells) {
          map.set(
            `${rt.placedAnchor.r + cell.r},${rt.placedAnchor.c + cell.c}`,
            def.id
          );
        }
      }
      return map;
    },
    [pieceDefs]
  );

  // Validate placing piece at top-left anchor (anchorR, anchorC)
  const canPlaceAt = useCallback(
    (
      pieceId: string,
      anchor: CellCoord,
      state: Record<string, PolyPieceRuntime>,
      rotStepsOverride?: number,
      flippedOverride?: boolean
    ): { valid: boolean; boardCells: CellCoord[] } => {
      const def = pieceDefs.find((d) => d.id === pieceId);
      const rt = state[pieceId];
      if (!def || !rt) return { valid: false, boardCells: [] };
      const xformed = transformPolyCells(
        def.baseCells,
        rotStepsOverride ?? rt.rotSteps,
        flippedOverride ?? rt.flipped
      );
      const occ = buildOccupancyMap(state, pieceId);
      const boardCells = xformed.cells.map((p) => ({
        r: anchor.r + p.r,
        c: anchor.c + p.c,
      }));
      const valid = boardCells.every(
        (p) =>
          p.r >= 0 &&
          p.r < puzzle.size &&
          p.c >= 0 &&
          p.c < puzzle.size &&
          !occ.has(`${p.r},${p.c}`)
      );
      return { valid, boardCells };
    },
    [pieceDefs, puzzle.size, buildOccupancyMap]
  );

  // Check if entire N x N tray is 100% filled with zero overlaps
  const checkVictoryState = useCallback(
    (
      nextRuntime: Record<string, PolyPieceRuntime>,
      nextMoves: number,
      nextHints: number
    ) => {
      const occ = buildOccupancyMap(nextRuntime, null);
      const allPlaced = pieceDefs.every((d) => nextRuntime[d.id]?.placedAnchor !== null);
      if (allPlaced && occ.size === puzzle.size * puzzle.size) {
        const finalTime =
          accumulatedRef.current + (performance.now() - startTimeRef.current);
        handleVictory(finalTime, nextMoves, nextHints);
      }
    },
    [buildOccupancyMap, pieceDefs, puzzle.size, handleVictory]
  );

  // Place selected/dragged piece centered cleanly on hovered target cell
  const getAnchorFromCenterCell = useCallback(
    (pieceId: string, centerCell: CellCoord, state: Record<string, PolyPieceRuntime>): CellCoord => {
      const def = pieceDefs.find((d) => d.id === pieceId);
      const rt = state[pieceId];
      if (!def || !rt) return centerCell;
      const { rows, cols } = transformPolyCells(def.baseCells, rt.rotSteps, rt.flipped);
      const r = Math.max(0, Math.min(puzzle.size - rows, centerCell.r - Math.floor(rows / 2)));
      const c = Math.max(0, Math.min(puzzle.size - cols, centerCell.c - Math.floor(cols / 2)));
      return { r, c };
    },
    [pieceDefs, puzzle.size]
  );

  const placePieceAtTarget = useCallback(
    (pieceId: string, targetCell: CellCoord) => {
      if (status !== 'running') return;
      const anchor = getAnchorFromCenterCell(pieceId, targetCell, runtime);
      const { valid } = canPlaceAt(pieceId, anchor, runtime);
      if (!valid) return;

      const nextMoves = moves + 1;
      const nextRuntime: Record<string, PolyPieceRuntime> = {
        ...runtime,
        [pieceId]: {
          ...runtime[pieceId],
          placedAnchor: anchor,
        },
      };
      setRuntime(nextRuntime);
      setMoves(nextMoves);
      setHoverCell(null);

      // Auto-advance selection to next unplaced piece for effortless play
      const nextUnplaced = pieceDefs.find(
        (d) => d.id !== pieceId && nextRuntime[d.id]?.placedAnchor === null
      );
      setSelectedPieceId(nextUnplaced ? nextUnplaced.id : pieceId);
      if (isSoundOn) playSpeakerChime('correct');

      setTimeout(() => checkVictoryState(nextRuntime, nextMoves, hintsUsed), 0);
    },
    [
      status,
      runtime,
      moves,
      hintsUsed,
      pieceDefs,
      isSoundOn,
      getAnchorFromCenterCell,
      canPlaceAt,
      checkVictoryState,
    ]
  );

  const liftPieceToTray = useCallback(
    (pieceId: string) => {
      if (status !== 'running') return;
      if (!runtime[pieceId]?.placedAnchor) return;
      setRuntime((prev) => ({
        ...prev,
        [pieceId]: {
          ...prev[pieceId],
          placedAnchor: null,
        },
      }));
      setSelectedPieceId(pieceId);
      setMoves((m) => m + 1);
    },
    [status, runtime]
  );

  const rotatePiece = useCallback(
    (pieceId: string, deltaSteps: number) => {
      if (status !== 'running') return;
      const cur = runtime[pieceId];
      if (!cur) return;
      const nextRot = ((cur.rotSteps + deltaSteps) % 4 + 4) % 4;
      // If placed on board, keep placed only if rotated shape still fits in place; else lift to tray
      let nextAnchor = cur.placedAnchor;
      if (nextAnchor) {
        const { valid } = canPlaceAt(pieceId, nextAnchor, runtime, nextRot, cur.flipped);
        if (!valid) nextAnchor = null;
      }
      const nextMoves = moves + 1;
      const nextRuntime: Record<string, PolyPieceRuntime> = {
        ...runtime,
        [pieceId]: {
          ...cur,
          rotSteps: nextRot,
          placedAnchor: nextAnchor,
        },
      };
      setRuntime(nextRuntime);
      setMoves(nextMoves);
      setTimeout(() => checkVictoryState(nextRuntime, nextMoves, hintsUsed), 0);
    },
    [status, runtime, moves, hintsUsed, canPlaceAt, checkVictoryState]
  );

  const flipPiece = useCallback(
    (pieceId: string) => {
      if (status !== 'running') return;
      const cur = runtime[pieceId];
      if (!cur) return;
      const nextFlip = !cur.flipped;
      let nextAnchor = cur.placedAnchor;
      if (nextAnchor) {
        const { valid } = canPlaceAt(pieceId, nextAnchor, runtime, cur.rotSteps, nextFlip);
        if (!valid) nextAnchor = null;
      }
      const nextMoves = moves + 1;
      const nextRuntime: Record<string, PolyPieceRuntime> = {
        ...runtime,
        [pieceId]: {
          ...cur,
          flipped: nextFlip,
          placedAnchor: nextAnchor,
        },
      };
      setRuntime(nextRuntime);
      setMoves(nextMoves);
      setTimeout(() => checkVictoryState(nextRuntime, nextMoves, hintsUsed), 0);
    },
    [status, runtime, moves, hintsUsed, canPlaceAt, checkVictoryState]
  );

  // Smart Hint: places 1 unplaced or non-canonically placed piece directly into its exact solved spot
  const handleHint = () => {
    if (status !== 'running') return;
    const targetDef =
      pieceDefs.find((d) => runtime[d.id]?.placedAnchor === null) ??
      pieceDefs.find((d) => {
        const rt = runtime[d.id];
        return (
          !rt?.placedAnchor ||
          rt.placedAnchor.r !== d.solutionMinR ||
          rt.placedAnchor.c !== d.solutionMinC ||
          rt.rotSteps !== 0 ||
          rt.flipped
        );
      });
    if (!targetDef) return;

    const solutionSet = new Set(targetDef.solutionCells.map((p) => `${p.r},${p.c}`));
    // Lift any other piece overlapping the hinted piece's solved footprint
    const nextRuntime: Record<string, PolyPieceRuntime> = { ...runtime };
    for (const def of pieceDefs) {
      if (def.id === targetDef.id) continue;
      const rt = nextRuntime[def.id];
      if (!rt?.placedAnchor) continue;
      const cells = transformPolyCells(def.baseCells, rt.rotSteps, rt.flipped).cells.map(
        (p) => ({
          r: rt.placedAnchor!.r + p.r,
          c: rt.placedAnchor!.c + p.c,
        })
      );
      if (cells.some((c) => solutionSet.has(`${c.r},${c.c}`))) {
        nextRuntime[def.id] = { ...rt, placedAnchor: null };
      }
    }

    nextRuntime[targetDef.id] = {
      id: targetDef.id,
      rotSteps: 0,
      flipped: false,
      placedAnchor: { r: targetDef.solutionMinR, c: targetDef.solutionMinC },
    };

    const nextHints = hintsUsed + 1;
    const nextMoves = moves + 1;
    setRuntime(nextRuntime);
    setHintsUsed(nextHints);
    setMoves(nextMoves);
    const nextUnplaced = pieceDefs.find((d) => nextRuntime[d.id]?.placedAnchor === null);
    setSelectedPieceId(nextUnplaced ? nextUnplaced.id : targetDef.id);
    if (isSoundOn) playSpeakerChime('correct');

    setTimeout(() => checkVictoryState(nextRuntime, nextMoves, nextHints), 0);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'running' || !selectedPieceId || isGuideModalOpen || isHistoryModalOpen) {
        return;
      }
      if (e.key === 'r' || e.key === 'R' || e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        rotatePiece(selectedPieceId, 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        rotatePiece(selectedPieceId, -1);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        flipPiece(selectedPieceId);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        liftPieceToTray(selectedPieceId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    status,
    selectedPieceId,
    isGuideModalOpen,
    isHistoryModalOpen,
    rotatePiece,
    flipPiece,
    liftPieceToTray,
  ]);

  // Global pointer drag-and-drop tracking across tray <-> mint board
  const clientToBoardCell = useCallback(
    (clientX: number, clientY: number): CellCoord | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const c = Math.floor(((clientX - rect.left) / rect.width) * puzzle.size);
      const r = Math.floor(((clientY - rect.top) / rect.height) * puzzle.size);
      if (r < 0 || r >= puzzle.size || c < 0 || c >= puzzle.size) return null;
      return { r, c };
    },
    [puzzle.size]
  );

  useEffect(() => {
    if (!draggingId) return;
    const onMove = (e: PointerEvent) => {
      setHoverCell(clientToBoardCell(e.clientX, e.clientY));
    };
    const onUp = (e: PointerEvent) => {
      const cell = clientToBoardCell(e.clientX, e.clientY);
      const activeId = draggingId;
      setDraggingId(null);
      setHoverCell(null);
      if (cell) {
        placePieceAtTarget(activeId, cell);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingId, clientToBoardCell, placePieceAtTarget]);

  const togglePause = () => {
    if (status === 'running') {
      accumulatedRef.current += performance.now() - startTimeRef.current;
      stopTimer();
      setStatus('paused');
    } else if (status === 'paused') {
      setStatus('running');
      startTimer();
    }
  };

  const placedCount = useMemo(
    () => pieceDefs.filter((d) => runtime[d.id]?.placedAnchor !== null).length,
    [pieceDefs, runtime]
  );

  const occupancyMap = useMemo(
    () => buildOccupancyMap(runtime, null),
    [buildOccupancyMap, runtime]
  );

  // Preview footprint when hovering the mint tray with a selected or dragged unplaced piece
  const previewMeta = useMemo(() => {
    const activeId = draggingId ?? selectedPieceId;
    if (status !== 'running' || !activeId || !hoverCell) return null;
    if (!draggingId && runtime[activeId]?.placedAnchor !== null) return null;
    const anchor = getAnchorFromCenterCell(activeId, hoverCell, runtime);
    const { valid, boardCells } = canPlaceAt(activeId, anchor, runtime);
    return {
      valid,
      cellSet: new Set(boardCells.map((p) => `${p.r},${p.c}`)),
    };
  }, [
    draggingId,
    selectedPieceId,
    status,
    hoverCell,
    runtime,
    getAnchorFromCenterCell,
    canPlaceAt,
  ]);

  const currentBestMs = useMemo(() => {
    const filtered = records.filter((r) => r.difficulty === difficulty);
    if (filtered.length === 0) return null;
    return Math.min(...filtered.map((r) => r.timeMs));
  }, [records, difficulty]);

  const filteredHistory = useMemo(() => {
    const list =
      historyFilter === 'all'
        ? records
        : records.filter((r) => r.difficulty === historyFilter);
    return [...list].sort((a, b) => a.timeMs - b.timeMs || b.createdAt - a.createdAt);
  }, [records, historyFilter]);

  const handleClearHistory = () => {
    setRecords([]);
    try {
      localStorage.removeItem(RECORDS_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const selectedRt = selectedPieceId ? runtime[selectedPieceId] : null;

  return (
    <div className="w-full max-w-5xl mx-auto px-2 sm:px-4 py-2 sm:py-4 space-y-3 sm:space-y-4 animate-in fade-in duration-300">
      {/* Top Navigation & Controls Bar (Single Row) */}
      <div className="flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => {
            stopTimer();
            onBack();
          }}
          className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 hover:text-white text-[11px] sm:text-sm font-semibold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-400 shrink-0" />
          <span className="hidden sm:inline">{tr('Về Brain Training')}</span>
          <span className="sm:hidden">{tr('Quay lại', 'Back')}</span>
        </button>

        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsHistoryModalOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
            <span>{tr('Kỷ lục', 'Best')}</span>
          </button>

          <button
            type="button"
            onClick={() => loadLevel(difficulty, levelIdx + 1)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/60 hover:border-orange-300 text-orange-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-orange-300 shrink-0" />
            <span>{tr('Ván mới', 'New Puzzle')}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSoundOn((prev) => !prev)}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl border flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer active:scale-95 text-[11px] sm:text-xs whitespace-nowrap shrink-0 ${
              isSoundOn
                ? 'bg-teal-500/15 text-teal-300 border-teal-500/40 shadow-xs ring-1 ring-teal-400/20'
                : 'bg-slate-950/70 text-slate-500 border-slate-800'
            }`}
          >
            {isSoundOn ? (
              <Volume2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span className="font-semibold">
              {isSoundOn ? tr('Bật', 'On') : tr('Tắt', 'Off')}
            </span>
          </button>
        </div>
      </div>

      {/* Main Arena Card */}
      <div className="rounded-3xl border border-teal-500/35 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-slate-950/95 p-3.5 sm:p-5 shadow-2xl relative overflow-hidden space-y-3.5">
        {/* Header & 5 Difficulty Tiers */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/15 border border-teal-400/40 shrink-0">
              <Blocks className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h2 className="font-extrabold text-white text-base sm:text-xl leading-snug tracking-tight">
                {tr('Square Block — Xếp Khối Vuông', 'Square Block — Zigzag Polyomino')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                {isVi ? diffMeta.descVi : diffMeta.descEn}
              </p>
            </div>
          </div>

          {/* 5 Difficulty Segmented Selector (Single horizontal row, active yellow) */}
          <div className="flex flex-nowrap items-center justify-between sm:justify-start gap-0.5 sm:gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-700/80 w-full lg:w-auto overflow-x-auto">
            {SQUARE_BLOCK_DIFFICULTIES.map((lvl) => {
              const active = difficulty === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => loadLevel(lvl.id, 0)}
                  className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-200 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {isVi ? lvl.labelVi : lvl.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Telemetry, Level Selector & Stats Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Level Pills (1..6 per tier) */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800">
            {tierPuzzles.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => loadLevel(difficulty, idx)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                  idx === levelIdx % tierPuzzles.length
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                #{idx + 1}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-800 whitespace-nowrap">
              <Timer className="w-3.5 h-3.5 text-teal-300 shrink-0" />
              <span className="text-teal-300 font-extrabold tabular-nums">
                {formatDurationClock(elapsedMs)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-800 whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
              <span className="text-yellow-300 font-extrabold tabular-nums">
                {currentBestMs !== null ? formatDurationClock(currentBestMs) : '--'}
              </span>
            </div>

            {(status === 'running' || status === 'paused') && (
              <button
                type="button"
                onClick={togglePause}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/60 text-teal-200 font-semibold transition-all cursor-pointer active:scale-95"
              >
                {status === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5 fill-teal-300 text-teal-300" />
                    <span>{tr('Tiếp tục', 'Resume')}</span>
                  </>
                ) : (
                  <Pause className="w-3.5 h-3.5 text-teal-300" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Ready Gate (idle) OR Victory Screen OR Active Mint-Teal Tray & Orange Polyominoes */}
        {status === 'idle' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-teal-500/35 p-6 sm:p-10 text-center space-y-5 animate-in fade-in duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-teal-500/15 border border-teal-400/35 text-orange-400">
              <Blocks className="w-11 h-11" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                {tr('Sẵn sàng thử thách?', 'Ready for the Challenge?')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Cấp độ: ${diffMeta.labelVi} (${puzzle.size}×${puzzle.size}) · ${pieceDefs.length} mảnh zíc-zắc: ${puzzle.nameVi}`
                  : `Level: ${diffMeta.labelEn} (${puzzle.size}×${puzzle.size}) · ${pieceDefs.length} zigzag pieces: ${puzzle.nameEn}`}
              </p>
              <p className="text-xs text-slate-400">
                {tr(
                  'Bấm Bắt đầu để hiện đề bài và bắt đầu bấm giờ.',
                  'Press Start to reveal the puzzle and start the clock.'
                )}
              </p>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  accumulatedRef.current = 0;
                  setStatus('running');
                  startTimer();
                  if (isSoundOn) playSpeakerChime('correct');
                }}
                className="mx-auto px-7 py-3 rounded-2xl bg-gradient-to-r from-violet-500 via-purple-600 to-fuchsia-600 hover:from-violet-400 hover:to-fuchsia-500 text-white font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-violet-500/30 active:scale-95 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white text-white shrink-0" />
                <span>{tr('Bắt đầu', 'Start')}</span>
              </button>
            </div>
          </div>
        ) : status === 'completed' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-teal-500/45 p-6 sm:p-10 text-center space-y-5 animate-in zoom-in-95 duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-teal-500/15 border border-teal-400/40 text-orange-400">
              <Trophy className="w-12 h-12" />
            </div>

            {isNewRecord && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{tr('Kỷ lục nhanh nhất mới!', 'New Fastest Record!')}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-white">
                {tr('Hoàn Thành Khối Vuông!', 'Square Tray Completed!')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `${diffMeta.labelVi} (${puzzle.size}×${puzzle.size}) · ${puzzle.nameVi} · Thời gian: ${formatDurationClock(elapsedMs)} · Lượt: ${moves} · Gợi ý: ${hintsUsed}`
                  : `${diffMeta.labelEn} (${puzzle.size}×${puzzle.size}) · ${puzzle.nameEn} · Time: ${formatDurationClock(elapsedMs)} · Moves: ${moves} · Hints: ${hintsUsed}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => loadLevel(difficulty, levelIdx + 1)}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-300 hover:to-emerald-300 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-teal-500/25 active:scale-95 transition-all cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{tr('Bàn Tiếp Theo', 'Next Board')}</span>
              </button>

              <button
                type="button"
                onClick={resetBoardOnly}
                className="px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-sm border border-slate-700 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{tr('Chơi Lại Ván Này', 'Replay Board')}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(true)}
                className="px-5 py-3 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold text-sm border border-amber-500/40 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                <History className="w-4 h-4" />
                <span>{tr('Xem Kỷ Lục', 'View Records')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative space-y-3.5">
            {/* Pause Overlay */}
            {status === 'paused' && (
              <div className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4 rounded-2xl">
                <Pause className="w-10 h-10 text-teal-300" />
                <p className="text-base sm:text-lg font-bold text-white">
                  {tr('Trò chơi đang tạm dừng', 'Game Paused')}
                </p>
                <button
                  type="button"
                  onClick={togglePause}
                  className="px-5 py-2.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>{tr('Tiếp tục chơi', 'Resume Game')}</span>
                </button>
              </div>
            )}

            {/* Split Workspace: Mint-Teal Square Tray (Left) + Orange Polyomino Dock (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Left: Recessed Mint-Teal Square Frame */}
              <div className="lg:col-span-7 flex flex-col items-center">
                <div className="w-full max-w-[400px] p-3.5 sm:p-5 rounded-3xl bg-gradient-to-br from-[#6ee7d4] via-[#4fd1c5] to-[#2cb5a6] shadow-[0_14px_35px_rgba(20,184,166,0.28),inset_0_2px_4px_rgba(255,255,255,0.65),inset_0_-4px_8px_rgba(13,148,136,0.45)] border-2 border-[#99f6e4]/80">
                  <div
                    ref={boardRef}
                    onMouseLeave={() => !draggingId && setHoverCell(null)}
                    className="relative w-full aspect-square rounded-2xl bg-gradient-to-br from-[#28a196] to-[#1e887e] p-1.5 shadow-[inset_0_5px_12px_rgba(6,44,41,0.55)] border border-[#115e59]/60 select-none touch-none"
                  >
                    <div
                      className="grid w-full h-full gap-1"
                      style={{
                        gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))`,
                        gridTemplateRows: `repeat(${puzzle.size}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: puzzle.size * puzzle.size }).map((_, idx) => {
                        const r = Math.floor(idx / puzzle.size);
                        const c = idx % puzzle.size;
                        const key = `${r},${c}`;
                        const ownerId = occupancyMap.get(key) ?? null;
                        const ownerDef = ownerId
                          ? pieceDefs.find((d) => d.id === ownerId)
                          : null;
                        const isSelectedOwner = ownerId !== null && ownerId === selectedPieceId;
                        const isPreview = previewMeta?.cellSet.has(key) ?? false;

                        // Same-piece neighbor flags so cells fuse into unified zigzag strips
                        const sameUp =
                          ownerId !== null && occupancyMap.get(`${r - 1},${c}`) === ownerId;
                        const sameLeft =
                          ownerId !== null && occupancyMap.get(`${r},${c - 1}`) === ownerId;

                        return (
                          <button
                            key={key}
                            type="button"
                            onMouseEnter={() => {
                              if (!draggingId) setHoverCell({ r, c });
                            }}
                            onPointerDown={(e) => {
                              if (ownerId) {
                                e.preventDefault();
                                setSelectedPieceId(ownerId);
                                setDraggingId(ownerId);
                              }
                            }}
                            onDoubleClick={() => {
                              if (ownerId) liftPieceToTray(ownerId);
                            }}
                            onClick={() => {
                              if (ownerId) {
                                if (selectedPieceId === ownerId) {
                                  liftPieceToTray(ownerId);
                                } else {
                                  setSelectedPieceId(ownerId);
                                }
                              } else if (selectedPieceId) {
                                placePieceAtTarget(selectedPieceId, { r, c });
                              }
                            }}
                            className={`relative rounded-[5px] transition-all duration-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-white ${
                              ownerDef
                                ? 'shadow-[inset_0_2px_2px_rgba(255,255,255,0.45),inset_0_-2px_3px_rgba(124,45,18,0.45),0_2px_4px_rgba(0,0,0,0.3)]'
                                : isPreview
                                  ? previewMeta?.valid
                                    ? 'bg-orange-400/55 ring-2 ring-amber-200 shadow-inner'
                                    : 'bg-rose-500/60 ring-2 ring-rose-300 shadow-inner'
                                  : 'bg-[#1a7b72]/70 hover:bg-[#238f85]/80 shadow-[inset_0_2px_4px_rgba(6,44,41,0.38)]'
                            } ${isSelectedOwner ? 'ring-2 ring-white z-10' : ''}`}
                            style={
                              ownerDef
                                ? {
                                    backgroundColor: ownerDef.fill,
                                  }
                                : undefined
                            }
                            aria-label={`${tr('Ô', 'Cell')} ${r + 1}-${c + 1}`}
                          >
                            {/* Visual connector tabs fusing adjacent same-piece cells seamlessly */}
                            {ownerDef && sameUp && (
                              <span
                                className="absolute -top-1.5 left-0.5 right-0.5 h-2 pointer-events-none"
                                style={{ backgroundColor: ownerDef.fill }}
                              />
                            )}
                            {ownerDef && sameLeft && (
                              <span
                                className="absolute -left-1.5 top-0.5 bottom-0.5 w-2 pointer-events-none"
                                style={{ backgroundColor: ownerDef.fill }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Piece Selection Dock + Manipulation Toolbar */}
              <div className="lg:col-span-5 flex flex-col gap-3">
                <div className="rounded-2xl bg-slate-950/85 border border-teal-500/30 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-teal-200">
                      {tr('Khay Mảnh Ghép Cam', 'Orange Polyomino Tray')}
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {pieceDefs.length - placedCount} {tr('còn lại', 'left')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                    {pieceDefs.map((def) => {
                      const rt = runtime[def.id];
                      if (!rt) return null;
                      const isPlaced = rt.placedAnchor !== null;
                      const isSelected = selectedPieceId === def.id;
                      const xformed = transformPolyCells(
                        def.baseCells,
                        rt.rotSteps,
                        rt.flipped
                      );

                      return (
                        <div
                          key={def.id}
                          onPointerDown={(e) => {
                            if (status !== 'running') return;
                            e.preventDefault();
                            setSelectedPieceId(def.id);
                            setDraggingId(def.id);
                          }}
                          onClick={() => {
                            setSelectedPieceId(def.id);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedPieceId(def.id);
                            }
                          }}
                          className={`relative min-h-[78px] rounded-xl border p-2 flex flex-col items-center justify-center gap-1 transition-all cursor-grab active:cursor-grabbing select-none touch-none ${
                            isSelected
                              ? 'bg-teal-950/60 border-amber-400 ring-1 ring-amber-400/60 shadow-lg'
                              : isPlaced
                                ? 'bg-slate-900/50 border-slate-800 opacity-50 hover:opacity-80'
                                : 'bg-slate-900/85 border-slate-700/80 hover:border-teal-400/60'
                          }`}
                        >
                          <PolyPiecePreview
                            cells={xformed.cells}
                            rows={xformed.rows}
                            cols={xformed.cols}
                            fill={def.fill}
                            edgeLight={def.edgeLight}
                            edgeDark={def.edgeDark}
                          />
                          <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1.5">
                            <span>#{def.index + 1}</span>
                            {isPlaced && (
                              <span className="text-emerald-400">
                                {tr('Đã đặt', 'Placed')}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Tactile Transform & Helper Controls */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={!selectedRt}
                    onClick={() => selectedRt && rotatePiece(selectedRt.id, -1)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-teal-400/35 text-slate-100 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-teal-300" />
                    <span>-90°</span>
                  </button>

                  <button
                    type="button"
                    disabled={!selectedRt}
                    onClick={() => selectedRt && rotatePiece(selectedRt.id, 1)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-teal-400/35 text-slate-100 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-teal-300" />
                    <span>+90°</span>
                  </button>

                  <button
                    type="button"
                    disabled={!selectedRt}
                    onClick={() => selectedRt && flipPiece(selectedRt.id)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-purple-400/40 text-purple-100 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5 text-purple-300" />
                    <span>{tr('Lật hình', 'Flip')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!selectedRt || selectedRt.placedAnchor === null}
                    onClick={() => selectedRt && liftPieceToTray(selectedRt.id)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-orange-400/40 text-orange-100 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ArrowUpFromLine className="w-3.5 h-3.5 text-orange-300" />
                    <span>{tr('Gỡ mảnh', 'Lift')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleHint}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 border border-amber-200 text-slate-950 text-xs font-extrabold transition-all cursor-pointer active:scale-95 shadow-lg"
                  >
                    <Lightbulb className="w-4 h-4 text-slate-950" />
                    <span>
                      {tr('Gợi ý', 'Hint')} ({hintsUsed})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={resetBoardOnly}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-teal-400/35 text-slate-100 text-xs font-bold transition-all cursor-pointer active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-teal-300" />
                    <span>{tr('Làm lại', 'Reset')}</span>
                  </button>
                </div>
              </div>
            </div>

            <p className="text-[11px] sm:text-xs text-slate-400 text-center">
              {tr(
                'Chọn hoặc kéo các khối zíc-zắc cam đặt vào đầy khay vuông xanh ngọc; dùng ±90° / Lật hình để xoay hướng và chạm mảnh đã đặt để gỡ ra.',
                'Select or drag orange zigzag blocks to completely fill the mint square tray; use ±90° / Flip to orient, and click a placed block to lift it.'
              )}
            </p>
          </div>
        )}
      </div>

      {/* Guide Modal */}
      {isGuideModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setIsGuideModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-slate-900 border border-teal-500/40 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-teal-400" />
                <h3 className="text-base sm:text-lg font-extrabold text-white">
                  {tr('Hướng dẫn chơi Xếp Khối Vuông', 'Square Block Guide')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
              <p>
                <strong className="text-teal-300">{tr('Mục tiêu:', 'Goal:')}</strong>{' '}
                {tr(
                  'Ghép toàn bộ các mảnh zíc-zắc cam vào vừa khít bên trong khay vuông xanh ngọc mà không để thừa ô trống hoặc chồng lên nhau.',
                  'Pack every orange zigzag piece flush inside the mint-teal square tray leaving zero empty gaps or overlaps.'
                )}
              </p>
              <p>
                <strong className="text-orange-300">
                  {tr('Cách thao tác:', 'Controls:')}
                </strong>{' '}
                {tr(
                  'Kéo mảnh từ khay đặt vào lưới (hoặc bấm chọn mảnh rồi bấm ô đích). Dùng nút ±90° (hoặc phím R / mũi tên), nút Lật (phím F) để đổi hướng, và chạm mảnh trên khay để gỡ ra.',
                  'Drag a piece onto the board (or click a piece then click a target cell). Press ±90° (or R / arrows) and Flip (F) to orient, or click a placed piece to lift it.'
                )}
              </p>
              <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-300">
                  {tr('Mẹo giải nhanh:', 'Quick Solving Tips:')}
                </div>
                <p className="text-xs text-slate-300">
                  {tr(
                    'Ưu tiên ghép các cạnh vuông góc của mảnh vào góc khay trước, tránh tạo ra các hốc đơn lẻ 1 ô bị cô lập ở sát viền.',
                    'Anchor crisp right-angled edges into the tray corners first, and avoid trapping isolated 1-cell pockets along the border.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-xs font-extrabold cursor-pointer active:scale-95"
              >
                {tr('Đã hiểu', 'Got it')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History & Top 3 Records Modal */}
      {isHistoryModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setIsHistoryModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-slate-900 border border-amber-500/40 p-4 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <span>
                    {tr('Top 3 Kỷ Lục Xếp Khối Vuông', 'Square Block Top 3 Records')}
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  {tr(
                    'Top 3 thành tích nhanh nhất theo từng cấp độ Xếp Khối Vuông',
                    'Top 3 fastest completion records per Square Block difficulty'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setHistoryFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    historyFilter === 'all'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {tr('Tất cả', 'All')}
                </button>
                {SQUARE_BLOCK_DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setHistoryFilter(d.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      historyFilter === d.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {isVi ? d.labelVi : d.labelEn}
                  </button>
                ))}
              </div>

              {records.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr('Xóa lịch sử', 'Clear History')}</span>
                </button>
              )}
            </div>

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {filteredHistory.length === 0 ? (
                <div className="py-10 text-center text-xs sm:text-sm text-slate-400">
                  {tr(
                    'Chưa có lịch sử hoàn thành ở cấp độ này. Hãy ghép kín một khay để lưu kỷ lục!',
                    'No completed runs yet for this level. Solve a board to set your record!'
                  )}
                </div>
              ) : (
                filteredHistory.map((item, index) => {
                  const lvlMeta = SQUARE_BLOCK_DIFFICULTIES.find(
                    (d) => d.id === item.difficulty
                  );
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-800 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-extrabold text-amber-400 w-6">
                          #{index + 1}
                        </span>
                        <span className="font-bold text-teal-300">
                          {isVi ? lvlMeta?.labelVi : lvlMeta?.labelEn} ·{' '}
                          {isVi ? item.puzzleNameVi : item.puzzleNameEn}
                        </span>
                        <span className="font-extrabold text-orange-300 tabular-nums">
                          {formatDurationClock(item.timeMs)}
                        </span>
                      </div>
                      <div className="text-slate-400 tabular-nums">
                        {tr('Lượt', 'Moves')}: {item.moves} · {tr('Gợi ý', 'Hint')}:{' '}
                        {item.hintsUsed}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
