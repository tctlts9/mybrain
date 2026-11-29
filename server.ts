/// <reference types="node" />
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ACTIVE_SESSION_TTL_MS = 45_000;
const MAX_COUNTED_SESSION_CACHE = 5000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STATS_FILE = path.join(DATA_DIR, 'visitor-stats.json');

interface PersistedVisitorStats {
  monthKey: string;
  monthlyVisits: number;
  totalVisits: number;
}

function getCurrentMonthKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function loadStats(): PersistedVisitorStats {
  const currentMonth = getCurrentMonthKey();
  try {
    if (fs.existsSync(STATS_FILE)) {
      const raw = fs.readFileSync(STATS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedVisitorStats>;
      const totalVisits =
        typeof parsed.totalVisits === 'number' && Number.isFinite(parsed.totalVisits) && parsed.totalVisits >= 0
          ? Math.floor(parsed.totalVisits)
          : 0;
      const monthlyVisits =
        parsed.monthKey === currentMonth &&
        typeof parsed.monthlyVisits === 'number' &&
        Number.isFinite(parsed.monthlyVisits) &&
        parsed.monthlyVisits >= 0
          ? Math.floor(parsed.monthlyVisits)
          : 0;

      return {
        monthKey: currentMonth,
        monthlyVisits,
        totalVisits,
      };
    }
  } catch {
    // fallback to clean initial counters
  }
  return {
    monthKey: currentMonth,
    monthlyVisits: 0,
    totalVisits: 0,
  };
}

let stats: PersistedVisitorStats = loadStats();
const activeSessions = new Map<string, number>();
const countedSessions = new Set<string>();

function persistStats(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STATS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(stats, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATS_FILE);
  } catch {
    // ignore disk write issues in read-only environments
  }
}

function syncMonthRollover(): void {
  const currentMonth = getCurrentMonthKey();
  if (stats.monthKey !== currentMonth) {
    stats.monthKey = currentMonth;
    stats.monthlyVisits = 0;
    persistStats();
  }
}

function pruneExpiredSessions(now: number): void {
  for (const [id, lastSeen] of activeSessions.entries()) {
    if (now - lastSeen > ACTIVE_SESSION_TTL_MS) {
      activeSessions.delete(id);
    }
  }
}

function sanitizeSessionId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 4 || trimmed.length > 128) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) return null;
  return trimmed;
}

function buildPublicStatsPayload(now: number) {
  syncMonthRollover();
  pruneExpiredSessions(now);
  return {
    onlineCount: activeSessions.size,
    monthlyVisits: stats.monthlyVisits,
    totalVisits: stats.totalVisits,
    monthKey: stats.monthKey,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  // Visitor Stats Endpoints
  app.get('/api/visitors', (_req: Request, res: Response) => {
    res.json(buildPublicStatsPayload(Date.now()));
  });

  app.post('/api/visitors/heartbeat', (req: Request, res: Response) => {
    const now = Date.now();
    const sessionId = sanitizeSessionId(req.body?.sessionId);
    const isNewVisit = req.body?.isNewVisit === true;

    syncMonthRollover();
    pruneExpiredSessions(now);

    if (sessionId) {
      activeSessions.set(sessionId, now);

      if (isNewVisit && !countedSessions.has(sessionId)) {
        stats.monthlyVisits += 1;
        stats.totalVisits += 1;

        if (countedSessions.size >= MAX_COUNTED_SESSION_CACHE) {
          countedSessions.clear();
        }
        countedSessions.add(sessionId);
        persistStats();
      }
    }

    res.json({
      onlineCount: activeSessions.size,
      monthlyVisits: stats.monthlyVisits,
      totalVisits: stats.totalVisits,
      monthKey: stats.monthKey,
    });
  });

  app.post('/api/visitors/leave', (req: Request, res: Response) => {
    const sessionId = sanitizeSessionId(req.body?.sessionId);
    if (sessionId) {
      activeSessions.delete(sessionId);
    }
    res.status(204).end();
  });

  // Google TTS proxy endpoint (for production server parity with dev)
  app.get('/api/tts', async (req: Request, res: Response) => {
    try {
      const text = typeof req.query.text === 'string' ? req.query.text : '';
      const lang = typeof req.query.lang === 'string' ? req.query.lang : 'vi';

      if (!text) {
        res.status(400).send('Missing text parameter');
        return;
      }

      const targetUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(
        lang
      )}&client=tw-ob&q=${encodeURIComponent(text)}`;

      const response = await fetch(targetUrl, {
        headers: {
          Referer: 'https://translate.google.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: '*/*',
        },
      });

      if (!response.ok) {
        res.status(response.status).send('TTS fetch failed');
        return;
      }

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      const arrayBuffer = await response.arrayBuffer();
      res.end(Buffer.from(arrayBuffer));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Server error';
      res.status(500).send(message);
    }
  });

  // Vite middleware in development, static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
