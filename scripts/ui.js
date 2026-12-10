import { validateMove, movePiece } from "./chess.js";
import { PIECE_VALUES, getNotation, getPieceHTML, getTotalPoints } from "./utils.js";

const moveList = document.getElementById("moves");

const whiteNetMaterialEl = document.querySelector(".player-info.white-player .net-material");
const blackNetMaterialEl = document.querySelector(".player-info.black-player .net-material");

const whiteCapturedPiecesDiv = document.querySelector(".player-info.white-player .info-pieces-container");
const blackCapturedPiecesDiv = document.querySelector(".player-info.black-player .info-pieces-container");

export function drawBoard(state) {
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
    square.setAttribute("data-row", row);
    square.setAttribute("data-col", col);

    square.addEventListener("click", () => {
      if (state.gameType === "AI" && (state.currentTurn === "b" || state.maiaBusy)) return;

      const piece = square.querySelector(".piece");

      if (!state.selectedSquare && !piece) return;

      if (square === state.selectedSquare) {
        clearHighlightedSquares(state.squares);
        state.selectedSquare = null;
        return;
      }

      if (state.selectedSquare) {
        const fromRow = state.selectedSquare.getAttribute("data-row");
        const fromCol = state.selectedSquare.getAttribute("data-col");
        const pieceCode = state.chessboardState[fromRow][fromCol];

        if (pieceCode.charAt(1) !== state.currentTurn) return;

        if (validateMove(state, state.selectedSquare, square)) {
          movePiece(state, state.selectedSquare, square);
          clearHighlightedSquares(state.squares);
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
            clearHighlightedSquares(state.squares);
            state.selectedSquare = square;
            square.querySelector(".piece").classList.add("selected");
          }
        }
        return;
      }

      const clickedRow = square.getAttribute("data-row");
      const clickedCol = square.getAttribute("data-col");
      const pieceCode = state.chessboardState[clickedRow][clickedCol];

      if (pieceCode.charAt(1) !== state.currentTurn) return;

      clearHighlightedSquares(state.squares);
      state.selectedSquare = square;
      square.classList.add("selected");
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

export function clearHighlightedSquares(squares) {
  squares.forEach((sq) => {
    sq.classList.remove("selected");
  });
}

export function clearHighlightedMoves(squares) {
  squares.forEach((sq) => {
    sq.classList.remove("highlighted");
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

export function showEndDialog(title, reason) {
  document.getElementById("game-over-title").textContent = title;
  document.getElementById("game-over-reason").textContent = reason;
  document.getElementById("game-over-dialog").showModal();
}
