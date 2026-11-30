/**
 * ============================================================================
 * FILE: NumberPuzzlePage.tsx — TRANG LUYỆN TẬP NUMBER PUZZLE (XẾP SỐ TRƯỢT)
 * ============================================================================
 * Công việc của file:
 * 1. Hiển thị trò chơi xếp số trượt kinh điển (Sliding Number / N-Puzzle) với
 *    đầy đủ 6 kích thước lưới: 3×3, 4×4, 5×5, 6×6, 7×7, 8×8.
 * 2. Sinh ván ngẫu nhiên bằng thuật toán kiểm tra tính khả giải toán học
 *    (inversion parity + blank row parity) bảo đảm 100% có lời giải.
 * 3. Hỗ trợ chạm/click trượt 1 ô hoặc nhiều ô cùng hàng/cột, vuốt cảm ứng,
 *    phím mũi tên bàn phím, tô sáng ô đã về đúng vị trí, và Gợi ý thông minh.
 * 4. Bấm giờ chính xác (chỉ hiện đề bài và tính giờ sau khi bấm Bắt đầu) và
 *    lưu Top 3 kỷ lục nhanh nhất theo từng kích thước lưới vào localStorage.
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
  BookOpen,
  X,
  History,
  Trash2,
  Grid3X3,
  RefreshCw,
} from 'lucide-react';
import { useLanguage } from '../../context/Translations';
import { playSpeakerChime } from '../../utils/MentalMathVoice';
import { isVisualGuideButtonVisible } from '../../config/buttonVisibility';

// ============================================================================
// TYPES & GRID SIZE CONFIGURATION (3x3 .. 8x8)
// ============================================================================
export type NumberPuzzleSize = 3 | 4 | 5 | 6 | 7 | 8;

export interface NumberPuzzleSizeMeta {
  size: NumberPuzzleSize;
  label: string;
  descVi: string;
  descEn: string;
}

export const NUMBER_PUZZLE_SIZES: NumberPuzzleSizeMeta[] = [
  {
    size: 3,
    label: '3×3',
    descVi: 'Lưới 3×3 • 8 ô số • Khởi động tư duy trượt số cổ điển',
    descEn: '3×3 grid • 8 tiles • Classic warm-up sliding puzzle',
  },
  {
    size: 4,
    label: '4×4',
    descVi: 'Lưới 4×4 • 15 ô số • Thử thách kinh điển 15-Puzzle',
    descEn: '4×4 grid • 15 tiles • Iconic 15-Puzzle challenge',
  },
  {
    size: 5,
    label: '5×5',
    descVi: 'Lưới 5×5 • 24 ô số • Sắp xếp tuần tự từng hàng và cột',
    descEn: '5×5 grid • 24 tiles • Master row-by-row sequencing',
  },
  {
    size: 6,
    label: '6×6',
    descVi: 'Lưới 6×6 • 35 ô số • Luyện tập tầm nhìn & ghi nhớ vị trí',
    descEn: '6×6 grid • 35 tiles •Sharpen spatial foresight & planning',
  },
  {
    size: 7,
    label: '7×7',
    descVi: 'Lưới 7×7 • 48 ô số • Chinh phục ma trận nhiều tầng',
    descEn: '7×7 grid • 48 tiles • Multi-layer sliding endurance',
  },
  {
    size: 8,
    label: '8×8',
    descVi: 'Lưới 8×8 • 63 ô số • Đỉnh cao Siêu Trí tuệ 64 ô',
    descEn: '8×8 grid • 63 tiles • Ultimate 64-slot master matrix',
  },
];

type GameStatus = 'idle' | 'running' | 'paused' | 'completed';

interface NumberPuzzleRecord {
  id: string;
  size: NumberPuzzleSize;
  timeMs: number;
  moves: number;
  hintsUsed: number;
  createdAt: number;
}

const RECORDS_STORAGE_KEY = 'number_puzzle_records_v1';

// ============================================================================
// MATHEMATICAL SOLVABILITY & PUZZLE GENERATOR
// ============================================================================
const createSolvedTiles = (size: NumberPuzzleSize): number[] => {
  const total = size * size;
  const arr: number[] = [];
  for (let i = 1; i < total; i++) arr.push(i);
  arr.push(0);
  return arr;
};

const isTilesSolved = (tiles: number[]): boolean => {
  const n = tiles.length;
  for (let i = 0; i < n - 1; i++) {
    if (tiles[i] !== i + 1) return false;
  }
  return tiles[n - 1] === 0;
};

const countCorrectTiles = (tiles: number[]): number => {
  let count = 0;
  for (let i = 0; i < tiles.length - 1; i++) {
    if (tiles[i] === i + 1) count++;
  }
  return count;
};

const countInversions = (tiles: number[]): number => {
  let inv = 0;
  for (let i = 0; i < tiles.length; i++) {
    const a = tiles[i];
    if (a === 0) continue;
    for (let j = i + 1; j < tiles.length; j++) {
      const b = tiles[j];
      if (b !== 0 && a > b) inv++;
    }
  }
  return inv;
};

const isPuzzleSolvable = (tiles: number[], size: NumberPuzzleSize): boolean => {
  const inv = countInversions(tiles);
  if (size % 2 === 1) {
    return inv % 2 === 0;
  }
  const blankIdx = tiles.indexOf(0);
  const blankRowFromBottom = size - Math.floor(blankIdx / size);
  // Solved board: inv = 0, blankRowFromBottom = 1 => (0 + 1) % 2 === 1
  return (inv + blankRowFromBottom) % 2 === 1;
};

const generateSolvableBoard = (size: NumberPuzzleSize): number[] => {
  const total = size * size;
  for (let attempt = 0; attempt < 25; attempt++) {
    const arr = createSolvedTiles(size);
    // Fisher-Yates shuffle
    for (let i = total - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (!isPuzzleSolvable(arr, size)) {
      // Swap first two non-zero elements to invert permutation parity by 1
      let a = -1;
      let b = -1;
      for (let i = 0; i < total; i++) {
        if (arr[i] !== 0) {
          if (a === -1) a = i;
          else {
            b = i;
            break;
          }
        }
      }
      if (a !== -1 && b !== -1) {
        [arr[a], arr[b]] = [arr[b], arr[a]];
      }
    }
    const misplaced = total - 1 - countCorrectTiles(arr);
    if (!isTilesSolved(arr) && misplaced >= Math.min(total - 1, Math.max(5, size + 2))) {
      return arr;
    }
  }
  // Guaranteed fallback via valid legal random blank walks
  const fallback = createSolvedTiles(size);
  let blank = total - 1;
  let prevBlank = -1;
  const steps = total * 8;
  for (let s = 0; s < steps; s++) {
    const br = Math.floor(blank / size);
    const bc = blank % size;
    const nbrs: number[] = [];
    if (br > 0) nbrs.push(blank - size);
    if (br < size - 1) nbrs.push(blank + size);
    if (bc > 0) nbrs.push(blank - 1);
    if (bc < size - 1) nbrs.push(blank + 1);
    const filtered = nbrs.filter((n) => n !== prevBlank);
    const pick = filtered[Math.floor(Math.random() * filtered.length)] ?? nbrs[0];
    [fallback[blank], fallback[pick]] = [fallback[pick], fallback[blank]];
    prevBlank = blank;
    blank = pick;
  }
  return fallback;
};

// ============================================================================
// SMART HINT SOLVER (EXACT A* FOR 3x3 + FRINGE-WEIGHTED BEAM FOR 4x4..8x8)
// ============================================================================
const computeHeuristicScore = (tiles: number[], size: NumberPuzzleSize): number => {
  // Identify top-leftmost unsolved target so larger boards prioritize fringe-by-fringe completion cleanly
  let firstUnsolvedIdx = tiles.length - 1;
  for (let i = 0; i < tiles.length - 1; i++) {
    if (tiles[i] !== i + 1) {
      firstUnsolvedIdx = i;
      break;
    }
  }
  const focusVal = firstUnsolvedIdx + 1;
  const focusTr = Math.floor(firstUnsolvedIdx / size);
  const focusTc = firstUnsolvedIdx % size;

  let manhattan = 0;
  let focusDist = 0;
  let blankToFocusDist = 0;

  for (let i = 0; i < tiles.length; i++) {
    const val = tiles[i];
    const r = Math.floor(i / size);
    const c = i % size;
    if (val === 0) {
      blankToFocusDist = Math.abs(r - focusTr) + Math.abs(c - focusTc);
      continue;
    }
    const targetIdx = val - 1;
    const tr = Math.floor(targetIdx / size);
    const tc = targetIdx % size;
    const d = Math.abs(r - tr) + Math.abs(c - tc);
    // Weight earlier tiles more strongly on larger boards so completed rows stay locked
    const priorityWeight = size > 3 && val <= focusVal + size ? 1.35 : 1;
    manhattan += d * priorityWeight;
    if (val === focusVal) {
      focusDist = d;
    }
  }

  return manhattan + focusDist * (size > 3 ? 3 : 0) + blankToFocusDist * (size > 3 ? 0.45 : 0);
};

const getOptimal3x3NextBlank = (tiles: number[]): number | null => {
  const size: NumberPuzzleSize = 3;
  const startKey = tiles.join(',');
  const goalKey = createSolvedTiles(size).join(',');
  if (startKey === goalKey) return null;

  interface Node {
    state: number[];
    key: string;
    g: number;
    f: number;
    firstMoveBlank: number | null;
  }

  const visited = new Map<string, number>();
  visited.set(startKey, 0);
  const open: Node[] = [
    {
      state: tiles,
      key: startKey,
      g: 0,
      f: computeHeuristicScore(tiles, size),
      firstMoveBlank: null,
    },
  ];

  let expanded = 0;
  const maxExpanded = 4500;

  while (open.length > 0 && expanded < maxExpanded) {
    // Pop lowest f node
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    expanded++;

    if (cur.key === goalKey) {
      return cur.firstMoveBlank;
    }

    const blank = cur.state.indexOf(0);
    const br = Math.floor(blank / size);
    const bc = blank % size;
    const nbrs: number[] = [];
    if (br > 0) nbrs.push(blank - size);
    if (br < size - 1) nbrs.push(blank + size);
    if (bc > 0) nbrs.push(blank - 1);
    if (bc < size - 1) nbrs.push(blank + 1);

    for (const nextBlank of nbrs) {
      const nextState = [...cur.state];
      [nextState[blank], nextState[nextBlank]] = [nextState[nextBlank], nextState[blank]];
      const key = nextState.join(',');
      const g = cur.g + 1;
      const prevBestG = visited.get(key);
      if (prevBestG !== undefined && prevBestG <= g) continue;
      visited.set(key, g);
      open.push({
        state: nextState,
        key,
        g,
        f: g + computeHeuristicScore(nextState, size),
        firstMoveBlank: cur.firstMoveBlank ?? nextBlank,
      });
    }
  }
  return null;
};

const getSmartNextMoveIndex = (
  tiles: number[],
  size: NumberPuzzleSize,
  lastBlankIdx: number | null
): number | null => {
  if (isTilesSolved(tiles)) return null;

  if (size === 3) {
    const exact = getOptimal3x3NextBlank(tiles);
    if (exact !== null) return exact;
  }

  // Bounded fringe-weighted beam search for 4x4..8x8
  const beamWidth = 70;
  const maxDepth = size <= 5 ? 8 : 6;

  interface BeamNode {
    state: number[];
    blank: number;
    prevBlank: number | null;
    firstMoveBlank: number;
    score: number;
  }

  const rootBlank = tiles.indexOf(0);
  const br0 = Math.floor(rootBlank / size);
  const bc0 = rootBlank % size;
  const rootNbrs: number[] = [];
  if (br0 > 0) rootNbrs.push(rootBlank - size);
  if (br0 < size - 1) rootNbrs.push(rootBlank + size);
  if (bc0 > 0) rootNbrs.push(rootBlank - 1);
  if (bc0 < size - 1) rootNbrs.push(rootBlank + 1);

  let frontier: BeamNode[] = [];
  const seen = new Set<string>([tiles.join(',')]);

  for (const nb of rootNbrs) {
    const next = [...tiles];
    [next[rootBlank], next[nb]] = [next[nb], next[rootBlank]];
    const key = next.join(',');
    seen.add(key);
    if (isTilesSolved(next)) return nb;
    const undoPenalty = nb === lastBlankIdx ? 25 : 0;
    frontier.push({
      state: next,
      blank: nb,
      prevBlank: rootBlank,
      firstMoveBlank: nb,
      score: computeHeuristicScore(next, size) + undoPenalty,
    });
  }

  for (let depth = 1; depth < maxDepth; depth++) {
    const nextFrontier: BeamNode[] = [];
    for (const node of frontier) {
      const br = Math.floor(node.blank / size);
      const bc = node.blank % size;
      const nbrs: number[] = [];
      if (br > 0) nbrs.push(node.blank - size);
      if (br < size - 1) nbrs.push(node.blank + size);
      if (bc > 0) nbrs.push(node.blank - 1);
      if (bc < size - 1) nbrs.push(node.blank + 1);

      for (const nb of nbrs) {
        if (nb === node.prevBlank) continue;
        const next = [...node.state];
        [next[node.blank], next[nb]] = [next[nb], next[node.blank]];
        const key = next.join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        if (isTilesSolved(next)) return node.firstMoveBlank;
        nextFrontier.push({
          state: next,
          blank: nb,
          prevBlank: node.blank,
          firstMoveBlank: node.firstMoveBlank,
          score: computeHeuristicScore(next, size) + depth * 0.25,
        });
      }
    }
    if (nextFrontier.length === 0) break;
    nextFrontier.sort((a, b) => a.score - b.score);
    frontier = nextFrontier.slice(0, beamWidth);
  }

  frontier.sort((a, b) => a.score - b.score);
  return frontier[0]?.firstMoveBlank ?? rootNbrs[0] ?? null;
};

// ============================================================================
// FORMATTING & TOP-3 RECORD HELPERS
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

const capToTop3PerSize = (list: NumberPuzzleRecord[]): NumberPuzzleRecord[] => {
  const grouped = new Map<NumberPuzzleSize, NumberPuzzleRecord[]>();
  for (const item of list) {
    const arr = grouped.get(item.size) ?? [];
    arr.push(item);
    grouped.set(item.size, arr);
  }
  const result: NumberPuzzleRecord[] = [];
  for (const meta of NUMBER_PUZZLE_SIZES) {
    const bucket = grouped.get(meta.size) ?? [];
    bucket.sort((a, b) => a.timeMs - b.timeMs || b.createdAt - a.createdAt);
    result.push(...bucket.slice(0, 3));
  }
  return result;
};

const loadStoredRecords = (): NumberPuzzleRecord[] => {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return capToTop3PerSize(parsed);
  } catch {
    return [];
  }
};

// ============================================================================
// MAIN NUMBER PUZZLE PAGE COMPONENT
// ============================================================================
interface NumberPuzzlePageProps {
  onBack: () => void;
}

export const NumberPuzzlePage: React.FC<NumberPuzzlePageProps> = ({ onBack }) => {
  const { tr, language } = useLanguage();
  const isVi = language === 'vi';

  const [size, setSize] = useState<NumberPuzzleSize>(3);
  const [initialTiles, setInitialTiles] = useState<number[]>(() =>
    generateSolvableBoard(3)
  );
  const [tiles, setTiles] = useState<number[]>(() => [...initialTiles]);
  const [status, setStatus] = useState<GameStatus>('idle');
  const [moves, setMoves] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintTileValue, setHintTileValue] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isSoundOn, setIsSoundOn] = useState(true);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<NumberPuzzleSize | 'all'>('all');
  const [records, setRecords] = useState<NumberPuzzleRecord[]>(() =>
    loadStoredRecords()
  );
  const [isNewRecord, setIsNewRecord] = useState(false);

  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const accumulatedRef = useRef<number>(0);
  const lastBlankRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; tileIdx: number } | null>(null);

  const sizeMeta = useMemo(
    () => NUMBER_PUZZLE_SIZES.find((s) => s.size === size) ?? NUMBER_PUZZLE_SIZES[0],
    [size]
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

  const startNewPuzzle = useCallback(
    (targetSize: NumberPuzzleSize = size) => {
      stopTimer();
      accumulatedRef.current = 0;
      lastBlankRef.current = null;
      const fresh = generateSolvableBoard(targetSize);
      setSize(targetSize);
      setInitialTiles(fresh);
      setTiles([...fresh]);
      setStatus('idle');
      setMoves(0);
      setHintsUsed(0);
      setHintTileValue(null);
      setElapsedMs(0);
      setIsNewRecord(false);
    },
    [size, stopTimer]
  );

  const resetBoardOnly = useCallback(() => {
    stopTimer();
    accumulatedRef.current = 0;
    lastBlankRef.current = null;
    setTiles([...initialTiles]);
    setStatus('idle');
    setMoves(0);
    setHintsUsed(0);
    setHintTileValue(null);
    setElapsedMs(0);
    setIsNewRecord(false);
  }, [initialTiles, stopTimer]);

  const handleVictory = useCallback(
    (finalTimeMs: number, finalMoves: number, finalHints: number) => {
      stopTimer();
      setElapsedMs(finalTimeMs);
      setStatus('completed');
      setHintTileValue(null);

      const newEntry: NumberPuzzleRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        size,
        timeMs: finalTimeMs,
        moves: finalMoves,
        hintsUsed: finalHints,
        createdAt: Date.now(),
      };

      setRecords((prev) => {
        const sameSize = prev.filter((r) => r.size === size);
        const prevBest =
          sameSize.length > 0 ? Math.min(...sameSize.map((r) => r.timeMs)) : Infinity;
        setIsNewRecord(finalTimeMs < prevBest);
        const updated = capToTop3PerSize([...prev, newEntry]);
        try {
          localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore storage quota
        }
        return updated;
      });

      if (isSoundOn) playSpeakerChime('correct');
    },
    [size, isSoundOn, stopTimer]
  );

  // Slide single or multiple tiles in the same row/column toward the blank slot
  const slideTileAtIndex = useCallback(
    (tileIdx: number) => {
      if (status !== 'running') return;
      if (tileIdx < 0 || tileIdx >= tiles.length) return;
      if (tiles[tileIdx] === 0) return;

      const blankIdx = tiles.indexOf(0);
      const tr = Math.floor(tileIdx / size);
      const tc = tileIdx % size;
      const br = Math.floor(blankIdx / size);
      const bc = blankIdx % size;

      if (tr !== br && tc !== bc) return;

      const next = [...tiles];
      let stepCount = 0;

      if (tr === br) {
        const dir = tc < bc ? -1 : 1;
        for (let c = bc; c !== tc; c += dir) {
          const toIdx = br * size + c;
          const fromIdx = br * size + (c + dir);
          next[toIdx] = next[fromIdx];
          stepCount++;
        }
        next[tileIdx] = 0;
      } else {
        const dir = tr < br ? -1 : 1;
        for (let r = br; r !== tr; r += dir) {
          const toIdx = r * size + bc;
          const fromIdx = (r + dir) * size + bc;
          next[toIdx] = next[fromIdx];
          stepCount++;
        }
        next[tileIdx] = 0;
      }

      lastBlankRef.current = blankIdx;
      setHintTileValue(null);
      setTiles(next);
      const nextMoves = moves + Math.max(1, stepCount);
      setMoves(nextMoves);

      if (isSoundOn) playSpeakerChime('correct');

      if (isTilesSolved(next)) {
        const finalTime =
          accumulatedRef.current + (performance.now() - startTimeRef.current);
        handleVictory(finalTime, nextMoves, hintsUsed);
      }
    },
    [status, tiles, size, moves, hintsUsed, isSoundOn, handleVictory]
  );

  // Keyboard arrow controls (move a neighboring tile into the blank space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'running' || isGuideModalOpen || isHistoryModalOpen) return;
      const blankIdx = tiles.indexOf(0);
      const br = Math.floor(blankIdx / size);
      const bc = blankIdx % size;
      let targetIdx = -1;
      if (e.key === 'ArrowUp' && br < size - 1) targetIdx = (br + 1) * size + bc;
      else if (e.key === 'ArrowDown' && br > 0) targetIdx = (br - 1) * size + bc;
      else if (e.key === 'ArrowLeft' && bc < size - 1) targetIdx = br * size + (bc + 1);
      else if (e.key === 'ArrowRight' && bc > 0) targetIdx = br * size + (bc - 1);

      if (targetIdx !== -1) {
        e.preventDefault();
        slideTileAtIndex(targetIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, isGuideModalOpen, isHistoryModalOpen, tiles, size, slideTileAtIndex]);

  // Smart Hint: computes optimal/fringe-guided next slide, briefly highlights & slides it
  const handleHint = () => {
    if (status !== 'running') return;
    const nextIdx = getSmartNextMoveIndex(tiles, size, lastBlankRef.current);
    if (nextIdx === null) return;
    const suggestedVal = tiles[nextIdx];
    const nextHints = hintsUsed + 1;
    setHintTileValue(suggestedVal);
    setHintsUsed(nextHints);

    const blankIdx = tiles.indexOf(0);
    const next = [...tiles];
    [next[blankIdx], next[nextIdx]] = [next[nextIdx], next[blankIdx]];
    lastBlankRef.current = blankIdx;
    setTiles(next);
    const nextMoves = moves + 1;
    setMoves(nextMoves);

    if (isSoundOn) playSpeakerChime('correct');

    if (isTilesSolved(next)) {
      const finalTime =
        accumulatedRef.current + (performance.now() - startTimeRef.current);
      handleVictory(finalTime, nextMoves, nextHints);
    }
  };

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

  const correctCount = useMemo(() => countCorrectTiles(tiles), [tiles]);
  const totalNumbers = size * size - 1;
  const blankIdx = tiles.indexOf(0);
  const blankRow = Math.floor(blankIdx / size);
  const blankCol = blankIdx % size;

  const currentBestMs = useMemo(() => {
    const filtered = records.filter((r) => r.size === size);
    if (filtered.length === 0) return null;
    return Math.min(...filtered.map((r) => r.timeMs));
  }, [records, size]);

  const filteredHistory = useMemo(() => {
    const list =
      historyFilter === 'all'
        ? records
        : records.filter((r) => r.size === historyFilter);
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

  // Responsive font size classes tailored cleanly to 3×3 .. 8×8 tile dimensions
  const getTileFontClass = (gridSize: NumberPuzzleSize): string => {
    switch (gridSize) {
      case 3:
        return 'text-4xl sm:text-5xl';
      case 4:
        return 'text-2xl sm:text-3xl';
      case 5:
        return 'text-xl sm:text-2xl';
      case 6:
        return 'text-base sm:text-xl';
      case 7:
        return 'text-sm sm:text-lg';
      case 8:
        return 'text-xs sm:text-base';
    }
  };

  const tileGapClass = size >= 7 ? 'gap-1 sm:gap-1.5' : 'gap-1.5 sm:gap-2';

  return (
    <div className="w-full max-w-5xl mx-auto px-2 sm:px-4 py-2 sm:py-4 space-y-3 sm:space-y-4 animate-in fade-in duration-300">
      {/* Top Navigation & Controls Bar (Compact Single Row) */}
      <div className="flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => {
            stopTimer();
            onBack();
          }}
          className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 hover:text-white text-[11px] sm:text-sm font-semibold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
          <span className="hidden sm:inline">{tr('Về Brain Training')}</span>
          <span className="sm:hidden">{tr('Quay lại', 'Back')}</span>
        </button>

        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2 shrink-0">
          {isVisualGuideButtonVisible('NumberPuzzlePage') && (
            <button
              type="button"
              onClick={() => setIsGuideModalOpen(true)}
              className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>{tr('Hướng dẫn', 'Guide')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsHistoryModalOpen(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <History className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{tr('Kỷ lục', 'Best')}</span>
          </button>

          <button
            type="button"
            disabled={status === 'running'}
            onClick={() => {
              if (status === 'completed') {
                startNewPuzzle(size);
                accumulatedRef.current = 0;
                setStatus('running');
                startTimer();
              } else if (status === 'idle' || status === 'paused') {
                setStatus('running');
                startTimer();
              }
              if (isSoundOn) playSpeakerChime('correct');
            }}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-500 via-purple-600 to-fuchsia-600 hover:from-violet-400 hover:to-fuchsia-500 text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-md shadow-violet-500/25 disabled:opacity-55 disabled:cursor-default whitespace-nowrap shrink-0"
          >
            <Play className="w-3 h-3 fill-white text-white shrink-0" />
            <span>{tr('Bắt đầu', 'Start')}</span>
          </button>

          <button
            type="button"
            onClick={() => startNewPuzzle(size)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 hover:border-amber-300 text-amber-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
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

      {/* Main Number Puzzle Arena Card */}
      <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-slate-950/95 p-3.5 sm:p-5 shadow-2xl relative overflow-hidden space-y-3.5">
        {/* Header & 6 Grid Size Selector (3x3 .. 8x8) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-400/40 shrink-0">
              <Grid3X3 className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="font-extrabold text-white text-base sm:text-xl leading-snug tracking-tight">
                {tr('Number Puzzle — Xếp Số Trượt', 'Number Puzzle — Sliding Tiles')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                {isVi ? sizeMeta.descVi : sizeMeta.descEn}
              </p>
            </div>
          </div>

          {/* 6 Size Tabs on ONE single horizontal row, active highlighted in yellow */}
          <div className="flex flex-nowrap items-center justify-between sm:justify-start gap-0.5 sm:gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-700/80 w-full lg:w-auto overflow-x-auto">
            {NUMBER_PUZZLE_SIZES.map((lvl) => {
              const active = size === lvl.size;
              return (
                <button
                  key={lvl.size}
                  type="button"
                  onClick={() => startNewPuzzle(lvl.size)}
                  className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-200 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {lvl.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Telemetry & Stats Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold">
              {sizeMeta.label} ({totalNumbers} {tr('ô số', 'tiles')})
            </span>

            <span className="px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-200 font-semibold tabular-nums">
              {tr('Đúng vị trí', 'In place')}: {correctCount}/{totalNumbers}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-800 whitespace-nowrap">
              <span className="text-slate-400 font-semibold">{tr('Lượt', 'Moves')}:</span>
              <span className="text-white font-extrabold tabular-nums">{moves}</span>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-800 whitespace-nowrap">
              <Timer className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="text-sky-300 font-extrabold tabular-nums">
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
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/60 text-sky-200 font-semibold transition-all cursor-pointer active:scale-95"
              >
                {status === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5 fill-sky-300 text-sky-300" />
                    <span>{tr('Tiếp tục', 'Resume')}</span>
                  </>
                ) : (
                  <Pause className="w-3.5 h-3.5 text-sky-300" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Ready Gate (idle) OR Victory Screen OR Tactile Wooden Puzzle Board */}
        {status === 'idle' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-amber-500/35 p-6 sm:p-10 text-center space-y-5 animate-in fade-in duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-amber-500/15 border border-amber-400/35 text-amber-300">
              <Grid3X3 className="w-11 h-11" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                {tr('Sẵn sàng thử thách?', 'Ready for the Challenge?')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Kích thước lưới: ${sizeMeta.label} · ${totalNumbers} ô số cần sắp xếp`
                  : `Board Size: ${sizeMeta.label} · ${totalNumbers} numbered tiles`}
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
          <div className="rounded-3xl bg-slate-950/90 border border-amber-500/45 p-6 sm:p-10 text-center space-y-5 animate-in zoom-in-95 duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-amber-500/15 border border-amber-400/40 text-amber-300">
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
                {tr('Hoàn Thành Xếp Số!', 'Number Puzzle Solved!')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Lưới ${sizeMeta.label} · Thời gian: ${formatDurationClock(elapsedMs)} · Lượt đi: ${moves} · Gợi ý: ${hintsUsed}`
                  : `${sizeMeta.label} Grid · Time: ${formatDurationClock(elapsedMs)} · Moves: ${moves} · Hints: ${hintsUsed}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => startNewPuzzle(size)}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-amber-500/25 active:scale-95 transition-all cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{tr('Chơi Ván Mới', 'Play New Puzzle')}</span>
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
          <div className="flex flex-col items-center gap-3.5">
            {/* Warm Oak Wooden Frame & Beveled Puzzle Board inspired by reference image */}
            <div className="relative w-full max-w-[440px] rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#bd7a40] via-[#a7632d] to-[#874c1d] border-2 border-[#d4965b]/75 p-3 sm:p-4 shadow-2xl">
              {/* Pause Overlay */}
              {status === 'paused' && (
                <div className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4 rounded-2xl sm:rounded-3xl">
                  <Pause className="w-10 h-10 text-amber-300" />
                  <p className="text-base sm:text-lg font-bold text-white">
                    {tr('Trò chơi đang tạm dừng', 'Game Paused')}
                  </p>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>{tr('Tiếp tục chơi', 'Resume Game')}</span>
                  </button>
                </div>
              )}

              {/* Recessed Inner Wooden Well */}
              <div
                className={`w-full aspect-square rounded-xl bg-[#5b3012] p-1.5 sm:p-2 shadow-[inset_0_4px_12px_rgba(0,0,0,0.6)] border border-[#42210a] grid ${tileGapClass} select-none touch-none`}
                style={{
                  gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
                }}
              >
                {tiles.map((val, idx) => {
                  if (val === 0) {
                    return (
                      <div
                        key="blank-slot"
                        aria-hidden="true"
                        className="rounded-lg sm:rounded-xl bg-[#4b270e]/90 shadow-[inset_0_3px_8px_rgba(0,0,0,0.55)] border border-[#3a1c08]/80"
                      />
                    );
                  }

                  const r = Math.floor(idx / size);
                  const c = idx % size;
                  const canSlide = r === blankRow || c === blankCol;
                  const isCorrectSpot = val === idx + 1;
                  const isRecentlyHinted = hintTileValue === val;

                  return (
                    <button
                      key={`tile-${val}`}
                      type="button"
                      onPointerDown={(e) => {
                        swipeStartRef.current = {
                          x: e.clientX,
                          y: e.clientY,
                          tileIdx: idx,
                        };
                      }}
                      onPointerUp={(e) => {
                        const start = swipeStartRef.current;
                        swipeStartRef.current = null;
                        if (!start || start.tileIdx !== idx) return;
                        const dx = e.clientX - start.x;
                        const dy = e.clientY - start.y;
                        if (Math.hypot(dx, dy) > 16) {
                          // Verify swipe points toward the blank slot
                          const towardCol = blankCol - c;
                          const towardRow = blankRow - r;
                          const matchesHoriz =
                            r === blankRow && Math.sign(dx) === Math.sign(towardCol);
                          const matchesVert =
                            c === blankCol && Math.sign(dy) === Math.sign(towardRow);
                          if (matchesHoriz || matchesVert) {
                            slideTileAtIndex(idx);
                          }
                        } else if (canSlide) {
                          slideTileAtIndex(idx);
                        }
                      }}
                      onClick={() => {
                        // Keyboard Enter/Space activation fallback when no pointer gesture fired
                        if (!swipeStartRef.current && canSlide) {
                          // handled by pointerUp on mouse/touch; prevent double trigger
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          slideTileAtIndex(idx);
                        }
                      }}
                      aria-label={`${val}`}
                      className={`relative rounded-lg sm:rounded-xl flex items-center justify-center font-serif font-extrabold transition-transform duration-100 active:scale-[0.96] shadow-md ${getTileFontClass(
                        size
                      )} ${
                        canSlide
                          ? 'cursor-pointer hover:brightness-105'
                          : 'cursor-default opacity-95'
                      } ${
                        isRecentlyHinted
                          ? 'bg-gradient-to-br from-amber-200 via-amber-300 to-orange-400 text-[#4a2006] border-2 border-amber-100 ring-2 ring-amber-300/80'
                          : isCorrectSpot
                            ? 'bg-gradient-to-br from-[#eabaf6] via-[#d27be6] to-[#ad4bc2] text-[#451153] border-t-2 border-l-2 border-[#fbe8ff] border-b-2 border-r-2 border-[#7b2590]'
                            : 'bg-gradient-to-br from-[#f6dfb7] via-[#e7c185] to-[#cc9c54] text-[#5c2c0a] border-t-2 border-l-2 border-[#fff3db] border-b-2 border-r-2 border-[#94622b]'
                      }`}
                    >
                      <span className="drop-shadow-[0_1px_0_rgba(255,255,255,0.45)] leading-none">
                        {val}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Tactile Wooden-Themed Bottom Controls matching screenshot */}
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={resetBoardOnly}
                  disabled={moves === 0}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#5e3112] hover:bg-[#703c17] border border-[#9d6433]/70 text-[#fae3be] text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed shadow-md"
                >
                  <RotateCcw className="w-4 h-4 text-amber-300" />
                  <span>{tr('Làm lại', 'Reset')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleHint}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f3b64f] to-[#d68b22] hover:from-[#fac564] hover:to-[#e0982e] border border-[#ffe2a3]/80 text-[#3e1e05] text-xs font-extrabold transition-all cursor-pointer active:scale-95 shadow-lg"
                >
                  <Lightbulb className="w-4 h-4 text-[#4a2304]" />
                  <span>
                    {tr('Gợi ý', 'Hint')} ({hintsUsed})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => startNewPuzzle(size)}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#5e3112] hover:bg-[#703c17] border border-[#9d6433]/70 text-[#fae3be] text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-md"
                >
                  <RefreshCw className="w-4 h-4 text-amber-300" />
                  <span>{tr('Ván mới', 'New Puzzle')}</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] sm:text-xs text-slate-400 text-center max-w-md">
              {tr(
                'Chạm vào ô cùng hàng/cột với ô trống để trượt nhanh, hoặc dùng phím mũi tên.',
                'Tap any tile in the blank slot row/column to slide, or use arrow keys.'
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
            className="w-full max-w-lg rounded-3xl bg-slate-900 border border-amber-500/40 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-amber-400" />
                <h3 className="text-base sm:text-lg font-extrabold text-white">
                  {tr('Hướng dẫn chơi Number Puzzle', 'Number Puzzle Guide')}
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
                <strong className="text-amber-300">
                  {tr('Mục tiêu:', 'Goal:')}
                </strong>{' '}
                {tr(
                  'Trượt các ô số theo thứ tự tăng dần từ trái sang phải, từ trên xuống dưới (1, 2, 3...) và đưa ô trống về góc dưới bên phải.',
                  'Slide the numbered tiles into ascending order from top-left to bottom-right (1, 2, 3...), leaving the empty space in the bottom-right corner.'
                )}
              </p>
              <p>
                <strong className="text-emerald-300">
                  {tr('Cách chơi:', 'Controls:')}
                </strong>{' '}
                {tr(
                  'Chạm vào ô kề hoặc bất kỳ ô nào cùng hàng/cột với ô trống để trượt cả dãy ngay lập tức. Ô màu tím hồng báo hiệu số đã nằm đúng vị trí chuẩn!',
                  'Tap an adjacent tile or any tile aligned in the blank row/column to slide multiple tiles at once. Orchid-tinted tiles show numbers already in their final home slot!'
                )}
              </p>
              <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-300">
                  {tr('Mẹo giải ma trận lớn (4×4 – 8×8):', 'Pro Strategy (4×4 – 8×8):')}
                </div>
                <p className="text-xs text-slate-300">
                  {tr(
                    'Hoàn thành từng hàng từ trên xuống và từng cột bên trái dần vào trong. Khi xếp 2 số cuối một hàng, hãy đưa số áp chót vào góc rồi trượt số cuối cặp ngay phía sau.',
                    'Solve row by row from the top and column by column from the left. For the last two numbers of a row, tuck the larger number beneath the corner before rotating both in.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer active:scale-95"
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
                  <span>{tr('Top 3 Kỷ Lục Number Puzzle', 'Number Puzzle Top 3 Records')}</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {tr(
                    'Top 3 thành tích nhanh nhất theo từng kích thước lưới (3×3 – 8×8)',
                    'Top 3 fastest completion records per grid size (3×3 – 8×8)'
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
                {NUMBER_PUZZLE_SIZES.map((d) => (
                  <button
                    key={d.size}
                    type="button"
                    onClick={() => setHistoryFilter(d.size)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      historyFilter === d.size
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {d.label}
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
                    'Chưa có lịch sử hoàn thành ở kích thước này. Hãy giải một ván để lưu kỷ lục!',
                    'No completed runs yet for this grid size. Solve a puzzle to set your record!'
                  )}
                </div>
              ) : (
                filteredHistory.map((item, index) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-extrabold text-amber-400 w-6">
                        #{index + 1}
                      </span>
                      <span className="font-bold text-amber-300">
                        {item.size}×{item.size}
                      </span>
                      <span className="font-extrabold text-sky-300 tabular-nums">
                        {formatDurationClock(item.timeMs)}
                      </span>
                    </div>
                    <div className="text-slate-400">
                      {tr('Lượt', 'Moves')}: {item.moves} · {tr('Gợi ý', 'Hint')}:{' '}
                      {item.hintsUsed}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
