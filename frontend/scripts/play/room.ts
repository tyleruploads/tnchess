import { getSafeElementById, safeQuerySelector, safeQuerySelectorAll } from "../dom";
import { safeJsonParse } from "../helpers";
import {
  clearHighlightedLastMoves,
  setMoveTable,
  displayEndOfGameConditions,
  showEndDialog,
  drawBoard,
  drawPieces,
  drawMaterial,
} from "./ui.js";
import { setStateFromFEN, getPosString, getFEN, buildPGN } from "./utils.js";
import { movePiece } from "./chess.js";
import { createRoomGameState } from "./state";

interface Session {
  player: string;
  playerToken: string;
  gameId: string;
}

type GameEndReason = "checkmate" | "stalemate" | "threefold repetition" | "insufficient material" | "draw";

interface GameOverData {
  reason: GameEndReason;
  winner: "white" | "black" | null;
}

type Message =
  | {
      type: "joined";
      gameId: string;
      player: "white" | "black";
      fen: string;
      sanHistory: string[];
      lastFromSquare: string | null;
      lastToSquare: string | null;
      turn: "w" | "b";
      isGameOver: boolean;
      gameOver: GameOverData | null;
    }
  | {
      type: "move";
      gameId: string;
      fromSquare: string;
      toSquare: string;
      promotion: string | null;
      fen: string;
      turn: "w" | "b";
      isGameOver: boolean;
      gameOver: GameOverData | null;
    }
  | {
      type: "opponentJoined";
      gameId: string;
      player: "black";
    }
  | {
      type: "disconnect" | "error";
      message: string;
    };

const wsAddress = "wss://api.tnchess.dino.icu";

const params = new URLSearchParams(window.location.search);
const gameId = params.get("gameId") || "";

const titleEl = getSafeElementById("title-el");

titleEl.textContent = gameId ? `TNChess ${gameId}` : "TNChess";

const moveList = getSafeElementById("moves");
const turnIndicator = safeQuerySelector("#turn-indicator > span");
const colorIndicator = safeQuerySelector("#color-indicator > span");

const exportButton = safeQuerySelector<HTMLButtonElement>("#export-button");
const exportDialog = safeQuerySelector<HTMLDialogElement>("#export-dialog");
const FENText = safeQuerySelector("#fen-text");
const PGNText = safeQuerySelector("#pgn-text");

const rawSession = gameId ? sessionStorage.getItem(`room:${gameId}`) : null;
const session = safeJsonParse<Session | null>(rawSession, null);

if (!gameId || !session?.playerToken) {
  turnIndicator.textContent = "Missing room session token. Return to rooms.";
  throw new Error("Missing gameId or playerToken in sessionStorage");
}

const state = createRoomGameState();

const syncReady = new Promise((resolve) => {
  state.initialSetup = resolve;
});

const socket = new WebSocket(wsAddress);

socket.addEventListener("open", () => {
  turnIndicator.textContent = `Joining as ${session.player}... (WebSocket established)`;
  socket.send(
    JSON.stringify({
      type: "join",
      gameId: session.gameId,
      playerToken: session.playerToken,
    }),
  );
});

function getSquareEl(notation: string) {
  if (typeof notation !== "string" || notation.length < 2) return null;
  const files = "abcdefgh";
  const col = files.indexOf(notation[0].toLowerCase());
  const row = 8 - Number(notation[1]);
  if (col < 0 || row < 0 || row > 7)
    throw new Error(`Attempted to get element for square "${notation}", but an error has occurred`);
  return safeQuerySelector(`[data-row="${row}"][data-col="${col}"]`);
}

