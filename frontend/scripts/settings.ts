const maiaEloSlider = document.getElementById("maia-elo-slider") as HTMLInputElement;
const maiaTemperatureSlider = document.getElementById("maia-temperature-slider") as HTMLInputElement;
const maiaTopPSlider = document.getElementById("maia-topP-slider") as HTMLInputElement;
const maiaEloOut = document.getElementById("maia-elo-out");
const maiaTemperatureOut = document.getElementById("maia-temperature-out");
const maiaTopPOut = document.getElementById("maia-topP-out");
const useServerCheckbox = document.getElementById("use-server-checkbox") as HTMLInputElement;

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
  maiaEloOut.textContent = String(elo);
  localStorage.setItem("maia3-elo", String(elo));
});

maiaTemperatureSlider.addEventListener("input", () => {
  const temperature = Number(maiaTemperatureSlider.value);
  maiaTemperatureOut.textContent = String(temperature.toFixed(1));
  localStorage.setItem("maia3-temperature", String(temperature));
});

maiaTopPSlider.addEventListener("input", () => {
  const topP = Number(maiaTopPSlider.value);
  maiaTopPOut.textContent = String(topP.toFixed(1));
  localStorage.setItem("maia3-top-p", String(topP));
});

useServerCheckbox.addEventListener("change", (e) => {
  const checkbox = e.target as HTMLInputElement;
  localStorage.setItem("use-server", String(checkbox.checked));
});
