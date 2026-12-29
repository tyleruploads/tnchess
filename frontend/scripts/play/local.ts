import { getSafeElementById, safeQuerySelector, safeQuerySelectorAll } from "../dom";
import { drawBoard, drawPieces, drawMaterial } from "./ui.js";
import { getPosString, getFEN, buildPGN } from "./utils.js";
import { createGameState } from "./state";

const newGameButton = getSafeElementById<HTMLButtonElement>("newGameButton");
const moveList = getSafeElementById("moves");
const turnIndicator = safeQuerySelector("#turn-indicator > span");

const exportButton = safeQuerySelector<HTMLButtonElement>("#export-button");
const exportDialog = safeQuerySelector<HTMLDialogElement>("#export-dialog");
const FENText = safeQuerySelector("#fen-text");
const PGNText = safeQuerySelector("#pgn-text");

const state = createGameState();

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startGame);
} else {
  startGame();
}

newGameButton.addEventListener("click", startGame);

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

  drawBoard(state);
  drawPieces(state);
  drawMaterial(state);

  state.whiteInfoBar?.classList.add("active");
  state.blackInfoBar?.classList.remove("active");

  if (turnIndicator) turnIndicator.textContent = "White to Move";

  state.squares = Array.from(safeQuerySelectorAll(".square"));
}
