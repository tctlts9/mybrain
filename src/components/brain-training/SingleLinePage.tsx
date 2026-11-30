/**
 * ============================================================================
 * FILE: SingleLinePage.tsx — TRANG LUYỆN TẬP SINGLE LINE (VẼ MỘT NÉT)
 * ============================================================================
 * Công việc của file:
 * 1. Hiển thị trò chơi giải đố vẽ một nét liên tục (Eulerian Path / One-Stroke)
 *    với 5 cấp độ (Dễ, TB, Khó, Chuyên gia, Siêu Trí tuệ), mỗi cấp độ gồm
 *    5 màn hình học từ cơ bản tới nâng cao (tổng 25 màn đã kiểm chứng toán học).
 * 2. Hỗ trợ đồng thời kéo vuốt liên tục (Pointer Drag) và chạm từng đỉnh
 *    (Tap-to-Connect), tự động bắt đỉnh lân cận, hỗ trợ Hoàn tác / Làm lại.
 * 3. Tích hợp thuật toán tìm đường Euler thời gian thực cho tính năng Gợi ý
 *    thông minh, tự nhận diện ngõ cụt & dẫn đường cạnh tiếp theo hợp lệ.
 * 4. Bấm giờ chính xác, âm thanh phản hồi và lưu Top 3 kỷ lục nhanh nhất
 *    cùng tiến độ các màn đã giải theo từng cấp độ vào localStorage.
 * ============================================================================
 */
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  RotateCcw,
  Undo2,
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
  ChevronRight,
  Check,
  GitCommitHorizontal,
  AlertCircle,
} from 'lucide-react';
import { useLanguage } from '../../context/Translations';
import { playSpeakerChime } from '../../utils/MentalMathVoice';
import { isVisualGuideButtonVisible } from '../../config/buttonVisibility';

// ============================================================================
// TYPES, DIFFICULTY LEVELS & VERIFIED PUZZLE PACK (25 LEVELS)
// ============================================================================
export type SingleLineDifficulty =
  | 'easy'
  | 'medium'
  | 'hard'
  | 'expert'
  | 'master';

export interface SingleLineNode {
  id: string;
  x: number;
  y: number;
}

export interface SingleLineEdge {
  key: string;
  u: string;
  v: string;
}

export interface SingleLineLevelSpec {
  id: number;
  difficulty: SingleLineDifficulty;
  stageIndex: number; // 1..5 within difficulty
  nameVi: string;
  nameEn: string;
  nodes: SingleLineNode[];
  edges: SingleLineEdge[];
  edgeKeys: Set<string>;
  adj: Map<string, { to: string; key: string }[]>;
}

export interface SingleLineDifficultyMeta {
  id: SingleLineDifficulty;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}

export const SINGLE_LINE_DIFFICULTIES: SingleLineDifficultyMeta[] = [
  {
    id: 'easy',
    labelVi: 'Dễ',
    labelEn: 'Easy',
    descVi: '5 màn cơ bản • 6–11 nét • Làm quen quy tắc vẽ một nét',
    descEn: '5 starter levels • 6–11 strokes • Learn one-stroke fundamentals',
  },
  {
    id: 'medium',
    labelVi: 'TB',
    labelEn: 'Medium',
    descVi: '5 màn kinh điển • 13–14 nét • Định hướng điểm xuất phát',
    descEn: '5 classic levels • 13–14 strokes • Spot the right start vertex',
  },
  {
    id: 'hard',
    labelVi: 'Khó',
    labelEn: 'Hard',
    descVi: '5 màn đan lưới • 16–20 nét • Tư duy chu trình hình học',
    descEn: '5 lattice levels • 16–20 strokes • Multi-loop geometric deduction',
  },
  {
    id: 'expert',
    labelVi: 'Chuyên gia',
    labelEn: 'Expert',
    descVi: '5 màn phức hợp • 20–27 nét • Suy luận nhánh & cầu nối',
    descEn: '5 intricate levels • 20–27 strokes • Bridge & branch planning',
  },
  {
    id: 'master',
    labelVi: 'Siêu Trí tuệ',
    labelEn: 'Master',
    descVi: '5 màn đỉnh cao • 23–30 nét • Mạng lưới đa tầng thử thách',
    descEn: '5 master levels • 23–30 strokes • Dense multi-ring webs',
  },
];

export const makeEdgeKey = (u: string, v: string): string =>
  u < v ? `${u}|${v}` : `${v}|${u}`;

interface RawLevelSpec {
  id: number;
  difficulty: SingleLineDifficulty;
  stageIndex: number;
  nameVi: string;
  nameEn: string;
  nodes: [string, number, number][];
  edges: [string, string][];
}

const buildLevelSpec = (raw: RawLevelSpec): SingleLineLevelSpec => {
  const nodes: SingleLineNode[] = raw.nodes.map(([id, x, y]) => ({ id, x, y }));
  const edges: SingleLineEdge[] = [];
  const edgeKeys = new Set<string>();
  const adj = new Map<string, { to: string; key: string }[]>();
  nodes.forEach((n) => adj.set(n.id, []));

  for (const [u, v] of raw.edges) {
    const key = makeEdgeKey(u, v);
    if (edgeKeys.has(key)) continue;
    edgeKeys.add(key);
    edges.push({ key, u, v });
    adj.get(u)?.push({ to: v, key });
    adj.get(v)?.push({ to: u, key });
  }

  return {
    id: raw.id,
    difficulty: raw.difficulty,
    stageIndex: raw.stageIndex,
    nameVi: raw.nameVi,
    nameEn: raw.nameEn,
    nodes,
    edges,
    edgeKeys,
    adj,
  };
};

