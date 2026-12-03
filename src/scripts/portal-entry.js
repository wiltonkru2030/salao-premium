import {createPlatformAppearance,renderPlatformThemeToggle,togglePlatformTheme} from "../components/platform-appearance.js";

/** Entrega confirmações e recuperações de links antigos ao cliente Auth do painel. */
const url = new URL(window.location.href);
const fragment = new URLSearchParams(url.hash.slice(1));
if (url.searchParams.has("code") || url.searchParams.has("error_code") ||
    fragment.has("access_token") || fragment.has("error_code")) {
  window.location.replace("/painel/login" + url.search + url.hash);
}

const loginMenu = document.querySelector("[data-login-menu]");
if (loginMenu) {
  document.addEventListener("pointerdown", event => {
    if (!loginMenu.contains(event.target)) loginMenu.open = false;
  });
  loginMenu.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !loginMenu.open) return;
    loginMenu.open = false;
    loginMenu.querySelector("summary").focus();
  });
}

/** Usa o mesmo seletor de aparência dos portais, sem recarregar a página. */
const appearance = createPlatformAppearance("salao-premium-marketing-theme");
const themeMount = document.querySelector("[data-marketing-theme]");
if (themeMount) {
  themeMount.innerHTML = renderPlatformThemeToggle();
  themeMount.addEventListener("click", () => togglePlatformTheme(appearance));
}
