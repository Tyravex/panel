const test=require('node:test');const assert=require('node:assert/strict');
const {steamGameRecipe,steamGameInstallationCapability}=require('../dist/index.js');
test('Rust profiles require only their compiled agent capability',()=>{
 const recipe=steamGameRecipe('tyravex.rust.vanilla');assert(recipe);
 assert.deepEqual(recipe.profiles.map(p=>p.id),['standard','auto-wipe','staging']);
 for(const profile of [null,undefined,'standard','auto-wipe'])assert.equal(steamGameInstallationCapability(recipe,profile),'service.steamcmd.rust.v1');
 assert.equal(steamGameInstallationCapability(recipe,'staging'),'service.steamcmd.rust.staging.v1');
 assert.equal(recipe.profiles[2].automation,undefined);
 const other={...recipe,id:'another-game',appId:1};assert.equal(steamGameInstallationCapability(other,'staging'),'service.steamcmd.another-game.v1');
});
