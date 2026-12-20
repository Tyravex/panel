const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isMinecraftProxySettings,isMinecraftProxyArtifact,minecraftExtensionSupport}=require('../dist');
const settings=()=>({engine:'velocity',motd:'Network',maxPlayers:100,backends:[{serviceId:'backend1',name:'lobby',host:'10.0.0.2',port:25565}],fallback:['lobby']});
test('proxy settings reject injected, ambiguous and duplicate backend entries',()=>{
 assert.equal(isMinecraftProxySettings(settings()),true);
 for(const change of [s=>s.backends.push({...s.backends[0]}),s=>s.fallback=['missing'],s=>s.backends[0].name='try',s=>s.motd='hello\nonline_mode: false',s=>s.backends[0].host='https://other.invalid',s=>s.hostPort=3000]){const value=settings();change(value);assert.equal(isMinecraftProxySettings(value),false);}
});
test('proxy plugin loaders stay separate from Bukkit plugins and modpacks',()=>{
 assert.deepEqual(minecraftExtensionSupport('velocity').loaders,['velocity']);
 assert.deepEqual(minecraftExtensionSupport('bungeecord').loaders,['bungeecord']);
 assert.equal(minecraftExtensionSupport('velocity').modpacks,false);
});
test('Bungee artifacts require an immutable official release URL and digest',()=>{
 const a={engine:'bungeecord',version:'b2119',url:'https://github.com/SpigotMC/BungeeCord/releases/download/build/b2119/BungeeCord.jar',sha256:'a'.repeat(64),bytes:12};
 assert.equal(isMinecraftProxyArtifact(a),true);assert.equal(isMinecraftProxyArtifact({...a,url:'https://example.com/latest.jar'}),false);assert.equal(isMinecraftProxyArtifact({...a,sha256:''}),false);
});
