const playOtbButton = document.getElementById("play-otb");
const playBotButton = document.getElementById("play-bot");
const roomButton = document.getElementById("room-button");

playOtbButton.addEventListener("click", () => {
  window.location.href = "/play/local.html";
});

playBotButton.addEventListener("click", () => {
  window.location.href = "/play/bot.html";
});

roomButton.addEventListener("click", () => {
  window.location.href = "/rooms.html";
});
