import test from 'node:test';
import assert from 'node:assert/strict';
import {hospitalSim,disposeSim,withCanvas} from './helpers/hospital-sim.js';
import {HospitalLife} from '../src/game/atmosphere.js';
import {TargetThreat} from '../src/game/target-threat.js';

test('France emergency consultation warns on direct entry and clears on exit',()=>{
 const e=hospitalSim('france');
 e.audio.stopAmbient=()=>{};
 try{
  const life=e.life=withCanvas(()=>new HospitalLife(e)),lines=[];
  const {room,appointment}=life.targetCase;
  assert.equal(room.kind,'emergency');
  life.speak=(_,text)=>lines.push(text);
  appointment.duration=60;
  e.playerPos.set(room.center.x,0,room.center.z);
  life.updateAppointment(room);
  life.reactToEntry(room);
  assert.equal(life.appointmentHUD().seconds,60);
  assert.equal(life.appointmentHUD().inside,true);
  assert.match(lines[0],/wait until we finish with this patient/i);
  e.mission.elapsed+=4.99;life.reactToEntry(room);
  assert.equal(lines.length,1);
  e.mission.elapsed+=.01;life.reactToEntry(room);
  assert.equal(lines.length,2);
  life.reactToEntry(null);
  assert.equal(life.appointmentHUD().inside,false);
  assert.equal(life.appointmentHUD().seconds,55);
 }finally{e.life?.dispose();disposeSim(e);}
});

test('a lone target flees instead of reporting the draw, only seeing bystanders count',()=>{
 const e=hospitalSim('france');
 try{
  const doctor=e.npcs.find(n=>n.id==='target');
  e.targetThreat=new TargetThreat(e);
  doctor.visual.root.rotation.y=0;
  e.playerPos.copy(doctor.pos);e.playerPos.z+=2;
  const p=e.spawnNPC({},'patient',0,{x:e.playerPos.x,z:e.playerPos.z+1},null,'observer');
  e.lineOfSight=()=>true;
  assert.equal(e.weaponWitness(),undefined);
  p.visual.root.rotation.y=Math.PI;
  p.hiddenDormant=true;
  assert.ok(e.drawWeapon());
  assert.equal(doctor.targetFlee,true);
  assert.equal(e.mission.result,null);
  p.hiddenDormant=false;
  e.lineOfSight=()=>false;
  assert.equal(e.weaponWitness(),undefined);
  e.lineOfSight=()=>true;
  assert.equal(e.weaponWitness(),p);
 }finally{disposeSim(e);}
});
