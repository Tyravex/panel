const test = require('node:test');const assert = require('node:assert/strict');
const {createDefaultNotificationPreferences, isNotificationQuietTime, mergeNotificationPreferences, notificationEventEnabled, validNotificationQuietHoursPatch, validNotificationSoundPatch} = require('../dist/index.js');
const quiet = {enabled:true,start:'22:00',end:'07:00',days:[5],timeZone:'UTC'};
test('category overrides keep severity and channel decisions independent and reject injected provider fields',()=>{
  const {notificationChannelEnabled,validNotificationCategoryOverrides}=require('../dist/index.js');
  const prefs=mergeNotificationPreferences(createDefaultNotificationPreferences(),{categoryOverrides:{SERVICE:{channels:{toast:false},severities:{warning:false}}},hideServiceName:true,hideTechnicalDetails:true});
  assert.equal(notificationEventEnabled(prefs,{category:'SERVICE',severity:'warning'}),false);
  assert.equal(notificationEventEnabled(prefs,{category:'ACCOUNT',severity:'warning'}),true);
  assert.equal(notificationChannelEnabled(prefs,{category:'SERVICE'},'toast'),false);
  assert.equal(notificationChannelEnabled(prefs,{category:'ACCOUNT'},'toast'),true);
  for(const value of [{UNKNOWN:{}},{SERVICE:{channels:{webhookUrl:'secret'}}},{SERVICE:{channels:{toast:'false'}}},{SERVICE:{nested:{}}}])assert.equal(validNotificationCategoryOverrides(value),false);
});
test('overnight quiet hours belong to the selected starting day and exclude the ending boundary',()=>{
  for(const [date,expected]of [['2026-12-18T21:59:00Z',false],['2026-12-18T22:00:00Z',true],['2026-12-19T06:59:59Z',true],['2026-12-19T07:00:00Z',false],['2026-12-19T22:00:00Z',false]])assert.equal(isNotificationQuietTime(quiet,new Date(date)),expected,date);
  assert.equal(isNotificationQuietTime({...quiet,days:[7]},new Date('2026-12-21T02:00:00Z')),true);
});
test('quiet hours follow civil time across daylight saving transitions',()=>{
  const schedule={...quiet,start:'01:30',end:'03:30',days:[7],timeZone:'Europe/Warsaw'};
  for(const [date,expected]of [['2026-03-29T00:29:00Z',false],['2026-03-29T00:30:00Z',true],['2026-03-29T01:15:00Z',true],['2026-03-29T01:30:00Z',false],['2026-10-25T00:15:00Z',true],['2026-10-25T01:15:00Z',true]])assert.equal(isNotificationQuietTime(schedule,new Date(date)),expected,date);
});
test('equal boundaries mean a whole day; disabled schedules never mute',()=>{
  const schedule={...quiet,start:'07:00',end:'07:00'};
  assert.equal(isNotificationQuietTime(schedule,new Date('2026-12-18T12:00:00Z')),true);
  assert.equal(isNotificationQuietTime(schedule,new Date('2026-12-19T06:59:00Z')),true);
  assert.equal(isNotificationQuietTime(schedule,new Date('2026-12-19T07:00:00Z')),false);
  assert.equal(isNotificationQuietTime({...schedule,enabled:false},new Date('2026-12-18T12:00:00Z')),false);
});
test('patch validation rejects unsafe sound, weekday and timezone values',()=>{
  const {NOTIFICATION_SOUND_TONES}=require('../dist/index.js');
  for(const tone of NOTIFICATION_SOUND_TONES)assert.equal(validNotificationSoundPatch({tone,volume:35}),true,tone);
  for(const value of [{volume:101},{volume:-1},{volume:1.5},{tone:'https://example.invalid/sound.mp3'},{volume:35,url:'x'},null])assert.equal(validNotificationSoundPatch(value),false);
  for(const value of [{days:[]},{days:[1,1]},{days:[0]},{days:[1.5]},{timeZone:'Unknown/Zone'},{start:'24:00'},{end:'12:60'},{enabled:'true'},{unexpected:true}])assert.equal(validNotificationQuietHoursPatch(value),false);
  assert.equal(validNotificationQuietHoursPatch(quiet),true);
});
test('partial service overrides retain account privacy, sound and provider consent',()=>{
  const account=mergeNotificationPreferences(createDefaultNotificationPreferences(),{hideContent:true,sound:{tone:'chime',volume:75},severities:{info:false},quietHours:quiet,channels:{discord:true}});
  const scoped=mergeNotificationPreferences(account,{sound:{volume:10},quietHours:{end:'08:00'}});
  assert.deepEqual(scoped.sound,{tone:'chime',volume:10});assert.equal(scoped.hideContent,true);assert.equal(scoped.quietHours.timeZone,'UTC');assert.equal(scoped.quietHours.end,'08:00');assert.equal(scoped.channels.discord,true);
  assert.equal(notificationEventEnabled(scoped,{category:'SERVICE',severity:'info'}),false);assert.equal(notificationEventEnabled(scoped,{category:'SERVICE',severity:'error'}),true);
  scoped.quietHours.days.push(1);assert.deepEqual(account.quietHours.days,[5]);
});
