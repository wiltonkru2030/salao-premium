/** Build exclusivo da cliente: não inclui as entradas do painel ou profissional. */
import shared from "../vite.config.js";
export default {
 ...shared,
 plugins:shared.plugins.filter(plugin=>plugin.name!=="professional-pwa-assets"),
 build:{...shared.build,outDir:"mobile/www",emptyOutDir:true,rollupOptions:{input:{cliente:"cliente/index.html"}}}
};
