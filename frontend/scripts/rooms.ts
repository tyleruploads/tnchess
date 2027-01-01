import { getSafeElementById } from "./dom";
import { safeJson } from "./helpers";

const form = getSafeElementById<HTMLFormElement>("game-form");
const roomsDiv = getSafeElementById("rooms-div");

const serverAddress = "https://api.tnchess.dino.icu";

interface RoomResponse {
  gameId?: string;
  player?: string;
  playerToken?: string;
}

type GameEndReason = "checkmate" | "stalemate" | "threefold repetition" | "insufficient material" | "draw";

interface GameOverData {
  reason: GameEndReason;
  winner: "white" | "black" | null;
}

interface JoinResponse {
  type?: "joined";
  gameId?: string;
  player?: "white" | "black";
  playerToken?: string;
  fen?: string;
  sanHistory?: string[];
  lastFromSquare?: string | null;
  lastToSquare?: string | null;
  turn?: "w" | "b";
  isGameOver?: boolean;
  gameOver?: GameOverData | null;
  error?: string;
}

interface RoomsListResponse {
  gameIds?: string[];
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  void handleSubmit(e);
});

async function handleSubmit(e: SubmitEvent) {
  e.preventDefault();

  const data = Object.fromEntries(new FormData(form));

  if (!data.roomName || typeof data.roomName !== "string") throw new Error("roomName is not in form data");
  const roomName = String(data.roomName ?? "").trim();

  const response = await fetch(`${serverAddress}/games/make`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gameId: roomName }),
  });

  if (!response.ok) {
    const errBody = await safeJson<{ error?: string }>(response, {});
    throw new Error(errBody.error || `HTTP Error ${response.status} when making room`);
  }
  const result = await safeJson<RoomResponse>(response, {});
  sessionStorage.setItem(
    `room:${result.gameId}`,
    JSON.stringify({
      gameId: result.gameId,
      player: result.player,
      playerToken: result.playerToken,
    }),
  );

  if (!result.gameId) throw new Error("Missing gameId in server response");

  window.location.href = `/play/room.html?gameId=${encodeURIComponent(result.gameId)}`;
}

async function pullRoomsLoop(): Promise<void> {
  try {
    if (!document.hidden) await pullRooms();
  } catch (err) {
    console.error("Room pulling failed:", err);
  } finally {
    setTimeout(() => {
      void pullRoomsLoop();
    }, 5000);
  }
}

async function pullRooms() {
  let response: Response;
  try {
    response = await fetch(`${serverAddress}/games/list`);
  } catch (networkErr) {
    const errorP = document.createElement("p");
    errorP.textContent = "Could not reach the server to pull rooms. Check console.";
    roomsDiv.replaceChildren(errorP);

    throw networkErr;

    return;
  }

  if (!response.ok) {
    const errBody = await safeJson<{ error?: string }>(response, {});

    const errorP = document.createElement("p");

    errorP.textContent = `There has been an error when pulling rooms with an HTTP code of ${response.status}`;
    roomsDiv.replaceChildren(errorP);

    throw new Error(errBody.error || `HTTP Error ${response.status} when pulling rooms`);
  }

  const result = await safeJson<RoomsListResponse>(response, {});

  if (!result.gameIds || result.gameIds.length === 0) {
    const p = document.createElement("p");
    p.textContent = "No rooms yet!";
    roomsDiv.replaceChildren(p);
    return;
  }

  roomsDiv.replaceChildren();

  for (const gameId of result.gameIds) {
    const roomDiv = document.createElement("div");
    const roomNameSpan = document.createElement("span");
    const roomJoinBtn = document.createElement("button");

    roomNameSpan.textContent = `Room: ${gameId}`;
    roomJoinBtn.textContent = "Join!";

    roomJoinBtn.addEventListener("click", () => {
      void (async () => {
        roomJoinBtn.disabled = true;

        try {
          const joinResponse = await fetch(`${serverAddress}/games/${encodeURIComponent(gameId)}/join`, {
            method: "POST",
          });

          const data = await safeJson<JoinResponse>(joinResponse, {});
          if (!response.ok) {
            const errorMessage =
              typeof data?.error === "string" ? data.error : `HTTP Error ${response?.status} when joining room`;
            throw new Error(errorMessage);
          }

          if (!data.gameId) {
            throw new Error("Missing gameId for game in games list from server response");
          }

          sessionStorage.setItem(
            `room:${data.gameId}`,
            JSON.stringify({
              gameId: data.gameId,
              player: data.player,
              playerToken: data.playerToken,
            }),
          );

          window.location.href = `/play/room.html?gameId=${encodeURIComponent(data.gameId)}`;
        } catch (err) {
          console.error(err);
          roomJoinBtn.disabled = false;
        }
      });
    });

    roomDiv.appendChild(roomNameSpan);
    roomDiv.appendChild(roomJoinBtn);

    roomsDiv.appendChild(roomDiv);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  void pullRoomsLoop();
});
