/** Gera a entrada raiz exigida pelo Capacitor, preservando os assets da cliente. */
import {readFile,writeFile} from "node:fs/promises";
const dir=new URL("./www/",import.meta.url);
const html=await readFile(new URL("cliente/index.html",dir),"utf8");
if(!html.includes("<head>")||!html.includes('id="cliente-app"'))throw Error("Build cliente inválido.");
await writeFile(new URL("index.html",dir),html);
console.log("Entrada nativa da cliente preparada.");
