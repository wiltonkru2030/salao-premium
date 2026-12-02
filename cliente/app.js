/**
 * Compositor principal da Área da Cliente.
 * Responsabilidade: controlar sessão, navegação, ações e estados globais simples.
 * Cada tela, serviço, componente e estilo fica em arquivo próprio.
 */
import {installVisibleSync} from "../src/utils/visible-sync.js";
import {nextPlatformTheme,syncPlatformThemeToggle} from "../src/components/platform-appearance.js";
import {addGroupSelection} from "./utils/group-booking.js";
import {bookCustomerServiceGroup,resolveCustomerGroupBooking} from "./services/groupBookingService.js";
import {readGroupRequest,rememberGroupRequest,forgetGroupRequest} from "./services/groupBookingRecovery.js";
import {validateBookingSelection,isHoldExpired,prepareAppointmentChange,selectRescheduleStart} from "./utils/booking-rules.js";
import {startClientSession} from "./services/client-session.js";
import { getCurrentUser, subscribeToAuthChanges, signInWithGoogle, bindGoogleNativeReturn, linkCustomerGoogle, googleLinkAvailable, signInWithPasskey, registerPasskey, signOut } from "./services/authService.js";
import { supabase } from "./supabase.client.js";
import { getCurrentPosition } from "./services/geoSalonService.js";
import {renderCustomerSettings,renderCustomerPrivacy,PRIVACY_KINDS} from "./ui/customerSettingsView.js";
import {listPrivacyRequests,requestPrivacy} from "./services/customerPrivacyService.js";
import { getLocalSettings, saveLocalSettings, getRemoteSettings, saveRemoteSettings, setSettingsAccount,clearTemporaryCache } from "./services/settingsService.js";
import { listFavorites, addFavorite, removeFavorite } from "./services/favoritesService.js";
import {nativeRuntime} from "./services/native-runtime.js";
import {createNativeCustomerPush} from "./services/customer-native-push.js";
import {createCustomerPush,validNoticeId} from "./services/customer-push.js";
import { listNotifications, markNotificationRead, markAllNotificationsRead,getMyNotification,countUnreadNotifications,getMyNotifiedCoupon } from "./services/notificationService.js";
import { validatePublicCoupon } from "./services/couponService.js";
import {fetchCouponWallet} from "./services/couponWalletService.js";
import {renderCouponWallet} from "./ui/couponWalletView.js";
import {renderClientShell,updateCustomerBell} from "./ui/clientShell.js";
import {createQaPinAccess} from "./services/customer-pin-access-qa.js";
import {renderCustomerPinRecoveryView,readCustomerPinRecovery} from "./ui/customerPinRecoveryView.js";
import {readPinInputs} from "./ui/customerPinInputs.js";
import {renderCustomerEnrollmentView,readCustomerEnrollment} from "./ui/customerEnrollmentView.js";
import {createOtpController} from "./ui/customerOtpController.js";
import {customerMessage,paintCustomerNotice,beginCustomerAction} from "./ui/customerFeedback.js";
import {askCustomerConfirmation} from "./ui/customerConfirmation.js";
import {bindPinInputs} from "./ui/customerPinInputs.js";
import {bindClientEvents} from "./ui/clientEvents.js";
import { renderBottomNavigation } from "./ui/bottomNavigation.js";
import {renderCustomerSplash} from "./ui/customerSplash.js";
import { renderLoginView,renderCustomerSessionRetryView } from "./ui/loginView.js";
import {customerOAuthFailure} from "./auth-utils.js";
import {renderCustomerRegistrationView} from "./ui/customerRegistrationView.js";
import {isCustomerRegistrationComplete} from "./customer-profile-utils.js";
import { renderHomeView,renderHomeDirectory,renderHomeHighlights } from "./ui/homeView.js";
import {createHomeSearch} from "./ui/homeSearch.js";
import {renderCustomerBookingView} from "./ui/customerBookingView.js";
import {bookingToday,shiftBookingMonth,bookingMonthDays} from "./utils/booking-calendar.js";
import {guestBookingAvailable,validateGuestRecipient,confirmGuestBooking,listGuestBookings} from "./services/guestBookingService.js";
import { renderSalonDetailView } from "./ui/salonDetailView.js";
import { searchPublicSalons, getPublicSalonCatalog,getPublicSalonProfile } from "./services/salonDirectoryService.js";
import { getCustomerAvailableSlots, createAppointmentHold, confirmAppointmentHold, cancelAppointmentHold } from "./services/appointmentHoldService.js";
import { renderAppointmentsView } from "./ui/appointmentsView.js";
import {emptyAppointmentFilters,STATUS_LABELS} from "./utils/appointment-history.js";
import { fetchMyCustomerAppointments,fetchNextCustomerAppointment } from "./services/appointmentsService.js";
import { fetchAppointmentChangeOptions, fetchRescheduleSlots, changeCustomerAppointment } from "./services/appointmentChangesService.js";
import { renderCustomerProfileView } from "./ui/customerProfileView.js";
import {renderCustomerSecurityView} from "./ui/customerSecurityView.js";
import {lockCustomerAccess} from "./services/customer-access-lock.js";
import { renderFavoritesView } from "./ui/favoritesView.js";
import { renderLoyaltyView } from "./ui/loyaltyView.js";
import { getMyLoyaltyOverview } from "./services/loyaltyService.js";
import {renderNotifiedCouponView} from "./ui/notifiedCouponView.js";
import { renderNotificationsView } from "./ui/notificationsView.js";
import { ensureMyProfile, updateMyProfile } from "./services/customerProfileService.js";
import { installGlobalMasks } from "../src/utils/input-masks.js";
import { listMyPendingIdentityLinks, confirmMyIdentityLink, issueMyLinkCode } from "./services/customerIdentityLinkService.js";
import { renderIdentityLinkRequestsView } from "./ui/identityLinkRequestsView.js";

installGlobalMasks();
const root = document.querySelector("#cliente-app");
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
darkScheme.addEventListener("change", applyTheme);
applyTheme();
let currentSession = null;
let sessionVerified=false;
let lockNotice="";
let activePage = "home";
let busy = false;
let locationLabel = "Ative a localização ou escolha sua cidade";
let profileState = null;
let identityLinkRequests = [];
let identityLinkCode=null;
let appointmentsState = { items: [], loading: false, error: "" };
let appointmentFilters=emptyAppointmentFilters();
let changeOptions=[];
let appointmentChange=null;
let appointmentsRequest=0;
let directoryState = { items: [], loading: false, error: "", query: "" };
let locationCoordinates = null;
let salonDetailState = { salon: null, catalog: [], loading: false, error: "" };
let slotsState = { serviceId: null, items: [], loading: false, error: "", date: "" };
let holdState = null;
let bookingRecipient={kind:"self"};
const groupBookingAvailable=import.meta.env?.VITE_QA_BUILD==='true';
const emptyGroup=()=>({enabled:false,items:[],requestId:null,uncertain:false});
let groupBooking=emptyGroup();
let pendingGroupRequest=null;
let favoritesState = { items: [], loading: false, error: "" };
let walletState={offers:[],history:[],loading:false,error:"",tab:"offers"},walletRevision=0;
const privacyAvailable=import.meta.env?.VITE_QA_BUILD==="true";
let privacyState={requests:[],loading:false,error:""},privacyRevision=0;
let favoriteOrgIds = new Set();
let notificationsState = { items: [], loading: false, error: "" };
let unreadCount=null,unreadRevision=0,unreadPending=false,notificationPreferences={};
let loyaltyState={items:[],loading:false,error:""};
let loyaltyRequest=0;
let couponState = { serviceId: null, code: "", preview: null, loading: false, error: "" };
let sessionEpoch=0;
let currentUserId=null;
let pendingRecoveryKey=null;
const pinAccess=createQaPinAccess({auth:supabase.auth,onRecoveryCode:(code,userId)=>{pendingRecoveryKey={code,userId};presentRecoveryKey();}});
/** Apresenta a chave uma única vez em memória, apenas para a identidade autenticada. */
function presentRecoveryKey(){
 if(!pendingRecoveryKey||!sessionVerified||pendingRecoveryKey.userId!==currentUserId)return;
 if(document.querySelector(".customer-recovery-dialog"))return;
 const code=pendingRecoveryKey.code;
 const dialog=document.createElement("dialog");dialog.className="customer-recovery-dialog";
 const title=document.createElement("h2");title.textContent="Guarde sua chave de recuperação";
 const note=document.createElement("p");note.textContent="Você precisará desta chave para recuperar o PIN ou trocar de aparelho. Não compartilhe com ninguém.";
 const value=document.createElement("code");value.textContent=code;
 const copy=document.createElement("button");copy.type="button";copy.className="client-button";copy.textContent="Copiar chave";copy.onclick=async()=>{try{await navigator.clipboard.writeText(code);copy.textContent="Copiada";}catch{copy.textContent="Selecione e copie a chave";}};
 const done=document.createElement("button");done.type="button";done.className="client-button primary";done.textContent="Guardei a chave";done.onclick=()=>dialog.close();
 dialog.addEventListener("cancel",event=>event.preventDefault());dialog.addEventListener("close",()=>dialog.remove(),{once:true});
 dialog.append(title,note,value,copy,done);document.body.append(dialog);
 try{dialog.showModal();pendingRecoveryKey=null;}catch{dialog.remove();setNotice("Não foi possível exibir a chave de recuperação. Tente novamente.","error");}
}
let focusedAppointment=null,notifiedCoupon=null;
const pushMessage=()=>{if(sessionVerified&&currentUserId)void loadNotifications();};
const customerPush=nativeRuntime?createNativeCustomerPush({
 client:supabase,messaging:nativeRuntime.messaging,storage:nativeRuntime.storage,configured:!!nativeRuntime.messaging,
 onMessage:pushMessage,onOpen:id=>{if(sessionVerified&&currentUserId&&validNoticeId(id))void openCustomerNotice(id).catch(()=>{});}
}):createCustomerPush({client:supabase,onMessage:pushMessage});
let directoryRequest=0;
let homeRevision=0,homeOverview={};
const homeSearch=createHomeSearch({onInput:query=>{directoryRequest++;directoryState={...directoryState,query,items:[],loading:true,error:""};updateHomeDirectory();},onSearch:()=>{if(currentUserId&&activePage==="home")void loadPublicSalons();}});
let catalogRequest=0;

