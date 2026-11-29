/**
 * Regressão da restauração de sessão na Área da Cliente.
 * Responsabilidade: detectar login piscando, spinner infinito e respostas
 * atrasadas após logout, sem acessar rede ou banco de dados.
 */
import assert from "node:assert/strict";
import { startClientSession } from "./client-session.js";

const tick = () => new Promise(resolve => setTimeout(resolve, 15));

/** Cria um ambiente mínimo com os mesmos contratos do controlador real. */
function setup(getUser = async () => ({ id: "cliente-a" })) {
  let callback = null;
  let userId = null;
  let epoch = 0;
  let session = null;
  let signOutCalls = 0;
  const events = [];

  const controller=startClientSession({
    subscribeToAuthChanges(fn) { callback = fn; },
    getCurrentUser: getUser,
    async signOut() { signOutCalls++; },
    getUserId: () => userId,
    setSession(value) { session = value; },
    resetAccountState(nextUserId) { userId = nextUserId; epoch++; },
    getEpoch: () => epoch,
    isCurrent: ticket => ticket === epoch,
    requireCurrent: ticket => {
      if (ticket !== epoch) throw new Error("Sessão alterada.");
    },
    renderLogin(message) { events.push(["login", message || ""]); },
    renderLoading() { events.push(["loading"]); },
    renderRetry(message){events.push(["retry",message]);},
    async loadProfile() { events.push(["profile"]); },
    async loadPublicSalons() { events.push(["salons"]); },
    async loadFavorites() { events.push(["favorites"]); },
    renderApp() { events.push(["app"]); }
  });

  return {
    emit(sessionValue) { callback(sessionValue); },
    events,retry:controller.retry,
    getSession: () => session,
    getSignOutCalls: () => signOutCalls
  };
}

// Sem usuário salvo: a tela aguarda INITIAL_SESSION e só então mostra login.
const empty = setup();
assert.deepEqual(empty.events, [["loading"]]);
empty.emit(null);
assert.deepEqual(empty.events, [["loading"], ["login", ""]]);

// Com sessão persistida: nunca exibir login entre a página e o painel.
const restored = setup();
restored.emit({ user: { id: "cliente-a" } });
await tick();
assert.equal(restored.events.some(([name]) => name === "login"), false);
assert.equal(restored.events.at(-1)[0], "app");
// Atualização do token da mesma identidade não deve remontar a interface.
const rendered = restored.events.length;
restored.emit({ user: { id: "cliente-a" } });
await tick();
assert.equal(restored.events.length, rendered);
restored.emit(null);
assert.equal(restored.events.at(-1)[0], "login");

// A resposta de uma conta anterior é ignorada se ocorrer logout na consulta.
let resolveLookup;
const delayed = setup(() => new Promise(resolve => { resolveLookup = resolve; }));
delayed.emit({ user: { id: "cliente-a" } });
await tick();
delayed.emit(null);
resolveLookup({ id: "cliente-a" });
await tick();
assert.equal(delayed.events.some(([name]) => name === "app"), false);
assert.equal(delayed.getSignOutCalls(), 0);
assert.equal(delayed.getSession(), null);
console.log("Restauração sem piscar login e descarte de sessão antiga: OK");

let attempts=0;
const offline=setup(async()=>{if(++attempts===1)throw Object.assign(new Error("offline"),{status:503});return {id:"cliente-a"};});
offline.emit({user:{id:"cliente-a"}});await tick();
assert.equal(offline.events.at(-1)[0],"retry");assert.equal(offline.getSignOutCalls(),0);assert.ok(offline.getSession());
await offline.retry();assert.equal(offline.events.at(-1)[0],"app");assert.equal(offline.getSignOutCalls(),0);
const expired=setup(async()=>{throw Object.assign(new Error("expired"),{status:401});});expired.emit({user:{id:"cliente-a"}});await tick();assert.equal(expired.getSignOutCalls(),1);assert.equal(expired.getSession(),null);assert.equal(expired.events.at(-1)[0],"login");
