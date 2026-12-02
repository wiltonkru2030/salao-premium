/** Entrega confirmações e recuperações de links antigos ao cliente Auth do painel. */
const url = new URL(window.location.href);
const fragment = new URLSearchParams(url.hash.slice(1));
if (url.searchParams.has("code") || url.searchParams.has("error_code") ||
    fragment.has("access_token") || fragment.has("error_code")) {
  window.location.replace("/painel/login" + url.search + url.hash);
}