// All 25 geometric puzzles carefully designed & verified (0 or 2 odd-degree vertices)
const RAW_LEVELS: RawLevelSpec[] = [
  // ======================== EASY (1-5) ========================
  {
    id: 1,
    difficulty: 'easy',
    stageIndex: 1,
    nameVi: 'Ngôi Nhà Kinh Điển',
    nameEn: 'Classic House',
    nodes: [
      ['T', 200, 56],
      ['TL', 115, 146],
      ['TR', 285, 146],
      ['BL', 115, 282],
      ['BR', 285, 282],
    ],
    edges: [
      ['TL', 'T'],
      ['T', 'TR'],
      ['TL', 'TR'],
      ['TL', 'BL'],
      ['TR', 'BR'],
      ['BL', 'BR'],
      ['TL', 'BR'],
      ['TR', 'BL'],
    ],
  },
  {
    id: 2,
    difficulty: 'easy',
    stageIndex: 2,
    nameVi: 'Phong Bì Mở',
    nameEn: 'Open Envelope',
    nodes: [
      ['TL', 105, 108],
      ['TR', 295, 108],
      ['M', 200, 190],
      ['BL', 105, 278],
      ['BR', 295, 278],
    ],
    edges: [
      ['TL', 'TR'],
      ['TR', 'M'],
      ['M', 'TL'],
      ['TL', 'BL'],
      ['BL', 'BR'],
      ['BR', 'TR'],
    ],
  },
  {
    id: 3,
    difficulty: 'easy',
    stageIndex: 3,
    nameVi: 'Đồng Hồ Cát',
    nameEn: 'Twin Hourglass',
    nodes: [
      ['T', 200, 48],
      ['TL', 105, 98],
      ['TR', 295, 98],
      ['C', 200, 182],
      ['BL', 105, 278],
      ['BR', 295, 278],
    ],
    edges: [
      ['T', 'TL'],
      ['T', 'TR'],
      ['TL', 'TR'],
      ['TL', 'C'],
      ['TR', 'C'],
      ['C', 'BL'],
      ['C', 'BR'],
      ['BL', 'BR'],
    ],
  },
  {
    id: 4,
    difficulty: 'easy',
    stageIndex: 4,
    nameVi: 'Viên Kim Cương Kép',
    nameEn: 'Double Diamond',
    nodes: [
      ['T', 200, 48],
      ['L', 85, 175],
      ['R', 315, 175],
      ['B', 200, 300],
      ['IT', 200, 120],
      ['IB', 200, 230],
    ],
    edges: [
      ['T', 'L'],
      ['L', 'B'],
      ['B', 'R'],
      ['R', 'T'],
      ['L', 'IT'],
      ['IT', 'R'],
      ['L', 'IB'],
      ['IB', 'R'],
      ['T', 'IT'],
      ['IT', 'IB'],
      ['IB', 'B'],
    ],
  },
  {
    id: 5,
    difficulty: 'easy',
    stageIndex: 5,
    nameVi: 'Mái Vòm Tam Giác',
    nameEn: 'Triple Arch',
    nodes: [
      ['L', 75, 265],
      ['ML', 135, 145],
      ['T', 200, 58],
      ['MR', 265, 145],
      ['R', 325, 265],
      ['B', 200, 265],
    ],
    edges: [
      ['L', 'ML'],
      ['ML', 'T'],
      ['T', 'MR'],
      ['MR', 'R'],
      ['R', 'B'],
      ['B', 'L'],
      ['ML', 'B'],
      ['MR', 'B'],
      ['ML', 'MR'],
    ],
  },

  // ======================== MEDIUM (6-10) ========================
  {
    id: 6,
    difficulty: 'medium',
    stageIndex: 1,
    nameVi: 'Ngôi Nhà Kim Cương',
    nameEn: 'Diamond Sanctuary',
    nodes: [
      ['T', 200, 48],
      ['ML', 92, 180],
      ['MR', 308, 180],
      ['BL', 128, 286],
      ['BR', 272, 286],
      ['P', 200, 126],
      ['IL', 128, 180],
      ['IR', 272, 180],
      ['M', 200, 180],
    ],
    edges: [
      ['T', 'ML'],
      ['ML', 'BL'],
      ['BL', 'BR'],
      ['BR', 'MR'],
      ['MR', 'T'],
      ['BL', 'IL'],
      ['IL', 'P'],
      ['P', 'IR'],
      ['IR', 'BR'],
      ['IL', 'M'],
      ['M', 'IR'],
      ['BL', 'M'],
      ['M', 'BR'],
    ],
  },
  {
    id: 7,
    difficulty: 'medium',
    stageIndex: 2,
    nameVi: 'Lục Giác Pha Lê',
    nameEn: 'Hexa Crystal',
    nodes: [
      ['T', 200, 46],
      ['TL', 98, 112],
      ['TR', 302, 112],
      ['BL', 98, 242],
      ['BR', 302, 242],
      ['B', 200, 304],
      ['C', 200, 177],
    ],
    edges: [
      ['T', 'TL'],
      ['TL', 'BL'],
      ['BL', 'B'],
      ['B', 'BR'],
      ['BR', 'TR'],
      ['TR', 'T'],
      ['TL', 'TR'],
      ['BL', 'BR'],
      ['T', 'C'],
      ['C', 'B'],
      ['TL', 'C'],
      ['C', 'BR'],
      ['TR', 'C'],
      ['C', 'BL'],
    ],
  },
  {
    id: 8,
    difficulty: 'medium',
    stageIndex: 3,
    nameVi: 'Cánh Bướm Lăng Kính',
    nameEn: 'Butterfly Prism',
    nodes: [
      ['TL', 95, 78],
      ['TR', 305, 78],
      ['L', 138, 178],
      ['R', 262, 178],
      ['BL', 95, 280],
      ['BR', 305, 280],
      ['T', 200, 122],
      ['B', 200, 235],
    ],
    edges: [
      ['TL', 'T'],
      ['T', 'TR'],
      ['TR', 'R'],
      ['R', 'BR'],
      ['BR', 'B'],
      ['B', 'BL'],
      ['BL', 'L'],
      ['L', 'TL'],
      ['T', 'L'],
      ['T', 'R'],
      ['B', 'L'],
      ['B', 'R'],
      ['T', 'B'],
    ],
  },
  {
    id: 9,
    difficulty: 'medium',
    stageIndex: 4,
    nameVi: 'Vương Miện Hai Tầng',
    nameEn: 'Royal Crown',
    nodes: [
      ['P1', 100, 82],
      ['P2', 200, 62],
      ['P3', 300, 82],
      ['V1', 150, 152],
      ['V2', 250, 152],
      ['BL', 100, 275],
      ['BM', 200, 275],
      ['BR', 300, 275],
    ],
    edges: [
      ['BL', 'P1'],
      ['P1', 'V1'],
      ['V1', 'P2'],
      ['P2', 'V2'],
      ['V2', 'P3'],
      ['P3', 'BR'],
      ['BL', 'BM'],
      ['BM', 'BR'],
      ['V1', 'V2'],
      ['V1', 'BM'],
      ['V2', 'BM'],
      ['P1', 'P2'],
      ['P2', 'P3'],
    ],
  },
  {
    id: 10,
    difficulty: 'medium',
    stageIndex: 5,
    nameVi: 'Khiên Ngũ Giác',
    nameEn: 'Pentagon Shield',
    nodes: [
      ['T', 200, 50],
      ['L', 85, 145],
      ['R', 315, 145],
      ['BL', 125, 285],
      ['BR', 275, 285],
      ['IL', 150, 165],
      ['IR', 250, 165],
      ['B', 200, 240],
    ],
    edges: [
      ['T', 'L'],
      ['L', 'BL'],
      ['BL', 'BR'],
      ['BR', 'R'],
      ['R', 'T'],
      ['T', 'IL'],
      ['T', 'IR'],
      ['IL', 'IR'],
      ['IL', 'B'],
      ['IR', 'B'],
      ['BL', 'B'],
      ['BR', 'B'],
      ['IL', 'BL'],
      ['IR', 'BR'],
    ],
  },

  // ======================== HARD (11-15) ========================
  {
    id: 11,
    difficulty: 'hard',
    stageIndex: 1,
    nameVi: 'Lưới Mái Vòm 3x3',
    nameEn: 'Gabled 3x3 Grid',
    nodes: [
      ['T', 200, 42],
      ['N00', 105, 98],
      ['N01', 200, 98],
      ['N02', 295, 98],
      ['N10', 105, 190],
      ['N11', 200, 190],
      ['N12', 295, 190],
      ['N20', 105, 282],
      ['N21', 200, 282],
      ['N22', 295, 282],
    ],
    edges: [
      ['T', 'N00'],
      ['T', 'N02'],
      ['N00', 'N01'],
      ['N01', 'N02'],
      ['N10', 'N11'],
      ['N11', 'N12'],
      ['N20', 'N21'],
      ['N21', 'N22'],
      ['N00', 'N10'],
      ['N10', 'N20'],
      ['N01', 'N11'],
      ['N11', 'N21'],
      ['N02', 'N12'],
      ['N12', 'N22'],
      ['N01', 'N10'],
      ['N12', 'N21'],
    ],
  },
  {
    id: 12,
    difficulty: 'hard',
    stageIndex: 2,
    nameVi: 'Lục Giác Tâm Kép',
    nameEn: 'Dual Hexa Core',
    nodes: [
      ['T', 200, 45],
      ['TL', 95, 112],
      ['TR', 305, 112],
      ['BL', 95, 244],
      ['BR', 305, 244],
      ['B', 200, 308],
      ['ML', 142, 178],
      ['MR', 258, 178],
      ['C', 200, 178],
    ],
    edges: [
      ['T', 'TL'],
      ['TL', 'BL'],
      ['BL', 'B'],
      ['B', 'BR'],
      ['BR', 'TR'],
      ['TR', 'T'],
      ['TL', 'TR'],
      ['BL', 'BR'],
      ['T', 'ML'],
      ['T', 'MR'],
      ['B', 'ML'],
      ['B', 'MR'],
      ['TL', 'ML'],
      ['ML', 'BL'],
      ['TR', 'MR'],
      ['MR', 'BR'],
      ['ML', 'C'],
      ['C', 'MR'],
    ],
  },
  {
    id: 13,
    difficulty: 'hard',
    stageIndex: 3,
    nameVi: 'Vòng Hoa Ngũ Giác',
    nameEn: 'Pentagonal Lotus',
    nodes: [
      ['P0', 200, 48],
      ['P1', 322, 138],
      ['P2', 276, 282],
      ['P3', 124, 282],
      ['P4', 78, 138],
      ['I0', 200, 115],
      ['I1', 262, 162],
      ['I2', 238, 236],
      ['I3', 162, 236],
      ['I4', 138, 162],
    ],
    edges: [
      ['P0', 'P1'],
      ['P1', 'P2'],
      ['P2', 'P3'],
      ['P3', 'P4'],
      ['P4', 'P0'],
      ['I0', 'I1'],
      ['I1', 'I2'],
      ['I2', 'I3'],
      ['I3', 'I4'],
      ['I4', 'I0'],
      ['P0', 'I0'],
      ['P0', 'I1'],
      ['P1', 'I1'],
      ['P1', 'I2'],
      ['P2', 'I2'],
      ['P2', 'I3'],
      ['P3', 'I3'],
      ['P3', 'I4'],
      ['P4', 'I4'],
      ['P4', 'I0'],
    ],
  },
  {
    id: 14,
    difficulty: 'hard',
    stageIndex: 4,
    nameVi: 'Đôi Cánh Phượng Hoàng',
    nameEn: 'Twin Wing Crest',
    nodes: [
      ['T1', 135, 55],
      ['T2', 265, 55],
      ['L1', 75, 140],
      ['C1', 200, 120],
      ['R1', 325, 140],
      ['L2', 75, 245],
      ['C2', 200, 205],
      ['R2', 325, 245],
      ['B', 200, 300],
    ],
    edges: [
      ['L1', 'T1'],
      ['T1', 'C1'],
      ['C1', 'T2'],
      ['T2', 'R1'],
      ['T1', 'T2'],
      ['L1', 'C1'],
      ['C1', 'R1'],
      ['L1', 'L2'],
      ['L2', 'B'],
      ['B', 'R2'],
      ['R2', 'R1'],
      ['L2', 'C2'],
      ['C2', 'R2'],
      ['C2', 'B'],
      ['T1', 'L2'],
      ['T2', 'R2'],
      ['L1', 'C2'],
      ['R1', 'C2'],
    ],
  },
  {
    id: 15,
    difficulty: 'hard',
    stageIndex: 5,
    nameVi: 'La Bàn Bát Giác',
    nameEn: 'Octagon Compass',
    nodes: [
      ['N0', 200, 45],
      ['N1', 285, 82],
      ['N2', 322, 175],
      ['N3', 285, 268],
      ['N4', 200, 305],
      ['N5', 115, 268],
      ['N6', 78, 175],
      ['N7', 115, 82],
      ['C', 200, 175],
    ],
    edges: [
      ['N0', 'N1'],
      ['N1', 'N2'],
      ['N2', 'N3'],
      ['N3', 'N4'],
      ['N4', 'N5'],
      ['N5', 'N6'],
      ['N6', 'N7'],
      ['N7', 'N0'],
      ['N0', 'C'],
      ['C', 'N4'],
      ['N2', 'C'],
      ['C', 'N6'],
      ['N1', 'N3'],
      ['N3', 'N5'],
      ['N5', 'N7'],
      ['N7', 'N1'],
      ['N0', 'N2'],
      ['N4', 'N6'],
    ],
  },

  // ======================== EXPERT (16-20) ========================
  {
    id: 16,
    difficulty: 'expert',
    stageIndex: 1,
    nameVi: 'Tháp Vòm Cổ Điển',
    nameEn: 'Cathedral Arch',
    nodes: [
      ['T', 200, 42],
      ['TL', 105, 105],
      ['TR', 295, 105],
      ['ML', 72, 185],
      ['MC', 200, 175],
      ['MR', 328, 185],
      ['BL', 115, 275],
      ['BR', 285, 275],
      ['B', 200, 308],
    ],
    edges: [
      ['T', 'TL'],
      ['T', 'TR'],
      ['TL', 'ML'],
      ['ML', 'BL'],
      ['BL', 'B'],
      ['B', 'BR'],
      ['BR', 'MR'],
      ['MR', 'TR'],
      ['T', 'MC'],
      ['MC', 'B'],
      ['TL', 'TR'],
      ['BL', 'BR'],
      ['TL', 'MC'],
      ['TR', 'MC'],
      ['ML', 'MC'],
      ['MR', 'MC'],
      ['BL', 'MC'],
      ['BR', 'MC'],
      ['ML', 'T'],
      ['MR', 'T'],
    ],
  },
  {
    id: 17,
    difficulty: 'expert',
    stageIndex: 2,
    nameVi: 'Kim Cương Đồng Tâm',
    nameEn: 'Concentric Compass',
    nodes: [
      ['T', 200, 42],
      ['L', 72, 175],
      ['R', 328, 175],
      ['B', 200, 308],
      ['IT', 200, 104],
      ['IL', 134, 175],
      ['IR', 266, 175],
      ['IB', 200, 246],
      ['C', 200, 175],
    ],
    edges: [
      ['T', 'L'],
      ['L', 'B'],
      ['B', 'R'],
      ['R', 'T'],
      ['IT', 'IL'],
      ['IL', 'IB'],
      ['IB', 'IR'],
      ['IR', 'IT'],
      ['IT', 'C'],
      ['C', 'IB'],
      ['L', 'IL'],
      ['IL', 'C'],
      ['C', 'IR'],
      ['IR', 'R'],
      ['T', 'IL'],
      ['T', 'IR'],
      ['B', 'IL'],
      ['B', 'IR'],
      ['L', 'IT'],
      ['R', 'IB'],
    ],
  },
  {
    id: 18,
    difficulty: 'expert',
    stageIndex: 3,
    nameVi: 'Tổ Ong Ba Tầng',
    nameEn: 'Triple Honeycomb',
    nodes: [
      ['T', 200, 42],
      ['TL', 110, 92],
      ['TR', 290, 92],
      ['ML', 75, 175],
      ['MC', 200, 145],
      ['MR', 325, 175],
      ['BL', 110, 255],
      ['BC', 200, 218],
      ['BR', 290, 255],
      ['B', 200, 308],
    ],
    edges: [
      ['T', 'TL'],
      ['T', 'TR'],
      ['TL', 'ML'],
      ['ML', 'BL'],
      ['BL', 'B'],
      ['B', 'BR'],
      ['BR', 'MR'],
      ['MR', 'TR'],
      ['TL', 'MC'],
      ['TR', 'MC'],
      ['MC', 'BC'],
      ['BL', 'BC'],
      ['BR', 'BC'],
      ['ML', 'MC'],
      ['MR', 'MC'],
      ['ML', 'BC'],
      ['MR', 'BC'],
      ['TL', 'TR'],
      ['BL', 'BR'],
      ['T', 'MC'],
      ['BC', 'B'],
    ],
  },
  {
    id: 19,
    difficulty: 'expert',
    stageIndex: 4,
    nameVi: 'Mạng Cầu 4x3',
    nameEn: '4x3 Bridge Matrix',
    nodes: [
      ['A0', 75, 85],
      ['A1', 158, 85],
      ['A2', 242, 85],
      ['A3', 325, 85],
      ['B0', 75, 175],
      ['B1', 158, 175],
      ['B2', 242, 175],
      ['B3', 325, 175],
      ['C0', 75, 265],
      ['C1', 158, 265],
      ['C2', 242, 265],
      ['C3', 325, 265],
    ],
    edges: [
      ['A0', 'A1'],
      ['A1', 'A2'],
      ['A2', 'A3'],
      ['B0', 'B1'],
      ['B1', 'B2'],
      ['B2', 'B3'],
      ['C0', 'C1'],
      ['C1', 'C2'],
      ['C2', 'C3'],
      ['A0', 'B0'],
      ['B0', 'C0'],
      ['A1', 'B1'],
      ['B1', 'C1'],
      ['A2', 'B2'],
      ['B2', 'C2'],
      ['A3', 'B3'],
      ['B3', 'C3'],
      ['B0', 'A1'],
      ['A2', 'B3'],
      ['B0', 'C1'],
      ['C2', 'B3'],
    ],
  },
  {
    id: 20,
    difficulty: 'expert',
    stageIndex: 5,
    nameVi: 'Đèn Lồng Pha Lê',
    nameEn: 'Crystal Lantern',
    nodes: [
      ['T', 200, 40],
      ['UL', 110, 95],
      ['UC', 200, 95],
      ['UR', 290, 95],
      ['ML', 75, 175],
      ['IL', 145, 175],
      ['IR', 255, 175],
      ['MR', 325, 175],
      ['BL', 110, 255],
      ['BC', 200, 255],
      ['BR', 290, 255],
      ['B', 200, 308],
    ],
    edges: [
      ['T', 'UL'],
      ['T', 'UC'],
      ['T', 'UR'],
      ['UL', 'UC'],
      ['UC', 'UR'],
      ['UL', 'ML'],
      ['UR', 'MR'],
      ['ML', 'IL'],
      ['IL', 'IR'],
      ['IR', 'MR'],
      ['ML', 'BL'],
      ['MR', 'BR'],
      ['BL', 'BC'],
      ['BC', 'BR'],
      ['BL', 'B'],
      ['BC', 'B'],
      ['BR', 'B'],
      ['UL', 'IL'],
      ['UC', 'IL'],
      ['UC', 'IR'],
      ['UR', 'IR'],
      ['IL', 'BL'],
      ['IR', 'BR'],
      ['IL', 'BC'],
      ['IR', 'BC'],
      ['T', 'ML'],
      ['MR', 'B'],
    ],
  },

  // ======================== MASTER (21-25) ========================
  {
    id: 21,
    difficulty: 'master',
    stageIndex: 1,
    nameVi: 'Sen Sao Năm Cánh',
    nameEn: 'Astral Lotus Star',
    nodes: [
      ['P0', 200, 42],
      ['P1', 325, 134],
      ['P2', 278, 282],
      ['P3', 122, 282],
      ['P4', 75, 134],
      ['I0', 200, 112],
      ['I1', 262, 158],
      ['I2', 238, 232],
      ['I3', 162, 232],
      ['I4', 138, 158],
      ['C', 200, 175],
    ],
    edges: [
      ['P0', 'P1'],
      ['P1', 'P2'],
      ['P2', 'P3'],
      ['P3', 'P4'],
      ['P4', 'P0'],
      ['I0', 'I1'],
      ['I2', 'I3'],
      ['I3', 'I4'],
      ['I4', 'I0'],
      ['P0', 'I0'],
      ['P1', 'I1'],
      ['P2', 'I2'],
      ['P3', 'I3'],
      ['P4', 'I4'],
      ['P0', 'I1'],
      ['P1', 'I2'],
      ['P2', 'I3'],
      ['P3', 'I4'],
      ['P4', 'I0'],
      ['C', 'I0'],
      ['C', 'I1'],
      ['C', 'I2'],
      ['C', 'I3'],
    ],
  },
  {
    id: 22,
    difficulty: 'master',
    stageIndex: 2,
    nameVi: 'Cung Điện Bát Giác',
    nameEn: 'Octagonal Palace',
    nodes: [
      ['O0', 200, 42],
      ['O1', 288, 80],
      ['O2', 326, 175],
      ['O3', 288, 270],
      ['O4', 200, 308],
      ['O5', 112, 270],
      ['O6', 74, 175],
      ['O7', 112, 80],
      ['I0', 200, 108],
      ['I1', 252, 175],
      ['I2', 200, 242],
      ['I3', 148, 175],
      ['C', 200, 175],
    ],
    edges: [
      ['O0', 'O1'],
      ['O1', 'O2'],
      ['O2', 'O3'],
      ['O3', 'O4'],
      ['O4', 'O5'],
      ['O5', 'O6'],
      ['O6', 'O7'],
      ['O7', 'O0'],
      ['I0', 'I1'],
      ['I1', 'I2'],
      ['I2', 'I3'],
      ['I3', 'I0'],
      ['O0', 'I0'],
      ['O1', 'I0'],
      ['O1', 'I1'],
      ['O2', 'I1'],
      ['O3', 'I1'],
      ['O3', 'I2'],
      ['O4', 'I2'],
      ['O5', 'I2'],
      ['O5', 'I3'],
      ['O6', 'I3'],
      ['O7', 'I3'],
      ['O7', 'I0'],
      ['I0', 'C'],
      ['I1', 'C'],
      ['I2', 'C'],
      ['I3', 'C'],
      ['O0', 'O2'],
      ['O4', 'O6'],
    ],
  },
  {
    id: 23,
    difficulty: 'master',
    stageIndex: 3,
    nameVi: 'Hoàng Thành Lục Giác',
    nameEn: 'Grand Hexagon Crown',
    nodes: [
      ['T', 200, 40],
      ['TL', 92, 102],
      ['TR', 308, 102],
      ['ML', 68, 175],
      ['MR', 332, 175],
      ['BL', 92, 248],
      ['BR', 308, 248],
      ['B', 200, 310],
      ['IT', 200, 102],
      ['IL', 142, 175],
      ['IR', 258, 175],
      ['IB', 200, 248],
      ['C', 200, 175],
    ],
    edges: [
      ['T', 'TL'],
      ['TL', 'ML'],
      ['ML', 'BL'],
      ['BL', 'B'],
      ['B', 'BR'],
      ['BR', 'MR'],
      ['MR', 'TR'],
      ['TR', 'T'],
      ['IT', 'IL'],
      ['IL', 'IB'],
      ['IB', 'IR'],
      ['IR', 'IT'],
      ['T', 'IT'],
      ['TL', 'IT'],
      ['TR', 'IT'],
      ['TL', 'IL'],
      ['ML', 'IL'],
      ['BL', 'IL'],
      ['BL', 'IB'],
      ['B', 'IB'],
      ['BR', 'IB'],
      ['BR', 'IR'],
      ['MR', 'IR'],
      ['TR', 'IR'],
      ['IT', 'C'],
      ['C', 'IB'],
      ['IL', 'C'],
      ['C', 'IR'],
      ['ML', 'T'],
      ['MR', 'B'],
    ],
  },
  {
    id: 24,
    difficulty: 'master',
    stageIndex: 4,
    nameVi: 'Ma Trận Kim Tự Tháp',
    nameEn: 'Pyramid Matrix',
    nodes: [
      ['T', 200, 40],
      ['R1L', 145, 105],
      ['R1R', 255, 105],
      ['R2L', 95, 175],
      ['R2M', 200, 175],
      ['R2R', 305, 175],
      ['R3L', 65, 255],
      ['R3ML', 145, 255],
      ['R3MR', 255, 255],
      ['R3R', 335, 255],
      ['B', 200, 312],
    ],
    edges: [
      ['T', 'R1L'],
      ['T', 'R1R'],
      ['R1L', 'R2L'],
      ['R1L', 'R2M'],
      ['R1R', 'R2M'],
      ['R1R', 'R2R'],
      ['R2L', 'R2M'],
      ['R2M', 'R2R'],
      ['R2L', 'R3L'],
      ['R2L', 'R3ML'],
      ['R2M', 'R3ML'],
      ['R2M', 'R3MR'],
      ['R2R', 'R3MR'],
      ['R2R', 'R3R'],
      ['R3L', 'R3ML'],
      ['R3ML', 'R3MR'],
      ['R3MR', 'R3R'],
      ['R3L', 'B'],
      ['R3ML', 'B'],
      ['R3MR', 'B'],
      ['R3R', 'B'],
      ['R1L', 'R3L'],
      ['R1R', 'R3R'],
    ],
  },
  {
    id: 25,
    difficulty: 'master',
    stageIndex: 5,
    nameVi: 'Thành Trì Tinh Tú',
    nameEn: 'Astral Citadel',
    nodes: [
      ['T', 200, 38],
      ['UL', 105, 92],
      ['UC', 200, 104],
      ['UR', 295, 92],
      ['ML', 65, 175],
      ['IL', 138, 175],
      ['C', 200, 175],
      ['IR', 262, 175],
      ['MR', 335, 175],
      ['BL', 105, 258],
      ['BC', 200, 246],
      ['BR', 295, 258],
      ['B', 200, 312],
    ],
    edges: [
      ['T', 'UL'],
      ['T', 'UC'],
      ['T', 'UR'],
      ['UL', 'ML'],
      ['ML', 'BL'],
      ['BL', 'B'],
      ['B', 'BC'],
      ['BC', 'BR'],
      ['BR', 'MR'],
      ['MR', 'UR'],
      ['BL', 'BC'],
      ['UL', 'UC'],
      ['UC', 'UR'],
      ['UL', 'IL'],
      ['UC', 'IL'],
      ['UC', 'IR'],
      ['UR', 'IR'],
      ['ML', 'IL'],
      ['IL', 'C'],
      ['C', 'IR'],
      ['IR', 'MR'],
      ['IL', 'BL'],
      ['IL', 'BC'],
      ['IR', 'BC'],
      ['IR', 'BR'],
      ['UC', 'C'],
      ['C', 'BC'],
      ['T', 'ML'],
      ['T', 'MR'],
    ],
  },
];

