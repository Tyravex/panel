const test=require('node:test');
const assert=require('node:assert/strict');
const {defaultAlertManagement,emptyAlertRecipients,validateAlertManagement,alertRecipientDecision,alertChannelPolicy,createDefaultNotificationPreferences}=require('../dist/index.js');
const rule=(patch={})=>({event:'nodeOffline',enabled:true,severity:'error',recipientMode:'inherit',recipients:emptyAlertRecipients(),mandatoryRecipients:emptyAlertRecipients(),channels:{},repeatMinutes:60,notifyRecovery:true,escalation:[],...patch});
const person=(patch={})=>({id:42,active:true,roleIds:['ops'],permissions:['node:read'],...patch});
test('role, permission, individual and group selectors form a union, but never grant resource access',()=>{
 const config=defaultAlertManagement();config.defaultRecipients={...emptyAlertRecipients(),roleIds:['ops'],userIds:[43],groupIds:['team']};
 config.groups=[{id:'team',name:'Team',description:'',enabled:true,recipients:{roleIds:['backup'],userIds:[],excludedUserIds:[],permissions:[]}}];
 for(const candidate of [person(),person({id:43,roleIds:[]}),person({roleIds:['backup']})])assert.equal(alertRecipientDecision(candidate,'nodeOffline',[],config).selected,true);
 assert.equal(alertRecipientDecision(person({permissions:[]}), 'nodeOffline',[],config).reason,'permission');
 assert.equal(alertRecipientDecision(person({active:false}), 'nodeOffline',[],config).reason,'inactive');
 assert.equal(alertRecipientDecision(person({id:44,roleIds:[]}), 'nodeOffline',[],config).selected,false);
});
test('rule replace and exclusions override inherited recipients; mandatory center recipients still require RBAC',()=>{
 const config=defaultAlertManagement();config.defaultRecipients={...emptyAlertRecipients(),roleIds:['ops']};
 const replaced=rule({recipientMode:'replace',recipients:{...emptyAlertRecipients(),userIds:[44]}});
 assert.equal(alertRecipientDecision(person(),'nodeOffline',[],config,replaced).selected,false);
 replaced.recipients.userIds=[42];replaced.recipients.excludedUserIds=[42];
 assert.equal(alertRecipientDecision(person(),'nodeOffline',[],config,replaced).reason,'excluded');
 replaced.mandatoryRecipients.userIds=[42];assert.equal(alertRecipientDecision(person(),'nodeOffline',[],config,replaced).mandatory,true);
 assert.equal(alertRecipientDecision(person({permissions:[]}), 'nodeOffline',[],config,replaced).reason,'permission');
});
test('silences and maintenance retain center history without forcing external consent or muting unrelated critical events',()=>{
 const config=defaultAlertManagement(),prefs=createDefaultNotificationPreferences();
 prefs.channels={panel:true,toast:true,sound:true,email:true,discord:false};prefs.capabilities={emailReady:false,discordReady:true};
 const metadata={audience:'ADMIN',category:'INFRASTRUCTURE',eventKey:'nodeOffline',resourceId:'node-1',severity:'critical'};
 config.channels.critical={email:'on',discord:'on'};
 let delivery=alertChannelPolicy(metadata,prefs,config);assert.equal(delivery.channels.email,false);assert.equal(delivery.channels.discord,false);
 config.silences=[{id:'s',category:null,event:'nodeOffline',resourceId:'node-1',startsAt:'2026-12-18T10:00:00Z',endsAt:'2026-12-18T11:00:00Z',reason:'Work'}];
 delivery=alertChannelPolicy(metadata,prefs,config,undefined,new Date('2026-12-18T10:30:00Z'));
 assert.equal(delivery.silenced,true);assert.equal(delivery.channels.panel,true);assert.equal(delivery.channels.toast,false);
 assert.equal(alertChannelPolicy({...metadata,resourceId:'node-2'},prefs,config,undefined,new Date('2026-12-18T10:30:00Z')).silenced,false);
 config.silenceExpectedMaintenance=true;
 assert.equal(alertChannelPolicy({...metadata,eventKey:'diskLow'},prefs,config,undefined,new Date(),true).maintenance,false);
});
test('validation rejects unknown executable data, nested groups, duplicate durable step IDs and ambiguous timestamps',()=>{
 const config=defaultAlertManagement();validateAlertManagement(config);
 const step={id:'step-1',afterMinutes:10,onlyUnacknowledged:true,severity:'critical',recipients:emptyAlertRecipients()};
 for(const invalid of [
  {...config,script:'DROP DATABASE'},
  {...config,rules:[rule({escalation:[step,{...step,afterMinutes:20}]})]},
  {...config,groups:[{id:'g',name:'G',description:'',enabled:true,recipients:{...emptyAlertRecipients(),groupIds:['g']}}]},
  {...config,silences:[{id:'s',category:null,event:null,resourceId:null,startsAt:'2026-02-31T10:00:00Z',endsAt:'2026-03-04T10:00:00Z',reason:'Work'}]},
  {...config,silences:[{id:'s',category:null,event:null,resourceId:null,startsAt:'12/18/2026 10:00',endsAt:'12/18/2026 11:00',reason:'Work'}]},
 ])assert.throws(()=>validateAlertManagement(invalid),/INVALID_ALERT_MANAGEMENT/);
 validateAlertManagement({...config,rules:[rule({escalation:[step]})]});
});
