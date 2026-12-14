const playOtbButton = document.getElementById("play-otb");
const playBotButton = document.getElementById("play-bot");

playOtbButton.addEventListener("click", () => {
  window.location.href = "/play/local.html";
});

playBotButton.addEventListener("click", () => {
  window.location.href = "/play/bot.html";
});