export const SINGLE_LINE_LEVELS: SingleLineLevelSpec[] = RAW_LEVELS.map(buildLevelSpec);

export const getLevelsByDifficulty = (
  diff: SingleLineDifficulty
): SingleLineLevelSpec[] => SINGLE_LINE_LEVELS.filter((l) => l.difficulty === diff);

// ============================================================================
// REAL-TIME EULERIAN SOLVER (POWERS SMART HINT & DEAD-END DETECTION)
// ============================================================================
const findEulerianCompletionFrom = (
  level: SingleLineLevelSpec,
  currentNode: string,
  usedEdgeKeys: Set<string>
): string[] | null => {
  const remainingCount = level.edges.length - usedEdgeKeys.size;
  if (remainingCount === 0) return [currentNode];

  // Fast parity + connectivity pruning via Fleury/DFS check
  const remDeg = new Map<string, number>();
  for (const n of level.nodes) remDeg.set(n.id, 0);
  for (const e of level.edges) {
    if (!usedEdgeKeys.has(e.key)) {
      remDeg.set(e.u, (remDeg.get(e.u) ?? 0) + 1);
      remDeg.set(e.v, (remDeg.get(e.v) ?? 0) + 1);
    }
  }

  let oddCount = 0;
  for (const [, deg] of remDeg) {
    if (deg % 2 === 1) oddCount++;
  }
  const currDeg = remDeg.get(currentNode) ?? 0;
  if (currDeg === 0) return null;
  if (currDeg % 2 === 1) {
    // Current node must be one of 2 odd vertices (if oddCount !== 2, unsolvable)
    if (oddCount !== 2) return null;
  } else {
    // Even current node can only complete an Eulerian circuit (0 odd vertices)
    if (oddCount !== 0) return null;
  }

  // Connectivity check of remaining edges from currentNode
  const visitedNodes = new Set<string>([currentNode]);
  const q: string[] = [currentNode];
  while (q.length > 0) {
    const u = q.shift()!;
    const neighbors = level.adj.get(u) ?? [];
    for (const { to, key } of neighbors) {
      if (!usedEdgeKeys.has(key) && !visitedNodes.has(to)) {
        visitedNodes.add(to);
        q.push(to);
      }
    }
  }
  for (const [id, deg] of remDeg) {
    if (deg > 0 && !visitedNodes.has(id)) return null;
  }

  // Construct valid Eulerian trail using Hierholzer's algorithm in O(E)
  const localUsed = new Set<string>(usedEdgeKeys);
  const stack: string[] = [currentNode];
  const trailRev: string[] = [];

  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const neighbors = level.adj.get(top) ?? [];
    const nextEdge = neighbors.find((e) => !localUsed.has(e.key));
    if (nextEdge) {
      localUsed.add(nextEdge.key);
      stack.push(nextEdge.to);
    } else {
      trailRev.push(stack.pop()!);
    }
  }

  const trail = trailRev.reverse();
  return trail.length === remainingCount + 1 ? trail : null;
};