/** Invalida respostas antigas e elimina dados de outra identidade antes de mostrar a nova sessão. */
function resetAccountState(userId){
  if(currentUserId!==userId){customerPush.detach();document.querySelector(".customer-recovery-dialog")?.remove();if(pendingRecoveryKey?.userId!==userId)pendingRecoveryKey=null;}
  focusedAppointment=null;notifiedCoupon=null;
  homeSearch.cancel();homeRevision++;homeOverview={};
  sessionVerified=false;sessionEpoch++; directoryRequest++; catalogRequest++;
  currentUserId=userId; setSettingsAccount(userId);
  applyTheme();
  activePage="home"; busy=false; profileState=null; identityLinkRequests=[];identityLinkCode=null;
  locationCoordinates=null;
  const settings=getLocalSettings();
  locationLabel=settings.defaultCity||"Ative a localização ou escolha sua cidade";
  appointmentsState={items:[],loading:false,error:""};appointmentFilters=emptyAppointmentFilters();
  changeOptions=[];appointmentChange=null;appointmentsRequest++;
  directoryState={items:[],loading:false,error:"",query:""};
  salonDetailState={salon:null,catalog:[],loading:false,error:""};
  slotsState={serviceId:null,items:[],loading:false,error:"",date:"",professionalId:null};
  holdState=null;bookingRecipient={kind:"self"};groupBooking=emptyGroup();pendingGroupRequest=null;
  if(groupBookingAvailable&&userId){try{pendingGroupRequest=readGroupRequest(userId);}catch{/* armazenamento bloqueado: nova confirmação exige gravação segura */}}
  favoritesState={items:[],loading:false,error:""}; favoriteOrgIds=new Set();
  walletRevision++;walletState={offers:[],history:[],loading:false,error:"",tab:"offers"};
  privacyRevision++;privacyState={requests:[],loading:false,error:""};
  notificationsState={items:[],loading:false,error:""};unreadCount=null;unreadRevision++;unreadPending=false;notificationPreferences=getLocalSettings();
  loyaltyState={items:[],loading:false,error:""};loyaltyRequest++;
  couponState={serviceId:null,code:"",preview:null,loading:false,error:""};
}
function isCurrent(epoch){return epoch===sessionEpoch;}
/** Impede que uma ação iniciada por uma conta continue após a troca de identidade. */
function requireCurrent(epoch){
  if(!isCurrent(epoch))throw new Error("A sessão mudou durante a operação.");
}

/** Exibe aviso de operação na região acessível por leitor de tela. */
function setNotice(message, type = "info") {
  const region = root.querySelector("[data-notice]");
  if (!region) return;
  paintCustomerNotice(region,message,type,{reveal:type==="error"});
}

/** Renderiza a tela de entrada sem duplicar lógica de autenticação. */
function renderLogin(notice = "") {
  const failure=customerOAuthFailure(window.location.href);
  if(failure){const url=new URL(window.location.href);for(const key of ["error","error_code","error_description"])url.searchParams.delete(key);url.hash="";history.replaceState(null,"",url.pathname+url.search);}
  root.innerHTML = renderLoginView(notice||failure||lockNotice||"",{pinAvailable:pinAccess.configured});
  lockNotice="";
}

/** Aplica tema escolhido pela cliente; modo automático respeita o sistema operacional. */
function applyTheme() {
  const theme = getLocalSettings().theme;
  document.documentElement.dataset.theme = theme === "system"
    ? (darkScheme.matches ? "dark" : "light")
    : theme;
  syncPlatformThemeToggle(document);
}

/** Monta a página ativa e a navegação inferior sem recarregar o documento. */
function renderApp() {
  if (!sessionVerified || !currentSession || !currentUserId) return;
  if(!isCustomerRegistrationComplete(profileState)){
    activePage="registration";
    // Consultas de diretório em paralelo não sobrescrevem formulário já preenchido.
    if(!root.querySelector("[data-registration-form]")||!profileState)root.innerHTML=renderCustomerRegistrationView({profile:profileState});
    return;
  }
  if(activePage==="registration")activePage="home";
  let page;
  if (activePage === "appointments") page = renderAppointmentsView({ appointments: appointmentsState.items, loading: appointmentsState.loading, error: appointmentsState.error, changeOptions, change: appointmentChange,focusedAppointment,filters:appointmentFilters });
  else if (activePage === "identity-links") page = renderIdentityLinkRequestsView({requests: identityLinkRequests,linkCode:identityLinkCode});
  else if (activePage === "profile") {
    page = renderCustomerProfileView({profile: profileState, session: currentSession});
  } else if(activePage==="security")page=renderCustomerSecurityView({pinAvailable:pinAccess.configured,googleLinked:currentSession?.user?.identities?.some(i=>i.provider==="google"),googleLinkAvailable});
  else if(activePage==="customer-settings")page=renderCustomerSettings({settings:getLocalSettings(),hasLocation:!!locationCoordinates});
  else if(activePage==="privacy")page=renderCustomerPrivacy({...privacyState,available:privacyAvailable});
  else if (activePage === "favorites") page = renderFavoritesView(favoritesState);
  else if(activePage==="coupon-wallet")page=renderCouponWallet(walletState);
  else if (activePage === "notifications") page = renderNotificationsView({...notificationsState,pushConfigured:customerPush.configured,pushEnabled:customerPush.enabled(),unreadCount,preferences:notificationPreferences});
  else if(activePage==="notified-coupon")page=renderNotifiedCouponView(notifiedCoupon);
  else if (activePage === "loyalty") page = renderLoyaltyView(loyaltyState);
  else if (activePage === "booking") page=renderCustomerBookingView({salon:salonDetailState.profile||salonDetailState.salon||{},catalog:salonDetailState.catalog,slots:slotsState,hold:holdState,couponState,recipient:bookingRecipient,guestAvailable:guestBookingAvailable,groupBooking:{...groupBooking,available:groupBookingAvailable}});
  else if (activePage === "salon-detail") page = renderSalonDetailView({ ...salonDetailState, slots: slotsState, hold: holdState, isFavorite: favoriteOrgIds.has(salonDetailState.salon?.org_id), couponState,groupBooking:{...groupBooking,available:groupBookingAvailable} });
  else {const settings=getLocalSettings();page=renderHomeView({locationLabel,salons:directoryState.items,loading:directoryState.loading,error:directoryState.error,query:directoryState.query,fullName:profileState?.fullName,nearby:!!locationCoordinates,city:settings.defaultCity||"",neighborhood:settings.defaultNeighborhood||"",highlights:homeHighlights()});}

  if(groupBooking.uncertain&&activePage==="appointments")page='<section class="page-content"><div class="detail-card profile-form"><strong>Confirmação de serviços pendente</strong><p>Confira seus agendamentos. Você pode voltar à seleção para repetir a mesma solicitação sem duplicar os atendimentos.</p><button type="button" class="client-button" data-action="resume-group-booking">Voltar à seleção pendente</button></div></section>'+page;
  if(pendingGroupRequest&&activePage==="appointments")page='<section class="page-content"><div class="detail-card profile-form"><strong>Verificar solicitação de vários serviços</strong><p>Consulte a confirmação anterior. Se não foi concluída, encerre somente a solicitação pendente; agendamentos já confirmados não serão cancelados.</p><button type="button" class="client-button primary" data-action="check-group-request">Verificar confirmação</button><button type="button" class="client-button" data-action="abandon-group-request">Encerrar solicitação pendente</button></div></section>'+page;
  if(pendingGroupRequest&&activePage==="home")page='<section class="page-content"><div class="detail-card profile-form"><strong>Existe uma confirmação a verificar</strong><button type="button" class="client-button" data-action="home-appointments">Conferir na agenda</button></div></section>'+page;
  // Preserva a rolagem apenas em atualizações da mesma tela; navegação começa no topo.
  const priorShell=root.querySelector(".client-app-shell");
  const priorScroll=priorShell?.dataset.page===activePage?priorShell.querySelector("main")?.scrollTop||0:0;
  root.innerHTML=renderClientShell(page,unreadCount);
  const newShell=root.querySelector(".client-app-shell");
  newShell.dataset.page=activePage;

  const navigation = renderBottomNavigation(activePage, async pageId => {
    if(busy||!currentUserId)return;
    if(groupBooking.uncertain&&pageId!=="appointments"){setNotice("Confira a seleção pendente antes de iniciar outro agendamento.","error");return;}
    const epoch=sessionEpoch;
    appointmentChange=null;focusedAppointment=null;
    homeSearch.cancel();
    activePage = pageId;
    renderApp();
    if (pageId === "favorites") await loadFavorites();
    if (pageId === "profile") await loadProfile();
    if (pageId === "appointments") await loadAppointments();
    if (pageId === "home"){void loadHomeOverview();await loadPublicSalons();}
    if(isCurrent(epoch)&&activePage===pageId&&pageId!=="home")renderApp();
  });
  root.querySelector("[data-bottom-nav]").append(navigation);
  newShell.querySelector("main").scrollTop=priorScroll;
  applyTheme();
}

