import {
  validateMove,
  movePiece,
  findKing,
  isSquareAttacked,
  isStalemate,
  isThreefoldRepetition,
  isCheckmate,
} from "./chess.js";
import { PIECE_VALUES, getNotation, getPieceHTML, getTotalPoints, buildPGN } from "./utils.js";

const moveList = document.getElementById("moves");

const whiteNetMaterialEl = document.querySelector(".player-info.white-player .net-material");
const blackNetMaterialEl = document.querySelector(".player-info.black-player .net-material");

const whiteCapturedPiecesDiv = document.querySelector(".player-info.white-player .info-pieces-container");
const blackCapturedPiecesDiv = document.querySelector(".player-info.black-player .info-pieces-container");

const gameOverDialog = document.getElementById("game-over-dialog") as HTMLDialogElement;

export function drawBoard(state, onMove = null) {
  state.chessboardDiv.replaceChildren();
  for (let i = 0; i < 64; ++i) {
    const row = Math.floor(i / 8);
    const col = i % 8;
    const notation = getNotation(row, col);

    const color = (row + col) % 2 === 0 ? "light-square" : "dark-square";

    const square = document.createElement("div");

    square.classList.add("square", color);
    square.setAttribute("data-color", color);
    square.setAttribute("data-notation", notation);
    square.setAttribute("data-row", String(row));
    square.setAttribute("data-col", String(col));

    square.addEventListener("click", () => {
      if (state.gameType === "AI" && (state.currentTurn === "b" || state.maiaBusy)) return;

      const piece = square.querySelector(".piece");

      if (!state.selectedSquare && !piece) return;

      if (square === state.selectedSquare) {
        clearHighlights(state.squares);
        state.selectedSquare = null;
        clearHighlightedMoves(state.squares);
        return;
      }

      if (state.selectedSquare) {
        const fromRow = state.selectedSquare.getAttribute("data-row");
        const fromCol = state.selectedSquare.getAttribute("data-col");
        const pieceCode = state.chessboardState[fromRow][fromCol];

        const myColor = state.playerColor === "white" ? "w" : state.playerColor === "black" ? "b" : null;
        if (pieceCode.charAt(1) !== state.currentTurn || (myColor && pieceCode.charAt(1) !== myColor)) return;

        if (validateMove(state, state.selectedSquare, square)) {
          movePiece(state, state.selectedSquare, square, null, {
            isRoom: Boolean(state.playerColor),
            fromServer: false,
            onMove,
          });
          clearHighlights(state.squares);
          clearHighlightedLastMoves(state.squares);
          clearHighlightedMoves(state.squares);
          square.classList.add("highlighted");
          state.selectedSquare.classList.add("highlighted");
          state.selectedSquare = null;
          return;
        }

        if (piece) {
          const toRow = square.getAttribute("data-row");
          const toCol = square.getAttribute("data-col");
          const toPieceCode = state.chessboardState[toRow][toCol];

          if (toPieceCode.charAt(1) === state.currentTurn) {
            clearHighlights(state.squares);
            clearHighlightedMoves(state.squares);
            state.selectedSquare = square;
            square.classList.add("selected");
            drawMoves(state, square);
          }
        }
        return;
      }

      const clickedRow = square.getAttribute("data-row");
      const clickedCol = square.getAttribute("data-col");
      const pieceCode = state.chessboardState[clickedRow][clickedCol];

      const myColor = state.playerColor === "white" ? "w" : state.playerColor === "black" ? "b" : null;
      if (pieceCode.charAt(1) !== state.currentTurn || (myColor && pieceCode.charAt(1) !== myColor)) return;

      clearHighlights(state.squares);
      clearHighlightedMoves(state.squares);
      state.selectedSquare = square;
      square.classList.add("selected");
      drawMoves(state, square);
    });

    state.chessboardDiv.appendChild(square);
  }
}

export function drawPiece(square, pieceCode) {
  square.innerHTML = getPieceHTML(pieceCode);
}

export function insertPiece(square, pieceCode) {
  square.insertAdjacentHTML("beforeend", getPieceHTML(pieceCode));
}

export function drawPieces(state) {
  for (const square of state.chessboardDiv.children) {
    const row = square.getAttribute("data-row");
    const col = square.getAttribute("data-col");
    const pieceCode = state.chessboardState[row][col];

    if (pieceCode === "") {
      square.replaceChildren();
      continue;
    }

    drawPiece(square, pieceCode);
  }
}

