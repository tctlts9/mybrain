/**
 * ============================================================================
 * FILE: math-puzzles-page.tsx — TRANG LUYỆN TẬP MATH PUZZLES (ĐỐ MẸO TOÁN HỌC)
 * ============================================================================
 * 1. Cung cấp 50 câu đố logic hình học & quy luật số qua 5 cấp độ (10 màn/cấp độ)
 *    với 10 dạng trực quan đặc trưng:
 *    - Ô Vuông Giao Nhau (Overlapping Squares)
 *    - Hai Bảng Set 1 & Set 2 (Dual 3×3 Sets)
 *    - Bảng Quy Luật IF → ?? (IF Cipher Table)
 *    - Lưới Vòng Xoắn 3×3 (3×3 Spiral Progression)
 *    - Bảng Quy Luật 3×3 (3×3 Pattern Matrix)
 *    - Chuỗi 4 Vòng Tròn Giao Nhau (Overlapping Venn Chain)
 *    - Sơ Đồ Nhánh Chữ Y (Y-Branch Trees)
 *    - Tam Giác Chia 4 Phần (Partitioned Triangles)
 *    - Hệ Phương Trình Tỉ Số (Equation Box)
 *    - Hệ Tổng & Tích Biểu Thức (Sum-Product System)
 * 2. Cổng Bắt đầu trước khi mở đề & bấm giờ, chọn đáp án nhanh hoặc nhập số/phân số
 *    trực tiếp, gợi ý công thức từng bước, giải thích đáp án và lưu Top 3 kỷ lục.
 * ============================================================================
 */
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  RotateCcw,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Sparkles,
  Lightbulb,
  Pause,
  Play,
  X,
  History,
  Trash2,
  BrainCircuit,
  CheckCircle2,
  AlertCircle,
  Send,
} from 'lucide-react';
import { useLanguage } from '../../context/translations';
import { playSpeakerChime } from '../../utils/mental-math-voice';

export type MathPuzzleDifficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'master';

type MathPuzzleKind =
  | 'overlapping-squares'
  | 'dual-sets'
  | 'if-pattern'
  | 'spiral-grid'
  | 'matrix-rule'
  | 'venn-chain'
  | 'y-tree'
  | 'tri-quad'
  | 'equation-box'
  | 'system-expression';

interface OverlappingSquaresPayload {
  kind: 'overlapping-squares';
  // Each corner square: [outerA, outerB, outerC, innerShared]
  // Use null for the unknown '?' cell
  topLeft: [number, number, number, number | null]; // TL, TR, BL, BR(inner)
  topRight: [number, number, number, number | null]; // TL, TR, BR, BL(inner)
  bottomLeft: [number, number, number, number | null]; // TL, BL, BR, TR(inner)
  bottomRight: [number, number, number, number | null]; // TR, BL, BR, TL(inner)
}

interface DualSetsPayload {
  kind: 'dual-sets';
  set1: (number | null)[][];
  set2: (number | null)[][];
}

interface IfPatternRow {
  inputs: [number, number, number];
  output: number | null;
}

interface IfPatternPayload {
  kind: 'if-pattern';
  ifRows: IfPatternRow[];
  targetRows: IfPatternRow[];
}

interface Grid3x3Payload {
  kind: 'spiral-grid' | 'matrix-rule';
  cells: (number | null)[][];
}

interface VennChainPayload {
  kind: 'venn-chain';
  // 7 regions horizontally across 4 overlapping circles: [c1, c1∩c2, c2, c2∩c3, c3, c3∩c4, c4]
  regions: [
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
    number | null,
  ];
  // 3 values directly under the 3 intersections
  bottoms: [number | null, number | null, number | null];
}

interface YTreeNode {
  top: number | null;
  left: number | null;
  right: number | null;
}

interface YTreePayload {
  kind: 'y-tree';
  trees: [YTreeNode, YTreeNode, YTreeNode];
}

interface TriQuadItem {
  top: number | null;
  left: number | null;
  right: number | null;
  center: number | null;
}

interface TriQuadPayload {
  kind: 'tri-quad';
  triangles: [TriQuadItem, TriQuadItem, TriQuadItem];
}

interface EquationBoxPayload {
  kind: 'equation-box';
  lines: string[]; // Target line ends with '?'
}

interface SystemExpressionPayload {
  kind: 'system-expression';
  givens: string[];
  targetExpr: string; // e.g. 'm² + n² ='
}

type MathPuzzleVisualData =
  | OverlappingSquaresPayload
  | DualSetsPayload
  | IfPatternPayload
  | Grid3x3Payload
  | VennChainPayload
  | YTreePayload
  | TriQuadPayload
  | EquationBoxPayload
  | SystemExpressionPayload;

interface MathPuzzleSpec {
  id: string;
  tier: MathPuzzleDifficulty;
  titleVi: string;
  titleEn: string;
  promptVi: string;
  promptEn: string;
  hintVi: string;
  hintEn: string;
  explainVi: string;
  explainEn: string;
  answer: number;
  choices: number[];
  visual: MathPuzzleVisualData;
}

interface DifficultyMeta {
  id: MathPuzzleDifficulty;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}

type GameStatus = 'idle' | 'running' | 'paused' | 'completed';

interface MathPuzzleRecord {
  id: string;
  difficulty: MathPuzzleDifficulty;
  puzzleTitleVi: string;
  puzzleTitleEn: string;
  timeMs: number;
  attempts: number;
  hintsUsed: number;
  createdAt: number;
}

const RECORDS_STORAGE_KEY = 'math_puzzles_records_v1';
const TOP_RECORDS_PER_TIER = 3;

export const MATH_PUZZLE_DIFFICULTIES: DifficultyMeta[] = [
  {
    id: 'easy',
    labelVi: 'Dễ',
    labelEn: 'Easy',
    descVi: '10 câu cơ bản · Quy luật cộng nhân, nhánh chữ Y, tam giác và đại số nền tảng',
    descEn: '10 starter puzzles · Foundational arithmetic grids, Y-branches, triangles, and algebra',
  },
  {
    id: 'medium',
    labelVi: 'TB',
    labelEn: 'Medium',
    descVi: '10 câu trung bình · Giao điểm hình học, vòng tròn Venn, tỉ số và biến đổi',
    descEn: '10 intermediate puzzles · Overlapping intersections, Venn chains, ratios, and shifts',
  },
  {
    id: 'hard',
    labelVi: 'Khó',
    labelEn: 'Hard',
    descVi: '10 câu nâng cao · Bảng kép Set 1–Set 2, tam giác bình phương và hệ đối xứng',
    descEn: '10 advanced puzzles · Dual matrix links, triangle squares, and symmetric systems',
  },
  {
    id: 'expert',
    labelVi: 'Chuyên gia',
    labelEn: 'Expert',
    descVi: '10 câu chuyên sâu · Mật mã IF, nhánh lập phương và biểu thức bậc ba',
    descEn: '10 expert puzzles · Multi-step IF ciphers, cubic Y-trees, and degree-3 systems',
  },
  {
    id: 'master',
    labelVi: 'Siêu Trí tuệ',
    labelEn: 'Master',
    descVi: '10 câu đỉnh cao · Mật mã 6 chữ số, chuỗi nguyên tố và hằng đẳng thức bậc 4',
    descEn: '10 master puzzles · 6-digit ciphers, prime spirals, and degree-4 identities',
  },
];

