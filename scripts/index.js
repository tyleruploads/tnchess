const chessboardDiv = document.getElementById("chessboard");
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

const viewFENButton = document.querySelector("#FEN-button");
const FENDialog = document.querySelector("#fen-dialog");
const FENSpan = document.querySelector("#fen-text");

const whiteInfoBar = document.querySelector(".player-info.white-player");
const blackInfoBar = document.querySelector(".player-info.black-player");

const whiteNetMaterialEl = document.querySelector(".player-info.white-player .net-material");
const blackNetMaterialEl = document.querySelector(".player-info.black-player .net-material");

const whiteCapturedPiecesDiv = document.querySelector(".player-info.white-player .info-pieces-container");
const blackCapturedPiecesDiv = document.querySelector(".player-info.black-player .info-pieces-container");

let MAIA_ELO = 1000;
let MAIA_TEMPERATURE = 1.0;
let MAIA_TOP_P = 0.9;

let maiaClient = null;
let maiaBusy = false;

let gameType = "OTB";

let squares = null;
let selectedSquare = null;

let chessboardState = null;
const posHistory = new Map();

let whiteCapturedPieces = [];
let blackCapturedPieces = [];

let currentTurn = "w";

let fullmoveNum = 1;
let halfmoveClock = 0;

let enPassantDestination = "";
let enPassantCapture = "";

document.addEventListener("DOMContentLoaded", startGame);

newGameButton.addEventListener("click", startGame);

const PIECE_SYMBOLS = {
  K: "\u265A\uFE0E",
  Q: "\u265B\uFE0E",
  R: "\u265C\uFE0E",
  B: "\u265D\uFE0E",
  N: "\u265E\uFE0E",
  P: "\u265F\uFE0E",
};

const PIECE_VALUES = {
  P: 1,
  N: 3,
  B: 3,
  R: 5,
  Q: 9,
};

let castlingRights = {
  wK: true,
  wQ: true,
  bK: true,
  bQ: true,
};

viewFENButton.addEventListener("click", () => {
  FENSpan.textContent = getFEN();
  FENDialog.showModal();
});

gameTypeButton.addEventListener("click", () => {
  gameType = gameType === "OTB" ? "AI" : "OTB";
  gameTypeButton.textContent = gameType === "OTB" ? "Play AI" : "Play OTB";
  startGame();
});

maiaEloSlider.addEventListener("input", () => {
  MAIA_ELO = Number(maiaEloSlider.value);
  maiaEloOut.textContent = MAIA_ELO;
  localStorage.setItem("maia3-elo", MAIA_ELO);
});

maiaTemperatureSlider.addEventListener("input", () => {
  MAIA_TEMPERATURE = Number(maiaTemperatureSlider.value);
  maiaTemperatureOut.textContent = MAIA_TEMPERATURE.toFixed(1);
  localStorage.setItem("maia3-temperature", MAIA_TEMPERATURE);
});

maiaTopPSlider.addEventListener("input", () => {
  MAIA_TOP_P = Number(maiaTopPSlider.value);
  maiaTopPOut.textContent = MAIA_TOP_P.toFixed(1);
  localStorage.setItem("maia3-top-p", MAIA_TOP_P);
});

document.addEventListener("DOMContentLoaded", setSettings);

function setSettings() {
  MAIA_ELO = localStorage.getItem("maia3-elo") ?? maiaEloSlider.defaultValue;
  MAIA_TEMPERATURE = localStorage.getItem("maia3-temperature") ?? maiaTemperatureSlider.defaultValue;
  MAIA_TOP_P = localStorage.getItem("maia3-top-p") ?? maiaTopPSlider.defaultValue;

  maiaEloSlider.value = MAIA_ELO;
  maiaTemperatureSlider.value = MAIA_TEMPERATURE;
  maiaTopPSlider.value = MAIA_TOP_P;

  maiaEloOut.textContent = MAIA_ELO;
  maiaTemperatureOut.textContent = MAIA_TEMPERATURE;
  maiaTopPOut.textContent = MAIA_TOP_P;
}

function posString() {
  const boardStr = chessboardState.map((row) => row.map((cell) => cell || ".").join("")).join("/");
  const castlingRightsStr = Object.values(castlingRights).map(Number).join("");
  return `${boardStr} ${currentTurn} ${castlingRightsStr}`;
}

