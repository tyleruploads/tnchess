import { GameState, type PieceType } from "./state";
import { getSafeElementById, safeQuerySelector, safeQuerySelectorAll, type TypedEvent } from "../dom";
import {
  drawPiece,
  drawPieces,
  drawMaterial,
  addToMoveTable,
  clearHighlightedMoves,
  displayEndOfGameConditions,
} from "./ui.js";
import { getNotation, getFEN, getPosString, toSAN, buildPGN } from "./utils.js";
import { makeMaiaMove } from "./aiOpponent.js";

export function findKing(chessboardState: string[][], color: "w" | "b") {
  const kingCode = `K${color}`;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (chessboardState[r][c] === kingCode) {
        return { row: r, col: c };
      }
    }
  }

  return null;
}

function isBlocked(chessboardState: string[][], fromRow: number, fromCol: number, toRow: number, toCol: number) {
  const rowStep = Math.sign(toRow - fromRow);
  const colStep = Math.sign(toCol - fromCol);
  const steps = Math.max(Math.abs(toRow - fromRow), Math.abs(toCol - fromCol));

  return Array.from(
    { length: steps - 1 },
    (_, i) => chessboardState[fromRow + (i + 1) * rowStep][fromCol + (i + 1) * colStep],
  ).some(Boolean);
}

export function isSquareAttacked(chessboardState: string[][], row: number, col: number, enemyColor: string) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const pieceCode = chessboardState[r][c];
      if (pieceCode !== "" && pieceCode.endsWith(enemyColor)) {
        if (canPieceAttack(chessboardState, r, c, row, col)) {
          return true;
        }
      }
    }
  }

  return false;
}

export function isCheck(state: GameState, defenderColor: "w" | "b") {
  const kingPos = findKing(state.chessboardState, defenderColor);

  if (!kingPos) return false;

  const enemyColor = defenderColor === "w" ? "b" : "w";
  return isSquareAttacked(state.chessboardState, kingPos.row, kingPos.col, enemyColor);
}

export function isCheckmate(state: GameState, defenderColor: "w" | "b") {
  const kingPos = findKing(state.chessboardState, defenderColor);
  const enemyColor = defenderColor === "w" ? "b" : "w";

  if (!kingPos) return false;

  if (!isSquareAttacked(state.chessboardState, kingPos.row, kingPos.col, enemyColor)) return false;

  for (let pieceR = 0; pieceR < 8; pieceR++) {
    for (let pieceC = 0; pieceC < 8; pieceC++) {
      const piece = state.chessboardState[pieceR][pieceC];
      if (!piece || piece[1] !== defenderColor) continue;
      const fromSquare = safeQuerySelector(`[data-row="${pieceR}"][data-col="${pieceC}"]`);

      for (let targetR = 0; targetR < 8; targetR++) {
        for (let targetC = 0; targetC < 8; targetC++) {
          const toSquare = safeQuerySelector(`[data-row="${targetR}"][data-col="${targetC}"]`);
          if (validateMove(state, fromSquare, toSquare)) return false;
        }
      }
    }
  }

  return true;
}

export function isStalemate(state: GameState) {
  if (isCheck(state, state.currentTurn)) return false;

  for (let pieceR = 0; pieceR < 8; pieceR++) {
    for (let pieceC = 0; pieceC < 8; pieceC++) {
      const piece = state.chessboardState[pieceR][pieceC];
      if (!piece || piece[1] !== state.currentTurn) continue;
      const fromSquare = safeQuerySelector(`[data-row="${pieceR}"][data-col="${pieceC}"]`);

      for (let targetR = 0; targetR < 8; targetR++) {
        for (let targetC = 0; targetC < 8; targetC++) {
          const toSquare = safeQuerySelector(`[data-row="${targetR}"][data-col="${targetC}"]`);
          if (validateMove(state, fromSquare, toSquare)) return false;
        }
      }
    }
  }

  return true;
}

export function isThreefoldRepetition(state: GameState) {
  const currentPosStr = getPosString(state.chessboardState, state.currentTurn, state.castlingRights);
  const count = (state.posHistory.get(currentPosStr) || 0) + 1;
  state.posHistory.set(currentPosStr, count);
  return count >= 3;
}

