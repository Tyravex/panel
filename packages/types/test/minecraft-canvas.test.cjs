const test=require('node:test');const assert=require('node:assert/strict');
const {isMinecraftSoftwareArtifact,minecraftExtensionSupport}=require('../dist/index.js');
test('Canvas binds stable Java-25 game/build metadata to its exact HTTPS artifact',()=>{
 const artifact={engine:'canvas',version:'1070',gameVersion:'26.3',sha256:'a'.repeat(64),bytes:56545687,url:'https://jenkins.canvasmc.io/job/Canvas/1070/artifact/canvas-server/build/libs/canvas-build.1070.jar'};
 assert.equal(isMinecraftSoftwareArtifact(artifact),true);
 for(const change of [{version:'1071'},{gameVersion:'1.21.8'},{sha256:''},{url:artifact.url+'?x=1'},{url:'https://localhost/server.jar'}])assert.equal(isMinecraftSoftwareArtifact({...artifact,...change}),false);
 assert.equal(minecraftExtensionSupport('canvas'),null);
});