/** Prepara o perfil global idempotentemente; RLS restringe a operação à sessão atual. */
async function loadProfile() {
  const epoch=sessionEpoch,userId=currentUserId;
  try {
    const profile=await ensureMyProfile(userId);
    if(!isCurrent(epoch))return;
    profileState=profile;
    try {
      const remoteSettings = await getRemoteSettings({client:supabase});
      if (!isCurrent(epoch))return;
      if (remoteSettings){notificationPreferences={...getLocalSettings(),...remoteSettings};saveLocalSettings(remoteSettings);}
      const settings=getLocalSettings();
      if(!locationCoordinates&&settings.defaultCity)locationLabel=[settings.defaultCity,settings.defaultNeighborhood].filter(Boolean).join(" · ");
    } catch (settingsError) {
      if (settingsError?.message && !settingsError.message.includes("ainda está sendo ativada")) console.warn("Preferências remotas indisponíveis.", settingsError?.code || "PREFERENCES_ERROR");
    }
  } catch (error) {
    if(!isCurrent(epoch))return;
    profileState = null;
    if (error?.code !== "CUSTOMER_PROFILE_NOT_READY") {
      console.warn("Falha ao preparar perfil global.", error?.code || "PROFILE_ERROR");
    }
  }
}

/** Atualiza apenas as regiões dinâmicas da Home, preservando foco e formulário de localização. */
function updateHomeDirectory(){if(activePage!=="home")return;const section=root.querySelector("[data-home-directory]");if(!section){renderApp();return;}section.innerHTML=renderHomeDirectory({salons:directoryState.items,loading:directoryState.loading,error:directoryState.error,nearby:!!locationCoordinates});section.setAttribute("aria-busy",String(directoryState.loading));}
function homeHighlights(){return {...homeOverview,favorites:favoritesState.items,favoritesLoading:favoritesState.loading,favoritesError:!!favoritesState.error};}
function updateHomeHighlights(){if(activePage==="home"){const section=root.querySelector("[data-home-highlights]");if(section)section.innerHTML=renderHomeHighlights(homeHighlights());}}
/** Consultas independentes: falha em uma seção não impede a outra. */
async function loadHomeOverview(){
 if(!currentUserId||!isCustomerRegistrationComplete(profileState))return;
 const epoch=sessionEpoch,revision=++homeRevision,current=()=>isCurrent(epoch)&&revision===homeRevision;
 homeOverview={appointmentLoading:true,offersLoading:true};updateHomeHighlights();
 await Promise.all([fetchNextCustomerAppointment({client:supabase}).then(next=>{if(current())homeOverview.next=next;}).catch(()=>{if(current())homeOverview.appointmentError=true;}).finally(()=>{if(current()){homeOverview.appointmentLoading=false;updateHomeHighlights();}}),listNotifications({client:supabase,limit:50}).then(items=>{if(current())homeOverview.offerNotices=items.filter(item=>item.kind==="coupon_available");}).catch(()=>{if(current())homeOverview.offersError=true;}).finally(()=>{if(current()){homeOverview.offersLoading=false;updateHomeHighlights();}})]);
}
/** Consulta somente salões e unidades que ativaram a publicação pública. */
async function loadPublicSalons() {
  const epoch=sessionEpoch,request=++directoryRequest;
  const current=()=>isCurrent(epoch)&&request===directoryRequest;
  directoryState = { ...directoryState, loading: true, error: "" };
  updateHomeDirectory();
  try {
    const settings = getLocalSettings();
    const items = await searchPublicSalons({
      client: supabase, query: directoryState.query || (!locationCoordinates?settings.defaultNeighborhood:null),
      city: locationCoordinates ? null : settings.defaultCity || null,
      latitude: locationCoordinates?.latitude ?? null,
      longitude: locationCoordinates?.longitude ?? null,
      limit: 30
    });
    if(current())directoryState.items=items;
  } catch (error) {
    if(!current())return;
    directoryState.items = [];
    directoryState.error = error?.message || "Não foi possível buscar salões publicados.";
  } finally {
    if(current()){directoryState.loading = false;
      updateHomeDirectory();}
  }
}

/** Carrega o catálogo público da unidade selecionada sem consultar tabelas operacionais diretamente. */
async function loadSalonCatalog(salon) {
  const epoch=sessionEpoch,request=++catalogRequest;
  const current=()=>isCurrent(epoch)&&request===catalogRequest;
  if (holdState && (holdState.orgId !== salon.org_id || holdState.branchId !== salon.branch_id)) {
    const previousHold = holdState;
    holdState = null;
    try { await cancelAppointmentHold(previousHold.holdId); }
    catch { console.warn("Não foi possível cancelar a reserva anterior automaticamente."); }
  }
  if(!current())return;
  if(groupBooking.uncertain)throw new Error("Confira a confirmação pendente antes de trocar de salão.");
  groupBooking=emptyGroup();bookingRecipient={kind:"self"};
  salonDetailState = { salon, profile:null,profileUnavailable:false,catalog: [], loading: true, error: "" };
  slotsState = { serviceId: null, items: [], loading: false, error: "", date: "" };
  couponState = {serviceId:null,code:"",preview:null,loading:false,error:""};
  activePage = "salon-detail";
  renderApp();
  try {
    const args={client:supabase,slug:salon.slug,branchId:salon.branch_id};
    const [catalog,profile]=await Promise.all([getPublicSalonCatalog(args),getPublicSalonProfile(args).catch(error=>{if(error.code==="CUSTOMER_DIRECTORY_NOT_READY")return undefined;throw error;})]);
    if(!current())return;
    if(profile===null)throw new Error("Esta unidade não está mais publicada.");
    if(profile&& (profile.org_id!==salon.org_id||profile.branch_id!==salon.branch_id))throw new Error("Unidade indisponível.");
    salonDetailState.catalog=catalog;salonDetailState.profile=profile||null;salonDetailState.profileUnavailable=profile===undefined;
  } catch (error) {
    if(!current())return;
    salonDetailState.error = error?.message || "Não foi possível carregar o catálogo deste salão.";
  } finally {
    if(current()){salonDetailState.loading=false; if(activePage==="salon-detail")renderApp();}
  }
}

/** Carrega favoritos da identidade global sem bloquear a navegação se o módulo estiver em ativação. */
/** Consulta a carteira sem manter dados da identidade anterior. */
async function loadPrivacyRequests(){
 const epoch=sessionEpoch,rev=++privacyRevision,current=()=>isCurrent(epoch)&&rev===privacyRevision;
 privacyState={requests:[],loading:privacyAvailable,error:""};if(activePage==="privacy")renderApp();if(!privacyAvailable)return;
 try{const requests=await listPrivacyRequests({client:supabase});if(current())privacyState.requests=requests;}catch(error){if(current())privacyState.error=error.message;}
 finally{if(current()){privacyState.loading=false;if(activePage==="privacy")renderApp();}}
}
async function loadCouponWallet(){
 const epoch=sessionEpoch,rev=++walletRevision,current=()=>isCurrent(epoch)&&rev===walletRevision;
 walletState={...walletState,offers:[],history:[],loading:true,error:""};if(activePage==="coupon-wallet")renderApp();
 try{const result=await fetchCouponWallet({client:supabase});if(current())walletState={...walletState,...result};}catch(error){if(current())walletState.error=error.message;}
 finally{if(current()){walletState.loading=false;if(activePage==="coupon-wallet")renderApp();}}
}
async function loadFavorites() {
  const epoch=sessionEpoch;
  favoritesState = { ...favoritesState, loading: true, error: "" };
  if(activePage==="favorites")renderApp();
  try {
    const items = await listFavorites({client:supabase});
    if(!isCurrent(epoch))return;
    favoritesState.items=items;
    favoriteOrgIds = new Set(favoritesState.items.map(item=>item.org_id));
  } catch (error) {
    if(!isCurrent(epoch))return;
    favoritesState.items = [];
    favoriteOrgIds = new Set();
    favoritesState.error = error?.message || "Não foi possível carregar seus favoritos.";
  } finally {
    if(!isCurrent(epoch))return;
    favoritesState.loading = false;
    if (activePage === "favorites") renderApp();else updateHomeHighlights();
  }
}