function canPieceAttack(chessboardState: string[][], fromRow: number, fromCol: number, toRow: number, toCol: number) {
  const rowDiff = toRow - fromRow;
  const colDiff = toCol - fromCol;

  if (rowDiff === 0 && colDiff === 0) return false;

  const fromPiece = chessboardState[fromRow][fromCol];

  const pieceType = fromPiece.charAt(0);

  switch (pieceType) {
    case "R":
      return (rowDiff === 0 || colDiff === 0) && !isBlocked(chessboardState, fromRow, fromCol, toRow, toCol);
    case "B":
      return Math.abs(rowDiff) === Math.abs(colDiff) && !isBlocked(chessboardState, fromRow, fromCol, toRow, toCol);
    case "N":
      return (
        (Math.abs(rowDiff) === 2 && Math.abs(colDiff) === 1) || (Math.abs(rowDiff) === 1 && Math.abs(colDiff) === 2)
      );
    case "Q":
      return (
        (rowDiff === 0 || colDiff === 0 || Math.abs(rowDiff) === Math.abs(colDiff)) &&
        !isBlocked(chessboardState, fromRow, fromCol, toRow, toCol)
      );
    case "K":
      return Math.abs(rowDiff) <= 1 && Math.abs(colDiff) <= 1;
    case "P": {
      const dir = fromPiece.endsWith("w") ? -1 : 1;
      return Math.abs(colDiff) === 1 && rowDiff === dir;
    }
    default:
      return false;
  }
}

export function validateMove(state: GameState, fromSquare: HTMLElement, toSquare: HTMLElement) {
  const fromRow = parseInt(fromSquare.getAttribute("data-row") ?? "", 10);
  const fromCol = parseInt(fromSquare.getAttribute("data-col") ?? "", 10);
  const toRow = parseInt(toSquare.getAttribute("data-row") ?? "", 10);
  const toCol = parseInt(toSquare.getAttribute("data-col") ?? "", 10);

  if (fromRow === toRow && fromCol === toCol) return false;

  const fromPiece = state.chessboardState[fromRow][fromCol];
  const toPiece = state.chessboardState[toRow][toCol];

  const pieceType = fromPiece.charAt(0);
  const fromColor = fromPiece.charAt(1);

  if (fromColor !== state.currentTurn) return false;

  if (toPiece !== "") {
    const toColor = toPiece.charAt(1);

    if (fromColor === toColor) {
      return false;
    }

    if (toPiece.charAt(0) === "K") {
      return false;
    }
  }

  let moveLooksValid;

  if (pieceType === "P") {
    const dir = fromPiece.endsWith("w") ? -1 : 1;
    const rDiff = toRow - fromRow;
    const cDiff = Math.abs(toCol - fromCol);
    const isForward =
      cDiff === 0 &&
      (rDiff === dir ||
        (rDiff === dir * 2 &&
          fromRow === (dir === -1 ? 6 : 1) &&
          !isBlocked(state.chessboardState, fromRow, fromCol, toRow, toCol)));
    const isDiagonal = cDiff === 1 && rDiff === dir && toPiece !== "";

    const isEnPassant =
      cDiff === 1 && rDiff === dir && toPiece === "" && state.enPassantDestination === `${toRow}${toCol}`;

    moveLooksValid = (isForward && toPiece === "") || isDiagonal || isEnPassant;
  } else if (pieceType === "K") {
    moveLooksValid =
      canPieceAttack(state.chessboardState, fromRow, fromCol, toRow, toCol) ||
      isValidCastle(fromRow, fromCol, toRow, toCol, state, fromColor);
  } else {
    moveLooksValid = canPieceAttack(state.chessboardState, fromRow, fromCol, toRow, toCol);
  }

  if (!moveLooksValid) return false;

  const originalFromPiece = state.chessboardState[fromRow][fromCol];
  const originalToPiece = state.chessboardState[toRow][toCol];

  state.chessboardState[toRow][toCol] = originalFromPiece;
  state.chessboardState[fromRow][fromCol] = "";

  let isInCheck;

  try {
    isInCheck = isCheck(state, fromColor);
  } finally {
    state.chessboardState[fromRow][fromCol] = originalFromPiece;
    state.chessboardState[toRow][toCol] = originalToPiece;
  }

  return !isInCheck;
}

