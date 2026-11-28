/** Views reais e eventos reais; usa somente perfil fictício, sem chamada ao banco ou OAuth. */
import {renderLoginView} from "../../cliente/ui/loginView.js";
import {renderCustomerRegistrationView} from "../../cliente/ui/customerRegistrationView.js";
import {bindClientEvents} from "../../cliente/ui/clientEvents.js";
import {installGlobalMasks} from "../../src/utils/input-masks.js";
import {validateGlobalCustomerProfile} from "../../cliente/customer-profile-utils.js";
const root=document.querySelector("#cliente-app");
installGlobalMasks();
const state={submits:0,saved:null};
function show(screen,theme){document.documentElement.dataset.theme=theme;state.submits=0;state.saved=null;root.innerHTML=screen==="login"?renderLoginView():renderCustomerRegistrationView({profile:{fullName:"Cliente"}});}
bindClientEvents(root,(action)=>{
 if(action==="create-customer-account"){show("registration",document.documentElement.dataset.theme);return;}
 if(action!=="save-profile")return;
 state.submits++;
 const f=root.querySelector("[data-profile-form]"),notice=root.querySelector("[data-notice]");
 try{state.saved=validateGlobalCustomerProfile({fullName:f.elements.fullName.value,phone:f.elements.phone.value,birthDate:f.elements.birthDate.value,requireRegistration:true});notice.textContent="Cadastro concluído";}
 catch(error){notice.textContent=error.message;}
 notice.hidden=false;
});
window.customerRegistrationFixture={show,state};
