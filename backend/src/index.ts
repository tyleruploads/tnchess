import express from 'express'
import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import cors from 'cors';
import { Maia3 } from 'maia3-js';
import http from 'http';
import crypto from 'crypto';
import { WebSocketServer, type WebSocket } from 'ws';

const allowedOrigins = [
  'https://tnchess.pages.dev',
  'https://tnchess.dino.icu',
  'https://tyleruploads.github.io',
  'http://localhost:3000',
  'http://localhost:35729',
  'http://localhost:8000',
];

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.set('trust proxy', 1);

app.use(cors({
  origin: allowedOrigins,
}));

const shortLimiter = rateLimit({
  windowMs: 10 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'No more than 20 requests can be made per 10 seconds. Please try again in a few seconds.' },
});

const longLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'No more than 1000 requests can be made per 15 minutes. Please try again later.' },
});
app.use(shortLimiter, longLimiter);

app.use(express.json({ limit: '50kb' }));  // To parse incoming JSON payloads

const maia = new Maia3({
  variant: '5m',
  intraOpNumThreads: 2,
  interOpNumThreads: 1,
  autoBatch: { maxBatchSize: 32, maxWaitMs: 10 },
  topK: 1,
});

await maia.load();

interface Game {
  id: string;
  fen: string;
  turn: "w" | "b";
  moveNumber: number;
  whiteToken: string;
  blackToken: string;
  whiteSocket: WebSocket | null;
  blackSocket: WebSocket | null;
  whiteClaimed: boolean;
  blackClaimed: boolean;
}

interface JoinData {
  type: 'join';
  gameId: string;
  playerToken: string;
}

const games = new Map<string, Game>();

app.get('/games/list', async (req: Request, res: Response) => {
  const gameIds = Array.from(games.keys());
  res.json({ gameIds });
});

app.post('/games/make', async (req: Request, res: Response) => {
  const gameId = typeof req.body?.gameId === "string" ? req.body.gameId.trim() : ""; 

  if (!gameId) {
    res.status(400).json({ error: 'gameId is required' });
    return;
  }

  if (games.has(gameId)) {
    res.status(400).json({ error: 'Game ID is already in use' });
    return;
  }

  const whiteToken = crypto.randomBytes(24).toString('hex');
  const blackToken = crypto.randomBytes(24).toString('hex');

  games.set(gameId, {
    id: gameId,
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    turn: "w",
    moveNumber: 1,
    whiteToken: whiteToken,
    blackToken: blackToken,
    whiteSocket: null,
    blackSocket: null,
    whiteClaimed: true,
    blackClaimed: false,
  });

  res.status(201).json({ gameId: gameId, player: 'white', playerToken: whiteToken });
  return;
});

app.post('/games/:gameId/join', async (req: Request, res: Response) => {
  const game = games.get(req.params.gameId);
  if (!game) {
    res.status(404).json({ error: "Game not found" });
    return;
  }

  if (!game.blackClaimed) {
    game.blackClaimed = true;
    res.status(200).json({ gameId: game.id, player: 'black', playerToken: game.blackToken });
    return;
  }

  res.status(400).json({ error: 'Game is full' });
  return;
});

app.post('/maiaPredict', async (req: Request, res: Response) => {
  const { fen, priorFens, selfElo, temperature, topP } = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

  if (fen === undefined || typeof fen !== 'string') {
    res.status(400).json({ error: 'FEN is required and must be a string' });
    return;
  }

  if (priorFens !== undefined && (!Array.isArray(priorFens) || !priorFens.every((item: unknown) => typeof item === 'string'))) {
    res.status(400).json({ error: 'priorFens must be an array of FEN strings' });
    return;
  }

  if (!Number.isFinite(selfElo)) {
    res.status(400).json({ error: 'selfElo is required and must be a number' });
    return;
  }

  if (temperature !== undefined && !Number.isFinite(temperature)) {
    res.status(400).json({ error: 'temperature must be a number' });
    return;
  }

  if (topP !== undefined && !Number.isFinite(topP)) {
    res.status(400).json({ error: 'topP must be a number' });
    return;
  }

  try {
    const result = await maia.predict({
      fen: fen,
      priorFens: priorFens,
      selfElo: selfElo,
      temperature: temperature ?? 0,
      topP: topP ?? 0.9,
    });

    res.status(200).json({
      bestMove: result.bestMove,
    });


  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Invalid chess position or FEN history',
    });
  }
});

function handleWebSocketJoin(socket: WebSocket, data: JoinData, games: Map<string, Game>): void {
  const game = games.get(data.gameId);
  if (!game) {
    socket.send(JSON.stringify({ type: 'error', message: 'Game not found' }));
    return;
  }

  let player: 'white' | 'black';
  if (data.playerToken && data.playerToken === game.whiteToken) {
    player = 'white';
    game.whiteSocket = socket;
  } else if (data.playerToken && data.playerToken === game.blackToken) {
    player = 'black';
    game.blackSocket = socket;
  } else {
    socket.send(JSON.stringify({ type: 'error', message: 'Spots for game are full' }));
    return;
  }

  socket.send(JSON.stringify({
    type: 'joined',
    gameId: game.id,
    player: player,
    fen: game.fen,
    turn: game.turn,
  }));

  socket.on('close', () => {
    if (game.whiteSocket === socket) {
      game.whiteSocket = null;
    } else if (game.blackSocket === socket) {
      game.blackSocket = null;
    }
  });
}

wss.on('connection', (socket) => {
  socket.on('message', (data) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(data.toString());
    } catch {
      socket.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
    }

    if (typeof parsed !== 'object' || parsed === null || !('type' in parsed)) {
      socket.send(JSON.stringify({ type: 'error', message: 'Missing message type' }));
      return;
    }

    const message = parsed as { type: string };
    if (message.type === 'join') {
      handleWebSocketJoin(socket, message as data, games);
    }
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running at http://127.0.0.1:${PORT}`);
});