export function isValidCastle(
  fromRow: number,
  fromCol: number,
  toRow: number,
  toCol: number,
  state: GameState,
  color: "w" | "b",
) {
  const homeRow = color === "w" ? 7 : 0;
  if (fromRow !== homeRow || fromCol !== 4) return false;

  const rDiff = toRow - fromRow;
  const cDiff = Math.abs(toCol - fromCol);

  if (rDiff !== 0 || cDiff !== 2) return false;

  const isKingside = toCol > fromCol;

  const side = isKingside ? "K" : "Q";
  const hasRights = state.castlingRights[`${color}${side}`];

  if (!hasRights) return false;

  const rookCol = isKingside ? 7 : 0;
  const stepDir = isKingside ? 1 : -1;

  const expectedRook = `R${color}`;
  if (state.chessboardState[fromRow][rookCol] !== expectedRook) return false;

  if (isBlocked(state.chessboardState, fromRow, fromCol, fromRow, rookCol)) return false;

  const enemyColor = color === "w" ? "b" : "w";

  return (
    !isSquareAttacked(state.chessboardState, fromRow, fromCol, enemyColor) &&
    !isSquareAttacked(state.chessboardState, fromRow, fromCol + stepDir, enemyColor) &&
    !isSquareAttacked(state.chessboardState, fromRow, toCol, enemyColor)
  );
}

export function applyCastle(state: GameState, fromRow: number, fromCol: number, toRow: number, toCol: number) {
  const isKingside = toCol > fromCol;
  const rookCol = isKingside ? 7 : 0;
  const stepDir = isKingside ? 1 : -1;

  // Moves king
  state.chessboardState[toRow][toCol] = state.chessboardState[fromRow][fromCol];
  state.chessboardState[fromRow][fromCol] = "";

  // Moves rook
  state.chessboardState[toRow][toCol - stepDir] = state.chessboardState[fromRow][rookCol];
  state.chessboardState[fromRow][rookCol] = "";
}

export function updateCastlingRights(state: GameState, from: string, to: string) {
  if (from === "e1" || to === "e1") {
    state.castlingRights.wK = false;
    state.castlingRights.wQ = false;
  }
  if (from === "h1" || to === "h1") state.castlingRights.wK = false;
  if (from === "a1" || to === "a1") state.castlingRights.wQ = false;

  if (from === "e8" || to === "e8") {
    state.castlingRights.bK = false;
    state.castlingRights.bQ = false;
  }
  if (from === "h8" || to === "h8") state.castlingRights.bK = false;
  if (from === "a8" || to === "a8") state.castlingRights.bQ = false;
}
export function getPromotionChoice(state: GameState): Promise<"q" | "r" | "b" | "n"> {
  const dialog = getSafeElementById<HTMLDialogElement>("pawn-promotion-dialog");
  dialog.showModal();

  return new Promise((resolve) => {
    const buttons = safeQuerySelectorAll<HTMLButtonElement>("button", dialog);

    const onCancel = (event: Event) => {
      event.preventDefault();
    };

    const onButtonClick = ((event: TypedEvent<HTMLButtonElement>) => {
      const piece = event.currentTarget.getAttribute("data-piece")?.toUpperCase();
      if (piece !== "b" && piece !== "n" && piece !== "q" && piece !== "r") return;

      buttons.forEach((btn) => {
        btn.removeEventListener("click", onButtonClick);
      });
      dialog.removeEventListener("cancel", onCancel);
      dialog.close();

      resolve(piece);
    }) as EventListener;

    dialog.addEventListener("cancel", onCancel);
    buttons.forEach((btn) => {
      btn.addEventListener("click", onButtonClick);

      drawPiece(btn, `${btn.getAttribute("data-piece")}${state.currentTurn}`);
      safeQuerySelector("img", btn).classList.add("promotion-piece-option");
    });
  });
}