function initHistory() {
  posHistory.clear();
  const startStr = posString();
  posHistory.set(startStr, 1);
}

function startGame() {
  chessboardState = [
    ["Rb", "Nb", "Bb", "Qb", "Kb", "Bb", "Nb", "Rb"],
    Array(8).fill("Pb"),
    ...Array.from({ length: 4 }, () => Array(8).fill("")),
    Array(8).fill("Pw"),
    ["Rw", "Nw", "Bw", "Qw", "Kw", "Bw", "Nw", "Rw"],
  ];
  castlingRights = {
    wK: true,
    wQ: true,
    bK: true,
    bQ: true,
  };

  fullmoveNum = 1;
  halfmoveClock = 0;

  enPassantDestination = "";
  enPassantCapture = "";

  selectedSquare = null;

  initHistory();
  moveList.innerHTML = "";
  currentTurn = "w";
  whiteCapturedPieces = [];
  blackCapturedPieces = [];

  drawBoard();
  drawPieces();
  drawMaterial();

  whiteInfoBar.classList.add("active");
  blackInfoBar.classList.remove("active");

  turnIndicator.textContent = "White to Move";

  squares = document.querySelectorAll(".square");
}

function getNotation(row, col) {
  const files = "abcdefgh";
  return `${files[col]}${8 - row}`;
}

function getPieceSymbol(pieceCode) {
  const pieceType = pieceCode.charAt(0);

  if (pieceType === "") {
    return "\u00A0";
  }

  return PIECE_SYMBOLS[pieceType];
}

function getPieceColorClass(pieceCode) {
  const pieceColor = pieceCode.charAt(1);

  if (pieceColor === "") {
    return "";
  }

  return pieceColor === "w" ? "light-piece" : "dark-piece";
}

function drawBoard() {
  chessboardDiv.replaceChildren();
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
      if (gameType === "AI" && (currentTurn === "b" || maiaBusy)) return;

      const piece = square.querySelector(".piece");

      if (!selectedSquare && !piece) return;

      if (square === selectedSquare) {
        clearHighlights();
        selectedSquare = null;
        return;
      }

      if (selectedSquare) {
        const fromRow = selectedSquare.getAttribute("data-row");
        const fromCol = selectedSquare.getAttribute("data-col");
        const pieceCode = chessboardState[fromRow][fromCol];

        if (pieceCode.charAt(1) !== currentTurn) return;

        if (validateMove(selectedSquare, square)) {
          movePiece(selectedSquare, square);
          clearHighlights();
          selectedSquare = null;
          return;
        }

        if (piece) {
          const toRow = square.getAttribute("data-row");
          const toCol = square.getAttribute("data-col");
          const toPieceCode = chessboardState[toRow][toCol];

          if (toPieceCode.charAt(1) === currentTurn) {
            clearHighlights();
            selectedSquare = square;
            piece.classList.add("selected");
          }
        }
        return;
      }

      const clickedRow = square.getAttribute("data-row");
      const clickedCol = square.getAttribute("data-col");
      const pieceCode = chessboardState[clickedRow][clickedCol];

      if (pieceCode.charAt(1) !== currentTurn) return;

      clearHighlights();
      selectedSquare = square;
      piece.classList.add("selected");
    });

    chessboardDiv.appendChild(square);
  }
}

function drawPieces() {
  for (const square of chessboardDiv.children) {
    const row = square.getAttribute("data-row");
    const col = square.getAttribute("data-col");
    const pieceCode = chessboardState[row][col];
    const pieceSymbol = getPieceSymbol(pieceCode);
    const pieceColorClass = getPieceColorClass(pieceCode);

    if (pieceCode === "") {
      square.replaceChildren();
      continue;
    }

    const pieceElement = document.createElement("span");

    pieceElement.classList.add("piece", pieceColorClass);
    pieceElement.textContent = pieceSymbol;

    square.replaceChildren(pieceElement);
  }
}

