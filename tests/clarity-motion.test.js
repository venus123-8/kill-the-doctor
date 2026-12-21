import test from 'node:test';
import assert from 'node:assert/strict';
import {movementDelta} from '../src/game/frame-pacing.js';
import {adaptRenderScale,minimumScale} from '../src/game/render-quality.js';

test('held walk covers the same distance across refresh rates and slow frames',()=>{
  for (const fps of [5,10,12,20,30,60,120]) {
    let distance=0;
    for(let n=1;n<=fps;n++) distance+=3.35*movementDelta(1/fps,n*1000/fps,0);
    assert.ok(Math.abs(distance-3.35)<1e-6);
  }
  assert.equal(movementDelta(.2,1030,1000),.03);
  assert.equal(movementDelta(2,5000,0),.25);
});

test('sustained slow rendering preserves clarity and leaves recovery mode available',()=>{
  for(const [quality,recovery,expected] of [['high',false,1],['balanced',false,.9],['low',false,.68],['high',true,.68]]){
    const state={elapsed:0,frames:0,scale:1,fastWindows:0};
    for(let i=0;i<180;i++)adaptRenderScale(state,.05,minimumScale(quality,recovery));
    assert.equal(state.scale,expected);
  }
});
