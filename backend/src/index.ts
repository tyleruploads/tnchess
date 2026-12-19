import express from "express";
import type { Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import cors from "cors";
import { Maia3 } from "maia3-js";
import crypto from "crypto";
import { WebSocketServer, WebSocket, type RawData } from "ws";
import { Chess } from "chess.js";
import { z } from "zod";

const allowedOrigins = [
  "https://tnchess.pages.dev",
  "https://tnchess.dino.icu",
  "https://tyleruploads.github.io",
  "http://localhost:3000",
  "http://localhost:35729",
  "http://localhost:8000",
];

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const httpServer = app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server is running at http://127.0.0.1:${PORT}`);
});
const wss = new WebSocketServer({ server: httpServer });

app.set("trust proxy", 1);

app.use(
  cors({
    origin: allowedOrigins,
  }),
);

const shortLimiter = rateLimit({
  windowMs: 10 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "No more than 20 requests can be made per 10 seconds. Please try again in a few seconds." },
});

const longLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "No more than 1000 requests can be made per 15 minutes. Please try again later." },
});
app.use(shortLimiter, longLimiter);

app.use(express.json({ limit: "50kb" })); // To parse incoming JSON payloads

const BANNED_UNICODE_RE =
  /[\p{Cc}\p{Cf}\p{Mn}\p{Me}\p{Mc}\p{Co}\p{Cn}\u2800\u3164\uFB50-\uFDFF\u0640<>\u2329\u232A\u27E8\u27E9\u3008\u3009\uFF1C\uFF1E"'`&#|\/\\\u115F\u1160\uFFA0\u303F\u102A\u0BF5\u0Bf8\u2E3A\u2E3B\uA9C1\uA9C5\uFF02\uFF07\uFF0F\uFF3C]|[^\S ]/u;

const TextSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .superRefine((val, ctx) => {
    if (BANNED_UNICODE_RE.test(val.normalize("NFC")))
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Text fails unicode check" });

    if (!val.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Text cannot be empty" });
  });

const maia = new Maia3({
  variant: "5m",
  intraOpNumThreads: 2,
  interOpNumThreads: 1,
  autoBatch: { maxBatchSize: 32, maxWaitMs: 10 },
  topK: 1,
});

await maia.load();

interface Game {
  id: string;
  engine: Chess;
  whiteToken: string;
  blackToken: string;
  whiteSocket: WebSocket | null;
  blackSocket: WebSocket | null;
  whiteClaimed: boolean;
  blackClaimed: boolean;
  whiteDisconnectTimer?: ReturnType<typeof setTimeout> | undefined;
  blackDisconnectTimer?: ReturnType<typeof setTimeout> | undefined;
}

interface JoinData {
  type: "join";
  gameId: string;
  playerToken: string;
}

interface MoveData {
  type: "move";
  gameId: string;
  fromSquare: string;
  toSquare: string;
  promotion: string | null;
  playerColor: string;
  playerToken: string;
}

function checkText(text: unknown) {
  const result = TextSchema.safeParse(text);

  if (!result.success) {
    return { valid: false, text: result.error.issues[0]?.message ?? "The text provided does not pass validation" };
  }

  return { valid: true, text: result.data };
}

const games = new Map<string, Game>();

app.get("/games/list", (req: Request, res: Response) => {
  const gameIds = Array.from(games.keys());
  res.json({ gameIds });
});

app.post("/games/make", (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const rawGameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";

  if (!rawGameId) {
    res.status(400).json({ error: "gameId is required" });
    return;
  }

  const { valid, text } = checkText(rawGameId);

  if (!valid) {
    res.status(400).json({ error: `Text does not pass validation: ${text}` });
    return;
  }

  if (!text) {
    res.status(400).json({ error: "Text validator function did not return cleaned text" });
    return;
  }

  const gameId = text;

  if (games.has(gameId)) {
    res.status(400).json({ error: "Game ID is already in use" });
    return;
  }

  const whiteToken = crypto.randomBytes(24).toString("hex");
  const blackToken = crypto.randomBytes(24).toString("hex");

  games.set(gameId, {
    id: gameId,
    engine: new Chess(),
    whiteToken: whiteToken,
    blackToken: blackToken,
    whiteSocket: null,
    blackSocket: null,
    whiteClaimed: true,
    blackClaimed: false,
  });

  res.status(201).json({ gameId: gameId, player: "white", playerToken: whiteToken });
  return;
});

app.post("/games/:gameId/join", (req: Request, res: Response) => {
  const gameId = typeof req.params.gameId === "string" ? req.params.gameId : "";
  const game = games.get(gameId);
  if (!game) {
    res.status(404).json({ error: "Game not found" });
    return;
  }

  if (!game.blackClaimed) {
    game.blackClaimed = true;

    if (game.whiteSocket && game.whiteSocket.readyState === WebSocket.OPEN) {
      game.whiteSocket.send(
        JSON.stringify({
          type: "opponentJoined",
          gameId: game.id,
          player: "black",
        }),
      );
    }

    res.status(200).json({ gameId: game.id, player: "black", playerToken: game.blackToken });
    return;
  }

  res.status(400).json({ error: "Game is full" });
  return;
});

app.post("/maiaPredict", async (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  const { fen, priorFens, selfElo, temperature, topP } =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};

  if (fen === undefined || typeof fen !== "string") {
    res.status(400).json({ error: "FEN is required and must be a string" });
    return;
  }

  if (
    priorFens !== undefined &&
    (!Array.isArray(priorFens) || !priorFens.every((item: unknown) => typeof item === "string"))
  ) {
    res.status(400).json({ error: "priorFens must be an array of FEN strings" });
    return;
  }

  if (typeof selfElo !== "number" || !Number.isFinite(selfElo)) {
    res.status(400).json({ error: "selfElo is required and must be a number" });
    return;
  }

  if (temperature !== undefined && (typeof temperature !== "number" || !Number.isFinite(temperature))) {
    res.status(400).json({ error: "temperature must be a number" });
    return;
  }

  if (topP !== undefined && (typeof topP !== "number" || !Number.isFinite(topP))) {
    res.status(400).json({ error: "topP must be a number" });
    return;
  }

  try {
    const result = await maia.predict({
      fen: fen,
      priorFens: priorFens ?? [],
      selfElo: selfElo,
      temperature: temperature ?? 0,
      topP: topP ?? 0.9,
    });

    res.status(200).json({
      bestMove: result.bestMove,
    });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : "Invalid chess position or FEN history",
    });
  }
});