export async function movePiece(
  state: GameState,
  fromSquare: HTMLElement,
  toSquare: HTMLElement,
  aiPromotion: string | null = null,
  {
    isRoom = false,
    fromServer = false,
    onMove = null,
  }: {
    isRoom?: boolean;
    fromServer?: boolean;
    onMove?: ((fromSquare: string, toSquare: string, promotion?: string | null) => void) | null;
  } = {},
) {
  const fromRow = parseInt(fromSquare.getAttribute("data-row") ?? "", 10);
  const fromCol = parseInt(fromSquare.getAttribute("data-col") ?? "", 10);
  const toRow = parseInt(toSquare.getAttribute("data-row") ?? "", 10);
  const toCol = parseInt(toSquare.getAttribute("data-col") ?? "", 10);
  const fromPieceCode = state.chessboardState[fromRow][fromCol];
  const fromPieceType = state.chessboardState[fromRow][fromCol].charAt(0);
  const fromPieceColor = state.chessboardState[fromRow][fromCol].charAt(1) as "w" | "b";
  const toPieceCode = state.chessboardState[toRow][toCol];

  const fromSquareNotation = getNotation(fromRow, fromCol);
  const toSquareNotation = getNotation(toRow, toCol);

  const isCastle = isValidCastle(fromRow, fromCol, toRow, toCol, state, fromPieceColor);

  let promotionPiece = "";

  if (isCastle) {
    applyCastle(state, fromRow, fromCol, toRow, toCol);
    state.enPassantCapture = "";
    state.enPassantDestination = "";
  } else if (fromPieceType === "P" && (fromPieceColor === "w" ? toRow === 0 : toRow === 7)) {
    promotionPiece = aiPromotion || (await getPromotionChoice(state)).toUpperCase();
    const promotionPieceCode = `${promotionPiece}${fromPieceColor}`;

    if (toPieceCode) {
      const toPieceType = toPieceCode.charAt(0) as PieceType;
      const toPieceColor = toPieceCode.charAt(0);

      const capturedPieces = toPieceColor === "w" ? state.blackCapturedPieces : state.whiteCapturedPieces;

      capturedPieces.push(toPieceType);
    }

    state.chessboardState[toRow][toCol] = promotionPieceCode;
    state.chessboardState[fromRow][fromCol] = "";

    state.enPassantCapture = "";
    state.enPassantDestination = "";
  } else if (fromPieceType === "P" && Math.abs(toRow - fromRow) === 2) {
    const rStep = state.currentTurn === "w" ? -1 : 1;
    state.enPassantDestination = `${toRow - rStep}${toCol}`;
    state.enPassantCapture = `${toRow}${toCol}`;

    state.chessboardState[toRow][toCol] = state.chessboardState[fromRow][fromCol];
    state.chessboardState[fromRow][fromCol] = "";
  } else if (fromPieceType === "P" && `${toRow}${toCol}` === state.enPassantDestination) {
    const capturedPieces = state.currentTurn === "w" ? state.blackCapturedPieces : state.whiteCapturedPieces;

    capturedPieces.push("P");

    state.chessboardState[toRow][toCol] = state.chessboardState[fromRow][fromCol];
    state.chessboardState[fromRow][fromCol] = "";
    const enPassantCaptureRow = Number(state.enPassantCapture.charAt(0));
    const enPassantCaptureCol = Number(state.enPassantCapture.charAt(1));
    state.chessboardState[enPassantCaptureRow][enPassantCaptureCol] = "";

    state.enPassantCapture = "";
    state.enPassantDestination = "";
  } else {
    if (toPieceCode) {
      const toPieceType = toPieceCode.charAt(0) as PieceType;
      const toPieceColor = toPieceCode.charAt(1);

      const capturedPieces = toPieceColor === "w" ? state.blackCapturedPieces : state.whiteCapturedPieces;

      capturedPieces.push(toPieceType);
    }

    state.chessboardState[toRow][toCol] = state.chessboardState[fromRow][fromCol];
    state.chessboardState[fromRow][fromCol] = "";

    state.enPassantCapture = "";
    state.enPassantDestination = "";
  }

  const isCapture = Boolean(toPieceCode && toPieceCode[1] !== fromPieceCode[1]);

  updateCastlingRights(state, fromSquareNotation, toSquareNotation);

  clearHighlightedMoves(state.squares);
  drawPieces(state);
  drawMaterial(state);

  if (isRoom && !fromServer && typeof onMove === "function") {
    onMove(fromSquareNotation, toSquareNotation, promotionPiece?.toLowerCase() ?? null);
  }

  if (state.currentTurn === "b") {
    state.fullmoveNum++;
  }

  state.currentTurn = state.currentTurn === "w" ? "b" : "w";
  const SAN = toSAN(state, fromSquare, fromPieceCode, toSquare, isCapture, isCastle, promotionPiece);
  state.sanHistory.push(SAN);

  state.fenHistory.push(getFEN(state));
  addToMoveTable(SAN);

  if (toPieceCode || fromPieceType === "P") {
    state.halfmoveClock = 0;
  } else {
    state.halfmoveClock++;
  }

  if (!fromServer) {
    const gameOver = displayEndOfGameConditions(state);
    if (gameOver) return;
  }

  const indicatorText = state.currentTurn === "w" ? "White to Move" : "Black to Move";

  state.whiteInfoBar?.classList.toggle("active", state.currentTurn === "w");
  state.blackInfoBar?.classList.toggle("active", state.currentTurn === "b");

  if (state?.turnIndicator) state.turnIndicator.textContent = indicatorText;

  state.pgn = buildPGN(state);

  if (state.gameType === "AI" && state.currentTurn === "b") {
    await new Promise((resolve) => {
      requestAnimationFrame(() => setTimeout(resolve, 100));
    });
    await makeMaiaMove(state);
  }
}
