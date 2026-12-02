/** Build exclusivo da cliente: não inclui as entradas do painel ou profissional. */
import shared from "../vite.config.js";
import {fileURLToPath} from "node:url";
const nativeModule=fileURLToPath(new URL("./native-runtime.js",import.meta.url));
const nativeBridge={name:"customer-native-bridge",enforce:"pre",resolveId(source){if(source.endsWith("/native-runtime.js"))return nativeModule;}};
export default {
 ...shared,
 plugins:[nativeBridge,...shared.plugins.filter(plugin=>plugin.name!=="professional-pwa-assets")],
 build:{...shared.build,outDir:"mobile/www",emptyOutDir:true,rollupOptions:{input:{cliente:"cliente/index.html"}}}
};
