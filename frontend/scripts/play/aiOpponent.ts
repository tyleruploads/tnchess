import { validateMove, movePiece } from "./chess.js";
import { clearHighlights, clearHighlightedMoves } from "./ui.js";
import { getFEN } from "./utils.js";

function findRandomLegalMove(state) {
  const legalMoves = [];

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

function uciToMove(uci) {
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

async function getMaiaClient(state) {
  if (window.maia3LoadError) {
    state.useServer = true;
    throw window.maia3LoadError;
  }

  if (!window.Maia3) {
    await new Promise((resolve, reject) => {
      window.addEventListener("maia3-ready", resolve, { once: true });
      window.addEventListener(
        "maia3-error",
        () => {
          reject(new Error("Failed to load Maia3 module"));
          state.useServer = true;
        },
        { once: true },
      );
    });
  }

  if (!state.maiaClient) {
    state.maiaClient = new window.Maia3({
      url: "/models/maia3_5m.onnx",
      wasmPaths: "/ort/",
      executionProviders: ["wasm"],
    });
    await state.maiaClient.load();
  }

  return state.maiaClient;
}

export async function getMaiaMoveServerFallback(state) {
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
      const errorData = await response.json().catch(() => ({}));
      const err: Error & { status?: number } = new Error(errorData.error || `HTTP Error ${response.status}`);
      err.status = response.status;
      throw err;
    }

    const data = await response.json();

    if (!data.bestMove) {
      throw new Error("Server response does not include bestMove JSON key");
    }

    return data;
  } catch (error) {
    if (error.name === "TimeoutError") {
      const err: Error & { code?: string } = new Error(`Request for server response timed out.`);
      err.code = "TIMEOUT";
      throw err;
    }
    throw error;
  }
}

export async function makeMaiaMove(state) {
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
        console.error(`Error generating Maia3 prediction locally: ${error}. Using remote server instead.`);
        prediction = await getMaiaMoveServerFallback(state);
        state.useServer = true;
      }
    } else {
      prediction = await getMaiaMoveServerFallback(state);
    }

    const parsed = uciToMove(prediction?.bestMove);
    let fromSquare = null;
    let toSquare = null;

    if (parsed) {
      fromSquare = document.querySelector(`[data-row="${parsed.fromRow}"][data-col="${parsed.fromCol}"]`);
      toSquare = document.querySelector(`[data-row="${parsed.toRow}"][data-col="${parsed.toCol}"]`);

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
    console.warn("Maia3 move generation failed. Fallbacking to random legal move. The error is: ", err?.stack | err);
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
