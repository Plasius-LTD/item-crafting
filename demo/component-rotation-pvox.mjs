// Reproducible local proof: install the packed candidate, the unmodified
// published 0.6.0 baseline and the published model packages as in README.
// No assets, provider, live flags, saves or rendering backend are fetched.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as candidate from "@plasius/item-crafting";
import * as baseline from "item-crafting-baseline";
import { importGlbToGpuModelDocument } from "@plasius/gpu-model-gltf";
import { compilePvoxStaticShellV1, validatePvoxV1, createPvoxSurfaceMeshV1 } from "@plasius/gpu-model-voxel";
import { batchNativeSurfaces, createNativeQueryScene, prepareNativeGeometry } from "@plasius/gpu-model-renderer";
const require=createRequire(import.meta.url);
const cjs=require("@plasius/item-crafting");

const box={
  positions:new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1]),
  indices:new Uint16Array([0,2,1,0,3,2,4,5,6,4,6,7,0,4,7,0,7,3,1,2,6,1,6,5,0,1,5,0,5,4,3,7,6,3,6,2]),
};
function cubeGlb(){
  // Procedurally generated neutral model bytes, no downloaded authored asset.
  // Separate face normals keep the strict GLB importer on its static path.
  const p=[],n=[];
  for(let i=0;i<box.indices.length;i+=3){
    const triangle=[0,1,2].map(j=>{
      const k=box.indices[i+j]*3;
      return [box.positions[k]-.5,box.positions[k+1],box.positions[k+2]-.5];
    });
    const a=triangle[1].map((v,j)=>v-triangle[0][j]);
    const b=triangle[2].map((v,j)=>v-triangle[0][j]);
    const cross=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const length=Math.hypot(...cross),normal=cross.map(v=>v/length);
    for(const vertex of triangle){p.push(...vertex);n.push(...normal);}
  }
  const positions=new Float32Array(p),normals=new Float32Array(n);
  const indices=Uint16Array.from({length:36},(_,i)=>i);
  const binary=new Uint8Array(positions.byteLength+normals.byteLength+indices.byteLength);
  binary.set(new Uint8Array(positions.buffer));binary.set(new Uint8Array(normals.buffer),positions.byteLength);
  binary.set(new Uint8Array(indices.buffer),positions.byteLength+normals.byteLength);
  const json={
    asset:{version:"2.0",generator:"procedural material cell"},
    buffers:[{byteLength:binary.byteLength}],
    bufferViews:[
      {buffer:0,byteOffset:0,byteLength:positions.byteLength,target:34962},
      {buffer:0,byteOffset:positions.byteLength,byteLength:normals.byteLength,target:34962},
      {buffer:0,byteOffset:positions.byteLength+normals.byteLength,byteLength:indices.byteLength,target:34963},
    ],
    accessors:[
      {bufferView:0,componentType:5126,count:36,type:"VEC3",min:[-.5,0,-.5],max:[.5,1,.5]},
      {bufferView:1,componentType:5126,count:36,type:"VEC3",min:[-1,-1,-1],max:[1,1,1]},
      {bufferView:2,componentType:5123,count:36,type:"SCALAR",min:[0],max:[35]},
    ],
    materials:[{pbrMetallicRoughness:{baseColorFactor:[.57,.27,.095,1],metallicFactor:0,roughnessFactor:.65}}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:0,mode:4}]}],
    nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0,
  };
  const text=new TextEncoder().encode(JSON.stringify(json));
  const padded=(text.length+3)&~3;
  const result=new Uint8Array(12+8+padded+8+binary.length),view=new DataView(result.buffer);
  view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,result.length,true);
  view.setUint32(12,padded,true);view.setUint32(16,0x4e4f534a,true);
  result.fill(0x20,20,20+padded);result.set(text,20);
  view.setUint32(20+padded,binary.length,true);view.setUint32(24+padded,0x004e4942,true);
  result.set(binary,28+padded);
  return result;
}
// These two booleans are local test inputs for this generated original asset,
// not requests to inspect/change any remote flag, capability or authorization.
const imported=await importGlbToGpuModelDocument(cubeGlb(),{
  pvoxModelsEnabled:true,gltfConverterEnabled:true,contentType:"model/gltf-binary",fileName:"procedural-cell.glb",
});
const compiled=await compilePvoxStaticShellV1(imported.compilerInput,{longestAxisCells:8});
const pvox=await validatePvoxV1(compiled.bytes,{artifactSha256:compiled.evidence.artifactSha256,
  sourceContentHash:compiled.evidence.sourceContentHash,canonicalDocumentHash:compiled.evidence.canonicalDocumentHash});
