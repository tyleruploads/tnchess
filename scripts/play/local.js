import { drawBoard, drawPieces, drawMaterial } from "./ui.js";
import { getPosString, getFEN, buildPGN } from "./utils.js";

const newGameButton = document.getElementById("newGameButton");
const moveList = document.getElementById("moves");
const turnIndicator = document.querySelector("#turn-indicator > span");

const exportButton = document.querySelector("#export-button");
const exportDialog = document.querySelector("#export-dialog");
const FENText = document.querySelector("#fen-text");
const PGNText = document.querySelector("#pgn-text");

const state = {
  chessboardState: null,
  chessboardDiv: document.getElementById("chessboard"),
  white: "Anonymous",
  black: "Anonymous",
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
  gameType: "OTB",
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
};

document.addEventListener("DOMContentLoaded", startGame);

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

  drawBoard(state);
  drawPieces(state);
  drawMaterial(state);

  state.whiteInfoBar.classList.add("active");
  state.blackInfoBar.classList.remove("active");

  turnIndicator.textContent = "White to Move";

  state.squares = document.querySelectorAll(".square");
}
