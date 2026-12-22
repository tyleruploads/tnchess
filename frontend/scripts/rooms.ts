import { getSafeElementById } from "./dom";

const form = getSafeElementById<HTMLFormElement>("game-form");
const roomsDiv = getSafeElementById("rooms-div");

const serverAddress = "https://api.tnchess.dino.icu";

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const data = Object.fromEntries(new FormData(form));
  const roomName = String(data.roomName ?? "").trim();

  const response = await fetch(`${serverAddress}/games/make`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gameId: roomName }),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.error || `HTTP Error ${response.status} when making room`);
  }
  const result = await response.json();
  sessionStorage.setItem(
    `room:${result.gameId}`,
    JSON.stringify({
      gameId: result.gameId,
      player: result.player,
      playerToken: result.playerToken,
    }),
  );

  window.location.href = `/play/room.html?gameId=${encodeURIComponent(result.gameId)}`;
});

async function pullRoomsLoop() {
  try {
    if (!document.hidden) await pullRooms();
  } catch (err) {
    console.error("Room pulling failed:", err);
  } finally {
    setTimeout(pullRoomsLoop, 5000);
  }
}

async function pullRooms() {
  const response = await fetch(`${serverAddress}/games/list`);
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.error || `HTTP Error ${response.status} when pulling rooms`);
  }

  const result = await response.json();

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

    roomJoinBtn.addEventListener("click", async () => {
      roomJoinBtn.disabled = true;

      try {
        const joinResponse = await fetch(`${serverAddress}/games/${encodeURIComponent(gameId)}/join`, {
          method: "POST",
        });

        const data = await joinResponse.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || `HTTP Error ${response.status} when joining room`);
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

    roomDiv.appendChild(roomNameSpan);
    roomDiv.appendChild(roomJoinBtn);

    roomsDiv.appendChild(roomDiv);
  }
}

document.addEventListener("DOMContentLoaded", pullRoomsLoop);
