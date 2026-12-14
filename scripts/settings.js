const maiaEloSlider = document.getElementById("maia-elo-slider");
const maiaTemperatureSlider = document.getElementById("maia-temperature-slider");
const maiaTopPSlider = document.getElementById("maia-topP-slider");
const maiaEloOut = document.getElementById("maia-elo-out");
const maiaTemperatureOut = document.getElementById("maia-temperature-out");
const maiaTopPOut = document.getElementById("maia-topP-out");
const useServerCheckbox = document.getElementById("use-server-checkbox");

function setSettings() {
  const elo = localStorage.getItem("maia3-elo") ?? maiaEloSlider.defaultValue;
  const temperature = localStorage.getItem("maia3-temperature") ?? maiaTemperatureSlider.defaultValue;
  const topP = localStorage.getItem("maia3-top-p") ?? maiaTopPSlider.defaultValue;
  const useServer = localStorage.getItem("use-server") === "true";

  maiaEloSlider.value = elo;
  maiaTemperatureSlider.value = temperature;
  maiaTopPSlider.value = topP;
  useServerCheckbox.checked = useServer;

  maiaEloOut.textContent = elo;
  maiaTemperatureOut.textContent = temperature;
  maiaTopPOut.textContent = topP;
}

document.addEventListener("DOMContentLoaded", setSettings);
window.addEventListener("storage", setSettings);

maiaEloSlider.addEventListener("input", () => {
  const elo = Number(maiaEloSlider.value);
  maiaEloOut.textContent = elo;
  localStorage.setItem("maia3-elo", elo);
});

maiaTemperatureSlider.addEventListener("input", () => {
  const temperature = Number(maiaTemperatureSlider.value);
  maiaTemperatureOut.textContent = temperature.toFixed(1);
  localStorage.setItem("maia3-temperature", temperature);
});

maiaTopPSlider.addEventListener("input", () => {
  const topP = Number(maiaTopPSlider.value);
  maiaTopPOut.textContent = topP.toFixed(1);
  localStorage.setItem("maia3-top-p", topP);
});

useServerCheckbox.addEventListener("change", (e) => {
  localStorage.setItem("use-server", e.target.checked);
});
