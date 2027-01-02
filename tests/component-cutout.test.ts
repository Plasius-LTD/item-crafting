import { describe,expect,it } from "vitest";
import {
  commitBlueprint,createCrafterSession,describeBlueprintEdit,editBlueprint,inspectBlueprint,
  projectBlueprintGeometry,proposeBlueprint,type BlueprintPattern,type BlueprintPart,
} from "../src/index.js";

const pattern:BlueprintPattern={
  id:"joint-v1",descriptions:["wooden joint"],output:"joint",discipline:"carpentry",minimumTier:"local",
  materials:[{kind:"oak",pitchMm:20,voxelsPerUnit:20},{kind:"leather",pitchMm:10,voxelsPerUnit:400}],
  parts:[
    {id:"frame",kind:"oak",origin:[0,0,0],size:[100,40,100],required:true,
      allowedYawQuarterTurns:[0,1,2,3],allowedCutout:{origin:[20,0,20],size:[60,40,60]}},
    {id:"tenon",kind:"leather",origin:[20,0,20],size:[60,60,60],optional:true,travel:[10,0,10]},
  ],
};
const stock={owner:"bench",revision:7,capacity:5,stock:[{kind:"oak",quantity:10},{kind:"leather",quantity:5}]};
const access={discipline:"carpentry",workshopTier:"local",apprenticeshipReady:true} as const;
const items=["oak","leather","joint"].map(kind=>({kind,units:1,stackLimit:100}));
const base=(p=pattern)=>proposeBlueprint([p],"make a wooden joint")!;
const cut=(p=pattern,parts=base(p))=>editBlueprint(p,parts,{type:"cutout",id:"frame",enabled:true});
const joined=()=>editBlueprint(pattern,cut(),{type:"add",id:"tenon"});
const placement={anchorM:[0,0,0] as const,pivotMm:[0,0,0] as const,firstInstanceId:101};
const frame=(d:readonly BlueprintPart[])=>d.find(p=>p.id==="frame")!;