export function drawMaterial(state) {
  const groups = [
    {
      type: "dark-piece",
      color: "w",
      pieces: state.whiteCapturedPieces,
      container: whiteCapturedPiecesDiv,
    },
    {
      type: "light-piece",
      color: "b",
      pieces: state.blackCapturedPieces,
      container: blackCapturedPiecesDiv,
    },
  ];

  const points = {
    white: 0,
    black: 0,
  };

  for (const { type, color, pieces, container } of groups) {
    container.replaceChildren();
    if (pieces === null) continue;

    pieces.sort((a, b) => PIECE_VALUES[a] - PIECE_VALUES[b]);

    const pointsTarget = type === "dark-piece" ? "white" : "black";

    points[pointsTarget] = getTotalPoints(state.chessboardState, color);

    for (const pieceType of pieces) {
      insertPiece(container, `${pieceType}${color}`);
    }
  }

  const formatter = new Intl.NumberFormat("en-US", {
    signDisplay: "exceptZero",
    useGrouping: false,
  });

  whiteNetMaterialEl.textContent = formatter.format(points.white - points.black);
  blackNetMaterialEl.textContent = formatter.format(points.black - points.white);
}

export function drawMoves(state, fromSquare) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const toPiece = state.chessboardState[r][c];
      if (toPiece && toPiece.charAt(1) === state.currentTurn) {
        continue;
      }

      const toSquare = document.querySelector(`[data-row="${r}"][data-col="${c}"]`);
      if (!validateMove(state, fromSquare, toSquare)) {
        continue;
      }

      const fromCol = Number(fromSquare.getAttribute("data-col"));
      const fromPiece = state.chessboardState[Number(fromSquare.getAttribute("data-row"))][fromCol];
      const isEnPassant = fromPiece && fromPiece.charAt(0) === "P" && fromCol !== c && !toPiece;

      if (toPiece || isEnPassant) {
        toSquare.classList.add("valid-capture");
      } else {
        toSquare.classList.add("valid-move");
      }
    }
  }
}

export function clearHighlights(squares) {
  squares.forEach((sq) => {
    sq.classList.remove("selected");
  });
}

export function clearHighlightedLastMoves(squares) {
  squares.forEach((sq) => {
    sq.classList.remove("highlighted");
  });
}

export function clearHighlightedMoves(squares) {
  squares.forEach((sq) => {
    sq.classList.remove("valid-move", "valid-capture");
  });
}

export function addToMoveTable(SAN) {
  const moveEl = document.createElement("div");
  moveEl.className = "move";
  moveEl.textContent = SAN;

  // Content of move number element is handled in CSS
  const numEl = document.createElement("span");
  numEl.classList.add("move-number");
  moveEl.appendChild(numEl);

  moveList.appendChild(moveEl);
}

export function setMoveTable(sanHistory) {
  const html = new Array(sanHistory.length);
  for (let i = 0; i < sanHistory.length; i++) {
    html[i] = `<div class='move'>${sanHistory[i]}<span class='move-number'></span></div>`;
  }

  moveList.innerHTML = html.join(" ");
}

export function showEndDialog(title, reason) {
  document.getElementById("game-over-title").textContent = title;
  document.getElementById("game-over-reason").textContent = reason;
  gameOverDialog.showModal();
}

export function displayEndOfGameConditions(state) {
  document.querySelectorAll(".square.in-check").forEach((sq) => {
    sq.classList.remove("in-check");
  });

  const kingPos = findKing(state.chessboardState, state.currentTurn);
  const attackerColor = state.currentTurn === "w" ? "b" : "w";

  if (kingPos && isSquareAttacked(state.chessboardState, kingPos.row, kingPos.col, attackerColor)) {
    const kingSquare = document.querySelector(`[data-row="${kingPos.row}"][data-col="${kingPos.col}"]`);
    if (kingSquare) {
      kingSquare.classList.add("in-check");
    }
  }

  if (isCheckmate(state, state.currentTurn)) {
    showEndDialog("Checkmate!", `${attackerColor === "w" ? "White" : "Black"} wins!`);

    state.whiteInfoBar.classList.remove("active");
    state.blackInfoBar.classList.remove("active");

    state.turnIndicator.textContent = "Checkmate!";

    state.result = attackerColor === "w" ? "1-0" : "0-1";
    state.pgn = buildPGN(state);

    return true;
  }

  if (isStalemate(state)) {
    showEndDialog("Stalemate!", "It's a tie!");

    state.whiteInfoBar.classList.remove("active");
    state.blackInfoBar.classList.remove("active");

    state.turnIndicator.textContent = "Stalemate!";

    state.result = "1/2-1/2";
    state.pgn = buildPGN(state);

    return true;
  }

  if (isThreefoldRepetition(state)) {
    showEndDialog(
      "Threefold Repetition!",
      "The same position has occurred three times throughout entire the game! It is a tie!",
    );

    state.whiteInfoBar.classList.remove("active");
    state.blackInfoBar.classList.remove("active");

    state.turnIndicator.textContent = "Threefold Repetition!";

    state.result = "1/2-1/2";
    state.pgn = buildPGN(state);

    return true;
  }

  return false;
}