const findInitialStartSuggestion = (
  level: SingleLineLevelSpec
): { startNode: string; nextNode: string; edgeKey: string } | null => {
  const odds: string[] = [];
  for (const [id, list] of level.adj) {
    if (list.length % 2 === 1) odds.push(id);
  }
  const startNode = odds.length === 2 ? odds[0] : level.nodes[0].id;
  const trail = findEulerianCompletionFrom(level, startNode, new Set());
  if (!trail || trail.length < 2) return null;
  return {
    startNode: trail[0],
    nextNode: trail[1],
    edgeKey: makeEdgeKey(trail[0], trail[1]),
  };
};

// ============================================================================
// RECORDS & PROGRESS STORAGE HELPERS
// ============================================================================
const RECORDS_STORAGE_KEY = 'single_line_records_v1';
const SOLVED_STORAGE_KEY = 'single_line_solved_v1';
const TOP_RECORDS_PER_LEVEL = 3;

interface SingleLineRecord {
  id: string;
  difficulty: SingleLineDifficulty;
  levelId: number;
  timeMs: number;
  hintsUsed: number;
  createdAt: number;
}

const trimTop3PerDifficulty = (
  records: SingleLineRecord[]
): SingleLineRecord[] => {
  const grouped = new Map<SingleLineDifficulty, SingleLineRecord[]>();
  for (const r of records) {
    const list = grouped.get(r.difficulty) ?? [];
    list.push(r);
    grouped.set(r.difficulty, list);
  }
  const kept: SingleLineRecord[] = [];
  for (const list of grouped.values()) {
    list.sort((a, b) => a.timeMs - b.timeMs || a.createdAt - b.createdAt);
    kept.push(...list.slice(0, TOP_RECORDS_PER_LEVEL));
  }
  kept.sort((a, b) => a.timeMs - b.timeMs || b.createdAt - a.createdAt);
  return kept;
};

