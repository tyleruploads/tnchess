import { getSafeElementById, safeQuerySelector, safeQuerySelectorAll } from "../dom";
import { drawBoard, drawPieces, drawMaterial } from "./ui.js";
import { getPosString, getFEN, buildPGN } from "./utils.js";
import { createBotGameState } from "./state";

const maiaEloSlider = getSafeElementById<HTMLInputElement>("maia-elo-slider");
const maiaTemperatureSlider = getSafeElementById<HTMLInputElement>("maia-temperature-slider");
const maiaTopPSlider = getSafeElementById<HTMLInputElement>("maia-topP-slider");
const maiaEloOut = getSafeElementById<HTMLOutputElement>("maia-elo-out");
const maiaTemperatureOut = getSafeElementById<HTMLOutputElement>("maia-temperature-out");
const maiaTopPOut = getSafeElementById<HTMLOutputElement>("maia-topP-out");
const useServerCheckbox = getSafeElementById<HTMLInputElement>("use-server-checkbox");

const newGameButton = getSafeElementById<HTMLButtonElement>("newGameButton");
const moveList = getSafeElementById("moves");
const turnIndicator = safeQuerySelector("#turn-indicator > span");

const exportButton = safeQuerySelector<HTMLButtonElement>("#export-button");
const exportDialog = safeQuerySelector<HTMLDialogElement>("#export-dialog");
const FENText = safeQuerySelector("#fen-text");
const PGNText = safeQuerySelector("#pgn-text");

const state = createBotGameState();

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

document.addEventListener("DOMContentLoaded", setSettings);
window.addEventListener("storage", setSettings);

function setSettings() {
  state.MAIA_ELO = Number(localStorage.getItem("maia3-elo") ?? maiaEloSlider.defaultValue);
  state.MAIA_TEMPERATURE = Number(localStorage.getItem("maia3-temperature") ?? maiaTemperatureSlider.defaultValue);
  state.MAIA_TOP_P = Number(localStorage.getItem("maia3-top-p") ?? maiaTopPSlider.defaultValue);
  state.useServer = localStorage.getItem("use-server") === "true";

  maiaEloSlider.value = String(state.MAIA_ELO);
  maiaTemperatureSlider.value = String(state.MAIA_TEMPERATURE);
  maiaTopPSlider.value = String(state.MAIA_TOP_P);
  useServerCheckbox.checked = state.useServer;

  maiaEloOut.textContent = String(state.MAIA_ELO);
  maiaTemperatureOut.textContent = String(state.MAIA_TEMPERATURE);
  maiaTopPOut.textContent = String(state.MAIA_TOP_P);
}

maiaEloSlider.addEventListener("input", () => {
  const elo = Number(maiaEloSlider.value);
  maiaEloOut.textContent = String(elo);
  localStorage.setItem("maia3-elo", String(elo));
});

maiaTemperatureSlider.addEventListener("input", () => {
  const temperature = Number(maiaTemperatureSlider.value);
  maiaTemperatureOut.textContent = String(temperature.toFixed(1));
  localStorage.setItem("maia3-temperature", String(temperature));
});

maiaTopPSlider.addEventListener("input", () => {
  const topP = Number(maiaTopPSlider.value);
  maiaTopPOut.textContent = String(topP.toFixed(1));
  localStorage.setItem("maia3-top-p", String(topP));
});

useServerCheckbox.addEventListener("change", (e) => {
  const checkbox = e.target as HTMLInputElement;
  localStorage.setItem("use-server", String(checkbox.checked));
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

  turnIndicator.textContent = "White to Move";

  state.squares = Array.from(safeQuerySelectorAll(".square"));
}