/** Consulta indicadores reais de relacionamento, descartando respostas de sessões anteriores. */
async function loadLoyalty(){
  const epoch=sessionEpoch,userId=currentUserId,request=++loyaltyRequest;
  const current=()=>isCurrent(epoch)&&currentUserId===userId&&request===loyaltyRequest;
  loyaltyState={items:[],loading:true,error:""};
  if(activePage==="loyalty")renderApp();
  try{
    const items=await getMyLoyaltyOverview({client:supabase,expectedUserId:userId});
    if(current())loyaltyState.items=items;
  }catch(error){
    if(current())loyaltyState.error=error?.message||"Não foi possível consultar o histórico.";
  }finally{
    if(current()){
      loyaltyState.loading=false;
      if(activePage==="loyalty")renderApp();
    }
  }
}

/** Carrega notificações internas da cliente, mantendo a tela em estado seguro quando a migration não existe. */
/** Atualiza somente o sino; não remonta formulários de agendamento ou cadastro. */
async function refreshUnread({force=false}={}){
 if(!currentUserId||!isCustomerRegistrationComplete(profileState)||(!force&&unreadPending))return;
 const epoch=sessionEpoch,revision=++unreadRevision;unreadPending=true;
 try{const count=await countUnreadNotifications({client:supabase});if(isCurrent(epoch)&&revision===unreadRevision){unreadCount=count;updateCustomerBell(root,count);}}
 catch{/* Mantém última contagem conhecida; erro não significa zero. */}
 finally{if(isCurrent(epoch)&&revision===unreadRevision)unreadPending=false;}
}
async function loadNotifications({silent=false}={}) {
  if(notificationsState.loading)return;
  const epoch=sessionEpoch;
  const previous=JSON.stringify(notificationsState.items),previousError=notificationsState.error;
  notificationsState = { ...notificationsState, loading: true, error: "" };
  if(activePage==="notifications"&&!silent)renderApp();
  try {
    const items = await listNotifications({client:supabase,limit:50});
    if(!isCurrent(epoch))return;
    notificationsState.items=items;
  } catch (error) {
    if(!isCurrent(epoch))return;
    if(silent){notificationsState.error=previousError;return;}
    notificationsState.items = [];
    notificationsState.error = error?.message || "Não foi possível carregar notificações.";
  } finally {
    if(!isCurrent(epoch))return;
    notificationsState.loading = false;
    await refreshUnread({force:true});
    if (isCurrent(epoch)&&activePage === "notifications"&&(!silent||previous!==JSON.stringify(notificationsState.items)||previousError!==notificationsState.error)) renderApp();
  }
}

/**** Carrega o histórico vinculado à identidade atual e mantém estados de carregamento/erro. */
async function loadAppointments() {
  const epoch=sessionEpoch,request=++appointmentsRequest;
  const current=()=>isCurrent(epoch)&&request===appointmentsRequest;
  appointmentChange=null;changeOptions=[];
  appointmentsState={...appointmentsState,loading:true,error:""};
  if(activePage==="appointments")renderApp();
  try{
    const [own,guests]=await Promise.all([fetchMyCustomerAppointments({client:supabase,details:true}),listGuestBookings({client:supabase})]);
    const items=[...new Map([...own,...guests].map(row=>[row.appointment_id,row])).values()].sort((a,b)=>Date.parse(b.starts_at)-Date.parse(a.starts_at));
    if(!current())return;
    appointmentsState.items=items;
    // Falha nas opções de alteração não impede a leitura do histórico.
    try{const options=await fetchAppointmentChangeOptions({client:supabase});if(current())changeOptions=options;}
    catch{if(current())changeOptions=[];}
  }catch(error){
    if(current()){appointmentsState.items=[];appointmentsState.error=error?.message||"Não foi possível carregar seus agendamentos.";}
  }finally{
    if(current()){appointmentsState.loading=false;if(activePage==="appointments")renderApp();}
  }
}

