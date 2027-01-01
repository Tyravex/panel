const test=require('node:test');const assert=require('node:assert/strict');
const {nativeArchiveRecipe,nativeArchiveEnvironment,nativeArchiveNetwork}=require('../dist/index.js');
test('NWN exposes only the compiled native UDP contract and module configuration',()=>{
 const recipe=nativeArchiveRecipe('tyravex.neverwinter.nights.enhanced');assert(recipe);
 assert.equal(recipe.consoleInput,true);assert.equal(recipe.stopCommand,'quit');assert.equal(nativeArchiveNetwork(recipe).ports.length,1);
 assert.equal(nativeArchiveNetwork(recipe).ports[0].protocol,'udp');assert.equal(nativeArchiveEnvironment(recipe,{}).MODULE_NAME,'module');
 for(const values of [{MODULE_NAME:'../world'},{MODULE_NAME:'x.mod'},{DM_PASSWORD:'short'},{SERVER_NAME:'x;quit'},{MAX_PLAYERS:'65'},{PORT:'1234'}])assert.throws(()=>nativeArchiveEnvironment(recipe,values));
});
