const {test}=require('node:test');const assert=require('node:assert/strict');
const {isMinecraftSoftwareArtifact,minecraftExtensionSupport}=require('../dist/index.js');
const artifact={engine:'quilt',version:'0.30.2',loader:'0.30.2',installer:'0.15.1',gameVersion:'1.21.8',url:'https://maven.quiltmc.org/repository/release/org/quiltmc/quilt-installer/0.15.1/quilt-installer-0.15.1.jar',sha256:'0a229138caa1b87fd8f5622038410696f98bb85871a279640e7002404c4d0dc2',bytes:8734533};
test('Quilt requires a pinned official installer and matching stable loader',()=>{
 assert.equal(isMinecraftSoftwareArtifact(artifact),true);
 for(const change of [{sha256:undefined},{loader:'0.30.1'},{installer:'0.15.2'},{bytes:33554433},{url:'https://example.com/installer.jar'},{version:'0.30.2-beta.1'}])assert.equal(isMinecraftSoftwareArtifact({...artifact,...change}),false);
});
test('Quilt offers only its compatible mods until modpack provisioning is accepted',()=>{
 assert.deepEqual(minecraftExtensionSupport('quilt'),{kind:'mod',loaders:['quilt'],modpacks:false});
 assert.equal(minecraftExtensionSupport('vanilla'),null);
});
