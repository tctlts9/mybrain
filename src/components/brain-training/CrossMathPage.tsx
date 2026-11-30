/**
 * ============================================================================
 * FILE: CrossMathPage.tsx — TRANG LUYỆN TẬP CROSS MATH (BRAIN TRAINING)
 * ============================================================================
 * Công việc của file:
 * 1. Sinh và hiển thị bảng trò chơi Cross Math (Toán Ô Chữ đan xen ngang & dọc)
 *    với 5 cấp độ: Dễ, Trung bình, Khó, Chuyên gia, Siêu trí tuệ.
 * 2. Hỗ trợ kéo-thả (Drag & Drop) và chạm/chọn (Tap-to-Place / Swap) mượt mà
 *    trên cả máy tính và thiết bị di động.
 * 3. Kiểm tra hợp lệ toàn bộ phép tính theo toán học (hỗ trợ cả trường hợp nhiều
 *    cách đặt hợp lệ), có tùy chọn Kiểm tra tức thì, Gợi ý, Tạm dừng, Xóa ô, Ván mới.
 * 4. Bấm giờ chính xác (performance.now()) và lưu kỷ lục thời gian hoàn thành
 *    nhanh nhất cùng lịch sử hoàn thành theo từng cấp độ vào localStorage.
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
  CheckCircle2,
  Lightbulb,
  Pause,
  Play,
  BookOpen,
  Download,
  X,
  History,
  Eraser,
  PlusSquare,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useLanguage } from '../../context/Translations';
import { playSpeakerChime } from '../../utils/MentalMathVoice';
import { isVisualGuideButtonVisible } from '../../config/buttonVisibility';
import { downloadGuidePdf } from '../../utils/guidePdfDownload';
// ============================================================================
// CROSS MATH TYPES, DIFFICULTY LEVELS & PUZZLE GENERATOR (INLINED IN PAGE)
// ============================================================================
export type CrossMathDifficulty =
  | 'easy'
  | 'medium'
  | 'hard'
  | 'expert'
  | 'master';

export type CrossMathOperator = '+' | '−' | '×' | '÷';

export interface CrossMathCell {
  row: number;
  col: number;
  kind: 'number' | 'op' | 'equals';
  solutionValue?: number;
  isGiven?: boolean;
  opSymbol?: CrossMathOperator | '=';
}

export interface CrossMathEquation {
  id: string;
  direction: 'h' | 'v';
  cells: [
    { row: number; col: number },
    { row: number; col: number },
    { row: number; col: number }
  ];
  op: CrossMathOperator;
  opCoord: { row: number; col: number };
  eqCoord: { row: number; col: number };
}

export interface CrossMathTrayTile {
  id: string;
  value: number;
}

export interface CrossMathPuzzle {
  id: string;
  difficulty: CrossMathDifficulty;
  rows: number;
  cols: number;
  cells: Record<string, CrossMathCell>;
  equations: CrossMathEquation[];
  trayTiles: CrossMathTrayTile[];
  slotKeys: string[];
  totalSlots: number;
}

export interface CrossMathDifficultyMeta {
  id: CrossMathDifficulty;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  targetEquations: number;
  minVal: number;
  maxVal: number;
  ops: CrossMathOperator[];
  blankRatio: number;
  maxGridSpan: number;
}

export const CROSS_MATH_DIFFICULTIES: CrossMathDifficultyMeta[] = [
  {
    id: 'easy',
    labelVi: 'Dễ',
    labelEn: 'Easy',
    descVi: 'Phép +, − • Số nhỏ 1–20 • 4 phép tính liên kết',
    descEn: '+, − ops • Numbers 1–20 • 4 linked equations',
    targetEquations: 4,
    minVal: 1,
    maxVal: 20,
    ops: ['+', '−'],
    blankRatio: 0.56,
    maxGridSpan: 9,
  },
  {
    id: 'medium',
    labelVi: 'TB',
    labelEn: 'Medium',
    descVi: 'Đủ +, −, ×, ÷ • Số 2–45 • 6 phép tính liên kết',
    descEn: 'All +, −, ×, ÷ • Numbers 2–45 • 6 linked equations',
    targetEquations: 6,
    minVal: 2,
    maxVal: 45,
    ops: ['+', '−', '×', '÷'],
    blankRatio: 0.63,
    maxGridSpan: 9,
  },
  {
    id: 'hard',
    labelVi: 'Khó',
    labelEn: 'Hard',
    descVi: 'Đủ 4 phép tính • Số tới 99 • 9 phép tính đan xen',
    descEn: 'All 4 ops • Up to 99 • 9 interlocking equations',
    targetEquations: 9,
    minVal: 2,
    maxVal: 99,
    ops: ['+', '−', '×', '÷'],
    blankRatio: 0.68,
    maxGridSpan: 11,
  },
  {
    id: 'expert',
    labelVi: 'Chuyên gia',
    labelEn: 'Expert',
    descVi: 'Lưới nhiều nhánh • Số tới 140 • 12 phép tính thử thách',
    descEn: 'Multi-branch grid • Up to 140 • 12 challenging equations',
    targetEquations: 12,
    minVal: 2,
    maxVal: 140,
    ops: ['+', '−', '×', '÷'],
    blankRatio: 0.72,
    maxGridSpan: 11,
  },
  {
    id: 'master',
    labelVi: 'Siêu Trí tuệ',
    labelEn: 'Master',
    descVi: 'Lưới lớn phức tạp • Số tới 220 • 15 phép tính đỉnh cao',
    descEn: 'Complex dense grid • Up to 220 • 15 master equations',
    targetEquations: 15,
    minVal: 2,
    maxVal: 220,
    ops: ['+', '−', '×', '÷'],
    blankRatio: 0.75,
    maxGridSpan: 13,
  },
];

export const getCrossMathDifficultyMeta = (
  id: CrossMathDifficulty
): CrossMathDifficultyMeta =>
  CROSS_MATH_DIFFICULTIES.find((d) => d.id === id) ?? CROSS_MATH_DIFFICULTIES[0];

export const coordKey = (row: number, col: number): string => `${row},${col}`;

export const evalCrossMathOp = (
  a: number,
  op: CrossMathOperator,
  b: number
): number | null => {
  switch (op) {
    case '+':
      return a + b;
    case '−':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      if (b === 0 || a % b !== 0) return null;
      return a / b;
  }
};

const randInt = (min: number, max: number): number =>
  Math.floor(Math.random() * (max - min + 1)) + min;

const shuffleArr = <T,>(arr: T[]): T[] => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

interface InternalEquation {
  direction: 'h' | 'v';
  coords: [
    { r: number; c: number },
    { r: number; c: number },
    { r: number; c: number }
  ];
  opCoord: { r: number; c: number };
  eqCoord: { r: number; c: number };
  op: CrossMathOperator;
  values: [number, number, number];
}

const solveForOneMissing = (
  knownVals: [number | null, number | null, number | null],
  ops: CrossMathOperator[],
  minVal: number,
  maxVal: number
): { op: CrossMathOperator; values: [number, number, number] } | null => {
  const [v0, v1, v2] = knownVals;
  const knownCount = [v0, v1, v2].filter((v) => v !== null).length;

  // Case A: All 3 already known -> check if any allowed op satisfies equation
  if (knownCount === 3 && v0 !== null && v1 !== null && v2 !== null) {
    for (const op of shuffleArr(ops)) {
      if (evalCrossMathOp(v0, op, v1) === v2) {
        return { op, values: [v0, v1, v2] };
      }
    }
    return null;
  }

  // Case B: Exactly 2 known -> solve for the 3rd deterministically
  if (knownCount === 2) {
    for (const op of shuffleArr(ops)) {
      if (v0 !== null && v1 !== null && v2 === null) {
        const c = evalCrossMathOp(v0, op, v1);
        if (c !== null && c >= minVal && c <= maxVal) {
          return { op, values: [v0, v1, c] };
        }
      } else if (v0 !== null && v2 !== null && v1 === null) {
        let b: number | null = null;
        if (op === '+') b = v2 - v0;
        else if (op === '−') b = v0 - v2;
        else if (op === '×' && v0 !== 0 && v2 % v0 === 0) b = v2 / v0;
        else if (op === '÷' && v2 !== 0 && v0 % v2 === 0) b = v0 / v2;

        if (b !== null && b >= minVal && b <= maxVal) {
          if ((op === '×' || op === '÷') && (b < 2 || v0 < 2)) continue;
          return { op, values: [v0, b, v2] };
        }
      } else if (v1 !== null && v2 !== null && v0 === null) {
        let a: number | null = null;
        if (op === '+') a = v2 - v1;
        else if (op === '−') a = v2 + v1;
        else if (op === '×' && v1 !== 0 && v2 % v1 === 0) a = v2 / v1;
        else if (op === '÷') a = v2 * v1;

        if (a !== null && a >= minVal && a <= maxVal) {
          if ((op === '×' || op === '÷') && (v1 < 2 || v2 < 2)) continue;
          return { op, values: [a, v1, v2] };
        }
      }
    }
    return null;
  }

  // Case C: Exactly 1 known (most common anchor expansion) -> pick op & generate 2 numbers
  const shuffledOps = shuffleArr(ops);
  for (const op of shuffledOps) {
    for (let attempt = 0; attempt < 24; attempt++) {
      if (v0 !== null) {
        if (op === '+') {
          const maxB = maxVal - v0;
          if (maxB < minVal) break;
          const b = randInt(minVal, maxB);
          return { op, values: [v0, b, v0 + b] };
        }
        if (op === '−') {
          const maxB = v0 - minVal;
          if (maxB < minVal) break;
          const b = randInt(minVal, maxB);
          return { op, values: [v0, b, v0 - b] };
        }
        if (op === '×') {
          if (v0 < 2) break;
          const maxB = Math.floor(maxVal / v0);
          if (maxB < 2) break;
          const b = randInt(2, Math.min(maxB, 18));
          return { op, values: [v0, b, v0 * b] };
        }
        if (op === '÷') {
          if (v0 < 4) break;
          const divisors: number[] = [];
          const upper = Math.min(v0 - 1, Math.floor(v0 / 2));
          for (let d = 2; d <= upper; d++) {
            if (v0 % d === 0) {
              const q = v0 / d;
              if (q >= minVal && q <= maxVal && d >= minVal && d <= maxVal) {
                divisors.push(d);
              }
            }
          }
          if (divisors.length === 0) break;
          const b = divisors[randInt(0, divisors.length - 1)];
          return { op, values: [v0, b, v0 / b] };
        }
      } else if (v1 !== null) {
        if (op === '+') {
          const maxA = maxVal - v1;
          if (maxA < minVal) break;
          const a = randInt(minVal, maxA);
          return { op, values: [a, v1, a + v1] };
        }
        if (op === '−') {
          const maxC = maxVal - v1;
          if (maxC < minVal) break;
          const c = randInt(minVal, maxC);
          return { op, values: [c + v1, v1, c] };
        }
        if (op === '×') {
          if (v1 < 2) break;
          const maxA = Math.floor(maxVal / v1);
          if (maxA < 2) break;
          const a = randInt(2, Math.min(maxA, 18));
          return { op, values: [a, v1, a * v1] };
        }
        if (op === '÷') {
          if (v1 < 2) break;
          const maxQ = Math.floor(maxVal / v1);
          if (maxQ < 2) break;
          const q = randInt(2, Math.min(maxQ, 20));
          return { op, values: [q * v1, v1, q] };
        }
      } else if (v2 !== null) {
        if (op === '+') {
          if (v2 < minVal * 2) break;
          const a = randInt(minVal, v2 - minVal);
          return { op, values: [a, v2 - a, v2] };
        }
        if (op === '−') {
          const maxB = maxVal - v2;
          if (maxB < minVal) break;
          const b = randInt(minVal, maxB);
          return { op, values: [v2 + b, b, v2] };
        }
        if (op === '×') {
          if (v2 < 4) break;
          const factors: number[] = [];
          const upper = Math.floor(Math.sqrt(v2));
          for (let d = 2; d <= upper; d++) {
            if (v2 % d === 0) {
              const other = v2 / d;
              if (d >= minVal && d <= maxVal && other >= minVal && other <= maxVal) {
                factors.push(d);
              }
            }
          }
          if (factors.length === 0) break;
          const a = factors[randInt(0, factors.length - 1)];
          const b = v2 / a;
          return Math.random() < 0.5
            ? { op, values: [a, b, v2] }
            : { op, values: [b, a, v2] };
        }
        if (op === '÷') {
          if (v2 < 2) break;
          const maxB = Math.floor(maxVal / v2);
          if (maxB < 2) break;
          const b = randInt(2, Math.min(maxB, 18));
          return { op, values: [v2 * b, b, v2] };
        }
      }
    }
  }

  return null;
};

const generateInitialEquationValues = (
  ops: CrossMathOperator[],
  minVal: number,
  maxVal: number
): { op: CrossMathOperator; values: [number, number, number] } => {
  const seed = randInt(Math.max(minVal, 4), Math.min(maxVal, Math.max(12, Math.floor(maxVal * 0.6))));
  const solved = solveForOneMissing([seed, null, null], ops, minVal, maxVal);
  if (solved) return solved;
  const a = randInt(minVal, Math.max(minVal + 1, Math.floor(maxVal / 2)));
  const b = randInt(minVal, Math.max(minVal + 1, Math.floor(maxVal / 2)));
  return { op: '+', values: [a, b, a + b] };
};

export function generateCrossMathPuzzle(
  difficulty: CrossMathDifficulty
): CrossMathPuzzle {
  const meta = getCrossMathDifficultyMeta(difficulty);
  let bestEquations: InternalEquation[] = [];
  let bestNumberMap = new Map<string, number>();

  for (let run = 0; run < 28; run++) {
    const numberMap = new Map<string, number>();
    const hUsedNums = new Set<string>();
    const vUsedNums = new Set<string>();
    const occupiedOps = new Set<string>();
    const equations: InternalEquation[] = [];

    let minR = 0;
    let maxR = 0;
    let minC = 0;
    let maxC = 4;

    // Seed first equation horizontally at row 0, col 0..4
    const first = generateInitialEquationValues(meta.ops, meta.minVal, meta.maxVal);
    const firstEq: InternalEquation = {
      direction: 'h',
      coords: [
        { r: 0, c: 0 },
        { r: 0, c: 2 },
        { r: 0, c: 4 },
      ],
      opCoord: { r: 0, c: 1 },
      eqCoord: { r: 0, c: 3 },
      op: first.op,
      values: first.values,
    };
    equations.push(firstEq);
    firstEq.coords.forEach((pt, idx) => {
      const k = coordKey(pt.r, pt.c);
      numberMap.set(k, firstEq.values[idx]);
      hUsedNums.add(k);
    });
    occupiedOps.add(coordKey(0, 1));
    occupiedOps.add(coordKey(0, 3));

    const tryAttachEquation = (): boolean => {
      const anchorKeys = shuffleArr(Array.from(numberMap.keys()));

      for (const anchorKey of anchorKeys) {
        const [ar, ac] = anchorKey.split(',').map(Number);
        const anchorInH = hUsedNums.has(anchorKey);
        const anchorInV = vUsedNums.has(anchorKey);

        // Prefer perpendicular expansion
        const candidateDirs: ('h' | 'v')[] = [];
        if (!anchorInV) candidateDirs.push('v');
        if (!anchorInH) candidateDirs.push('h');
        if (candidateDirs.length === 0) continue;

        for (const dir of shuffleArr(candidateDirs)) {
          const anchorSlots = shuffleArr([0, 1, 2] as const);
          for (const slotIdx of anchorSlots) {
            const coords: [
              { r: number; c: number },
              { r: number; c: number },
              { r: number; c: number }
            ] =
              dir === 'h'
                ? [
                    { r: ar, c: ac - slotIdx * 2 },
                    { r: ar, c: ac + (1 - slotIdx) * 2 },
                    { r: ar, c: ac + (2 - slotIdx) * 2 },
                  ]
                : [
                    { r: ar - slotIdx * 2, c: ac },
                    { r: ar + (1 - slotIdx) * 2, c: ac },
                    { r: ar + (2 - slotIdx) * 2, c: ac },
                  ];

            const opCoord =
              dir === 'h'
                ? { r: coords[0].r, c: coords[0].c + 1 }
                : { r: coords[0].r + 1, c: coords[0].c };
            const eqCoord =
              dir === 'h'
                ? { r: coords[1].r, c: coords[1].c + 1 }
                : { r: coords[1].r + 1, c: coords[1].c };

            const nextMinR = Math.min(minR, coords[0].r, coords[2].r);
            const nextMaxR = Math.max(maxR, coords[0].r, coords[2].r);
            const nextMinC = Math.min(minC, coords[0].c, coords[2].c);
            const nextMaxC = Math.max(maxC, coords[0].c, coords[2].c);

            if (
              nextMaxR - nextMinR + 1 > meta.maxGridSpan ||
              nextMaxC - nextMinC + 1 > meta.maxGridSpan
            ) {
              continue;
            }

            const sameDirSet = dir === 'h' ? hUsedNums : vUsedNums;
            let conflict = false;

            if (
              occupiedOps.has(coordKey(opCoord.r, opCoord.c)) ||
              occupiedOps.has(coordKey(eqCoord.r, eqCoord.c))
            ) {
              conflict = true;
            }

            // Ensure no same-direction equation shares any number cell or chains directly off endpoints
            for (const pt of coords) {
              const k = coordKey(pt.r, pt.c);
              if (sameDirSet.has(k)) {
                conflict = true;
                break;
              }
            }
            if (!conflict) {
              const beforeKey =
                dir === 'h'
                  ? coordKey(coords[0].r, coords[0].c - 2)
                  : coordKey(coords[0].r - 2, coords[0].c);
              const afterKey =
                dir === 'h'
                  ? coordKey(coords[2].r, coords[2].c + 2)
                  : coordKey(coords[2].r + 2, coords[2].c);
              if (sameDirSet.has(beforeKey) || sameDirSet.has(afterKey)) {
                conflict = true;
              }
            }
            if (conflict) continue;

            const known: [number | null, number | null, number | null] = [
              numberMap.get(coordKey(coords[0].r, coords[0].c)) ?? null,
              numberMap.get(coordKey(coords[1].r, coords[1].c)) ?? null,
              numberMap.get(coordKey(coords[2].r, coords[2].c)) ?? null,
            ];

            // Favor × / ÷ slightly more on medium+ so puzzles feel diverse
            const preferredOps =
              meta.ops.length > 2 && Math.random() < 0.55
                ? (['×', '÷', '+', '−'] as CrossMathOperator[])
                : meta.ops;

            const solved = solveForOneMissing(
              known,
              preferredOps.filter((o) => meta.ops.includes(o)),
              meta.minVal,
              meta.maxVal
            );
            if (!solved) continue;

            const newEq: InternalEquation = {
              direction: dir,
              coords,
              opCoord,
              eqCoord,
              op: solved.op,
              values: solved.values,
            };

            equations.push(newEq);
            coords.forEach((pt, idx) => {
              const k = coordKey(pt.r, pt.c);
              numberMap.set(k, newEq.values[idx]);
              sameDirSet.add(k);
            });
            occupiedOps.add(coordKey(opCoord.r, opCoord.c));
            occupiedOps.add(coordKey(eqCoord.r, eqCoord.c));
            minR = nextMinR;
            maxR = nextMaxR;
            minC = nextMinC;
            maxC = nextMaxC;
            return true;
          }
        }
      }
      return false;
    };

    for (let step = 0; step < 60 && equations.length < meta.targetEquations; step++) {
      if (!tryAttachEquation()) break;
    }

    if (equations.length > bestEquations.length) {
      bestEquations = equations;
      bestNumberMap = numberMap;
    }
    if (equations.length >= meta.targetEquations) {
      break;
    }
  }

  // Normalize coordinates so bounding box starts at (0, 0)
  let minR = Infinity;
  let maxR = -Infinity;
  let minC = Infinity;
  let maxC = -Infinity;

  bestEquations.forEach((eq) => {
    eq.coords.forEach((pt) => {
      minR = Math.min(minR, pt.r);
      maxR = Math.max(maxR, pt.r);
      minC = Math.min(minC, pt.c);
      maxC = Math.max(maxC, pt.c);
    });
  });

  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  const cells: Record<string, CrossMathCell> = {};
  const normalizedEquations: CrossMathEquation[] = bestEquations.map((eq, idx) => {
    const nCoords = eq.coords.map((pt) => ({
      row: pt.r - minR,
      col: pt.c - minC,
    })) as [
      { row: number; col: number },
      { row: number; col: number },
      { row: number; col: number }
    ];
    const nOp = { row: eq.opCoord.r - minR, col: eq.opCoord.c - minC };
    const nEq = { row: eq.eqCoord.r - minR, col: eq.eqCoord.c - minC };

    nCoords.forEach((pt, vIdx) => {
      const k = coordKey(pt.row, pt.col);
      if (!cells[k]) {
        cells[k] = {
          row: pt.row,
          col: pt.col,
          kind: 'number',
          solutionValue: eq.values[vIdx],
          isGiven: true,
        };
      }
    });
    cells[coordKey(nOp.row, nOp.col)] = {
      row: nOp.row,
      col: nOp.col,
      kind: 'op',
      opSymbol: eq.op,
    };
    cells[coordKey(nEq.row, nEq.col)] = {
      row: nEq.row,
      col: nEq.col,
      kind: 'equals',
      opSymbol: '=',
    };

    return {
      id: `eq-${idx}`,
      direction: eq.direction,
      cells: nCoords,
      op: eq.op,
      opCoord: nOp,
      eqCoord: nEq,
    };
  });

  // Choose which number cells become blank slots vs given clues
  const numberKeys = Object.keys(cells).filter((k) => cells[k].kind === 'number');
  const targetBlanks = Math.max(
    normalizedEquations.length,
    Math.min(numberKeys.length - 2, Math.round(numberKeys.length * meta.blankRatio))
  );

  // Step 1: Ensure each equation gets at least 1 blank slot when possible
  const selectedSlots = new Set<string>();
  for (const eq of shuffleArr(normalizedEquations)) {
    const eqKeys = eq.cells.map((pt) => coordKey(pt.row, pt.col));
    const alreadyBlank = eqKeys.some((k) => selectedSlots.has(k));
    if (!alreadyBlank) {
      // Prefer blanking result C or operand A/B randomly
      const pick = eqKeys[randInt(0, eqKeys.length - 1)];
      selectedSlots.add(pick);
    }
  }

  // Step 2: Fill up to targetBlanks while trying not to leave completely empty equations early
  const remainingCandidates = shuffleArr(
    numberKeys.filter((k) => !selectedSlots.has(k))
  );

  // First pass: prefer cells in equations that currently have <= 1 blank
  for (const k of remainingCandidates) {
    if (selectedSlots.size >= targetBlanks) break;
    const eqsContaining = normalizedEquations.filter((eq) =>
      eq.cells.some((pt) => coordKey(pt.row, pt.col) === k)
    );
    const wouldMakeAllBlank = eqsContaining.some((eq) =>
      eq.cells.every((pt) => {
        const ck = coordKey(pt.row, pt.col);
        return ck === k || selectedSlots.has(ck);
      })
    );
    if (!wouldMakeAllBlank) {
      selectedSlots.add(k);
    }
  }

  // Second pass: allow remaining slots up to targetBlanks if needed for higher densities
  for (const k of remainingCandidates) {
    if (selectedSlots.size >= targetBlanks) break;
    if (!selectedSlots.has(k)) {
      selectedSlots.add(k);
    }
  }

  // Safety: ensure at least 2 given numbers remain on the board
  while (numberKeys.length - selectedSlots.size < 2 && selectedSlots.size > 1) {
    const arr = Array.from(selectedSlots);
    selectedSlots.delete(arr[arr.length - 1]);
  }

  const slotKeys: string[] = [];
  const trayTiles: CrossMathTrayTile[] = [];

  // Order slotKeys top-to-bottom, left-to-right
  const sortedNumberKeys = [...numberKeys].sort((a, b) => {
    const [ar, ac] = a.split(',').map(Number);
    const [br, bc] = b.split(',').map(Number);
    return ar !== br ? ar - br : ac - bc;
  });

  sortedNumberKeys.forEach((k) => {
    if (selectedSlots.has(k)) {
      cells[k].isGiven = false;
      slotKeys.push(k);
      trayTiles.push({
        id: `tile-${k}-${Math.random().toString(36).slice(2, 7)}`,
        value: cells[k].solutionValue ?? 0,
      });
    } else {
      cells[k].isGiven = true;
    }
  });

  void bestNumberMap;

  return {
    id: `crossmath-${difficulty}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    difficulty,
    rows,
    cols,
    cells,
    equations: normalizedEquations,
    trayTiles: shuffleArr(trayTiles),
    slotKeys,
    totalSlots: slotKeys.length,
  };
}

interface CrossMathPageProps {
  onBack: () => void;
}

interface CrossMathHistoryEntry {
  id: string;
  difficulty: CrossMathDifficulty;
  elapsedMs: number;
  hintsUsed: number;
  mistakes: number;
  completedAt: string;
  isRecord: boolean;
}

interface CrossMathStorageData {
  bestByDifficulty: Partial<Record<CrossMathDifficulty, number>>;
  history: CrossMathHistoryEntry[];
}

const STORAGE_KEY = 'cross_math_records_v1';

const TOP_RECORDS_PER_LEVEL = 3;

const trimTop3PerDifficulty = (
  entries: CrossMathHistoryEntry[]
): CrossMathHistoryEntry[] => {
  const result: CrossMathHistoryEntry[] = [];
  for (const lvl of CROSS_MATH_DIFFICULTIES) {
    const levelEntries = entries
      .filter((item) => item.difficulty === lvl.id)
      .sort((a, b) => a.elapsedMs - b.elapsedMs)
      .slice(0, TOP_RECORDS_PER_LEVEL)
      .map((item, idx) => ({
        ...item,
        isRecord: idx === 0,
      }));
    result.push(...levelEntries);
  }
  return result;
};

const loadStorageData = (): CrossMathStorageData => {
  if (typeof window === 'undefined') {
    return { bestByDifficulty: {}, history: [] };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestByDifficulty: {}, history: [] };
    const parsed = JSON.parse(raw) as Partial<CrossMathStorageData>;
    const rawHistory = Array.isArray(parsed.history) ? parsed.history : [];
    return {
      bestByDifficulty: parsed.bestByDifficulty ?? {},
      history: trimTop3PerDifficulty(rawHistory),
    };
  } catch {
    return { bestByDifficulty: {}, history: [] };
  }
};

const saveStorageData = (data: CrossMathStorageData): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
};

const formatDurationClock = (ms: number): string => {
  const safeMs = Math.max(0, ms);
  const totalSec = Math.floor(safeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const centis = Math.floor((safeMs % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
};

const formatShortDate = (iso: string, isVi: boolean): string => {
  try {
    const d = new Date(iso);
    return d.toLocaleString(isVi ? 'vi-VN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return iso;
  }
};

export const CrossMathPage: React.FC<CrossMathPageProps> = ({ onBack }) => {
  const { language, tr } = useLanguage();
  const isVi = language === 'vi';

  const [difficulty, setDifficulty] = useState<CrossMathDifficulty>('medium');
  const [puzzle, setPuzzle] = useState<CrossMathPuzzle>(() =>
    generateCrossMathPuzzle('medium')
  );
  const [boardState, setBoardState] = useState<{
    placements: Record<string, CrossMathTrayTile>;
    order: string[];
  }>({ placements: {}, order: [] });
  const placements = boardState.placements;
  const [selectedTrayTileId, setSelectedTrayTileId] = useState<string | null>(null);
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);
  const [dragOverSlotKey, setDragOverSlotKey] = useState<string | null>(null);
  const [dragPayload, setDragPayload] = useState<{
    source: 'tray' | 'slot';
    tileId: string;
    fromSlotKey?: string;
  } | null>(null);
  const [touchGhost, setTouchGhost] = useState<{
    source: 'tray' | 'slot';
    tileId: string;
    value: number;
    fromSlotKey?: string;
    x: number;
    y: number;
  } | null>(null);
  const touchStartRef = useRef<{
    source: 'tray' | 'slot';
    tileId: string;
    value: number;
    fromSlotKey?: string;
    startX: number;
    startY: number;
    dragging: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'completed'>(
    'idle'
  );
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [mistakes, setMistakes] = useState<number>(0);
  const [instantCheck, setInstantCheck] = useState<boolean>(true);
  const [isSoundOn, setIsSoundOn] = useState<boolean>(true);
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);

  const [isGuideModalOpen, setIsGuideModalOpen] = useState<boolean>(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [historyFilter, setHistoryFilter] = useState<CrossMathDifficulty | 'all'>('all');

  const [storageData, setStorageData] = useState<CrossMathStorageData>(() =>
    loadStorageData()
  );

  const accumulatedMsRef = useRef<number>(0);
  const segmentStartRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const countedWrongEqsRef = useRef<Set<string>>(new Set());

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimerSegment = useCallback(() => {
    stopTimer();
    segmentStartRef.current = performance.now();
    timerRef.current = window.setInterval(() => {
      if (segmentStartRef.current !== null) {
        setElapsedMs(
          accumulatedMsRef.current + (performance.now() - segmentStartRef.current)
        );
      }
    }, 50);
  }, [stopTimer]);

  const ensureRunning = useCallback(() => {
    if (status === 'idle') {
      setStatus('running');
      startTimerSegment();
    } else if (status === 'paused') {
      setStatus('running');
      startTimerSegment();
    }
  }, [startTimerSegment, status]);

  useEffect(() => {
    return () => {
      stopTimer();
    };
  }, [stopTimer]);

  const startNewGame = useCallback(
    (targetDiff: CrossMathDifficulty = difficulty) => {
      stopTimer();
      accumulatedMsRef.current = 0;
      segmentStartRef.current = null;
      countedWrongEqsRef.current.clear();
      setDifficulty(targetDiff);
      setPuzzle(generateCrossMathPuzzle(targetDiff));
      setBoardState({ placements: {}, order: [] });
      setSelectedTrayTileId(null);
      setSelectedSlotKey(null);
      setDragOverSlotKey(null);
      setDragPayload(null);
      setStatus('idle');
      setElapsedMs(0);
      setHintsUsed(0);
      setMistakes(0);
      setIsNewRecord(false);
    },
    [difficulty, stopTimer]
  );

  // Recall the most recently placed number back to the tray one step at a time (LIFO)
  const recallLastPlacedTile = useCallback(() => {
    if (status === 'completed' || status === 'paused') return;
    setBoardState((prev) => {
      const nextOrder = prev.order.filter((k) => Boolean(prev.placements[k]));
      const lastKey =
        nextOrder[nextOrder.length - 1] ?? Object.keys(prev.placements).pop();
      if (!lastKey || !prev.placements[lastKey]) return prev;

      const nextPlacements = { ...prev.placements };
      delete nextPlacements[lastKey];
      return {
        placements: nextPlacements,
        order: nextOrder.filter((k) => k !== lastKey),
      };
    });
    setSelectedSlotKey(null);
  }, [status]);

  const togglePause = useCallback(() => {
    if (status === 'running') {
      if (segmentStartRef.current !== null) {
        accumulatedMsRef.current += performance.now() - segmentStartRef.current;
        segmentStartRef.current = null;
      }
      stopTimer();
      setElapsedMs(accumulatedMsRef.current);
      setStatus('paused');
    } else if (status === 'paused') {
      setStatus('running');
      startTimerSegment();
    }
  }, [startTimerSegment, status, stopTimer]);

  // Remaining unplaced tiles in tray (preserve original tray order)
  const placedTileIds = useMemo(() => {
    const ids = new Set<string>();
    Object.values(placements).forEach((t) => ids.add(t.id));
    return ids;
  }, [placements]);

  const availableTrayTiles = useMemo(
    () => puzzle.trayTiles.filter((t) => !placedTileIds.has(t.id)),
    [puzzle.trayTiles, placedTileIds]
  );

  // Evaluate every equation given current placements
  const equationEvaluations = useMemo(() => {
    const map: Record<string, 'incomplete' | 'valid' | 'invalid'> = {};
    const slotInvalid = new Set<string>();
    const slotValid = new Set<string>();

    puzzle.equations.forEach((eq) => {
      const vals = eq.cells.map((pt) => {
        const k = coordKey(pt.row, pt.col);
        const cell = puzzle.cells[k];
        if (!cell || cell.kind !== 'number') return null;
        if (cell.isGiven) return cell.solutionValue ?? null;
        return placements[k]?.value ?? null;
      });

      if (vals[0] === null || vals[1] === null || vals[2] === null) {
        map[eq.id] = 'incomplete';
        return;
      }

      const res = evalCrossMathOp(vals[0], eq.op, vals[1]);
      if (res !== null && res === vals[2]) {
        map[eq.id] = 'valid';
        eq.cells.forEach((pt) => slotValid.add(coordKey(pt.row, pt.col)));
      } else {
        map[eq.id] = 'invalid';
        eq.cells.forEach((pt) => slotInvalid.add(coordKey(pt.row, pt.col)));
      }
    });

    return { map, slotInvalid, slotValid };
  }, [placements, puzzle]);

  const validEqCount = useMemo(
    () =>
      Object.values(equationEvaluations.map).filter((state) => state === 'valid')
        .length,
    [equationEvaluations.map]
  );

  const placedCount = Object.keys(placements).length;

  // Check completion whenever placements change
  useEffect(() => {
    if (status === 'completed') return;
    if (puzzle.totalSlots === 0) return;

    // Track new mistakes if instantCheck is enabled
    let newlyWrongCount = 0;
    Object.entries(equationEvaluations.map).forEach(([eqId, state]) => {
      if (state === 'invalid') {
        if (!countedWrongEqsRef.current.has(eqId)) {
          countedWrongEqsRef.current.add(eqId);
          newlyWrongCount++;
        }
      } else {
        countedWrongEqsRef.current.delete(eqId);
      }
    });

    if (newlyWrongCount > 0) {
      setMistakes((prev) => prev + newlyWrongCount);
      if (isSoundOn && instantCheck) {
        playSpeakerChime('incorrect');
      }
    }

    const allFilled = placedCount === puzzle.totalSlots;
    const allValid =
      puzzle.equations.length > 0 && validEqCount === puzzle.equations.length;

    if (allFilled && allValid) {
      const finalMs =
        accumulatedMsRef.current +
        (segmentStartRef.current !== null
          ? performance.now() - segmentStartRef.current
          : 0);
      accumulatedMsRef.current = finalMs;
      segmentStartRef.current = null;
      stopTimer();
      setElapsedMs(finalMs);
      setStatus('completed');
      setSelectedTrayTileId(null);
      setSelectedSlotKey(null);

      if (isSoundOn) {
        playSpeakerChime('correct');
      }

      setStorageData((prev) => {
        const prevBest = prev.bestByDifficulty[difficulty];
        const beatRecord = prevBest === undefined || finalMs < prevBest;
        setIsNewRecord(beatRecord);

        const nextBestMap = {
          ...prev.bestByDifficulty,
          [difficulty]: beatRecord ? finalMs : prevBest,
        };
        const entry: CrossMathHistoryEntry = {
          id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          difficulty,
          elapsedMs: finalMs,
          hintsUsed,
          mistakes: mistakes + newlyWrongCount,
          completedAt: new Date().toISOString(),
          isRecord: beatRecord,
        };
        const nextHistory = trimTop3PerDifficulty([entry, ...prev.history]);
        const nextData: CrossMathStorageData = {
          bestByDifficulty: nextBestMap,
          history: nextHistory,
        };
        saveStorageData(nextData);
        return nextData;
      });
    }
  }, [
    difficulty,
    equationEvaluations.map,
    hintsUsed,
    instantCheck,
    isSoundOn,
    mistakes,
    placedCount,
    puzzle.equations.length,
    puzzle.totalSlots,
    status,
    stopTimer,
    validEqCount,
  ]);

  // Place a tray tile into a target slot (swapping if occupied)
  const placeTrayTileIntoSlot = useCallback(
    (tileId: string, targetSlotKey: string) => {
      if (status === 'completed') return;
      const tile = puzzle.trayTiles.find((t) => t.id === tileId);
      if (!tile) return;

      ensureRunning();
      setBoardState((prev) => {
        const nextPlacements = { ...prev.placements };
        const removedKeys = new Set<string>();
        // Remove tile if it happened to be in another slot
        Object.keys(nextPlacements).forEach((k) => {
          if (nextPlacements[k].id === tileId) {
            delete nextPlacements[k];
            removedKeys.add(k);
          }
        });
        nextPlacements[targetSlotKey] = tile;
        const nextOrder = prev.order.filter(
          (k) => k !== targetSlotKey && !removedKeys.has(k)
        );
        nextOrder.push(targetSlotKey);
        return { placements: nextPlacements, order: nextOrder };
      });
      if (isSoundOn) playSpeakerChime('correct');
      setSelectedTrayTileId(null);
      setSelectedSlotKey(null);
    },
    [ensureRunning, isSoundOn, puzzle.trayTiles, status]
  );

  // Move or swap tile between two slots
  const moveSlotTile = useCallback(
    (fromSlotKey: string, toSlotKey: string) => {
      if (status === 'completed' || fromSlotKey === toSlotKey) return;
      ensureRunning();
      setBoardState((prev) => {
        const fromTile = prev.placements[fromSlotKey];
        if (!fromTile) return prev;
        const toTile = prev.placements[toSlotKey];
        const nextPlacements = { ...prev.placements };
        nextPlacements[toSlotKey] = fromTile;
        const nextOrder = prev.order.filter(
          (k) => k !== fromSlotKey && k !== toSlotKey
        );
        if (toTile) {
          nextPlacements[fromSlotKey] = toTile;
          nextOrder.push(fromSlotKey, toSlotKey);
        } else {
          delete nextPlacements[fromSlotKey];
          nextOrder.push(toSlotKey);
        }
        return { placements: nextPlacements, order: nextOrder };
      });
      if (isSoundOn) playSpeakerChime('correct');
      setSelectedTrayTileId(null);
      setSelectedSlotKey(null);
    },
    [ensureRunning, isSoundOn, status]
  );

  // Return tile from a slot back to the tray
  const removeTileFromSlot = useCallback(
    (slotKey: string) => {
      if (status === 'completed') return;
      setBoardState((prev) => {
        if (!prev.placements[slotKey]) return prev;
        const nextPlacements = { ...prev.placements };
        delete nextPlacements[slotKey];
        return {
          placements: nextPlacements,
          order: prev.order.filter((k) => k !== slotKey),
        };
      });
      setSelectedSlotKey(null);
    },
    [status]
  );

  const handleSlotClick = (slotKey: string) => {
    if (status === 'completed' || status === 'paused') return;

    // 1. If a tray tile is currently selected -> place it here (swapping if occupied)
    if (selectedTrayTileId) {
      placeTrayTileIntoSlot(selectedTrayTileId, slotKey);
      return;
    }

    // 2. If another slot is currently selected -> move/swap with it
    if (selectedSlotKey) {
      if (selectedSlotKey === slotKey) {
        // Clicking the same selected slot twice returns its tile if occupied, else deselects
        if (placements[slotKey]) {
          removeTileFromSlot(slotKey);
        } else {
          setSelectedSlotKey(null);
        }
        return;
      }
      if (placements[selectedSlotKey]) {
        moveSlotTile(selectedSlotKey, slotKey);
        return;
      }
    }

    // 3. Nothing selected yet:
    //    - If clicking an already-filled slot -> return its tile directly back to tray!
    //    - If clicking an empty slot -> select this slot so user can tap a tray tile next.
    if (placements[slotKey]) {
      removeTileFromSlot(slotKey);
    } else {
      setSelectedSlotKey(slotKey);
    }
  };

  const handleTrayTileClick = (tileId: string) => {
    if (status === 'completed' || status === 'paused') return;

    if (selectedSlotKey) {
      placeTrayTileIntoSlot(tileId, selectedSlotKey);
      return;
    }

    setSelectedTrayTileId((prev) => (prev === tileId ? null : tileId));
  };

  const handleHint = () => {
    if (status === 'completed' || status === 'paused') return;
    ensureRunning();

    // Find an empty slot first, or a slot whose current value differs from solutionValue
    const targetKey =
      puzzle.slotKeys.find((k) => !placements[k]) ??
      puzzle.slotKeys.find(
        (k) => placements[k]?.value !== puzzle.cells[k]?.solutionValue
      );

    if (!targetKey) return;
    const neededVal = puzzle.cells[targetKey]?.solutionValue;
    if (neededVal === undefined) return;

    // Prefer picking matching tile from available tray first, then from misplaced slot
    const matchingFromTray = availableTrayTiles.find((t) => t.value === neededVal);
    let chosenTile = matchingFromTray;
    if (!chosenTile) {
      const donorSlot = puzzle.slotKeys.find(
        (k) =>
          k !== targetKey &&
          placements[k]?.value === neededVal &&
          placements[k]?.value !== puzzle.cells[k]?.solutionValue
      );
      if (donorSlot) {
        chosenTile = placements[donorSlot];
      } else {
        const anyMatching = puzzle.trayTiles.find(
          (t) =>
            t.value === neededVal &&
            Object.entries(placements).every(
              ([sk, pt]) =>
                pt.id !== t.id || pt.value !== puzzle.cells[sk]?.solutionValue
            )
        );
        chosenTile = anyMatching ?? puzzle.trayTiles.find((t) => t.value === neededVal);
      }
    }
    if (!chosenTile) return;

    setHintsUsed((prev) => prev + 1);
    placeTrayTileIntoSlot(chosenTile.id, targetKey);
  };

  // Keyboard convenience: Backspace/Delete removes selected slot, Escape clears selections
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedTrayTileId(null);
        setSelectedSlotKey(null);
        setIsGuideModalOpen(false);
        setIsHistoryModalOpen(false);
      } else if (
        (e.key === 'Backspace' || e.key === 'Delete') &&
        selectedSlotKey &&
        placements[selectedSlotKey]
      ) {
        removeTileFromSlot(selectedSlotKey);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [placements, removeTileFromSlot, selectedSlotKey]);

  // Smooth touch pointer drag-and-drop for Mobile / Tablet
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const pending = touchStartRef.current;
      if (!pending) return;
      const dx = e.clientX - pending.startX;
      const dy = e.clientY - pending.startY;
      if (!pending.dragging && Math.hypot(dx, dy) > 8) {
        pending.dragging = true;
      }
      if (!pending.dragging) return;

      setTouchGhost({
        source: pending.source,
        tileId: pending.tileId,
        value: pending.value,
        fromSlotKey: pending.fromSlotKey,
        x: e.clientX,
        y: e.clientY,
      });

      const els = document.elementsFromPoint(e.clientX, e.clientY);
      const slotEl = els.find((el) => el.hasAttribute('data-slot-key'));
      const hoveredKey = slotEl?.getAttribute('data-slot-key') ?? null;
      setDragOverSlotKey(hoveredKey);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const pending = touchStartRef.current;
      if (!pending) return;
      touchStartRef.current = null;

      if (!pending.dragging) {
        setTouchGhost(null);
        setDragOverSlotKey(null);
        return;
      }

      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);

      const els = document.elementsFromPoint(e.clientX, e.clientY);
      const slotEl = els.find((el) => el.hasAttribute('data-slot-key'));
      const targetSlotKey = slotEl?.getAttribute('data-slot-key');
      const trayEl = els.find((el) => el.hasAttribute('data-tray-drop'));

      if (targetSlotKey) {
        if (pending.source === 'tray') {
          placeTrayTileIntoSlot(pending.tileId, targetSlotKey);
        } else if (pending.source === 'slot' && pending.fromSlotKey) {
          moveSlotTile(pending.fromSlotKey, targetSlotKey);
        }
      } else if (trayEl && pending.source === 'slot' && pending.fromSlotKey) {
        removeTileFromSlot(pending.fromSlotKey);
      }

      setTouchGhost(null);
      setDragOverSlotKey(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [moveSlotTile, placeTrayTileIntoSlot, removeTileFromSlot]);

  const startTouchDrag = (
    e: React.PointerEvent,
    payload: {
      source: 'tray' | 'slot';
      tileId: string;
      value: number;
      fromSlotKey?: string;
    }
  ) => {
    if (e.pointerType === 'mouse') return;
    if (status === 'completed' || status === 'paused') return;
    touchStartRef.current = {
      ...payload,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
    };
  };

  const diffMeta = getCrossMathDifficultyMeta(difficulty);
  const currentBestMs = storageData.bestByDifficulty[difficulty] ?? null;

  // Compute responsive tile sizing classes based on grid column count
  const cellTextClass =
    puzzle.cols <= 7
      ? 'text-base sm:text-xl md:text-2xl'
      : puzzle.cols <= 9
      ? 'text-sm sm:text-lg md:text-xl'
      : puzzle.cols <= 11
      ? 'text-xs sm:text-base md:text-lg'
      : 'text-[11px] sm:text-sm md:text-base';

  const maxBoardWidthPx =
    puzzle.cols <= 7
      ? 420
      : puzzle.cols <= 9
      ? 510
      : puzzle.cols <= 11
      ? 600
      : 700;

  const filteredHistory = useMemo(() => {
    const levelsToShow =
      historyFilter === 'all'
        ? CROSS_MATH_DIFFICULTIES.map((lvl) => lvl.id)
        : [historyFilter];

    const ranked: Array<CrossMathHistoryEntry & { levelRank: number }> = [];
    for (const lvlId of levelsToShow) {
      const top3 = storageData.history
        .filter((item) => item.difficulty === lvlId)
        .sort((a, b) => a.elapsedMs - b.elapsedMs)
        .slice(0, TOP_RECORDS_PER_LEVEL);

      top3.forEach((item, idx) => {
        ranked.push({
          ...item,
          levelRank: idx + 1,
        });
      });
    }
    return ranked;
  }, [historyFilter, storageData.history]);

  const clearHistory = () => {
    const empty: CrossMathStorageData = { bestByDifficulty: {}, history: [] };
    setStorageData(empty);
    saveStorageData(empty);
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-3 sm:space-y-4 animate-in fade-in duration-300">
      {/* Top Navigation Bar */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 pb-2.5 border-b border-slate-900 overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            stopTimer();
            onBack();
          }}
          className="flex items-center gap-1 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/40 text-[11px] sm:text-sm font-semibold text-slate-300 hover:text-white transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
          <span>{tr('Quay lại')}</span>
        </button>

        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
          {isVisualGuideButtonVisible('CrossMathPage') && (
            <>
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(true)}
                className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 hover:border-cyan-400 text-cyan-300 hover:text-white text-[11px] sm:text-sm font-bold transition-all cursor-pointer active:scale-95 shadow-xs whitespace-nowrap shrink-0"
                title={tr('Xem hướng dẫn Cross Math', 'View Cross Math Guide')}
              >
                <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 shrink-0" />
                <span>{tr('Hướng dẫn')}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadGuidePdf('Guide.pdf')}
                className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500/15 to-blue-500/15 hover:from-cyan-500/25 hover:to-blue-500/25 border border-cyan-500/35 hover:border-cyan-400 text-cyan-300 hover:text-white text-[11px] sm:text-sm font-bold transition-all cursor-pointer active:scale-95 shadow-xs whitespace-nowrap shrink-0"
                title={tr('Tải hướng dẫn định dạng PDF')}
              >
                <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 shrink-0" />
                <span>{tr('Download PDF')}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setIsHistoryModalOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 hover:border-amber-400 text-amber-300 hover:text-white text-[11px] sm:text-sm font-bold transition-all cursor-pointer active:scale-95 shadow-xs whitespace-nowrap shrink-0"
          >
            <History className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
            <span>{tr('Kỷ lục', 'Best')}</span>
          </button>

          <button
            type="button"
            disabled={status === 'running'}
            onClick={() => {
              if (status === 'completed') {
                stopTimer();
                accumulatedMsRef.current = 0;
                segmentStartRef.current = null;
                countedWrongEqsRef.current.clear();
                setPuzzle(generateCrossMathPuzzle(difficulty));
                setBoardState({ placements: {}, order: [] });
                setSelectedTrayTileId(null);
                setSelectedSlotKey(null);
                setDragOverSlotKey(null);
                setDragPayload(null);
                setElapsedMs(0);
                setHintsUsed(0);
                setMistakes(0);
                setIsNewRecord(false);
                setStatus('running');
                startTimerSegment();
              } else {
                ensureRunning();
              }
              if (isSoundOn) playSpeakerChime('correct');
            }}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-violet-500 via-purple-600 to-fuchsia-600 hover:from-violet-400 hover:to-fuchsia-500 text-white text-[11px] sm:text-sm font-bold transition-all cursor-pointer active:scale-95 shadow-md shadow-violet-500/25 disabled:opacity-55 disabled:cursor-default whitespace-nowrap shrink-0"
          >
            <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-white text-white shrink-0" />
            <span>{tr('Bắt đầu', 'Start')}</span>
          </button>

          <button
            type="button"
            onClick={() => startNewGame(difficulty)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 hover:border-cyan-300 text-cyan-200 hover:text-white text-[11px] sm:text-sm font-bold transition-all cursor-pointer active:scale-95 shadow-xs whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-300 shrink-0" />
            <span>{tr('Ván mới', 'New Puzzle')}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSoundOn((prev) => !prev)}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl border flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer active:scale-95 text-[11px] sm:text-xs whitespace-nowrap shrink-0 ${
              isSoundOn
                ? 'bg-sky-500/15 text-sky-300 border-sky-500/40 shadow-xs ring-1 ring-sky-400/20'
                : 'bg-slate-950/70 text-slate-500 border-slate-800'
            }`}
          >
            {isSoundOn ? (
              <Volume2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span className="font-semibold">
              {isSoundOn ? tr('Bật', 'On') : tr('Tắt', 'Off')}
            </span>
          </button>
        </div>
      </div>

      {/* Main Cross Math Arena Card */}
      <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-emerald-950/25 p-3.5 sm:p-5 shadow-2xl relative overflow-hidden space-y-3.5">
        {/* Header & Difficulty Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 shrink-0">
              <PlusSquare className="w-5 h-5 text-emerald-400" />
            </div>
            <h2 className="font-extrabold text-white text-base sm:text-xl leading-snug tracking-tight">
              {tr(
                'Cross Math — Toán Ô Chữ Logic',
                'Cross Math—Arithmetic Crossword'
              )}
            </h2>
          </div>

          {/* 5 Difficulty Levels Segmented Selector */}
          <div className="flex flex-nowrap items-center justify-between sm:justify-start gap-0.5 sm:gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-700/80 w-full lg:w-auto overflow-x-auto">
            {CROSS_MATH_DIFFICULTIES.map((lvl) => {
              const active = difficulty === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => startNewGame(lvl.id)}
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

        {/* Action & Options Row */}
        {/* Action & Inline Time/Best Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setInstantCheck((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                instantCheck
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/60'
                  : 'bg-slate-950/85 text-slate-200 border-slate-700 hover:text-white'
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 ${
                  instantCheck ? 'text-emerald-300' : 'text-slate-400'
                }`}
              />
              <span>
                {tr('Kiểm tra', 'Check')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              disabled={status === 'idle' || status === 'completed' || status === 'paused'}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 font-semibold transition-all cursor-pointer active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {tr('Gợi ý', 'Hint')} ({hintsUsed})
              </span>
            </button>

            <button
              type="button"
              onClick={recallLastPlacedTile}
              disabled={placedCount === 0 || status === 'idle' || status === 'completed' || status === 'paused'}
              title={tr(
                'Thu hồi từng số vừa trả lời theo thứ tự ngược lại',
                'Recall the most recently placed number step by step'
              )}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-slate-700 hover:border-slate-500 text-slate-100 font-semibold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Eraser className="w-3.5 h-3.5 text-slate-300" />
              <span>{tr('Thu hồi', 'Clear Placed')}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-slate-800 whitespace-nowrap">
              <Timer className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="text-slate-300 font-semibold">
                {tr('', ':')}
              </span>
              <span className="text-sky-300 font-extrabold font-sans tabular-nums">
                {formatDurationClock(elapsedMs)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-slate-800 whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
              <span className="text-slate-300 font-semibold">
                {tr('', '')}
              </span>
              <span className="text-yellow-300 font-extrabold font-sans tabular-nums">
                {currentBestMs !== null ? formatDurationClock(currentBestMs) : '--'}
              </span>
            </div>

            {(status === 'running' || status === 'paused') && (
              <button
                type="button"
                onClick={togglePause}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/60 text-sky-200 font-semibold transition-all cursor-pointer active:scale-95 whitespace-nowrap"
              >
                {status === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-sky-300 fill-sky-300" />
                    <span>{tr('Tiếp tục', 'Resume')}</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 text-sky-300" />
                    <span>{tr('', '')}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Ready Gate (idle) OR Victory Screen OR Interactive Cross Math Board + Tile Tray */}
        {status === 'idle' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-emerald-500/35 p-6 sm:p-10 text-center space-y-5 animate-in fade-in duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
              <PlusSquare className="w-11 h-11" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                {tr('Sẵn sàng thử thách?', 'Ready for the Challenge?')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Cấp độ: ${diffMeta.labelVi} · ${diffMeta.descVi}`
                  : `Level: ${diffMeta.labelEn} · ${diffMeta.descEn}`}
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
                  ensureRunning();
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
          <div className="rounded-3xl bg-slate-950/90 border border-emerald-500/45 p-6 sm:p-10 text-center space-y-5 animate-in zoom-in-95 duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400">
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
                {tr('Hoàn Thành Cross Math!', 'Cross Math Solved!')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Cấp độ ${diffMeta.labelVi} · Thời gian: ${formatDurationClock(elapsedMs)} · Gợi ý: ${hintsUsed} · Lỗi: ${mistakes}`
                  : `${diffMeta.labelEn} Level · Time: ${formatDurationClock(elapsedMs)} · Hints: ${hintsUsed} · Mistakes: ${mistakes}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => startNewGame(difficulty)}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-95 transition-all cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{tr('Chơi Ván Mới', 'Play New Puzzle')}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(true)}
                className="px-5 py-3 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold text-sm border border-amber-500/40 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                <History className="w-4 h-4" />
                <span>{tr('Xem Kỷ Lục', 'View Records')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopTimer();
                  onBack();
                }}
                className="px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm border border-slate-700 active:scale-95 transition-all cursor-pointer"
              >
                <span>{tr('Về Brain Training')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">
            {/* Cross Math Board Frame (Left / Main — Extra Space for Puzzle Grid) */}
            <div className="lg:col-span-9 relative rounded-2xl sm:rounded-3xl bg-white-50/90 border border-slate-800 p-2.5 sm:p-4 flex flex-col items-center justify-center overflow-x-auto">
              {/* Pause Overlay */}
              {status === 'paused' && (
                <div className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4 rounded-2xl sm:rounded-3xl">
                  <Pause className="w-10 h-10 text-sky-400" />
                  <p className="text-base sm:text-lg font-bold text-white">
                    {tr('Trò chơi đang tạm dừng', 'Game Paused')}
                  </p>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="px-5 py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>{tr('Tiếp tục chơi', 'Resume Game')}</span>
                  </button>
                </div>
              )}

              {/* Interlocking Grid */}
              <div
                className="w-full mx-auto grid gap-1 sm:gap-1.5 select-none"
                style={{
                  maxWidth: `${maxBoardWidthPx}px`,
                  gridTemplateColumns: `repeat(${puzzle.cols}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: puzzle.rows }).map((_, r) =>
                  Array.from({ length: puzzle.cols }).map((__, c) => {
                    const k = coordKey(r, c);
                    const cell = puzzle.cells[k];

                    if (!cell) {
                      return (
                        <div
                          key={k}
                          aria-hidden="true"
                          className="aspect-square"
                        />
                      );
                    }

                    // Reference-Matched Warm Golden Yellow Operators (+, −, ×, ÷) & Equals (=)
                    if (cell.kind === 'op' || cell.kind === 'equals') {
                      return (
                        <div
                          key={k}
                          className={`aspect-square rounded-lg sm:rounded-xl border-2 flex items-center justify-center font-sans font-black ${cellTextClass} ${
                            cell.kind === 'equals'
                              ? 'bg-gradient-to-br from-[#FDE69A] via-[#F7D774] to-[#F0C451] border-[#FCEFB8] text-slate-950 shadow-md shadow-amber-400/25'
                              : 'bg-gradient-to-br from-[#FBE9AE] via-[#F6DA86] to-[#EEC85E] border-[#F8E7AE] text-slate-950 shadow-sm shadow-amber-400/20'
                          }`}
                        >
                          {cell.opSymbol}
                        </div>
                      );
                    }

                    // Reference-Matched Warm Golden Yellow Given Clue Number Cell
                    if (cell.isGiven) {
                      return (
                        <div
                          key={k}
                          className={`aspect-square rounded-lg sm:rounded-xl border-2 border-[#FCEFB8] bg-gradient-to-br from-[#FDE69A] via-[#F7D774] to-[#F0C451] text-slate-950 font-sans font-black tabular-nums flex items-center justify-center shadow-md shadow-amber-400/25 ${cellTextClass}`}
                        >
                          {cell.solutionValue}
                        </div>
                      );
                    }

                    // Interactive Empty / Filled Slot Cell
                    const placedTile = placements[k];
                    const isSelectedSlot = selectedSlotKey === k;
                    const isDragOver = dragOverSlotKey === k;
                    const isInvalidSlot =
                      instantCheck &&
                      Boolean(placedTile) &&
                      equationEvaluations.slotInvalid.has(k);
                    const isValidSlot =
                      instantCheck &&
                      Boolean(placedTile) &&
                      !isInvalidSlot &&
                      equationEvaluations.slotValid.has(k);

                    return (
                      <button
                        key={k}
                        type="button"
                        data-slot-key={k}
                        draggable={Boolean(placedTile)}
                        onPointerDown={(e) => {
                          if (!placedTile) return;
                          startTouchDrag(e, {
                            source: 'slot',
                            tileId: placedTile.id,
                            value: placedTile.value,
                            fromSlotKey: k,
                          });
                        }}
                        onDragStart={(e) => {
                          if (!placedTile) return;
                          setDragPayload({
                            source: 'slot',
                            tileId: placedTile.id,
                            fromSlotKey: k,
                          });
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', placedTile.id);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverSlotKey !== k) {
                            setDragOverSlotKey(k);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverSlotKey === k) {
                            setDragOverSlotKey(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverSlotKey(null);
                          if (!dragPayload) return;
                          if (dragPayload.source === 'tray') {
                            placeTrayTileIntoSlot(dragPayload.tileId, k);
                          } else if (
                            dragPayload.source === 'slot' &&
                            dragPayload.fromSlotKey
                          ) {
                            moveSlotTile(dragPayload.fromSlotKey, k);
                          }
                          setDragPayload(null);
                        }}
                        onClick={() => {
                          if (suppressNextClickRef.current) return;
                          handleSlotClick(k);
                        }}
                        aria-label={
                          placedTile
                            ? isVi
                              ? `Ô chứa số ${placedTile.value}, bấm để trả về kho`
                              : `Slot with ${placedTile.value}, tap to return`
                            : isVi
                            ? 'Ô trống để đặt số'
                            : 'Empty slot for number'
                        }
                        className={`relative aspect-square rounded-lg sm:rounded-xl border-2 font-sans font-black tabular-nums flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 ${
                          placedTile ? 'touch-none' : ''
                        } ${cellTextClass} ${
                          isDragOver
                            ? 'bg-sky-400/45 border-white text-white ring-2 ring-sky-200 scale-105'
                            : isSelectedSlot
                            ? 'bg-sky-500/40 border-sky-200 text-white ring-2 ring-sky-300/80'
                            : isInvalidSlot
                            ? 'bg-gradient-to-br from-rose-500 via-red-500 to-rose-600 border-rose-200 text-white shadow-md shadow-rose-500/35'
                            : isValidSlot
                            ? 'bg-gradient-to-br from-emerald-500 via-emerald-500 to-teal-500 border-emerald-200 text-white shadow-md shadow-emerald-500/35'
                            : placedTile
                            ? 'bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-500 border-sky-200 hover:border-white text-white shadow-md shadow-sky-500/30'
                            : selectedTrayTileId
                            ? 'border-dashed bg-slate-900/95 border-sky-300 hover:bg-sky-500/20 hover:border-white'
                            : 'border-dashed bg-slate-900/90 border-sky-400/70 hover:border-sky-200 hover:bg-slate-800/80'
                        }`}
                      >
                        {placedTile ? (
                          <>
                            <span>{placedTile.value}</span>
                            {isInvalidSlot && (
                              <AlertCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white absolute top-0.5 right-0.5 pointer-events-none" />
                            )}
                          </>
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-sky-300/75 pointer-events-none" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Compact Square Answer Number Tray (5 per row) */}
            <div
              data-tray-drop="true"
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragPayload?.source === 'slot' && dragPayload.fromSlotKey) {
                  removeTileFromSlot(dragPayload.fromSlotKey);
                }
                setDragPayload(null);
              }}
              className="lg:col-span-3 lg:sticky lg:top-4 rounded-2xl bg-white-50/90 border border-slate-800 p-2.5 sm:p-3 shadow-xl"
            >
              {availableTrayTiles.length === 0 ? (
                <div className="py-2 text-center text-xs font-semibold text-slate-300">
                  {tr('Đã đặt hết số', 'All placed')}
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-1.5 max-w-[235px] mx-auto">
                  {availableTrayTiles.map((tile) => {
                    const isSelected = selectedTrayTileId === tile.id;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        draggable
                        onPointerDown={(e) =>
                          startTouchDrag(e, {
                            source: 'tray',
                            tileId: tile.id,
                            value: tile.value,
                          })
                        }
                        onDragStart={(e) => {
                          setDragPayload({ source: 'tray', tileId: tile.id });
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', tile.id);
                        }}
                        onDragEnd={() => {
                          setDragPayload(null);
                          setDragOverSlotKey(null);
                        }}
                        onClick={() => {
                          if (suppressNextClickRef.current) return;
                          handleTrayTileClick(tile.id);
                        }}
                        className={`touch-none w-full aspect-square px-0.5 rounded-lg border-[1.5px] font-sans font-extrabold text-xs sm:text-sm tabular-nums flex items-center justify-center transition-all duration-150 cursor-grab active:cursor-grabbing active:scale-95 select-none ${
                          isSelected
                            ? 'bg-gradient-to-br from-emerald-400 via-teal-400 to-cyan-400 text-slate-950 border-white ring-2 ring-cyan-200 shadow-lg shadow-cyan-400/45 -translate-y-0.5'
                            : 'bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-500 hover:from-sky-400 hover:via-blue-400 hover:to-indigo-400 border-sky-200 hover:border-white text-white shadow-sm shadow-sky-500/30'
                        }`}
                      >
                        {tile.value}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mobile Touch-Drag Floating Ghost Tile */}
        {touchGhost && (
          <div
            aria-hidden="true"
            style={{
              left: `${touchGhost.x}px`,
              top: `${touchGhost.y}px`,
            }}
            className="fixed z-50 -translate-x-1/2 -translate-y-1/2 pointer-events-none w-11 h-11 rounded-lg border-2 border-white bg-gradient-to-br from-sky-400 via-blue-500 to-cyan-400 text-white font-sans font-extrabold text-sm tabular-nums flex items-center justify-center shadow-2xl shadow-sky-500/50 scale-110"
          >
            {touchGhost.value}
          </div>
        )}
      </div>

      {/* Inline Cross Math Quick Guide Modal */}
      {isGuideModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setIsGuideModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl sm:rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                  <PlusSquare className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    {tr('Hướng dẫn chơi Cross Math', 'Cross Math Guide')}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {tr(
                      'Toán ô chữ rèn luyện tư duy logic & tính nhẩm nhanh',
                      'Arithmetic crossword for logical deduction & mental calculation'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
                title={tr('Đóng')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 text-xs sm:text-sm">
              <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>{tr('Cách chơi & Quy tắc', 'How to Play')}</span>
                </div>
                <ul className="text-slate-300 leading-relaxed text-xs list-disc pl-4 space-y-1.5">
                  <li>
                    {tr(
                      'Di chuyển (kéo-thả) hoặc bấm chọn từng số ở kho bên dưới để đặt vào các ô trống trên lưới.',
                      'Drag & drop or tap number tiles from the tray below into the empty slots on the grid.'
                    )}
                  </li>
                  <li>
                    {tr(
                      'Mục tiêu là làm cho TẤT CẢ phép tính theo hàng ngang (trái → phải) và cột dọc (trên → dưới) đều đúng.',
                      'Make ALL horizontal (left → right) and vertical (top → bottom) equations mathematically true.'
                    )}
                  </li>
                  <li>
                    {tr(
                      'Chạm vào ô đã điền để trả số về kho, hoặc kéo sang ô khác để hoán đổi nhanh.',
                      'Tap a filled slot to return its number to the tray, or drag it to another slot to swap.'
                    )}
                  </li>
                  <li>
                    {tr(
                      'Thử thách bản thân qua 5 cấp độ từ Dễ đến Siêu trí tuệ — hệ thống tự động lưu kỷ lục thời gian nhanh nhất ở mỗi cấp độ.',
                      'Challenge yourself across 5 difficulty levels from Easy to Master — your fastest completion times are saved automatically.'
                    )}
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => downloadGuidePdf('Guide.pdf')}
                className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-gradient-to-r from-cyan-500/20 to-blue-500/20 hover:from-cyan-500/30 hover:to-blue-500/30 border border-cyan-500/40 text-cyan-200 font-bold text-xs transition-all cursor-pointer active:scale-95 shadow-xs"
              >
                <Download className="w-4 h-4 text-cyan-400" />
                <span>{tr('Tải tài liệu Guide.pdf toàn Web App')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Fastest Time & Completion History Modal */}
      {isHistoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setIsHistoryModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl sm:rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950/70">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    {tr(
                      'Lịch Sử Hoàn Thành & Kỷ Lục Nhanh Nhất',
                      'Completion History & Fastest Records'
                    )}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {tr(
                      'Top 3 thành tích nhanh nhất theo từng cấp độ Cross Math',
                      'Top 3 fastest completion records per Cross Math level'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
                title={tr('Đóng')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {/* Best Time Summary Grid by Level */}
              <div>
                <div className="text-xs font-bold text-slate-300 mb-2">
                  {tr('Kỷ lục nhanh nhất từng cấp độ', 'Fastest Time by Level')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {CROSS_MATH_DIFFICULTIES.map((lvl) => {
                    const best = storageData.bestByDifficulty[lvl.id];
                    return (
                      <div
                        key={lvl.id}
                        className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-center space-y-1"
                      >
                        <div className="text-[11px] font-semibold text-slate-400">
                          {isVi ? lvl.labelVi : lvl.labelEn}
                        </div>
                        <div className="text-sm font-black font-mono tabular-nums text-yellow-400">
                          {best !== undefined ? formatDurationClock(best) : '--'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setHistoryFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      historyFilter === 'all'
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {tr('Tất cả', 'All')}
                  </button>
                  {CROSS_MATH_DIFFICULTIES.map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => setHistoryFilter(lvl.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        historyFilter === lvl.id
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {isVi ? lvl.labelVi : lvl.labelEn}
                    </button>
                  ))}
                </div>

                {storageData.history.length > 0 && (
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{tr('Xóa lịch sử', 'Clear History')}</span>
                  </button>
                )}
              </div>

              {/* Fastest Sorted History Table */}
              {filteredHistory.length === 0 ? (
                <div className="py-8 text-center text-xs sm:text-sm text-slate-500">
                  {tr(
                    'Chưa có lịch sử hoàn thành ở cấp độ này. Hãy giải một ván để lưu kỷ lục!',
                    'No completed runs yet for this level. Solve a puzzle to set your record!'
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredHistory.map((item) => {
                    const lvl = getCrossMathDifficultyMeta(item.difficulty);
                    const rankColorClass =
                      item.levelRank === 1
                        ? 'text-yellow-400'
                        : item.levelRank === 2
                        ? 'text-slate-200'
                        : 'text-amber-500';
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/75 border border-slate-800 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-6 text-center font-mono font-bold tabular-nums ${rankColorClass}`}
                          >
                            #{item.levelRank}
                          </span>
                          <span className="font-bold text-emerald-300">
                            {isVi ? lvl.labelVi : lvl.labelEn}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono font-black tabular-nums text-sky-300">
                            {formatDurationClock(item.elapsedMs)}
                          </span>
                          {item.levelRank === 1 && (
                            <span className="text-[11px] font-bold text-amber-400">
                              ★ {tr('Kỷ lục', 'Best')}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
                          <span>
                            {tr('Gợi ý:', 'Hints:')} {item.hintsUsed}
                          </span>
                          <span className="text-slate-700">/</span>
                          <span>
                            {tr('Lỗi:', 'Mistakes:')} {item.mistakes}
                          </span>
                          <span className="text-slate-700">/</span>
                          <span>{formatShortDate(item.completedAt, isVi)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
