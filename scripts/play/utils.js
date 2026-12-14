import { isCheck, isCheckmate } from "/scripts/play/chess.js";
import { addToMoveTable } from "/scripts/play/ui.js";

export const PIECE_VALUES = {
  P: 1,
  N: 3,
  B: 3,
  R: 5,
  Q: 9,
};

export function getPieceHTML(pieceCode) {
  const pieceColorClass = getPieceColorClass(pieceCode);
  return `<img src="/assets/pieces/${pieceCode}.svg" class="piece ${pieceColorClass}" draggable="false" />`;
}

export function getTotalPoints(chessboardState, color) {
  let points = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = chessboardState[r][c];
      if (!piece || piece.charAt(1) !== color) continue;
      points += PIECE_VALUES[piece.charAt(0)] ?? 0;
    }
  }
  return points;
}

export function getFEN(state) {
  let FEN = "";

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const pieceCode = state.chessboardState[r][c];

      if (pieceCode === "") {
        const lastChar = FEN.at(-1);

        if (lastChar >= "1" && lastChar <= "8") {
          FEN = FEN.slice(0, -1) + (Number(lastChar) + 1);
        } else {
          FEN += "1";
        }

        if (c === 7 && r < 7) FEN += "/";

        continue;
      }

      const pieceType = pieceCode.charAt(0);
      const pieceColor = pieceCode.charAt(1);

      const pieceTypeCased = pieceColor === "w" ? pieceType.toUpperCase() : pieceType.toLowerCase();

      FEN += pieceTypeCased;

      if (c === 7 && r < 7) FEN += "/";
    }
  }

  FEN += ` ${state.currentTurn}`;

  const castlingString =
    (state.castlingRights.wK ? "K" : "") +
      (state.castlingRights.wQ ? "Q" : "") +
      (state.castlingRights.bK ? "k" : "") +
      (state.castlingRights.bQ ? "q" : "") || "-";

  FEN += ` ${castlingString}`;

  FEN += state.enPassantDestination
    ? ` ${getNotation(state.enPassantDestination.charAt(0), state.enPassantDestination.charAt(1))}`
    : " -";

  FEN += ` ${state.halfmoveClock}`;

  FEN += ` ${parseInt(state.fullmoveNum, 10)}`;

  return FEN;
}

export function getNotation(row, col) {
  const files = "abcdefgh";
  return `${files[col]}${8 - row}`;
}

export function getPieceColorClass(pieceCode) {
  const pieceColor = pieceCode.charAt(1);

  if (pieceColor === "") {
    return "";
  }

  return pieceColor === "w" ? "light-piece" : "dark-piece";
}

export function getPosString(chessboardState, currentTurn, castlingRights) {
  const boardStr = chessboardState.map((row) => row.map((cell) => cell || ".").join("")).join("/");
  const castlingRightsStr = Object.values(castlingRights).map(Number).join("");
  return `${boardStr} ${currentTurn} ${castlingRightsStr}`;
}

export function recordMoveAndHandleReps(state, SAN) {
  addToMoveTable(SAN);

  const currentPosStr = getPosString(state.chessboardState, state.currentTurn, state.castlingRights);
  const count = (state.posHistory.get(currentPosStr) || 0) + 1;

  state.posHistory.set(currentPosStr, count);

  return count >= 3;
}

export function toSAN(state, fromSquare, fromPieceCode, toSquare, isCapture, isCastle = false) {
  const fromSquareCode = fromSquare.getAttribute("data-notation");
  const toSquareCode = toSquare.getAttribute("data-notation");

  const fromCol = Number(fromSquare.getAttribute("data-col"));
  const toCol = Number(toSquare.getAttribute("data-col"));

  const pieceType = fromPieceCode[0];
  const prefix = pieceType === "P" ? (isCapture && fromSquareCode[0]) || "" : pieceType;
  const captureSign = isCapture ? "x" : "";
  const suffix = (isCheckmate(state, state.currentTurn) && "#") || (isCheck(state, state.currentTurn) && "+") || "";

  if (isCastle) {
    const isKingside = Number(toCol) > Number(fromCol);

    return (isKingside ? "O-O" : "O-O-O") + suffix;
  }

  return prefix + captureSign + toSquareCode + suffix;
}

export function toPGNDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}.${month}.${day}`;
}

export function buildPGN(state) {
  let PGN = "";
  PGN += `[Event "${state.gameType}"]\n`;
  PGN += '[Site "TNChess"]\n';
  PGN += `[Date "${toPGNDate()}"]\n`;
  PGN += '[Round "?"]\n';
  PGN += '[White "Anonymous"]\n';
  PGN += `[Black "${state.gameType === "OTB" ? "Anonymous" : `Maia3 ${state.MAIA_ELO}`}"]\n`;
  PGN += `[Result "${state.result}"]\n`;
  PGN += `[Mode "${state.gameType}"]\n`;

  if (state.gameType === "AI") {
    PGN += `[BotTemperature "${state.MAIA_TEMPERATURE}"]\n`;
    PGN += `[BotTopP "${state.MAIA_TOP_P}"]\n`;
  }

  PGN += "\n\n";

  state.sanHistory.forEach((san, index) => {
    if (index % 2 === 0) PGN += `${index / 2 + 1}. `;
    PGN += `${san} `;
  });

  PGN += state.result === "*" ? "*" : "";

  return PGN;
}