function getTotalPoints(color) {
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

function drawMaterial() {
  const groups = [
    {
      type: "dark-piece",
      color: "w",
      pieces: whiteCapturedPieces,
      container: whiteCapturedPiecesDiv,
    },
    {
      type: "light-piece",
      color: "b",
      pieces: blackCapturedPieces,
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

    points[pointsTarget] = getTotalPoints(color);

    for (const pieceType of pieces) {
      const pieceEl = document.createElement("span");

      pieceEl.classList.add("captured-piece", type);
      pieceEl.textContent = PIECE_SYMBOLS[pieceType];

      container.appendChild(pieceEl);
    }
  }

  const formatter = new Intl.NumberFormat("en-US", {
    signDisplay: "exceptZero",
    useGrouping: false,
  });

  whiteNetMaterialEl.textContent = formatter.format(points.white - points.black);
  blackNetMaterialEl.textContent = formatter.format(points.black - points.white);
}

function clearHighlights() {
  squares.forEach((sq) => {
    const piece = sq.querySelector(".piece");
    if (piece) piece.classList.remove("selected");
  });
}

function getFEN() {
  let FEN = "";

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const pieceCode = chessboardState[r][c];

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

  FEN += ` ${currentTurn}`;

  const castlingString =
    (castlingRights.wK ? "K" : "") +
      (castlingRights.wQ ? "Q" : "") +
      (castlingRights.bK ? "k" : "") +
      (castlingRights.bQ ? "q" : "") || "-";

  FEN += ` ${castlingString}`;

  FEN += enPassantDestination
    ? ` ${getNotation(enPassantDestination.charAt(0), enPassantDestination.charAt(1))}`
    : " -";

  FEN += ` ${halfmoveClock}`;

  FEN += ` ${parseInt(fullmoveNum, 10)}`;

  return FEN;
}

function findKing(color) {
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

function isBlocked(fromRow, fromCol, toRow, toCol) {
  const rowStep = Math.sign(toRow - fromRow);
  const colStep = Math.sign(toCol - fromCol);
  const steps = Math.max(Math.abs(toRow - fromRow), Math.abs(toCol - fromCol));

  return Array.from(
    { length: steps - 1 },
    (_, i) => chessboardState[fromRow + (i + 1) * rowStep][fromCol + (i + 1) * colStep],
  ).some(Boolean);
}

function isSquareAttacked(row, col, enemyColor) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const pieceCode = chessboardState[r][c];
      if (pieceCode !== "" && pieceCode.endsWith(enemyColor)) {
        if (canPieceAttack(r, c, row, col)) {
          return true;
        }
      }
    }
  }

  return false;
}

function isCheck(defenderColor) {
  const kingPos = findKing(defenderColor);

  if (!kingPos) return false;

  const enemyColor = defenderColor === "w" ? "b" : "w";
  return isSquareAttacked(kingPos.row, kingPos.col, enemyColor);
}

function isCheckmate(defenderColor) {
  const kingPos = findKing(defenderColor);
  const enemyColor = defenderColor === "w" ? "b" : "w";

  if (!kingPos) return false;

  if (!isSquareAttacked(kingPos.row, kingPos.col, enemyColor)) return false;

  for (let pieceR = 0; pieceR < 8; pieceR++) {
    for (let pieceC = 0; pieceC < 8; pieceC++) {
      const piece = chessboardState[pieceR][pieceC];
      if (!piece || piece[1] !== defenderColor) continue;
      const fromSquare = document.querySelector(`[data-row="${pieceR}"][data-col="${pieceC}"]`);

      for (let targetR = 0; targetR < 8; targetR++) {
        for (let targetC = 0; targetC < 8; targetC++) {
          const toSquare = document.querySelector(`[data-row="${targetR}"][data-col="${targetC}"]`);
          if (validateMove(fromSquare, toSquare)) return false;
        }
      }
    }
  }

  return true;
}

function isStalemate() {
  if (isCheck(currentTurn)) return false;

  for (let pieceR = 0; pieceR < 8; pieceR++) {
    for (let pieceC = 0; pieceC < 8; pieceC++) {
      const piece = chessboardState[pieceR][pieceC];
      if (!piece || piece[1] !== currentTurn) continue;
      const fromSquare = document.querySelector(`[data-row="${pieceR}"][data-col="${pieceC}"]`);

      for (let targetR = 0; targetR < 8; targetR++) {
        for (let targetC = 0; targetC < 8; targetC++) {
          const toSquare = document.querySelector(`[data-row="${targetR}"][data-col="${targetC}"]`);
          if (validateMove(fromSquare, toSquare)) return false;
        }
      }
    }
  }

  return true;
}