const loadRecords = (): SingleLineRecord[] => {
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

const loadSolvedIds = (): number[] => {
  try {
    const raw = localStorage.getItem(SOLVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is number => typeof x === 'number')
      : [];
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
// COMPONENT: SingleLinePage
// ============================================================================
interface SingleLinePageProps {
  onBack: () => void;
}

type GameStatus = 'idle' | 'running' | 'paused' | 'completed';

export const SingleLinePage: React.FC<SingleLinePageProps> = ({ onBack }) => {
  const { language, tr } = useLanguage();
  const isVi = language === 'vi';

  const [difficulty, setDifficulty] = useState<SingleLineDifficulty>('medium');
  const [selectedLevelId, setSelectedLevelId] = useState<number>(6); // Start on Level 6 (Diamond Sanctuary!)

  const level = useMemo(
    () =>
      SINGLE_LINE_LEVELS.find((l) => l.id === selectedLevelId) ??
      SINGLE_LINE_LEVELS[0],
    [selectedLevelId]
  );

  const stageLevels = useMemo(
    () => getLevelsByDifficulty(difficulty),
    [difficulty]
  );

  const diffMeta = useMemo(
    () =>
      SINGLE_LINE_DIFFICULTIES.find((d) => d.id === difficulty) ??
      SINGLE_LINE_DIFFICULTIES[0],
    [difficulty]
  );

  // Stroke state: ordered sequence of visited node IDs
  const [path, setPath] = useState<string[]>([]);
  const [status, setStatus] = useState<GameStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [hintEdge, setHintEdge] = useState<{
    from: string;
    to: string;
    key: string;
  } | null>(null);
  const [deadEndAlert, setDeadEndAlert] = useState<boolean>(false);

  // Pointer drag state
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [pointerSvgPos, setPointerSvgPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);

  // Audio, Records, Modals
  const [isSoundOn, setIsSoundOn] = useState<boolean>(true);
  const [records, setRecords] = useState<SingleLineRecord[]>(() =>
    loadRecords()
  );
  const [solvedIds, setSolvedIds] = useState<number[]>(() => loadSolvedIds());
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [historyFilter, setHistoryFilter] = useState<
    'all' | SingleLineDifficulty
  >('all');
  const [isGuideModalOpen, setIsGuideModalOpen] = useState<boolean>(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const accumulatedRef = useRef<number>(0);

  const nodeMap = useMemo(() => {
    const m = new Map<string, SingleLineNode>();
    level.nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [level]);

  // Derived set of traversed edge keys & ordered segments from current path
  const { usedEdgeKeys, segments } = useMemo(() => {
    const used = new Set<string>();
    const segs: { u: string; v: string; key: string }[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const u = path[i];
      const v = path[i + 1];
      const key = makeEdgeKey(u, v);
      used.add(key);
      segs.push({ u, v, key });
    }
    return { usedEdgeKeys: used, segments: segs };
  }, [path]);

  const currentTipNode = path.length > 0 ? path[path.length - 1] : null;
  const totalEdges = level.edges.length;
  const edgesDrawn = usedEdgeKeys.size;

  // Check reachable neighbors from currentTipNode
  const reachableFromTip = useMemo(() => {
    const set = new Set<string>();
    if (!currentTipNode) return set;
    const neighbors = level.adj.get(currentTipNode) ?? [];
    for (const n of neighbors) {
      if (!usedEdgeKeys.has(n.key)) set.add(n.to);
    }
    return set;
  }, [currentTipNode, level, usedEdgeKeys]);

  // Stop timer utility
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

  // Reset or load a level
  const loadLevel = useCallback(
    (targetLevelId: number, targetDiff?: SingleLineDifficulty) => {
      stopTimer();
      accumulatedRef.current = 0;
      setElapsedMs(0);
      setPath([]);
      setStatus('idle');
      setHintsUsed(0);
      setHintEdge(null);
      setDeadEndAlert(false);
      setIsDragging(false);
      setPointerSvgPos(null);
      setHoverNodeId(null);
      setIsNewRecord(false);
      if (targetDiff) setDifficulty(targetDiff);
      setSelectedLevelId(targetLevelId);
    },
    [stopTimer]
  );

  const handleSelectDifficulty = (nextDiff: SingleLineDifficulty) => {
    const firstOfDiff = getLevelsByDifficulty(nextDiff)[0];
    if (firstOfDiff) {
      loadLevel(firstOfDiff.id, nextDiff);
    }
  };

  // Detect dead-end automatically while playing
  useEffect(() => {
    if (status === 'completed' || path.length === 0) {
      setDeadEndAlert(false);
      return;
    }
    if (edgesDrawn < totalEdges && reachableFromTip.size === 0) {
      setDeadEndAlert(true);
    } else {
      setDeadEndAlert(false);
    }
  }, [edgesDrawn, totalEdges, reachableFromTip, status, path.length]);

  // Complete game handler
  const handleVictory = useCallback(
    (finalTimeMs: number) => {
      stopTimer();
      setStatus('completed');
      setIsDragging(false);
      setPointerSvgPos(null);
      setHintEdge(null);
      setElapsedMs(finalTimeMs);

      if (isSoundOn) {
        playSpeakerChime('correct');
      }

      // Update solved level IDs
      setSolvedIds((prev) => {
        if (prev.includes(level.id)) return prev;
        const next = [...prev, level.id];
        try {
          localStorage.setItem(SOLVED_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      // Check & save Top 3 fastest records per difficulty
      const existingForDiff = records.filter(
        (r) => r.difficulty === level.difficulty
      );
      const fastestBefore =
        existingForDiff.length > 0
          ? Math.min(...existingForDiff.map((r) => r.timeMs))
          : Infinity;
      const beatBest = finalTimeMs < fastestBefore;
      setIsNewRecord(beatBest);

      const newRec: SingleLineRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        difficulty: level.difficulty,
        levelId: level.id,
        timeMs: finalTimeMs,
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
    [stopTimer, isSoundOn, level, records, hintsUsed]
  );

  // Append a node to path (if valid connection)
  const tryConnectNode = useCallback(
    (targetId: string, allowBacktrack: boolean = false) => {
      if (status === 'completed' || status === 'paused') return false;

      // Start stroke on first node
      if (path.length === 0) {
        setPath([targetId]);
        setHintEdge(null);
        if (status === 'idle') {
          setStatus('running');
          accumulatedRef.current = 0;
          startTimer();
        }
        if (isSoundOn) playSpeakerChime('correct');
        return true;
      }

      const tip = path[path.length - 1];
      if (tip === targetId) return false;

      // Backtrack 1 step if user clicks immediately previous node
      if (allowBacktrack && path.length >= 2 && path[path.length - 2] === targetId) {
        setPath((prev) => prev.slice(0, -1));
        setHintEdge(null);
        if (isSoundOn) playSpeakerChime('correct');
        return true;
      }

      const key = makeEdgeKey(tip, targetId);
      if (!level.edgeKeys.has(key) || usedEdgeKeys.has(key)) {
        return false;
      }

      const nextPath = [...path, targetId];
      setPath(nextPath);
      setHintEdge(null);

      if (status === 'idle') {
        setStatus('running');
        accumulatedRef.current = 0;
        startTimer();
      }

      // Check victory
      if (usedEdgeKeys.size + 1 >= level.edges.length) {
        const finalTime =
          status === 'running'
            ? accumulatedRef.current + (performance.now() - startTimeRef.current)
            : elapsedMs;
        handleVictory(finalTime);
      } else if (isSoundOn) {
        playSpeakerChime('correct');
      }

      return true;
    },
    [
      status,
      path,
      level,
      usedEdgeKeys,
      startTimer,
      isSoundOn,
      elapsedMs,
      handleVictory,
    ]
  );

  // Convert client pointer position to 400x340 SVG coordinate space
  const clientToSvgCoords = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const x = ((clientX - rect.left) / rect.width) * 400;
      const y = ((clientY - rect.top) / rect.height) * 340;
      return { x, y };
    },
    []
  );

  // Find closest node within hit radius
  const findNearestNode = useCallback(
    (x: number, y: number, radius: number = 25): SingleLineNode | null => {
      let best: SingleLineNode | null = null;
      let bestDistSq = radius * radius;
      for (const n of level.nodes) {
        const dx = n.x - x;
        const dy = n.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestDistSq) {
          bestDistSq = d2;
          best = n;
        }
      }
      return best;
    },
    [level.nodes]
  );

  const handleBoardPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (status === 'completed' || status === 'paused') return;
    const pos = clientToSvgCoords(e.clientX, e.clientY);
    if (!pos) return;
    const hit = findNearestNode(pos.x, pos.y, 28);
    if (!hit) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore on older browsers
    }

    if (path.length === 0) {
      tryConnectNode(hit.id, false);
      setIsDragging(true);
      setPointerSvgPos({ x: hit.x, y: hit.y });
    } else if (hit.id === currentTipNode) {
      // Continue dragging seamlessly from current head
      setIsDragging(true);
      setPointerSvgPos({ x: hit.x, y: hit.y });
    } else {
      // Tap-to-connect or tap previous node to step back
      const connected = tryConnectNode(hit.id, true);
      if (connected) {
        setIsDragging(true);
        setPointerSvgPos({ x: hit.x, y: hit.y });
      }
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pos = clientToSvgCoords(e.clientX, e.clientY);
    if (!pos) return;

    const hoverHit = findNearestNode(pos.x, pos.y, 24);
    setHoverNodeId(hoverHit?.id ?? null);

    if (!isDragging || status === 'completed' || status === 'paused') return;
    setPointerSvgPos(pos);

    if (hoverHit && hoverHit.id !== currentTipNode) {
      // While dragging, only connect forward onto valid unused edges (avoid accidental back-wobble)
      tryConnectNode(hoverHit.id, false);
    }
  };

  const handleBoardPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isDragging) {
      setIsDragging(false);
      setPointerSvgPos(null);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    }
  };

  const handleUndo = () => {
    if (path.length === 0 || status === 'completed' || status === 'paused') return;
    setHintEdge(null);
    setPath((prev) => prev.slice(0, -1));
  };

  const handleHint = () => {
    if (status === 'completed' || status === 'paused') return;

    if (path.length === 0) {
      const suggestion = findInitialStartSuggestion(level);
      if (suggestion) {
        setPath([suggestion.startNode]);
        if (status === 'idle') {
          setStatus('running');
          accumulatedRef.current = 0;
          startTimer();
        }
        setHintEdge({
          from: suggestion.startNode,
          to: suggestion.nextNode,
          key: suggestion.edgeKey,
        });
        setHintsUsed((h) => h + 1);
        if (isSoundOn) playSpeakerChime('correct');
      }
      return;
    }

    // Try solving remaining unvisited graph directly from current tip
    const tip = path[path.length - 1];
    const completion = findEulerianCompletionFrom(level, tip, usedEdgeKeys);
    if (completion && completion.length >= 2) {
      const nextNode = completion[1];
      setHintEdge({
        from: tip,
        to: nextNode,
        key: makeEdgeKey(tip, nextNode),
      });
      setHintsUsed((h) => h + 1);
      if (isSoundOn) playSpeakerChime('correct');
      return;
    }

    // Current branch hit a mathematical dead-end: find longest valid solvable prefix!
    let rewindLen = path.length - 1;
    let recovered: string[] | null = null;
    while (rewindLen >= 1) {
      const prefix = path.slice(0, rewindLen);
      const prefixUsed = new Set<string>();
      for (let i = 0; i < prefix.length - 1; i++) {
        prefixUsed.add(makeEdgeKey(prefix[i], prefix[i + 1]));
      }
      const tryTrail = findEulerianCompletionFrom(
        level,
        prefix[prefix.length - 1],
        prefixUsed
      );
      if (tryTrail && tryTrail.length >= 2) {
        recovered = tryTrail;
        break;
      }
      rewindLen--;
    }

    if (recovered && recovered.length >= 2) {
      const validPrefix = path.slice(0, rewindLen);
      setPath(validPrefix);
      setHintEdge({
        from: recovered[0],
        to: recovered[1],
        key: makeEdgeKey(recovered[0], recovered[1]),
      });
      setHintsUsed((h) => h + 1);
      if (isSoundOn) playSpeakerChime('correct');
    } else {
      // Fallback: suggest starting from optimal odd vertex
      const suggestion = findInitialStartSuggestion(level);
      if (suggestion) {
        setPath([suggestion.startNode]);
        setHintEdge({
          from: suggestion.startNode,
          to: suggestion.nextNode,
          key: suggestion.edgeKey,
        });
        setHintsUsed((h) => h + 1);
        if (isSoundOn) playSpeakerChime('correct');
      }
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

  const handleNextLevel = () => {
    const nextLevel = SINGLE_LINE_LEVELS.find((l) => l.id === level.id + 1);
    if (nextLevel) {
      loadLevel(nextLevel.id, nextLevel.difficulty);
    } else {
      // Loop back to level 1
      loadLevel(1, 'easy');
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
          {isVisualGuideButtonVisible('SingleLinePage') && (
            <button
              type="button"
              onClick={() => setIsGuideModalOpen(true)}
              className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/50 text-violet-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-violet-300 shrink-0" />
              <span className="hidden xs:inline sm:inline">
                {tr('Hướng dẫn', 'Guide')}
              </span>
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
                loadLevel(level.id);
              }
              if (status === 'idle' || status === 'completed') {
                accumulatedRef.current = 0;
                setStatus('running');
                startTimer();
              } else if (status === 'paused') {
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
            onClick={() => loadLevel(level.id)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 hover:border-cyan-300 text-cyan-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>{tr('Làm lại', 'Reset')}</span>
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

      {/* Main Single Line Arena Card */}
      <div className="rounded-3xl border border-violet-500/35 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-indigo-950/40 p-3.5 sm:p-5 shadow-2xl relative overflow-hidden space-y-3.5">
        {/* Header & 5 Difficulty Tiers */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/20 border border-violet-400/40 shrink-0">
              <GitCommitHorizontal className="w-5 h-5 text-violet-300" />
            </div>
            <div>
              <h2 className="font-extrabold text-white text-base sm:text-xl leading-snug tracking-tight">
                {tr('Single Line — Vẽ Một Nét', 'Single Line — One-Stroke Puzzle')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                {isVi ? diffMeta.descVi : diffMeta.descEn}
              </p>
            </div>
          </div>

          {/* 5 Difficulty Segmented Selector */}
          <div className="flex flex-nowrap items-center justify-between sm:justify-start gap-0.5 sm:gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-700/80 w-full lg:w-auto overflow-x-auto">
            {SINGLE_LINE_DIFFICULTIES.map((lvl) => {
              const active = difficulty === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => handleSelectDifficulty(lvl.id)}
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

        {/* Sub-Level Selector Strip (5 Stages inside Selected Difficulty) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {stageLevels.map((st) => {
              const isCurrent = st.id === level.id;
              const isSolved = solvedIds.includes(st.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => loadLevel(st.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                    isCurrent
                      ? 'bg-gradient-to-r from-violet-500/30 to-fuchsia-500/25 border-violet-400 text-white shadow-sm'
                      : isSolved
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/25'
                      : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
                  }`}
                >
                  <span>
                    {tr('Màn', 'Lv')} {st.id}
                  </span>
                  {isSolved && (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Progress & Controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-slate-800 whitespace-nowrap">
              <Timer className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="text-sky-300 font-extrabold tabular-nums">
                {formatDurationClock(elapsedMs)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-slate-800 whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
              <span className="text-yellow-300 font-extrabold tabular-nums">
                {currentBestMs !== null ? formatDurationClock(currentBestMs) : '--'}
              </span>
            </div>

            {(status === 'running' || status === 'paused') && (
              <button
                type="button"
                onClick={togglePause}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/60 text-sky-200 font-semibold transition-all cursor-pointer active:scale-95"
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

        {/* Ready Gate (idle) OR Victory Screen OR Interactive Geometric Canvas */}
        {status === 'idle' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-violet-500/35 p-6 sm:p-10 text-center space-y-5 animate-in fade-in duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-violet-500/15 border border-violet-400/35 text-violet-300">
              <GitCommitHorizontal className="w-11 h-11" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                {tr('Sẵn sàng thử thách?', 'Ready for the Challenge?')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Màn ${level.id} (${level.nameVi}) · Cấp độ ${diffMeta.labelVi}`
                  : `Level ${level.id} (${level.nameEn}) · ${diffMeta.labelEn}`}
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
          <div className="rounded-3xl bg-slate-950/90 border border-violet-500/45 p-6 sm:p-10 text-center space-y-5 animate-in zoom-in-95 duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-violet-500/15 border border-violet-400/40 text-violet-300">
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
                {tr('Hoàn Thành Một Nét!', 'One-Stroke Completed!')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Màn ${level.id} (${level.nameVi}) · Cấp độ ${diffMeta.labelVi} · Thời gian: ${formatDurationClock(elapsedMs)} · Gợi ý: ${hintsUsed}`
                  : `Level ${level.id} (${level.nameEn}) · ${diffMeta.labelEn} · Time: ${formatDurationClock(elapsedMs)} · Hints: ${hintsUsed}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleNextLevel}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-400 hover:to-fuchsia-400 text-white font-bold text-sm flex items-center gap-2 shadow-lg shadow-violet-500/30 active:scale-95 transition-all cursor-pointer"
              >
                <span>
                  {level.id < SINGLE_LINE_LEVELS.length
                    ? tr('Màn Tiếp Theo', 'Next Level')
                    : tr('Chơi Lại Từ Màn 1', 'Play Again From Lv 1')}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => loadLevel(level.id)}
                className="px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-cyan-300 font-bold text-sm border border-cyan-500/40 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{tr('Chơi Lại Màn Này', 'Replay Level')}</span>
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
          <div className="flex flex-col items-center gap-3">
            {/* Board Frame inspired directly by the violet One-Stroke aesthetic */}
            <div
              className="relative w-full max-w-xl rounded-3xl border border-violet-400/35 shadow-2xl overflow-hidden flex flex-col items-center justify-between p-3 sm:p-5 select-none"
              style={{
                background:
                  'radial-gradient(circle at 50% 45%, #4c1d95 0%, #2e1065 55%, #17093b 100%)',
              }}
            >
              {/* Pause Overlay */}
              {status === 'paused' && (
                <div className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4">
                  <Pause className="w-10 h-10 text-violet-300" />
                  <p className="text-base sm:text-lg font-bold text-white">
                    {tr('Trò chơi đang tạm dừng', 'Game Paused')}
                  </p>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="px-5 py-2.5 rounded-xl bg-violet-400 hover:bg-violet-300 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>{tr('Tiếp tục chơi', 'Resume Game')}</span>
                  </button>
                </div>
              )}

              {/* Top Level Header inside Violet Canvas */}
              <div className="w-full flex items-center justify-between px-1 sm:px-2">
                <div className="text-xs font-bold text-violet-200/90 bg-white/10 px-2.5 py-1 rounded-lg backdrop-blur-xs">
                  {isVi ? level.nameVi : level.nameEn}
                </div>

                <div className="text-base sm:text-lg font-black tracking-wider text-white drop-shadow">
                  {tr('MÀN', 'LEVEL')} {level.id}
                </div>

                <div className="text-xs font-extrabold text-cyan-200 bg-white/10 px-2.5 py-1 rounded-lg tabular-nums">
                  {edgesDrawn}/{totalEdges} {tr('nét', 'lines')}
                </div>
              </div>

              {/* Interactive SVG Graph Board */}
              <div className="w-full max-w-[440px] aspect-[400/340] my-1">
                <svg
                  ref={svgRef}
                  viewBox="0 0 400 340"
                  onPointerDown={handleBoardPointerDown}
                  onPointerMove={handleBoardPointerMove}
                  onPointerUp={handleBoardPointerUp}
                  onPointerCancel={handleBoardPointerUp}
                  className="w-full h-full touch-none cursor-crosshair select-none"
                >
                  <defs>
                    <linearGradient
                      id="singleLineActiveGrad"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#38bdf8" />
                      <stop offset="50%" stopColor="#e879f9" />
                      <stop offset="100%" stopColor="#fbbf24" />
                    </linearGradient>
                    <filter
                      id="singleLineGlow"
                      x="-25%"
                      y="-25%"
                      width="150%"
                      height="150%"
                    >
                      <feGaussianBlur stdDeviation="3.5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* Layer 1: Base unvisited puzzle edges */}
                  {level.edges.map((edge) => {
                    const a = nodeMap.get(edge.u);
                    const b = nodeMap.get(edge.v);
                    if (!a || !b) return null;
                    const isUsed = usedEdgeKeys.has(edge.key);
                    const isHinted = hintEdge?.key === edge.key;
                    return (
                      <line
                        key={edge.key}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={
                          isHinted
                            ? '#facc15'
                            : isUsed
                            ? 'rgba(167, 139, 250, 0.25)'
                            : 'rgba(196, 181, 253, 0.52)'
                        }
                        strokeWidth={isHinted ? 11 : 9.5}
                        strokeLinecap="round"
                        strokeDasharray={isHinted ? '10 6' : undefined}
                        className={isHinted ? 'animate-pulse' : undefined}
                      />
                    );
                  })}

                  {/* Layer 2: Active drawn luminous stroke segments */}
                  {segments.map((seg, idx) => {
                    const a = nodeMap.get(seg.u);
                    const b = nodeMap.get(seg.v);
                    if (!a || !b) return null;
                    return (
                      <g key={`${seg.key}-${idx}`}>
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="url(#singleLineActiveGrad)"
                          strokeWidth={11}
                          strokeLinecap="round"
                          filter="url(#singleLineGlow)"
                        />
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#ffffff"
                          strokeOpacity={0.65}
                          strokeWidth={3}
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  })}

                  {/* Layer 3: Live pointer drag preview line from active head */}
                  {isDragging &&
                    currentTipNode &&
                    pointerSvgPos &&
                    (() => {
                      const tip = nodeMap.get(currentTipNode);
                      if (!tip) return null;
                      return (
                        <line
                          x1={tip.x}
                          y1={tip.y}
                          x2={pointerSvgPos.x}
                          y2={pointerSvgPos.y}
                          stroke="#38bdf8"
                          strokeWidth={5}
                          strokeLinecap="round"
                          strokeDasharray="6 6"
                          strokeOpacity={0.85}
                        />
                      );
                    })()}

                  {/* Layer 4: Hint directional dot indicator */}
                  {hintEdge &&
                    (() => {
                      const toNode = nodeMap.get(hintEdge.to);
                      if (!toNode) return null;
                      return (
                        <circle
                          cx={toNode.x}
                          cy={toNode.y}
                          r={17}
                          fill="none"
                          stroke="#facc15"
                          strokeWidth={3}
                          strokeDasharray="4 4"
                          className="animate-ping"
                        />
                      );
                    })()}

                  {/* Layer 5: Interactive Nodes (Vertices) */}
                  {level.nodes.map((node) => {
                    const isHead = node.id === currentTipNode;
                    const isStart = path.length > 0 && path[0] === node.id;
                    const isReachable = reachableFromTip.has(node.id);
                    const isHovered = hoverNodeId === node.id;
                    const isPrevNode =
                      path.length >= 2 && path[path.length - 2] === node.id;

                    return (
                      <g key={node.id} className="cursor-pointer">
                        {/* Outer pulse ring for active head or reachable next node */}
                        {isHead && (
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={16}
                            fill="rgba(56, 189, 248, 0.28)"
                            stroke="#38bdf8"
                            strokeWidth={2.5}
                          />
                        )}
                        {!isHead && isReachable && (
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={isHovered ? 14 : 11}
                            fill={
                              isHovered
                                ? 'rgba(52, 211, 153, 0.35)'
                                : 'rgba(196, 181, 253, 0.22)'
                            }
                            stroke={isHovered ? '#34d399' : '#c4b5fd'}
                            strokeWidth={isHovered ? 2.5 : 1.5}
                          />
                        )}

                        {/* Core vertex dot */}
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={isHead ? 8.5 : isStart ? 7.5 : 6.5}
                          fill={
                            isHead
                              ? '#38bdf8'
                              : isStart
                              ? '#f472b6'
                              : isPrevNode
                              ? '#cbd5e1'
                              : '#e9d5ff'
                          }
                          stroke="#1e1b4b"
                          strokeWidth={2}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Dead-End Notice Banner */}
              {deadEndAlert && (
                <div className="mb-2 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-semibold animate-in fade-in duration-150">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span>
                    {tr(
                      'Hết đường đi! Bấm Hoàn tác hoặc Làm lại nhé.',
                      'Dead end! Tap Undo or Reset to try another path.'
                    )}
                  </span>
                </div>
              )}

              {/* Bottom Tactile Control Strip (matching reference screenshot actions) */}
              <div className="w-full flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={path.length === 0}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-slate-950/60 hover:bg-slate-900/80 border border-violet-300/30 text-violet-100 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Undo2 className="w-4 h-4 text-violet-300" />
                  <span>{tr('Hoàn tác', 'Undo')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleHint}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-amber-500/25 transition-all cursor-pointer active:scale-95"
                >
                  <Lightbulb className="w-4 h-4 text-slate-950" />
                  <span>
                    {tr('Gợi ý', 'Hint')} ({hintsUsed})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => loadLevel(level.id)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-slate-950/60 hover:bg-slate-900/80 border border-cyan-300/30 text-cyan-100 text-xs font-bold transition-all cursor-pointer active:scale-95"
                >
                  <RotateCcw className="w-4 h-4 text-cyan-300" />
                  <span>{tr('Làm lại', 'Reset')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextLevel}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-amber-500/20 transition-all cursor-pointer active:scale-95"
                >
                  <span>{tr('Màn tiếp', 'Next')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Subtle helper hint caption */}
            <p className="text-[11px] sm:text-xs text-slate-400 text-center max-w-lg px-2">
              {tr(
                'Kéo vuốt liên tục hoặc chạm lần lượt từng đỉnh để nối hết tất cả các đoạn thẳng chỉ với MỘT nét vẽ.',
                'Swipe continuously or tap vertices step-by-step to cover every line segment in ONE continuous stroke.'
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
            className="w-full max-w-lg rounded-3xl bg-slate-900 border border-violet-500/40 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-violet-400" />
                <h3 className="text-base sm:text-lg font-extrabold text-white">
                  {tr('Hướng dẫn chơi Single Line', 'Single Line Guide')}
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
                <strong className="text-violet-300">
                  {tr('Mục tiêu:', 'Goal:')}
                </strong>{' '}
                {tr(
                  'Vẽ toàn bộ các đoạn thẳng của hình chỉ trong MỘT nét liên tục — không nhấc tay và không đi trùng lại bất kỳ đoạn nào.',
                  'Draw all segments of the figure in ONE continuous stroke without retracing any segment.'
                )}
              </p>
              <p>
                <strong className="text-cyan-300">
                  {tr('Cách thao tác:', 'Controls:')}
                </strong>{' '}
                {tr(
                  'Chạm giữ vào điểm bắt đầu rồi kéo qua các điểm kế tiếp, hoặc chạm từng đỉnh nối tiếp nhau. Bấm vào đỉnh ngay trước đó để lùi 1 bước.',
                  'Touch and drag smoothly between connected vertices, or tap vertices one by one. Tap the immediately previous vertex to step back.'
                )}
              </p>
              <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-300">
                  {tr(
                    'Bí quyết Euler tìm điểm xuất phát:',
                    'Euler Trick to Find the Start Node:'
                  )}
                </div>
                <p className="text-xs text-slate-300">
                  {tr(
                    'Đếm số đường nối tại mỗi đỉnh. Nếu hình có 2 đỉnh bậc lẻ (ví dụ 3 đường), hãy BẮT ĐẦU tại 1 trong 2 đỉnh lẻ đó và kết thúc ở đỉnh lẻ còn lại!',
                    'Count lines meeting at each dot. If a shape has 2 odd-degree dots (e.g., 3 lines), START at one odd dot and end at the other!'
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-violet-400 hover:bg-violet-300 text-slate-950 text-xs font-extrabold cursor-pointer active:scale-95"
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
                    {tr(
                      'Top 3 Kỷ Lục Single Line',
                      'Single Line Top 3 Records'
                    )}
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  {tr(
                    'Top 3 thành tích nhanh nhất theo từng cấp độ Single Line',
                    'Top 3 fastest completion records per Single Line difficulty'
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
                {SINGLE_LINE_DIFFICULTIES.map((d) => (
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
                  const lvlMeta = SINGLE_LINE_DIFFICULTIES.find(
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
                        <span className="font-bold text-violet-300">
                          {isVi ? lvlMeta?.labelVi : lvlMeta?.labelEn} ·{' '}
                          {tr('Màn', 'Lv')} {item.levelId}
                        </span>
                        <span className="font-extrabold text-sky-300 tabular-nums">
                          {formatDurationClock(item.timeMs)}
                        </span>
                      </div>
                      <div className="text-slate-400">
                        {tr('Gợi ý', 'Hint')}: {item.hintsUsed}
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