/** Executa ações da interface com bloqueio contra cliques repetidos e mensagens seguras. */
/** Resolve apenas aviso pertencente à conta autenticada e mostra o atendimento correspondente. */
async function openCustomerNotice(id){
 if(!validNoticeId(id))return;
 const epoch=sessionEpoch,notice=await getMyNotification({client:supabase,notificationId:id});requireCurrent(epoch);
 if(notice?.kind==="coupon_available"){
  const coupon=await getMyNotifiedCoupon({client:supabase,notificationId:id});requireCurrent(epoch);
  notifiedCoupon=coupon;activePage="notified-coupon";renderApp();
  await markNotificationRead({client:supabase,notificationId:id});requireCurrent(epoch);await refreshUnread({force:true});return;
 }
 if(!notice?.appointment_id){activePage="notifications";await loadNotifications();requireCurrent(epoch);renderApp();setNotice("Aviso indisponível ou sem agendamento associado.");return;}
 focusedAppointment=notice.appointment_id;activePage="appointments";await loadAppointments();requireCurrent(epoch);renderApp();
 if(appointmentsState.items.some(row=>row.appointment_id===focusedAppointment)){await markNotificationRead({client:supabase,notificationId:id});requireCurrent(epoch);await refreshUnread({force:true});}
}
async function runAction(action, button = null) {
  if (busy) return;
  if(groupBooking.uncertain&&!["appointment-history-tab","apply-appointment-filters","clear-appointment-filters","show-all-appointments","check-group-request","abandon-group-request","confirm-group-booking","toggle-platform-theme","home-appointments","resume-group-booking","reload-appointments","sign-out","lock-customer-access"].includes(action)){setNotice("Confirme novamente a seleção pendente antes de sair da vitrine.","error");return;}
  if(action==="retry-customer-session"){await clientSession.retry();return;}
  if(!sessionVerified&&currentUserId&&action!=="sign-out")return;
  if(!currentUserId&&!["google","passkey","create-customer-account","back-to-customer-login","recover-customer-pin","recover-customer-pin-key","customer-wa-send-recover","customer-wa-send-enroll","customer-pin-login","customer-pin-enroll","customer-pin-recover"].includes(action))return;
  const epoch=sessionEpoch,userId=currentUserId;
  busy = true;
  if (button) button.disabled = true;
  const finishAction=beginCustomerAction(button,action);
  if(["customer-pin-login","customer-pin-enroll","customer-pin-recover","customer-wa-send-recover","customer-wa-send-enroll","save-profile"].includes(action))setNotice("");
  try {
    if(action==="create-customer-account"){root.innerHTML=renderCustomerEnrollmentView({available:pinAccess.configured,otp:await pinAccess.otpStatus()});}
    else if(action==="recover-customer-pin"){root.innerHTML=renderCustomerPinRecoveryView({available:pinAccess.configured,otp:await pinAccess.otpStatus()});}
    else if(action==="recover-customer-pin-key"){root.innerHTML=renderCustomerPinRecoveryView({available:pinAccess.configured});}
    else if(action==="customer-wa-send-recover"||action==="customer-wa-send-enroll"){
     const purpose=action.endsWith("recover")?"recover":"enroll",form=root.querySelector(purpose==="recover"?"[data-pin-recovery-form]":"[data-enrollment-form]");
     if(!form)return;
     const sent=await otpController.send(form,purpose,phone=>pinAccess.otpStart(phone,purpose));
     if(sent)setNotice("Solicitação recebida. Se o número estiver apto, confira seu WhatsApp. O recebimento depende da entrega da mensagem.","info");
    }
    else if(action==="customer-pin-login"){const form=root.querySelector("[data-pin-login-form]");if(!form||!pinAccess.configured)return;await pinAccess.login({phone:form.elements.phone.value,pin:readPinInputs(form,"pin"),showRecovery:form.elements.showRecovery?.checked===true});}
    else if(action==="customer-pin-enroll"){const form=root.querySelector("[data-enrollment-form]");if(!form||!pinAccess.configured)return;await pinAccess.enroll(readCustomerEnrollment(form));}
    else if(action==="customer-pin-recover"){const form=root.querySelector("[data-pin-recovery-form]");if(!form||!pinAccess.configured)return;const input=readCustomerPinRecovery(form);if(form.elements.code)await pinAccess.otpRecover(input);else await pinAccess.recover(input);}
    else if(action==="back-to-customer-login"){renderLogin();}
    else if (action === "google") await signInWithGoogle();
    else if(action==="link-customer-google"){await linkCustomerGoogle();requireCurrent(epoch);}
    else if(action==="retry-customer-registration"){await loadProfile();requireCurrent(epoch);root.innerHTML="";renderApp();}
    else if (action === "passkey") await signInWithPasskey();
    else if(action==="security"){activePage="security";renderApp();}
    else if(action==="customer-settings"){activePage="customer-settings";renderApp();}
    else if(action==="privacy"){activePage="privacy";await loadPrivacyRequests();requireCurrent(epoch);}
    else if(action==="request-customer-privacy"){
      if(!privacyAvailable||activePage!=="privacy")return;
      const kind=button?.dataset.kind;if(!Object.hasOwn(PRIVACY_KINDS,kind))return;
      if(!await askCustomerConfirmation({title:kind==="deletion"?"Solicitar exclusão":"Solicitação de privacidade",message:kind==="deletion"?"A conta e os agendamentos não serão excluídos automaticamente.":"Deseja registrar esta solicitação?",confirmLabel:"Registrar",danger:kind==="deletion"}))return;requireCurrent(epoch);
      await requestPrivacy({client:supabase,kind});requireCurrent(epoch);await loadPrivacyRequests();requireCurrent(epoch);setNotice("Solicitação registrada. Consulte o protocolo na lista.","success");
    }else if(action==="clear-customer-location"){
      homeSearch.cancel();directoryRequest++;locationCoordinates=null;locationLabel="Ative a localização ou escolha sua cidade";directoryState={items:[],loading:false,error:"",query:""};
      saveLocalSettings({defaultCity:null,defaultNeighborhood:null});
      try{const remote=await saveRemoteSettings({client:supabase,patch:{defaultCity:null,defaultNeighborhood:null}});requireCurrent(epoch);if(remote.defaultCity!==null||remote.defaultNeighborhood!==null)throw Error("remote");}
      catch(error){requireCurrent(epoch);renderApp();throw new Error("Localização limpa neste aparelho. Não foi possível confirmar a remoção da região sincronizada.");}
      renderApp();setNotice("Localização e região padrão removidas.","success");
    }else if(action==="clear-customer-cache"){clearTemporaryCache();setNotice("Dados temporários limpos.","success");}
    else if (action === "register-passkey") {
      await registerPasskey();
      requireCurrent(epoch);
      renderApp();
      setNotice("Chave de acesso cadastrada com sucesso.", "success");
    } else if(action==="enable-customer-push"){
      await customerPush.enable(userId,()=>isCurrent(epoch));requireCurrent(epoch);renderApp();setNotice("Notificações ativadas.","success");
    } else if(action==="disable-customer-push"){
      await customerPush.disable();requireCurrent(epoch);renderApp();setNotice("Notificações desativadas.","success");
    } else if(action==="open-customer-notification"){
      await openCustomerNotice(button?.dataset.notificationId);
    } else if(action==="show-all-appointments"){focusedAppointment=null;appointmentFilters={...emptyAppointmentFilters(),tab:"all"};renderApp();
    } else if(action==="appointment-history-tab"){const tab=button?.dataset.tab;if(!["upcoming","history","all"].includes(tab))return;appointmentFilters={...appointmentFilters,tab};appointmentChange=null;renderApp();
    } else if(action==="apply-appointment-filters"){const form=root.querySelector("[data-appointment-filters]");if(!form)return;const status=form.querySelector("[name=status]")?.value||"",salon=form.querySelector("[name=salon]")?.value||"",date=form.querySelector("[name=date]")?.value||"";appointmentFilters={...appointmentFilters,status:Object.hasOwn(STATUS_LABELS,status)?status:"",salon,date:/^\d{4}-\d{2}-\d{2}$/.test(date)?date:""};appointmentChange=null;renderApp();
    } else if(action==="clear-appointment-filters"){appointmentFilters={...emptyAppointmentFilters(),tab:appointmentFilters.tab};appointmentChange=null;renderApp();
    } else if(action==="lock-customer-access"){
      // O bloqueio é encerramento real da sessão web, não um PIN que apenas esconde o DOM.
      lockNotice=pinAccess.configured?"Acesso bloqueado. Entre novamente com WhatsApp e PIN no aparelho autorizado.":"Acesso bloqueado. Entre novamente com Google ou sua chave de acesso.";
      try{
        await lockCustomerAccess({signOut:async()=>{await customerPush.disable().catch(()=>{});requireCurrent(epoch);await signOut();},releaseHold:holdState?.holdId?()=>cancelAppointmentHold(holdState.holdId):null,isCurrent:()=>isCurrent(epoch)});
        if(isCurrent(epoch)){currentSession=null;resetAccountState(null);renderLogin();}
      }catch(error){lockNotice="";throw error;}
      return;
    } else if (action === "sign-out") {
      if (holdState?.holdId) { try { await cancelAppointmentHold(holdState.holdId); } catch { /* A reserva expira no banco. */ } }
      requireCurrent(epoch);
      await customerPush.disable().catch(()=>{});requireCurrent(epoch);
      await signOut();
      if(isCurrent(epoch)){currentSession=null;resetAccountState(null);renderLogin();}
      return;
    } else if(action==="home-appointments"){focusedAppointment=null;activePage="appointments";renderApp();await loadAppointments();requireCurrent(epoch);
    } else if (action === "locate") {
      homeSearch.cancel();
      const position = await getCurrentPosition();
      requireCurrent(epoch);
      locationCoordinates = { latitude: position.latitude, longitude: position.longitude };
      locationLabel = "Localização obtida (precisão aproximada: " + Math.round(position.accuracy) + " m)";
      await loadPublicSalons();
      requireCurrent(epoch);
      renderApp();
      setNotice("Busca próxima atualizada. A localização permanece apenas na memória desta sessão até ser limpa ou você sair.", "success");
    } else if (action === "save-location") {
      homeSearch.cancel();
      const form = root.querySelector("[data-location-form]");
      const city = form?.elements.city.value.trim();
      const neighborhood = form?.elements.neighborhood.value.trim();
      if (!city || city.length < 2) throw new Error("Informe uma cidade válida.");
      saveLocalSettings({defaultCity: city, defaultNeighborhood: neighborhood || null});
      try { await saveRemoteSettings({client:supabase,patch:{defaultCity:city,defaultNeighborhood:neighborhood||null}}); } catch { /* A preferência local permanece disponível até a RPC remota ser implantada. */ }
      requireCurrent(epoch);
      locationCoordinates = null;
      locationLabel = neighborhood ? city + " · " + neighborhood : city;
      await loadPublicSalons();
      requireCurrent(epoch);
      renderApp();
      setNotice("Região padrão salva neste aparelho.", "success");
    } else if (action === "save-profile") {
      const form = root.querySelector("[data-profile-form]");
      const fullName = form?.elements.fullName.value || "";
      const phone = form?.elements.phone.value || "";
      const birthDate=form?.elements.birthDate.value||"";
      const wasRegistration=activePage==="registration";
      const updatedProfile=await updateMyProfile({ fullName, phone, birthDate,requireRegistration:true,email: profileState?.email || (currentSession?.user?.app_metadata?.customer_pin_only?null:currentSession?.user?.email) || null, avatarUrl: profileState?.avatarUrl || null },userId);
      requireCurrent(epoch);profileState=updatedProfile;
      renderApp();if(wasRegistration){void loadHomeOverview();void loadPublicSalons();}
      setNotice(wasRegistration?"Cadastro concluído com sucesso.":"Seus dados foram atualizados.", "success");
    } else if (action === "search-salons" || action === "retry-salon-search") {
      homeSearch.cancel();
      if (action === "search-salons") directoryState.query = root.querySelector("[data-salon-search] input[name=query]")?.value.trim() || "";
      await loadPublicSalons();
      requireCurrent(epoch);
    } else if (action === "open-salon") {
      const salon = directoryState.items.find(item => item.slug === button?.dataset.slug && item.branch_id === button?.dataset.branchId);
      if (!salon) throw new Error("Este salão não está mais disponível na busca. Atualize os resultados.");
      await loadSalonCatalog(salon);
      requireCurrent(epoch);
    } else if (action === "loyalty" || action === "reload-loyalty") {
      activePage="loyalty";
      await loadLoyalty();
      requireCurrent(epoch);
      renderApp();
    } else if (action === "back-profile") {
      activePage="profile";
      await loadProfile();
      requireCurrent(epoch);
      renderApp();
    } else if(action==="coupon-wallet"){activePage="coupon-wallet";await loadCouponWallet();requireCurrent(epoch);
    } else if(action==="coupon-wallet-tab"){if(!["offers","history"].includes(button?.dataset.tab))return;walletState.tab=button.dataset.tab;renderApp();
    } else if(action==="open-wallet-coupon"){const id=button?.dataset.notificationId;if(!walletState.offers.some(x=>x.notification_id===id&&x.coupon))return;await openCustomerNotice(id);requireCurrent(epoch);
    } else if(action==="wallet-appointment"){const id=button?.dataset.appointmentId;if(!walletState.history.some(x=>x.appointment_id===id))return;focusedAppointment=id;activePage="appointments";await loadAppointments();requireCurrent(epoch);renderApp();
    } else if(action==="favorite-search"){const input=root.querySelector("[data-favorite-search]");favoritesState.query=String(input?.value||"").trim().slice(0,120);renderApp();
    } else if (action === "favorites") {
      activePage = "favorites";
      await loadFavorites();
      requireCurrent(epoch);
      renderApp();
    } else if (action === "open-favorite") {
      const salon = favoritesState.items.find(item=>item.org_id===button?.dataset.orgId&&item.branch_id===button?.dataset.branchId);
      if(!salon)throw new Error("Esta unidade não está mais disponível nos seus favoritos.");
      await loadSalonCatalog(salon);
      requireCurrent(epoch);
    } else if (action === "toggle-favorite") {
      const orgId=button?.dataset.orgId||salonDetailState.salon?.org_id;
      if(!orgId)throw new Error("Não foi possível identificar o salão.");
      const wasFavorite=favoriteOrgIds.has(orgId);
      if(wasFavorite)await removeFavorite({client:supabase,orgId});
      else await addFavorite({client:supabase,orgId});
      requireCurrent(epoch);
      await loadFavorites();
      requireCurrent(epoch);
      renderApp();
      setNotice(wasFavorite?"Salão removido dos favoritos.":"Salão adicionado aos favoritos.","success");
    } else if (action === "remove-favorite") {
      const orgId=button?.dataset.orgId;
      if(!orgId)throw new Error("Não foi possível identificar o salão.");
      await removeFavorite({client:supabase,orgId});
      requireCurrent(epoch);
      await loadFavorites();
      requireCurrent(epoch);
      renderApp();
      setNotice("Salão removido dos favoritos.","success");
    } else if(action==="toggle-notification-preference"){
      const key=button?.dataset.preference;
      if(!["reminders","appointmentChanges","coupons","promotions"].includes(key))throw new Error("Preferência inválida.");
      const next=notificationPreferences[key]!==true;
      const remote=await saveRemoteSettings({client:supabase,patch:{[key]:next}});requireCurrent(epoch);
      if(remote[key]!==next)throw new Error("Não foi possível confirmar a preferência.");
      notificationPreferences={...notificationPreferences,...remote};
      try{saveLocalSettings(remote);}catch{/* servidor confirmou; preferências em memória permanecem */}
      renderApp();setNotice("Preferência salva.","success");
    } else if (action === "notifications") {
      activePage = "notifications";renderApp();
      await loadNotifications();
      requireCurrent(epoch);
      renderApp();
    } else if (action === "mark-notification-read") {
      await markNotificationRead({client:supabase,notificationId:button?.dataset.notificationId});
      requireCurrent(epoch);
      await loadNotifications();
      requireCurrent(epoch);
      renderApp();
    } else if (action === "mark-all-notifications-read") {
      await markAllNotificationsRead({client:supabase});
      requireCurrent(epoch);
      await loadNotifications();
      requireCurrent(epoch);
      renderApp();
      setNotice("Todas as notificações foram marcadas como lidas.","success");
    } else if (action === "back-profile") {
      activePage = "profile";
      await loadProfile();
      requireCurrent(epoch);
      renderApp();
    } else if (action === "back-home") {
      activePage = "home";
      renderApp();void loadHomeOverview();void loadPublicSalons();
    } else if(action==="jump-salon-booking"){
      if(!salonDetailState.catalog.length)return;
      const id=button?.dataset.serviceId;
      if(holdState?.holdId){await cancelAppointmentHold(holdState.holdId);requireCurrent(epoch);holdState=null;}
      bookingRecipient={kind:"self"};
      slotsState={serviceId:salonDetailState.catalog.some(row=>row.service_id===id)?id:null,professionalId:null,date:"",items:[],loading:false,error:""};
      couponState={serviceId:null,code:"",preview:null,loading:false,error:""};
      activePage="booking";renderApp();window.scrollTo(0,0);
    } else if(action==="back-salon-profile"){
      if(groupBooking.uncertain)return;
      if(holdState?.holdId){await cancelAppointmentHold(holdState.holdId);requireCurrent(epoch);holdState=null;}
      if(groupBooking.items.length&&!await askCustomerConfirmation({title:"Sair do agendamento?",message:"Os serviços selecionados serão removidos da seleção.",confirmLabel:"Sair",cancelLabel:"Continuar agendando"}))return;requireCurrent(epoch);
      groupBooking=emptyGroup();bookingRecipient={kind:"self"};activePage="salon-detail";renderApp();window.scrollTo(0,0);
    } else if(["booking-self","booking-guest","booking-edit-guest","booking-save-guest"].includes(action)){
      if(activePage!=="booking"||holdState||groupBooking.uncertain)return;
      if(action==="booking-self")bookingRecipient={kind:"self"};
      else if(action==="booking-guest"){if(groupBooking.enabled)return;bookingRecipient={kind:"guest",ready:false};}
      else if(action==="booking-edit-guest")bookingRecipient={...bookingRecipient,ready:false};
      else {
       bookingRecipient=validateGuestRecipient({name:root.querySelector('[name="guestName"]')?.value,phone:root.querySelector('[name="guestPhone"]')?.value});
      }
      renderApp();
    } else if(action==="booking-pick-service"){
      if(activePage!=="booking"||holdState||groupBooking.uncertain)return;
      const id=button?.dataset.serviceId;if(!salonDetailState.catalog.some(row=>row.service_id===id))return;
      slotsState={serviceId:id,professionalId:null,date:"",items:[],loading:false,error:""};
      couponState={serviceId:null,code:"",preview:null,loading:false,error:""};renderApp();
    } else if(action==="booking-pick-professional"){
      if(activePage!=="booking"||holdState||groupBooking.uncertain)return;
      const id=button?.dataset.professionalId;if(!salonDetailState.catalog.some(row=>row.service_id===slotsState.serviceId&&row.professional_id===id))return;
      slotsState={...slotsState,professionalId:id,date:"",items:[],loading:false,error:""};renderApp();
    } else if(action==="booking-month"){
      if(activePage!=="booking"||holdState||groupBooking.uncertain)return;
      const today=bookingToday().slice(0,7),delta=Number(button?.dataset.delta);if(![-1,1].includes(delta))return;
      const next=shiftBookingMonth(slotsState.month||slotsState.date?.slice(0,7)||today,delta);
      if(next<today||next>shiftBookingMonth(today,12))return;
      slotsState={...slotsState,month:next,date:"",items:[],error:"",loading:false};renderApp();
    } else if(action==="booking-pick-day"){
      if(activePage!=="booking"||holdState||groupBooking.uncertain||!slotsState.professionalId)return;
      const date=button?.dataset.date||"",today=bookingToday(),month=slotsState.month||slotsState.date?.slice(0,7)||today.slice(0,7);
      if(!bookingMonthDays(month,today).days.some(d=>d.date===date&&!d.past))return;
      const serviceId=slotsState.serviceId,professionalId=slotsState.professionalId;
      slotsState={...slotsState,month,date,items:[],loading:true,error:""};renderApp();
      try{const items=await getCustomerAvailableSlots({orgId:salonDetailState.salon.org_id,branchId:salonDetailState.salon.branch_id,serviceId,professionalId,date,intervalMinutes:15});requireCurrent(epoch);slotsState.items=items;}
      catch(error){if(isCurrent(epoch))slotsState.error=error?.message||"Não foi possível consultar horários.";}
      finally{if(isCurrent(epoch)){slotsState.loading=false;renderApp();}}
    } else if (action === "validate-coupon") {
      const serviceId=button?.dataset.serviceId;
      const card=serviceId?root.querySelector('[data-service-card="'+CSS.escape(serviceId)+'"]'):null;
      const code=card?.querySelector('input[name="couponCode"]')?.value.trim().toUpperCase()||"";
      if(!serviceId||!salonDetailState.salon||!card)throw new Error("Selecione um serviço válido.");
      if(!code)throw new Error("Digite o código do cupom.");
      couponState={serviceId,code,preview:null,loading:true,error:""};
      renderApp();
      try {
        const preview=await validatePublicCoupon({
          client:supabase,orgId:salonDetailState.salon.org_id,
          branchId:salonDetailState.salon.branch_id,serviceId,code
        });
        requireCurrent(epoch);couponState.preview=preview;

      } catch(error) {
        if(!isCurrent(epoch))return;
        couponState.error=error?.message||"Não foi possível validar o cupom.";
      } finally {
        if(isCurrent(epoch)){couponState.loading=false;renderApp();if(couponState.preview)setNotice("Cupom válido. O desconto será reservado junto com o horário.","success");}
      }
    } else if (action === "view-slots") {
      const serviceId = button?.dataset.serviceId;
      if(couponState.serviceId!==serviceId)couponState={serviceId:null,code:"",preview:null,loading:false,error:""};
      const card = serviceId ? root.querySelector('[data-service-card="' + CSS.escape(serviceId) + '"]') : null;
      const date = card?.querySelector('[name="date"]')?.value || "";
      const professionalId = card?.querySelector('[name="professionalId"]')?.value || null;
      if(!serviceId||!salonDetailState.salon||!card)throw new Error("Selecione um serviço válido.");
      if (!date) throw new Error("Escolha a data para consultar os horários.");
      slotsState = { serviceId, items: [], loading: true, error: "", date,professionalId,month:date.slice(0,7) };
      renderApp();
      try {
        const items=await getCustomerAvailableSlots({
          orgId: salonDetailState.salon.org_id, branchId: salonDetailState.salon.branch_id,
          serviceId, professionalId, date, intervalMinutes: 15
        });
        requireCurrent(epoch);slotsState.items=items;
      } catch (error) {
        if(!isCurrent(epoch))return;
        slotsState.error = error?.message || "Não foi possível consultar horários.";
      } finally {
        if(isCurrent(epoch)){slotsState.loading=false;renderApp();}
      }
    } else if(action==="resume-group-booking"){
      if(groupBooking.uncertain&&salonDetailState.salon){activePage="booking";renderApp();root.querySelector("[data-group-summary]")?.scrollIntoView({block:"start"});}
    } else if(action==="check-group-request"||action==="abandon-group-request"){
      if(!pendingGroupRequest)return;
      const abandon=action==="abandon-group-request",requestId=pendingGroupRequest;
      if(abandon&&!await askCustomerConfirmation({title:"Encerrar solicitação?",message:"Se já estiver confirmada, os serviços agendados serão mantidos.",confirmLabel:"Encerrar",danger:true}))return;requireCurrent(epoch);
      const result=await resolveCustomerGroupBooking({client:supabase,requestId,abandon});requireCurrent(epoch);
      if(result.status==="not_found"){setNotice("A confirmação ainda não foi encontrada. Você pode verificar novamente ou encerrar a solicitação pendente.");return;}
      try{forgetGroupRequest(userId,requestId);}catch{/* resultado confirmado; eventual marcador será consultado novamente */}
      pendingGroupRequest=null;groupBooking=emptyGroup();activePage="appointments";await loadAppointments();requireCurrent(epoch);renderApp();
      setNotice(result.status==="confirmed"?"A solicitação foi confirmada. Confira os serviços na agenda.":"Solicitação pendente encerrada. Você pode escolher novos horários.","success");
    } else if(action==="toggle-group-booking"){
      if(pendingGroupRequest){activePage="appointments";await loadAppointments();requireCurrent(epoch);renderApp();setNotice("Confira a solicitação anterior antes de iniciar outra.");return;}
      if(!groupBookingAvailable||holdState||groupBooking.uncertain)return;
      if(bookingRecipient.kind==="guest")return;
      if(groupBooking.enabled&&groupBooking.items.length&&!await askCustomerConfirmation({title:"Limpar seleção?",message:"Nenhum horário foi reservado. Você poderá escolher os serviços novamente.",confirmLabel:"Limpar seleção"}))return;requireCurrent(epoch);
      groupBooking={...emptyGroup(),enabled:!groupBooking.enabled};renderApp();
    } else if(action==="remove-group-service"){
      if(!groupBooking.enabled||groupBooking.uncertain)return;
      const index=Number(button?.dataset.index);
      if(!Number.isInteger(index)||index<0||index>=groupBooking.items.length)return;
      groupBooking.items=groupBooking.items.filter((_,i)=>i!==index);groupBooking.requestId=null;renderApp();
    } else if(action==="add-group-service"){
      if(!groupBookingAvailable||!groupBooking.enabled||groupBooking.uncertain||holdState)return;
      const rawIndex=button?.dataset.slotIndex,index=rawIndex==null||rawIndex.trim()===""?NaN:Number(rawIndex);
      const card=slotsState.serviceId?root.querySelector('[data-service-card="'+CSS.escape(slotsState.serviceId)+'"]'):null;
      const {slot,couponCode}=validateBookingSelection({index,slotsState,date:card?.querySelector('[name="date"]')?.value,professionalId:card?.querySelector('[name="professionalId"]')?.value,enteredCode:card?.querySelector('input[name="couponCode"]')?.value.trim().toUpperCase()||"",couponState});
      const service=salonDetailState.catalog.find(row=>row.service_id===slotsState.serviceId);
      groupBooking.items=addGroupSelection(groupBooking.items,{service,slot,date:slotsState.date,couponCode,couponPreview:couponState.preview});groupBooking.requestId=null;
      slotsState={serviceId:null,items:[],loading:false,error:"",date:""};couponState={serviceId:null,code:"",preview:null,loading:false,error:""};
      renderApp();setNotice("Serviço adicionado à seleção. Escolha os demais horários.","success");
      root.querySelector("[data-group-summary]")?.scrollIntoView({block:"start"});
    } else if(action==="confirm-group-booking"){
      if(!groupBookingAvailable||!groupBooking.enabled||groupBooking.items.length<2||holdState||!salonDetailState.salon)return;
      if(!groupBooking.requestId)groupBooking.requestId=crypto.randomUUID();
      rememberGroupRequest(userId,groupBooking.requestId);pendingGroupRequest=groupBooking.requestId;
      const requestId=groupBooking.requestId;
      try{
        await bookCustomerServiceGroup({client:supabase,orgId:salonDetailState.salon.org_id,branchId:salonDetailState.salon.branch_id,requestId:groupBooking.requestId,items:groupBooking.items});
        requireCurrent(epoch);
      }catch(error){if(isCurrent(epoch)){groupBooking.uncertain=!!error.uncertain;if(!error.uncertain){try{forgetGroupRequest(userId,requestId);}catch{}pendingGroupRequest=null;groupBooking.requestId=null;}}throw error;}
      try{forgetGroupRequest(userId,requestId);}catch{}pendingGroupRequest=null;groupBooking=emptyGroup();activePage="appointments";await loadAppointments();requireCurrent(epoch);renderApp();setNotice("Todos os serviços foram agendados com sucesso.","success");
    } else if (action === "create-hold") {
      if(activePage!=="booking")return;
      if(bookingRecipient.kind==="guest"&&(!guestBookingAvailable||!bookingRecipient.ready))throw new Error("Complete os dados da pessoa que será atendida.");
      if(pendingGroupRequest)throw new Error("Confira a solicitação anterior na agenda antes de marcar outro horário.");
      if(groupBooking.enabled)throw new Error("Conclua ou limpe a seleção de múltiplos serviços.");
      const rawIndex=button?.dataset.slotIndex;
      const index=rawIndex==null||rawIndex.trim()===""?NaN:Number(rawIndex);
      const serviceCard=slotsState.serviceId?root.querySelector('[data-service-card="'+CSS.escape(slotsState.serviceId)+'"]'):null;
      const {slot,couponCode}=validateBookingSelection({index,slotsState,date:serviceCard?.querySelector('[name="date"]')?.value,professionalId:serviceCard?.querySelector('[name="professionalId"]')?.value,enteredCode:serviceCard?.querySelector('input[name="couponCode"]')?.value.trim().toUpperCase()||"",couponState});
      if (holdState?.holdId) { await cancelAppointmentHold(holdState.holdId); requireCurrent(epoch);holdState=null; }
      const createdHold = await createAppointmentHold({
        orgId: salonDetailState.salon.org_id, branchId: salonDetailState.salon.branch_id,
        professionalId: slot.professional_id, serviceId: slotsState.serviceId, startsAt: slot.starts_at,
        couponCode
      });
      requireCurrent(epoch);
      holdState = {
        ...createdHold,
        startsAt:slot.starts_at,professionalName:slot.professional_name,
        orgId: salonDetailState.salon.org_id,
        branchId: salonDetailState.salon.branch_id,
        serviceId: slotsState.serviceId,recipient:{...bookingRecipient}
      };
      renderApp();
      setNotice("Horário reservado temporariamente. Confirme antes do vencimento.", "success");
    } else if (action === "confirm-booking") {
      if (!holdState?.holdId) throw new Error("A reserva temporária não está mais disponível.");
      if(isHoldExpired(holdState)){
        holdState=null;renderApp();throw new Error("Sua reserva expirou. Consulte os horários novamente.");
      }
      if (!String(profileState?.fullName || "").trim() || profileState.fullName.trim()==="Cliente") {
        activePage = "profile";
        await loadProfile();
      requireCurrent(epoch);
        renderApp();
        setNotice("Complete seu nome no perfil antes de confirmar o agendamento.", "info");
        return;
      }
      if(holdState.recipient?.kind==="guest")await confirmGuestBooking({client:supabase,holdId:holdState.holdId,recipient:holdState.recipient});
      else await confirmAppointmentHold(holdState.holdId);
      requireCurrent(epoch);
      holdState = null;bookingRecipient={kind:"self"};
      activePage = "appointments";
      await loadAppointments();
      requireCurrent(epoch);
      renderApp();
      setNotice("Agendamento confirmado com sucesso.", "success");
    } else if (action === "cancel-hold") {
      const cancelled = holdState?.holdId ? await cancelAppointmentHold(holdState.holdId) : false;
      requireCurrent(epoch);holdState = null;
      renderApp();
      setNotice(cancelled ? "Reserva temporária cancelada." : "A reserva já estava encerrada ou havia expirado.", cancelled ? "success" : "info");
    } else if (action === "open-cancel-appointment" || action === "open-reschedule-appointment" || action==="open-confirm-appointment") {
      const id=button?.dataset.appointmentId;
      appointmentChange=prepareAppointmentChange({id,items:appointmentsState.items,options:changeOptions,action:action==="open-cancel-appointment"?"cancel":action==="open-confirm-appointment"?"confirm":"reschedule"});
      renderApp();
    } else if(action==="close-appointment-change"){
      appointmentChange=null;renderApp();
    } else if(action==="load-reschedule-slots"){
      const change=appointmentChange;
      if(change?.action!=="reschedule")return;
      const date=root.querySelector('input[name="rescheduleDate"]')?.value||"";
      if(!date)throw new Error("Escolha uma data.");
      Object.assign(change,{date,slots:[],newStart:null,loading:true,error:"",searched:false});renderApp();
      try{
        const slots=await fetchRescheduleSlots({client:supabase,appointmentId:change.appointmentId,date});
        if(isCurrent(epoch)&&appointmentChange===change)Object.assign(change,{slots,searched:true});
      }catch(error){
        if(isCurrent(epoch)&&appointmentChange===change)change.error=error.message;
      }finally{
        if(isCurrent(epoch)&&appointmentChange===change){change.loading=false;renderApp();}
      }
    } else if(action==="select-reschedule-slot"){
      appointmentChange.newStart=selectRescheduleStart(appointmentChange,button?.dataset.slotIndex,root.querySelector('input[name="rescheduleDate"]')?.value);renderApp();
    } else if(action==="submit-appointment-change"){
      const change=appointmentChange;
      if(!change)throw new Error("Selecione um agendamento.");
      if(change.action==="reschedule"&&(!change.newStart||root.querySelector('input[name="rescheduleDate"]')?.value!==change.date))throw new Error("Consulte e selecione o novo horário.");
      await changeCustomerAppointment({client:supabase,appointmentId:change.appointmentId,action:change.action,expectedStart:change.expectedStart,newStart:change.newStart});
      requireCurrent(epoch);appointmentChange=null;
      await loadAppointments();requireCurrent(epoch);
      setNotice(change.action==="cancel"?"Agendamento cancelado.":change.action==="confirm"?"Agendamento confirmado.":"Agendamento reagendado.","success");
    } else if (action === "reload-appointments") {
      await loadAppointments();
      requireCurrent(epoch);
    } else if (action === "toggle-platform-theme") {
      const next = nextPlatformTheme(document.documentElement.dataset.theme);
      saveLocalSettings({theme: next});
      applyTheme();
      try { await saveRemoteSettings({client:supabase,patch:{theme:next}}); } catch { /* O tema local continua funcionando sem sincronização remota. */ }
      // Alteração apenas visual: preserva campos e navegação, sem renderização.
      requireCurrent(epoch);
    } else if (action === "profile") {
      activePage = "profile";
      await loadProfile();
      requireCurrent(epoch);
      renderApp();
    } else if (action === "identity-links") {
      activePage = "identity-links";
      const requests=await listMyPendingIdentityLinks();
      requireCurrent(epoch);identityLinkRequests=requests;
      renderApp();
    } else if (action === "issue-identity-link-code") {
      const code=await issueMyLinkCode();requireCurrent(epoch);identityLinkCode=code;renderApp();
    } else if (action === "copy-identity-link-code") {
      if(!identityLinkCode||Date.parse(identityLinkCode.expiresAt)<=Date.now())throw new Error("Gere um novo código.");
      await navigator.clipboard.writeText(identityLinkCode.code);requireCurrent(epoch);setNotice("Código copiado.","success");
    } else if (action === "confirm-identity-link") {
      const requestId = button?.dataset.requestId;
      if (!requestId) throw new Error("Selecione uma solicitação válida para confirmar.");
      await confirmMyIdentityLink(requestId);
      requireCurrent(epoch);
      const requests=await listMyPendingIdentityLinks();
      requireCurrent(epoch);identityLinkRequests=requests;identityLinkCode=null;
      renderApp();
      setNotice("Vínculo confirmado. O acesso continua limitado aos dados deste salão.", "success");
    }
  } catch (error) {
    if(!isCurrent(epoch))return;
    const message = customerMessage(error,action);
    if (!currentSession){if(["customer-pin-login","customer-pin-enroll","customer-pin-recover","customer-wa-send-recover","customer-wa-send-enroll"].includes(action))setNotice(message,"error");else renderLogin(message);}
    else {
      // Mantém nome, WhatsApp e nascimento digitados após falha de validação.
      if(action!=="save-profile")renderApp();
      setNotice(message, "error");
    }
  } finally {
    finishAction();
    if(isCurrent(epoch)){busy=false;if(button?.isConnected)button.disabled=false;otpController.refresh();}
  }
}