function canPieceAttack(fromRow, fromCol, toRow, toCol) {
  const rowDiff = toRow - fromRow;
  const colDiff = toCol - fromCol;

  if (rowDiff === 0 && colDiff === 0) return false;

  const fromPiece = chessboardState[fromRow][fromCol];

  const pieceType = fromPiece.charAt(0);

  switch (pieceType) {
    case "R":
      return (rowDiff === 0 || colDiff === 0) && !isBlocked(fromRow, fromCol, toRow, toCol);
    case "B":
      return Math.abs(rowDiff) === Math.abs(colDiff) && !isBlocked(fromRow, fromCol, toRow, toCol);
    case "N":
      return (
        (Math.abs(rowDiff) === 2 && Math.abs(colDiff) === 1) || (Math.abs(rowDiff) === 1 && Math.abs(colDiff) === 2)
      );
    case "Q":
      return (
        (rowDiff === 0 || colDiff === 0 || Math.abs(rowDiff) === Math.abs(colDiff)) &&
        !isBlocked(fromRow, fromCol, toRow, toCol)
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

function validateMove(fromSquare, toSquare) {
  const fromRow = parseInt(fromSquare.getAttribute("data-row"), 10);
  const fromCol = parseInt(fromSquare.getAttribute("data-col"), 10);
  const toRow = parseInt(toSquare.getAttribute("data-row"), 10);
  const toCol = parseInt(toSquare.getAttribute("data-col"), 10);

  if (fromRow === toRow && fromCol === toCol) return false;

  const fromPiece = chessboardState[fromRow][fromCol];
  const toPiece = chessboardState[toRow][toCol];

  const pieceType = fromPiece.charAt(0);
  const fromColor = fromPiece.charAt(1);

  if (fromColor !== currentTurn) return false;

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
        (rDiff === dir * 2 && fromRow === (dir === -1 ? 6 : 1) && !isBlocked(fromRow, fromCol, toRow, toCol)));
    const isDiagonal = cDiff === 1 && rDiff === dir && toPiece !== "";

    const isEnPassant = enPassantDestination === `${toRow}${toCol}`;

    moveLooksValid = (isForward && toPiece === "") || isDiagonal || isEnPassant;
  } else if (pieceType === "K") {
    moveLooksValid =
      canPieceAttack(fromRow, fromCol, toRow, toCol) || isValidCastle(fromRow, fromCol, toRow, toCol, fromColor);
  } else {
    moveLooksValid = canPieceAttack(fromRow, fromCol, toRow, toCol);
  }

  if (!moveLooksValid) return false;

  const originalFromPiece = chessboardState[fromRow][fromCol];
  const originalToPiece = chessboardState[toRow][toCol];

  chessboardState[toRow][toCol] = originalFromPiece;
  chessboardState[fromRow][fromCol] = "";

  let isInCheck;

  try {
    isInCheck = isCheck(fromColor);
  } finally {
    chessboardState[fromRow][fromCol] = originalFromPiece;
    chessboardState[toRow][toCol] = originalToPiece;
  }

  return !isInCheck;
}

function isValidCastle(fromRow, fromCol, toRow, toCol, color) {
  const homeRow = color === "w" ? 7 : 0;
  if (fromRow !== homeRow || fromCol !== 4) return false;

  const rDiff = toRow - fromRow;
  const cDiff = Math.abs(toCol - fromCol);

  if (rDiff !== 0 || cDiff !== 2) return false;

  const isKingside = toCol > fromCol;

  const side = isKingside ? "K" : "Q";
  const hasRights = castlingRights[color + side];

  if (!hasRights) return false;

  const rookCol = isKingside ? 7 : 0;
  const stepDir = isKingside ? 1 : -1;

  const expectedRook = `R${color}`;
  if (chessboardState[fromRow][rookCol] !== expectedRook) return false;

  if (isBlocked(fromRow, fromCol, fromRow, rookCol)) return false;

  const enemyColor = color === "w" ? "b" : "w";

  return (
    !isSquareAttacked(fromRow, fromCol, enemyColor) &&
    !isSquareAttacked(fromRow, fromCol + stepDir, enemyColor) &&
    !isSquareAttacked(fromRow, toCol, enemyColor)
  );
}

function applyCastle(fromRow, fromCol, toRow, toCol) {
  const isKingside = toCol > fromCol;
  const rookCol = isKingside ? 7 : 0;
  const stepDir = isKingside ? 1 : -1;

  // Moves king
  chessboardState[toRow][toCol] = chessboardState[fromRow][fromCol];
  chessboardState[fromRow][fromCol] = "";

  // Moves rook
  chessboardState[toRow][toCol - stepDir] = chessboardState[fromRow][rookCol];
  chessboardState[fromRow][rookCol] = "";
}

function updateCastlingRights(from, to) {
  if (from === "e1" || to === "e1") {
    castlingRights.wK = false;
    castlingRights.wQ = false;
  }
  if (from === "h1" || to === "h1") castlingRights.wK = false;
  if (from === "a1" || to === "a1") castlingRights.wQ = false;

  if (from === "e8" || to === "e8") {
    castlingRights.bK = false;
    castlingRights.bQ = false;
  }
  if (from === "h8" || to === "h8") castlingRights.bK = false;
  if (from === "a8" || to === "a8") castlingRights.bQ = false;
}

function getPromotionChoice() {
  const dialog = document.getElementById("pawn-promotion-dialog");
  dialog.showModal();

  return new Promise((resolve) => {
    const buttons = dialog.querySelectorAll("button");

    const onCancel = (event) => {
      event.preventDefault();
    };

    const onButtonClick = (event) => {
      const piece = event.currentTarget.getAttribute("data-piece");

      buttons.forEach((btn) => {
        btn.removeEventListener("click", onButtonClick);
        btn.querySelector("span").className = "";
      });
      dialog.close();

      resolve(piece);
    };

    dialog.addEventListener("cancel", onCancel);
    buttons.forEach((btn) => {
      btn.addEventListener("click", onButtonClick);

      const span = btn.querySelector("span");
      span.className = "";

      const colorClass = currentTurn === "w" ? "light-piece" : "dark-piece";
      span.classList.add("promotion-piece-option", colorClass);
    });
  });
}

async function movePiece(fromSquare, toSquare, aiPromotion = null) {
  const fromRow = parseInt(fromSquare.getAttribute("data-row"), 10);
  const fromCol = parseInt(fromSquare.getAttribute("data-col"), 10);
  const toRow = parseInt(toSquare.getAttribute("data-row"), 10);
  const toCol = parseInt(toSquare.getAttribute("data-col"), 10);

  const fromPieceCode = chessboardState[fromRow][fromCol];
  const fromPieceType = chessboardState[fromRow][fromCol].charAt(0);
  const fromPieceColor = chessboardState[fromRow][fromCol].charAt(1);
  const toPieceCode = chessboardState[toRow][toCol];

  const fromSquareNotation = getNotation(fromRow, fromCol);
  const toSquareNotation = getNotation(toRow, toCol);

  if (isValidCastle(fromRow, fromCol, toRow, toCol, fromPieceColor)) {
    applyCastle(fromRow, fromCol, toRow, toCol);
    enPassantCapture = "";
    enPassantDestination = "";
  } else if (fromPieceType === "P" && (fromPieceColor === "w" ? toRow === 0 : toRow === 7)) {
    const promotionChoice = aiPromotion || (await getPromotionChoice());
    const promotionPieceCode = `${promotionChoice}${fromPieceColor}`;

    if (toPieceCode) {
      const toPieceType = toPieceCode.charAt(0);
      const toPieceColor = toPieceCode.charAt(1);

      const capturedPieces = toPieceColor === "w" ? blackCapturedPieces : whiteCapturedPieces;

      capturedPieces.push(toPieceType);
    }

    chessboardState[toRow][toCol] = promotionPieceCode;
    chessboardState[fromRow][fromCol] = "";

    enPassantCapture = "";
    enPassantDestination = "";
  } else if (fromPieceType === "P" && Math.abs(toRow - fromRow) === 2) {
    const rStep = currentTurn === "w" ? -1 : 1;
    enPassantDestination = `${toRow - rStep}${toCol}`;
    enPassantCapture = `${toRow}${toCol}`;

    chessboardState[toRow][toCol] = chessboardState[fromRow][fromCol];
    chessboardState[fromRow][fromCol] = "";
  } else if (fromPieceType === "P" && `${toRow}${toCol}` === enPassantDestination) {
    const capturedPieces = currentTurn === "w" ? blackCapturedPieces : whiteCapturedPieces;

    capturedPieces.push("P");

    chessboardState[toRow][toCol] = chessboardState[fromRow][fromCol];
    chessboardState[fromRow][fromCol] = "";
    chessboardState[enPassantCapture.charAt(0)][enPassantCapture.charAt(1)] = "";

    enPassantCapture = "";
    enPassantDestination = "";
  } else {
    if (toPieceCode) {
      const toPieceType = toPieceCode.charAt(0);
      const toPieceColor = toPieceCode.charAt(1);

      const capturedPieces = toPieceColor === "w" ? blackCapturedPieces : whiteCapturedPieces;

      capturedPieces.push(toPieceType);
    }

    chessboardState[toRow][toCol] = chessboardState[fromRow][fromCol];
    chessboardState[fromRow][fromCol] = "";

    enPassantCapture = "";
    enPassantDestination = "";
  }

  updateCastlingRights(fromSquareNotation, toSquareNotation);

  drawPieces();
  drawMaterial();

  if (currentTurn === "b") {
    fullmoveNum++;
  }

  currentTurn = currentTurn === "w" ? "b" : "w";

  const isCapture = Boolean(toPieceCode && toPieceCode[1] !== fromPieceCode[1]);

  const SAN = toSAN(fromSquare, fromPieceCode, toSquare, isCapture);
  const threefoldRepetition = recordMoveAndHandleReps(SAN);

  if (toPieceCode || fromPieceType === "P") {
    halfmoveClock = 0;
  } else {
    halfmoveClock++;
  }

  document.querySelectorAll(".square.in-check").forEach((sq) => {
    sq.classList.remove("in-check");
  });

  const kingPos = findKing(currentTurn);
  const attackerColor = currentTurn === "w" ? "b" : "w";

  if (kingPos && isSquareAttacked(kingPos.row, kingPos.col, attackerColor)) {
    const kingSquare = document.querySelector(`[data-row="${kingPos.row}"][data-col="${kingPos.col}"]`);
    if (kingSquare) {
      kingSquare.classList.add("in-check");
    }
  }

  if (isCheckmate(currentTurn)) {
    showEndDialog("Checkmate!", `${attackerColor === "w" ? "White" : "Black"} wins!`);

    whiteInfoBar.classList.remove("active");
    blackInfoBar.classList.remove("active");

    turnIndicator.textContent = "Checkmate!";

    return;
  }

  if (isStalemate(currentTurn)) {
    showEndDialog("Stalemate!", "It's a tie!");

    whiteInfoBar.classList.remove("active");
    blackInfoBar.classList.remove("active");

    turnIndicator.textContent = "Stalemate!";

    return;
  }

  if (threefoldRepetition) {
    showEndDialog(
      "Threefold Repetition!",
      "The same position has occurred three times throughout entire the game! It is a tie!",
    );

    whiteInfoBar.classList.remove("active");
    blackInfoBar.classList.remove("active");

    turnIndicator.textContent = "Threefold Repetition!";

    return;
  }

  const indicatorText = currentTurn === "w" ? "White to Move" : "Black to Move";

  whiteInfoBar.classList.toggle("active", currentTurn === "w");
  blackInfoBar.classList.toggle("active", currentTurn === "b");

  turnIndicator.textContent = indicatorText;

  if (gameType === "AI" && currentTurn === "b") {
    await makeMaiaMove(MAIA_ELO);
  }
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

function findRandomLegalMove() {
  const legalMoves = [];

  for (const fromSquare of squares) {
    const r = Number(fromSquare.getAttribute("data-row"));
    const c = Number(fromSquare.getAttribute("data-col"));
    const pieceCode = chessboardState[r][c];
    if (!pieceCode || pieceCode[1] !== currentTurn) continue;

    for (const toSquare of squares) {
      if (fromSquare !== toSquare && validateMove(fromSquare, toSquare)) {
        legalMoves.push({ fromSquare, toSquare });
      }
    }
  }

  if (!legalMoves.length) return null;
  return legalMoves[Math.floor(Math.random() * legalMoves.length)];
}

async function getMaiaClient() {
  if (window.maia3LoadError) {
    throw window.maia3LoadError;
  }

  if (!window.Maia3) {
    await new Promise((resolve, reject) => {
      window.addEventListener("maia3-ready", resolve, { once: true });
      window.addEventListener("maia3-error", () => reject(new Error("Failed to load Maia3 module")), { once: true });
    });
  }

  if (!maiaClient) {
    maiaClient = new window.Maia3({ variant: "5m" });
    await maiaClient.load();
  }

  return maiaClient;
}

async function makeMaiaMove(elo = MAIA_ELO) {
  if (maiaBusy) {
    return;
  }

  clearHighlights();
  selectedSquare = null;

  maiaBusy = true;
  try {
    const maia = await getMaiaClient();
    const prediction = await maia.predict({
      fen: getFEN(),
      selfElo: Math.trunc(Number(elo)),
      temperature: MAIA_TEMPERATURE,
      topP: MAIA_TOP_P,
    });

    const parsed = uciToMove(prediction?.bestMove);
    let fromSquare = null;
    let toSquare = null;

    if (parsed) {
      fromSquare = document.querySelector(`[data-row="${parsed.fromRow}"][data-col="${parsed.fromCol}"]`);
      toSquare = document.querySelector(`[data-row="${parsed.toRow}"][data-col="${parsed.toCol}"]`);

      if (!fromSquare || !toSquare || !validateMove(fromSquare, toSquare)) {
        fromSquare = null;
        toSquare = null;
      }
    }

    if (!fromSquare || !toSquare) {
      console.warn("Maia3 move generation failed. Fallbacking to random legal move.");
      const fallback = findRandomLegalMove();
      if (!fallback) return;
      fromSquare = fallback.fromSquare;
      toSquare = fallback.toSquare;
    }

    const fromRow = Number(fromSquare.getAttribute("data-row"));
    const fromCol = Number(fromSquare.getAttribute("data-col"));
    const toRow = Number(toSquare.getAttribute("data-row"));
    const isPawnPromotion =
      chessboardState[fromRow][fromCol].charAt(0) === "P" && (currentTurn === "w" ? toRow === 0 : toRow === 7);
    const promotionChoice = isPawnPromotion ? parsed?.promotion || "Q" : null;
    await movePiece(fromSquare, toSquare, promotionChoice);
  } catch (err) {
    console.warn("Maia3 move generation failed. Fallbacking to random legal move. The error is: ", err);
    const fallback = findRandomLegalMove();
    if (!fallback) return;
    clearHighlights();
    selectedSquare = null;
    await movePiece(fallback.fromSquare, fallback.toSquare, "Q");
  } finally {
    maiaBusy = false;
  }
}

function recordMoveAndHandleReps(SAN) {
  addToMoveTable(SAN);

  const currentPosStr = posString();
  const count = (posHistory.get(currentPosStr) || 0) + 1;

  posHistory.set(currentPosStr, count);

  return count >= 3;
}

function addToMoveTable(SAN) {
  const moveEl = document.createElement("div");
  moveEl.className = "move";
  moveEl.textContent = SAN;

  // Content of move number element is handled in CSS
  const numEl = document.createElement("span");
  numEl.classList.add("move-number");
  moveEl.appendChild(numEl);

  moveList.appendChild(moveEl);
}

function toSAN(fromSquare, fromPieceCode, toSquare, isCapture) {
  const fromSquareCode = fromSquare.getAttribute("data-notation");
  const toSquareCode = toSquare.getAttribute("data-notation");

  const pieceType = fromPieceCode[0];
  const prefix = pieceType === "P" ? (isCapture && fromSquareCode[0]) || "" : pieceType;
  const captureSign = isCapture ? "x" : "";
  const suffix = (isCheckmate(currentTurn) && "#") || (isCheck(currentTurn) && "+") || "";
  return prefix + captureSign + toSquareCode + suffix;
}

function showEndDialog(title, reason) {
  document.getElementById("game-over-title").textContent = title;
  document.getElementById("game-over-reason").textContent = reason;
  document.getElementById("game-over-dialog").showModal();
}
