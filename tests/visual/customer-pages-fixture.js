/** Matriz de páginas reais, sem autenticação, rede externa ou cadastros reais. */
import {renderCustomerEnrollmentView} from "../../cliente/ui/customerEnrollmentView.js";
import {renderCustomerPinRecoveryView} from "../../cliente/ui/customerPinRecoveryView.js";
import {createOtpController} from "../../cliente/ui/customerOtpController.js";
import {paintCustomerNotice} from "../../cliente/ui/customerFeedback.js";
import {askCustomerConfirmation} from "../../cliente/ui/customerConfirmation.js";
import {renderLoginView,renderCustomerSessionRetryView} from "../../cliente/ui/loginView.js";
import {renderCustomerRegistrationView} from "../../cliente/ui/customerRegistrationView.js";
import {renderCustomerProfileView} from "../../cliente/ui/customerProfileView.js";
import {renderCustomerSecurityView} from "../../cliente/ui/customerSecurityView.js";
import {renderCustomerSettings,renderCustomerPrivacy} from "../../cliente/ui/customerSettingsView.js";
import {renderHomeView} from "../../cliente/ui/homeView.js";
import {renderCustomerBookingView} from "../../cliente/ui/customerBookingView.js";
import {renderSalonDetailView} from "../../cliente/ui/salonDetailView.js";
import {renderAppointmentsView} from "../../cliente/ui/appointmentsView.js";
import {renderFavoritesView} from "../../cliente/ui/favoritesView.js";
import {renderNotificationsView} from "../../cliente/ui/notificationsView.js";
import {renderCouponWallet} from "../../cliente/ui/couponWalletView.js";
import {renderNotifiedCouponView} from "../../cliente/ui/notifiedCouponView.js";
import {renderIdentityLinkRequestsView} from "../../cliente/ui/identityLinkRequestsView.js";
import {renderLoyaltyView} from "../../cliente/ui/loyaltyView.js";
import {renderClientShell} from "../../cliente/ui/clientShell.js";
import {renderBottomNavigation} from "../../cliente/ui/bottomNavigation.js";
import {syncPlatformThemeToggle} from "../../src/components/platform-appearance.js";
const root=document.querySelector("#cliente-app"),profile={fullName:"Ana Maria QA",email:"qa@example.invalid",phone:"+5567999991234",birthDate:"2000-01-01"};
const salon={org_id:"org-qa",branch_id:"branch-qa",slug:"studio-qa",display_name:"Studio de Beleza QA",branch_name:"Centro",city:"Três Lagoas",state:"MS",description:"Vitrine de teste",business_hours:[{weekday:2,opens_at:"08:00",closes_at:"18:00"}]};
const row={...salon,service_id:"service-qa",service_name:"Corte e hidratação QA",duration_minutes:60,price:100,professional_id:"pro-qa",professional_name:"Profissional QA"};
const starts=new Date(Date.now()+86400000).toISOString(),ends=new Date(Date.now()+90000000).toISOString();
const ap={appointment_id:"ap-qa",org_id:salon.org_id,appointment_group_id:"group-qa",salon_name:salon.display_name,branch_name:salon.branch_name,service_name:row.service_name,professional_name:row.professional_name,starts_at:starts,ends_at:ends,created_at:starts,status:"confirmed",price:100,booking_source:"customer",creator_label:"Ana",timezone:"America/Campo_Grande"};
const coupon={title:"Oferta QA",code:"QA50",discount_type:"fixed",discount_value:50,minimum_amount:70,ends_at:ends,salon_name:salon.display_name,services:["Corte"]};
const routes={
 login:()=>renderLoginView("",{pinAvailable:true}),enrollment:()=>renderCustomerEnrollmentView({available:true,otp:true}),recovery:()=>renderCustomerPinRecoveryView({available:true,otp:true}),retry:()=>renderCustomerSessionRetryView("Confira a conexão."),registration:()=>renderCustomerRegistrationView({profile}),"registration-error":()=>renderCustomerRegistrationView(),
 home:()=>renderHomeView({fullName:profile.fullName,salons:[salon],highlights:{next:ap,favorites:[salon]}}),
 "salon-detail":()=>renderSalonDetailView({salon,profile:salon,catalog:[row],slots:{serviceId:row.service_id,date:starts.slice(0,10),items:[{starts_at:starts,professional_name:row.professional_name}]},groupBooking:{available:true,enabled:true,items:[{serviceName:row.service_name,professionalName:row.professional_name,starts_at:starts,expected_duration:60,expected_price:100}]}}),
 booking:()=>renderCustomerBookingView({salon,catalog:[row],slots:{serviceId:row.service_id,professionalId:row.professional_id,date:starts.slice(0,10),items:[{starts_at:starts}]},hold:{startsAt:starts,expiresAt:ends,finalAmount:100}}),
 "booking-guest-details":()=>renderCustomerBookingView({salon,catalog:[row],recipient:{kind:"guest",ready:false},guestAvailable:true}),
 "booking-guest-ready":()=>renderCustomerBookingView({salon,catalog:[row],slots:{serviceId:row.service_id,professionalId:row.professional_id,date:starts.slice(0,10),items:[{starts_at:starts}]},recipient:{kind:"guest",ready:true,name:"Pessoa QA",phone:"+5567999991234"},guestAvailable:true}),
 appointments:()=>renderAppointmentsView({appointments:[ap,{...ap,appointment_id:"ap-2",status:"completed"}],changeOptions:[{appointment_id:ap.appointment_id,can_confirm:true,can_cancel:true,can_reschedule:true}],filters:{tab:"all"}}),
 favorites:()=>renderFavoritesView({items:[salon,{...salon,branch_id:"branch-2",branch_name:"Unidade Sul"}]}),
 profile:()=>renderCustomerProfileView({profile}),
 security:()=>renderCustomerSecurityView(),
 "customer-settings":()=>renderCustomerSettings({settings:{defaultCity:"Três Lagoas"},hasLocation:true}),
 privacy:()=>renderCustomerPrivacy({available:true,requests:[{id:"protocol-qa",kind:"access",status:"pending",created_at:starts}]}),
 notifications:()=>renderNotificationsView({items:[{id:"n",title:"Agendamento confirmado",body:"Aviso QA",created_at:starts,appointment_id:"ap-qa"}],pushConfigured:true,preferences:{promotions:false}}),
 "notifications-loading":()=>renderNotificationsView({loading:true}),"notifications-error":()=>renderNotificationsView({error:"permission denied for table users"}),
 "coupon-wallet":()=>renderCouponWallet({offers:[{notification_id:"n",coupon}]}),
 "coupon-history":()=>renderCouponWallet({tab:"history",history:[{salon_name:salon.display_name,code:"QA50",original_amount:100,discount_amount:50,final_amount:50,redeemed_at:starts,appointment_id:"ap-qa"}]}),
 "notified-coupon":()=>renderNotifiedCouponView(coupon),
 "identity-links":()=>renderIdentityLinkRequestsView({linkCode:{code:"QA-LINK",expiresAt:ends},requests:[]}),
 loyalty:()=>renderLoyaltyView({items:[{salonName:salon.display_name,completedAppointments:3,paidOrders:2,totalPaid:100}]})
};
const guest=new Set(["login","enrollment","recovery","retry","registration","registration-error"]);
function show(route,theme){document.documentElement.dataset.theme=theme;root.innerHTML=guest.has(route)?routes[route]():renderClientShell(routes[route](),3);if(!guest.has(route))root.querySelector("[data-bottom-nav]").append(renderBottomNavigation(route==="coupon-history"?"coupon-wallet":route,()=>{}));syncPlatformThemeToggle(document);window.scrollTo(0,0);}
let otpNow=0;const otp=createOtpController(root,{now:()=>otpNow});
window.customerOtpFixture={send:(retryAfter=60)=>otp.send(root.querySelector("[data-enrollment-form]"),"enroll",async()=>({challenge:"00000000-0000-4000-8000-000000000001",expiresIn:600,retryAfter})),reject:(retryAfter)=>otp.send(root.querySelector("[data-enrollment-form]"),"enroll",async()=>{throw Object.assign(new Error("Limite de solicitações atingido."),{code:"PIN_RATE_LIMIT",retryAfter});}).catch(()=>false),advance:ms=>{otpNow+=ms;otp.refresh();}};
window.customerPagesFixture={routes:Object.keys(routes),show,guest:[...guest],notice:()=>paintCustomerNotice(root.querySelector("[data-notice]"),"Confira o código recebido.","error"),confirm:()=>askCustomerConfirmation({title:"Cancelar horário?",message:"O horário será liberado.",confirmLabel:"Cancelar horário",danger:true}).then(value=>window.confirmResult=value)};
