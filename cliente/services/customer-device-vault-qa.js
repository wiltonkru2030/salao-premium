/** Cofre experimental WEB QA. Criptografia local com chave WebCrypto não exportável.
 * Não guarda PIN. Não substitui Keychain/Keystore e não protege de XSS na origem.
 * Falha fechado quando IndexedDB, Web Locks ou contexto seguro estiverem indisponíveis.
 */
const STORE="vault";
const QA_DB="sp-customer-device-qa-v1", LIVE_DB="sp-customer-device-live-v1";
const format=/^[A-Za-z0-9_-]{43}$/;
const available=()=>globalThis.isSecureContext&&globalThis.indexedDB&&globalThis.crypto?.subtle&&globalThis.navigator?.locks?.request&&!globalThis.Capacitor?.isNativePlatform?.();
const randomDevice=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const requestResult=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error("Cofre indisponível."));});
function open(dbName){
 const request=indexedDB.open(dbName,1);
 request.onupgradeneeded=()=>{request.result.createObjectStore(STORE);};
 return requestResult(request);
}
async function read(db,key){return requestResult(db.transaction(STORE,"readonly").objectStore(STORE).get(key));}
async function write(db,values,removals=[]){
 const tx=db.transaction(STORE,"readwrite"),store=tx.objectStore(STORE);
 for(const [k,v] of Object.entries(values))store.put(v,k);
 for(const k of removals)store.delete(k);
 await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(new Error("Cofre indisponível."));});
}
async function key(db){
 let k=await read(db,"key");if(k)return k;
 k=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 await write(db,{key:k});return k;
}
async function seal(db,token){
 if(typeof token!=="string"||!format.test(token))throw new Error("Credencial inválida.");
 const iv=crypto.getRandomValues(new Uint8Array(12));
 return {iv,data:await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(db),new TextEncoder().encode(token))};
}
async function unseal(db,record){
 if(!record)return null;
 const token=new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:record.iv},await key(db),record.data));
 if(!format.test(token))throw new Error("Credencial inválida.");return token;
}
async function locked(dbName,task){
 if(!available())throw new Error("Cofre indisponível.");
 return navigator.locks.request(dbName,async()=>{const db=await open(dbName);try{return await task(db);}finally{db.close();}});
}
/** Isola credenciais de produção e QA; nunca reutiliza o segredo de um ambiente no outro. */
export function createQaDeviceVault({environment="qa"}={}){
 if(!available()||!["qa","production"].includes(environment))return null;
 const dbName=environment==="production"?LIVE_DB:QA_DB;
 const run=task=>locked(dbName,task);
 return {
  read:()=>run(async db=>unseal(db,await read(db,"active")||await read(db,"pending-enroll"))),
  prepare:kind=>run(async db=>{
   if(kind==="enroll"){const active=await read(db,"active");if(active)return unseal(db,active);}
   const slot=kind==="recover"?"pending-recover":"pending-enroll";
   const pending=await read(db,slot);if(pending)return unseal(db,pending);
   const token=randomDevice();await write(db,{[slot]:await seal(db,token)});return token;
  }),
  write:token=>run(async db=>write(db,{active:await seal(db,token)},["pending-enroll","pending-recover"])),
  remove:()=>run(db=>write(db,{},["active","pending-enroll","pending-recover"]))
 };
}
