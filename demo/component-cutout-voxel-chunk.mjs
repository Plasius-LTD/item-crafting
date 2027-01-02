// Independent installed proof using existing published VoxelChunk collision
// meshing and native renderer query/batch. No provider, world generation,
// external asset, live flag, catalog or hosted save.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as candidate from "@plasius/item-crafting";
import * as baseline from "item-crafting-baseline";
import {
  buildVoxelCollisionMesh,getWorldBiomeProfile,VoxelMaterial,VOXEL_FIELD_STRIDE,
  WORLD_GENERATOR_COORDINATE_CONVENTION,
} from "@plasius/gpu-world-generator";
import {prepareNativeGeometry,createNativeQueryScene,batchNativeSurfaces} from "@plasius/gpu-model-renderer";
const cjs=createRequire(import.meta.url)("@plasius/item-crafting");
const box={
  positions:new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1]),
  indices:new Uint16Array([0,2,1,0,3,2,4,5,6,4,6,7,0,4,7,0,7,3,1,2,6,1,6,5,0,1,5,0,5,4,3,7,6,3,6,2]),
};
const exactBox=prepareNativeGeometry(box);
function nativeOccupiedGeometry(occupancy) {
  // Authoritative solid bits are supplied by the checked crafting plan in the
  // published VoxelChunk's x,z,y index order. Rock is solely the existing
  // mesher's non-liquid solid classification, not stock or material pricing.
  const [sizeX,sizeY,sizeZ]=occupancy.dimensions;
  const voxelSize=occupancy.pitchMm/1000;
  const dimensions=[sizeX,sizeY,sizeZ];
  const chunk={
    schemaVersion:1,key:{seed:0,cx:0,cy:0,cz:0},spec:{sizeX,sizeY,sizeZ,voxelSize},
    climate:"temperate",biome:getWorldBiomeProfile("temperate"),
    density:Float32Array.from(occupancy.solid,bit=>bit?1:-1),
    materials:Uint16Array.from(occupancy.solid,bit=>bit?VoxelMaterial.Rock:VoxelMaterial.Air),
    fields:new Float32Array(occupancy.solid.length*VOXEL_FIELD_STRIDE),
    fieldStride:VOXEL_FIELD_STRIDE,resources:[],
    bounds:{min:[0,0,0],max:dimensions.map(n=>n*voxelSize)},
    coordinateConvention:WORLD_GENERATOR_COORDINATE_CONVENTION,
  };
  const mesh=buildVoxelCollisionMesh(chunk);
  assert.equal(mesh.solidVoxelCount,occupancy.solid.reduce((a,b)=>a+b,0));
  // The existing native placement matrix maps a normalized local envelope.
  // Normalize actual exact collision vertices without filling any void.
  const surface={
    positions:Float32Array.from(mesh.positions,(v,i)=>v/chunk.bounds.max[i%3]),
    normals:Float32Array.from(mesh.normals),indices:Uint32Array.from(mesh.indices),
  };
  return {mesh,surface,geometry:prepareNativeGeometry(surface)};
}
const pattern={
  id:"joint-v1",descriptions:["wooden joint"],output:"joint",discipline:"carpentry",minimumTier:"local",
  materials:[{kind:"oak",pitchMm:20,voxelsPerUnit:20},{kind:"leather",pitchMm:10,voxelsPerUnit:400}],
  parts:[
    {id:"frame",kind:"oak",origin:[0,0,0],size:[100,40,100],required:true,
      allowedYawQuarterTurns:[0,1,2,3],allowedCutout:{origin:[20,0,20],size:[60,40,60]}},
    {id:"tenon",kind:"leather",origin:[20,0,20],size:[60,60,60],optional:true},
  ],
};
const placement={anchorM:[0,0,0],pivotMm:[0,0,0],firstInstanceId:101,cutoutQueries:true};
const query=(view,x,z)=>{
  const entries=view.solids.map(s=>({instanceId:s.instanceId,world:s.world,side:"both",
    geometry:s.queryOccupancy?nativeOccupiedGeometry(s.queryOccupancy).geometry:exactBox}));
  return createNativeQueryScene(entries,100000).firstHit({origin:[x,1,z],direction:[0,-1,0],near:0,far:2});
};
const results=[];
for(const [entry,api] of [["esm",candidate],["cjs",cjs]]){
  const uncut=api.proposeBlueprint([pattern],"make a wooden joint");
  const old=baseline.proposeBlueprint([pattern],"make a wooden joint");
  assert.equal(api.inspectBlueprint(pattern,uncut).review,baseline.inspectBlueprint(pattern,old).review);
  assert.throws(()=>api.editBlueprint(pattern,uncut,{type:"add",id:"tenon"}));
  const carved=api.editBlueprint(pattern,uncut,{type:"cutout",id:"frame",enabled:true});
  assert.throws(()=>api.projectBlueprintGeometry(pattern,carved,{...placement,cutoutQueries:undefined}));
  const before=api.projectBlueprintGeometry(pattern,uncut,placement);
  const after=api.projectBlueprintGeometry(pattern,carved,placement);
  assert.equal(query(before,.05,.05)?.instanceId,101);
  assert.equal(query(after,.05,.05),null);
  assert.equal(query(after,.01,.05)?.instanceId,101);
  const shape=after.solids[0].queryOccupancy;
  const mesh=nativeOccupiedGeometry(shape);
  assert.equal(mesh.mesh.exposedFaceCount,96);
  assert.equal(mesh.mesh.solidVoxelCount,32);
  const batch=batchNativeSurfaces([{...mesh.surface,world:after.solids[0].world,tint:[.57,.27,.095]}],20000);
  assert.equal(batch.length/12,96*6);
  assert.deepEqual(before.plan.ingredients,[{kind:"oak",quantity:3}]);
  assert.deepEqual(after.plan.ingredients,[{kind:"oak",quantity:2}]);
  const joined=api.editBlueprint(pattern,carved,{type:"add",id:"tenon"});
  const placed=api.projectBlueprintGeometry(pattern,joined,placement);
  assert.equal(placed.plan.complete,true);
  assert.equal(query(placed,.05,.05)?.instanceId,102);
  assert.equal(query(placed,.01,.05)?.instanceId,101);
  assert.deepEqual(placed.plan.ingredients,[{kind:"oak",quantity:2},{kind:"leather",quantity:1}]);
  const asymmetric={...pattern,parts:[{...pattern.parts[0],origin:[20,0,20],size:[100,40,80],
    allowedCutout:{origin:[20,0,20],size:[40,40,20]}}]};
  const a=api.editBlueprint(asymmetric,api.proposeBlueprint([asymmetric],"wooden joint"),{type:"cutout",id:"frame",enabled:true});
  const turned=api.editBlueprint(asymmetric,a,{type:"rotate",id:"frame",yawQuarterTurns:1});
  const av=api.projectBlueprintGeometry(asymmetric,a,placement),tv=api.projectBlueprintGeometry(asymmetric,turned,placement);
  assert.deepEqual(av.solids[0].queryOccupancy,tv.solids[0].queryOccupancy);
  assert.equal(query(av,.05,.05),null);assert.equal(query(tv,.05,.05)?.instanceId,101);
  assert.equal(query(tv,.05,.07),null);assert.equal(query(av,.05,.07)?.instanceId,101);
  assert.deepEqual(av.plan.ingredients,tv.plan.ingredients);
  results.push({entry,solidCells:mesh.mesh.solidVoxelCount,exposedFaces:mesh.mesh.exposedFaceCount,
    nativeVertices:batch.length/12,stableFramePick:101,joinedTenonPick:102,uncutCost:3,cutCost:2,
    rotatedHolePicks:"moved with same local occupancy"});
}
console.log(JSON.stringify({collisionOwner:"@plasius/gpu-world-generator@0.2.0",nativeQueryOwner:"@plasius/gpu-model-renderer@0.9.0",results},null,2));
