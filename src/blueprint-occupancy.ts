import type { BlueprintQuarterTurn } from "./blueprint.js";

type XYZ = readonly [number,number,number];
export interface BlueprintBoxMm {
  readonly origin: XYZ;
  readonly size: XYZ;
}
/** Authoritative component-local occupancy, in VoxelChunk storage order x,z,y.
 * A 1 means occupied material, a 0 means the authored cutout. This is not
 * a renderer surface, terrain material ID or PVOX-shell-derived collider.
 */
export interface BlueprintVoxelQueryOccupancy {
  readonly partId: string;
  readonly dimensions: XYZ;
  readonly pitchMm: number;
  readonly solid: readonly (0|1)[];
}

/** Partition a cuboid minus one contained rectangular void into <=6 boxes.
 * All inputs have already been checked against the authored material lattice.
 */
export function cutoutRemainder([w,h,d]:XYZ,cutout:BlueprintBoxMm):BlueprintBoxMm[] {
  const [x,y,z]=cutout.origin,[cw,ch,cd]=cutout.size;
  const maxX=x+cw,maxY=y+ch,maxZ=z+cd;
  const pieces:BlueprintBoxMm[]=[
    {origin:[0,0,0],size:[x,h,d]},
    {origin:[maxX,0,0],size:[w-maxX,h,d]},
    {origin:[x,0,0],size:[cw,y,d]},
    {origin:[x,maxY,0],size:[cw,h-maxY,d]},
    {origin:[x,y,0],size:[cw,ch,z]},
    {origin:[x,y,maxZ],size:[cw,ch,d-maxZ]},
  ];
  return pieces.filter(piece=>piece.size.every(n=>n>0));
}

/** Right-handed Y orientation of a local occupied sub-box within its envelope. */
export function orientBox(box:BlueprintBoxMm,[w,,d]:XYZ,turn:BlueprintQuarterTurn,anchor:XYZ):BlueprintBoxMm {
  const [x,y,z]=box.origin,[sx,sy,sz]=box.size;
  const localOrigins:readonly XYZ[]=[
    [x,y,z],[z,y,w-x-sx],[w-x-sx,y,d-z-sz],[d-z-sz,y,x],
  ];
  const [ox,oy,oz]=localOrigins[turn]!;
  return {origin:[anchor[0]+ox,anchor[1]+oy,anchor[2]+oz],
    size:turn%2===0?box.size:[sz,sy,sx]};
}

/** Derive canonical dense local occupancy from the exact disjoint remainder.
 * Grid size is bounded by the inspected full envelope budget before calling.
 */
export function cutoutOccupancy(partId:string,localSize:XYZ,pitchMm:number,pieces:readonly BlueprintBoxMm[]):BlueprintVoxelQueryOccupancy {
  const [sx,sy,sz]=localSize.map(n=>n/pitchMm) as [number,number,number];
  const solid:(0|1)[]=Array<0|1>(sx*sy*sz).fill(0);
  for(const piece of pieces){
    const [x,y,z]=piece.origin.map(n=>n/pitchMm) as [number,number,number];
    const [w,h,d]=piece.size.map(n=>n/pitchMm) as [number,number,number];
    for(let iy=y;iy<y+h;iy++)for(let iz=z;iz<z+d;iz++)for(let ix=x;ix<x+w;ix++){
      solid[ix+sx*(iz+sz*iy)]=1;
    }
  }
  return Object.freeze({partId,dimensions:Object.freeze([sx,sy,sz] as const),pitchMm,solid:Object.freeze(solid)});
}
