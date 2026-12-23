import { GameState, BotGameState } from "./state";
import { safeQuerySelector } from "../dom";
import { setIfExists } from "../helpers";
import { Maia3 } from 'maia3-js/web';
import { validateMove, movePiece } from "./chess.js";
import { clearHighlights, clearHighlightedMoves } from "./ui.js";
import { getFEN } from "./utils.js";

function findRandomLegalMove(state: GameState) {
  const legalMoves = [];

  if (!state.squares || state.squares.length === 0) throw new TypeError('Missing required property in state: squares');

  for (const fromSquare of state.squares) {
    const r = Number(fromSquare.getAttribute("data-row"));
    const c = Number(fromSquare.getAttribute("data-col"));
    const pieceCode = state.chessboardState[r][c];
    if (!pieceCode || pieceCode[1] !== state.currentTurn) continue;

    for (const toSquare of state.squares) {
      if (fromSquare !== toSquare && validateMove(state, fromSquare, toSquare)) {
        legalMoves.push({ fromSquare, toSquare });
      }
    }
  }

  if (!legalMoves.length) return null;
  return legalMoves[Math.floor(Math.random() * legalMoves.length)];
}

function uciToMove(uci: string) {
  if (!uci || uci.length < 4) return null;

  const files = "abcdefgh";
  const fromCol = files.indexOf(uci[0]);
  const toCol = files.indexOf(uci[2]);
  const fromRow = 8 - Number(uci[1]);
  const toRow = 8 - Number(uci[3]);
  const promotion = uci[4] ? uci[4].toUpperCase() : null;

  if (fromCol < 0 || toCol < 0 || fromRow < 0 || fromRow > 7 || toRow < 0 || toRow > 7) {
    return null;
  }

  return { fromRow, fromCol, toRow, toCol, promotion };
}

async function getMaiaClient(state: BotGameState): Promise<Maia3> {
  if (!state.maiaClient) {
    const client = new Maia3({
      url: "/models/maia3_5m.onnx",
      wasmPaths: "/ort/",
      executionProviders: ["wasm"],
    });
    setIfExists(state, "maiaClient", client);
    await client.load();
    return client;
  }

  return state.maiaClient as Maia3;
}

export async function getMaiaMoveServerFallback(state: BotGameState) {
  const API_URL = "https://api.tnchess.dino.icu/maiaPredict";

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        fen: getFEN(state),
        priorFens: state.fenHistory.slice(0, -1).slice(-8),
        selfElo: Math.trunc(Number(state.MAIA_ELO)),
        temperature: Number(state.MAIA_TEMPERATURE),
        topP: Number(state.MAIA_TOP_P),
      }),
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      const errorData: unknown = await response.json().catch(() => ({}));
      let errorMessage = `HTTP Error ${String(response.status)}`;
      if (typeof errorData === 'object' && errorData !== null && 'error' in errorData && typeof errorData.error === 'string' && errorData.error.trim().length > 0) errorMessage = errorData.error;
      const err: Error & { status?: number } = new Error(errorMessage);
      err.status = response.status;
      throw err;
    }

    const data: unknown = await response.json();

    if (!data || typeof data !== 'object' || !('bestMove' in data) || !data.bestMove || typeof data.bestMove !== 'string' || data.bestMove.length === 0) throw new Error("Response from server does not include bestMove key");

    return { bestMove: data.bestMove };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      const err: Error & { code?: string } = new Error(`Request for server response timed out.`);
      err.code = "TIMEOUT";
      throw err;
    }
    throw error;
  }
}

export async function makeMaiaMove(state: BotGameState) {
  if (state.maiaBusy) {
    return;
  }

  clearHighlights(state.squares);
  state.selectedSquare = null;

  state.maiaBusy = true;
  try {
    let prediction;
    if (!state.useServer) {
      try {
        const maia = await getMaiaClient(state);
        prediction = await maia.predict({
          fen: getFEN(state),
          priorFens: state.fenHistory.slice(0, -1).slice(-8),
          selfElo: Math.trunc(Number(state.MAIA_ELO)),
          temperature: state.MAIA_TEMPERATURE,
          topP: state.MAIA_TOP_P,
        });
      } catch (error) {
        console.error("Error generating Maia3 prediction locally. Using remote server instead:", error);
        prediction = await getMaiaMoveServerFallback(state);
        state.useServer = true;
      }
    } else {
      prediction = await getMaiaMoveServerFallback(state);
    }

    const parsed = uciToMove(prediction.bestMove);
    let fromSquare = null;
    let toSquare = null;

    if (parsed) {
      fromSquare = safeQuerySelector(`[data-row="${parsed.fromRow}"][data-col="${parsed.fromCol}"]`);
      toSquare = safeQuerySelector(`[data-row="${parsed.toRow}"][data-col="${parsed.toCol}"]`);

      if (!fromSquare || !toSquare || !validateMove(state, fromSquare, toSquare)) {
        fromSquare = null;
        toSquare = null;
      }
    }

    if (!fromSquare || !toSquare) {
      console.warn("Maia3 move generation failed. Fallbacking to random legal move.");
      const fallback = findRandomLegalMove(state);
      if (!fallback) return;
      fromSquare = fallback.fromSquare;
      toSquare = fallback.toSquare;
    }

    const fromRow = Number(fromSquare.getAttribute("data-row"));
    const fromCol = Number(fromSquare.getAttribute("data-col"));
    const toRow = Number(toSquare.getAttribute("data-row"));
    const isPawnPromotion =
      state.chessboardState[fromRow][fromCol].charAt(0) === "P" &&
      (state.currentTurn === "w" ? toRow === 0 : toRow === 7);
    const promotionChoice = isPawnPromotion ? parsed?.promotion || "Q" : null;
    await movePiece(state, fromSquare, toSquare, promotionChoice);
    clearHighlightedMoves(state.squares);
    fromSquare.classList.add("highlighted");
    toSquare.classList.add("highlighted");
  } catch (err) {
    if (err instanceof Error && err.stack) console.warn("Maia3 move generation failed. Fallbacking to random legal move. The error is: ", err?.stack);
    state.useServer = true;
    const fallback = findRandomLegalMove(state);
    if (!fallback) return;
    clearHighlights(state.squares);
    clearHighlightedMoves(state.squares);
    state.selectedSquare = null;
    await movePiece(state, fallback.fromSquare, fallback.toSquare, "Q");
    fallback.fromSquare.classList.add("highlighted");
    fallback.toSquare.classList.add("highlighted");
  } finally {
    state.maiaBusy = false;
  }
}
