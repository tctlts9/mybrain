/**
 * ============================================================================
 * FILE: FlowPage.tsx — TRANG LUYỆN TẬP FLOW (NỐI ĐIỂM MÀU - BRAIN TRAINING)
 * ============================================================================
 * Công việc của file:
 * 1. Hiển thị trò chơi nối cặp điểm màu (Flow / Numberlink) lấp đầy 100% lưới
 *    với 5 cấp độ: Dễ (5x5), TB (6x6), Khó (7x7), Chuyên gia (8x8), Siêu Trí tuệ (9x9).
 * 2. Ván khởi đầu cấp độ Dễ dùng đúng bàn cờ 5x5 kinh điển theo mẫu; các ván
 *    tiếp theo sinh ngẫu nhiên bằng thuật toán phân hoạch đường Hamilton bảo đảm
 *    100% có lời giải lấp kín toàn bộ ô lưới.
 * 3. Hỗ trợ kéo vuốt mượt mà trên cảm ứng & chuột, tự cắt nối lại đường màu khác
 *    khi chạm ngang, lùi nét khi kéo ngược, gợi ý hoàn thiện 1 màu & đếm lượt đi.
 * 4. Bấm giờ chính xác và lưu Top 3 kỷ lục nhanh nhất theo từng cấp độ vào localStorage.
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
  Waypoints,
  RefreshCw,
  AlertCircle,
  Check,
} from 'lucide-react';
import { useLanguage } from '../../context/Translations';
import { playSpeakerChime } from '../../utils/MentalMathVoice';
import { isVisualGuideButtonVisible } from '../../config/buttonVisibility';

// ============================================================================
// TYPES, PALETTE & DIFFICULTY CONFIG
// ============================================================================
export type FlowDifficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'master';

export interface GridCoord {
  r: number;
  c: number;
}

export interface FlowColorTheme {
  id: string;
  nameVi: string;
  nameEn: string;
  hex: string;
  glow: string;
}

export interface FlowPairEndpoints {
  color: FlowColorTheme;
  a: GridCoord;
  b: GridCoord;
}

export interface FlowPuzzle {
  id: string;
  difficulty: FlowDifficulty;
  size: number;
  pairs: FlowPairEndpoints[];
  solutions: Record<string, GridCoord[]>;
}

export interface FlowDifficultyMeta {
  id: FlowDifficulty;
  labelVi: string;
  labelEn: string;
  size: number;
  pairCount: number;
  descVi: string;
  descEn: string;
}

export const FLOW_DIFFICULTIES: FlowDifficultyMeta[] = [
  {
    id: 'easy',
    labelVi: 'Dễ',
    labelEn: 'Easy',
    size: 5,
    pairCount: 4,
    descVi: 'Lưới 5×5 • 4–5 cặp màu • Làm quen nối dòng chảy kín lưới',
    descEn: '5×5 grid • 4–5 color pairs • Master full-board flow logic',
  },
  {
    id: 'medium',
    labelVi: 'TB',
    labelEn: 'Medium',
    size: 6,
    pairCount: 5,
    descVi: 'Lưới 6×6 • 5 cặp màu • Tư duy chừa lối cho đường dài',
    descEn: '6×6 grid • 5 color pairs • Plan corridors around corners',
  },
  {
    id: 'hard',
    labelVi: 'Khó',
    labelEn: 'Hard',
    size: 7,
    pairCount: 6,
    descVi: 'Lưới 7×7 • 6 cặp màu • Đan xen nhiều nhánh đối xứng',
    descEn: '7×7 grid • 6 color pairs • Interlocking multi-branch paths',
  },
  {
    id: 'expert',
    labelVi: 'Chuyên gia',
    labelEn: 'Expert',
    size: 8,
    pairCount: 7,
    descVi: 'Lưới 8×8 • 7 cặp màu • Kiểm soát không gian biên & tâm',
    descEn: '8×8 grid • 7 color pairs • Tight perimeter & center routing',
  },
  {
    id: 'master',
    labelVi: 'Siêu Trí tuệ',
    labelEn: 'Master',
    size: 9,
    pairCount: 8,
    descVi: 'Lưới 9×9 • 8 cặp màu • Thử thách đỉnh cao 81 ô liên kết',
    descEn: '9×9 grid • 8 color pairs • Ultimate 81-cell full matrix',
  },
];

const FLOW_PALETTE: FlowColorTheme[] = [
  { id: 'red', nameVi: 'Đỏ', nameEn: 'Red', hex: '#ef4444', glow: 'rgba(239,68,68,0.45)' },
  { id: 'blue', nameVi: 'Xanh dương', nameEn: 'Blue', hex: '#3b82f6', glow: 'rgba(59,130,246,0.45)' },
  { id: 'green', nameVi: 'Xanh lá', nameEn: 'Green', hex: '#22c55e', glow: 'rgba(34,197,94,0.45)' },
  { id: 'yellow', nameVi: 'Vàng', nameEn: 'Yellow', hex: '#eab308', glow: 'rgba(234,179,8,0.45)' },
  { id: 'orange', nameVi: 'Cam', nameEn: 'Orange', hex: '#f97316', glow: 'rgba(249,115,22,0.45)' },
  { id: 'purple', nameVi: 'Tím', nameEn: 'Purple', hex: '#a855f7', glow: 'rgba(168,85,247,0.45)' },
  { id: 'cyan', nameVi: 'Ngọc lam', nameEn: 'Cyan', hex: '#06b6d4', glow: 'rgba(6,182,212,0.45)' },
  { id: 'pink', nameVi: 'Hồng', nameEn: 'Pink', hex: '#ec4899', glow: 'rgba(236,72,153,0.45)' },
];

const coordEq = (a: GridCoord, b: GridCoord): boolean =>
  a.r === b.r && a.c === b.c;

const isOrthogonalNeighbor = (a: GridCoord, b: GridCoord): boolean =>
  Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

const cellKey = (r: number, c: number): string => `${r},${c}`;

// Classic 5x5 starter puzzle matching the reference image (/assets/aistudio/image_224a2d4c.png)
const createSignatureEasyPuzzle = (): FlowPuzzle => {
  const redSol: GridCoord[] = [
    { r: 0, c: 0 },
    { r: 0, c: 1 },
    { r: 0, c: 2 },
    { r: 1, c: 2 },
    { r: 1, c: 1 },
    { r: 1, c: 0 },
    { r: 2, c: 0 },
    { r: 2, c: 1 },
    { r: 2, c: 2 },
    { r: 2, c: 3 },
    { r: 1, c: 3 },
    { r: 0, c: 3 },
  ];
  const blueSol: GridCoord[] = [
    { r: 0, c: 4 },
    { r: 1, c: 4 },
    { r: 2, c: 4 },
  ];
  const greenSol: GridCoord[] = [
    { r: 3, c: 1 },
    { r: 3, c: 2 },
    { r: 3, c: 3 },
    { r: 3, c: 4 },
  ];
  const yellowSol: GridCoord[] = [
    { r: 3, c: 0 },
    { r: 4, c: 0 },
    { r: 4, c: 1 },
    { r: 4, c: 2 },
    { r: 4, c: 3 },
    { r: 4, c: 4 },
  ];

  const sols = [redSol, blueSol, greenSol, yellowSol];
  const pairs: FlowPairEndpoints[] = sols.map((seg, idx) => ({
    color: FLOW_PALETTE[idx],
    a: seg[0],
    b: seg[seg.length - 1],
  }));
  const solutions: Record<string, GridCoord[]> = {};
  sols.forEach((seg, idx) => {
    solutions[FLOW_PALETTE[idx].id] = seg;
  });

  return {
    id: `flow-signature-easy-${Date.now()}`,
    difficulty: 'easy',
    size: 5,
    pairs,
    solutions,
  };
};

// Procedural 100%-solvable Hamiltonian-partition Flow Puzzle Generator
const generateFlowPuzzle = (difficulty: FlowDifficulty): FlowPuzzle => {
  const meta =
    FLOW_DIFFICULTIES.find((d) => d.id === difficulty) ?? FLOW_DIFFICULTIES[0];
  const { size, pairCount } = meta;
  const total = size * size;

  const toIdx = (r: number, c: number) => r * size + c;
  const toRc = (i: number): GridCoord => ({
    r: Math.floor(i / size),
    c: i % size,
  });
  const getNeighbors = (i: number): number[] => {
    const { r, c } = toRc(i);
    const out: number[] = [];
    if (r > 0) out.push(toIdx(r - 1, c));
    if (r < size - 1) out.push(toIdx(r + 1, c));
    if (c > 0) out.push(toIdx(r, c - 1));
    if (c < size - 1) out.push(toIdx(r, c + 1));
    return out;
  };

  for (let outerTry = 0; outerTry < 30; outerTry++) {
    // 1. Initialize serpentine Hamiltonian path
    const path: number[] = [];
    for (let r = 0; r < size; r++) {
      if (r % 2 === 0) {
        for (let c = 0; c < size; c++) path.push(toIdx(r, c));
      } else {
        for (let c = size - 1; c >= 0; c--) path.push(toIdx(r, c));
      }
    }

    // 2. Randomize with backbite moves so paths wind organically in 2D
    const steps = size * size * 14;
    for (let s = 0; s < steps; s++) {
      const fromStart = Math.random() < 0.5;
      const tip = fromStart ? path[0] : path[path.length - 1];
      const nbrs = getNeighbors(tip);
      const pick = nbrs[Math.floor(Math.random() * nbrs.length)];
      const pos = path.indexOf(pick);
      if (fromStart) {
        if (pos > 1) {
          let l = 0;
          let r = pos - 1;
          while (l < r) {
            const tmp = path[l];
            path[l] = path[r];
            path[r] = tmp;
            l++;
            r--;
          }
        }
      } else if (pos < path.length - 2) {
        let l = pos + 1;
        let r = path.length - 1;
        while (l < r) {
          const tmp = path[l];
          path[l] = path[r];
          path[r] = tmp;
          l++;
          r--;
        }
      }
    }

    // 3. Slice into pairCount valid segments (length >= 3, non-adjacent endpoints)
    for (let cutTry = 0; cutTry < 35; cutTry++) {
      const cuts = new Set<number>();
      for (
        let attempt = 0;
        attempt < pairCount * 12 && cuts.size < pairCount - 1;
        attempt++
      ) {
        cuts.add(3 + Math.floor(Math.random() * (total - 6)));
      }
      if (cuts.size < pairCount - 1) continue;

      const pts = [0, ...Array.from(cuts).sort((a, b) => a - b), total];
      const segs: number[][] = [];
      let valid = true;

      for (let k = 0; k < pts.length - 1; k++) {
        const seg = path.slice(pts[k], pts[k + 1]);
        if (seg.length < 3) {
          valid = false;
          break;
        }
        const startRc = toRc(seg[0]);
        const endRc = toRc(seg[seg.length - 1]);
        if (
          Math.abs(startRc.r - endRc.r) + Math.abs(startRc.c - endRc.c) <= 1
        ) {
          valid = false;
          break;
        }
        segs.push(seg);
      }

      if (valid && segs.length === pairCount) {
        const pairs: FlowPairEndpoints[] = [];
        const solutions: Record<string, GridCoord[]> = {};
        segs.forEach((seg, idx) => {
          const theme = FLOW_PALETTE[idx % FLOW_PALETTE.length];
          const coords = seg.map(toRc);
          pairs.push({
            color: theme,
            a: coords[0],
            b: coords[coords.length - 1],
          });
          solutions[theme.id] = coords;
        });

        return {
          id: `flow-${difficulty}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          difficulty,
          size,
          pairs,
          solutions,
        };
      }
    }
  }

  return createSignatureEasyPuzzle();
};

// ============================================================================
// RECORDS STORAGE HELPERS (TOP 3 PER DIFFICULTY)
// ============================================================================
const RECORDS_STORAGE_KEY = 'flow_connect_records_v1';
const TOP_RECORDS_PER_LEVEL = 3;

interface FlowRecord {
  id: string;
  difficulty: FlowDifficulty;
  size: number;
  timeMs: number;
  moves: number;
  hintsUsed: number;
  createdAt: number;
}

const trimTop3PerDifficulty = (records: FlowRecord[]): FlowRecord[] => {
  const grouped = new Map<FlowDifficulty, FlowRecord[]>();
  for (const r of records) {
    const list = grouped.get(r.difficulty) ?? [];
    list.push(r);
    grouped.set(r.difficulty, list);
  }
  const kept: FlowRecord[] = [];
  for (const list of grouped.values()) {
    list.sort((a, b) => a.timeMs - b.timeMs || a.moves - b.moves);
    kept.push(...list.slice(0, TOP_RECORDS_PER_LEVEL));
  }
  kept.sort((a, b) => a.timeMs - b.timeMs || b.createdAt - a.createdAt);
  return kept;
};

const loadRecords = (): FlowRecord[] => {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return trimTop3PerDifficulty(parsed);
  } catch {
    return [];
  }
};

const formatDurationClock = (ms: number): string => {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
};

// ============================================================================
// COMPONENT: FlowPage
// ============================================================================
interface FlowPageProps {
  onBack: () => void;
}

type GameStatus = 'idle' | 'running' | 'paused' | 'completed';

export const FlowPage: React.FC<FlowPageProps> = ({ onBack }) => {
  const { language, tr } = useLanguage();
  const isVi = language === 'vi';

  const [difficulty, setDifficulty] = useState<FlowDifficulty>('easy');
  const [puzzle, setPuzzle] = useState<FlowPuzzle>(() =>
    createSignatureEasyPuzzle()
  );

  // User drawn paths keyed by colorId
  const [paths, setPaths] = useState<Record<string, GridCoord[]>>({});
  const [activeColorId, setActiveColorId] = useState<string | null>(null);
  const [dragMadeChange, setDragMadeChange] = useState<boolean>(false);

  const [status, setStatus] = useState<GameStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [moves, setMoves] = useState<number>(0);
  const [hintsUsed, setHintsUsed] = useState<number>(0);

  const [isSoundOn, setIsSoundOn] = useState<boolean>(true);
  const [records, setRecords] = useState<FlowRecord[]>(() => loadRecords());
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | FlowDifficulty>(
    'all'
  );
  const [isGuideModalOpen, setIsGuideModalOpen] = useState<boolean>(false);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const accumulatedRef = useRef<number>(0);

  const diffMeta = useMemo(
    () =>
      FLOW_DIFFICULTIES.find((d) => d.id === difficulty) ??
      FLOW_DIFFICULTIES[0],
    [difficulty]
  );

  // Map endpoint cell key -> colorId
  const endpointLookup = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of puzzle.pairs) {
      m.set(cellKey(p.a.r, p.a.c), p.color.id);
      m.set(cellKey(p.b.r, p.b.c), p.color.id);
    }
    return m;
  }, [puzzle.pairs]);

  const colorThemeMap = useMemo(() => {
    const m = new Map<string, FlowColorTheme>();
    for (const p of puzzle.pairs) {
      m.set(p.color.id, p.color);
    }
    return m;
  }, [puzzle.pairs]);

  // Occupancy map: cellKey -> { colorId, index }
  const occupancyMap = useMemo(() => {
    const m = new Map<string, { colorId: string; index: number }>();
    for (const [colorId, seq] of Object.entries(paths)) {
      seq.forEach((pt, index) => {
        m.set(cellKey(pt.r, pt.c), { colorId, index });
      });
    }
    return m;
  }, [paths]);

  // Check completion status of each pair
  const completedColors = useMemo(() => {
    const set = new Set<string>();
    for (const p of puzzle.pairs) {
      const seq = paths[p.color.id];
      if (!seq || seq.length < 2) continue;
      const first = seq[0];
      const last = seq[seq.length - 1];
      const matchesForward = coordEq(first, p.a) && coordEq(last, p.b);
      const matchesBackward = coordEq(first, p.b) && coordEq(last, p.a);
      if (matchesForward || matchesBackward) {
        set.add(p.color.id);
      }
    }
    return set;
  }, [paths, puzzle.pairs]);

  const totalCells = puzzle.size * puzzle.size;
  const filledCellsCount = useMemo(() => {
    const uniqueCells = new Set<string>();
    for (const p of puzzle.pairs) {
      uniqueCells.add(cellKey(p.a.r, p.a.c));
      uniqueCells.add(cellKey(p.b.r, p.b.c));
    }
    for (const seq of Object.values(paths)) {
      for (const pt of seq) {
        uniqueCells.add(cellKey(pt.r, pt.c));
      }
    }
    return uniqueCells.size;
  }, [paths, puzzle.pairs]);

  const allPairsConnected = completedColors.size === puzzle.pairs.length;
  const isBoardFull = filledCellsCount === totalCells;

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
      setElapsedMs(
        accumulatedRef.current + (performance.now() - startTimeRef.current)
      );
    }, 30);
  }, [stopTimer]);

  useEffect(() => {
    return () => stopTimer();
  }, [stopTimer]);

  const startNewPuzzle = useCallback(
    (targetDiff: FlowDifficulty, forceRandom: boolean = true) => {
      stopTimer();
      accumulatedRef.current = 0;
      setElapsedMs(0);
      setPaths({});
      setActiveColorId(null);
      setDragMadeChange(false);
      setMoves(0);
      setHintsUsed(0);
      setStatus('idle');
      setIsNewRecord(false);
      setDifficulty(targetDiff);
      setPuzzle(
        !forceRandom && targetDiff === 'easy'
          ? createSignatureEasyPuzzle()
          : generateFlowPuzzle(targetDiff)
      );
    },
    [stopTimer]
  );

  const resetBoardOnly = useCallback(() => {
    stopTimer();
    accumulatedRef.current = 0;
    setElapsedMs(0);
    setPaths({});
    setActiveColorId(null);
    setDragMadeChange(false);
    setMoves(0);
    setStatus('idle');
    setIsNewRecord(false);
  }, [stopTimer]);

  // Trigger Victory when all pairs connected & board is 100% covered
  const handleVictory = useCallback(
    (finalTimeMs: number, finalMoves: number) => {
      stopTimer();
      setStatus('completed');
      setActiveColorId(null);
      setElapsedMs(finalTimeMs);

      if (isSoundOn) {
        playSpeakerChime('correct');
      }

      const existingForDiff = records.filter(
        (r) => r.difficulty === puzzle.difficulty
      );
      const fastestBefore =
        existingForDiff.length > 0
          ? Math.min(...existingForDiff.map((r) => r.timeMs))
          : Infinity;
      const beatBest = finalTimeMs < fastestBefore;
      setIsNewRecord(beatBest);

      const newRec: FlowRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        difficulty: puzzle.difficulty,
        size: puzzle.size,
        timeMs: finalTimeMs,
        moves: finalMoves,
        hintsUsed,
        createdAt: Date.now(),
      };
      const updated = trimTop3PerDifficulty([...records, newRec]);
      setRecords(updated);
      try {
        localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
    },
    [stopTimer, isSoundOn, records, puzzle, hintsUsed]
  );

  // Watch for board win condition automatically
  useEffect(() => {
    if (
      status !== 'completed' &&
      allPairsConnected &&
      isBoardFull &&
      activeColorId === null
    ) {
      const finalTime =
        status === 'running'
          ? accumulatedRef.current + (performance.now() - startTimeRef.current)
          : elapsedMs;
      handleVictory(finalTime, moves);
    }
  }, [
    allPairsConnected,
    isBoardFull,
    status,
    activeColorId,
    elapsedMs,
    moves,
    handleVictory,
  ]);

  // Convert client pointer to grid coordinate
  const clientToGridCoord = useCallback(
    (clientX: number, clientY: number): GridCoord | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const relX = clientX - rect.left;
      const relY = clientY - rect.top;
      if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) {
        return null;
      }
      const c = Math.min(
        puzzle.size - 1,
        Math.max(0, Math.floor((relX / rect.width) * puzzle.size))
      );
      const r = Math.min(
        puzzle.size - 1,
        Math.max(0, Math.floor((relY / rect.height) * puzzle.size))
      );
      return { r, c };
    },
    [puzzle.size]
  );

  const ensureTimerRunning = useCallback(() => {
    if (status === 'idle') {
      setStatus('running');
      accumulatedRef.current = 0;
      startTimer();
    }
  }, [status, startTimer]);

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (status === 'completed' || status === 'paused') return;
    const cell = clientToGridCoord(e.clientX, e.clientY);
    if (!cell) return;

    const k = cellKey(cell.r, cell.c);
    const epColor = endpointLookup.get(k);

    if (epColor) {
      // Starting from an endpoint resets that color's pipe to [cell]
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      ensureTimerRunning();
      setActiveColorId(epColor);
      setDragMadeChange(false);
      setPaths((prev) => ({
        ...prev,
        [epColor]: [cell],
      }));
      return;
    }

    // Starting from an already-drawn pipe cell resumes from that cell
    const occ = occupancyMap.get(k);
    if (occ) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      ensureTimerRunning();
      setActiveColorId(occ.colorId);
      setDragMadeChange(false);
      setPaths((prev) => {
        const curSeq = prev[occ.colorId] ?? [];
        return {
          ...prev,
          [occ.colorId]: curSeq.slice(0, occ.index + 1),
        };
      });
    }
  };

  // Advance active pipe step-by-step onto neighbor target cell
  const stepActivePipeTo = useCallback(
    (target: GridCoord) => {
      if (!activeColorId) return;

      setPaths((prev) => {
        const currentSeq = prev[activeColorId];
        if (!currentSeq || currentSeq.length === 0) return prev;

        const tail = currentSeq[currentSeq.length - 1];
        if (coordEq(tail, target)) return prev;

        // Check if target is already inside THIS color's current sequence -> backtrack!
        const existingSelfIdx = currentSeq.findIndex((p) => coordEq(p, target));
        if (existingSelfIdx !== -1) {
          setDragMadeChange(true);
          return {
            ...prev,
            [activeColorId]: currentSeq.slice(0, existingSelfIdx + 1),
          };
        }

        // If current pipe already reached BOTH endpoints of activeColorId, stop extending!
        const pair = puzzle.pairs.find((p) => p.color.id === activeColorId);
        if (pair && currentSeq.length >= 2) {
          const head = currentSeq[0];
          const isComplete =
            (coordEq(head, pair.a) && coordEq(tail, pair.b)) ||
            (coordEq(head, pair.b) && coordEq(tail, pair.a));
          if (isComplete) return prev;
        }

        // Must be orthogonal neighbor
        if (!isOrthogonalNeighbor(tail, target)) return prev;

        // Cannot step onto another color's endpoint dot!
        const targetKey = cellKey(target.r, target.c);
        const epColor = endpointLookup.get(targetKey);
        if (epColor && epColor !== activeColorId) {
          return prev;
        }

        // Check if another color's pipe occupies target cell -> cleanly cut other pipe before target
        const nextState: Record<string, GridCoord[]> = { ...prev };
        for (const [otherColor, otherSeq] of Object.entries(prev)) {
          if (otherColor === activeColorId) continue;
          const hitIdx = otherSeq.findIndex((p) => coordEq(p, target));
          if (hitIdx !== -1) {
            nextState[otherColor] = otherSeq.slice(0, hitIdx);
          }
        }

        nextState[activeColorId] = [...currentSeq, target];
        setDragMadeChange(true);

        // Play subtle sound when connecting pair endpoints
        if (
          pair &&
          ((coordEq(currentSeq[0], pair.a) && coordEq(target, pair.b)) ||
            (coordEq(currentSeq[0], pair.b) && coordEq(target, pair.a)))
        ) {
          if (isSoundOn) playSpeakerChime('correct');
        }

        return nextState;
      });
    },
    [activeColorId, puzzle.pairs, endpointLookup, isSoundOn]
  );

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeColorId || status === 'completed' || status === 'paused') return;
    const cell = clientToGridCoord(e.clientX, e.clientY);
    if (!cell) return;

    const currentSeq = paths[activeColorId];
    if (!currentSeq || currentSeq.length === 0) return;
    const tail = currentSeq[currentSeq.length - 1];
    if (coordEq(tail, cell)) return;

    if (isOrthogonalNeighbor(tail, cell)) {
      stepActivePipeTo(cell);
      return;
    }

    // Fast-drag orthogonal bridge if user swept diagonally across a corner in 1 frame
    const dr = cell.r - tail.r;
    const dc = cell.c - tail.c;
    if (Math.abs(dr) + Math.abs(dc) === 2) {
      const candidates: GridCoord[] = [
        { r: tail.r + Math.sign(dr), c: tail.c },
        { r: tail.r, c: tail.c + Math.sign(dc) },
      ];
      // Prefer empty or unobstructed intermediate cell
      const cleanBridge = candidates.find((mid) => {
        const mk = cellKey(mid.r, mid.c);
        const ep = endpointLookup.get(mk);
        if (ep && ep !== activeColorId) return false;
        return !occupancyMap.has(mk);
      });
      if (cleanBridge) {
        stepActivePipeTo(cleanBridge);
      }
    }
  };

  const finishActiveDrag = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (activeColorId) {
      if (dragMadeChange) {
        setMoves((m) => m + 1);
      }
      setActiveColorId(null);
      setDragMadeChange(false);
    }
    if (e) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
  };

  // Hint: completes one unsolved (or non-optimal blocking) color pipe cleanly using verified solution
  const handleHint = () => {
    if (status === 'completed' || status === 'paused') return;
    ensureTimerRunning();

    const coordsEqualSeq = (a?: GridCoord[], b?: GridCoord[]): boolean => {
      if (!a || !b || a.length !== b.length) return false;
      const forward = a.every((pt, idx) => coordEq(pt, b[idx]));
      if (forward) return true;
      return a.every((pt, idx) => coordEq(pt, b[b.length - 1 - idx]));
    };

    // Prefer first incomplete color, otherwise first color differing from solution
    let targetColorId: string | null = null;
    for (const p of puzzle.pairs) {
      if (!completedColors.has(p.color.id)) {
        targetColorId = p.color.id;
        break;
      }
    }
    if (!targetColorId) {
      for (const p of puzzle.pairs) {
        if (!coordsEqualSeq(paths[p.color.id], puzzle.solutions[p.color.id])) {
          targetColorId = p.color.id;
          break;
        }
      }
    }
    if (!targetColorId) return;

    const solSeq = puzzle.solutions[targetColorId];
    if (!solSeq) return;

    const solCellSet = new Set(solSeq.map((pt) => cellKey(pt.r, pt.c)));

    setPaths((prev) => {
      const next: Record<string, GridCoord[]> = {};
      for (const [cid, seq] of Object.entries(prev)) {
        if (cid === targetColorId) continue;
        // Trim any conflicting cells from other pipes
        const firstConflict = seq.findIndex((pt) =>
          solCellSet.has(cellKey(pt.r, pt.c))
        );
        next[cid] = firstConflict === -1 ? seq : seq.slice(0, firstConflict);
      }
      next[targetColorId] = [...solSeq];
      return next;
    });

    setHintsUsed((h) => h + 1);
    setMoves((m) => m + 1);
    if (isSoundOn) playSpeakerChime('correct');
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

  const cellUnit = 100;
  const svgSize = puzzle.size * cellUnit;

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
          {isVisualGuideButtonVisible('FlowPage') && (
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
                startNewPuzzle(difficulty, true);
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
            onClick={() => startNewPuzzle(difficulty, true)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 hover:border-cyan-300 text-cyan-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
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

      {/* Main Flow Arena Card */}
      <div className="rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-slate-950/95 p-3.5 sm:p-5 shadow-2xl relative overflow-hidden space-y-3.5">
        {/* Header & 5 Difficulty Tiers */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/40 shrink-0">
              <Waypoints className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="font-extrabold text-white text-base sm:text-xl leading-snug tracking-tight">
                {tr('Flow — Nối Điểm Màu', 'Flow — Color Pipe Connect')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                {isVi ? diffMeta.descVi : diffMeta.descEn}
              </p>
            </div>
          </div>

          {/* 5 Difficulty Segmented Selector */}
          <div className="flex flex-nowrap items-center justify-between sm:justify-start gap-0.5 sm:gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-700/80 w-full lg:w-auto overflow-x-auto">
            {FLOW_DIFFICULTIES.map((lvl) => {
              const active = difficulty === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => startNewPuzzle(lvl.id, lvl.id !== 'easy')}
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

        {/* Live Telemetry & Stats Bar (Difficulty Badge, Time, Moves, Pair/Fill Progress, Best) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold">
              {isVi ? diffMeta.labelVi : diffMeta.labelEn} ({puzzle.size}×{puzzle.size})
            </span>

            <span className="px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-200 font-semibold tabular-nums">
              {tr('Cặp màu', 'Pairs')}: {completedColors.size}/{puzzle.pairs.length}
            </span>

            <span className="px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-200 font-semibold tabular-nums">
              {tr('Lấp kín', 'Grid')}: {Math.round((filledCellsCount / totalCells) * 100)}%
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

        {/* Ready Gate (idle) OR Victory Screen OR Interactive Flow Board */}
        {status === 'idle' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-cyan-500/35 p-6 sm:p-10 text-center space-y-5 animate-in fade-in duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
              <Waypoints className="w-11 h-11" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                {tr('Sẵn sàng thử thách?', 'Ready for the Challenge?')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Cấp độ: ${diffMeta.labelVi} (${puzzle.size}×${puzzle.size}) · ${puzzle.pairs.length} cặp màu`
                  : `Level: ${diffMeta.labelEn} (${puzzle.size}×${puzzle.size}) · ${puzzle.pairs.length} color pairs`}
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
          <div className="rounded-3xl bg-slate-950/90 border border-cyan-500/45 p-6 sm:p-10 text-center space-y-5 animate-in zoom-in-95 duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300">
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
                {tr('Hoàn Thành Flow!', 'Flow Completed!')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Cấp độ ${diffMeta.labelVi} (${puzzle.size}×${puzzle.size}) · Thời gian: ${formatDurationClock(elapsedMs)} · Lượt đi: ${moves} · Gợi ý: ${hintsUsed}`
                  : `${diffMeta.labelEn} (${puzzle.size}×${puzzle.size}) · Time: ${formatDurationClock(elapsedMs)} · Moves: ${moves} · Hints: ${hintsUsed}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => startNewPuzzle(difficulty, true)}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-cyan-500/25 active:scale-95 transition-all cursor-pointer"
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
            {/* Dark Charcoal Grid Frame inspired by user's Flow screenshot */}
            <div className="relative w-full max-w-[440px] rounded-2xl sm:rounded-3xl bg-[#181920] border border-slate-700/70 p-3 sm:p-4 shadow-2xl">
              {/* Pause Overlay */}
              {status === 'paused' && (
                <div className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4 rounded-2xl sm:rounded-3xl">
                  <Pause className="w-10 h-10 text-cyan-300" />
                  <p className="text-base sm:text-lg font-bold text-white">
                    {tr('Trò chơi đang tạm dừng', 'Game Paused')}
                  </p>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>{tr('Tiếp tục chơi', 'Resume Game')}</span>
                  </button>
                </div>
              )}

              {/* Interactive Square Board */}
              <div
                ref={boardRef}
                onPointerDown={handleBoardPointerDown}
                onPointerMove={handleBoardPointerMove}
                onPointerUp={finishActiveDrag}
                onPointerCancel={finishActiveDrag}
                className="relative w-full aspect-square bg-[#121318] rounded-xl border border-slate-700/80 overflow-hidden touch-none select-none cursor-pointer"
              >
                {/* Grid Cells Layer */}
                <div
                  className="grid w-full h-full"
                  style={{
                    gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${puzzle.size}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: totalCells }).map((_, idx) => {
                    const r = Math.floor(idx / puzzle.size);
                    const c = idx % puzzle.size;
                    const k = cellKey(r, c);
                    const occ = occupancyMap.get(k);
                    const epColor = endpointLookup.get(k);
                    const tintColorId = epColor ?? occ?.colorId;
                    const theme = tintColorId
                      ? colorThemeMap.get(tintColorId)
                      : undefined;

                    return (
                      <div
                        key={k}
                        className="border border-slate-700/45 transition-colors duration-100"
                        style={{
                          backgroundColor: theme
                            ? `${theme.hex}18`
                            : 'transparent',
                        }}
                      />
                    );
                  })}
                </div>

                {/* SVG Pipe & Endpoint Nodes Overlay */}
                <svg
                  viewBox={`0 0 ${svgSize} ${svgSize}`}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {/* Drawn Pipes Layer */}
                  {puzzle.pairs.map((pair) => {
                    const seq = paths[pair.color.id];
                    if (!seq || seq.length < 2) return null;
                    const pointsAttr = seq
                      .map(
                        (pt) =>
                          `${pt.c * cellUnit + cellUnit / 2},${pt.r * cellUnit + cellUnit / 2}`
                      )
                      .join(' ');
                    return (
                      <g key={`pipe-${pair.color.id}`}>
                        <polyline
                          points={pointsAttr}
                          fill="none"
                          stroke={pair.color.hex}
                          strokeWidth={40}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={0.96}
                        />
                        <polyline
                          points={pointsAttr}
                          fill="none"
                          stroke="#ffffff"
                          strokeOpacity={0.18}
                          strokeWidth={12}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    );
                  })}

                  {/* Endpoint Dots Layer */}
                  {puzzle.pairs.map((pair) => {
                    const isSolved = completedColors.has(pair.color.id);
                    const isActive = activeColorId === pair.color.id;
                    return [pair.a, pair.b].map((pt, endIdx) => {
                      const cx = pt.c * cellUnit + cellUnit / 2;
                      const cy = pt.r * cellUnit + cellUnit / 2;
                      return (
                        <g key={`dot-${pair.color.id}-${endIdx}`}>
                          {(isActive || isSolved) && (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={36}
                              fill={pair.color.glow}
                            />
                          )}
                          <circle
                            cx={cx}
                            cy={cy}
                            r={29}
                            fill={pair.color.hex}
                            stroke="#ffffff"
                            strokeWidth={2.5}
                            strokeOpacity={0.9}
                          />
                        </g>
                      );
                    });
                  })}
                </svg>
              </div>

              {/* Notice if all pairs connected but empty squares remain */}
              {allPairsConnected && !isBoardFull && (
                <div className="mt-3 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs font-semibold text-center">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>
                    {isVi
                      ? `Đã nối đủ cặp màu! Hãy lấp kín ${totalCells - filledCellsCount} ô trống còn lại.`
                      : `All pairs connected! Cover the remaining ${totalCells - filledCellsCount} empty cells.`}
                  </span>
                </div>
              )}

              {/* Bottom Tactile Control Buttons (matching Hint + Reset from screenshot) */}
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={resetBoardOnly}
                  disabled={Object.keys(paths).length === 0}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-4 h-4 text-cyan-300" />
                  <span>{tr('Làm lại', 'Reset')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleHint}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 hover:text-white text-xs font-extrabold transition-all cursor-pointer active:scale-95"
                >
                  <Lightbulb className="w-4 h-4 text-amber-300" />
                  <span>
                    {tr('Gợi ý', 'Hint')} ({hintsUsed})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => startNewPuzzle(difficulty, true)}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 hover:text-white text-xs font-bold transition-all cursor-pointer active:scale-95"
                >
                  <RefreshCw className="w-4 h-4 text-cyan-300" />
                  <span>{tr('Ván mới', 'New Puzzle')}</span>
                </button>
              </div>
            </div>

            {/* Completed Pairs Status Chips */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-md">
              {puzzle.pairs.map((p) => {
                const done = completedColors.has(p.color.id);
                return (
                  <span
                    key={p.color.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold transition-all ${
                      done
                        ? 'bg-slate-900 border-emerald-500/50 text-emerald-300'
                        : 'bg-slate-950/80 border-slate-800 text-slate-400'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.color.hex }}
                    />
                    <span>{isVi ? p.color.nameVi : p.color.nameEn}</span>
                    {done && <Check className="w-3 h-3 text-emerald-400" />}
                  </span>
                );
              })}
            </div>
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
            className="w-full max-w-lg rounded-3xl bg-slate-900 border border-cyan-500/40 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-cyan-400" />
                <h3 className="text-base sm:text-lg font-extrabold text-white">
                  {tr('Hướng dẫn chơi Flow', 'Flow Guide')}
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
                <strong className="text-cyan-300">
                  {tr('Mục tiêu:', 'Goal:')}
                </strong>{' '}
                {tr(
                  'Kéo đường nối các cặp chấm tròn cùng màu với nhau sao cho các đường ống không cắt nhau và lấp kín 100% số ô trên lưới.',
                  'Connect every matching color dot pair with pipes so no paths overlap or cross, filling 100% of the board.'
                )}
              </p>
              <p>
                <strong className="text-emerald-300">
                  {tr('Cách chơi:', 'Controls:')}
                </strong>{' '}
                {tr(
                  'Chạm giữ vào một chấm tròn (hoặc đoạn ống đang vẽ) rồi kéo liên tục sang các ô kề ngang/dọc để nối đến chấm cùng màu.',
                  'Touch and drag from a colored dot (or existing pipe tip) across adjacent horizontal/vertical cells to reach its twin dot.'
                )}
              </p>
              <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-300">
                  {tr('Mẹo chơi nhanh:', 'Pro Tip:')}
                </div>
                <p className="text-xs text-slate-300">
                  {tr(
                    'Ưu tiên nối các chấm nằm sát cạnh biên và góc lưới trước; kéo đè qua ống màu khác sẽ tự động ngắt ống đó để bạn đổi hướng tức thì.',
                    'Route corner and edge dots first to avoid trapping inner colors; crossing another pipe cleanly cuts it so you can reroute right away.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-extrabold cursor-pointer active:scale-95"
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
                  <span>{tr('Top 3 Kỷ Lục Flow', 'Flow Top 3 Records')}</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {tr(
                    'Top 3 thành tích nhanh nhất theo từng cấp độ Flow',
                    'Top 3 fastest completion records per Flow difficulty'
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
                {FLOW_DIFFICULTIES.map((d) => (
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
                    'Chưa có lịch sử hoàn thành ở cấp độ này. Hãy giải một ván để lưu kỷ lục!',
                    'No completed runs yet for this level. Solve a puzzle to set your record!'
                  )}
                </div>
              ) : (
                filteredHistory.map((item, index) => {
                  const lvlMeta = FLOW_DIFFICULTIES.find(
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
                        <span className="font-bold text-cyan-300">
                          {isVi ? lvlMeta?.labelVi : lvlMeta?.labelEn} ({item.size}×{item.size})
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
