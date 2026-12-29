import { BotGameState, GameState, PieceType, type CastlingRights } from "./state";
import { isCheck, isCheckmate } from "./chess";

export const PIECE_VALUES = {
  P: 1,
  N: 3,
  B: 3,
  R: 5,
  Q: 9,
};

export function getPieceHTML(pieceCode: string) {
  const pieceColorClass = getPieceColorClass(pieceCode);
  return `<img src="/assets/pieces/${pieceCode.charAt(0).toUpperCase() + pieceCode.charAt(1)}.svg" class="piece ${pieceColorClass}" draggable="false" />`;
}

export function getTotalPoints(chessboardState: string[][], color: "w" | "b") {
  let points = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = chessboardState[r][c];
      const pieceType = piece.charAt(1) as PieceType;
      if (!piece || piece.charAt(1) !== color) continue;
      points += PIECE_VALUES[pieceType] ?? 0;
    }
  }
  return points;
}

export function setStateFromFEN(state: GameState, FEN: string) {
  const parts = FEN.split(" ");
  const boardPart = parts[0];
  const board = Array.from({ length: 8 }, () => Array<string>(8).fill(""));

  const rows = boardPart.split("/");

  let strIdx = 0;

  for (let square = 0; square < 64; square++) {
    const row = Math.floor(square / 8);
    const col = square % 8;

    if (col === 0) strIdx = 0;

    const char = rows[row][strIdx++];
    if (!char) throw new Error(`Unexpected non-character in FEN`);

    const skip = Number(char);
    if (!Number.isNaN(skip)) {
      square += skip - 1;
      continue;
    }

    const color = /^[A-Z]$/.test(char) ? "w" : "b";
    board[row][col] = `${char.toUpperCase()}${color}`;
  }

  state.chessboardState = board;

  const activeColor = parts[1] as "w" | "b";
  const castling = parts[2] || "-";
  const enPassantDestination = parts[3] || "-";
  const halfmove = Number(parts[4]);
  const fullmove = Number(parts[5]);

  state.currentTurn = activeColor;

  state.castlingRights = {
    wK: castling.includes("K"),
    wQ: castling.includes("Q"),
    bK: castling.includes("k"),
    bQ: castling.includes("q"),
  };

  state.enPassantDestination = enPassantDestination === "-" ? "" : enPassantDestination;
  if (enPassantDestination) {
    const row = Number(enPassantDestination[1]);
    const column = enPassantDestination[0];

    if (row === 3) state.enPassantCapture = `${column}4`;
    if (row === 6) state.enPassantCapture = `${column}5`;
  }

  state.halfmoveClock = halfmove;
  state.fullmoveNum = fullmove;
}

export function getFEN(state: GameState) {
  let FEN = "";

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const pieceCode = state.chessboardState[r][c];

      if (pieceCode === "") {
        const lastChar = FEN.at(-1);

        if (lastChar && lastChar >= "1" && lastChar <= "8") {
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

  const row = Number(state.enPassantDestination.charAt(0));
  const col = Number(state.enPassantDestination.charAt(1));

  FEN += state.enPassantDestination ? ` ${getNotation(row, col)}` : " -";

  FEN += ` ${String(state.halfmoveClock)}`;

  FEN += ` ${String(state.fullmoveNum)}`;

  return FEN;
}

export function getNotation(row: number, col: number) {
  const files = "abcdefgh";
  return `${files[col]}${8 - row}`;
}

export function getPieceColorClass(pieceCode: string) {
  const pieceColor = pieceCode.charAt(1);

  if (pieceColor === "") {
    return "";
  }

  return pieceColor === "w" ? "light-piece" : "dark-piece";
}

export function getPosString(chessboardState: string[][], currentTurn: "w" | "b", castlingRights: CastlingRights) {
  const boardStr = chessboardState.map((row) => row.map((cell) => cell || ".").join("")).join("/");
  const castlingRightsStr = Object.values(castlingRights).map(Number).join("");
  return `${boardStr} ${currentTurn} ${castlingRightsStr}`;
}

export function toSAN(
  state: GameState,
  fromSquare: HTMLElement,
  fromPieceCode: string,
  toSquare: HTMLElement,
  isCapture: boolean,
  isCastle = false,
  promotionPiece: string,
) {
  const fromSquareCode = fromSquare.getAttribute("data-notation");
  const toSquareCode = toSquare.getAttribute("data-notation");

  if (!fromSquareCode) throw new Error("From square is null");

  const fromCol = Number(fromSquare.getAttribute("data-col"));
  const toCol = Number(toSquare.getAttribute("data-col"));

  const pieceType = fromPieceCode[0];
  const fromFile = fromSquareCode[0];
  const prefix = pieceType === "P" ? (isCapture && fromFile) || "" : pieceType;
  const captureSign = isCapture ? "x" : "";
  const promotion = promotionPiece ? `=${promotionPiece}` : "";
  const suffix = (isCheckmate(state, state.currentTurn) && "#") || (isCheck(state, state.currentTurn) && "+") || "";

  if (isCastle) {
    const isKingside = Number(toCol) > Number(fromCol);

    return (isKingside ? "O-O" : "O-O-O") + suffix;
  }

  return prefix + captureSign + toSquareCode + promotion + suffix;
}

export function toPGNDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}.${month}.${day}`;
}

export function buildPGN(state: BotGameState) {
  let PGN = "";
  PGN += `[Event "${state.gameType}"]\n`;
  PGN += '[Site "TNChess"]\n';
  PGN += `[Date "${toPGNDate()}"]\n`;
  PGN += '[Round "?"]\n';
  PGN += `[White "${state.white}"]\n`;
  PGN += `[Black "${state.black}"]\n`;
  PGN += `[Result "${state.result}"]\n`;
  PGN += `[Mode "${state.gameType}"]\n`;

  if (state.gameType === "AI") {
    PGN += `[BotElo "${state.MAIA_ELO}"]\n`;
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