const mesh=createPvoxSurfaceMeshV1(pvox,{faceMerging:"greedy"});
assert.equal(pvox.geometryMode,"shell");assert.equal(mesh.sourceArtifactSha256,compiled.evidence.artifactSha256);
assert.deepEqual(pvox.gridDimensions,[8,8,8]);
const unitPositions=mesh.positions.map((v,i)=>{
  const axis=i%3;
  return (v-mesh.bounds.minimum[axis])/(mesh.bounds.maximum[axis]-mesh.bounds.minimum[axis]);
});
const display={positions:unitPositions,normals:mesh.normals,indices:mesh.indices,colors:mesh.colors};
const exact=prepareNativeGeometry(box);
const pattern={
  id:"wood-stool-v1",descriptions:["wooden stool"],output:"stool",
  discipline:"carpentry",minimumTier:"local",
  materials:[{kind:"oak",pitchMm:20,voxelsPerUnit:20},{kind:"leather",pitchMm:10,voxelsPerUnit:400}],
  parts:[
    {id:"seat",kind:"oak",origin:[0,400,0],size:[400,40,400],required:true},
    ...[0,1,2,3].map(i=>({id:"leg"+i,kind:"oak",origin:[i%2?340:20,0,i>1?340:20],size:[40,400,40],
      required:true,growth:[20,0,0],...(i===0?{allowedYawQuarterTurns:[0,1,2,3]}:{})})),
  ],
};
const placement={anchorM:[0,0,0],pivotMm:[0,0,0],firstInstanceId:1000};
const query=(view,x,z)=>createNativeQueryScene(view.solids.map(({instanceId,world})=>({instanceId,world,geometry:exact,side:"both"})),96)
  .firstHit({origin:[x,2,z],direction:[0,-1,0],near:0,far:3});
const results=[];
for(const [name,api] of [["esm",candidate],["cjs",cjs]]){
  const base=api.proposeBlueprint([pattern],"make me a wooden stool");
  assert(base);
  assert.equal(api.inspectBlueprint(pattern,base).review,baseline.inspectBlueprint(pattern,baseline.proposeBlueprint([pattern],"make me a wooden stool")).review);
  const wider=api.editBlueprint(pattern,base,{type:"resize",id:"leg0",size:[60,400,40]});
  const turned=api.editBlueprint(pattern,wider,{type:"rotate",id:"leg0",yawQuarterTurns:1});
  const before=api.projectBlueprintGeometry(pattern,api.editBlueprint(pattern,wider,{type:"remove",id:"seat"}),placement);
  const after=api.projectBlueprintGeometry(pattern,api.editBlueprint(pattern,turned,{type:"remove",id:"seat"}),placement);
  assert.equal(query(before,.07,.04)?.instanceId,1001);
  assert.equal(query(after,.07,.04),null);
  assert.equal(query(before,.04,.07),null);
  assert.equal(query(after,.04,.07)?.instanceId,1001);
  const cells=after.cells.filter(c=>c.partInstanceId===1001);
  const batched=batchNativeSurfaces(cells.map(c=>({...display,world:c.world})),200000);
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<batched.length;i+=12)for(let k=0;k<3;k++){
    min[k]=Math.min(min[k],batched[i+k]);max[k]=Math.max(max[k],batched[i+k]);
  }
  for(const [a,b] of [...min.map((v,i)=>[v,[.02,0,.02][i]]),...max.map((v,i)=>[v,[.06,.4,.08][i]])])
    assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
  assert.deepEqual(api.inspectBlueprint(pattern,wider).ingredients,api.inspectBlueprint(pattern,turned).ingredients);
  assert.deepEqual(api.inspectBlueprint(pattern,turned).ingredients,[{kind:"oak",quantity:58}]);
  assert.notEqual(api.inspectBlueprint(pattern,turned).review,api.inspectBlueprint(pattern,wider).review);
  results.push({entry:name,rotatedMaterialCells:cells.length,vertices:batched.length/12,nativePick:1001,min,max});
}
assert.deepEqual(results[0].min,results[1].min);
assert.deepEqual(results[0].max,results[1].max);
console.log(JSON.stringify({pvoxArtifactSha256:compiled.evidence.artifactSha256,geometryMode:pvox.geometryMode,
  occupiedShellVoxels:pvox.voxels.length,materialCellMeshTriangles:mesh.triangleCount,results},null,2));