const otpController=createOtpController(root);
bindClientEvents(root,runAction);
bindPinInputs(root);
root.addEventListener("input",event=>{if(activePage==="home"&&currentUserId&&event.target.matches("[data-salon-search] input[name=query]"))homeSearch.input(event.target.value);});

const clientSession=startClientSession({subscribeToAuthChanges,getCurrentUser,signOut,getUserId:()=>currentUserId,setVerified:value=>{sessionVerified=value;},setSession:session=>{currentSession=session;},resetAccountState,getEpoch:()=>sessionEpoch,isCurrent,requireCurrent,renderLogin,renderRetry:message=>{root.innerHTML=renderCustomerSessionRetryView(message);},renderLoading:()=>{root.innerHTML=renderCustomerSplash();},loadProfile,loadPublicSalons,loadFavorites,renderApp,afterReady:async()=>{
 const epoch=sessionEpoch;
 presentRecoveryKey();
 if(!isCustomerRegistrationComplete(profileState))return;
 if(pendingGroupRequest){activePage="appointments";await loadAppointments();requireCurrent(epoch);renderApp();}
 void refreshUnread({force:true});void loadHomeOverview();
 void customerPush.restore(currentUserId,()=>isCurrent(epoch)).catch(()=>{});
 const url=new URL(location.href),id=url.searchParams.get("notification");
 if(id){url.searchParams.delete("notification");history.replaceState(null,"",url.pathname+url.search);try{await openCustomerNotice(id);}catch{if(isCurrent(epoch)){activePage="notifications";renderApp();setNotice("Não foi possível abrir o aviso. Consulte suas notificações.");}}}
}});


