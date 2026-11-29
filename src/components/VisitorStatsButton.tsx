import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
} from 'react';
import { Calendar, Globe, X } from 'lucide-react';
import { useLanguage } from '../context/Translations';

interface VisitorStats {
  onlineCount: number;
  monthlyVisits: number;
  totalVisits: number;
  monthKey: string;
}

const SESSION_ID_KEY = 'mba_visitor_session_id';
const VISIT_RECORDED_KEY = 'mba_visitor_visit_recorded';
const HEARTBEAT_INTERVAL_MS = 15_000;

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_ID_KEY, generated);
    return generated;
  } catch {
    return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

interface VisitorStatsButtonProps {
  placement?: 'top' | 'bottom';
}

export const VisitorStatsButton: React.FC<VisitorStatsButtonProps> = ({
  placement = 'top',
}) => {
  const { tr } = useLanguage();
  const [stats, setStats] = useState<VisitorStats | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [popoverLeftOffset, setPopoverLeftOffset] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string>('');

  const sendHeartbeat = useCallback(async () => {
    if (!sessionIdRef.current) {
      sessionIdRef.current = getOrCreateSessionId();
    }

    let isNewVisit = false;
    try {
      isNewVisit = sessionStorage.getItem(VISIT_RECORDED_KEY) !== '1';
    } catch {
      isNewVisit = false;
    }

    try {
      const res = await fetch('/api/visitors/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: sessionIdRef.current,
          isNewVisit,
        }),
      });

      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;

      const data = (await res.json()) as VisitorStats;
      if (typeof data.onlineCount === 'number') {
        setStats(data);
        if (isNewVisit) {
          try {
            sessionStorage.setItem(VISIT_RECORDED_KEY, '1');
          } catch {
            // ignore storage quota errors
          }
        }
      }
    } catch {
      // keep silent if offline
    }
  }, []);

  useEffect(() => {
    sessionIdRef.current = getOrCreateSessionId();
    void sendHeartbeat();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sendHeartbeat();
      }
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void sendHeartbeat();
      }
    };

    const handlePageHide = () => {
      if (!sessionIdRef.current) return;
      try {
        const blob = new Blob(
          [JSON.stringify({ sessionId: sessionIdRef.current })],
          { type: 'application/json' }
        );
        navigator.sendBeacon('/api/visitors/leave', blob);
      } catch {
        // ignore beacon errors
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [sendHeartbeat]);

  // Clamp popover horizontally inside viewport on mobile & desktop so it never clips
  const updatePopoverPosition = useCallback(() => {
    if (!containerRef.current || !popoverRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const popoverWidth = popoverRef.current.offsetWidth || 264;
    const margin = 12;
    const maxLeft = Math.max(margin, window.innerWidth - margin - popoverWidth);
    // Prefer aligning right edge with button on wider screens, clamped cleanly inside viewport
    const desiredScreenLeft = Math.max(
      margin,
      Math.min(containerRect.right - popoverWidth, maxLeft)
    );
    setPopoverLeftOffset(desiredScreenLeft - containerRect.left);
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
    window.addEventListener('resize', updatePopoverPosition);
    return () => window.removeEventListener('resize', updatePopoverPosition);
  }, [isOpen, updatePopoverPosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current !== null) {
        window.clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  const handleMouseEnter = () => {
    if (window.matchMedia('(hover: hover)').matches) {
      if (closeTimeoutRef.current !== null) {
        window.clearTimeout(closeTimeoutRef.current);
        closeTimeoutRef.current = null;
      }
      setIsOpen(true);
    }
  };

  const handleMouseLeave = () => {
    if (window.matchMedia('(hover: hover)').matches) {
      if (closeTimeoutRef.current !== null) {
        window.clearTimeout(closeTimeoutRef.current);
      }
      closeTimeoutRef.current = window.setTimeout(() => {
        setIsOpen(false);
      }, 150);
    }
  };

  const formatNumber = (value?: number) => {
    if (typeof value !== 'number') return '—';
    return value.toLocaleString('en-US');
  };

  const verticalPlacementClass =
    placement === 'top'
      ? 'bottom-full mb-2.5 slide-in-from-bottom-1'
      : 'top-full mt-2.5 slide-in-from-top-1';

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label={tr('Thống kê lượt truy cập')}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0 ${
          isOpen
            ? 'bg-slate-800 border-emerald-500/60 text-white'
            : 'bg-slate-900 hover:bg-slate-800 border-slate-800 hover:border-emerald-500/45 text-slate-300 hover:text-white'
        }`}
      >
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)] shrink-0"
        />
        <span className="font-mono tabular-nums font-bold text-white">
          {formatNumber(stats?.onlineCount)}
        </span>
        <span className="text-slate-500" aria-hidden="true">
          •
        </span>
        <span className="text-slate-200">{tr('Thống kê')}</span>
      </button>

      {isOpen && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={tr('Thống kê lượt truy cập')}
          style={{ left: `${popoverLeftOffset}px` }}
          className={`absolute ${verticalPlacementClass} w-[264px] sm:w-72 max-w-[calc(100vw-24px)] rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-emerald-500/35 shadow-[0_14px_40px_rgba(0,0,0,0.75)] p-3.5 z-50 animate-in fade-in duration-150`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-800">
            <span className="text-xs font-bold text-white tracking-wide">
              {tr('Thống kê lượt truy cập')}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={tr('Đóng')}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer sm:hidden"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-200 font-medium">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)] shrink-0 ml-0.5 mr-0.5"
                />
                <span>{tr('Đang truy cập:')}</span>
              </div>
              <span className="font-mono tabular-nums font-bold text-emerald-300">
                {formatNumber(stats?.onlineCount)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-200 font-medium">
                <Calendar
                  className="w-3.5 h-3.5 text-sky-400 shrink-0"
                  aria-hidden="true"
                />
                <span>{tr('Truy cập tháng này:')}</span>
              </div>
              <span className="font-mono tabular-nums font-bold text-sky-300">
                {formatNumber(stats?.monthlyVisits)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-200 font-medium">
                <Globe
                  className="w-3.5 h-3.5 text-amber-400 shrink-0"
                  aria-hidden="true"
                />
                <span>{tr('Tổng lượt truy cập:')}</span>
              </div>
              <span className="font-mono tabular-nums font-bold text-amber-300">
                {formatNumber(stats?.totalVisits)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