const MATH_PUZZLE_SPECS: MathPuzzleSpec[] = [
  // ============================================================================
  // EASY (5 puzzles)
  // ============================================================================
  {
    id: 'mp-e1',
    tier: 'easy',
    titleVi: 'Bảng Nhân Đôi 3×3',
    titleEn: 'Doubling 3×3 Matrix',
    promptVi: 'Tìm số thích hợp thay cho dấu ? trong bảng 3×3 bên dưới.',
    promptEn: 'Find the missing number that replaces ? in the 3×3 grid below.',
    hintVi: 'Quan sát mối liên hệ giữa 3 số trên cùng một hàng ngang.',
    hintEn: 'Compare each cell with the one immediately to its left on the same row.',
    explainVi: 'Mỗi hàng gấp đôi từ trái sang phải: 4 → 8 → 16, 5 → 10 → 20, suy ra 6 → 12 → 24.',
    explainEn: 'Each row doubles from left to right: 4 → 8 → 16, 5 → 10 → 20, so 6 → 12 → 24.',
    answer: 24,
    choices: [18, 22, 24, 28],
    visual: {
      kind: 'matrix-rule',
      cells: [
        [4, 8, 16],
        [5, 10, 20],
        [6, 12, null],
      ],
    },
  },
  {
    id: 'mp-e2',
    tier: 'easy',
    titleVi: 'Vòng Xoắn Ốc 3×3',
    titleEn: '3×3 Clockwise Spiral',
    promptVi: 'Tìm giá trị thay cho dấu ?? ở ô chính giữa lưới 3×3.',
    promptEn: 'Find the value replacing ?? in the center of the 3×3 grid.',
    hintVi: 'Lần theo chiều kim đồng hồ từ góc trên-trái (số 6) và tính hiệu hai số liền kề.',
    hintEn: 'Trace clockwise starting from top-left (6) and check consecutive differences.',
    explainVi: 'Đi theo chiều kim đồng hồ từ 6: +9 (15), +8 (23), +7 (30), +6 (36), +5 (41), +4 (45), +3 (48), +2 → 50.',
    explainEn: 'Follow clockwise from 6: +9 (15), +8 (23), +7 (30), +6 (36), +5 (41), +4 (45), +3 (48), +2 → 50.',
    answer: 50,
    choices: [49, 50, 52, 54],
    visual: {
      kind: 'spiral-grid',
      cells: [
        [6, 15, 23],
        [48, null, 30],
        [45, 41, 36],
      ],
    },
  },
  {
    id: 'mp-e3',
    tier: 'easy',
    titleVi: 'Tổng Góc Giao Nhau',
    titleEn: 'Overlapping Corner Sum',
    promptVi: 'Tìm số còn thiếu ở góc giao dấu ? của ô vuông trên-trái.',
    promptEn: 'Find the missing shared corner number marked ? in the top-left square.',
    hintVi: 'Cộng 3 số ở các góc ngoài của từng hình vuông lớn rồi so sánh với số ở góc trong.',
    hintEn: 'Add the 3 outer numbers of each square and compare with its inner corner.',
    explainVi: 'Trong mỗi ô vuông, góc trong bằng tổng 3 góc ngoài: 2+7+1 = 10, 6+2+3 = 11, 4+5+8 = 17, suy ra 3+5+4 = 12.',
    explainEn: 'Each inner corner equals the sum of its 3 outer corners: 2+7+1=10, 6+2+3=11, 4+5+8=17, so 3+5+4 = 12.',
    answer: 12,
    choices: [10, 11, 12, 14],
    visual: {
      kind: 'overlapping-squares',
      topLeft: [3, 5, 4, null],
      topRight: [2, 7, 1, 10],
      bottomLeft: [6, 2, 3, 11],
      bottomRight: [4, 5, 8, 17],
    },
  },
  {
    id: 'mp-e4',
    tier: 'easy',
    titleVi: 'Biến Đổi Song Bảng',
    titleEn: 'Linear Dual Sets',
    promptVi: 'Tìm quy luật liên hệ giữa Set 1 và Set 2 để thay thế cho dấu ?.',
    promptEn: 'Discover how Set 1 transforms into Set 2 and find the missing ? value.',
    hintVi: 'So sánh từng ô ở Set 2 với ô cùng vị trí ở Set 1 (nhân một hằng số rồi cộng thêm).',
    hintEn: 'Compare each cell in Set 2 with the matching cell in Set 1 (multiply then add a constant).',
    explainVi: 'Mỗi ô ở Set 2 = (ô tương ứng ở Set 1) × 3 + 2. Ô cuối cùng: 9 × 3 + 2 = 29.',
    explainEn: 'Every cell in Set 2 equals (matching cell in Set 1) × 3 + 2. Therefore: 9 × 3 + 2 = 29.',
    answer: 29,
    choices: [27, 29, 31, 33],
    visual: {
      kind: 'dual-sets',
      set1: [
        [2, 4, 5],
        [3, 6, 8],
        [1, 7, 9],
      ],
      set2: [
        [8, 14, 17],
        [11, 20, 26],
        [5, 23, null],
      ],
    },
  },
  {
    id: 'mp-e5',
    tier: 'easy',
    titleVi: 'Mật Mã Cặp Tổng IF',
    titleEn: 'Pair-Sum IF Cipher',
    promptVi: 'Giải mã quy luật ở bảng IF để tìm giá trị thay thế cho dấu ??.',
    promptEn: 'Decode the rule in the IF table to find the value replacing ??.',
    hintVi: 'Tách kết quả thành hai phần: tổng 2 số đầu và tổng 2 số cuối.',
    hintEn: 'Split the output into two sums: (first + middle) and (middle + last).',
    explainVi: 'Với 3 số A, B, C: ghép (A + B) và (B + C). Với 4, 3, 6: (4 + 3) = 7 và (3 + 6) = 9 → 79.',
    explainEn: 'For A, B, C, concatenate (A + B) and (B + C). For 4, 3, 6: (4+3)=7 and (3+6)=9 → 79.',
    answer: 79,
    choices: [78, 79, 89, 97],
    visual: {
      kind: 'if-pattern',
      ifRows: [
        { inputs: [2, 3, 4], output: 57 },
        { inputs: [5, 1, 6], output: 67 },
        { inputs: [4, 4, 2], output: 86 },
        { inputs: [7, 2, 5], output: 97 },
      ],
      targetRows: [
        { inputs: [3, 5, 1], output: 86 },
        { inputs: [6, 2, 7], output: 89 },
        { inputs: [1, 8, 1], output: 99 },
        { inputs: [4, 3, 6], output: null },
      ],
    },
  },

  // ============================================================================
  // MEDIUM (5 puzzles)
  // ============================================================================
  {
    id: 'mp-m1',
    tier: 'medium',
    titleVi: 'Ô Vuông Giao Nhau Kinh Điển',
    titleEn: 'Classic Overlapping Squares',
    promptVi: 'Tìm số bị ẩn tại dấu ? trong hình 4 ô vuông giao nhau.',
    promptEn: 'Find the missing value at ? in the overlapping squares diagram.',
    hintVi: 'Thử công thức với ô trên-phải: (6 + 10 + 14) / 2 = 15.',
    hintEn: 'Check the top-right square: (6 + 10 + 14) / 2 = 15.',
    explainVi: 'Số ở góc trong = (Tổng 3 góc ngoài) / 2: (6+10+14)/2 = 15; (11+5+4)/2 = 10; (8+7+17)/2 = 16; suy ra (9+13+16)/2 = 19.',
    explainEn: 'Inner corner = (sum of 3 outer corners) / 2: (6+10+14)/2 = 15, (11+5+4)/2 = 10, (8+7+17)/2 = 16, so (9+13+16)/2 = 19.',
    answer: 19,
    choices: [17, 18, 19, 21],
    visual: {
      kind: 'overlapping-squares',
      topLeft: [9, 13, 16, null],
      topRight: [6, 10, 14, 15],
      bottomLeft: [11, 5, 4, 10],
      bottomRight: [8, 7, 17, 16],
    },
  },
  {
    id: 'mp-m2',
    tier: 'medium',
    titleVi: 'Tích Cộng Gốc 3×3',
    titleEn: '3×3 Product-Plus-Base',
    promptVi: 'Tìm số còn thiếu ở góc dưới-phải của bảng 3×3.',
    promptEn: 'Find the missing number at the bottom-right corner of the 3×3 grid.',
    hintVi: 'Nhân cột 1 với (cột 2 + 1) để thu được số ở cột 3.',
    hintEn: 'Multiply column 1 by (column 2 + 1) to obtain column 3.',
    explainVi: 'Cột 3 = Cột 1 × Cột 2 + Cột 1: 3×5+3 = 18; 4×6+4 = 28; suy ra 5×7+5 = 40.',
    explainEn: 'Col 3 = (Col 1 × Col 2) + Col 1: 3×5+3 = 18, 4×6+4 = 28, so 5×7+5 = 40.',
    answer: 40,
    choices: [35, 38, 40, 42],
    visual: {
      kind: 'matrix-rule',
      cells: [
        [3, 5, 18],
        [4, 6, 28],
        [5, 7, null],
      ],
    },
  },
  {
    id: 'mp-m3',
    tier: 'medium',
    titleVi: 'Xoắn Ốc Cấp Số Chẵn',
    titleEn: 'Even-Step Spiral Grid',
    promptVi: 'Tìm giá trị thay cho ?? ở tâm lưới xoắn ốc 3×3.',
    promptEn: 'Determine the missing center value ?? in this 3×3 spiral grid.',
    hintVi: 'Bắt đầu từ số 5 (trên-trái) theo chiều kim đồng hồ, hiệu giữa các số tăng thêm +2 sau mỗi bước.',
    hintEn: 'Follow clockwise from 5 (top-left); the step size increases by +2 at each turn.',
    explainVi: 'Chuỗi theo chiều kim đồng hồ: 5 (+4) 9 (+6) 15 (+8) 23 (+10) 33 (+12) 45 (+14) 59 (+16) 75 (+18) → 93.',
    explainEn: 'Clockwise progression: 5 (+4) 9 (+6) 15 (+8) 23 (+10) 33 (+12) 45 (+14) 59 (+16) 75 (+18) → 93.',
    answer: 93,
    choices: [89, 91, 93, 95],
    visual: {
      kind: 'spiral-grid',
      cells: [
        [5, 9, 15],
        [75, null, 23],
        [59, 45, 33],
      ],
    },
  },
  {
    id: 'mp-m4',
    tier: 'medium',
    titleVi: 'Hiệu Chéo Set 1 & Set 2',
    titleEn: 'Cross-Set Offset Rule',
    promptVi: 'Tìm số còn thiếu ở góc dưới-phải của Set 2.',
    promptEn: 'Find the missing value in the bottom-right corner of Set 2.',
    hintVi: 'Cộng 2 số đầu của mỗi hàng trong Set 2 rồi trừ đi số thứ 3 cùng hàng ở Set 1.',
    hintEn: 'Add the first two numbers of each Set 2 row, then subtract the 3rd cell of that row in Set 1.',
    explainVi: 'Set2[cột 3] = Set2[cột 1] + Set2[cột 2] − Set1[cột 3]: 10+14−4 = 20; 15+11−5 = 21; suy ra 18+12−6 = 24.',
    explainEn: 'Set2[col 3] = Set2[col 1] + Set2[col 2] − Set1[col 3]: 10+14−4 = 20, 15+11−5 = 21, so 18+12−6 = 24.',
    answer: 24,
    choices: [22, 24, 26, 28],
    visual: {
      kind: 'dual-sets',
      set1: [
        [3, 5, 4],
        [6, 2, 5],
        [4, 7, 6],
      ],
      set2: [
        [10, 14, 20],
        [15, 11, 21],
        [18, 12, null],
      ],
    },
  },
  {
    id: 'mp-m5',
    tier: 'medium',
    titleVi: 'Mật Mã Tích & Tổng',
    titleEn: 'Product-Sum Cipher',
    promptVi: 'Áp dụng quy luật từ bảng IF để giải mã dòng cuối bên phải.',
    promptEn: 'Apply the logic from the IF table to solve the final row.',
    hintVi: 'Ghép 2 kết quả: (Số 1 × Số 2) đứng trước và (Số 2 + Số 3) đứng sau.',
    hintEn: 'Concatenate (A × B) followed by (B + C).',
    explainVi: 'Công thức: ghép (A × B) | (B + C). Với 5, 7, 6: 5×7 = 35 và 7+6 = 13 → 3513.',
    explainEn: 'Pattern: concat(A × B, B + C). For 5, 7, 6: 5×7 = 35 and 7+6 = 13 → 3513.',
    answer: 3513,
    choices: [3511, 3513, 3613, 3514],
    visual: {
      kind: 'if-pattern',
      ifRows: [
        { inputs: [4, 3, 5], output: 128 },
        { inputs: [6, 2, 7], output: 129 },
        { inputs: [5, 4, 9], output: 2013 },
        { inputs: [7, 5, 3], output: 358 },
      ],
      targetRows: [
        { inputs: [3, 6, 2], output: 188 },
        { inputs: [8, 3, 5], output: 248 },
        { inputs: [9, 2, 4], output: 186 },
        { inputs: [5, 7, 6], output: null },
      ],
    },
  },

  // ============================================================================
  // HARD (5 puzzles)
  // ============================================================================
  {
    id: 'mp-h1',
    tier: 'hard',
    titleVi: 'Song Bảng Set 1 & Set 2',
    titleEn: 'Dual Matrix Progression',
    promptVi: 'Chọn đáp án đúng thay cho dấu ? ở góc dưới-phải của Set 2.',
    promptEn: 'Choose the correct number replacing ? in Set 2.',
    hintVi: 'Tính tổng toàn bộ 6 số trên mỗi hàng (gộp cả Set 1 và Set 2), hoặc nhìn cột 3 của Set 2.',
    hintEn: 'Sum all 6 numbers across each row (Set 1 + Set 2 together) and inspect the progression.',
    explainVi: 'Tổng (Set 1 + Set 2) tăng đều +8 mỗi hàng: Hàng 1 = 11+61 = 72; Hàng 2 = 13+67 = 80; Hàng 3 = 17+(31+?) = 88 → ? = 40 (cột 3 cũng tăng +6: 28 → 34 → 40).',
    explainEn: 'Combined row sums (Set 1 + Set 2) rise by +8: 72 → 80 → 88, giving ? = 40 (Set 2 col 3 also steps +6: 28, 34, 40).',
    answer: 40,
    choices: [30, 40, 50, 60],
    visual: {
      kind: 'dual-sets',
      set1: [
        [4, 3, 4],
        [5, 1, 7],
        [4, 4, 9],
      ],
      set2: [
        [12, 21, 28],
        [21, 12, 34],
        [17, 14, null],
      ],
    },
  },
  {
    id: 'mp-h2',
    tier: 'hard',
    titleVi: 'Trung Bình Cộng 3 Góc',
    titleEn: 'Triad Average Intersection',
    promptVi: 'Tìm giá trị tại dấu ? bên trong hình vuông giao nhau.',
    promptEn: 'Find the missing value at ? inside the overlapping corner.',
    hintVi: 'Cộng 3 góc ngoài của mỗi hình vuông lớn rồi chia cho 3.',
    hintEn: 'Average the 3 outer corners of each square (sum divided by 3).',
    explainVi: 'Góc giao = (Tổng 3 góc ngoài) / 3: (9+12+15)/3 = 12; (14+8+20)/3 = 14; (11+19+15)/3 = 15; suy ra (16+17+18)/3 = 17.',
    explainEn: 'Inner corner = (sum of 3 outer corners) / 3: (9+12+15)/3 = 12, (14+8+20)/3 = 14, (11+19+15)/3 = 15, so (16+17+18)/3 = 17.',
    answer: 17,
    choices: [16, 17, 18, 19],
    visual: {
      kind: 'overlapping-squares',
      topLeft: [16, 17, 18, null],
      topRight: [9, 12, 15, 12],
      bottomLeft: [14, 8, 20, 14],
      bottomRight: [11, 19, 15, 15],
    },
  },
  {
    id: 'mp-h3',
    tier: 'hard',
    titleVi: 'Quy Luật Bình Phương Cột 1',
    titleEn: 'Square-Plus-Middle Grid',
    promptVi: 'Tìm giá trị thay thế cho dấu ? ở hàng cuối.',
    promptEn: 'Find the value replacing ? in the bottom-right cell.',
    hintVi: 'Lấy bình phương số ở cột 1 cộng với số ở cột 2.',
    hintEn: 'Square the first number in each row and add the middle number.',
    explainVi: 'Cột 3 = (Cột 1)² + Cột 2: 2²+5 = 9; 3²+7 = 16; suy ra 4²+9 = 25.',
    explainEn: 'Col 3 = (Col 1)² + Col 2: 2²+5 = 9, 3²+7 = 16, so 4²+9 = 25.',
    answer: 25,
    choices: [21, 23, 25, 27],
    visual: {
      kind: 'matrix-rule',
      cells: [
        [2, 5, 9],
        [3, 7, 16],
        [4, 9, null],
      ],
    },
  },
  {
    id: 'mp-h4',
    tier: 'hard',
    titleVi: 'Vòng Xoắn Fibonacci',
    titleEn: 'Fibonacci Spiral 3×3',
    promptVi: 'Tìm số còn thiếu ?? tại tâm lưới 3×3.',
    promptEn: 'Find the missing center number ?? in the 3×3 grid.',
    hintVi: 'Đi theo chiều kim đồng hồ từ 2, 3: mỗi số tiếp theo bằng tổng hai số liền trước nó.',
    hintEn: 'Trace clockwise from 2, 3: each number equals the sum of the previous two.',
    explainVi: 'Dãy Fibonacci theo chiều kim đồng hồ: 2, 3, 5, 8, 13, 21, 34, 55 → 34 + 55 = 89.',
    explainEn: 'Clockwise Fibonacci sequence: 2, 3, 5, 8, 13, 21, 34, 55 → 34 + 55 = 89.',
    answer: 89,
    choices: [76, 84, 89, 92],
    visual: {
      kind: 'spiral-grid',
      cells: [
        [2, 3, 5],
        [55, null, 8],
        [34, 21, 13],
      ],
    },
  },
  {
    id: 'mp-h5',
    tier: 'hard',
    titleVi: 'Mật Mã 3 Nhóm Liên Kết',
    titleEn: 'Three-Part IF Cipher',
    promptVi: 'Giải mã bảng IF để tìm giá trị 6 chữ số thay cho ??.',
    promptEn: 'Decode the IF cipher to find the 6-digit value replacing ??.',
    hintVi: 'Kết quả gồm 3 cụm ghép lại: (A × B), (B × C) và (A + C).',
    hintEn: 'Concatenate three parts: (A × B), (B × C), and (A + C).',
    explainVi: 'Công thức: (A×B) | (B×C) | (A+C). Với 9, 5, 4: 9×5 = 45, 5×4 = 20, 9+4 = 13 → 452013.',
    explainEn: 'Pattern: concat(A×B, B×C, A+C). For 9, 5, 4: 9×5=45, 5×4=20, 9+4=13 → 452013.',
    answer: 452013,
    choices: [452013, 452014, 451813, 402013],
    visual: {
      kind: 'if-pattern',
      ifRows: [
        { inputs: [3, 4, 2], output: 1285 },
        { inputs: [5, 2, 6], output: 101211 },
        { inputs: [4, 5, 3], output: 20157 },
        { inputs: [6, 3, 7], output: 182113 },
      ],
      targetRows: [
        { inputs: [2, 7, 4], output: 14286 },
        { inputs: [8, 3, 5], output: 241513 },
        { inputs: [7, 4, 6], output: 282413 },
        { inputs: [9, 5, 4], output: null },
      ],
    },
  },

  // ============================================================================
  // EXPERT (5 puzzles)
  // ============================================================================
  {
    id: 'mp-x1',
    tier: 'expert',
    titleVi: 'Mật Mã IF Kinh Điển',
    titleEn: 'Classic 3-Stage IF Cipher',
    promptVi: 'Tìm số thay thế cho dấu ?? ở dòng cuối cùng bên phải.',
    promptEn: 'What number replaces the "??" mark in the final row?',
    hintVi: 'Tách 9, 8, 7 → 72 | 63 | 127. Tính (9×8), (9×7), rồi cộng hai tích này trừ đi số giữa.',
    hintEn: 'For 9, 8, 7 → 72 | 63 | 127: compute (A×B), (A×C), then (A×B + A×C − B).',
    explainVi: 'Ghép (A×B) | (A×C) | (A×B + A×C − B). Với 4, 3, 2: 4×3 = 12, 4×2 = 8, (12+8)−3 = 17 → 12817.',
    explainEn: 'Concat(A×B, A×C, A×B + A×C − B). For 4, 3, 2: 12 | 8 | (12+8−3=17) → 12817.',
    answer: 12817,
    choices: [12817, 12819, 12717, 12615],
    visual: {
      kind: 'if-pattern',
      ifRows: [
        { inputs: [9, 8, 7], output: 7263127 },
        { inputs: [6, 5, 4], output: 302449 },
        { inputs: [3, 2, 9], output: 62731 },
        { inputs: [8, 7, 6], output: 564897 },
      ],
      targetRows: [
        { inputs: [5, 4, 3], output: 201531 },
        { inputs: [2, 9, 8], output: 181625 },
        { inputs: [7, 6, 5], output: 423571 },
        { inputs: [4, 3, 2], output: null },
      ],
    },
  },
  {
    id: 'mp-x2',
    tier: 'expert',
    titleVi: 'Tổng Khối Tăng Tiến',
    titleEn: 'Stepped Square Totals',
    promptVi: 'Tìm số ở góc giao dấu ? thuộc ô vuông dưới-trái.',
    promptEn: 'Find the missing shared number ? in the bottom-left square.',
    hintVi: 'Tính tổng cả 4 góc của từng hình vuông lớn theo chiều kim đồng hồ từ trên-trái.',
    hintEn: 'Sum all 4 corners of each outer square clockwise starting from the top-left.',
    explainVi: 'Tổng 4 góc của mỗi ô vuông tăng đều +10 theo chiều kim đồng hồ: Trên-trái = 40, Trên-phải = 50, Dưới-phải = 60, Dưới-trái = 70 → 70 − (18+16+15) = 21.',
    explainEn: 'Each square’s 4-corner total grows by +10 clockwise (40 → 50 → 60 → 70), so ? = 70 − (18+16+15) = 21.',
    answer: 21,
    choices: [19, 21, 23, 25],
    visual: {
      kind: 'overlapping-squares',
      topLeft: [6, 11, 13, 10],
      topRight: [12, 14, 9, 15],
      bottomLeft: [18, 16, 15, null],
      bottomRight: [15, 19, 12, 14],
    },
  },
  {
    id: 'mp-x3',
    tier: 'expert',
    titleVi: 'Nhân Đôi Tổng Set 1',
    titleEn: 'Doubled Set 1 Sum Link',
    promptVi: 'Tìm số còn thiếu ở góc dưới-phải của Set 2.',
    promptEn: 'Determine the missing number at the bottom-right of Set 2.',
    hintVi: 'Lấy (Tổng 3 số cùng hàng ở Set 1) × 2 rồi cộng với 2 số đầu của hàng đó ở Set 2.',
    hintEn: 'Compute 2 × (sum of the Set 1 row) plus the first two numbers of that row in Set 2.',
    explainVi: 'Set2[cột 3] = 2 × (Tổng hàng Set 1) + Set2[cột 1] + Set2[cột 2]: Hàng 1 = 18+22 = 40; Hàng 2 = 20+28 = 48; Hàng 3 = 28+28 = 56.',
    explainEn: 'Set2[col 3] = 2 × sum(Set1 row) + Set2[col 1] + Set2[col 2] = 2×(6+3+5) + 11 + 17 = 56.',
    answer: 56,
    choices: [52, 54, 56, 58],
    visual: {
      kind: 'dual-sets',
      set1: [
        [3, 4, 2],
        [5, 1, 4],
        [6, 3, 5],
      ],
      set2: [
        [10, 12, 40],
        [13, 15, 48],
        [11, 17, null],
      ],
    },
  },
  {
    id: 'mp-x4',
    tier: 'expert',
    titleVi: 'Xoắn Ốc Số Chính Phương',
    titleEn: 'Square-Jump Spiral',
    promptVi: 'Tìm giá trị ?? ở tâm lưới xoắn ốc 3×3.',
    promptEn: 'Find the missing center value ?? in this 3×3 spiral.',
    hintVi: 'Hiệu hai số liên tiếp theo chiều kim đồng hồ từ số 1 lần lượt là 1², 2², 3², ...',
    hintEn: 'Consecutive clockwise differences from 1 are perfect squares: 1², 2², 3², ...',
    explainVi: 'Cộng lần lượt +1, +4, +9, +16, +25, +36, +49, +64 theo chiều kim đồng hồ: 141 + 8² = 141 + 64 = 205.',
    explainEn: 'Add 1², 2², 3², ..., 8² clockwise: 141 + 64 = 205.',
    answer: 205,
    choices: [195, 205, 211, 220],
    visual: {
      kind: 'spiral-grid',
      cells: [
        [1, 2, 6],
        [141, null, 15],
        [92, 56, 31],
      ],
    },
  },
  {
    id: 'mp-x5',
    tier: 'expert',
    titleVi: 'Hiệu Hai Bình Phương',
    titleEn: 'Difference of Squares',
    promptVi: 'Tìm số còn thiếu ở góc dưới-phải của ma trận 3×3.',
    promptEn: 'Find the missing number at the bottom-right of the 3×3 matrix.',
    hintVi: 'So sánh (Cột 2)² và (Cột 1)² trên từng hàng.',
    hintEn: 'Compare (Column 2)² minus (Column 1)² on each row.',
    explainVi: 'Cột 3 = (Cột 2)² − (Cột 1)²: 5²−3² = 16; 7²−4² = 33; suy ra 9²−5² = 81−25 = 56.',
    explainEn: 'Col 3 = Col 2² − Col 1²: 5²−3² = 16, 7²−4² = 33, so 9²−5² = 56.',
    answer: 56,
    choices: [52, 54, 56, 60],
    visual: {
      kind: 'matrix-rule',
      cells: [
        [3, 5, 16],
        [4, 7, 33],
        [5, 9, null],
      ],
    },
  },

  // ============================================================================
  // MASTER (5 puzzles)
  // ============================================================================
  {
    id: 'mp-s1',
    tier: 'master',
    titleVi: 'Mật Mã Ba Tầng Nâng Cao',
    titleEn: 'Master 3-Tier IF Cipher',
    promptVi: 'Giải mã hệ quy luật bảng IF để tìm chuỗi số ??.',
    promptEn: 'Decode the master IF system to find the 6-digit number for ??.',
    hintVi: 'Với A, B, C: nhóm đầu = A×B+C, nhóm giữa = A×C+B, nhóm cuối = (A+B)×C.',
    hintEn: 'For A, B, C: part 1 = A×B+C, part 2 = A×C+B, part 3 = (A+B)×C.',
    explainVi: 'Ghép (A×B+C) | (A×C+B) | ((A+B)×C). Với 8, 4, 3: 8×4+3 = 35; 8×3+4 = 28; (8+4)×3 = 36 → 352836.',
    explainEn: 'Concat(A×B+C, A×C+B, (A+B)×C). For 8, 4, 3: 35 | 28 | 36 → 352836.',
    answer: 352836,
    choices: [352836, 352436, 322836, 352832],
    visual: {
      kind: 'if-pattern',
      ifRows: [
        { inputs: [3, 4, 2], output: 141014 },
        { inputs: [5, 3, 4], output: 192332 },
        { inputs: [6, 2, 5], output: 173240 },
        { inputs: [4, 7, 3], output: 311933 },
      ],
      targetRows: [
        { inputs: [2, 5, 6], output: 161742 },
        { inputs: [7, 3, 2], output: 231720 },
        { inputs: [5, 6, 4], output: 342644 },
        { inputs: [8, 4, 3], output: null },
      ],
    },
  },
  {
    id: 'mp-s2',
    tier: 'master',
    titleVi: 'Tích Kề Trừ Góc Đối',
    titleEn: 'Adjacent Product Minus Opposite',
    promptVi: 'Tìm số còn thiếu tại ô giao ? ở hình vuông trên-trái.',
    promptEn: 'Find the missing shared corner ? in the top-left square.',
    hintVi: 'Lấy tích 2 góc kề cạnh của góc giao, rồi trừ đi góc chéo xa nhất của hình vuông đó.',
    hintEn: 'Multiply the two edge-adjacent corners and subtract the farthest diagonal corner.',
    explainVi: 'Góc giao = (Góc kề 1 × Góc kề 2) − Góc đối xa: 9×4−8 = 28; 7×6−10 = 32; 5×11−9 = 46; suy ra 6×7−5 = 37.',
    explainEn: 'Inner = (adjacent₁ × adjacent₂) − opposite: 9×4−8=28, 7×6−10=32, 5×11−9=46, so 6×7−5 = 37.',
    answer: 37,
    choices: [35, 37, 39, 41],
    visual: {
      kind: 'overlapping-squares',
      topLeft: [5, 6, 7, null],
      topRight: [9, 8, 4, 28],
      bottomLeft: [7, 10, 6, 32],
      bottomRight: [5, 11, 9, 46],
    },
  },
  {
    id: 'mp-s3',
    tier: 'master',
    titleVi: 'Tích Bộ Ba & Hiệu Kép',
    titleEn: 'Triple Product Dual Sets',
    promptVi: 'Tìm số còn thiếu ở góc dưới-phải của Set 2.',
    promptEn: 'Find the missing bottom-right entry in Set 2.',
    hintVi: 'Nhân cả 3 số của hàng ở Set 1 với nhau, rồi cộng (Set2[cột 1] − Set2[cột 2]).',
    hintEn: 'Multiply all 3 cells of the Set 1 row, then add (Set2[col 1] − Set2[col 2]).',
    explainVi: 'Set2[cột 3] = (Set1 tích 3 số) + Set2[cột 1] − Set2[cột 2]: 2×3×4 + (19−11) = 32; 3×5×2 + (25−14) = 41; suy ra 4×2×6 + (18−23) = 43.',
    explainEn: 'Set2[col 3] = product(Set1 row) + Set2[col 1] − Set2[col 2] = (4×2×6) + 18 − 23 = 43.',
    answer: 43,
    choices: [41, 43, 45, 47],
    visual: {
      kind: 'dual-sets',
      set1: [
        [2, 3, 4],
        [3, 5, 2],
        [4, 2, 6],
      ],
      set2: [
        [19, 11, 32],
        [25, 14, 41],
        [18, 23, null],
      ],
    },
  },
  {
    id: 'mp-s4',
    tier: 'master',
    titleVi: 'Vòng Xoắn Nguyên Tố',
    titleEn: 'Prime-Step Spiral',
    promptVi: 'Tìm giá trị ?? ở tâm lưới xoắn ốc 3×3.',
    promptEn: 'Find the missing center number ?? in the 3×3 spiral.',
    hintVi: 'Khoảng cách giữa các số liên tiếp theo chiều kim đồng hồ là dãy số nguyên tố tăng dần.',
    hintEn: 'Differences clockwise from top-left (3) follow consecutive prime numbers.',
    explainVi: 'Cộng các số nguyên tố 2, 3, 5, 7, 11, 13, 17, 19 theo chiều kim đồng hồ: 61 + 19 = 80.',
    explainEn: 'Add consecutive primes (+2, +3, +5, +7, +11, +13, +17, +19) clockwise: 61 + 19 = 80.',
    answer: 80,
    choices: [78, 80, 82, 84],
    visual: {
      kind: 'spiral-grid',
      cells: [
        [3, 5, 8],
        [61, null, 13],
        [44, 31, 20],
      ],
    },
  },
  {
    id: 'mp-s5',
    tier: 'master',
    titleVi: 'Ma Trận Tích Cộng Tổng',
    titleEn: 'Product-Plus-Sum Matrix',
    promptVi: 'Tìm giá trị thay thế cho dấu ? ở góc dưới-phải.',
    promptEn: 'Find the value replacing ? in the bottom-right corner.',
    hintVi: 'Lấy tích của Cột 1 và Cột 2 cộng thêm chính tổng của hai cột đó.',
    hintEn: 'Add (Col 1 × Col 2) and (Col 1 + Col 2) on each row.',
    explainVi: 'Cột 3 = (Cột 1 × Cột 2) + (Cột 1 + Cột 2): 2×3+5 = 11; 4×5+9 = 29; suy ra 6×7+13 = 55.',
    explainEn: 'Col 3 = (Col 1 × Col 2) + (Col 1 + Col 2): 2×3+5 = 11, 4×5+9 = 29, so 6×7+13 = 55.',
    answer: 55,
    choices: [51, 53, 55, 57],
    visual: {
      kind: 'matrix-rule',
      cells: [
        [2, 3, 11],
        [4, 5, 29],
        [6, 7, null],
      ],
    },
  },

  // ============================================================================
  // ADDITIONAL 5 PUZZLES PER TIER (25 NEW PUZZLES — 5 NEW VISUAL FAMILIES)
  // ============================================================================

  // --- EASY (#6..#10) ---
  {
    id: 'mp-e6',
    tier: 'easy',
    titleVi: 'Chuỗi Vòng Tròn Cộng Tổng',
    titleEn: 'Additive Venn Chain',
    promptVi: 'Tìm số còn thiếu thay cho dấu ? trong vòng tròn ngoài cùng bên phải.',
    promptEn: 'Find the missing number replacing ? in the rightmost circle.',
    hintVi: 'Cộng 3 số xung quanh mỗi phần giao nhau rồi đối chiếu với số nằm bên dưới.',
    hintEn: 'Add the three consecutive regions around each overlap and compare with the number below.',
    explainVi: 'Số dưới mỗi phần giao = tổng 3 vùng liền kề: 2+5+4 = 11; 4+3+6 = 13; suy ra 6+2+? = 17 → ? = 9.',
    explainEn: 'Each bottom label equals the sum of its 3 adjacent regions: 2+5+4 = 11, 4+3+6 = 13, so 6+2+? = 17 → ? = 9.',
    answer: 9,
    choices: [7, 8, 9, 11],
    visual: {
      kind: 'venn-chain',
      regions: [2, 5, 4, 3, 6, 2, null],
      bottoms: [11, 13, 17],
    },
  },
  {
    id: 'mp-e7',
    tier: 'easy',
    titleVi: 'Nhánh Chữ Y Bình Phương',
    titleEn: 'Square-Branch Y-Tree',
    promptVi: 'Tìm giá trị thay thế cho dấu ? ở đỉnh nhánh chữ Y thứ ba.',
    promptEn: 'Find the missing top value ? in the third Y-branch diagram.',
    hintVi: 'Lấy bình phương số ở nhánh dưới-trái rồi cộng với số ở nhánh dưới-phải.',
    hintEn: 'Square the bottom-left branch number and add the bottom-right branch number.',
    explainVi: 'Đỉnh = (Trái)² + Phải: 2²+3 = 7; 4²+5 = 21; suy ra 5²+6 = 31.',
    explainEn: 'Top = (Left)² + Right: 2²+3 = 7, 4²+5 = 21, so 5²+6 = 31.',
    answer: 31,
    choices: [29, 30, 31, 35],
    visual: {
      kind: 'y-tree',
      trees: [
        { top: 7, left: 2, right: 3 },
        { top: 21, left: 4, right: 5 },
        { top: null, left: 5, right: 6 },
      ],
    },
  },
  {
    id: 'mp-e8',
    tier: 'easy',
    titleVi: 'Tam Giác Tích Cộng Góc',
    titleEn: 'Product-Plus-Corner Triangle',
    promptVi: 'Tìm số còn thiếu ở góc dưới-phải của tam giác thứ ba.',
    promptEn: 'Find the missing bottom-right corner number in the third triangle.',
    hintVi: 'Nhân số ở đỉnh với số ở góc trái rồi cộng thêm số ở góc phải để ra số ở giữa.',
    hintEn: 'Multiply the top and bottom-left numbers, then add the bottom-right number to get the center.',
    explainVi: 'Tâm = (Đỉnh × Trái) + Phải: 3×4+2 = 14; 5×2+7 = 17; suy ra 4×6+? = 29 → ? = 5.',
    explainEn: 'Center = (Top × Left) + Right: 3×4+2 = 14, 5×2+7 = 17, so 4×6+? = 29 → ? = 5.',
    answer: 5,
    choices: [3, 4, 5, 7],
    visual: {
      kind: 'tri-quad',
      triangles: [
        { top: 3, left: 4, right: 2, center: 14 },
        { top: 5, left: 2, right: 7, center: 17 },
        { top: 4, left: 6, right: null, center: 29 },
      ],
    },
  },
  {
    id: 'mp-e9',
    tier: 'easy',
    titleVi: 'Hệ Phương Trình Tích',
    titleEn: 'Sum-Difference Product',
    promptVi: 'Giải hệ hai phương trình bên dưới để tìm giá trị của A × B.',
    promptEn: 'Solve the system below to determine the value of A × B.',
    hintVi: 'Cộng vế theo vế hai phương trình đầu để tìm 2A, từ đó suy ra A và B.',
    hintEn: 'Add the first two equations together to cancel B and find A first.',
    explainVi: 'Cộng hai phương trình: 2A = 16 → A = 8, suy ra B = 12 − 8 = 4. Vậy A × B = 8 × 4 = 32.',
    explainEn: 'Adding both equations gives 2A = 16 → A = 8 and B = 4. Therefore A × B = 32.',
    answer: 32,
    choices: [24, 28, 32, 36],
    visual: {
      kind: 'equation-box',
      lines: ['A + B = 12', 'A − B = 4', 'A × B = ?'],
    },
  },
  {
    id: 'mp-e10',
    tier: 'easy',
    titleVi: 'Tổng Bình Phương Cơ Bản',
    titleEn: 'Basic Sum of Squares',
    promptVi: 'Từ tổng x + y và tích x · y cho trước, hãy tính giá trị của x² + y².',
    promptEn: 'Given x + y and x · y, compute the value of x² + y².',
    hintVi: 'Sử dụng hằng đẳng thức: x² + y² = (x + y)² − 2xy.',
    hintEn: 'Use the algebraic identity: x² + y² = (x + y)² − 2xy.',
    explainVi: 'Ta có x² + y² = (x + y)² − 2xy = 10² − 2×21 = 100 − 42 = 58.',
    explainEn: 'x² + y² = (x + y)² − 2xy = 10² − 2×21 = 100 − 42 = 58.',
    answer: 58,
    choices: [54, 58, 62, 79],
    visual: {
      kind: 'system-expression',
      givens: ['x + y = 10', 'x · y = 21'],
      targetExpr: 'x² + y² =',
    },
  },

  // --- MEDIUM (#6..#10) ---
  {
    id: 'mp-m6',
    tier: 'medium',
    titleVi: 'Chuỗi Vòng Tròn Giao Nhau',
    titleEn: 'Overlapping Venn Multiplication',
    promptVi: 'Tìm giá trị thay cho dấu ? ở phần ngoài cùng bên phải của chuỗi 4 vòng tròn.',
    promptEn: 'Find the missing value replacing ? on the far right of the 4-circle chain.',
    hintVi: 'Với mỗi phần giao ở giữa: cộng số bên trái và bên phải nó rồi nhân với chính số ở giữa.',
    hintEn: 'Around each intersection, add its left and right neighbors, then multiply by the intersection value.',
    explainVi: 'Quy luật: (Trái + Phải) × Số giao = Số bên dưới. (3+2)×8 = 40; (2+5)×6 = 42; suy ra (5+?)×3 = 30 → ? = 5.',
    explainEn: 'Rule: (Left + Right) × Overlap = Bottom. (3+2)×8 = 40, (2+5)×6 = 42, so (5+?)×3 = 30 → ? = 5.',
    answer: 5,
    choices: [4, 5, 6, 7],
    visual: {
      kind: 'venn-chain',
      regions: [3, 8, 2, 6, 5, 3, null],
      bottoms: [40, 42, 30],
    },
  },
  {
    id: 'mp-m7',
    tier: 'medium',
    titleVi: 'Nhánh Chữ Y Nhân Cộng',
    titleEn: 'Multiply-Add Y-Tree',
    promptVi: 'Tìm số còn thiếu tại đỉnh nhánh chữ Y thứ ba.',
    promptEn: 'Find the missing top value at the third Y-branch.',
    hintVi: 'Nhân hai số dưới nhánh với nhau rồi cộng thêm chính số ở nhánh bên trái.',
    hintEn: 'Multiply both bottom numbers together, then add the bottom-left number.',
    explainVi: 'Đỉnh = Trái × Phải + Trái = Trái × (Phải + 1): 3×6+3 = 21; 5×4+5 = 25; suy ra 7×5+7 = 42.',
    explainEn: 'Top = Left × Right + Left: 3×6+3 = 21, 5×4+5 = 25, so 7×5+7 = 42.',
    answer: 42,
    choices: [35, 40, 42, 47],
    visual: {
      kind: 'y-tree',
      trees: [
        { top: 21, left: 3, right: 6 },
        { top: 25, left: 5, right: 4 },
        { top: null, left: 7, right: 5 },
      ],
    },
  },
  {
    id: 'mp-m8',
    tier: 'medium',
    titleVi: 'Tam Giác Nhân Tổng Đáy',
    titleEn: 'Top-Times-Base Triangle',
    promptVi: 'Tìm giá trị còn thiếu ở góc dưới-phải của tam giác thứ ba.',
    promptEn: 'Find the missing value in the bottom-right corner of the third triangle.',
    hintVi: 'Cộng hai số ở cạnh đáy trước, sau đó nhân với số trên đỉnh để được tâm.',
    hintEn: 'Add the two bottom numbers first, then multiply by the top number.',
    explainVi: 'Tâm = Đỉnh × (Trái + Phải): 4×(2+5) = 28; 6×(3+4) = 42; suy ra 5×(7+?) = 55 → ? = 4.',
    explainEn: 'Center = Top × (Left + Right): 4×(2+5) = 28, 6×(3+4) = 42, so 5×(7+?) = 55 → ? = 4.',
    answer: 4,
    choices: [3, 4, 5, 6],
    visual: {
      kind: 'tri-quad',
      triangles: [
        { top: 4, left: 2, right: 5, center: 28 },
        { top: 6, left: 3, right: 4, center: 42 },
        { top: 5, left: 7, right: null, center: 55 },
      ],
    },
  },
  {
    id: 'mp-m9',
    tier: 'medium',
    titleVi: 'Hệ Phương Trình Tỉ Số B/A',
    titleEn: 'Ratio System B / A',
    promptVi: 'Từ A + B = 9 và A − B = 3, hãy tìm giá trị của B / A (có thể nhập 0.5 hoặc 1/2).',
    promptEn: 'Given A + B = 9 and A − B = 3, find B / A (you may enter 0.5 or 1/2).',
    hintVi: 'Tìm A và B trước (2A = 9 + 3 = 12), chú ý thứ tự tử số là B và mẫu số là A.',
    hintEn: 'Solve for A and B first (2A = 12), and watch the order: B divided by A.',
    explainVi: 'Cộng hai vế: 2A = 12 → A = 6, suy ra B = 3. Do đó B / A = 3 / 6 = 1/2 = 0.5.',
    explainEn: 'Adding equations gives 2A = 12 → A = 6, B = 3. Thus B / A = 3 / 6 = 1/2 = 0.5.',
    answer: 0.5,
    choices: [0.25, 0.5, 1.5, 2],
    visual: {
      kind: 'equation-box',
      lines: ['A + B = 9', 'A − B = 3', 'B / A = ?'],
    },
  },
  {
    id: 'mp-m10',
    tier: 'medium',
    titleVi: 'Bình Phương Của Hiệu',
    titleEn: 'Squared Difference Identity',
    promptVi: 'Tính giá trị của (a − b)² dựa vào hai dữ kiện cho trước.',
    promptEn: 'Compute (a − b)² from the two given relations.',
    hintVi: 'Áp dụng công thức liên hệ: (a − b)² = (a + b)² − 4ab.',
    hintEn: 'Apply the identity: (a − b)² = (a + b)² − 4ab.',
    explainVi: '(a − b)² = (a + b)² − 4ab = 12² − 4×20 = 144 − 80 = 64.',
    explainEn: '(a − b)² = (a + b)² − 4ab = 12² − 4×20 = 144 − 80 = 64.',
    answer: 64,
    choices: [44, 56, 64, 84],
    visual: {
      kind: 'system-expression',
      givens: ['a + b = 12', 'a · b = 20'],
      targetExpr: '(a − b)² =',
    },
  },

  // --- HARD (#6..#10) ---
  {
    id: 'mp-h6',
    tier: 'hard',
    titleVi: 'Vòng Tròn Nhân Chéo',
    titleEn: 'Weighted Venn Product',
    promptVi: 'Tìm số còn thiếu ? ở vùng ngoài cùng bên phải.',
    promptEn: 'Find the missing value ? in the rightmost circle.',
    hintVi: 'Nhân số bên trái với số ở phần giao rồi cộng thêm số bên phải.',
    hintEn: 'Multiply the left region by the intersection value, then add the right region.',
    explainVi: 'Số dưới = (Trái × Số giao) + Phải: 4×7+5 = 33; 5×6+8 = 38; suy ra 8×4+? = 41 → ? = 9.',
    explainEn: 'Bottom = (Left × Overlap) + Right: 4×7+5 = 33, 5×6+8 = 38, so 8×4+? = 41 → ? = 9.',
    answer: 9,
    choices: [7, 8, 9, 11],
    visual: {
      kind: 'venn-chain',
      regions: [4, 7, 5, 6, 8, 4, null],
      bottoms: [33, 38, 41],
    },
  },
  {
    id: 'mp-h7',
    tier: 'hard',
    titleVi: 'Nhánh Chữ Y Tổng Đối Xứng',
    titleEn: 'Symmetric Quadratic Y-Tree',
    promptVi: 'Tìm số còn thiếu ở đỉnh nhánh chữ Y thứ ba.',
    promptEn: 'Determine the missing top value on the third Y-tree.',
    hintVi: 'Tính a² + a·b + b² với a, b là hai số ở hai nhánh dưới.',
    hintEn: 'Evaluate a² + a·b + b² (equivalently (a + b)² − a·b) for each pair.',
    explainVi: 'Đỉnh = a² + a·b + b²: 2²+6+3² = 19; 3²+15+5² = 49; suy ra 4²+24+6² = 16+24+36 = 76.',
    explainEn: 'Top = a² + a·b + b²: 4+6+9 = 19, 9+15+25 = 49, so 16+24+36 = 76.',
    answer: 76,
    choices: [68, 72, 76, 84],
    visual: {
      kind: 'y-tree',
      trees: [
        { top: 19, left: 2, right: 3 },
        { top: 49, left: 3, right: 5 },
        { top: null, left: 4, right: 6 },
      ],
    },
  },
  {
    id: 'mp-h8',
    tier: 'hard',
    titleVi: 'Tam Giác Bình Phương Đỉnh',
    titleEn: 'Peak-Square Triangle',
    promptVi: 'Tìm giá trị thay cho dấu ? ở góc dưới-phải của tam giác thứ ba.',
    promptEn: 'Find the value replacing ? in the bottom-right corner of the third triangle.',
    hintVi: 'Lấy bình phương số trên đỉnh cộng với tích hai số ở cạnh đáy.',
    hintEn: 'Square the top corner number and add the product of the two bottom corners.',
    explainVi: 'Tâm = (Đỉnh)² + (Trái × Phải): 9²+8×1 = 89; 6²+8×3 = 60; suy ra 1²+4×? = 13 → 4×? = 12 → ? = 3.',
    explainEn: 'Center = (Top)² + (Left × Right): 9²+8×1 = 89, 6²+8×3 = 60, so 1²+4×? = 13 → ? = 3.',
    answer: 3,
    choices: [2, 3, 4, 6],
    visual: {
      kind: 'tri-quad',
      triangles: [
        { top: 9, left: 8, right: 1, center: 89 },
        { top: 6, left: 8, right: 3, center: 60 },
        { top: 1, left: 4, right: null, center: 13 },
      ],
    },
  },
  {
    id: 'mp-h9',
    tier: 'hard',
    titleVi: 'Hệ Tích & Hiệu Hai Số',
    titleEn: 'Product-Sum Difference',
    promptVi: 'Biết A × B = 24, A + B = 11 và A > B. Hãy tìm giá trị của A − B.',
    promptEn: 'Given A × B = 24, A + B = 11 and A > B, find A − B.',
    hintVi: 'Tính (A − B)² = (A + B)² − 4AB rồi lấy căn bậc hai dương.',
    hintEn: 'Compute (A − B)² = (A + B)² − 4AB, or factor 24 into two numbers summing to 11.',
    explainVi: 'Hai số có tích 24 và tổng 11 là A = 8, B = 3 (hoặc (A−B)² = 121 − 96 = 25). Suy ra A − B = 5.',
    explainEn: 'The pair with product 24 and sum 11 is A = 8, B = 3. Thus A − B = 5.',
    answer: 5,
    choices: [3, 5, 7, 9],
    visual: {
      kind: 'equation-box',
      lines: ['A × B = 24', 'A + B = 11', 'A − B = ?  (A > B)'],
    },
  },
  {
    id: 'mp-h10',
    tier: 'hard',
    titleVi: 'Hệ Tổng 30 Tích 50',
    titleEn: 'Classic m + n = 30 System',
    promptVi: 'Biết m + n = 30 và m · n = 50. Tính giá trị biểu thức m² + n².',
    promptEn: 'Given m + n = 30 and m · n = 50, calculate the value of m² + n².',
    hintVi: 'Không cần tìm lẻ từng nghiệm m, n — hãy biến đổi m² + n² = (m + n)² − 2mn.',
    hintEn: 'No need to solve for m and n individually — rewrite m² + n² as (m + n)² − 2mn.',
    explainVi: 'Ta có m² + n² = (m + n)² − 2mn = 30² − 2×50 = 900 − 100 = 800.',
    explainEn: 'm² + n² = (m + n)² − 2mn = 30² − 2×50 = 900 − 100 = 800.',
    answer: 800,
    choices: [700, 750, 800, 850],
    visual: {
      kind: 'system-expression',
      givens: ['m + n = 30', 'm · n = 50'],
      targetExpr: 'm² + n² =',
    },
  },

  // --- EXPERT (#6..#10) ---
  {
    id: 'mp-x6',
    tier: 'expert',
    titleVi: 'Vòng Tròn Bình Phương Giao',
    titleEn: 'Squared-Overlap Venn Chain',
    promptVi: 'Tìm số còn thiếu ? ở vòng tròn ngoài cùng bên phải.',
    promptEn: 'Find the missing value ? in the rightmost region.',
    hintVi: 'Với mỗi phần giao: lấy tích hai số kề trái-phải cộng với bình phương của chính số giao.',
    hintEn: 'Multiply the left and right neighbors, then add the square of the intersection number.',
    explainVi: 'Số dưới = (Trái × Phải) + (Số giao)²: 3×7+4² = 37; 7×6+5² = 67; suy ra 6×?+3² = 63 → 6×? = 54 → ? = 9.',
    explainEn: 'Bottom = (Left × Right) + Overlap²: 3×7+16 = 37, 7×6+25 = 67, so 6×?+9 = 63 → ? = 9.',
    answer: 9,
    choices: [7, 8, 9, 10],
    visual: {
      kind: 'venn-chain',
      regions: [3, 4, 7, 5, 6, 3, null],
      bottoms: [37, 67, 63],
    },
  },
  {
    id: 'mp-x7',
    tier: 'expert',
    titleVi: 'Nhánh Chữ Y Lập Phương',
    titleEn: 'Cubic Branch Y-Tree',
    promptVi: 'Tìm giá trị thay cho dấu ? ở đỉnh nhánh chữ Y thứ ba.',
    promptEn: 'Find the missing top value ? in the third Y-branch diagram.',
    hintVi: 'Thử công thức kết hợp lũy thừa: a³ + b² − b (hoặc a³ + b×(b − 1)).',
    hintEn: 'Combine cube and square terms: a³ + b² − b (same as a³ + b×(b − 1)).',
    explainVi: 'Đỉnh = Trái³ + Phải² − Phải: 2³+4²−4 = 20; 3³+5²−5 = 47; suy ra 4³+3²−3 = 64+9−3 = 70.',
    explainEn: 'Top = Left³ + Right² − Right: 2³+4²−4 = 20, 3³+5²−5 = 47, so 4³+3²−3 = 64+9−3 = 70.',
    answer: 70,
    choices: [64, 68, 70, 73],
    visual: {
      kind: 'y-tree',
      trees: [
        { top: 20, left: 2, right: 4 },
        { top: 47, left: 3, right: 5 },
        { top: null, left: 4, right: 3 },
      ],
    },
  },
  {
    id: 'mp-x8',
    tier: 'expert',
    titleVi: 'Tam Giác Hiệu Bình Phương Góc',
    titleEn: 'Corner-Square Minus Triangle',
    promptVi: 'Tìm số còn thiếu ? ở góc dưới-phải của tam giác thứ ba.',
    promptEn: 'Find the missing value ? in the bottom-right corner of the third triangle.',
    hintVi: 'Lấy bình phương số ở góc trái trừ đi tích của số trên đỉnh và số ở góc phải.',
    hintEn: 'Subtract (Top × Right) from (Left)² to match the center number.',
    explainVi: 'Tâm = (Trái)² − (Đỉnh × Phải): 7²−3×4 = 37; 8²−5×6 = 34; suy ra 9²−4×? = 53 → 4×? = 28 → ? = 7.',
    explainEn: 'Center = (Left)² − (Top × Right): 49−12 = 37, 64−30 = 34, so 81−4×? = 53 → ? = 7.',
    answer: 7,
    choices: [6, 7, 8, 9],
    visual: {
      kind: 'tri-quad',
      triangles: [
        { top: 3, left: 7, right: 4, center: 37 },
        { top: 5, left: 8, right: 6, center: 34 },
        { top: 4, left: 9, right: null, center: 53 },
      ],
    },
  },
  {
    id: 'mp-x9',
    tier: 'expert',
    titleVi: 'Hệ Ba Ẩn Chu Trình',
    titleEn: 'Cyclic Three-Variable Sum',
    promptVi: 'Giải nhanh hệ 3 phương trình tuần hoàn để tìm tổng A + B + C.',
    promptEn: 'Use symmetry across the three equations to find A + B + C.',
    hintVi: 'Cộng cả 3 phương trình lại theo từng vế sẽ thấy mỗi chữ cái xuất hiện đúng 2 lần.',
    hintEn: 'Add all three equations together — notice every variable appears exactly twice.',
    explainVi: 'Cộng 3 phương trình: 2(A + B + C) = 15 + 19 + 16 = 50. Chia 2 được A + B + C = 25.',
    explainEn: 'Summing all 3 rows gives 2(A + B + C) = 50, so A + B + C = 25.',
    answer: 25,
    choices: [24, 25, 26, 28],
    visual: {
      kind: 'equation-box',
      lines: ['A + B = 15', 'B + C = 19', 'A + C = 16', 'A + B + C = ?'],
    },
  },
  {
    id: 'mp-x10',
    tier: 'expert',
    titleVi: 'Tổng Hai Lập Phương',
    titleEn: 'Sum of Two Cubes',
    promptVi: 'Cho p + q = 14 và p · q = 40. Hãy tìm giá trị của p³ + q³.',
    promptEn: 'Given p + q = 14 and p · q = 40, find the value of p³ + q³.',
    hintVi: 'Dùng hằng đẳng thức: p³ + q³ = (p + q)³ − 3pq(p + q).',
    hintEn: 'Use the cubic identity: p³ + q³ = (p + q)³ − 3pq(p + q).',
    explainVi: 'p³ + q³ = (p + q)×((p + q)² − 3pq) = 14×(196 − 120) = 14×76 = 1064.',
    explainEn: 'p³ + q³ = 14×(14² − 3×40) = 14×76 = 1064.',
    answer: 1064,
    choices: [984, 1024, 1064, 1120],
    visual: {
      kind: 'system-expression',
      givens: ['p + q = 14', 'p · q = 40'],
      targetExpr: 'p³ + q³ =',
    },
  },

  // --- MASTER (#6..#10) ---
  {
    id: 'mp-s6',
    tier: 'master',
    titleVi: 'Vòng Tròn Tổng Bình Phương Trừ Giao',
    titleEn: 'Squared-Sum Minus Overlap Venn',
    promptVi: 'Tìm giá trị thay cho dấu ? ở vòng tròn ngoài cùng bên phải.',
    promptEn: 'Find the missing value replacing ? in the rightmost region.',
    hintVi: 'Cộng bình phương hai số kề trái-phải của phần giao, rồi trừ đi chính số giao.',
    hintEn: 'Add the squares of the left and right neighbors, then subtract the intersection value.',
    explainVi: 'Số dưới = Trái² + Phải² − Số giao: 5²+3²−6 = 28; 3²+8²−7 = 66; suy ra 8²+?²−9 = 104 → ?² = 49 → ? = 7.',
    explainEn: 'Bottom = Left² + Right² − Overlap: 25+9−6 = 28, 9+64−7 = 66, so 64+?²−9 = 104 → ?² = 49 → ? = 7.',
    answer: 7,
    choices: [5, 6, 7, 8],
    visual: {
      kind: 'venn-chain',
      regions: [5, 6, 3, 7, 8, 9, null],
      bottoms: [28, 66, 104],
    },
  },
  {
    id: 'mp-s7',
    tier: 'master',
    titleVi: 'Nhánh Chữ Y Lập Phương Hỗn Hợp',
    titleEn: 'Master Cubic-Mix Y-Tree',
    promptVi: 'Tìm giá trị thay thế cho dấu ? ở đỉnh nhánh chữ Y thứ ba.',
    promptEn: 'Find the missing top value ? in the third Y-branch.',
    hintVi: 'Biểu thức đỉnh gồm 3 hạng tử: Trái³ − Phải² + (Trái × Phải).',
    hintEn: 'Evaluate Left³ − Right² + (Left × Right) on each Y-branch.',
    explainVi: 'Đỉnh = a³ − b² + a·b: 3³−2²+6 = 29; 4³−5²+20 = 59; suy ra 5³−4²+20 = 125−16+20 = 129.',
    explainEn: 'Top = a³ − b² + a·b: 27−4+6 = 29, 64−25+20 = 59, so 125−16+20 = 129.',
    answer: 129,
    choices: [119, 125, 129, 139],
    visual: {
      kind: 'y-tree',
      trees: [
        { top: 29, left: 3, right: 2 },
        { top: 59, left: 4, right: 5 },
        { top: null, left: 5, right: 4 },
      ],
    },
  },
  {
    id: 'mp-s8',
    tier: 'master',
    titleVi: 'Tam Giác Tích Trừ Tổng',
    titleEn: 'Product-Minus-Sum Triangle',
    promptVi: 'Tìm giá trị còn thiếu ở góc dưới-phải của tam giác thứ ba.',
    promptEn: 'Determine the missing value ? in the bottom-right corner of the third triangle.',
    hintVi: 'Lấy tích cả 3 số ngoài trừ đi tổng cả 3 số đó để ra số ở tâm.',
    hintEn: 'Subtract the sum of the 3 outer numbers from their product.',
    explainVi: 'Tâm = (a·b·c) − (a+b+c): 24−9 = 15; 60−12 = 48; suy ra (6×3×?) − (6+3+?) = 76 → 17×? = 85 → ? = 5.',
    explainEn: 'Center = (a·b·c) − (a+b+c): 24−9 = 15, 60−12 = 48, so 18×? − 9 − ? = 76 → 17×? = 85 → ? = 5.',
    answer: 5,
    choices: [4, 5, 6, 7],
    visual: {
      kind: 'tri-quad',
      triangles: [
        { top: 3, left: 4, right: 2, center: 15 },
        { top: 5, left: 3, right: 4, center: 48 },
        { top: 6, left: 3, right: null, center: 76 },
      ],
    },
  },
  {
    id: 'mp-s9',
    tier: 'master',
    titleVi: 'Hệ Hiệu Hai Bình Phương',
    titleEn: 'Difference of Squares System',
    promptVi: 'Biết A + B = 14 và A² − B² = 56. Tính tích A × B.',
    promptEn: 'Given A + B = 14 and A² − B² = 56, calculate A × B.',
    hintVi: 'Phân tích A² − B² = (A − B)(A + B) để tìm nhanh giá trị của A − B.',
    hintEn: 'Factor A² − B² = (A − B)(A + B) to quickly find A − B first.',
    explainVi: 'A − B = 56 / 14 = 4. Kết hợp A + B = 14 cho A = 9, B = 5. Vậy A × B = 45.',
    explainEn: 'A − B = 56 / 14 = 4. With A + B = 14, we get A = 9 and B = 5, so A × B = 45.',
    answer: 45,
    choices: [40, 45, 48, 52],
    visual: {
      kind: 'equation-box',
      lines: ['A + B = 14', 'A² − B² = 56', 'A × B = ?'],
    },
  },
  {
    id: 'mp-s10',
    tier: 'master',
    titleVi: 'Lũy Thừa Bậc Bốn m⁴ + n⁴',
    titleEn: 'Fourth-Power Sum m⁴ + n⁴',
    promptVi: 'Cho m + n = 10 và m · n = 15. Hãy tìm giá trị của m⁴ + n⁴.',
    promptEn: 'Given m + n = 10 and m · n = 15, find the value of m⁴ + n⁴.',
    hintVi: 'Tính m² + n² = (m + n)² − 2mn trước, rồi bình phương tiếp: m⁴ + n⁴ = (m² + n²)² − 2(mn)².',
    hintEn: 'First evaluate s = m² + n² = (m + n)² − 2mn, then compute s² − 2(mn)².',
    explainVi: 'm² + n² = 10² − 2×15 = 70. Suy ra m⁴ + n⁴ = 70² − 2×15² = 4900 − 450 = 4450.',
    explainEn: 'm² + n² = 100 − 30 = 70, then m⁴ + n⁴ = 70² − 2×225 = 4900 − 450 = 4450.',
    answer: 4450,
    choices: [4250, 4450, 4600, 4750],
    visual: {
      kind: 'system-expression',
      givens: ['m + n = 10', 'm · n = 15'],
      targetExpr: 'm⁴ + n⁴ =',
    },
  },
];

