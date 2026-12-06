import assert from "node:assert/strict";
import {default as config} from "../../vite.config.js";
const routes=config.build.rollupOptions.input;
assert.equal(routes.portals,"index.html");
assert.equal(routes.admin,"painel/index.html");
assert.equal(routes.professional,"professional/index.html");
assert.equal(routes.cliente,"cliente/index.html");
const plugin=config.plugins.find(p=>p.name==="isolated-supabase-config");
const qa="https://eaiutjqvyesboldcznyr.supabase.co",prod="https://vlifbvzlyzoncefvfgol.supabase.co";
for(const [url,environment,other,qaFlag] of [[qa,"qa",prod,"true"],[prod,"production",qa,"false"]]){
 plugin.configResolved({env:{VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fixture",VITE_QA_BUILD:qaFlag}});
 const result=plugin.transform("","/repo/src/supabase/config.js");
 assert.ok(result.code.includes(url));
 assert.ok(result.code.includes("SUPABASE_ENVIRONMENT="+JSON.stringify(environment)));
 assert.ok(!result.code.includes(other));
}
assert.throws(()=>plugin.configResolved({env:{VITE_QA_BUILD:"true",VITE_SUPABASE_URL:prod,VITE_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fixture"}}));
assert.ok(config.plugins.some(p=>p.name==="portal-routes"));
console.log("Entradas e isolamento QA/produção preservados.");
