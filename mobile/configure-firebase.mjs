/** Configura apps nativos no projeto Firebase existente, usando token temporário do CI.
 * Não imprime credencial, conteúdo de SDK config ou token de aparelho.
 * Não modifica IAM, faturamento, apps existentes ou configurações de produção.
 */
import {writeFile,mkdir,readFile} from "node:fs/promises";
const project="salao-premium",bundle="br.com.nexoio.salaopremium.cliente";
const kind=process.argv[2];
if(!["android","ios"].includes(kind))throw Error("Plataforma inválida.");
const token=process.env.FIREBASE_ACCESS_TOKEN;
const supplied=process.env.FIREBASE_SDK_CONFIG_B64;
let bytes;
if(supplied){
 if(supplied.length>262144||!/^[A-Za-z0-9+/=\s]+$/.test(supplied))throw Error("Arquivo SDK inválido.");
 bytes=Buffer.from(supplied,"base64");
}else{
if(!token)throw Error("Credencial Firebase indisponível.");
const api="https://firebase.googleapis.com/v1beta1/",collection="projects/"+project+"/"+(kind==="android"?"androidApps":"iosApps"),field=kind==="android"?"packageName":"bundleId",listKey=kind==="android"?"apps":"apps";
async function request(path,body){
 const res=await fetch(api+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
 if(!res.ok)throw Error("Firebase Management API: HTTP "+res.status+" ao "+(body?"registrar":"consultar")+" app "+kind+".");
 return res.json();
}
let app,pageToken;
do{
 const result=await request(collection+"?pageSize=100"+(pageToken?"&pageToken="+encodeURIComponent(pageToken):""));
 app=result[listKey]?.find(a=>a[field]===bundle&&a.state!=="DELETED");
 pageToken=result.nextPageToken;
}while(!app&&pageToken);
if(!app){
 let operation=await request(collection,{[field]:bundle,displayName:"Salão Premium Cliente "+(kind==="android"?"Android":"iOS")});
 for(let i=0;!operation.done&&i<30;i++){await new Promise(r=>setTimeout(r,2000));operation=await request(operation.name);}
 if(!operation.done||operation.error||!operation.response)throw Error("Registro Firebase não confirmado.");
 app=operation.response;
}
if(app[field]!==bundle||typeof app.appId!=="string")throw Error("App Firebase divergente.");
const config=await request(collection+"/"+encodeURIComponent(app.appId)+"/config");
if(typeof config.configFileContents!=="string")throw Error("Configuração SDK ausente.");
bytes=Buffer.from(config.configFileContents,"base64");
}
if(kind==="android"){
 const json=JSON.parse(bytes.toString("utf8"));
 if(json.project_info?.project_id!==project||!json.client?.some(c=>c.client_info?.android_client_info?.package_name===bundle))throw Error("SDK Android divergente.");
 await mkdir("android/app",{recursive:true});await writeFile("android/app/google-services.json",bytes);
 const manifestPath="android/app/src/main/AndroidManifest.xml";
 let manifest=await readFile(manifestPath,"utf8");
 if(!manifest.includes("firebase_messaging_auto_init_enabled"))manifest=manifest.replace("</application>",'<meta-data android:name="firebase_messaging_auto_init_enabled" android:value="false" />\n<meta-data android:name="firebase_analytics_collection_enabled" android:value="false" />\n</application>');
 await writeFile(manifestPath,manifest);
}else{
 const xml=bytes.toString("utf8");
 if(!xml.includes(bundle)||!xml.includes(project))throw Error("SDK iOS divergente.");
 await mkdir("ios/App/App",{recursive:true});await writeFile("ios/App/App/GoogleService-Info.plist",bytes);
}
console.log("Configuração SDK "+kind+" obtida para o identificador correto.");