function handleWebSocketJoin(socket: WebSocket, data: JoinData, games: Map<string, Game>): void {
  const game = games.get(data.gameId);
  if (!game) {
    socket.send(JSON.stringify({ type: "error", message: "Game not found" }));
    return;
  }

  let player: "white" | "black";
  if (data.playerToken && data.playerToken === game.whiteToken) {
    player = "white";
    if (game.whiteSocket && game.whiteSocket !== socket) {
      game.whiteSocket.close();
    }
    game.whiteSocket = socket;
  } else if (data.playerToken && data.playerToken === game.blackToken) {
    player = "black";
    if (game.blackSocket && game.blackSocket !== socket) {
      game.blackSocket.close();
    }
    game.blackSocket = socket;
  } else {
    socket.send(JSON.stringify({ type: "error", message: "Invalid player token" }));
    return;
  }

  const lastMove = game.engine.history({ verbose: true }).at(-1);

  const gameOver = getGameOverData(game.engine);
  socket.send(
    JSON.stringify({
      type: "joined",
      gameId: game.id,
      player: player,
      fen: game.engine.fen(),
      sanHistory: game.engine.history(),
      lastFromSquare: lastMove ? lastMove.from : null,
      lastToSquare: lastMove ? lastMove.to : null,
      turn: game.engine.turn(),
      isGameOver: gameOver !== null,
      gameOver,
    }),
  );

  if (player === "white" && game.whiteDisconnectTimer) {
    clearTimeout(game.whiteDisconnectTimer);
    game.whiteDisconnectTimer = undefined;
  } else if (player === "black" && game.blackDisconnectTimer) {
    clearTimeout(game.blackDisconnectTimer);
    game.blackDisconnectTimer = undefined;
  }
}

function movePiece(game: Chess, from: string, to: string, promotion: string | null = null): string | null {
  try {
    game.move(promotion ? { from, to, promotion } : { from, to });
    return game.fen();
  } catch {
    return null;
  }
}

function notifyBothPlayers(game: Game, data: string): void {
  for (const socket of [game.whiteSocket, game.blackSocket]) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(data);
    }
  }
}

type GameEndReason = "checkmate" | "stalemate" | "threefold repetition" | "insufficient material" | "draw";

interface GameOverData {
  reason: GameEndReason;
  winner: "white" | "black" | null;
}

function getGameOverData(engine: Chess): GameOverData | null {
  if (!engine.isGameOver()) {
    return null;
  }

  if (engine.isCheckmate()) {
    const winner = engine.turn() === "w" ? "black" : "white";
    return { reason: "checkmate", winner };
  }

  if (engine.isStalemate()) {
    return { reason: "stalemate", winner: null };
  }

  if (engine.isThreefoldRepetition()) {
    return { reason: "threefold repetition", winner: null };
  }

  if (engine.isInsufficientMaterial()) {
    return { reason: "insufficient material", winner: null };
  }

  return { reason: "draw", winner: null };
}

