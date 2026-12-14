import { drawBoard, drawPieces, drawMaterial } from "./ui.js";
import { getPosString, getFEN, buildPGN } from "./utils.js";

const newGameButton = document.getElementById("newGameButton");
const gameTypeButton = document.getElementById("gameTypeButton");
const moveList = document.getElementById("moves");
const turnIndicator = document.querySelector("#turn-indicator > span");

const maiaEloSlider = document.getElementById("maia-elo-slider");
const maiaTemperatureSlider = document.getElementById("maia-temperature-slider");
const maiaTopPSlider = document.getElementById("maia-topP-slider");
const maiaEloOut = document.getElementById("maia-elo-out");
const maiaTemperatureOut = document.getElementById("maia-temperature-out");
const maiaTopPOut = document.getElementById("maia-topP-out");
const useServerCheckbox = document.getElementById("use-server-checkbox");

const exportButton = document.querySelector("#export-button");
const exportDialog = document.querySelector("#export-dialog");
const FENText = document.querySelector("#fen-text");
const PGNText = document.querySelector("#pgn-text");

const state = {
  chessboardState: null,
  chessboardDiv: document.getElementById("chessboard"),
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

gameTypeButton.addEventListener("click", () => {
  state.gameType = state.gameType === "OTB" ? "AI" : "OTB";
  gameTypeButton.textContent = state.gameType === "OTB" ? "Play AI" : "Play OTB";
  startGame();
});

maiaEloSlider.addEventListener("input", () => {
  state.MAIA_ELO = Number(maiaEloSlider.value);
  maiaEloOut.textContent = state.MAIA_ELO;
  localStorage.setItem("maia3-elo", state.MAIA_ELO);
});

maiaTemperatureSlider.addEventListener("input", () => {
  state.MAIA_TEMPERATURE = Number(maiaTemperatureSlider.value);
  maiaTemperatureOut.textContent = state.MAIA_TEMPERATURE.toFixed(1);
  localStorage.setItem("maia3-temperature", state.MAIA_TEMPERATURE);
});

maiaTopPSlider.addEventListener("input", () => {
  state.MAIA_TOP_P = Number(maiaTopPSlider.value);
  maiaTopPOut.textContent = state.MAIA_TOP_P.toFixed(1);
  localStorage.setItem("maia3-top-p", state.MAIA_TOP_P);
});

useServerCheckbox.addEventListener("change", (e) => {
  state.useServer = e.target.checked;
  localStorage.setItem("use-server", state.useServer);
});

document.addEventListener("DOMContentLoaded", setSettings);

function setSettings() {
  state.MAIA_ELO = localStorage.getItem("maia3-elo") ?? maiaEloSlider.defaultValue;
  state.MAIA_TEMPERATURE = localStorage.getItem("maia3-temperature") ?? maiaTemperatureSlider.defaultValue;
  state.MAIA_TOP_P = localStorage.getItem("maia3-top-p") ?? maiaTopPSlider.defaultValue;
  state.useServer = localStorage.getItem("use-server") ?? false;

  maiaEloSlider.value = state.MAIA_ELO;
  maiaTemperatureSlider.value = state.MAIA_TEMPERATURE;
  maiaTopPSlider.value = state.MAIA_TOP_P;
  useServerCheckbox.checked = state.useServer;

  maiaEloOut.textContent = state.MAIA_ELO;
  maiaTemperatureOut.textContent = state.MAIA_TEMPERATURE;
  maiaTopPOut.textContent = state.MAIA_TOP_P;
}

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
