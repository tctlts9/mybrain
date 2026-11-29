import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Calendar, Globe } from 'lucide-react';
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

export const VisitorStatsButton: React.FC = () => {
  const { tr } = useLanguage();
  const [stats, setStats] = useState<VisitorStats | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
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
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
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
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
    }
    closeTimeoutRef.current = window.setTimeout(() => {
      setIsOpen(false);
    }, 150);
  };

  const formatNumber = (value?: number) => {
    if (typeof value !== 'number') return '—';
    return value.toLocaleString('en-US');
  };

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
        title={tr('Thống kê lượt truy cập')}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 sm:px-3 sm:py-1 rounded-lg border text-xs font-semibold transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0 ${
          isOpen
            ? 'bg-slate-800 border-emerald-500/60 text-white'
            : 'bg-slate-900 hover:bg-slate-800 border-slate-800 hover:border-emerald-500/45 text-slate-200'
        }`}
      >
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)] shrink-0"
        />
        <span className="font-mono tabular-nums font-bold text-white">
          {formatNumber(stats?.onlineCount)}
        </span>
        <span className="hidden lg:inline text-slate-500" aria-hidden="true">
          •
        </span>
        <span className="hidden lg:inline text-slate-300">
          {tr('Thống kê')}
        </span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={tr('Thống kê lượt truy cập')}
          className="absolute right-0 top-full mt-2 w-64 sm:w-72 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-3.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
        >
          <div className="text-[11px] font-semibold text-slate-400 pb-2 mb-2.5 border-b border-slate-800/80">
            {tr('Thống kê lượt truy cập')}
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
