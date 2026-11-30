/**
 * ============================================================================
 * FILE: TangramPage.tsx — TRANG LUYỆN TẬP TANGRAM (XẾP HÌNH 10 MẢNH)
 * ============================================================================
 * Công việc của file:
 * 1. Hiển thị trò chơi xếp hình Tangram 10 mảnh mở rộng (2 tam giác lớn,
 *    2 tam giác vừa, 2 hình vuông, 1 hình bình hành, 3 tam giác nhỏ) qua 5 cấp độ
 *    từ Dễ đến Siêu Trí tuệ (15 hình khối nghệ thuật đã kiểm chứng hình học).
 * 2. Bảng chơi nền xanh dương đậm sắc nét với đường viền trắng nổi bật và khay
 *    10 mảnh ghép bố trí gọn 2 cột bên phải.
 * 3. Hỗ trợ kéo-thả mượt mà trên chuột/cảm ứng, chạm hoặc bấm nút xoay ±45°,
 *    lật mảnh bình hành, bắt dính từ tính thông minh theo đúng hình dạng & Gợi ý.
 * 4. Bấm giờ chính xác (chỉ hiện đề và tính giờ sau khi bấm Bắt đầu) và lưu
 *    Top 3 kỷ lục nhanh nhất theo từng cấp độ vào localStorage.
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
  Shapes,
  RefreshCw,
} from 'lucide-react';
import { useLanguage } from '../../context/Translations';
import { playSpeakerChime } from '../../utils/MentalMathVoice';
import { isVisualGuideButtonVisible } from '../../config/buttonVisibility';

// ============================================================================
// TYPES, GEOMETRY & DIFFICULTY CONFIG
// ============================================================================
export type TangramDifficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'master';
export type TangramPieceId =
  | 'LT1'
  | 'LT2'
  | 'MT1'
  | 'MT2'
  | 'SQ1'
  | 'SQ2'
  | 'PG'
  | 'ST1'
  | 'ST2'
  | 'ST3';
type TangramPieceKind = 'LT' | 'MT' | 'ST' | 'SQ' | 'PG';

interface Point2D {
  x: number;
  y: number;
}

interface TargetPiecePose {
  id: TangramPieceId;
  tx: number;
  ty: number;
  rot: number;
  flipped: boolean;
}

interface TangramPuzzleDef {
  id: string;
  tier: TangramDifficulty;
  nameVi: string;
  nameEn: string;
  poses: TargetPiecePose[];
}

interface PieceStyleMeta {
  id: TangramPieceId;
  kind: TangramPieceKind;
  fill: string;
  stroke: string;
  labelVi: string;
  labelEn: string;
  trayX: number;
  trayY: number;
  defaultRot: number;
}

interface ActivePieceState {
  id: TangramPieceId;
  kind: TangramPieceKind;
  inTray: boolean;
  x: number; // world units when on board
  y: number; // world units when on board
  rot: number;
  flipped: boolean;
  snappedSlotId: TangramPieceId | null;
}

interface TangramDifficultyMeta {
  id: TangramDifficulty;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}

type GameStatus = 'idle' | 'running' | 'paused' | 'completed';

interface TangramRecord {
  id: string;
  difficulty: TangramDifficulty;
  puzzleNameVi: string;
  puzzleNameEn: string;
  timeMs: number;
  moves: number;
  hintsUsed: number;
  createdAt: number;
}

const RECORDS_STORAGE_KEY = 'tangram_records_v1';
const S2 = Math.SQRT2;

export const TANGRAM_DIFFICULTIES: TangramDifficultyMeta[] = [
  {
    id: 'easy',
    labelVi: 'Dễ',
    labelEn: 'Easy',
    descVi: '3 hình khởi động • Hiện đường gợi ý bên trong khung trắng',
    descEn: '3 starter figures • Subtle inner guide lines inside frame',
  },
  {
    id: 'medium',
    labelVi: 'TB',
    labelEn: 'Medium',
    descVi: '3 hình tầm trung • Khung bóng đen đặc cần xoay góc linh hoạt',
    descEn: '3 mid-tier figures • Solid silhouette with angled rotations',
  },
  {
    id: 'hard',
    labelVi: 'Khó',
    labelEn: 'Hard',
    descVi: '3 hình sinh vật • Kết hợp hình vuông & hình bình hành tinh tế',
    descEn: '3 creature figures • Master square & parallelogram joints',
  },
  {
    id: 'expert',
    labelVi: 'Chuyên gia',
    labelEn: 'Expert',
    descVi: '3 hình phức hợp • Tư duy không gian & lật mảnh chuẩn xác',
    descEn: '3 complex figures • Precision flipping & angle deduction',
  },
  {
    id: 'master',
    labelVi: 'Siêu Trí tuệ',
    labelEn: 'Master',
    descVi: '3 thử thách đỉnh cao • Bóng hợp nhất không gợi ý khung trong',
    descEn: '3 master challenges • Pure unified silhouette puzzles',
  },
];

// Canonical local polygons centered around each piece's centroid (10-Piece Set)
const RAW_LOCAL_SHAPES: Record<TangramPieceId, Point2D[]> = (() => {
  const raw: Record<TangramPieceId, [number, number][]> = {
    LT1: [[0, 0], [2 * S2, 0], [0, 2 * S2]],
    LT2: [[0, 0], [2 * S2, 0], [0, 2 * S2]],
    MT1: [[0, 0], [2, 0], [0, 2]],
    MT2: [[0, 0], [2, 0], [0, 2]],
    SQ1: [[0, 0], [S2, 0], [S2, S2], [0, S2]],
    SQ2: [[0, 0], [S2, 0], [S2, S2], [0, S2]],
    PG: [[0, 0], [2, 0], [3, 1], [1, 1]],
    ST1: [[0, 0], [S2, 0], [0, S2]],
    ST2: [[0, 0], [S2, 0], [0, S2]],
    ST3: [[0, 0], [S2, 0], [0, S2]],
  };
  const out = {} as Record<TangramPieceId, Point2D[]>;
  (Object.keys(raw) as TangramPieceId[]).forEach((id) => {
    const pts = raw[id];
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    out[id] = pts.map(([x, y]) => ({ x: x - cx, y: y - cy }));
  });
  return out;
})();

const PIECE_STYLES: Record<TangramPieceId, PieceStyleMeta> = {
  LT1: {
    id: 'LT1',
    kind: 'LT',
    fill: '#facc15', // vibrant yellow
    stroke: '#fef08a',
    labelVi: 'Tam giác lớn 1',
    labelEn: 'Large Tri 1',
    trayX: 464,
    trayY: 60,
    defaultRot: 135,
  },
  LT2: {
    id: 'LT2',
    kind: 'LT',
    fill: '#38bdf8', // crisp sky blue
    stroke: '#bae6fd',
    labelVi: 'Tam giác lớn 2',
    labelEn: 'Large Tri 2',
    trayX: 546,
    trayY: 60,
    defaultRot: 315,
  },
  MT1: {
    id: 'MT1',
    kind: 'MT',
    fill: '#22c55e', // emerald green
    stroke: '#bbf7d0',
    labelVi: 'Tam giác vừa 1',
    labelEn: 'Medium Tri 1',
    trayX: 464,
    trayY: 142,
    defaultRot: 45,
  },
  MT2: {
    id: 'MT2',
    kind: 'MT',
    fill: '#14b8a6', // teal cyan
    stroke: '#99f6e4',
    labelVi: 'Tam giác vừa 2',
    labelEn: 'Medium Tri 2',
    trayX: 546,
    trayY: 142,
    defaultRot: 225,
  },
  SQ1: {
    id: 'SQ1',
    kind: 'SQ',
    fill: '#f472b6', // luminous pink-magenta
    stroke: '#fbcfe8',
    labelVi: 'Hình vuông 1',
    labelEn: 'Square 1',
    trayX: 464,
    trayY: 215,
    defaultRot: 0,
  },
  SQ2: {
    id: 'SQ2',
    kind: 'SQ',
    fill: '#6366f1', // indigo royal
    stroke: '#c7d2fe',
    labelVi: 'Hình vuông 2',
    labelEn: 'Square 2',
    trayX: 546,
    trayY: 215,
    defaultRot: 45,
  },
  PG: {
    id: 'PG',
    kind: 'PG',
    fill: '#a855f7', // vivid violet
    stroke: '#e9d5ff',
    labelVi: 'Hình bình hành',
    labelEn: 'Parallelogram',
    trayX: 464,
    trayY: 288,
    defaultRot: 0,
  },
  ST1: {
    id: 'ST1',
    kind: 'ST',
    fill: '#ef4444', // crimson red
    stroke: '#fecaca',
    labelVi: 'Tam giác nhỏ 1',
    labelEn: 'Small Tri 1',
    trayX: 546,
    trayY: 288,
    defaultRot: 90,
  },
  ST2: {
    id: 'ST2',
    kind: 'ST',
    fill: '#f97316', // bright orange
    stroke: '#fed7aa',
    labelVi: 'Tam giác nhỏ 2',
    labelEn: 'Small Tri 2',
    trayX: 464,
    trayY: 360,
    defaultRot: 180,
  },
  ST3: {
    id: 'ST3',
    kind: 'ST',
    fill: '#84cc16', // lime green
    stroke: '#d9f99d',
    labelVi: 'Tam giác nhỏ 3',
    labelEn: 'Small Tri 3',
    trayX: 546,
    trayY: 360,
    defaultRot: 270,
  },
};

const PIECE_ORDER: TangramPieceId[] = [
  'LT1',
  'LT2',
  'MT1',
  'MT2',
  'SQ1',
  'SQ2',
  'PG',
  'ST1',
  'ST2',
  'ST3',
];

// 15 Mathematically Verified 10-Piece Tangram Silhouettes (3 per Difficulty Tier)
const TANGRAM_PUZZLES: TangramPuzzleDef[] = [
  {
    id: 'e1',
    tier: 'easy',
    nameVi: 'Nơ Bướm 10 Mảnh',
    nameEn: '10-Piece Bowtie Candy',
    poses: [
      { id: 'LT1', tx: -0.66667, ty: 1.41421, rot: 315, flipped: false },
      { id: 'LT2', tx: 3.49509, ty: 1.41421, rot: 135, flipped: false },
      { id: 'SQ1', tx: 0.70711, ty: 2.12132, rot: 0, flipped: false },
      { id: 'SQ2', tx: 2.12132, ty: 2.12132, rot: 0, flipped: false },
      { id: 'ST1', tx: 0.4714, ty: 0.4714, rot: 0, flipped: false },
      { id: 'MT1', tx: 1.41421, ty: 0.94281, rot: 45, flipped: false },
      { id: 'ST2', tx: 2.35702, ty: 0.4714, rot: 90, flipped: false },
      { id: 'PG', tx: 1.41421, ty: -0.70711, rot: 135, flipped: false },
      { id: 'ST3', tx: 0.4714, ty: -0.94281, rot: 0, flipped: false },
      { id: 'MT2', tx: 1.41421, ty: 3.29983, rot: 225, flipped: false },
    ],
  },
  {
    id: 'e2',
    tier: 'easy',
    nameVi: 'Tấm Khiên Hoàng Gia',
    nameEn: 'Royal Shield',
    poses: [
      { id: 'LT1', tx: 0.66667, ty: 2, rot: 135, flipped: false },
      { id: 'LT2', tx: 2, ty: 0.66667, rot: 225, flipped: false },
      { id: 'MT1', tx: 3.33333, ty: 3.33333, rot: 180, flipped: false },
      { id: 'ST1', tx: 3.66667, ty: 1, rot: 315, flipped: false },
      { id: 'ST2', tx: 2, ty: 2.66667, rot: 45, flipped: false },
      { id: 'SQ1', tx: 3, ty: 2, rot: 45, flipped: false },
      { id: 'PG', tx: 1.5, ty: 3.5, rot: 0, flipped: true },
      { id: 'MT2', tx: 0.66667, ty: -0.66667, rot: 270, flipped: false },
      { id: 'SQ2', tx: 2, ty: -1, rot: 45, flipped: false },
      { id: 'ST3', tx: 3, ty: -0.33333, rot: 45, flipped: false },
    ],
  },
  {
    id: 'e3',
    tier: 'easy',
    nameVi: 'Cây Thông 10 Mảnh',
    nameEn: 'Pine Tree',
    poses: [
      { id: 'LT1', tx: -0.66667, ty: 2, rot: 315, flipped: false },
      { id: 'LT2', tx: -2, ty: 3.33333, rot: 45, flipped: false },
      { id: 'MT1', tx: 0.66667, ty: 3.33333, rot: 270, flipped: false },
      { id: 'ST1', tx: 0.33333, ty: 1, rot: 135, flipped: false },
      { id: 'ST2', tx: 2, ty: 2.66667, rot: 45, flipped: false },
      { id: 'SQ1', tx: 1, ty: 2, rot: 45, flipped: false },
      { id: 'PG', tx: 2.5, ty: 3.5, rot: 0, flipped: false },
      { id: 'MT2', tx: -1.33333, ty: 4.66667, rot: 0, flipped: false },
      { id: 'SQ2', tx: 0, ty: 5, rot: 45, flipped: false },
      { id: 'ST3', tx: 1, ty: 4.33333, rot: 225, flipped: false },
    ],
  },
  {
    id: 'm1',
    tier: 'medium',
    nameVi: 'Ngôi Nhà Nhỏ',
    nameEn: 'Cozy House',
    poses: [
      { id: 'LT1', tx: 2, ty: 1.33333, rot: 45, flipped: false },
      { id: 'LT2', tx: 0.66667, ty: 4, rot: 135, flipped: false },
      { id: 'ST1', tx: 3.66667, ty: 1, rot: 315, flipped: false },
      { id: 'MT1', tx: 3.33333, ty: 2.66667, rot: 90, flipped: false },
      { id: 'SQ1', tx: 3, ty: 4, rot: 45, flipped: false },
      { id: 'ST2', tx: 2, ty: 4.66667, rot: 45, flipped: false },
      { id: 'PG', tx: 1.5, ty: 5.5, rot: 0, flipped: true },
      { id: 'ST3', tx: 3, ty: 5.66667, rot: 45, flipped: false },
      { id: 'MT2', tx: 4.66667, ty: 2.66667, rot: 0, flipped: false },
      { id: 'SQ2', tx: 4, ty: 5, rot: 45, flipped: false },
    ],
  },
  {
    id: 'm2',
    tier: 'medium',
    nameVi: 'Thuyền Buồm Đôi',
    nameEn: 'Twin-Sail Cruiser',
    poses: [
      { id: 'LT1', tx: 2.66667, ty: 3, rot: 135, flipped: false },
      { id: 'LT2', tx: 5.33333, ty: 3, rot: 315, flipped: false },
      { id: 'MT1', tx: 1.33333, ty: 4.33333, rot: 180, flipped: false },
      { id: 'PG', tx: 1.5, ty: 5.5, rot: 0, flipped: false },
      { id: 'ST1', tx: 3, ty: 5.33333, rot: 225, flipped: false },
      { id: 'ST2', tx: 4, ty: 5.66667, rot: 45, flipped: false },
      { id: 'SQ1', tx: 5, ty: 5, rot: 45, flipped: false },
      { id: 'MT2', tx: 4.66667, ty: 1.66667, rot: 0, flipped: false },
      { id: 'SQ2', tx: 4, ty: 0, rot: 45, flipped: false },
      { id: 'ST3', tx: 7, ty: 4.66667, rot: 45, flipped: false },
    ],
  },
  {
    id: 'm3',
    tier: 'medium',
    nameVi: 'Tên Lửa Vũ Trụ',
    nameEn: 'Space Rocket',
    poses: [
      { id: 'MT1', tx: 0, ty: 0.94281, rot: 45, flipped: false },
      { id: 'LT1', tx: -0.4714, ty: 2.35702, rot: 0, flipped: false },
      { id: 'LT2', tx: 0.4714, ty: 3.29983, rot: 180, flipped: false },
      { id: 'ST1', tx: -1.88562, ty: 3.77124, rot: 180, flipped: false },
      { id: 'ST2', tx: 1.88562, ty: 3.77124, rot: 270, flipped: false },
      { id: 'SQ1', tx: -0.70711, ty: 4.94975, rot: 0, flipped: false },
      { id: 'SQ2', tx: 0.70711, ty: 4.94975, rot: 0, flipped: false },
      { id: 'MT2', tx: 0, ty: 6.12826, rot: 225, flipped: false },
      { id: 'ST3', tx: -0.94281, ty: 6.59966, rot: 270, flipped: false },
      { id: 'PG', tx: 1.41421, ty: 6.36396, rot: 135, flipped: false },
    ],
  },
  {
    id: 'h1',
    tier: 'hard',
    nameVi: 'Chú Mèo Ngồi',
    nameEn: 'Sitting Cat',
    poses: [
      { id: 'ST1', tx: 0.33333, ty: 1, rot: 135, flipped: false },
      { id: 'ST2', tx: 1.66667, ty: 1, rot: 315, flipped: false },
      { id: 'SQ1', tx: 1, ty: 2, rot: 45, flipped: false },
      { id: 'LT1', tx: 1.66667, ty: 5, rot: 135, flipped: false },
      { id: 'LT2', tx: 3, ty: 6.33333, rot: 45, flipped: false },
      { id: 'MT1', tx: 4.33333, ty: 5.66667, rot: 90, flipped: false },
      { id: 'PG', tx: 5.5, ty: 5.5, rot: 90, flipped: false },
      { id: 'ST3', tx: 6.66667, ty: 4, rot: 315, flipped: false },
      { id: 'MT2', tx: 4.33333, ty: 4.33333, rot: 180, flipped: false },
      { id: 'SQ2', tx: 1, ty: 8, rot: 45, flipped: false },
    ],
  },
  {
    id: 'h2',
    tier: 'hard',
    nameVi: 'Thiên Nga',
    nameEn: 'Graceful Swan',
    poses: [
      { id: 'ST1', tx: 0.66667, ty: 1, rot: 315, flipped: false },
      { id: 'PG', tx: 1.5, ty: 1.5, rot: 90, flipped: true },
      { id: 'ST2', tx: 1.33333, ty: 3, rot: 135, flipped: false },
      { id: 'LT1', tx: 2.66667, ty: 5, rot: 135, flipped: false },
      { id: 'LT2', tx: 4, ty: 6.33333, rot: 45, flipped: false },
      { id: 'MT1', tx: 4.66667, ty: 4.33333, rot: 270, flipped: false },
      { id: 'SQ1', tx: 5, ty: 3, rot: 45, flipped: false },
      { id: 'MT2', tx: 6.66667, ty: 4.33333, rot: 270, flipped: false },
      { id: 'SQ2', tx: 3, ty: 8, rot: 45, flipped: false },
      { id: 'ST3', tx: 6, ty: 5.66667, rot: 45, flipped: false },
    ],
  },
  {
    id: 'h3',
    tier: 'hard',
    nameVi: 'Cá Nhiệt Đới',
    nameEn: 'Tropical Fish',
    poses: [
      { id: 'PG', tx: 4.5, ty: -0.5, rot: 0, flipped: true },
      { id: 'LT1', tx: 3, ty: 1.33333, rot: 45, flipped: false },
      { id: 'LT2', tx: 3, ty: 2.66667, rot: 225, flipped: false },
      { id: 'ST1', tx: 2, ty: 3.66667, rot: 45, flipped: false },
      { id: 'SQ1', tx: 6, ty: 2, rot: 45, flipped: false },
      { id: 'ST2', tx: 6.66667, ty: 1, rot: 315, flipped: false },
      { id: 'MT1', tx: 7.33333, ty: 2.33333, rot: 180, flipped: false },
      { id: 'MT2', tx: 8.66667, ty: 1.66667, rot: 0, flipped: false },
      { id: 'SQ2', tx: 5, ty: 3, rot: 45, flipped: false },
      { id: 'ST3', tx: 8, ty: 3.66667, rot: 45, flipped: false },
    ],
  },
  {
    id: 'x1',
    tier: 'expert',
    nameVi: 'Mũi Tên Phản Lực',
    nameEn: 'Jet Arrow',
    poses: [
      { id: 'LT1', tx: 2.66667, ty: 2, rot: 135, flipped: false },
      { id: 'LT2', tx: 5.33333, ty: 2, rot: 315, flipped: false },
      { id: 'ST1', tx: 6.66667, ty: 1, rot: 315, flipped: false },
      { id: 'ST2', tx: 6.66667, ty: 3, rot: 315, flipped: false },
      { id: 'MT1', tx: 1.33333, ty: 1.33333, rot: 180, flipped: false },
      { id: 'SQ1', tx: 1, ty: 4, rot: 45, flipped: false },
      { id: 'PG', tx: 0.5, ty: 2.5, rot: 0, flipped: true },
      { id: 'MT2', tx: 4.66667, ty: 0.66667, rot: 0, flipped: false },
      { id: 'SQ2', tx: 0, ty: 5, rot: 45, flipped: false },
      { id: 'ST3', tx: -0.66667, ty: 2, rot: 135, flipped: false },
    ],
  },
  {
    id: 'x2',
    tier: 'expert',
    nameVi: 'Cáo Thông Minh',
    nameEn: 'Clever Fox',
    poses: [
      { id: 'ST1', tx: 0.33333, ty: 1, rot: 135, flipped: false },
      { id: 'ST2', tx: 1.66667, ty: 1, rot: 315, flipped: false },
      { id: 'SQ1', tx: 1, ty: 2, rot: 45, flipped: false },
      { id: 'MT1', tx: 1.66667, ty: 3.66667, rot: 0, flipped: false },
      { id: 'LT1', tx: 3, ty: 4.33333, rot: 45, flipped: false },
      { id: 'LT2', tx: 3, ty: 5.66667, rot: 225, flipped: false },
      { id: 'PG', tx: 6.5, ty: 4.5, rot: 0, flipped: true },
      { id: 'MT2', tx: 6.33333, ty: 5.66667, rot: 90, flipped: false },
      { id: 'SQ2', tx: 9, ty: 4, rot: 45, flipped: false },
      { id: 'ST3', tx: 3, ty: 7.66667, rot: 45, flipped: false },
    ],
  },
  {
    id: 'x3',
    tier: 'expert',
    nameVi: 'Chim Hải Âu',
    nameEn: 'Soaring Bird',
    poses: [
      { id: 'ST1', tx: 1, ty: 1.66667, rot: 45, flipped: false },
      { id: 'SQ1', tx: 3, ty: 2, rot: 45, flipped: false },
      { id: 'LT1', tx: 2.66667, ty: 4, rot: 135, flipped: false },
      { id: 'LT2', tx: 5, ty: 0.33333, rot: 45, flipped: false },
      { id: 'MT1', tx: 4.66667, ty: 2.66667, rot: 0, flipped: false },
      { id: 'ST2', tx: 1.66667, ty: 5, rot: 315, flipped: false },
      { id: 'PG', tx: 5.5, ty: 3.5, rot: 0, flipped: true },
      { id: 'MT2', tx: 3.66667, ty: -0.33333, rot: 0, flipped: false },
      { id: 'SQ2', tx: 7, ty: 4, rot: 45, flipped: false },
      { id: 'ST3', tx: 7, ty: 1.66667, rot: 45, flipped: false },
    ],
  },
  {
    id: 's1',
    tier: 'master',
    nameVi: 'Ngọn Nến Hoàng Gia',
    nameEn: 'Royal Candle',
    poses: [
      { id: 'SQ1', tx: 3, ty: 1, rot: 45, flipped: false },
      { id: 'ST1', tx: 3, ty: 2.33333, rot: 225, flipped: false },
      { id: 'MT1', tx: 2.66667, ty: 3.33333, rot: 270, flipped: false },
      { id: 'LT1', tx: 2.66667, ty: 6, rot: 135, flipped: false },
      { id: 'LT2', tx: 5.33333, ty: 6, rot: 315, flipped: false },
      { id: 'ST2', tx: 1, ty: 7.66667, rot: 45, flipped: false },
      { id: 'PG', tx: 5.5, ty: 8.5, rot: 0, flipped: false },
      { id: 'MT2', tx: 3.33333, ty: 7.33333, rot: 180, flipped: false },
      { id: 'SQ2', tx: 4, ty: 9, rot: 45, flipped: false },
      { id: 'ST3', tx: 7, ty: 7.66667, rot: 45, flipped: false },
    ],
  },
  {
    id: 's2',
    tier: 'master',
    nameVi: 'Vận Động Viên',
    nameEn: 'Sprinter',
    poses: [
      { id: 'SQ1', tx: 3, ty: 1, rot: 45, flipped: false },
      { id: 'ST1', tx: 2, ty: 2.33333, rot: 225, flipped: false },
      { id: 'LT1', tx: 2.66667, ty: 5, rot: 135, flipped: false },
      { id: 'LT2', tx: 4, ty: 3.66667, rot: 225, flipped: false },
      { id: 'MT1', tx: 5.33333, ty: 5.66667, rot: 90, flipped: false },
      { id: 'ST2', tx: 1, ty: 6.66667, rot: 45, flipped: false },
      { id: 'PG', tx: 6.5, ty: 7.5, rot: 0, flipped: true },
      { id: 'MT2', tx: 5.33333, ty: 4.33333, rot: 180, flipped: false },
      { id: 'SQ2', tx: 4, ty: 2, rot: 45, flipped: false },
      { id: 'ST3', tx: 1, ty: 2.66667, rot: 45, flipped: false },
    ],
  },
  {
    id: 's3',
    tier: 'master',
    nameVi: 'Tháp Chùa Cổ',
    nameEn: 'Ancient Pagoda',
    poses: [
      { id: 'ST1', tx: 3, ty: 0.66667, rot: 45, flipped: false },
      { id: 'SQ1', tx: 3, ty: 2, rot: 45, flipped: false },
      { id: 'MT1', tx: 2.66667, ty: 3.66667, rot: 0, flipped: false },
      { id: 'LT1', tx: 1.33333, ty: 5, rot: 315, flipped: false },
      { id: 'LT2', tx: 4, ty: 5.66667, rot: 225, flipped: false },
      { id: 'ST2', tx: 4, ty: 3.66667, rot: 45, flipped: false },
      { id: 'PG', tx: 2.5, ty: 7.5, rot: 0, flipped: false },
      { id: 'MT2', tx: 5.33333, ty: 3.66667, rot: 90, flipped: false },
      { id: 'SQ2', tx: 5, ty: 8, rot: 45, flipped: false },
      { id: 'ST3', tx: 1, ty: 3.33333, rot: 225, flipped: false },
    ],
  },
];

// ============================================================================
// GEOMETRY TRANSFORMS & CONGRUENCE MATCHING HELPERS
// ============================================================================
const transformPoints = (
  localPts: Point2D[],
  tx: number,
  ty: number,
  rotDeg: number,
  flipped: boolean,
  scale: number = 1
): Point2D[] => {
  const rad = (rotDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return localPts.map((pt) => {
    const px = (flipped ? -pt.x : pt.x) * scale;
    const py = pt.y * scale;
    return {
      x: px * c - py * s + tx,
      y: px * s + py * c + ty,
    };
  });
};

const pointsAttr = (pts: Point2D[]): string =>
  pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');

const arePolygonsCongruentAtPose = (
  polyA: Point2D[],
  polyB: Point2D[],
  tolerance: number
): boolean => {
  if (polyA.length !== polyB.length) return false;
  return polyA.every((a) =>
    polyB.some((b) => Math.hypot(a.x - b.x, a.y - b.y) <= tolerance)
  );
};

// Create initial unplaced tray state (scrambled angles on medium+ tiers)
const createInitialPieces = (
  puzzle: TangramPuzzleDef,
  difficulty: TangramDifficulty
): Record<TangramPieceId, ActivePieceState> => {
  const result = {} as Record<TangramPieceId, ActivePieceState>;
  const scrambleSteps =
    difficulty === 'easy'
      ? [0]
      : difficulty === 'medium'
        ? [45, 90, 180]
        : [45, 90, 135, 180, 225, 270];

  PIECE_ORDER.forEach((id, idx) => {
    const style = PIECE_STYLES[id];
    const targetPose = puzzle.poses.find((p) => p.id === id);
    const baseRot =
      difficulty === 'easy' && targetPose
        ? targetPose.rot
        : (style.defaultRot + scrambleSteps[idx % scrambleSteps.length]) % 360;

    result[id] = {
      id,
      kind: style.kind,
      inTray: true,
      x: 0,
      y: 0,
      rot: baseRot,
      flipped: difficulty === 'easy' && targetPose ? targetPose.flipped : false,
      snappedSlotId: null,
    };
  });
  return result;
};

// ============================================================================
// FORMATTING & TOP-3 RECORDS HELPERS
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

const capToTop3PerTier = (list: TangramRecord[]): TangramRecord[] => {
  const grouped = new Map<TangramDifficulty, TangramRecord[]>();
  for (const item of list) {
    const arr = grouped.get(item.difficulty) ?? [];
    arr.push(item);
    grouped.set(item.difficulty, arr);
  }
  const result: TangramRecord[] = [];
  for (const meta of TANGRAM_DIFFICULTIES) {
    const bucket = grouped.get(meta.id) ?? [];
    bucket.sort((a, b) => a.timeMs - b.timeMs || b.createdAt - a.createdAt);
    result.push(...bucket.slice(0, 3));
  }
  return result;
};

const loadStoredRecords = (): TangramRecord[] => {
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
// MAIN TANGRAM PAGE COMPONENT
// ============================================================================
interface TangramPageProps {
  onBack: () => void;
}

const SVG_W = 600;
const SVG_H = 420;
const BOARD_W = 415; // x: 0..415 is playfield; 420..600 is tray

export const TangramPage: React.FC<TangramPageProps> = ({ onBack }) => {
  const { tr, language } = useLanguage();
  const isVi = language === 'vi';

  const [difficulty, setDifficulty] = useState<TangramDifficulty>('easy');
  const [levelIdx, setLevelIdx] = useState<number>(0);

  const tierPuzzles = useMemo(
    () => TANGRAM_PUZZLES.filter((p) => p.tier === difficulty),
    [difficulty]
  );
  const puzzle = tierPuzzles[levelIdx % tierPuzzles.length] ?? TANGRAM_PUZZLES[0];

  const [pieces, setPieces] = useState<Record<TangramPieceId, ActivePieceState>>(() =>
    createInitialPieces(puzzle, difficulty)
  );
  const [selectedPieceId, setSelectedPieceId] = useState<TangramPieceId | null>(null);
  const [draggingId, setDraggingId] = useState<TangramPieceId | null>(null);
  const [drawOrder, setDrawOrder] = useState<TangramPieceId[]>(PIECE_ORDER);

  const [status, setStatus] = useState<GameStatus>('idle');
  const [moves, setMoves] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isSoundOn, setIsSoundOn] = useState(true);
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<TangramDifficulty | 'all'>('all');
  const [records, setRecords] = useState<TangramRecord[]>(() => loadStoredRecords());
  const [isNewRecord, setIsNewRecord] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragMetaRef = useRef<{
    pieceId: TangramPieceId;
    startSvgX: number;
    startSvgY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);

  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const accumulatedRef = useRef<number>(0);

  const diffMeta = useMemo(
    () =>
      TANGRAM_DIFFICULTIES.find((d) => d.id === difficulty) ??
      TANGRAM_DIFFICULTIES[0],
    [difficulty]
  );

  // Compute optimal SVG world-to-viewBox transform so current puzzle fits snugly centered in playfield
  const viewportFit = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pose of puzzle.poses) {
      const poly = transformPoints(
        RAW_LOCAL_SHAPES[pose.id],
        pose.tx,
        pose.ty,
        pose.rot,
        pose.flipped
      );
      for (const pt of poly) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }
    }
    const worldW = Math.max(2, maxX - minX);
    const worldH = Math.max(2, maxY - minY);
    const targetBoxW = BOARD_W - 76;
    const targetBoxH = SVG_H - 76;
    const scale = Math.min(targetBoxW / worldW, targetBoxH / worldH, 48);
    const cxWorld = (minX + maxX) / 2;
    const cyWorld = (minY + maxY) / 2;
    const offsetX = BOARD_W / 2 - cxWorld * scale;
    const offsetY = SVG_H / 2 - cyWorld * scale;
    return { scale, offsetX, offsetY };
  }, [puzzle]);

  const worldToSvg = useCallback(
    (wx: number, wy: number): Point2D => ({
      x: wx * viewportFit.scale + viewportFit.offsetX,
      y: wy * viewportFit.scale + viewportFit.offsetY,
    }),
    [viewportFit]
  );

  const svgToWorld = useCallback(
    (sx: number, sy: number): Point2D => ({
      x: (sx - viewportFit.offsetX) / viewportFit.scale,
      y: (sy - viewportFit.offsetY) / viewportFit.scale,
    }),
    [viewportFit]
  );

  const clientToSvg = useCallback((clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * SVG_W,
      y: ((clientY - rect.top) / rect.height) * SVG_H,
    };
  }, []);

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
    (targetDiff: TangramDifficulty, targetLevelIdx: number) => {
      stopTimer();
      accumulatedRef.current = 0;
      const list = TANGRAM_PUZZLES.filter((p) => p.tier === targetDiff);
      const nextPuzzle = list[targetLevelIdx % list.length] ?? TANGRAM_PUZZLES[0];
      setDifficulty(targetDiff);
      setLevelIdx(targetLevelIdx % list.length);
      setPieces(createInitialPieces(nextPuzzle, targetDiff));
      setSelectedPieceId(null);
      setDraggingId(null);
      setDrawOrder(PIECE_ORDER);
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
    setPieces(createInitialPieces(puzzle, difficulty));
    setSelectedPieceId(null);
    setDraggingId(null);
    setDrawOrder(PIECE_ORDER);
    setStatus('idle');
    setMoves(0);
    setHintsUsed(0);
    setElapsedMs(0);
    setIsNewRecord(false);
  }, [puzzle, difficulty, stopTimer]);

  const handleVictory = useCallback(
    (finalTimeMs: number, finalMoves: number, finalHints: number) => {
      stopTimer();
      setElapsedMs(finalTimeMs);
      setStatus('completed');
      setDraggingId(null);
      setSelectedPieceId(null);

      const newEntry: TangramRecord = {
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

  // Try snapping a piece into any unoccupied compatible target slot
  const trySnapPiece = useCallback(
    (
      candidate: ActivePieceState,
      currentPieces: Record<TangramPieceId, ActivePieceState>
    ): ActivePieceState => {
      if (candidate.inTray) return { ...candidate, snappedSlotId: null };

      const usedSlots = new Set<TangramPieceId>();
      for (const id of PIECE_ORDER) {
        if (id !== candidate.id && currentPieces[id].snappedSlotId) {
          usedSlots.add(currentPieces[id].snappedSlotId as TangramPieceId);
        }
      }

      const candidatePoly = transformPoints(
        RAW_LOCAL_SHAPES[candidate.id],
        candidate.x,
        candidate.y,
        candidate.rot,
        candidate.flipped
      );

      for (const pose of puzzle.poses) {
        if (PIECE_STYLES[pose.id].kind !== candidate.kind) continue;
        if (usedSlots.has(pose.id)) continue;

        const targetPoly = transformPoints(
          RAW_LOCAL_SHAPES[pose.id],
          pose.tx,
          pose.ty,
          pose.rot,
          pose.flipped
        );

        // Vertex congruence check (handles congruent LT1/LT2, ST1/ST2, and SQ/PG symmetries automatically!)
        if (arePolygonsCongruentAtPose(candidatePoly, targetPoly, 0.45)) {
          return {
            ...candidate,
            x: pose.tx,
            y: pose.ty,
            rot: pose.rot,
            flipped: pose.flipped,
            snappedSlotId: pose.id,
          };
        }
      }

      return { ...candidate, snappedSlotId: null };
    },
    [puzzle]
  );

  const checkSolved = useCallback(
    (nextPieces: Record<TangramPieceId, ActivePieceState>, nextMoves: number, nextHints: number) => {
      const snappedCount = PIECE_ORDER.filter(
        (id) => nextPieces[id].snappedSlotId !== null
      ).length;
      if (snappedCount === PIECE_ORDER.length) {
        const finalTime =
          accumulatedRef.current + (performance.now() - startTimeRef.current);
        handleVictory(finalTime, nextMoves, nextHints);
      }
    },
    [handleVictory]
  );

  // Rotate selected or clicked piece by delta degrees (45° increments)
  const rotatePiece = useCallback(
    (pieceId: TangramPieceId, deltaDeg: number) => {
      if (status !== 'running') return;
      let didSnap = false;
      const nextMoves = moves + 1;
      setPieces((prev) => {
        const cur = prev[pieceId];
        if (!cur) return prev;
        const rotated: ActivePieceState = {
          ...cur,
          rot: (cur.rot + deltaDeg + 360) % 360,
          snappedSlotId: null,
        };
        const afterSnap = trySnapPiece(rotated, prev);
        didSnap = afterSnap.snappedSlotId !== null;
        const next = { ...prev, [pieceId]: afterSnap };
        setTimeout(() => checkSolved(next, nextMoves, hintsUsed), 0);
        return next;
      });
      setMoves(nextMoves);
      if (isSoundOn && didSnap) playSpeakerChime('correct');
    },
    [status, moves, hintsUsed, trySnapPiece, checkSolved, isSoundOn]
  );

  const flipPiece = useCallback(
    (pieceId: TangramPieceId) => {
      if (status !== 'running') return;
      const nextMoves = moves + 1;
      setPieces((prev) => {
        const cur = prev[pieceId];
        if (!cur) return prev;
        const toggled: ActivePieceState = {
          ...cur,
          flipped: !cur.flipped,
          snappedSlotId: null,
        };
        const afterSnap = trySnapPiece(toggled, prev);
        const next = { ...prev, [pieceId]: afterSnap };
        if (isSoundOn && afterSnap.snappedSlotId) playSpeakerChime('correct');
        setTimeout(() => checkSolved(next, nextMoves, hintsUsed), 0);
        return next;
      });
      setMoves(nextMoves);
    },
    [status, moves, hintsUsed, trySnapPiece, checkSolved, isSoundOn]
  );

  // Keyboard shortcuts for smooth rotation / flipping
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'running' || !selectedPieceId || isGuideModalOpen || isHistoryModalOpen) {
        return;
      }
      if (e.key === 'r' || e.key === 'R' || e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        rotatePiece(selectedPieceId, 45);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        rotatePiece(selectedPieceId, -45);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        flipPiece(selectedPieceId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, selectedPieceId, isGuideModalOpen, isHistoryModalOpen, rotatePiece, flipPiece]);

  // Pointer handlers on SVG stage
  const handlePiecePointerDown = (
    e: React.PointerEvent<SVGPolygonElement>,
    pieceId: TangramPieceId
  ) => {
    if (status !== 'running') return;
    e.stopPropagation();
    const svgPt = clientToSvg(e.clientX, e.clientY);

    setSelectedPieceId(pieceId);
    setDraggingId(pieceId);
    setDrawOrder((prev) => [...prev.filter((id) => id !== pieceId), pieceId]);

    const cur = pieces[pieceId];
    const worldPt = svgToWorld(svgPt.x, svgPt.y);

    if (cur.inTray) {
      // Lift out of tray directly to cursor position on full world scale
      setPieces((prev) => ({
        ...prev,
        [pieceId]: {
          ...prev[pieceId],
          inTray: false,
          x: worldPt.x,
          y: worldPt.y,
          snappedSlotId: null,
        },
      }));
      dragMetaRef.current = {
        pieceId,
        startSvgX: svgPt.x,
        startSvgY: svgPt.y,
        offsetX: 0,
        offsetY: 0,
        moved: false,
      };
    } else {
      dragMetaRef.current = {
        pieceId,
        startSvgX: svgPt.x,
        startSvgY: svgPt.y,
        offsetX: cur.x - worldPt.x,
        offsetY: cur.y - worldPt.y,
        moved: false,
      };
    }

    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || status !== 'running') return;
    const svgPt = clientToSvg(e.clientX, e.clientY);
    if (Math.hypot(svgPt.x - meta.startSvgX, svgPt.y - meta.startSvgY) > 5) {
      meta.moved = true;
    }
    const worldPt = svgToWorld(svgPt.x, svgPt.y);
    setPieces((prev) => ({
      ...prev,
      [meta.pieceId]: {
        ...prev[meta.pieceId],
        inTray: false,
        x: worldPt.x + meta.offsetX,
        y: worldPt.y + meta.offsetY,
        snappedSlotId: null,
      },
    }));
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const meta = dragMetaRef.current;
    dragMetaRef.current = null;
    setDraggingId(null);

    try {
      if (svgRef.current?.hasPointerCapture(e.pointerId)) {
        svgRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (!meta || status !== 'running') return;
    const svgPt = clientToSvg(e.clientX, e.clientY);

    if (!meta.moved) {
      // Short click/tap on piece => rotate +45° cleanly
      rotatePiece(meta.pieceId, 45);
      return;
    }

    // Released inside tray region => dock back neatly into right tray
    if (svgPt.x > BOARD_W + 6) {
      setPieces((prev) => ({
        ...prev,
        [meta.pieceId]: {
          ...prev[meta.pieceId],
          inTray: true,
          snappedSlotId: null,
        },
      }));
      setMoves((m) => m + 1);
      return;
    }

    // Released inside playfield => test magnetic snap
    const nextMoves = moves + 1;
    let snappedNow = false;
    setPieces((prev) => {
      const snappedPiece = trySnapPiece(prev[meta.pieceId], prev);
      snappedNow = snappedPiece.snappedSlotId !== null;
      const next = { ...prev, [meta.pieceId]: snappedPiece };
      setTimeout(() => checkSolved(next, nextMoves, hintsUsed), 0);
      return next;
    });
    setMoves(nextMoves);
    if (isSoundOn && snappedNow) playSpeakerChime('correct');
  };

  // Smart Hint: places 1 unsnapped piece directly into a compatible unoccupied slot
  const handleHint = () => {
    if (status !== 'running') return;
    const unsnappedId = PIECE_ORDER.find((id) => pieces[id].snappedSlotId === null);
    if (!unsnappedId) return;

    const usedSlots = new Set(
      PIECE_ORDER.map((id) => pieces[id].snappedSlotId).filter(Boolean) as TangramPieceId[]
    );
    const kind = PIECE_STYLES[unsnappedId].kind;
    const targetPose = puzzle.poses.find(
      (p) => PIECE_STYLES[p.id].kind === kind && !usedSlots.has(p.id)
    );
    if (!targetPose) return;

    const nextHints = hintsUsed + 1;
    const nextMoves = moves + 1;
    setHintsUsed(nextHints);
    setMoves(nextMoves);
    setSelectedPieceId(unsnappedId);

    setPieces((prev) => {
      const next: Record<TangramPieceId, ActivePieceState> = {
        ...prev,
        [unsnappedId]: {
          ...prev[unsnappedId],
          inTray: false,
          x: targetPose.tx,
          y: targetPose.ty,
          rot: targetPose.rot,
          flipped: targetPose.flipped,
          snappedSlotId: targetPose.id,
        },
      };
      setTimeout(() => checkSolved(next, nextMoves, nextHints), 0);
      return next;
    });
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

  const placedCount = useMemo(
    () => PIECE_ORDER.filter((id) => pieces[id].snappedSlotId !== null).length,
    [pieces]
  );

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

  const trayScale = Math.min(18, viewportFit.scale * 0.42);
  const selectedPiece = selectedPieceId ? pieces[selectedPieceId] : null;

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
          {isVisualGuideButtonVisible('TangramPage') && (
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
                loadLevel(difficulty, levelIdx + 1);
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
            onClick={() => loadLevel(difficulty, levelIdx + 1)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/60 hover:border-blue-300 text-blue-200 hover:text-white text-[11px] sm:text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-blue-300 shrink-0" />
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

      {/* Main Tangram Arena Card */}
      <div className="rounded-3xl border border-blue-500/35 bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-slate-950/95 p-3.5 sm:p-5 shadow-2xl relative overflow-hidden space-y-3.5">
        {/* Header & 5 Difficulty Tiers */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-500/15 border border-blue-400/40 shrink-0">
              <Shapes className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <h2 className="font-extrabold text-white text-base sm:text-xl leading-snug tracking-tight">
                {tr('Tangram — Xếp Hình 10 Mảnh', 'Tangram — 10-Piece Silhouette')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                {isVi ? diffMeta.descVi : diffMeta.descEn}
              </p>
            </div>
          </div>

          {/* 5 Difficulty Segmented Selector (Single horizontal row, active yellow) */}
          <div className="flex flex-nowrap items-center justify-between sm:justify-start gap-0.5 sm:gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-700/80 w-full lg:w-auto overflow-x-auto">
            {TANGRAM_DIFFICULTIES.map((lvl) => {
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
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-blue-500/20 border border-blue-400/50 text-blue-200 font-bold">
              {isVi ? diffMeta.labelVi : diffMeta.labelEn} · {isVi ? puzzle.nameVi : puzzle.nameEn}
            </span>

            {/* Level Pills (1..3 per tier) */}
            <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800">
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

            <span className="px-2.5 py-1 rounded-lg bg-slate-950/90 border border-slate-800 text-slate-200 font-semibold tabular-nums">
              {tr('Mảnh ghép', 'Pieces')}: {placedCount}/10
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

        {/* Ready Gate (idle) OR Victory Screen OR Vivid Cobalt Tangram Board */}
        {status === 'idle' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-blue-500/35 p-6 sm:p-10 text-center space-y-5 animate-in fade-in duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-blue-500/15 border border-blue-400/35 text-blue-300">
              <Shapes className="w-11 h-11" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                {tr('Sẵn sàng thử thách?', 'Ready for the Challenge?')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Cấp độ: ${diffMeta.labelVi} · Hình mẫu #${(levelIdx % tierPuzzles.length) + 1}: ${puzzle.nameVi}`
                  : `Level: ${diffMeta.labelEn} · Figure #${(levelIdx % tierPuzzles.length) + 1}: ${puzzle.nameEn}`}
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
          <div className="rounded-3xl bg-slate-950/90 border border-blue-500/45 p-6 sm:p-10 text-center space-y-5 animate-in zoom-in-95 duration-200 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-blue-500/15 border border-blue-400/40 text-blue-300">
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
                {tr('Hoàn Thành Tangram!', 'Tangram Completed!')}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `${diffMeta.labelVi} · ${puzzle.nameVi} · Thời gian: ${formatDurationClock(elapsedMs)} · Lượt: ${moves} · Gợi ý: ${hintsUsed}`
                  : `${diffMeta.labelEn} · ${puzzle.nameEn} · Time: ${formatDurationClock(elapsedMs)} · Moves: ${moves} · Hints: ${hintsUsed}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => loadLevel(difficulty, levelIdx + 1)}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-400 to-cyan-400 hover:from-blue-300 hover:to-cyan-300 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-blue-500/25 active:scale-95 transition-all cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>{tr('Hình Tiếp Theo', 'Next Figure')}</span>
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
            {/* Cobalt Blue Tangram Playfield + Side Dock inspired by user's screenshot */}
            <div className="relative w-full max-w-[740px] rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0e56e8] via-[#0a41bf] to-[#082f96] border-2 border-blue-400/60 p-2 sm:p-3 shadow-2xl">
              {/* Pause Overlay */}
              {status === 'paused' && (
                <div className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4 rounded-2xl sm:rounded-3xl">
                  <Pause className="w-10 h-10 text-blue-300" />
                  <p className="text-base sm:text-lg font-bold text-white">
                    {tr('Trò chơi đang tạm dừng', 'Game Paused')}
                  </p>
                  <button
                    type="button"
                    onClick={togglePause}
                    className="px-5 py-2.5 rounded-xl bg-blue-400 hover:bg-blue-300 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer active:scale-95 transition-all"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>{tr('Tiếp tục chơi', 'Resume Game')}</span>
                  </button>
                </div>
              )}

              <svg
                ref={svgRef}
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                onPointerCancel={handleSvgPointerUp}
                onPointerDown={() => setSelectedPieceId(null)}
                className="w-full aspect-[10/7] rounded-xl select-none touch-none"
              >
                <defs>
                  <pattern
                    id="tangram-grid-bg"
                    width="30"
                    height="30"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 30 0 L 0 0 0 30"
                      fill="none"
                      stroke="#ffffff"
                      strokeOpacity="0.06"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>

                {/* Playfield subtle grid + Tray separator */}
                <rect x="0" y="0" width={BOARD_W} height={SVG_H} fill="url(#tangram-grid-bg)" />
                <rect
                  x={BOARD_W + 4}
                  y="10"
                  width={SVG_W - BOARD_W - 14}
                  height={SVG_H - 20}
                  rx="18"
                  fill="#06226f"
                  fillOpacity="0.55"
                  stroke="#60a5fa"
                  strokeOpacity="0.35"
                  strokeWidth="1.5"
                />

                {/* TARGET SILHOUETTE: Pass 1 = Crisp outer white contour; Pass 2 = Deep navy interior; Pass 3 (Easy) = Faint inner seam hint */}
                <g>
                  {puzzle.poses.map((pose) => {
                    const poly = transformPoints(
                      RAW_LOCAL_SHAPES[pose.id],
                      pose.tx,
                      pose.ty,
                      pose.rot,
                      pose.flipped
                    ).map((pt) => worldToSvg(pt.x, pt.y));
                    return (
                      <polygon
                        key={`outline-${pose.id}`}
                        points={pointsAttr(poly)}
                        fill="#ffffff"
                        stroke="#ffffff"
                        strokeWidth={7}
                        strokeLinejoin="round"
                      />
                    );
                  })}

                  {puzzle.poses.map((pose) => {
                    const poly = transformPoints(
                      RAW_LOCAL_SHAPES[pose.id],
                      pose.tx,
                      pose.ty,
                      pose.rot,
                      pose.flipped
                    ).map((pt) => worldToSvg(pt.x, pt.y));
                    return (
                      <polygon
                        key={`fill-${pose.id}`}
                        points={pointsAttr(poly)}
                        fill="#0b2266"
                        stroke="#0b2266"
                        strokeWidth={1.5}
                        strokeLinejoin="round"
                      />
                    );
                  })}

                  {difficulty === 'easy' &&
                    puzzle.poses.map((pose) => {
                      const poly = transformPoints(
                        RAW_LOCAL_SHAPES[pose.id],
                        pose.tx,
                        pose.ty,
                        pose.rot,
                        pose.flipped
                      ).map((pt) => worldToSvg(pt.x, pt.y));
                      return (
                        <polygon
                          key={`hint-seam-${pose.id}`}
                          points={pointsAttr(poly)}
                          fill="none"
                          stroke="#93c5fd"
                          strokeOpacity={0.32}
                          strokeWidth={1.5}
                          strokeDasharray="4 4"
                          strokeLinejoin="round"
                        />
                      );
                    })}
                </g>

                {/* Faint tray shadow markers for parked pieces */}
                {PIECE_ORDER.map((id) => {
                  const style = PIECE_STYLES[id];
                  const ghostPoly = transformPoints(
                    RAW_LOCAL_SHAPES[id],
                    style.trayX,
                    style.trayY,
                    style.defaultRot,
                    false,
                    trayScale
                  );
                  return (
                    <polygon
                      key={`tray-slot-${id}`}
                      points={pointsAttr(ghostPoly)}
                      fill="#1d4ed8"
                      fillOpacity="0.3"
                      stroke="#60a5fa"
                      strokeOpacity="0.2"
                      strokeWidth="1"
                      className="pointer-events-none"
                    />
                  );
                })}

                {/* ACTIVE 10 COLORFUL TANGRAM PIECES */}
                {drawOrder.map((id) => {
                  const p = pieces[id];
                  const style = PIECE_STYLES[id];
                  const isSelected = selectedPieceId === id;
                  const isDragging = draggingId === id;
                  const isSnapped = p.snappedSlotId !== null;

                  let svgPoly: Point2D[];
                  if (p.inTray) {
                    svgPoly = transformPoints(
                      RAW_LOCAL_SHAPES[id],
                      style.trayX,
                      style.trayY,
                      p.rot,
                      p.flipped,
                      trayScale
                    );
                  } else {
                    const centerSvg = worldToSvg(p.x, p.y);
                    svgPoly = transformPoints(
                      RAW_LOCAL_SHAPES[id],
                      centerSvg.x,
                      centerSvg.y,
                      p.rot,
                      p.flipped,
                      viewportFit.scale
                    );
                  }

                  return (
                    <polygon
                      key={`piece-${id}`}
                      points={pointsAttr(svgPoly)}
                      fill={style.fill}
                      fillOpacity={isDragging ? 0.94 : 0.98}
                      stroke={isSelected || isDragging ? '#ffffff' : isSnapped ? '#ffffff' : style.stroke}
                      strokeWidth={isSelected || isDragging ? 3 : isSnapped ? 2.2 : 1.5}
                      strokeLinejoin="round"
                      onPointerDown={(e) => handlePiecePointerDown(e, id)}
                      className={isDragging ? 'cursor-grabbing' : 'cursor-grab'}
                      style={{
                        filter: isDragging
                          ? 'drop-shadow(0 8px 14px rgba(0,0,0,0.45))'
                          : isSnapped
                            ? 'none'
                            : 'drop-shadow(0 3px 6px rgba(0,0,0,0.35))',
                      }}
                    />
                  );
                })}
              </svg>

              {/* Bottom Tactile Control Toolbar (Rotate, Flip, Hint, Reset) */}
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={!selectedPiece}
                  onClick={() => selectedPiece && rotatePiece(selectedPiece.id, -45)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-blue-400/40 text-slate-100 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-sky-300" />
                  <span>-45°</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedPiece}
                  onClick={() => selectedPiece && rotatePiece(selectedPiece.id, 45)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-blue-400/40 text-slate-100 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCw className="w-3.5 h-3.5 text-sky-300" />
                  <span>+45°</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedPiece}
                  onClick={() => selectedPiece && flipPiece(selectedPiece.id)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-purple-400/40 text-purple-100 text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5 text-purple-300" />
                  <span>{tr('Lật hình', 'Flip')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleHint}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 border border-amber-200 text-slate-950 text-xs font-extrabold transition-all cursor-pointer active:scale-95 shadow-lg"
                >
                  <Lightbulb className="w-4 h-4 text-slate-950" />
                  <span>
                    {tr('Gợi ý', 'Hint')} ({hintsUsed})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={resetBoardOnly}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-blue-400/40 text-slate-100 text-xs font-bold transition-all cursor-pointer active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-blue-300" />
                  <span>{tr('Làm lại', 'Reset')}</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] sm:text-xs text-slate-400 text-center max-w-lg">
              {tr(
                'Kéo thả 10 mảnh ghép từ khay vào khung trắng; chạm vào mảnh hoặc bấm nút ±45° để xoay, nút Lật cho hình bình hành.',
                'Drag all 10 pieces from the tray into the silhouette; tap a piece or use ±45° to rotate, and Flip for the parallelogram.'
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
            className="w-full max-w-lg rounded-3xl bg-slate-900 border border-blue-500/40 p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-400" />
                <h3 className="text-base sm:text-lg font-extrabold text-white">
                  {tr('Hướng dẫn chơi Tangram', 'Tangram Guide')}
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
                <strong className="text-blue-300">
                  {tr('Mục tiêu:', 'Goal:')}
                </strong>{' '}
                {tr(
                  'Sắp xếp khít toàn bộ 10 mảnh ghép hình học vào bên trong đường viền trắng để tạo thành hình bóng hoàn chỉnh không chồng chéo.',
                  'Fit all 10 geometric pieces neatly inside the white target outline without overlapping to recreate the complete silhouette.'
                )}
              </p>
              <p>
                <strong className="text-emerald-300">
                  {tr('Cách thao tác:', 'Controls:')}
                </strong>{' '}
                {tr(
                  'Kéo mảnh từ khay bên phải đặt vào vùng bóng, chạm nhẹ vào mảnh để xoay 45° (hoặc dùng phím R / mũi tên), bấm Lật hình khi cần đổi chiều hình bình hành tím.',
                  'Drag pieces from the right tray onto the target silhouette, tap a piece to rotate +45° (or press R / arrow keys), and press Flip to mirror the purple parallelogram.'
                )}
              </p>
              <div className="rounded-2xl bg-slate-950/90 border border-slate-800 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-amber-300">
                  {tr('Mẹo xếp Tangram nhanh:', 'Quick Tangram Tips:')}
                </div>
                <p className="text-xs text-slate-300">
                  {tr(
                    'Đặt 2 tam giác lớn vào những phần rộng nhất trước để khóa khung tổng thể, sau đó mới lấp các góc nhọn và phần đuôi bằng tam giác nhỏ, hình vuông và hình bình hành.',
                    'Place the 2 largest triangles first to anchor the widest sections, then fill corners and tails using the small triangles, square, and parallelogram.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-blue-400 hover:bg-blue-300 text-slate-950 text-xs font-extrabold cursor-pointer active:scale-95"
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
                  <span>{tr('Top 3 Kỷ Lục Tangram', 'Tangram Top 3 Records')}</span>
                </h3>
                <p className="text-xs text-slate-400">
                  {tr(
                    'Top 3 thành tích nhanh nhất theo từng cấp độ Tangram',
                    'Top 3 fastest completion records per Tangram difficulty'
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
                {TANGRAM_DIFFICULTIES.map((d) => (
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
                    'Chưa có lịch sử hoàn thành ở cấp độ này. Hãy ghép một hình để lưu kỷ lục!',
                    'No completed runs yet for this level. Solve a Tangram to set your record!'
                  )}
                </div>
              ) : (
                filteredHistory.map((item, index) => {
                  const lvlMeta = TANGRAM_DIFFICULTIES.find(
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
                        <span className="font-bold text-blue-300">
                          {isVi ? lvlMeta?.labelVi : lvlMeta?.labelEn} ·{' '}
                          {isVi ? item.puzzleNameVi : item.puzzleNameEn}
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