// ============================================================================
// STORAGE & FORMATTING HELPERS
// ============================================================================
const formatDurationClock = (ms: number): string => {
  const safe = Math.max(0, ms);
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
};

const capToTop3PerTier = (list: MathPuzzleRecord[]): MathPuzzleRecord[] => {
  const kept: MathPuzzleRecord[] = [];
  for (const tier of MATH_PUZZLE_DIFFICULTIES) {
    const items = list
      .filter((r) => r.difficulty === tier.id)
      .sort((a, b) => a.timeMs - b.timeMs)
      .slice(0, TOP_RECORDS_PER_TIER);
    kept.push(...items);
  }
  return kept;
};

const loadStoredRecords = (): MathPuzzleRecord[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? capToTop3PerTier(parsed) : [];
  } catch {
    return [];
  }
};

// ============================================================================
// VISUAL RENDERERS FOR THE 5 LOGIC PUZZLE FAMILIES
// ============================================================================
const UnknownBadge: React.FC<{ label?: string; solvedValue?: number }> = ({
  label = '?',
  solvedValue,
}) => {
  if (typeof solvedValue === 'number') {
    return (
      <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 font-extrabold tabular-nums">
        {solvedValue}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400 text-amber-300 font-extrabold shadow-sm shadow-amber-500/20">
      {label}
    </span>
  );
};

const OverlappingSquaresDiagram: React.FC<{
  data: OverlappingSquaresPayload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => {
  // SVG coordinate space 420 x 360:
  // Top-Left square: (30, 20) 150x150 -> spans [30..180] x [20..170]
  // Top-Right square: (240, 20) 150x150 -> spans [240..390] x [20..170]
  // Bottom-Left square: (30, 190) 150x150 -> spans [30..180] x [190..340]
  // Bottom-Right square: (240, 190) 150x150 -> spans [240..390] x [190..340]
  // Center square: (125, 115) 170x130 -> spans TL(125..180, 115..170), TR(240..295, 115..170), BL(125..180, 190..245), BR(240..295, 190..245)
  const renderVal = (
    x: number,
    y: number,
    val: number | null,
    anchor: 'start' | 'middle' | 'end' = 'middle'
  ) => {
    const isUnknown = val === null;
    if (isUnknown && typeof solvedValue !== 'number') {
      return (
        <g>
          <rect
            x={x - 19}
            y={y - 19}
            width={38}
            height={36}
            rx={9}
            fill="rgba(251, 191, 36, 0.2)"
            stroke="#fbbf24"
            strokeWidth={2}
          />
          <text
            x={x}
            y={y + 7}
            textAnchor="middle"
            className="fill-amber-300 font-black text-2xl select-none"
          >
            ?
          </text>
        </g>
      );
    }

    const displayVal = isUnknown ? solvedValue : val;
    const isSolved = isUnknown && typeof solvedValue === 'number';
    return (
      <g>
        {isSolved && (
          <rect
            x={x - 21}
            y={y - 19}
            width={42}
            height={36}
            rx={9}
            fill="rgba(16, 185, 129, 0.22)"
            stroke="#34d399"
            strokeWidth={2}
          />
        )}
        <text
          x={x}
          y={y + 7}
          textAnchor={anchor}
          className={`font-extrabold text-[23px] tabular-nums select-none ${
            isSolved ? 'fill-emerald-300' : 'fill-rose-400'
          }`}
        >
          {displayVal}
        </text>
      </g>
    );
  };

  return (
    <div className="w-full max-w-[440px] mx-auto rounded-2xl bg-slate-950/85 border border-indigo-500/35 p-3 sm:p-5 shadow-inner">
      <svg
        viewBox="0 0 420 360"
        className="w-full h-auto"
        role="img"
        aria-label="Overlapping squares number puzzle"
      >
        {/* 4 Outer Squares */}
        <rect
          x="30"
          y="20"
          width="150"
          height="150"
          rx="6"
          fill="rgba(99, 102, 241, 0.08)"
          stroke="#6366f1"
          strokeWidth="2.5"
        />
        <rect
          x="240"
          y="20"
          width="150"
          height="150"
          rx="6"
          fill="rgba(99, 102, 241, 0.08)"
          stroke="#6366f1"
          strokeWidth="2.5"
        />
        <rect
          x="30"
          y="190"
          width="150"
          height="150"
          rx="6"
          fill="rgba(99, 102, 241, 0.08)"
          stroke="#6366f1"
          strokeWidth="2.5"
        />
        <rect
          x="240"
          y="190"
          width="150"
          height="150"
          rx="6"
          fill="rgba(99, 102, 241, 0.08)"
          stroke="#6366f1"
          strokeWidth="2.5"
        />

        {/* Overlapping Central Square */}
        <rect
          x="125"
          y="115"
          width="170"
          height="130"
          rx="6"
          fill="rgba(56, 189, 248, 0.08)"
          stroke="#38bdf8"
          strokeWidth="2.5"
        />

        {/* Top-Left Square Corners: [TL, TR, BL, BR(inner)] */}
        {renderVal(54, 48, data.topLeft[0])}
        {renderVal(154, 48, data.topLeft[1])}
        {renderVal(54, 146, data.topLeft[2])}
        {renderVal(154, 142, data.topLeft[3])}

        {/* Top-Right Square Corners: [TL, TR, BR, BL(inner)] */}
        {renderVal(266, 48, data.topRight[0])}
        {renderVal(366, 48, data.topRight[1])}
        {renderVal(366, 146, data.topRight[2])}
        {renderVal(266, 142, data.topRight[3])}

        {/* Bottom-Left Square Corners: [TL, BL, BR, TR(inner)] */}
        {renderVal(54, 218, data.bottomLeft[0])}
        {renderVal(54, 316, data.bottomLeft[1])}
        {renderVal(154, 316, data.bottomLeft[2])}
        {renderVal(154, 218, data.bottomLeft[3])}

        {/* Bottom-Right Square Corners: [TR, BL, BR, TL(inner)] */}
        {renderVal(366, 218, data.bottomRight[0])}
        {renderVal(266, 316, data.bottomRight[1])}
        {renderVal(366, 316, data.bottomRight[2])}
        {renderVal(266, 218, data.bottomRight[3])}
      </svg>
    </div>
  );
};

const DualSetsDiagram: React.FC<{
  data: DualSetsPayload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => {
  const renderGrid = (title: string, matrix: (number | null)[][]) => (
    <div className="flex flex-col items-center gap-2.5 w-full max-w-[235px]">
      <div className="px-5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/45 text-rose-200 font-bold text-xs sm:text-sm tracking-wide uppercase">
        {title}
      </div>
      <div className="grid grid-cols-3 w-full rounded-xl overflow-hidden border border-slate-700 bg-slate-950/90 shadow-lg">
        {matrix.map((row, rIdx) =>
          row.map((val, cIdx) => {
            const isUnknown = val === null;
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`h-14 sm:h-16 flex items-center justify-center border border-slate-800 font-extrabold text-lg sm:text-xl tabular-nums ${
                  isUnknown
                    ? 'bg-indigo-950/60'
                    : 'text-slate-100'
                }`}
              >
                {isUnknown ? (
                  <UnknownBadge label="?" solvedValue={solvedValue} />
                ) : (
                  <span>{val}</span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="w-full max-w-xl mx-auto rounded-2xl bg-slate-950/75 border border-indigo-500/35 p-4 sm:p-6 flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-8">
      {renderGrid('Set 1', data.set1)}
      {renderGrid('Set 2', data.set2)}
    </div>
  );
};

const IfPatternTableDiagram: React.FC<{
  data: IfPatternPayload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => {
  const renderTable = (heading: string, rows: IfPatternRow[], accent: 'amber' | 'violet') => (
    <div className="flex flex-col items-center gap-2.5 w-full max-w-[290px]">
      <div
        className={`px-4 py-1 rounded-lg border font-extrabold text-xs sm:text-sm tracking-wide ${
          accent === 'amber'
            ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
            : 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
        }`}
      >
        {heading}
      </div>

      <div className="w-full rounded-xl overflow-hidden border border-slate-700 bg-slate-950/90 shadow-lg">
        {rows.map((row, idx) => (
          <div
            key={idx}
            className="grid grid-cols-[1fr_1fr_1fr_2.2fr] border-b last:border-b-0 border-slate-800 text-sm sm:text-base font-bold tabular-nums"
          >
            {row.inputs.map((n, j) => (
              <div
                key={j}
                className="py-2.5 sm:py-3 flex items-center justify-center border-r border-slate-800 text-slate-200"
              >
                {n}
              </div>
            ))}
            <div className="py-2.5 sm:py-3 px-2 flex items-center justify-center text-amber-300 font-extrabold">
              {row.output === null ? (
                <UnknownBadge label="??" solvedValue={solvedValue} />
              ) : (
                <span>{row.output}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="w-full max-w-2xl mx-auto rounded-2xl bg-slate-950/75 border border-indigo-500/35 p-4 sm:p-6 flex flex-col md:flex-row items-center justify-center gap-5 md:gap-7">
      {renderTable('IF', data.ifRows, 'amber')}
      {renderTable('What replaces "??" ?', data.targetRows, 'violet')}
    </div>
  );
};

const MatrixGridDiagram: React.FC<{
  data: Grid3x3Payload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => {
  const isSpiral = data.kind === 'spiral-grid';
  return (
    <div className="w-full max-w-[310px] mx-auto rounded-2xl bg-slate-950/85 border border-indigo-500/35 p-4 sm:p-5 shadow-inner">
      <div className="grid grid-cols-3 rounded-xl overflow-hidden border-2 border-indigo-400/45 bg-slate-900/90 shadow-lg">
        {data.cells.map((row, rIdx) =>
          row.map((val, cIdx) => {
            const isUnknown = val === null;
            const isCenter = rIdx === 1 && cIdx === 1;
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`h-16 sm:h-20 flex items-center justify-center border border-slate-800 font-extrabold text-xl sm:text-2xl tabular-nums ${
                  isUnknown
                    ? 'bg-indigo-950/70'
                    : isSpiral && !isCenter
                      ? 'text-rose-300'
                      : 'text-slate-100'
                }`}
              >
                {isUnknown ? (
                  <UnknownBadge label={isSpiral ? '??' : '?'} solvedValue={solvedValue} />
                ) : (
                  <span>{val}</span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

const VennChainDiagram: React.FC<{
  data: VennChainPayload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => {
  const centersX = [124, 228, 332, 436];
  const cy = 88;
  const r = 74;
  const regionCoords: Array<[number, number]> = [
    [98, cy],
    [176, cy],
    [228, cy],
    [280, cy],
    [332, cy],
    [384, cy],
    [462, cy],
  ];
  const bottomCoords: Array<[number, number]> = [
    [176, 194],
    [280, 194],
    [384, 194],
  ];

  const renderSvgVal = (
    x: number,
    y: number,
    val: number | null,
    isBottom = false
  ) => {
    const isUnknown = val === null;
    if (isUnknown && typeof solvedValue !== 'number') {
      return (
        <g>
          <rect
            x={x - 18}
            y={y - 18}
            width={36}
            height={34}
            rx={9}
            fill="rgba(251, 191, 36, 0.22)"
            stroke="#fbbf24"
            strokeWidth={2}
          />
          <text
            x={x}
            y={y + 8}
            textAnchor="middle"
            className="fill-amber-300 font-black text-2xl select-none"
          >
            ?
          </text>
        </g>
      );
    }

    const displayVal = isUnknown ? solvedValue : val;
    const isSolved = isUnknown && typeof solvedValue === 'number';
    return (
      <g>
        {isSolved && (
          <rect
            x={x - 20}
            y={y - 18}
            width={40}
            height={34}
            rx={9}
            fill="rgba(16, 185, 129, 0.24)"
            stroke="#34d399"
            strokeWidth={2}
          />
        )}
        <text
          x={x}
          y={y + 8}
          textAnchor="middle"
          className={`font-extrabold tabular-nums select-none ${
            isSolved
              ? 'fill-emerald-300 text-2xl'
              : isBottom
                ? 'fill-sky-300 text-2xl'
                : 'fill-white text-[25px]'
          }`}
        >
          {displayVal}
        </text>
      </g>
    );
  };

  return (
    <div className="w-full max-w-[540px] mx-auto rounded-2xl bg-slate-950/85 border border-emerald-500/35 p-3 sm:p-5 shadow-inner">
      <svg
        viewBox="0 0 560 218"
        className="w-full h-auto"
        role="img"
        aria-label="Overlapping Venn circles number puzzle"
      >
        {centersX.map((cx, i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill="rgba(16, 185, 129, 0.14)"
            stroke="#34d399"
            strokeWidth={2.5}
          />
        ))}
        {regionCoords.map(([x, y], idx) => (
          <React.Fragment key={`r-${idx}`}>
            {renderSvgVal(x, y, data.regions[idx], false)}
          </React.Fragment>
        ))}
        {bottomCoords.map(([x, y], idx) => (
          <React.Fragment key={`b-${idx}`}>
            <line
              x1={x}
              y1={148}
              x2={x}
              y2={169}
              stroke="rgba(56, 189, 248, 0.45)"
              strokeWidth={1.8}
              strokeDasharray="3 3"
            />
            {renderSvgVal(x, y, data.bottoms[idx], true)}
          </React.Fragment>
        ))}
      </svg>
    </div>
  );
};

const YTreeDiagram: React.FC<{
  data: YTreePayload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => {
  const centersX = [95, 270, 445];

  const renderNode = (x: number, y: number, val: number | null) => {
    const isUnknown = val === null;
    if (isUnknown && typeof solvedValue !== 'number') {
      return (
        <g>
          <rect
            x={x - 19}
            y={y - 19}
            width={38}
            height={34}
            rx={9}
            fill="rgba(251, 191, 36, 0.22)"
            stroke="#fbbf24"
            strokeWidth={2}
          />
          <text
            x={x}
            y={y + 7}
            textAnchor="middle"
            className="fill-amber-300 font-black text-2xl select-none"
          >
            ?
          </text>
        </g>
      );
    }

    const displayVal = isUnknown ? solvedValue : val;
    const isSolved = isUnknown && typeof solvedValue === 'number';
    const len = String(displayVal ?? '').length;
    const boxW = Math.max(40, len * 16 + 16);
    return (
      <g>
        {isSolved && (
          <rect
            x={x - boxW / 2}
            y={y - 19}
            width={boxW}
            height={34}
            rx={9}
            fill="rgba(16, 185, 129, 0.22)"
            stroke="#34d399"
            strokeWidth={2}
          />
        )}
        <text
          x={x}
          y={y + 7}
          textAnchor="middle"
          className={`font-extrabold text-[25px] tabular-nums select-none ${
            isSolved ? 'fill-emerald-300' : 'fill-slate-100'
          }`}
        >
          {displayVal}
        </text>
      </g>
    );
  };

  return (
    <div className="w-full max-w-[540px] mx-auto rounded-2xl bg-slate-950/85 border border-indigo-500/35 p-3 sm:p-5 shadow-inner">
      <svg
        viewBox="0 0 540 196"
        className="w-full h-auto"
        role="img"
        aria-label="Y-branch number pattern puzzle"
      >
        {data.trees.map((tree, idx) => {
          const cx = centersX[idx];
          return (
            <g key={idx}>
              {/* Inverted-Y lines */}
              <line
                x1={cx}
                y1={56}
                x2={cx}
                y2={106}
                stroke="#818cf8"
                strokeWidth={3.5}
                strokeLinecap="round"
              />
              <line
                x1={cx}
                y1={106}
                x2={cx - 42}
                y2={146}
                stroke="#818cf8"
                strokeWidth={3.5}
                strokeLinecap="round"
              />
              <line
                x1={cx}
                y1={106}
                x2={cx + 42}
                y2={146}
                stroke="#818cf8"
                strokeWidth={3.5}
                strokeLinecap="round"
              />
              <circle cx={cx} cy={106} r={4} fill="#a5b4fc" />
              {renderNode(cx, 32, tree.top)}
              {renderNode(cx - 46, 170, tree.left)}
              {renderNode(cx + 46, 170, tree.right)}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const TriQuadDiagram: React.FC<{
  data: TriQuadPayload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => {
  const centersX = [95, 285, 475];

  const renderNum = (x: number, y: number, val: number | null, isCenter = false) => {
    const isUnknown = val === null;
    if (isUnknown && typeof solvedValue !== 'number') {
      return (
        <g>
          <rect
            x={x - 16}
            y={y - 18}
            width={32}
            height={30}
            rx={8}
            fill="rgba(251, 191, 36, 0.22)"
            stroke="#fbbf24"
            strokeWidth={2}
          />
          <text
            x={x}
            y={y + 6}
            textAnchor="middle"
            className="fill-amber-300 font-black text-xl select-none"
          >
            ?
          </text>
        </g>
      );
    }

    const displayVal = isUnknown ? solvedValue : val;
    const isSolved = isUnknown && typeof solvedValue === 'number';
    return (
      <g>
        {isSolved && (
          <rect
            x={x - 19}
            y={y - 18}
            width={38}
            height={30}
            rx={8}
            fill="rgba(16, 185, 129, 0.24)"
            stroke="#34d399"
            strokeWidth={2}
          />
        )}
        <text
          x={x}
          y={y + 6}
          textAnchor="middle"
          className={`font-extrabold tabular-nums select-none ${
            isSolved
              ? 'fill-emerald-300 text-xl'
              : isCenter
                ? 'fill-rose-200 text-2xl'
                : 'fill-slate-100 text-xl'
          }`}
        >
          {displayVal}
        </text>
      </g>
    );
  };

  return (
    <div className="w-full max-w-[560px] mx-auto rounded-2xl bg-slate-950/85 border border-sky-500/35 p-3 sm:p-5 shadow-inner">
      <svg
        viewBox="0 0 570 186"
        className="w-full h-auto"
        role="img"
        aria-label="Partitioned triangles number puzzle"
      >
        {data.triangles.map((tri, idx) => {
          const cx = centersX[idx];
          const topPt = `${cx},16`;
          const leftPt = `${cx - 80},164`;
          const rightPt = `${cx + 80},164`;
          const midL = `${cx - 40},90`;
          const midR = `${cx + 40},90`;
          const midB = `${cx},164`;
          return (
            <g key={idx}>
              <polygon
                points={`${topPt} ${leftPt} ${rightPt}`}
                fill="rgba(56, 189, 248, 0.12)"
                stroke="#cbd5e1"
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
              <polygon
                points={`${midL} ${midR} ${midB}`}
                fill="rgba(244, 63, 94, 0.18)"
                stroke="#fb7185"
                strokeWidth={2}
                strokeDasharray="6 4"
                strokeLinejoin="round"
              />
              {renderNum(cx, 66, tri.top, false)}
              {renderNum(cx - 40, 140, tri.left, false)}
              {renderNum(cx + 40, 140, tri.right, false)}
              {renderNum(cx, 118, tri.center, true)}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const EquationBoxDiagram: React.FC<{
  data: EquationBoxPayload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => (
  <div className="w-full max-w-md mx-auto rounded-2xl bg-slate-950/90 border-2 border-blue-500/75 p-5 sm:p-7 shadow-xl text-center space-y-2.5">
    {data.lines.map((line, idx) => {
      const hasQuestion = line.includes('?');
      if (!hasQuestion) {
        return (
          <div
            key={idx}
            className="text-2xl sm:text-3xl font-black tracking-wide text-sky-300 tabular-nums"
          >
            {line}
          </div>
        );
      }
      const [prefix, suffix] = line.split('?');
      return (
        <div
          key={idx}
          className="text-2xl sm:text-3xl font-black tracking-wide text-sky-300 tabular-nums flex items-center justify-center gap-2 flex-wrap pt-1"
        >
          <span>{prefix}</span>
          <UnknownBadge label="?" solvedValue={solvedValue} />
          {suffix && <span className="text-lg sm:text-xl text-slate-300">{suffix}</span>}
        </div>
      );
    })}
  </div>
);

const SystemExpressionDiagram: React.FC<{
  data: SystemExpressionPayload;
  solvedValue?: number;
}> = ({ data, solvedValue }) => (
  <div className="w-full max-w-md mx-auto rounded-2xl bg-slate-950/90 border border-indigo-400/45 p-5 sm:p-7 shadow-xl text-center space-y-4">
    <div className="space-y-1.5">
      {data.givens.map((eq, idx) => (
        <div
          key={idx}
          className="font-serif italic text-2xl sm:text-3xl font-bold tracking-wide text-slate-100 tabular-nums"
        >
          {eq}
        </div>
      ))}
    </div>
    <div className="pt-3 border-t border-slate-800/90 flex items-center justify-center gap-2.5 text-xl sm:text-2xl font-extrabold text-indigo-200 tabular-nums">
      <span className="font-serif italic">{data.targetExpr}</span>
      <UnknownBadge label="?" solvedValue={solvedValue} />
    </div>
  </div>
);

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================
interface MathPuzzlesPageProps {
  onBack: () => void;
}

export const MathPuzzlesPage: React.FC<MathPuzzlesPageProps> = ({ onBack }) => {
  const { tr, language } = useLanguage();
  const isVi = language === 'vi';

  const [difficulty, setDifficulty] = useState<MathPuzzleDifficulty>('easy');
  const [levelIdx, setLevelIdx] = useState<number>(0);

  const tierPuzzles = useMemo(
    () => MATH_PUZZLE_SPECS.filter((p) => p.tier === difficulty),
    [difficulty]
  );
  const puzzle = tierPuzzles[levelIdx % tierPuzzles.length] ?? MATH_PUZZLE_SPECS[0];

  const [status, setStatus] = useState<GameStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [wrongFeedback, setWrongFeedback] = useState<string | null>(null);
  const [isSoundOn, setIsSoundOn] = useState(true);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<MathPuzzleDifficulty | 'all'>('all');
  const [records, setRecords] = useState<MathPuzzleRecord[]>(() => loadStoredRecords());
  const [isNewRecord, setIsNewRecord] = useState(false);

  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const accumulatedRef = useRef<number>(0);

  const diffMeta = useMemo(
    () =>
      MATH_PUZZLE_DIFFICULTIES.find((d) => d.id === difficulty) ??
      MATH_PUZZLE_DIFFICULTIES[0],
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
    (targetDiff: MathPuzzleDifficulty, targetLevelIdx: number) => {
      stopTimer();
      accumulatedRef.current = 0;
      const list = MATH_PUZZLE_SPECS.filter((p) => p.tier === targetDiff);
      setDifficulty(targetDiff);
      setLevelIdx(targetLevelIdx % list.length);
      setStatus('idle');
      setElapsedMs(0);
      setAttempts(0);
      setHintsUsed(0);
      setShowHint(false);
      setTypedInput('');
      setWrongFeedback(null);
      setIsNewRecord(false);
    },
    [stopTimer]
  );

  const resetCurrentPuzzle = useCallback(() => {
    stopTimer();
    accumulatedRef.current = 0;
    setStatus('idle');
    setElapsedMs(0);
    setAttempts(0);
    setHintsUsed(0);
    setShowHint(false);
    setTypedInput('');
    setWrongFeedback(null);
    setIsNewRecord(false);
  }, [stopTimer]);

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

  const handleVictory = useCallback(
    (finalTimeMs: number, finalAttempts: number, finalHints: number) => {
      stopTimer();
      setElapsedMs(finalTimeMs);
      setStatus('completed');
      setWrongFeedback(null);

      const newEntry: MathPuzzleRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        difficulty,
        puzzleTitleVi: puzzle.titleVi,
        puzzleTitleEn: puzzle.titleEn,
        timeMs: finalTimeMs,
        attempts: finalAttempts,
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
          // Ignore storage quota errors
        }
        return updated;
      });
    },
    [difficulty, puzzle.titleVi, puzzle.titleEn, stopTimer]
  );

  const parseAnswerInput = (raw: string): number => {
    const cleaned = raw.trim().replace(/,/g, '.').replace(/\s+/g, '');
    if (!cleaned) return NaN;
    if (cleaned.includes('/')) {
      const parts = cleaned.split('/');
      if (parts.length !== 2) return NaN;
      const num = Number(parts[0]);
      const den = Number(parts[1]);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return NaN;
      return num / den;
    }
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : NaN;
  };

  const submitAnswer = useCallback(
    (candidate: number) => {
      if (status !== 'running' || !Number.isFinite(candidate)) return;
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);

      if (Math.abs(candidate - puzzle.answer) < 1e-6) {
        const totalMs =
          accumulatedRef.current + (performance.now() - startTimeRef.current);
        if (isSoundOn) playSpeakerChime('correct');
        handleVictory(totalMs, nextAttempts, hintsUsed);
      } else {
        if (isSoundOn) playSpeakerChime('incorrect');
        setWrongFeedback(
          isVi
            ? `Số ${candidate} chưa khớp quy luật. Hãy kiểm tra lại mối liên hệ giữa các ô!`
            : `${candidate} doesn't match the pattern yet. Try checking the relationship again!`
        );
      }
    },
    [status, attempts, puzzle.answer, hintsUsed, isSoundOn, isVi, handleVictory]
  );

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAnswerInput(typedInput);
    if (!Number.isFinite(parsed)) return;
    submitAnswer(parsed);
  };

  const revealHint = () => {
    if (status !== 'running') return;
    if (!showHint) {
      setShowHint(true);
      setHintsUsed((prev) => prev + 1);
      if (isSoundOn) playSpeakerChime('correct');
    }
  };

  // Keyboard shortcuts (1..4 quick pick choices while running & input not focused)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'running' || isHistoryModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < puzzle.choices.length) {
        e.preventDefault();
        submitAnswer(puzzle.choices[idx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, isHistoryModalOpen, puzzle.choices, submitAnswer]);

  const currentBestMs = useMemo(() => {
    const list = records.filter((r) => r.difficulty === difficulty);
    return list.length > 0 ? Math.min(...list.map((r) => r.timeMs)) : null;
  }, [records, difficulty]);

  const filteredRecords = useMemo(() => {
    const tiers =
      historyFilter === 'all'
        ? MATH_PUZZLE_DIFFICULTIES.map((d) => d.id)
        : [historyFilter];
    const out: Array<MathPuzzleRecord & { rank: number }> = [];
    for (const tid of tiers) {
      records
        .filter((r) => r.difficulty === tid)
        .sort((a, b) => a.timeMs - b.timeMs)
        .slice(0, TOP_RECORDS_PER_TIER)
        .forEach((rec, i) => out.push({ ...rec, rank: i + 1 }));
    }
    return out;
  }, [records, historyFilter]);

  const clearRecords = () => {
    setRecords([]);
    try {
      localStorage.removeItem(RECORDS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const renderVisualDiagram = (solved?: number) => {
    switch (puzzle.visual.kind) {
      case 'overlapping-squares':
        return <OverlappingSquaresDiagram data={puzzle.visual} solvedValue={solved} />;
      case 'dual-sets':
        return <DualSetsDiagram data={puzzle.visual} solvedValue={solved} />;
      case 'if-pattern':
        return <IfPatternTableDiagram data={puzzle.visual} solvedValue={solved} />;
      case 'spiral-grid':
      case 'matrix-rule':
        return <MatrixGridDiagram data={puzzle.visual} solvedValue={solved} />;
      case 'venn-chain':
        return <VennChainDiagram data={puzzle.visual} solvedValue={solved} />;
      case 'y-tree':
        return <YTreeDiagram data={puzzle.visual} solvedValue={solved} />;
      case 'tri-quad':
        return <TriQuadDiagram data={puzzle.visual} solvedValue={solved} />;
      case 'equation-box':
        return <EquationBoxDiagram data={puzzle.visual} solvedValue={solved} />;
      case 'system-expression':
        return <SystemExpressionDiagram data={puzzle.visual} solvedValue={solved} />;
    }
  };

  const kindLabel = useMemo(() => {
    const map: Record<MathPuzzleKind, { vi: string; en: string }> = {
      'overlapping-squares': { vi: 'Ô Vuông Giao Nhau', en: 'Overlapping Squares' },
      'dual-sets': { vi: 'Song Bảng Set 1–Set 2', en: 'Dual 3×3 Sets' },
      'if-pattern': { vi: 'Bảng Mật Mã IF', en: 'IF Cipher Table' },
      'spiral-grid': { vi: 'Lưới Vòng Xoắn 3×3', en: '3×3 Spiral Grid' },
      'matrix-rule': { vi: 'Ma Trận Quy Luật 3×3', en: '3×3 Pattern Matrix' },
      'venn-chain': { vi: 'Chuỗi Vòng Tròn Venn', en: 'Venn Circle Chain' },
      'y-tree': { vi: 'Sơ Đồ Nhánh Chữ Y', en: 'Y-Branch Trees' },
      'tri-quad': { vi: 'Tam Giác Chia 4 Phần', en: 'Partitioned Triangles' },
      'equation-box': { vi: 'Hệ Phương Trình Logic', en: 'Equation System' },
      'system-expression': { vi: 'Biểu Thức Tổng & Tích', en: 'Sum-Product Algebra' },
    };
    const entry = map[puzzle.visual.kind];
    return isVi ? entry.vi : entry.en;
  }, [puzzle.visual.kind, isVi]);

  return (
    <div className="w-full max-w-6xl mx-auto space-y-3 sm:space-y-4 animate-in fade-in duration-300">
      {/* Top Navigation Bar (Best with Trophy, Reset, Sound — no Guide/Start buttons) */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 pb-2.5 border-b border-slate-900 overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            stopTimer();
            onBack();
          }}
          className="flex items-center gap-1 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-[11px] sm:text-sm font-semibold text-slate-300 hover:text-white transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-400 shrink-0" />
          <span>{tr('Quay lại')}</span>
        </button>

        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsHistoryModalOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 hover:border-amber-400 text-amber-300 hover:text-white text-[11px] sm:text-sm font-bold transition-all cursor-pointer active:scale-95 shadow-xs whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-yellow-300 shrink-0" />
            <span>{tr('Kỷ lục', 'Best')}</span>
          </button>

          <button
            type="button"
            onClick={resetCurrentPuzzle}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/60 hover:border-indigo-300 text-indigo-200 hover:text-white text-[11px] sm:text-sm font-bold transition-all cursor-pointer active:scale-95 shadow-xs whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-300 shrink-0" />
            <span>{tr('Chơi lại', 'Reset')}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSoundOn((prev) => !prev)}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl border flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer active:scale-95 text-[11px] sm:text-xs whitespace-nowrap shrink-0 ${
              isSoundOn
                ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40 shadow-xs ring-1 ring-indigo-400/20'
                : 'bg-slate-950/70 text-slate-500 border-slate-800'
            }`}
          >
            {isSoundOn ? (
              <Volume2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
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
      <div className="rounded-3xl border border-indigo-500/35 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-indigo-950/25 p-3.5 sm:p-5 shadow-2xl relative overflow-hidden space-y-4">
        {/* Header & 5 Difficulty Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-400/40 shrink-0">
              <BrainCircuit className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <h2 className="font-extrabold text-white text-base sm:text-xl leading-snug tracking-tight">
                {tr('Math Puzzles — Đố Mẹo Toán Học', 'Math Puzzles — Logic Matrix')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                {isVi ? diffMeta.descVi : diffMeta.descEn}
              </p>
            </div>
          </div>

          {/* 5 Difficulty Segmented Selector */}
          <div className="flex flex-nowrap items-center justify-between sm:justify-start gap-0.5 sm:gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-700/80 w-full lg:w-auto overflow-x-auto">
            {MATH_PUZZLE_DIFFICULTIES.map((lvl) => {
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

        {/* Level Selector (#1..#5) & Timer/Best Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800">
            {tierPuzzles.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => loadLevel(difficulty, idx)}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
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
              <Timer className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              <span className="text-indigo-300 font-extrabold tabular-nums">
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
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/60 text-indigo-200 font-semibold transition-all cursor-pointer active:scale-95"
              >
                {status === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5 fill-indigo-300 text-indigo-300" />
                    <span>{tr('Tiếp tục', 'Resume')}</span>
                  </>
                ) : (
                  <Pause className="w-3.5 h-3.5 text-indigo-300" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Ready Gate (idle) OR Solved State (completed) OR Active Gameplay */}
        {status === 'idle' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-indigo-500/35 p-6 sm:p-10 text-center space-y-5 animate-in fade-in duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-indigo-500/15 border border-indigo-400/35 text-amber-300">
              <BrainCircuit className="w-11 h-11" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                {tr('Sẵn sàng giải đố?', 'Ready to Solve?')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `${diffMeta.labelVi} · ${kindLabel}: ${puzzle.titleVi}`
                  : `${diffMeta.labelEn} · ${kindLabel}: ${puzzle.titleEn}`}
              </p>
              <p className="text-xs text-slate-400">
                {tr(
                  'Bấm Bắt đầu để hiện câu hỏi và bắt đầu tính giờ.',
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
                className="mx-auto px-7 py-3 rounded-2xl bg-gradient-to-r from-indigo-500 via-violet-600 to-fuchsia-600 hover:from-indigo-400 hover:to-fuchsia-500 text-white font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30 active:scale-95 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white text-white shrink-0" />
                <span>{tr('Bắt đầu', 'Start')}</span>
              </button>
            </div>
          </div>
        ) : status === 'completed' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-emerald-500/40 p-5 sm:p-8 space-y-5 animate-in zoom-in-95 duration-200 max-w-3xl mx-auto">
            <div className="text-center space-y-3">
              <div className="inline-flex p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              {isNewRecord && (
                <div className="flex justify-center">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{tr('Kỷ lục nhanh nhất mới!', 'New Fastest Record!')}</span>
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                  {tr('Chính Xác Tuyệt Đối!', 'Spot-On Solution!')}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  {isVi ? puzzle.titleVi : puzzle.titleEn} ·{' '}
                  <span className="text-emerald-300 font-bold tabular-nums">
                    {formatDurationClock(elapsedMs)}
                  </span>
                </p>
              </div>
            </div>

            {/* Completed Visual Diagram Showing Solved Number */}
            {renderVisualDiagram(puzzle.answer)}

            {/* Formula Explanation */}
            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-1.5 text-left">
              <div className="text-xs font-bold text-amber-300">
                {tr('Giải thích quy luật:', 'Rule Explanation:')}
              </div>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                {isVi ? puzzle.explainVi : puzzle.explainEn}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetCurrentPuzzle}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs sm:text-sm cursor-pointer transition-all active:scale-95"
              >
                {tr('Làm lại câu này', 'Retry This Puzzle')}
              </button>
              <button
                type="button"
                onClick={() => loadLevel(difficulty, (levelIdx + 1) % tierPuzzles.length)}
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer transition-all active:scale-95 shadow-lg shadow-amber-500/20"
              >
                {tr('Câu Tiếp Theo →', 'Next Puzzle →')}
              </button>
            </div>
          </div>
        ) : (
          <div className="relative space-y-5">
            {/* Pause Curtain */}
            {status === 'paused' && (
              <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center space-y-4">
                <Pause className="w-10 h-10 text-indigo-300" />
                <div className="space-y-1">
                  <h3 className="text-lg font-extrabold text-white">
                    {tr('Đang tạm dừng', 'Paused')}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {tr('Đề bài được ẩn tạm thời khi đồng hồ dừng.', 'Puzzle hidden while timer is paused.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={togglePause}
                  className="px-6 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-sm cursor-pointer transition-all active:scale-95"
                >
                  {tr('Tiếp tục giải đố', 'Resume Puzzle')}
                </button>
              </div>
            )}

            {/* Puzzle Heading & Prompt */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-left">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-indigo-300">
                  {kindLabel} · #{(levelIdx % tierPuzzles.length) + 1}/{tierPuzzles.length}
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white">
                  {isVi ? puzzle.promptVi : puzzle.promptEn}
                </h3>
              </div>

              <button
                type="button"
                onClick={revealHint}
                className={`self-center sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                  showHint
                    ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                    : 'bg-slate-950/90 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>{tr('Gợi ý', 'Hint')}</span>
              </button>
            </div>

            {showHint && (
              <div className="max-w-2xl mx-auto rounded-xl bg-amber-500/10 border border-amber-400/35 px-4 py-2.5 text-xs sm:text-sm text-amber-200 text-center animate-in fade-in duration-150">
                {isVi ? puzzle.hintVi : puzzle.hintEn}
              </div>
            )}

            {/* Main Diagram */}
            {renderVisualDiagram(undefined)}

            {/* Wrong Answer Inline Feedback */}
            {wrongFeedback && (
              <div className="max-w-xl mx-auto flex items-center justify-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-2 text-xs text-rose-300 font-medium animate-in fade-in duration-150">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{wrongFeedback}</span>
              </div>
            )}

            {/* 4 Quick Answer Tiles (mirrors yellow boxes in Set 1/Set 2 image) + Direct Input */}
            <div className="max-w-xl mx-auto space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {puzzle.choices.map((choice, idx) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => submitAnswer(choice)}
                    className="group relative py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-lg sm:text-xl tabular-nums shadow-md shadow-amber-500/15 transition-all cursor-pointer active:scale-95"
                  >
                    <span className="absolute top-1 left-2 text-[10px] font-bold text-slate-800/70">
                      {idx + 1}
                    </span>
                    {choice}
                  </button>
                ))}
              </div>

              <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={typedInput}
                  onChange={(e) => setTypedInput(e.target.value)}
                  placeholder={tr('Hoặc nhập đáp án (ví dụ: 24, 0.5 hoặc 1/2) rồi bấm Gửi...', 'Or enter answer (e.g. 24, 0.5 or 1/2) and submit...')}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 focus:border-indigo-400 focus:outline-none text-sm text-white placeholder:text-slate-500 tabular-nums"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs sm:text-sm cursor-pointer transition-all active:scale-95 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{tr('Kiểm tra', 'Check')}</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Top 3 Best Records Modal */}
      {isHistoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setIsHistoryModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    {tr('Top 3 Kỷ Lục Math Puzzles', 'Math Puzzles Top 3 Records')}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {tr('Thành tích giải đố nhanh nhất theo từng cấp độ', 'Fastest puzzle solve times by difficulty')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-800/80 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setHistoryFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  historyFilter === 'all'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-950 text-slate-300 border border-slate-800'
                }`}
              >
                {tr('Tất cả', 'All')}
              </button>
              {MATH_PUZZLE_DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setHistoryFilter(d.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    historyFilter === d.id
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-950 text-slate-300 border border-slate-800'
                  }`}
                >
                  {isVi ? d.labelVi : d.labelEn}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-2">
              {filteredRecords.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">
                  {tr(
                    'Chưa có kỷ lục nào. Hãy giải một câu đố để ghi danh!',
                    'No records yet. Solve a puzzle to set your best time!'
                  )}
                </p>
              ) : (
                filteredRecords.map((rec) => {
                  const tierInfo = MATH_PUZZLE_DIFFICULTIES.find(
                    (d) => d.id === rec.difficulty
                  );
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          #{rec.rank} · {isVi ? rec.puzzleTitleVi : rec.puzzleTitleEn}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {tierInfo ? (isVi ? tierInfo.labelVi : tierInfo.labelEn) : rec.difficulty} ·{' '}
                          {rec.attempts} {tr('lần thử', 'tries')}
                        </div>
                      </div>
                      <div className="text-sm font-extrabold text-amber-300 tabular-nums shrink-0">
                        {formatDurationClock(rec.timeMs)}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {records.length > 0 && (
              <div className="px-5 py-3 border-t border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={clearRecords}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr('Xóa lịch sử', 'Clear Records')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
