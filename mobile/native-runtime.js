/** Bridge exclusivo do pacote Capacitor. Nunca usa o fallback web do cofre nativo. */
import {Capacitor,registerPlugin} from "@capacitor/core";
import {SecureStorage} from "@aparajita/capacitor-secure-storage";
// A Activity Android reserva o espaço das barras antes de entregar o viewport.
if(Capacitor.getPlatform()==="android")document.documentElement.dataset.customerNative="android";
const native=Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable("SecureStorage");
const format=/^[A-Za-z0-9_-]{43}$/;
const ns="sp-cliente-qa-v1:";
let initialized;
async function ready(){
 if(!native)throw new Error("Armazenamento seguro indisponível.");
 initialized??=SecureStorage.setSynchronize(false);
 await initialized;
}
const storage={
 async getItem(key){await ready();return SecureStorage.getItem(ns+key);},
 async setItem(key,value){await ready();await SecureStorage.setItem(ns+key,value);},
 async removeItem(key){await ready();await SecureStorage.removeItem(ns+key);}
};
let queue=Promise.resolve();
function locked(task){const result=queue.then(task);queue=result.catch(()=>{});return result;}
const randomDevice=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
async function readDevice(key){const value=await storage.getItem(key);if(value!==null&&!format.test(value))throw new Error("Credencial inválida.");return value;}
const deviceVault={
 read:()=>locked(async()=>await readDevice("device-active")||await readDevice("device-pending-enroll")),
 prepare:kind=>locked(async()=>{
  if(kind==="enroll"){const active=await readDevice("device-active");if(active)return active;}
  const key=kind==="recover"?"device-pending-recover":"device-pending-enroll";
  const pending=await readDevice(key);if(pending)return pending;
  const token=randomDevice();await storage.setItem(key,token);return token;
 }),
 write:token=>locked(async()=>{
  if(!format.test(token))throw new Error("Credencial inválida.");
  await storage.setItem("device-active",token);
  await storage.removeItem("device-pending-enroll");await storage.removeItem("device-pending-recover");
 }),
 remove:()=>locked(async()=>{for(const key of ["device-active","device-pending-enroll","device-pending-recover"])await storage.removeItem(key);})
};
// O plugin é opcional: não ativa FCM sem configuração nativa válida.
const messaging=native&&Capacitor.isPluginAvailable("FirebaseMessaging")?registerPlugin("FirebaseMessaging"):null;
export const nativeRuntime=native?{storage,deviceVault,messaging}:null;