function handleWebSocketMove(
  socket: WebSocket,
  data: MoveData,
  from: string,
  to: string,
  promotion: string | null = null,
  games: Map<string, Game>,
): void {
  const game = games.get(data.gameId);
  if (!game) {
    socket.send(JSON.stringify({ type: "error", message: "Game not found" }));
    return;
  }

  const playerColor: "white" | "black" | null =
    data.playerToken === game.whiteToken ? "white" : data.playerToken === game.blackToken ? "black" : null;

  if (!playerColor) {
    socket.send(JSON.stringify({ type: "error", message: "Verification token is invalid" }));
    return;
  }

  const expectedTurn = playerColor === "white" ? "w" : "b";

  if (game.engine.turn() !== expectedTurn) {
    socket.send(JSON.stringify({ type: "error", message: "It is not your turn" }));
    return;
  }

  if (game.engine.isGameOver()) {
    socket.send(JSON.stringify({ type: "error", message: "The game is already over" }));
    return;
  }

  const newFen = movePiece(game.engine, from, to, promotion);

  if (newFen === null) {
    socket.send(JSON.stringify({ type: "error", message: "Illegal move" }));
    return;
  }

  const gameOver = getGameOverData(game.engine);

  const dataToSend = JSON.stringify({
    type: "move",
    gameId: game.id,
    fromSquare: from,
    toSquare: to,
    promotion,
    fen: newFen,
    turn: game.engine.turn(),
    isGameOver: gameOver !== null,
    gameOver,
  });

  notifyBothPlayers(game, dataToSend);
}

function findGameWithSocket(
  games: Map<string, Game>,
  socket: WebSocket,
): { game: Game; socketType: string } | undefined {
  for (const game of games.values()) {
    if (game.whiteSocket === socket) return { game, socketType: "whiteSocket" };
    if (game.blackSocket === socket) return { game, socketType: "blackSocket" };
  }

  return undefined;
}

function rawDataToString(data: RawData): string {
  if (Buffer.isBuffer(data)) {
    return data.toString("utf8");
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf-8");
  }
  return Buffer.from(data).toString("utf-8");
}

wss.on("connection", (socket) => {
  socket.on("message", (data) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawDataToString(data));
    } catch {
      socket.send(JSON.stringify({ type: "error", message: "Invalid JSON" }));
      return;
    }

    if (typeof parsed !== "object" || parsed === null || !("type" in parsed)) {
      socket.send(JSON.stringify({ type: "error", message: "Missing message type" }));
      return;
    }

    const message = parsed as { type: string };
    if (message.type === "join") {
      handleWebSocketJoin(socket, message as JoinData, games);
    } else if (message.type === "move") {
      const moveMsg = message as MoveData;
      handleWebSocketMove(socket, moveMsg, moveMsg.fromSquare, moveMsg.toSquare, moveMsg.promotion ?? null, games);
    }
  });

  socket.on("close", () => {
    const match = findGameWithSocket(games, socket);
    if (!match) return;

    const { game, socketType } = match;

    const playerColor = socketType === "whiteSocket" ? "white" : "black";

    if (playerColor === "white" && game.whiteSocket === socket) {
      game.whiteSocket = null;
    } else if (playerColor === "black" && game.blackSocket === socket) {
      game.blackSocket = null;
    }

    const timer = setTimeout(() => {
      const currentGame = games.get(game.id);
      if (!currentGame) return;

      console.log(`${playerColor} timed out from a disconnect in game ${currentGame.id}. Removing game.`);

      if (playerColor === "white" && currentGame.whiteSocket === socket) {
        currentGame.whiteSocket = null;
      } else if (playerColor === "black" && currentGame.blackSocket === socket) {
        currentGame.blackSocket = null;
      }

      const otherSocket = playerColor === "white" ? currentGame.blackSocket : currentGame.whiteSocket;

      if (otherSocket && otherSocket.readyState === WebSocket.OPEN) {
        otherSocket.send(
          JSON.stringify({
            type: "disconnect",
            message: `Opponent (${playerColor}) has disconnected`,
          }),
        );
      }

      if (currentGame.whiteDisconnectTimer) clearTimeout(currentGame.whiteDisconnectTimer);
      if (currentGame.blackDisconnectTimer) clearTimeout(currentGame.blackDisconnectTimer);
      games.delete(game.id);
    }, 20 * 1000);

    if (playerColor === "white" && game.whiteSocket === null) {
      game.whiteDisconnectTimer = timer;
    } else if (playerColor === "black" && game.blackSocket === null) {
      game.blackDisconnectTimer = timer;
    } else {
      clearTimeout(timer);
    }
  });
});
