import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {realModel} from './helpers/real-rig.js';
import {makePlayer,disposeCharacterAssets} from '../src/game/assets.js';
import {playerAccessories} from '../src/game/gear.js';
import {GameEngine} from '../src/game/engine.js';

for (const [gender,name] of [['female','alex'],['male','adrian']]) {
  test('both mask loops reach behind each ear while walking on '+name,async()=>{
    const assets={[gender]:await realModel(name),animations:{},sources:{},clipCache:{},appearanceCache:new Map(),clothCache:new Map()};
    const actor=makePlayer(assets,gender,{gender}), gear=playerAccessories(actor);
    try {
      for(const maskType of ['regular','n95']){
        actor.root.rotation.y+=1.2;
        actor.animate(.2,3.35,.03);
        gear.update({upgrades:{regularMask:1,n95:1},loadout:{mask:true,maskType}});
        const loops=actor.root.getObjectsByProperty('name','Fitted elastic ear strap').filter(o=>o.parent.visible);
        assert.equal(loops.length,2);
        for(const [i,loop] of loops.entries()){
          const pts=loop.geometry.parameters.path.getPoints(100).map(p=>actor.head.worldToLocal(loop.localToWorld(p)));
          const ear=pts.filter(p=>p.z<.045 && (i?1:-1)*p.x>.072);
          assert.ok(ear.some(p=>p.y>.088),'over the upper ear');
          assert.ok(ear.some(p=>p.y<.06),'under the lobe');
          assert.ok(ear.some(p=>p.z<.032),'behind the ear');
        }
      }
    }finally{gear.dispose();actor.dispose();disposeCharacterAssets(assets);}
  });
}

test('unchanged viewport events preserve the current hospital frame',()=>{
  const prior=globalThis.devicePixelRatio;
  globalThis.devicePixelRatio=1;
  try {
    let clears=0;
    const e={container:{clientWidth:800,clientHeight:420},settings:{quality:'balanced'},camera:new T.PerspectiveCamera(),
      renderer:{getSize:()=>({x:800,y:420}),getPixelRatio:()=>1,setDrawingBufferSize:()=>clears++}};
    GameEngine.prototype.resize.call(e);
    assert.equal(clears,0);
    e.container.clientHeight=460;
    GameEngine.prototype.resize.call(e);
    assert.equal(clears,1);
  }finally{if(prior===undefined)delete globalThis.devicePixelRatio;else globalThis.devicePixelRatio=prior;}
});
