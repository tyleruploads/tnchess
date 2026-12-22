import { getSafeElementById } from './dom';

const playOtbButton = getSafeElementById<HTMLButtonElement>("play-otb");
const playBotButton = getSafeElementById<HTMLButtonElement>("play-bot");
const roomButton = getSafeElementById<HTMLButtonElement>("room-button");

playOtbButton.addEventListener("click", () => {
  window.location.href = "/play/local.html";
});

playBotButton.addEventListener("click", () => {
  window.location.href = "/play/bot.html";
});

roomButton.addEventListener("click", () => {
  window.location.href = "/rooms.html";
});
