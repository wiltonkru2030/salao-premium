/** Contrato estático do design system. Não substitui testes visuais no navegador. */
import assert from "node:assert/strict";
import {renderPlatformThemeToggle,nextPlatformTheme,syncPlatformThemeToggle,togglePlatformTheme} from "../components/platform-appearance.js";
import {authScreen,organizationSelectionScreen} from "../auth/auth-screen.js";
import {renderLoginView} from "../../cliente/ui/loginView.js";
import { renderClientShell } from "../../cliente/ui/clientShell.js";
import {readFileSync,existsSync} from "node:fs";
import {dirname,resolve} from "node:path";
const read=path=>readFileSync(path,"utf8");
const entries=["styles.css","cliente/styles.css","professional/styles.css"];
function visit(path,stack=[]){
 assert.ok(!stack.includes(path),"Importação circular: "+path);
 assert.ok(existsSync(path),"CSS ausente: "+path);
 const content=read(path);
 const imports=[...content.matchAll(/@import\s+url\(["']?([^"'\)]+)["']?\)/g)].map(m=>m[1].split("?")[0]).filter(x=>!/^https?:/.test(x));
 const visited=new Set([path]);
 for(const relative of imports){
  const nested=resolve(dirname(path),relative);
  for(const file of visit(nested,[...stack,path]))visited.add(file);
 }
 return visited;
}
for(const entry of entries){
 const graph=visit(resolve(entry));
 assert.ok(graph.has(resolve("src/styles/design-tokens.css")),entry+" sem tokens");
 assert.ok(graph.has(resolve("src/styles/shared-controls.css")),entry+" sem componentes compartilhados");
}
const tokens=read("src/styles/design-tokens.css");
assert.match(tokens,/--sp-font-ui:[^;]*Poppins/);
assert.match(tokens,/--sp-font-heading:[^;]*Barlow Semi Condensed/);
assert.match(tokens,/--sp-control-height:44px/);
const controls=read("src/styles/shared-controls.css");
assert.match(controls,/prefers-reduced-motion/);
assert.match(controls,/focus-visible/);
assert.match(controls,/dialog\.sp-modal:not\(\[open\]\)/);
assert.match(controls,/\.sp-modal-body\{flex:1;min-height:0/);
assert.match(tokens,/data-theme="dark"/);
assert.match(read("cliente/styles/theme.css"),/--color-bg:var\(--sp-canvas\)/);
assert.match(read("src/modules/quotes/components/quote-components.js"),/<dialog id="quote-quick-customer" class="sp-modal"/);
for(const path of ["src/app.js","professional/app.js","cliente/app.js"])assert.match(read(path),/installGlobalMasks\(\)/);
const clientShell = renderClientShell('<h1>Meus horários</h1>');
assert.match(clientShell, /class="client-app-shell"/);
assert.match(clientShell, /class="sp-platform-mark brand-logo"/);
assert.match(clientShell, /<main><h1>Meus horários<\/h1><\/main>/);
assert.match(clientShell, /data-bottom-nav/);
console.log("Contrato visual compartilhado: OK");

// Protege as superfícies que misturavam valores fixos e cores do tema.
assert.match(read("src/styles/settings.css"),/\.availability-form\{[^}]*background:var\(--sp-paper\);color:var\(--sp-ink\)/);
assert.match(read("src/styles/design-modals.css"),/\.demo-note\{[^}]*background:var\(--sp-soft\);color:var\(--sp-muted\)/);
assert.match(read("src/styles/design-components.css"),/\.section-heading h2,\.section-title h2\{[^}]*color:var\(--sp-ink\)/);
assert.match(read("src/styles/shell-base.css"),/\.unit-indicator\{[^}]*color:var\(--sp-muted\)/);

// Os bloqueios usam a mesma paleta nos calendários diário e semanal.
const agendaLayout = read("src/agenda/styles/agenda.css");
assert.match(agendaLayout,/\.blocked-slot\{[^}]*background:repeating-linear-gradient\(135deg,var\(--sp-soft\) 0 6px,var\(--sp-gold-soft\) 6px 12px\);color:var\(--sp-gold-text\)/);
assert.match(agendaLayout,/\.week-blocked\{[^}]*background:var\(--sp-gold-soft\);color:var\(--sp-gold-text\)/);

// Os avisos da Área da Cliente devem trocar fundo e texto juntos ao mudar o tema.
const clientControls = read("cliente/styles/components.css");
assert.match(clientControls,/\.client-alert\.error\{background:var\(--sp-error-soft\);color:var\(--sp-red\)/);
assert.match(clientControls,/\.client-alert\.success\{background:var\(--sp-green-soft\);color:var\(--sp-green\)/);

// Um componente SVG, três entradas; login e configurações não exibem seletores.
assert.match(clientShell,/<header[^>]*>[\s\S]*data-platform-theme-toggle[\s\S]*<\/header>/);
for(const path of ["src/layout/render.js","professional/views/shell.views.js","cliente/ui/clientShell.js"]){
 assert.match(read(path),/renderPlatformThemeToggle\(\)/,path);
}
for(const path of ["src/pages/settings.js","professional/views/profile.views.js","cliente/ui/customerProfileView.js","src/auth/auth-screen.js","professional/views/auth.views.js","cliente/ui/loginView.js"]){
 assert.doesNotMatch(read(path),/renderPlatformAppearance|data-platform-appearance|data-platform-theme-toggle|data-action="theme"/,path);
}
for(const mode of ["login","signup","recovery-request","recovery-update"])assert.doesNotMatch(authScreen(mode),/data-platform-appearance|data-platform-theme-toggle/);
assert.doesNotMatch(organizationSelectionScreen([]),/data-platform-appearance|data-platform-theme-toggle/);
assert.doesNotMatch(renderLoginView(),/data-platform-appearance|data-platform-theme-toggle/);
assert.equal(nextPlatformTheme("light"),"dark");assert.equal(nextPlatformTheme("dark"),"light");
assert.match(renderPlatformThemeToggle("light"),/aria-label="Ativar modo escuro"/);
assert.match(renderPlatformThemeToggle("dark"),/aria-label="Ativar modo claro"/);
const attrs={},button={setAttribute:(k,v)=>{attrs[k]=v;}};
const doc={documentElement:{dataset:{theme:"light"}},querySelectorAll:()=>[button]};
const controller={set:theme=>{doc.documentElement.dataset.theme=theme;}};
togglePlatformTheme(controller,doc);assert.equal(doc.documentElement.dataset.theme,"dark");assert.equal(attrs["aria-label"],"Ativar modo claro");
togglePlatformTheme(controller,doc);assert.equal(doc.documentElement.dataset.theme,"light");assert.equal(attrs["aria-label"],"Ativar modo escuro");
assert.match(controls,/\.sp-theme-toggle/);
console.log("Tema global no cabeçalho: OK");

 // Etapa 01: o acabamento administrativo é exclusivo do painel e usa os tokens oficiais.
const adminAppearancePath=resolve("src/styles/design-admin-appearance.css");
assert.ok(visit(resolve("styles.css")).has(adminAppearancePath));
for(const entry of ["cliente/styles.css","professional/styles.css"]){
 assert.ok(!visit(resolve(entry)).has(adminAppearancePath),entry+" recebeu CSS exclusivo do painel");
}
const adminAppearance=read(adminAppearancePath);
assert.match(adminAppearance,/font-family:\s*var\(--sp-font-heading\)/);
assert.match(adminAppearance,/font-size:\s*var\(--sp-caption-size\)/);
assert.match(adminAppearance,/border-radius:\s*var\(--sp-panel-card-radius\)/);
assert.match(adminAppearance,/--sp-panel-gap:\s*12px/);
assert.match(adminAppearance,/var\(--sp-line\) 44px/);
assert.match(adminAppearance,/:root\[data-theme="dark"\] #app :is\(\.search-box,\.agenda-search\) input\s*\{\s*background:\s*transparent;\s*border:\s*0;/);
assert.match(adminAppearance,/prefers-reduced-motion:reduce/);
console.log("Contrato de acabamento administrativo: OK");

 // Etapa 02: controles administrativos e ícones do shell.
const panelControlsPath=resolve("src/styles/design-panel-controls.css");
assert.ok(visit(resolve("styles.css")).has(panelControlsPath));
for(const entry of ["cliente/styles.css","professional/styles.css"]){
 assert.ok(!visit(resolve(entry)).has(panelControlsPath),entry+" recebeu controles exclusivos do painel");
}
const panelControls=read(panelControlsPath);
assert.match(panelControls,/--sp-panel-action-gap:\s*10px/);
assert.match(panelControls,/min-block-size:\s*var\(--sp-control-height\)/);
assert.match(panelControls,/\.btn\.danger/);
assert.match(panelControls,/background:\s*var\(--sp-error-soft\)/);
assert.match(panelControls,/\.panel-shell-icon/);
assert.match(panelControls,/focus-visible/);
assert.match(panelControls,/data-edit-customer/);
assert.match(panelControls,/data-delete-comanda-item/);
const adminShellSource=read("src/layout/render.js");
for(const [action,icon] of [["toggle-menu","menu"],["close-menu","close"],["notifications","notifications"],["sign-out","logout"]]){
 assert.ok(adminShellSource.includes('data-action="'+action+'"'));
 assert.ok(adminShellSource.includes('shellIcon("'+icon+'")'));
}
assert.match(adminShellSource,/stroke="currentColor"/);
assert.match(adminShellSource,/aria-hidden="true" focusable="false"/);
assert.doesNotMatch(adminShellSource,/[♧☰↪]/);
console.log("Contrato de componentes administrativos: OK");

 // Etapa 03: páginas e diálogos exclusivos do painel.
const workspacesPath=resolve("src/styles/design-panel-workspaces.css");
assert.ok(visit(resolve("styles.css")).has(workspacesPath));
for(const entry of ["cliente/styles.css","professional/styles.css"]){
 assert.ok(!visit(resolve(entry)).has(workspacesPath),entry+" recebeu CSS exclusivo das páginas administrativas");
}
const workspaces=read(workspacesPath);
assert.match(workspaces,/\.sp-empty-workspace\s*\{\s*background:\s*linear-gradient\(150deg,var\(--sp-paper\) 55%,var\(--sp-gold-soft\)\)/);
assert.match(workspaces,/dialog\.sp-modal:not\(\[open\]\)\s*\{\s*display:\s*none/);
assert.match(workspaces,/max-block-size:\s*var\(--sp-panel-dialog-height\)/);
assert.match(workspaces,/\.detail-drawer:not\(\.loading-drawer\) \.drawer-content\s*\{[^}]*overflow-y:\s*auto/);
assert.match(workspaces,/env\(safe-area-inset-bottom\)/);
assert.match(workspaces,/\.public-profile-panel/);
assert.match(workspaces,/\.professional-access-fields/);
assert.match(workspaces,/@media\(max-width:360px\)/);
console.log("Contrato de páginas e diálogos administrativos: OK");

 // Etapa 04: estados da pesquisa e preservação do filtro durante a digitação.
const autocompleteSource=read("src/components/autocomplete.js");
assert.match(autocompleteSource,/showStatus\("Buscando…", "loading"\)/);
assert.match(autocompleteSource,/showStatus\("Não foi possível buscar\. Tente novamente\.", "error"\)/);
assert.match(autocompleteSource,/aria-busy/);
const commissionSearchSource=read("src/pages/commissions.js");
assert.match(commissionSearchSource,/if\(!item\|\|item\.id===selectedProfessionalFilter\)return;/);
assert.match(commissionSearchSource,/findQuoteNamedOptions\(professionals,term\)/);
const appointmentSearchSource=read("src/agenda/components/appointment-form.js");
assert.match(appointmentSearchSource,/phoneSearch\?'phone':'name'/);
assert.match(appointmentSearchSource,/phone\.value=formatSavedPhone\(item\?\.phone\|\|''\)/);
assert.match(panelControls,/\.autocomplete-empty\[data-state="error"\]/);
assert.match(panelControls,/\.toast\[data-kind="success"\]/);
console.log("Contrato de busca e feedback administrativo: OK");