describe("authored material cutouts",()=>{
  it("subtracts only the authored occupied lattice cells and allows a real mixed-pitch face-contact joint",()=>{
    const original=inspectBlueprint(pattern,base());
    expect(original.voxels).toHaveLength(50);expect(original.ingredients).toEqual([{kind:"oak",quantity:3}]);
    expect(()=>editBlueprint(pattern,base(),{type:"add",id:"tenon"})).toThrow();
    const carved=cut(),plan=inspectBlueprint(pattern,carved);
    expect(frame(carved)).toEqual({id:"frame",origin:[0,0,0],size:[100,40,100],cutout:true});
    expect(plan.voxels).toHaveLength(32);expect(plan.ingredients).toEqual([{kind:"oak",quantity:2}]);
    expect(plan.voxels.some(v=>v.origin.join(",")==="40,0,40")).toBe(false);
    expect(plan.voxels.some(v=>v.origin.join(",")==="80,0,40")).toBe(true);
    const shape=plan.cutoutOccupancies![0]!;
    expect(shape.dimensions).toEqual([5,2,5]);expect(shape.pitchMm).toBe(20);
    expect(shape.solid.reduce<number>((a,b)=>a+b,0)).toBe(32);
    expect(shape.solid[2+5*(2+5*0)]).toBe(0);expect(Object.isFrozen(shape.solid)).toBe(true);
    const combined=inspectBlueprint(pattern,joined());
    expect(combined.complete).toBe(true);
    expect(combined.voxels.filter(v=>v.kind==="leather")).toHaveLength(216);
    expect(combined.ingredients).toEqual([{kind:"oak",quantity:2},{kind:"leather",quantity:1}]);
    expect(()=>editBlueprint(pattern,joined(),{type:"cutout",id:"frame",enabled:false})).toThrow();
    const restored=editBlueprint(pattern,carved,{type:"cutout",id:"frame",enabled:false});
    expect(restored).toEqual(base());expect(inspectBlueprint(pattern,restored).review).toBe(original.review);
    expect(inspectBlueprint(pattern,restored).cutoutOccupancies).toBeUndefined();
  });

  it("uses real inner surface contact and rejects overlap into remaining material but not an empty cavity",()=>{
    const floating:BlueprintPattern={...pattern,parts:pattern.parts.map(p=>p.id==="tenon"?{...p,origin:[30,10,30],size:[40,20,40]}:p)};
    const float=editBlueprint(floating,cut(floating),{type:"add",id:"tenon"});
    const plan=inspectBlueprint(floating,float);expect(plan.complete).toBe(false);
    expect(commitBlueprint(floating,float,items,access,stock,{expectedRevision:7,review:plan.review})).toEqual({ok:false,reason:"incomplete"});
    expect(()=>editBlueprint(pattern,joined(),{type:"move",id:"tenon",origin:[10,0,20]})).toThrow();
  });

  it("rejects unapproved, off-grid, out-of-part, fully removed or disconnected cutouts",()=>{
    expect(()=>editBlueprint(pattern,base(),{type:"cutout",id:"tenon",enabled:true})).toThrow();
    expect(()=>editBlueprint(pattern,base(),{type:"cutout",id:"frame",enabled:1} as unknown as Parameters<typeof editBlueprint>[2])).toThrow();
    for(const allowedCutout of [
      {origin:[1,0,20],size:[60,40,60]},
      {origin:[20,0,20],size:[61,40,60]},
      {origin:[20,0,20],size:[100,40,60]},
      {origin:[0,0,0],size:[100,40,100]},
      {origin:[20,0,20],size:[0,40,20]},
    ]){
      const bad={...pattern,parts:pattern.parts.map(p=>p.id==="frame"?{...p,allowedCutout}:p)} as BlueprintPattern;
      expect(()=>base(bad)).toThrow();
    }
    const growthOnly:BlueprintPattern={...pattern,parts:[{
      ...pattern.parts[0]!,growth:[20,0,0],allowedCutout:{origin:[0,0,0],size:[100,40,100]},
    }]};
    expect(()=>cut(growthOnly)).toThrow(); // enabling on baseline would remove the entire part
    const enlarged=editBlueprint(growthOnly,base(growthOnly),{type:"resize",id:"frame",size:[120,40,100]});
    const sleeve=inspectBlueprint(growthOnly,cut(growthOnly,enlarged));
    expect(sleeve.voxels).toHaveLength(10);
    expect(sleeve.ingredients).toEqual([{kind:"oak",quantity:1}]);
    const disconnected:BlueprintPattern={...pattern,parts:pattern.parts.map(p=>p.id==="frame"?{...p,allowedCutout:{origin:[40,0,0],size:[20,40,100]}}:p)};
    expect(()=>cut(disconnected)).toThrow();
    expect(()=>inspectBlueprint(pattern,base().map(p=>p.id==="frame"?{...p,cutout:false}:p) as unknown as BlueprintPart[])).toThrow();
    expect(()=>inspectBlueprint(pattern,base().map(p=>p.id==="frame"?{...p,cutout:true,arbitraryVoid:[1,2,3]}:p))).toThrow();
    expect(()=>inspectBlueprint(pattern,base().map(p=>p.id==="frame"?Object.assign(Object.create({cutout:true}),p) as BlueprintPart:p))).toThrow();
  });

  it("keeps the exact cutout local to the part through rotation, and retains review and material cost",()=>{
    const asymmetric:BlueprintPattern={...pattern,parts:[{
      id:"frame",kind:"oak",origin:[20,0,20],size:[100,40,80],required:true,allowedYawQuarterTurns:[0,1,2,3],
      allowedCutout:{origin:[20,0,20],size:[40,40,20]},
    }]};
    const origin=cut(asymmetric);
    const original=inspectBlueprint(asymmetric,origin);
    const turned=editBlueprint(asymmetric,origin,{type:"rotate",id:"frame",yawQuarterTurns:1});
    const after=inspectBlueprint(asymmetric,turned);
    expect(frame(turned)).toEqual({id:"frame",origin:[20,0,20],size:[80,40,100],yawQuarterTurns:1,cutout:true});
    expect(after.cutoutOccupancies).toEqual(original.cutoutOccupancies);
    expect(after.voxels.length).toBe(original.voxels.length);expect(after.ingredients).toEqual(original.ingredients);
    expect(after.review).not.toBe(original.review);
    const occupied=new Set(after.voxels.map(v=>v.origin.join(",")));
    // Local x20..60,z20..40 turns into assembly x20..40,z40..80 relative to anchor.
    expect(occupied.has("40,0,60")).toBe(false);expect(occupied.has("40,0,100")).toBe(true);
    expect(editBlueprint(asymmetric,turned,{type:"rotate",id:"frame",yawQuarterTurns:0})).toEqual(origin);
  });

  it("preserves legacy review and binds exact cutout and cost to settlement",()=>{
    const plainPattern:BlueprintPattern={...pattern,parts:pattern.parts.map(p=>{
      if(p.id!=="frame")return p;
      const {allowedCutout,...rest}=p;void allowedCutout;return rest;
    })};
    expect(inspectBlueprint(pattern,base()).review).toBe(inspectBlueprint(plainPattern,base(plainPattern)).review);
    const draft=joined(),review=inspectBlueprint(pattern,draft).review;
    const changedPattern:BlueprintPattern={...pattern,parts:pattern.parts.map(p=>p.id==="frame"?{...p,allowedCutout:{origin:[0,0,20],size:[80,40,60]}}:p)};
    const altered=inspectBlueprint(changedPattern,draft);
    expect(altered.complete).toBe(true);
    expect(commitBlueprint(changedPattern,draft,items,access,stock,{expectedRevision:7,review})).toEqual({ok:false,reason:"changed"});
    const result=commitBlueprint(pattern,draft,items,access,stock,{expectedRevision:7,review});
    if(!result.ok)throw Error(result.reason);
    const recovered=JSON.parse(JSON.stringify(result.object.parts)) as BlueprintPart[];
    expect(frame(recovered).cutout).toBe(true);expect(inspectBlueprint(pattern,recovered).review).toBe(review);
    expect(commitBlueprint(pattern,draft,items,access,result.inventory,{expectedRevision:7,review})).toEqual({ok:false,reason:"stale"});
    expect(commitBlueprint(pattern,draft,items,access,{...stock,stock:[{kind:"oak",quantity:1}]},{expectedRevision:7,review})).toEqual({ok:false,reason:"ingredients"});
    expect(stock.revision).toBe(7);expect(stock.stock[0]!.quantity).toBe(10);
  });

  it("uses exact authored phrases and invalidates stale session review, cancellation spends nothing",()=>{
    const fromSpeech=describeBlueprintEdit(pattern,base(),[{words:"cut mortise",edit:{type:"cutout",id:"frame",enabled:true}}],"Please cut mortise.")!;
    expect(frame(fromSpeech).cutout).toBe(true);
    const session=createCrafterSession(pattern,items),context={focus:1,access,stock};
    const run=(input:Parameters<typeof session.command>[2])=>session.command(context,session.epoch(),input);
    run("enter crafter");run("load oak");expect(run({type:"cutout",id:"frame",enabled:true}).status).toBe("shaping");
    expect(run("load leather").status).toBe("shaping");run("combination mode");
    expect(run("review").status).toBe("reviewed");
    const old=session.epoch();
    expect(run({type:"cutout",id:"frame",enabled:false}).status).toBe("invalid");
    expect(session.command(context,old,"confirm").status).toBe("stale");
    expect(run("confirm").status).toBe("unreviewed");
    expect(run("cancel").status).toBe("cancelled");expect(stock.revision).toBe(7);
  });

  it("requires explicit exact query occupancy opt-in, keeps stable identity and reports occupied rather than envelope bounds",()=>{
    const uncut=projectBlueprintGeometry(pattern,base(),placement);
    expect(uncut.solids[0]!.queryOccupancy).toBeUndefined();
    expect(()=>projectBlueprintGeometry(pattern,cut(),placement)).toThrow();
    expect(()=>projectBlueprintGeometry(pattern,cut(),{...placement,cutoutQueries:false} as unknown as Parameters<typeof projectBlueprintGeometry>[2])).toThrow();
    const carved=projectBlueprintGeometry(pattern,cut(),{...placement,cutoutQueries:true});
    expect(carved.solids[0]!.instanceId).toBe(uncut.solids[0]!.instanceId);
    expect(carved.solids[0]!.queryOccupancy).toEqual(carved.plan.cutoutOccupancies![0]);
    expect(Object.isFrozen(carved.solids[0]!.queryOccupancy!.dimensions)).toBe(true);
    expect(carved.cells).toHaveLength(32);expect(carved.cells.every(c=>c.partInstanceId===101)).toBe(true);
    const notch:BlueprintPattern={...pattern,parts:[{
      ...pattern.parts[0]!,allowedCutout:{origin:[0,0,0],size:[20,40,100]},
    }]};
    const notched=projectBlueprintGeometry(notch,cut(notch),{...placement,cutoutQueries:true});
    expect(notched.boundsM!.min[0]).toBeCloseTo(.02,10);
    expect(notched.boundsM!.max[0]).toBeCloseTo(.1,10);
    expect(notched.cells).toHaveLength(40);
  });
});


it("does not let a large cutout bypass the original bounded full-envelope admission",()=>{
  const giant:BlueprintPattern={...pattern,parts:[{
    id:"frame",kind:"oak",origin:[0,0,0],size:[1000,1000,1000],required:true,
    allowedCutout:{origin:[0,0,0],size:[980,1000,1000]},
  }]};
  expect(()=>inspectBlueprint(giant,[{id:"frame",origin:[0,0,0],size:[1000,1000,1000],cutout:true}])).toThrow();
});