socket.addEventListener("message", (event) => {
  void (async () => {
    const msg = safeJsonParse<Message | null>(event.data, null);

    if (msg?.type === "joined") {
      await syncReady;
      state.playerColor = msg.player || session.player;
      state.currentTurn = msg.turn;
      turnIndicator.textContent = `${msg.turn === "w" ? "White" : "Black"} to play`;
      colorIndicator.textContent = `You are ${state.playerColor}`;
      setStateFromFEN(state, msg.fen);
      state.sanHistory = msg.sanHistory;
      drawBoard(state, sendMove);
      drawPieces(state);
      drawMaterial(state);
      setMoveTable(state.sanHistory);
      state.hasJoined = true;
      state.squares = Array.from(safeQuerySelectorAll(".square"));

      if (msg.lastFromSquare && msg.lastToSquare) {
        const fromSquare = getSquareEl(msg.lastFromSquare);
        const toSquare = getSquareEl(msg.lastToSquare);

        fromSquare?.classList.add("highlighted");
        toSquare?.classList.add("highlighted");
      }

      displayEndOfGameConditions(state);
    } else if (msg?.type === "opponentJoined") {
      turnIndicator.textContent = `${state.currentTurn === "w" ? "White" : "Black"} to play`;
      colorIndicator.textContent = `You are ${state.playerColor}`;
    } else if (msg?.type === "move") {
      const fromSquare = msg.fromSquare;
      const toSquare = msg.toSquare;
      const promotion = msg.promotion ?? null;

      const moverColor = msg.turn === "w" ? "black" : "white";
      if (moverColor !== session.player) {
        const fromSquareEl = getSquareEl(fromSquare);
        const toSquareEl = getSquareEl(toSquare);

        if (!fromSquareEl || !toSquareEl)
          throw new Error("Failed to draw opponent's move to board because of null square element");

        await movePiece(state, fromSquareEl, toSquareEl, promotion, { isRoom: true, fromServer: true });
        clearHighlightedLastMoves(state.squares);
        fromSquareEl?.classList.add("highlighted");
        toSquareEl?.classList.add("highlighted");
      }

      state.currentTurn = msg.turn;

      displayEndOfGameConditions(state);
    } else if (msg?.type === "error") {
      turnIndicator.textContent = "WebSocket Error";
      throw Error(msg.message);
    } else if (msg?.type === "disconnect") {
      turnIndicator.textContent = "Disconnect";
      showEndDialog("Disconnect", "Tie, due to opponent disconnect!");
    }
  })();
});

socket.addEventListener("error", (err) => {
  console.error("WebSocket error:", err);
});

socket.addEventListener("close", (event) => {
  console.warn("WebSocket closed:", { code: event.code, reason: event.reason });
  turnIndicator.textContent = `Disconnected (${event.code})`;
});

function canLocalPlayerMove() {
  const expectedTurn = session?.player === "white" ? "w" : "b";
  return socket.readyState === WebSocket.OPEN && state.currentTurn === expectedTurn;
}

function sendMove(fromSquare: string, toSquare: string, promotion: string | null = null) {
  if (!canLocalPlayerMove()) return;

  const move = JSON.stringify({
    type: "move",
    gameId: session?.gameId,
    fromSquare,
    toSquare,
    promotion,
    playerColor: session?.player,
    playerToken: session?.playerToken,
  });

  socket.send(move);
}

exportButton.addEventListener("click", () => {
  FENText.textContent = getFEN(state);
  PGNText.textContent = state.pgn;
  exportDialog.showModal();
});

function initHistory() {
  state.posHistory.clear();
  const startStr = getPosString(state.chessboardState, state.currentTurn, state.castlingRights);
  state.posHistory.set(startStr, 1);
}

function startGame() {
  if (state.hasJoined) return;

  state.chessboardState = [
    ["Rb", "Nb", "Bb", "Qb", "Kb", "Bb", "Nb", "Rb"],
    Array<string>(8).fill("Pb"),
    ...Array.from({ length: 4 }, () => Array<string>(8).fill("")),
    Array<string>(8).fill("Pw"),
    ["Rw", "Nw", "Bw", "Qw", "Kw", "Bw", "Nw", "Rw"],
  ];
  state.castlingRights = {
    wK: true,
    wQ: true,
    bK: true,
    bQ: true,
  };

  state.fullmoveNum = 1;
  state.halfmoveClock = 0;

  state.enPassantDestination = "";
  state.enPassantCapture = "";

  state.selectedSquare = null;

  state.currentTurn = "w";

  state.fenHistory = [];
  state.sanHistory = [];
  initHistory();
  moveList.innerHTML = "";
  state.whiteCapturedPieces = [];
  state.blackCapturedPieces = [];

  state.result = "*";
  state.pgn = buildPGN(state);

  drawBoard(state, sendMove);
  drawPieces(state);
  drawMaterial(state);

  state.whiteInfoBar?.classList.add("active");
  state.blackInfoBar?.classList.remove("active");

  if (turnIndicator) turnIndicator.textContent = "White to Move";

  state.squares = Array.from(safeQuerySelectorAll(".square"));

  state.initialSetup?.();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startGame);
} else {
  startGame();
}
