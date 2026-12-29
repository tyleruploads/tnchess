export type PieceType = "P" | "N" | "B" | "R" | "Q";

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface GameState {
  chessboardState: string[][];
  chessboardDiv: HTMLElement | null;
  white: string;
  black: string;
  playerColor: string;
  currentTurn: "w" | "b";
  fullmoveNum: number;
  halfmoveClock: number;
  castlingRights: CastlingRights;
  enPassantDestination: string;
  enPassantCapture: string;
  posHistory: Map<string, number>;
  fenHistory: string[];
  sanHistory: string[];
  whiteCapturedPieces: PieceType[];
  blackCapturedPieces: PieceType[];
  gameType: string;
  result: "*" | "1-0" | "0-1" | "1/2-1/2";
  pgn: string;
  squares: HTMLElement[] | null;
  selectedSquare: HTMLElement | null;
  whiteInfoBar: Element | null;
  blackInfoBar: Element | null;
  turnIndicator: Element | null;
}

export interface BotGameState extends GameState {
  maiaClient?: unknown;
  maiaBusy?: boolean;
  MAIA_ELO?: number;
  MAIA_TEMPERATURE?: number;
  MAIA_TOP_P?: number;
  useServer?: boolean;
}

export interface RoomGameState extends GameState {
  initialSetup: ((value?: unknown) => void) | null;
  hasJoined: boolean;
}

export function createStartingBoard(): string[][] {
  return [
    ["Rb", "Nb", "Bb", "Qb", "Kb", "Bb", "Nb", "Rb"],
    Array<string>(8).fill("Pb"),
    ...Array.from({ length: 4 }, () => Array<string>(8).fill("")),
    Array<string>(8).fill("Pw"),
    ["Rw", "Nw", "Bw", "Qw", "Kw", "Bw", "Nw", "Rw"],
  ];
}

export function createGameState(overrides: Partial<GameState> = {}): GameState {
  return {
    chessboardState: createStartingBoard(),
    chessboardDiv: document.getElementById("chessboard"),
    white: "Anonymous",
    black: "Anonymous",
    playerColor: "w",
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
    gameType: "Online Room",
    result: "*",
    pgn: "",
    squares: null,
    selectedSquare: null,
    whiteInfoBar: document.querySelector(".player-info.white-player"),
    blackInfoBar: document.querySelector(".player-info.black-player"),
    turnIndicator: document.querySelector("#turn-indicator > span"),
    ...overrides,
  };
}

export function createBotGameState(overrides: Partial<BotGameState> = {}): BotGameState {
  return {
    ...createGameState({
      ...(overrides as Partial<GameState>),
    }),
    gameType: "AI",
    maiaClient: null,
    maiaBusy: false,
    MAIA_ELO: 1000,
    MAIA_TEMPERATURE: 1.0,
    MAIA_TOP_P: 0.9,
    useServer: false,
    ...overrides,
  };
}

export function createRoomGameState(overrides: Partial<RoomGameState> = {}): RoomGameState {
  return {
    ...createGameState({
      ...(overrides as Partial<GameState>),
    }),
    gameType: "Online Room",
    initialSetup: null,
    hasJoined: false,
    ...overrides,
  };
}
