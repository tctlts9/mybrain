/**
 * ============================================================================
 * FILE: SchulteTableChallengePage.tsx — TRANG THỬ THÁCH TỐC ĐỘ BẢNG SCHULTE (3 LƯỢT)
 * ============================================================================
 * Công việc của file:
 * 1. Tổ chức thử thách gồm 3 vòng liên tiếp (TOTAL_ROUNDS = 3), mỗi vòng có giới hạn thời gian tùy chỉnh (giây).
 * 2. Theo dõi đếm ngược, tự động kết thúc vòng nếu hết giờ, lưu lịch sử từng vòng (thời gian, số lỗi, tiến độ).
 * 3. Hỗ trợ chọn kích thước lưới (3x3..6x6), chiều đếm (tăng/giảm), Tâm điểm, Đánh dấu ô đã tìm và Giọng nói.
 * 4. Hiển thị màn hình tổng kết sau 3 lượt và nút chuyển sang Thử thách khó (theo buttonVisibility.ts).
 * ============================================================================
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Timer,
  Zap,
  Trophy,
  RotateCcw,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertCircle,
  Play,
  ArrowRight,
  Target,
  ArrowUpDown,
  Mic,
  MicOff,
  AlertTriangle,
  Gauge,
  Clock,
} from 'lucide-react';
import { useLanguage } from '../../context/translations';
import { playSpeakerChime } from '../../utils/mental-math-voice';
import { parseSchulteVoiceActions } from '../../utils/brain-training-voice';
import { isDifficultLevelChallengeButtonVisible } from '../../config/button-visibility';

export type SchulteGridSize = 3 | 4 | 5 | 6;
type OrderMode = 'asc' | 'desc';
type TimeLimit = number;
type ChallengeStatus = 'idle' | 'running' | 'round-ended' | 'completed';

interface SchulteTableChallengePageProps {
  onBack: () => void;
  initialGridSize?: SchulteGridSize;
  onOpenDifficultyChallenge?: (gridSize: SchulteGridSize) => void;
}

interface RoundHistoryItem {
  roundIndex: number;
  gridSize: SchulteGridSize;
  passed: boolean;
  elapsedSec: number;
  mistakes: number;
  foundCount: number;
  totalCount: number;
}

// Số lượt chơi mặc định trong 1 phiên Thử thách & danh sách kích thước bảng
const TOTAL_ROUNDS = 3;
const GRID_SIZES: SchulteGridSize[] = [3, 4, 5, 6];
const ROW_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// Sinh mảng số 1..N^2 đã xáo trộn ngẫu nhiên
const generateShuffledNumbers = (size: SchulteGridSize): number[] => {
  const total = size * size;
  const arr = Array.from({ length: total }, (_, i) => i + 1);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

export const SchulteTableChallengePage: React.FC<SchulteTableChallengePageProps> = ({
  onBack,
  initialGridSize = 5,
  onOpenDifficultyChallenge,
}) => {
  const { language, tr } = useLanguage();
  const isVi = language === 'vi';

  // Challenge Config
  const [gridSize, setGridSize] = useState<SchulteGridSize>(initialGridSize);
  const [orderMode, setOrderMode] = useState<OrderMode>('asc');
  const [timeLimit, setTimeLimit] = useState<TimeLimit>(60);
  const [limitDraft, setLimitDraft] = useState<string>('60');
  const isEditingLimitRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isEditingLimitRef.current) {
      setLimitDraft(String(timeLimit));
    }
  }, [timeLimit]);
  const [showCenterDot, setShowCenterDot] = useState<boolean>(true);
  const [highlightFound, setHighlightFound] = useState<boolean>(true);
  const [isSoundOn, setIsSoundOn] = useState<boolean>(true);

  // Session & Board State
  const [status, setStatus] = useState<ChallengeStatus>('idle');
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [numbers, setNumbers] = useState<number[]>(() => generateShuffledNumbers(initialGridSize));
  const [nextTarget, setNextTarget] = useState<number>(1);
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [roundElapsedMs, setRoundElapsedMs] = useState<number>(0);
  const [mistakes, setMistakes] = useState<number>(0);
  const [wrongTile, setWrongTile] = useState<number | null>(null);
  const [roundOutcome, setRoundOutcome] = useState<'idle' | 'passed' | 'timeout'>('idle');

  // Voice Input State
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string>('');
  const [voiceError, setVoiceError] = useState<string>('');
  const [lastMarkedByVoice, setLastMarkedByVoice] = useState<number | null>(null);

  // Stats & Transition
  const [passedCount, setPassedCount] = useState<number>(0);
  const [roundHistory, setRoundHistory] = useState<RoundHistoryItem[]>([]);

  const countdownRef = useRef<number | null>(null);
  const roundStartRef = useRef<number>(0);
  const wrongTimeoutRef = useRef<number | null>(null);
  const markedBannerTimeoutRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef<boolean>(false);
  const consumedLengthByIndexRef = useRef<Map<number, number>>(new Map());

  const nextTargetRef = useRef(nextTarget);
  nextTargetRef.current = nextTarget;
  const mistakesRef = useRef(mistakes);
  mistakesRef.current = mistakes;
  const currentRoundRef = useRef(currentRound);
  currentRoundRef.current = currentRound;

  const stopListening = useCallback(() => {
    isListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    consumedLengthByIndexRef.current.clear();
    setIsListening(false);
  }, []);

  const clearTimers = useCallback(() => {
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    if (wrongTimeoutRef.current !== null) {
      window.clearTimeout(wrongTimeoutRef.current);
      wrongTimeoutRef.current = null;
    }
    if (markedBannerTimeoutRef.current !== null) {
      window.clearTimeout(markedBannerTimeoutRef.current);
      markedBannerTimeoutRef.current = null;
    }
  }, []);

  // Xử lý khi hết giờ của 1 lượt chơi: dừng đếm ngược và ghi nhận kết quả timeout vào lịch sử
  const handleRoundTimeout = useCallback(() => {
    if (countdownRef.current !== null) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    if (isSoundOn) playSpeakerChime('incorrect');

    const total = gridSize * gridSize;
    const found =
      orderMode === 'asc'
        ? nextTargetRef.current - 1
        : total - nextTargetRef.current;

    setTimeLeft(0);
    setRoundElapsedMs(timeLimit * 1000);
    setRoundOutcome('timeout');
    setStatus('round-ended');

    setRoundHistory((prev) => [
      ...prev,
      {
        roundIndex: currentRoundRef.current,
        gridSize,
        passed: false,
        elapsedSec: timeLimit,
        mistakes: mistakesRef.current,
        foundCount: found,
        totalCount: total,
      },
    ]);
  }, [gridSize, isSoundOn, orderMode, timeLimit]);

  // Bắt đầu đếm ngược thời gian cho 1 lượt chơi
  const startCountdown = useCallback(
    (limitSeconds: number) => {
      if (countdownRef.current !== null) {
        window.clearInterval(countdownRef.current);
      }
      const start = Date.now();
      roundStartRef.current = start;
      setTimeLeft(limitSeconds);
      setRoundElapsedMs(0);

      countdownRef.current = window.setInterval(() => {
        const elapsed = Date.now() - start;
        const remainingMs = limitSeconds * 1000 - elapsed;
        const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
        setTimeLeft(remainingSec);
        setRoundElapsedMs(Math.min(elapsed, limitSeconds * 1000));

        if (remainingMs <= 0) {
          handleRoundTimeout();
        }
      }, 100);
    },
    [handleRoundTimeout]
  );

  // Chuẩn bị bàn số mới trước khi chạy vòng chơi
  const prepareBoard = useCallback(
    (sizeToUse: SchulteGridSize, modeToUse: OrderMode) => {
      const total = sizeToUse * sizeToUse;
      setNumbers(generateShuffledNumbers(sizeToUse));
      setNextTarget(modeToUse === 'asc' ? 1 : total);
      setMistakes(0);
      setWrongTile(null);
      setRoundOutcome('idle');
      setLastMarkedByVoice(null);
    },
    []
  );

  // Khởi động lại toàn bộ phiên Thử thách từ Lượt 1
  const startChallengeSession = useCallback(
    (explicitSize?: SchulteGridSize, explicitLimit?: TimeLimit, explicitMode?: OrderMode) => {
      clearTimers();
      const activeSize = explicitSize ?? gridSize;
      const activeLimit = explicitLimit ?? timeLimit;
      const activeMode = explicitMode ?? orderMode;

      setCurrentRound(1);
      setPassedCount(0);
      setRoundHistory([]);

      prepareBoard(activeSize, activeMode);
      setStatus('running');
      startCountdown(activeLimit);
    },
    [clearTimers, gridSize, orderMode, prepareBoard, startCountdown, timeLimit]
  );

  // Chuyển sang lượt tiếp theo hoặc chuyển sang màn hình tổng kết nếu đã xong đủ 3 lượt
  const goToNextRound = useCallback(() => {
    if (currentRoundRef.current >= TOTAL_ROUNDS) {
      setStatus('completed');
      return;
    }

    const nextIdx = currentRoundRef.current + 1;
    setCurrentRound(nextIdx);
    prepareBoard(gridSize, orderMode);
    setStatus('running');
    startCountdown(timeLimit);
  }, [gridSize, orderMode, prepareBoard, startCountdown, timeLimit]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopListening();
    };
  }, [clearTimers, stopListening]);

  // Kiểm tra khi người chơi bấm ô hoặc đọc số/tọa độ qua Micro
  const handleTileClick = useCallback(
    (num: number, fromVoice: boolean = false) => {
      if (status !== 'running') return;

      const total = gridSize * gridSize;

      if (num === nextTarget) {
        if (isSoundOn) playSpeakerChime('correct');
        if (fromVoice) {
          setLastMarkedByVoice(num);
          if (markedBannerTimeoutRef.current !== null) {
            window.clearTimeout(markedBannerTimeoutRef.current);
          }
          markedBannerTimeoutRef.current = window.setTimeout(() => {
            setLastMarkedByVoice(null);
          }, 1400);
        }

        const isLast =
          (orderMode === 'asc' && num === total) ||
          (orderMode === 'desc' && num === 1);

        if (isLast) {
          if (countdownRef.current !== null) {
            window.clearInterval(countdownRef.current);
            countdownRef.current = null;
          }
          const elapsedMs = Date.now() - roundStartRef.current;
          const elapsedSec = Number((elapsedMs / 1000).toFixed(2));

          setRoundElapsedMs(elapsedMs);
          setRoundOutcome('passed');
          setStatus('round-ended');
          setPassedCount((prev) => prev + 1);

          setRoundHistory((prev) => [
            ...prev,
            {
              roundIndex: currentRound,
              gridSize,
              passed: true,
              elapsedSec,
              mistakes,
              foundCount: total,
              totalCount: total,
            },
          ]);
        } else {
          setNextTarget((prev) => (orderMode === 'asc' ? prev + 1 : prev - 1));
        }
      } else {
        if (isSoundOn) playSpeakerChime('incorrect');
        setMistakes((prev) => prev + 1);
        setWrongTile(num);
        if (wrongTimeoutRef.current !== null) {
          window.clearTimeout(wrongTimeoutRef.current);
        }
        wrongTimeoutRef.current = window.setTimeout(() => {
          setWrongTile(null);
        }, 320);
      }
    },
    [currentRound, gridSize, isSoundOn, mistakes, nextTarget, orderMode, status, timeLimit]
  );

  // Fresh refs for Voice callback
  const handleTileClickRef = useRef(handleTileClick);
  handleTileClickRef.current = handleTileClick;
  const numbersRef = useRef(numbers);
  numbersRef.current = numbers;
  const gridSizeRef = useRef(gridSize);
  gridSizeRef.current = gridSize;
  const orderModeRef = useRef(orderMode);
  orderModeRef.current = orderMode;
  const statusRef = useRef(status);
  statusRef.current = status;

  const startListening = useCallback(async () => {
    setVoiceError('');
    setVoiceTranscript('');
    consumedLengthByIndexRef.current.clear();

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError(
        tr("Trình duyệt chưa hỗ trợ Web Speech API. Vui lòng dùng Chrome hoặc Edge.")
      );
      return;
    }

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      setVoiceError(
        tr("Chưa cấp quyền Micro. Vui lòng cho phép truy cập Micro trên trình duyệt.")
      );
      return;
    }

    const createAndStartRecognition = () => {
      if (!isListeningRef.current) return;
      consumedLengthByIndexRef.current.clear();

      const recognition = new SpeechRecognition();
      recognition.lang = isVi ? 'vi-VN' : 'en-US';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      recognition.onresult = (event: any) => {
        for (let idx = event.resultIndex; idx < event.results.length; idx++) {
          const result = event.results[idx];
          const fullText = (result?.[0]?.transcript || '').trim();
          if (!fullText) continue;

          setVoiceTranscript(fullText);

          const prevConsumed = consumedLengthByIndexRef.current.get(idx) ?? 0;
          const deltaText = fullText.slice(prevConsumed).trim();
          if (!deltaText) continue;

          const currentSize = gridSizeRef.current;
          let activeTarget = nextTargetRef.current;
          const mode = orderModeRef.current;
          const actions = parseSchulteVoiceActions(deltaText, currentSize, activeTarget);
          if (actions.length === 0) continue;

          let consumedAction = false;

          for (const action of actions) {
            if (action.type === 'markFound') {
              setHighlightFound(true);
              consumedAction = true;
              continue;
            }
            if (action.type === 'noMarkFound') {
              setHighlightFound(false);
              consumedAction = true;
              continue;
            }
            if (statusRef.current !== 'running') continue;

            if (action.type === 'coord') {
              const tileIndex = action.row * currentSize + action.col;
              const tileNum = numbersRef.current[tileIndex];
              if (typeof tileNum === 'number') {
                if (tileNum === activeTarget || result.isFinal) {
                  handleTileClickRef.current(tileNum, true);
                  if (tileNum === activeTarget) {
                    activeTarget = mode === 'asc' ? activeTarget + 1 : activeTarget - 1;
                  }
                  consumedAction = true;
                }
              }
            } else if (action.type === 'number') {
              if (action.value === activeTarget) {
                handleTileClickRef.current(action.value, true);
                activeTarget = mode === 'asc' ? activeTarget + 1 : activeTarget - 1;
                consumedAction = true;
              } else if (result.isFinal) {
                handleTileClickRef.current(action.value, true);
                consumedAction = true;
              }
            }
          }

          if (consumedAction || result.isFinal) {
            consumedLengthByIndexRef.current.set(idx, fullText.length);
          }
        }
      };

      recognition.onerror = (e: any) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          isListeningRef.current = false;
          setIsListening(false);
          setVoiceError(
            tr("Quyền Micro bị chặn. Vui lòng cấp quyền để trả lời bằng giọng nói.")
          );
        }
      };

      recognition.onend = () => {
        if (isListeningRef.current) {
          try {
            createAndStartRecognition();
          } catch {
            isListeningRef.current = false;
            setIsListening(false);
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        isListeningRef.current = false;
        setIsListening(false);
      }
    };

    isListeningRef.current = true;
    setIsListening(true);
    createAndStartRecognition();
  }, [isVi]);

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleSelectGridSize = (newSize: SchulteGridSize) => {
    setGridSize(newSize);
    if (status === 'running' || status === 'round-ended') {
      startChallengeSession(newSize, timeLimit, orderMode);
    } else {
      prepareBoard(newSize, orderMode);
    }
  };

  const handleSelectTimeLimit = (newLimit: TimeLimit) => {
    setTimeLimit(newLimit);
    if (status === 'idle') {
      setTimeLeft(newLimit);
    }
  };

  const handleSelectMode = (newMode: OrderMode) => {
    setOrderMode(newMode);
    if (status === 'running' || status === 'round-ended') {
      startChallengeSession(gridSize, timeLimit, newMode);
    } else {
      prepareBoard(gridSize, newMode);
    }
  };

  const handleReset = () => {
    clearTimers();
    setStatus('idle');
    setCurrentRound(1);
    setPassedCount(0);
    setRoundHistory([]);
    setTimeLeft(timeLimit);
    setRoundElapsedMs(0);
    prepareBoard(gridSize, orderMode);
  };

  const isAlreadyFound = (num: number): boolean => {
    if (status === 'idle') return false;
    if (roundOutcome === 'passed') return true;
    return orderMode === 'asc' ? num < nextTarget : num > nextTarget;
  };

  const totalNumbers = gridSize * gridSize;
  const foundCount =
    roundOutcome === 'passed'
      ? totalNumbers
      : orderMode === 'asc'
      ? nextTarget - 1
      : totalNumbers - nextTarget;

  const timerColor =
    timeLeft <= 5
      ? 'text-rose-400 border-rose-500/40 bg-rose-500/10 animate-pulse'
      : timeLeft <= Math.ceil(timeLimit * 0.4)
      ? 'text-amber-400 border-amber-500/40 bg-amber-500/10'
      : 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10';

  const gridColsClass =
    gridSize === 3
      ? 'grid-cols-3'
      : gridSize === 4
      ? 'grid-cols-4'
      : gridSize === 5
      ? 'grid-cols-5'
      : 'grid-cols-6';

  const tileTextSize =
    gridSize === 3
      ? 'text-2xl sm:text-4xl'
      : gridSize === 4
      ? 'text-xl sm:text-3xl'
      : gridSize === 5
      ? 'text-lg sm:text-2xl'
      : 'text-base sm:text-xl';

  const centerTileIndex = gridSize % 2 === 1 ? Math.floor((gridSize * gridSize) / 2) : -1;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-3 sm:space-y-4 animate-in fade-in duration-300">
      {/* Top Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-900">
        <button
          type="button"
          onClick={() => {
            clearTimers();
            stopListening();
            onBack();
          }}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white transition-all cursor-pointer shadow-sm active:scale-95"
        >
          <ArrowLeft className="w-4 h-4 text-amber-400" />
          <span>{tr("Quay lại Luyện tập")}</span>
        </button>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {isDifficultLevelChallengeButtonVisible('SchulteTableChallengePage') && onOpenDifficultyChallenge && (
            <button
              type="button"
              onClick={() => {
                clearTimers();
                stopListening();
                onOpenDifficultyChallenge(gridSize);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-violet-500 via-purple-600 to-fuchsia-600 hover:from-violet-400 hover:to-fuchsia-500 text-white text-xs sm:text-sm font-bold transition-all cursor-pointer active:scale-95 shadow-md shadow-violet-500/25"
              title={
                tr("Thử thách cấp độ khó Bảng Schulte")
              }
            >
              <Gauge className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
              <span>{tr("Thử thách")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsSoundOn((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 text-xs ${
              isSoundOn
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40 shadow-xs ring-1 ring-amber-400/20'
                : 'bg-slate-950/70 text-slate-500 border-slate-800'
            }`}
          >
            {isSoundOn ? (
              <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span className="font-semibold">
              {isSoundOn ? (tr("Âm thanh: Bật")) : tr("Âm thanh: Tắt")}
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-400">
            <span>{tr("Bảng Schulte")}</span>
            <span className="text-slate-600">/</span>
            <span className="text-amber-400 font-semibold flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-400 fill-amber-400" />
              <span>{tr("Thử Thách Tốc Độ")}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Challenge Container */}
      <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-slate-900/95 via-slate-900/80 to-amber-950/30 p-3 sm:p-4 shadow-2xl relative overflow-hidden space-y-2.5">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header: Title + Time Limit Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/80 relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-amber-500/20 border border-amber-500/30">
              <Zap className="w-5 h-5 text-amber-400 fill-amber-400" />
            </div>
            <div>
              <h2 className="font-bold text-white text-base sm:text-lg">
                {tr("Thử Thách Bảng Schulte")}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isVi
                  ? `Lượt ${currentRound}/${TOTAL_ROUNDS} • Hoàn thành bảng trước khi hết giờ`
                  : `Round ${currentRound}/${TOTAL_ROUNDS} • Complete the grid before time runs out`}
              </p>
            </div>
          </div>

          {/* Time Limit Input */}
          <div className="flex items-center gap-1.5 bg-slate-950/80 px-2.5 py-1 rounded-xl border border-slate-800 max-w-full">
            <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>{tr("Giới hạn:")}</span>
            </span>
            <div className="flex items-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                maxLength={3}
                disabled={status === 'running'}
                value={limitDraft}
                onFocus={(e) => {
                  isEditingLimitRef.current = true;
                  e.currentTarget.select();
                }}
                onMouseUp={(e) => e.preventDefault()}
                onClick={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
                  setLimitDraft(cleaned);
                  if (cleaned.length > 0) {
                    const parsed = parseInt(cleaned, 10);
                    if (!Number.isNaN(parsed) && parsed >= 1) {
                      handleSelectTimeLimit(Math.min(999, Math.max(1, Math.round(parsed))));
                    }
                  }
                }}
                onBlur={() => {
                  isEditingLimitRef.current = false;
                  const parsed = parseInt(limitDraft, 10);
                  const resolved =
                    Number.isNaN(parsed) || parsed < 1
                      ? Math.min(999, Math.max(1, timeLimit >= 1 ? Math.round(timeLimit) : 60))
                      : Math.min(999, Math.max(1, Math.round(parsed)));
                  setLimitDraft(String(resolved));
                  handleSelectTimeLimit(resolved);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                aria-label={tr("Thời gian giới hạn (giây)")}
                title={tr("Nhập số giây giới hạn (giây)")}
                className="w-14 px-2 py-0.5 rounded-lg bg-slate-900/90 border border-slate-700/80 focus:border-amber-400 focus:outline-none text-center text-xs font-bold text-white tabular-nums selection:bg-yellow-400 selection:text-slate-950 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <span className="text-[11px] font-bold text-slate-400">s</span>
            </div>
          </div>
        </div>

        {/* Grid Size & Options Row */}
        <div className="flex flex-wrap items-center gap-2 text-xs relative z-10">
          {/* Grid Size */}
            <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
              {GRID_SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleSelectGridSize(s)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer active:scale-95 ${
                    gridSize === s
                      ? 'bg-sky-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {s}×{s}
                </button>
              ))}
            </div>

            {/* Order Mode */}
            <button
              type="button"
              onClick={() => handleSelectMode(orderMode === 'asc' ? 'desc' : 'asc')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 text-slate-300 font-semibold transition-all cursor-pointer active:scale-95"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {orderMode === 'asc'
                  ? `1 → ${totalNumbers}`
                  : `${totalNumbers} → 1`}
              </span>
            </button>

            {/* Center Dot */}
            <button
              type="button"
              onClick={() => setShowCenterDot((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold transition-all cursor-pointer active:scale-95 ${
                showCenterDot
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                  : 'bg-slate-950/80 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              <Target className="w-3.5 h-3.5 text-sky-400" />
              <span>{tr("Tâm điểm")}</span>
            </button>

            {/* Mark Found / No Mark Found Toggle */}
            <button
              type="button"
              onClick={() => setHighlightFound((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold transition-all cursor-pointer active:scale-95 ${
                highlightFound
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-950/80 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 ${highlightFound ? 'text-emerald-400' : 'text-slate-500'}`}
              />
              <span>
                {isVi
                  ? highlightFound
                    ? 'Đánh dấu đã tìm'
                    : 'Không đánh dấu'
                  : highlightFound
                  ? 'Mark Found'
                  : 'No Mark Found'}
              </span>
            </button>

            {/* Voice Answer Toggle */}
            <button
              type="button"
              onClick={toggleListening}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold transition-all cursor-pointer active:scale-95 ${
                isListening
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 animate-pulse'
                  : 'bg-slate-950/80 text-amber-300 border-amber-500/40 hover:bg-amber-500/10 hover:text-amber-200'
              }`}
            >
              {isListening ? (
                <MicOff className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>{isListening ? (tr("Đang nghe")) : tr("Trả lời [Giọng nói]")}</span>
            </button>

            {/* Start Challenge Button */}
            <button
              type="button"
              onClick={() => startChallengeSession()}
              title={tr("Bắt đầu câu hỏi thử thách")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-500 via-purple-600 to-fuchsia-600 hover:from-violet-400 hover:to-fuchsia-500 text-white font-bold transition-all cursor-pointer active:scale-95 shadow-md shadow-violet-500/25"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>{tr("Bắt đầu")}</span>
            </button>
          <button
            type="button"
            onClick={handleReset}
            className="sm:ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-semibold transition-all cursor-pointer active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{tr("Đặt lại")}</span>
          </button>
        </div>

        {/* Live Voice Feedback */}
        {isListening && (status === 'running' || status === 'idle') && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center gap-2 text-xs font-semibold text-rose-300 animate-in fade-in duration-150 relative z-10">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
            <span className="truncate">
              {status === 'idle'
                ? isVi
                  ? `🎙️ Giọng nói sẵn sàng (${highlightFound ? 'Đánh dấu đã tìm' : 'Không đánh dấu'}): Bấm Bắt đầu rồi đọc số hoặc tọa độ`
                  : `🎙️ Voice ready (${highlightFound ? 'Mark Found' : 'No Mark Found'}): Press Start then speak number or coordinate`
                : voiceTranscript
                ? `${tr("Đang nghe:")} "${voiceTranscript}"`
                : isVi
                ? `🎙️ Đang nghe (${highlightFound ? 'Đánh dấu đã tìm' : 'Không đánh dấu'}): Đọc số tìm được hoặc tọa độ (VD: "A1", "B3")`
                : `🎙️ Listening (${highlightFound ? 'Mark Found' : 'No Mark Found'}): Speak found number or coordinate (e.g. "A1", "B3")`}
            </span>
          </div>
        )}

        {lastMarkedByVoice !== null && (
          <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center gap-2 text-xs font-bold text-emerald-300 animate-in zoom-in-95 duration-150 relative z-10">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {highlightFound
                ? isVi
                  ? `Đã ghi nhận (Đánh dấu đã tìm): Số ${lastMarkedByVoice}`
                  : `Recorded (Mark Found): Number ${lastMarkedByVoice}`
                : isVi
                ? `Đã ghi nhận (Không đánh dấu): Số ${lastMarkedByVoice}`
                : `Recorded (No Mark Found): Number ${lastMarkedByVoice}`}
            </span>
          </div>
        )}

        {voiceError && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 flex items-start gap-2.5 text-xs text-amber-300 animate-in fade-in duration-150 relative z-10">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="flex-1 font-semibold leading-relaxed">{voiceError}</p>
            <button
              type="button"
              onClick={startListening}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-bold shrink-0 cursor-pointer"
            >
              {tr("Thử lại")}
            </button>
          </div>
        )}

        {/* Summary Screen or Side-by-Side Challenge Workspace */}
        {status === 'completed' ? (
          <div className="rounded-3xl bg-slate-950/90 border border-amber-500/40 p-6 sm:p-10 text-center space-y-5 animate-in zoom-in-95 duration-200 relative z-10 max-w-2xl mx-auto">
            <div className="inline-flex p-4 rounded-3xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <Trophy className="w-12 h-12" />
            </div>

            <div className="space-y-1">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-white">
                {tr("Hoàn Thành Thử Thách Schulte!")}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                {isVi
                  ? `Hoàn thành ${passedCount}/${TOTAL_ROUNDS} bảng`
                  : `Passed ${passedCount}/${TOTAL_ROUNDS} boards`}
              </p>
            </div>

            <div className="max-w-md mx-auto max-h-52 overflow-y-auto space-y-1.5 p-2 rounded-2xl bg-slate-900/60 border border-slate-800 text-xs">
              {roundHistory.map((h, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/60"
                >
                  <span className="font-mono text-slate-400">
                    #{h.roundIndex} ({h.gridSize}×{h.gridSize})
                  </span>
                  <span className="font-mono font-bold text-white">
                    {h.passed
                      ? `${h.elapsedSec.toFixed(2)}s`
                      : `${h.foundCount}/${h.totalCount}`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400">
                      {isVi ? `Lỗi: ${h.mistakes}` : `Err: ${h.mistakes}`}
                    </span>
                    {h.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-400" />
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => startChallengeSession()}
                className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-sm flex items-center gap-2 shadow-lg shadow-amber-500/25 active:scale-95 transition-all cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{tr("Thử Thách Lại")}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearTimers();
                  stopListening();
                  onBack();
                }}
                className="px-6 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm border border-slate-700 active:scale-95 transition-all cursor-pointer"
              >
                <span>{tr("Về Luyện Tập")}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="landscape-workspace grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-5 items-start relative z-10">
            {/* Block A: Separated Compact Status Cards + Desktop/Tablet Round Progress */}
            <div className="landscape-block-a md:col-span-5 md:col-start-1 md:row-start-1 md:self-start space-y-2.5">
              {/* Separated Cards: Hoàn thành & Số cần tìm */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Hoàn thành */}
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-slate-800/90 shrink-0">
                  <span className="text-xs text-slate-400 font-semibold">
                    {tr("Hoàn thành:")}
                  </span>
                  <span className="text-sm sm:text-base font-black text-emerald-400 font-mono">
                    {passedCount}/{TOTAL_ROUNDS}
                  </span>
                </div>

                {/* Số cần tìm + Timer */}
                <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-amber-500/30 shrink-0">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                    <span className="text-slate-400 font-semibold">
                      {tr("Số cần tìm:")}
                    </span>
                    <span className="text-base sm:text-lg font-black text-amber-400 font-mono">
                      {roundOutcome === 'passed' ? '✓' : nextTarget}
                    </span>
                    <span className="text-slate-500 text-xs font-mono">
                      ({foundCount}/{totalNumbers})
                    </span>
                  </div>

                  <div
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-black font-mono transition-all ${timerColor}`}
                  >
                    <Timer className="w-3 h-3 animate-spin" />
                    <span>{timeLeft}s</span>
                  </div>
                </div>
              </div>

              <div className="hidden md:block p-3 rounded-2xl bg-slate-950/75 border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-300">
                    {tr("Tiến trình thử thách")}
                  </span>
                  <span className="font-mono font-bold text-amber-400">
                    {isVi ? `Lượt ${currentRound}/${TOTAL_ROUNDS}` : `Round ${currentRound}/${TOTAL_ROUNDS}`}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {Array.from({ length: TOTAL_ROUNDS }, (_, idx) => {
                    const roundNum = idx + 1;
                    const item = roundHistory.find((r) => r.roundIndex === roundNum);
                    const isActive = status === 'running' && currentRound === roundNum;

                    return (
                      <div
                        key={roundNum}
                        className={`p-1.5 rounded-xl border text-center text-xs transition-all ${
                          item
                            ? item.passed
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                            : isActive
                            ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                            : 'bg-slate-900/70 border-slate-800 text-slate-500'
                        }`}
                      >
                        <div className="font-bold">#{roundNum}</div>
                        <div className="font-mono text-[11px] mt-0.5">
                          {item
                            ? item.passed
                              ? `${item.elapsedSec.toFixed(1)}s`
                              : `${item.foundCount}/${item.totalCount}`
                            : isActive
                            ? `${timeLeft}s`
                            : `${timeLimit}s`}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/70">
                  <span>{isVi ? `Bảng ${gridSize}×${gridSize}` : `${gridSize}×${gridSize} Grid`}</span>
                  <span>{isVi ? `Lỗi lượt này: ${mistakes}` : `Mistakes: ${mistakes}`}</span>
                </div>
              </div>
            </div>

            {/* Block B: Schulte Grid Arena */}
            <div className="landscape-block-b schulte-arena md:col-span-7 md:col-start-6 md:row-start-1 md:row-span-2 md:self-start w-full max-w-[390px] xl:max-w-[420px] mx-auto">
              <div className="relative p-2 sm:p-3 rounded-3xl bg-slate-950/90 border border-amber-500/30 shadow-inner">
                <div className={`grid ${gridColsClass} gap-1.5 sm:gap-2 aspect-square relative`}>
                {numbers.map((num, idx) => {
                  const found = isAlreadyFound(num);
                  const isWrong = wrongTile === num;
                  const isCenter = showCenterDot && idx === centerTileIndex;
                  const rowIdx = Math.floor(idx / gridSize);
                  const colIdx = idx % gridSize;
                  const coordLabel = `${ROW_LETTERS[rowIdx]}${colIdx + 1}`;

                  return (
                    <button
                      key={`${num}-${idx}`}
                      type="button"
                      disabled={status !== 'running'}
                      onClick={() => handleTileClick(num, false)}
                      className={`relative rounded-xl sm:rounded-2xl font-mono font-black flex items-center justify-center transition-all duration-150 select-none border ${tileTextSize} ${
                        status !== 'running'
                          ? 'cursor-default'
                          : 'cursor-pointer active:scale-95'
                      } ${
                        isWrong
                          ? 'bg-rose-500/25 border-rose-500 text-rose-300 shadow-md shadow-rose-500/20 animate-pulse'
                          : found && highlightFound
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400/50 shadow-inner'
                          : 'bg-slate-900/95 hover:bg-amber-500/15 border-slate-800 hover:border-amber-400/60 text-amber-100 hover:text-white shadow-md hover:shadow-amber-500/15'
                      }`}
                    >
                      {isListening && (
                        <span className="absolute top-1 left-1.5 text-[9px] sm:text-[10px] font-bold text-amber-400/75 font-mono pointer-events-none">
                          {coordLabel}
                        </span>
                      )}
                      <span className="relative z-10">{num}</span>
                      {isCenter && (
                        <span
                          aria-hidden="true"
                          className="absolute z-0 w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-cyan-400/20 border-2 border-cyan-400/60 pointer-events-none"
                        />
                      )}
                    </button>
                  );
                })}

                {showCenterDot && gridSize % 2 === 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-cyan-400/80 ring-4 ring-cyan-400/20 pointer-events-none z-20"
                  />
                )}
              </div>

              {/* Overlay when idle */}
              {status === 'idle' && (
                <div className="absolute inset-0 rounded-3xl bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center z-30">
                  <p className="text-sm sm:text-base font-bold text-white">
                    {isVi
                      ? `Bảng ${gridSize}×${gridSize} • Giới hạn ${timeLimit} giây`
                      : `${gridSize}×${gridSize} Grid • ${timeLimit}s Limit`}
                  </p>
                  <button
                    type="button"
                    onClick={() => startChallengeSession()}
                    className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-slate-950 font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-amber-500/30 active:scale-95 transition-all cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>
                      {isVi
                        ? `Bắt đầu thử thách (${TOTAL_ROUNDS} lượt)`
                        : `Start Challenge (${TOTAL_ROUNDS} Rounds)`}
                    </span>
                  </button>
                </div>
              )}
              </div>
            </div>

            {/* Block C: Voice Action & Round Result */}
            <div className="landscape-block-c md:col-span-5 md:col-start-1 md:row-start-2 md:self-start space-y-2.5">
              {status === 'running' && (
                <button
                  type="button"
                  onClick={toggleListening}
                  className={`w-full h-12 rounded-xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition-all cursor-pointer active:scale-95 px-3 ${
                    isListening
                      ? 'bg-rose-500 hover:bg-rose-400 text-white border-rose-400 shadow-lg shadow-rose-500/35 animate-pulse'
                      : 'bg-slate-900 hover:bg-slate-800 text-amber-400 hover:text-amber-300 border-amber-500/40 hover:border-amber-400 shadow-md'
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="w-4 h-4 text-white shrink-0" />
                      <span className="truncate">
                        {tr("Đang nghe giọng nói... (Bấm để dừng)")}
                      </span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="truncate">
                        {isVi
                          ? `Trả lời  (${highlightFound ? 'Đánh dấu đã tìm' : 'Không đánh dấu'})`
                          : `Speak Number (${highlightFound ? 'Mark Found' : 'No Mark Found'})`}
                      </span>
                    </>
                  )}
                </button>
              )}

              {/* Round Result Banner + Manual Next Round */}
              {status === 'round-ended' && (
                <div className="space-y-2.5 animate-in zoom-in-95 duration-150">
                  {roundOutcome === 'passed' ? (
                    <div className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-md">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isVi
                          ? `Hoàn thành xuất sắc trong ${(roundElapsedMs / 1000).toFixed(2)}s! (Lỗi: ${mistakes})`
                          : `Completed in ${(roundElapsedMs / 1000).toFixed(2)}s! (Mistakes: ${mistakes})`}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-md">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        {isVi
                          ? `Hết giờ! Đã tìm được ${foundCount}/${totalNumbers} số`
                          : `Time's up! Found ${foundCount}/${totalNumbers} numbers`}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={goToNextRound}
                    className="w-full h-12 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:via-teal-500 hover:to-cyan-500 text-white font-bold flex items-center justify-center gap-2 transition-all cursor-pointer border border-emerald-300/30 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.45)] hover:shadow-[0_10px_28px_-4px_rgba(20,184,166,0.55)] active:scale-95 text-xs sm:text-sm"
                  >
                    <span>
                      {currentRound >= TOTAL_ROUNDS
                        ? tr("Xem Tổng Kết")
                        : isVi
                        ? `Vòng tiếp theo (${currentRound + 1}/${TOTAL_ROUNDS})`
                        : `Next Round (${currentRound + 1}/${TOTAL_ROUNDS})`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
