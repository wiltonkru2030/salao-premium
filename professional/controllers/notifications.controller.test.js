/** Regressão de atualização silenciosa, deduplicação e isolamento de sessão da central profissional. */
import assert from "node:assert/strict";
import {createNotificationsController} from "./notifications.controller.js";
let epoch=1,renders=0,unread=0,shown=[],fail=false;
const item={id:"a",title:"Profissional cancelou",read_at:null},next={id:"b",title:"Cliente agendou",read_at:null};
let items=[item];
const state={role:"professional",orgId:"org",page:"Notificações",notifications:[],notificationsUnread:0,notificationsStatus:"idle",notificationsFilter:false};
const ctl=createNotificationsController({state,supabase:{rpc:async()=>fail?{error:{message:"offline"}}:{data:{items,unread_count:items.length}}},getEpoch:()=>epoch,render:()=>renders++,showNotice:()=>{},notificationsEnabled:true,updateUnread:n=>unread=n,onNewNotices:rows=>shown.push(...rows.map(x=>x.id))});
await ctl.loadNotifications();assert.equal(unread,1);assert.deepEqual(shown,[]);
const before=renders;await ctl.loadNotifications({silent:true});assert.equal(renders,before);
items=[next,item];await ctl.loadNotifications({silent:true});assert.deepEqual(shown,["b"]);assert.equal(unread,2);assert.equal(renders,before+1);
await ctl.loadNotifications({silent:true});assert.deepEqual(shown,["b"]);assert.equal(renders,before+1);
fail=true;await ctl.loadNotifications({silent:true});assert.equal(state.notificationsStatus,"ready");assert.equal(state.notifications.length,2);
fail=false;epoch++;items=[{id:"c",title:"Cliente cancelou",read_at:null}];await ctl.loadNotifications();assert.deepEqual(shown,["b"]);
console.log("Central profissional: atualização silenciosa e isolamento OK");