/** Consulta periódica apenas com sessão completa e página visível; não interrompe ações. */
function refreshVisibleNotifications(){if(document.hidden||busy||!sessionVerified||!currentUserId||!isCustomerRegistrationComplete(profileState))return;if(activePage==="notifications")void loadNotifications({silent:true});else void refreshUnread();}
setInterval(refreshVisibleNotifications,30000);
document.addEventListener("visibilitychange",refreshVisibleNotifications);

/** Atualiza apenas páginas de leitura; não interrompe seleção de horários, HOLD ou filtros editados. QA primeiro. */
if(import.meta.env?.VITE_QA_BUILD==="true")installVisibleSync({root,getContext:()=>sessionVerified&&currentUserId?JSON.stringify([sessionEpoch,activePage,focusedAppointment]):null,eligible:()=>!busy&&!groupBooking.uncertain&&!appointmentChange&&!holdState&&isCustomerRegistrationComplete(profileState)&&((activePage==="appointments"&&!appointmentsState.loading)||(activePage==="home"&&!homeOverview.appointmentLoading&&!homeOverview.offersLoading)||(activePage==="loyalty"&&!loyaltyState.loading)),refresh:async current=>{
 const page=activePage;
 if(page==="appointments"){
  const revision=appointmentsRequest;
  const items=await fetchMyCustomerAppointments({client:supabase,details:true});
  const options=await fetchAppointmentChangeOptions({client:supabase}).catch(()=>[]);
  if(!current()||revision!==appointmentsRequest)return;
  if(JSON.stringify([items,options])!==JSON.stringify([appointmentsState.items,changeOptions])||appointmentsState.error){appointmentsState={items,loading:false,error:""};changeOptions=options;renderApp();}
 }else if(page==="home"){
  const revision=homeRevision,next=await fetchNextCustomerAppointment({client:supabase});
  if(current()&&revision===homeRevision&&(JSON.stringify(next)!==JSON.stringify(homeOverview.next)||homeOverview.appointmentError)){homeOverview={...homeOverview,next,appointmentError:false,appointmentLoading:false};updateHomeHighlights();}
 }else if(page==="loyalty"){
  const revision=loyaltyRequest,items=await getMyLoyaltyOverview({client:supabase,expectedUserId:currentUserId});
  if(current()&&revision===loyaltyRequest&&(JSON.stringify(items)!==JSON.stringify(loyaltyState.items)||loyaltyState.error)){loyaltyState={items,loading:false,error:""};renderApp();}
 }
}});

// Retorno nativo é processado após registrar a coordenação de sessão.
void bindGoogleNativeReturn(message=>setNotice(message,"error")).catch(()=>setNotice("Não foi possível preparar o acesso Google neste aparelho.","error"));
