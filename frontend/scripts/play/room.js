import { clearHighlightedLastMoves, setMoveTable, displayEndOfGameConditions, showEndDialog } from "./ui.js";
import { setStateFromFEN } from "./utils.js";

const wsAddress = "wss://api.tnchess.dino.icu";

const params = new URLSearchParams(window.location.search);
const gameId = params.get("gameId") || "";

const titleEl = document.getElementById("title-el");

titleEl.textContent = gameId ? `TNChess ${gameId}` : "TNChess";

import { drawBoard, drawPieces, drawMaterial } from "./ui.js";
import { getPosString, getFEN, buildPGN } from "./utils.js";
import { movePiece } from "./chess.js";

const moveList = document.getElementById("moves");
const turnIndicator = document.querySelector("#turn-indicator > span");
const colorIndicator = document.querySelector("#color-indicator > span");

const exportButton = document.querySelector("#export-button");
const exportDialog = document.querySelector("#export-dialog");
const FENText = document.querySelector("#fen-text");
const PGNText = document.querySelector("#pgn-text");

const rawSession = gameId ? sessionStorage.getItem(`room:${gameId}`) : null;
const session = rawSession ? JSON.parse(rawSession) : null;

if (!gameId || !session?.playerToken) {
  turnIndicator.textContent = "Missing room session token. Return to rooms.";
  throw new Error("Missing gameId or playerToken in sessionStorage");
}

const state = {
  chessboardState: null,
  chessboardDiv: document.getElementById("chessboard"),
  white: "Anonymous",
  black: "Anonymous",
  playerColor: session.player,
  currentTurn: "w",
  fullmoveNum: 1,
  halfmoveClock: 0,
  castlingRights: {
    wK: true,
    wQ: true,
    bK: true,
    bQ: true,
  },
  enPassantDestination: "",
  enPassantCapture: "",
  posHistory: new Map(),
  fenHistory: [],
  sanHistory: [],
  whiteCapturedPieces: [],
  blackCapturedPieces: [],
  gameType: "Online Room",
  result: "*",
  pgn: "",
  squares: null,
  selectedSquare: null,
  maiaClient: null,
  maiaBusy: false,
  MAIA_ELO: 1000,
  MAIA_TEMPERATURE: 1.0,
  MAIA_TOP_P: 0.9,
  useServer: false,
  whiteInfoBar: document.querySelector(".player-info.white-player"),
  blackInfoBar: document.querySelector(".player-info.black-player"),
  turnIndicator: document.querySelector("#turn-indicator > span"),
  initialSetup: false,
  hasJoined: false,
};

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

function getSquareEl(notation) {
  if (typeof notation !== "string" || notation.length < 2) return null;
  const files = "abcdefgh";
  const col = files.indexOf(notation[0].toLowerCase());
  const row = 8 - Number(notation[1]);
  if (col < 0 || row < 0 || row > 7) return null;
  return document.querySelector(`[data-row="${row}"][data-col="${col}"]`);
}

socket.addEventListener("message", async (event) => {
  const msg = JSON.parse(event.data);

  if (msg.type === "joined") {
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
    state.squares = document.querySelectorAll(".square");

    if (msg.lastFromSquare && msg.lastToSquare) {
      const fromSquare = getSquareEl(msg.lastFromSquare);
      const toSquare = getSquareEl(msg.lastToSquare);

      fromSquare.classList.add("highlighted");
      toSquare.classList.add("highlighted");
    }

    displayEndOfGameConditions(state);
  } else if (msg.type === "opponentJoined") {
    turnIndicator.textContent = `${state.currentTurn === "w" ? "White" : "Black"} to play`;
    colorIndicator.textContent = `You are ${state.playerColor}`;
  } else if (msg.type === "move") {
    const fromSquare = msg.fromSquare;
    const toSquare = msg.toSquare;
    const promotion = msg.promotion ?? null;

    const moverColor = msg.turn === "w" ? "black" : "white";
    if (moverColor !== session.player) {
      const fromSquareEl = getSquareEl(fromSquare);
      const toSquareEl = getSquareEl(toSquare);
      movePiece(state, fromSquareEl, toSquareEl, promotion, { isRoom: true, fromServer: true });
      clearHighlightedLastMoves(state.squares);
      fromSquareEl.classList.add("highlighted");
      toSquareEl.classList.add("highlighted");
    }

    state.currentTurn = msg.turn;

    displayEndOfGameConditions(state);
  } else if (msg.type === "error") {
    turnIndicator.textContent = "WebSocket Error";
    throw Error(msg.message);
  } else if (msg.type === "disconnect") {
    turnIndicator.textContent = "Disconnect";
    showEndDialog("Disconnect", "Tie, due to opponent disconnect!");
  }
});

socket.addEventListener("error", (err) => {
  console.error("WebSocket error:", err);
});

socket.addEventListener("close", (event) => {
  console.warn("WebSocket closed:", { code: event.code, reason: event.reason });
  turnIndicator.textContent = `Disconnected (${event.code})`;
});

function canLocalPlayerMove() {
  const expectedTurn = session.player === "white" ? "w" : "b";
  return socket.readyState === WebSocket.OPEN && state.currentTurn === expectedTurn;
}

function sendMove(fromSquare, toSquare, promotion = null) {
  if (!canLocalPlayerMove()) return;

  const move = JSON.stringify({
    type: "move",
    gameId: session.gameId,
    fromSquare,
    toSquare,
    promotion,
    playerColor: session.player,
    playerToken: session.playerToken,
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
    Array(8).fill("Pb"),
    ...Array.from({ length: 4 }, () => Array(8).fill("")),
    Array(8).fill("Pw"),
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

  state.whiteInfoBar.classList.add("active");
  state.blackInfoBar.classList.remove("active");

  turnIndicator.textContent = "White to Move";

  state.squares = document.querySelectorAll(".square");

  state.initialSetup?.();
}

document.addEventListener("DOMContentLoaded", startGame);
