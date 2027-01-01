const test=require('node:test');const assert=require('node:assert/strict');
const {arclightArtifact,arclightCatalogProfiles,isMinecraftSoftwareArtifact,minecraftExtensionSupport}=require('../dist/index.js');
test('Arclight accepts only checksum-pinned reviewed loader/game/build records',()=>{
 for(const profile of ['neoforge','fabric']) {
  const artifact=arclightArtifact(profile);assert.equal(isMinecraftSoftwareArtifact(artifact),true);
  for(const change of [{loader:'forge'},{gameVersion:'26.3'},{version:'nightly'},{sha256:'a'.repeat(64)},{bytes:1},{url:artifact.url+'?x=1'},{installer:'unreviewed'}])assert.equal(isMinecraftSoftwareArtifact({...artifact,...change}),false);
 }
 assert.equal(arclightArtifact('forge'),null);assert.equal(minecraftExtensionSupport('arclight'),null);
 const first=arclightCatalogProfiles();first[0].startup.entrypoint='evil.jar';assert.equal(arclightCatalogProfiles()[0].startup.entrypoint,'server.jar');
});
