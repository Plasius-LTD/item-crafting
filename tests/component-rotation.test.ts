import { describe, expect, it } from "vitest";
import {
  commitBlueprint, createCrafterSession, describeBlueprintEdit, editBlueprint,
  inspectBlueprint, projectBlueprintGeometry, proposeBlueprint,
  type BlueprintPattern, type BlueprintPart, type BlueprintWorldMatrix,
} from "../src/index.js";

const pattern:BlueprintPattern={
  id:"stool-v1",descriptions:["wooden stool"],output:"stool",
  discipline:"carpentry",minimumTier:"local",
  materials:[{kind:"oak",pitchMm:20,voxelsPerUnit:20},{kind:"leather",pitchMm:10,voxelsPerUnit:400}],
  parts:[
    {id:"seat",kind:"oak",origin:[0,400,0],size:[400,40,400],required:true},
    ...[0,1,2,3].map(i=>({id:"leg"+i,kind:"oak",origin:[i%2?340:20,0,i>1?340:20] as const,
      size:[40,400,40] as const,required:true,travel:[20,0,20] as const,
      growth:[20,0,0] as const,...(i===0?{allowedYawQuarterTurns:[0,1,2,3] as const}:{})})),
    {id:"pad",kind:"leather",origin:[0,440,0],size:[400,10,400],optional:true},
  ],
};
const initial=()=>proposeBlueprint([pattern],"make me a wooden stool")!;
const widened=()=>editBlueprint(pattern,initial(),{type:"resize",id:"leg0",size:[60,400,40]});
const rotated=()=>editBlueprint(pattern,widened(),{type:"rotate",id:"leg0",yawQuarterTurns:1});
const items=["oak","leather","stool"].map(kind=>({kind,units:1,stackLimit:100}));
const stock={owner:"owner",capacity:5,revision:7,stock:[{kind:"oak",quantity:60},{kind:"leather",quantity:5}]};
const access={discipline:"carpentry",workshopTier:"local",apprenticeshipReady:true} as const;
const leg=(parts:readonly BlueprintPart[])=>parts.find(p=>p.id==="leg0")!;

describe("authored component orientation",()=>{
  it("preserves exact material volume, validates growth in authored local axes, and roundtrips all orientations",()=>{
    const before=widened(),after=rotated();
    expect(leg(before)).toEqual({id:"leg0",origin:[20,0,20],size:[60,400,40]});
    expect(leg(after)).toEqual({id:"leg0",origin:[20,0,20],size:[40,400,60],yawQuarterTurns:1});
    const b=inspectBlueprint(pattern,before),a=inspectBlueprint(pattern,after);
    expect(a.ingredients).toEqual([{kind:"oak",quantity:58}]);expect(a.ingredients).toEqual(b.ingredients);
    expect(a.voxels.length).toBe(b.voxels.length);expect(a.complete).toBe(true);expect(a.review).not.toBe(b.review);
    const occupied=new Set(a.voxels.filter(v=>v.part==="leg0").map(v=>v.origin.join(",")));
    expect(occupied.has("20,0,60")).toBe(true);expect(occupied.has("60,0,20")).toBe(false);
    expect(()=>editBlueprint(pattern,after,{type:"resize",id:"leg0",size:[60,400,60]})).toThrow();
    expect(()=>editBlueprint(pattern,after,{type:"resize",id:"leg0",size:[40,400,80]})).toThrow();
    const twice=editBlueprint(pattern,after,{type:"rotate",id:"leg0",yawQuarterTurns:2});
    expect(leg(twice).size).toEqual([60,400,40]);
    const thrice=editBlueprint(pattern,twice,{type:"rotate",id:"leg0",yawQuarterTurns:3});
    expect(leg(thrice).size).toEqual([40,400,60]);
    const back=editBlueprint(pattern,thrice,{type:"rotate",id:"leg0",yawQuarterTurns:0});
    expect(back).toEqual(before);expect(inspectBlueprint(pattern,back).review).toEqual(b.review);
    expect(Object.keys(leg(back))).toHaveLength(3);
  });

  it("keeps authored unrotated legacy review byte-for-byte and does not allow undeclared rotation",()=>{
    const base=initial(),plan=inspectBlueprint(pattern,base);
    const expected=JSON.stringify([
      pattern.id,pattern.output,pattern.materials.map(m=>[m.kind,m.pitchMm,m.voxelsPerUnit]),
      base.map(p=>[p.id,pattern.parts.find(s=>s.id===p.id)!.kind,p.origin,p.size]),
      [{kind:"oak",quantity:56}],
    ]);
    expect(plan.review).toBe(expected);
    expect(base.every(p=>Object.keys(p).length===3)).toBe(true);
    expect(()=>editBlueprint(pattern,base,{type:"rotate",id:"leg1",yawQuarterTurns:1})).toThrow();
    expect(()=>inspectBlueprint(pattern,base.map(p=>p.id==="leg1"?{...p,yawQuarterTurns:1}:p))).toThrow();
    for(const allowedYawQuarterTurns of [[],[1],[0,1,1],[0,3,1],[0,4],Object.assign(new Array(3),{0:0,2:2})]){
      const forged={...pattern,parts:pattern.parts.map(p=>p.id==="leg0"?{...p,allowedYawQuarterTurns}:p)} as BlueprintPattern;
      expect(()=>inspectBlueprint(forged,base)).toThrow();
    }
    for(const yawQuarterTurns of [-1,4,1.5,NaN,undefined]){
      expect(()=>editBlueprint(pattern,base,{type:"rotate",id:"leg0",yawQuarterTurns} as Parameters<typeof editBlueprint>[2])).toThrow();
    }
    expect(()=>inspectBlueprint(pattern,base.map(p=>p.id==="leg0"?{...p,yawQuarterTurns:1,freeCost:0}:p))).toThrow();
  });

  it("rejects a rotation that overlaps another component and allows unfinished disconnected proposals without settlement",()=>{
    const simple=(bodyOrigin:readonly [number,number,number]):BlueprintPattern=>({
      ...pattern,parts:[
        {id:"arm",kind:"oak",origin:[0,0,0],size:[60,20,20],required:true,allowedYawQuarterTurns:[0,1]},
        {id:"body",kind:"oak",origin:bodyOrigin,size:[20,20,40],required:true},
      ],
    });
    const blocked=simple([0,0,20]),blockedDraft=proposeBlueprint([blocked],"wooden stool")!;
    expect(()=>editBlueprint(blocked,blockedDraft,{type:"rotate",id:"arm",yawQuarterTurns:1})).toThrow();
    const separated=simple([60,0,0]),joined=proposeBlueprint([separated],"wooden stool")!;
    expect(inspectBlueprint(separated,joined).complete).toBe(true);
    const split=editBlueprint(separated,joined,{type:"rotate",id:"arm",yawQuarterTurns:1});
    const plan=inspectBlueprint(separated,split);expect(plan.complete).toBe(false);
    expect(commitBlueprint(separated,split,items,access,stock,{expectedRevision:7,review:plan.review})).toEqual({ok:false,reason:"incomplete"});
  });

  it("binds rotated component to review and saved object even when square rotation does not change dimensions",()=>{
    const square=initial(),old=inspectBlueprint(pattern,square);
    const turned=describeBlueprintEdit(pattern,square,[{words:"turn first leg",edit:{type:"rotate",id:"leg0",yawQuarterTurns:1}}],"Please turn first leg.")!;
    const plan=inspectBlueprint(pattern,turned);
    expect(leg(turned).size).toEqual(leg(square).size);
    expect(plan.ingredients).toEqual(old.ingredients);expect(plan.review).not.toBe(old.review);
    const original=structuredClone(stock);
    expect(commitBlueprint(pattern,turned,items,access,stock,{expectedRevision:7,review:old.review})).toEqual({ok:false,reason:"changed"});
    const result=commitBlueprint(pattern,turned,items,access,stock,{expectedRevision:7,review:plan.review});
    if(!result.ok)throw Error(result.reason);
    const restored=JSON.parse(JSON.stringify(result.object.parts)) as BlueprintPart[];
    expect(leg(restored).yawQuarterTurns).toBe(1);expect(inspectBlueprint(pattern,restored).review).toBe(plan.review);
    expect(commitBlueprint(pattern,turned,items,access,result.inventory,{expectedRevision:7,review:plan.review})).toEqual({ok:false,reason:"stale"});
    expect(commitBlueprint(pattern,turned,items,access,{...stock,stock:[{kind:"oak",quantity:1}]},{expectedRevision:7,review:plan.review})).toEqual({ok:false,reason:"ingredients"});
    expect(stock).toEqual(original);
  });

  it("epoch, review, and cancellation fences apply to actual component rotation",()=>{
    const session=createCrafterSession(pattern,items),ctx={stock,access,focus:1};
    const run=(input:Parameters<typeof session.command>[2])=>session.command(ctx,session.epoch(),input);
    run("enter crafter");run("load oak");run("combination mode");
    expect(run("review").status).toBe("reviewed");
    const oldEpoch=session.epoch();
    expect(run({type:"rotate",id:"leg0",yawQuarterTurns:1}).status).toBe("combining");
    expect(session.command(ctx,oldEpoch,"confirm").status).toBe("stale");
    expect(run("confirm").status).toBe("unreviewed");
    expect(run("review").status).toBe("reviewed");
    expect(run("cancel").status).toBe("cancelled");
    expect(run("confirm").status).toBe("inactive");
    expect(stock.revision).toBe(7);expect(stock.stock[0]!.quantity).toBe(60);
  });
});

function bounds(matrices:readonly BlueprintWorldMatrix[]){
  const points=matrices.flatMap(m=>[0,1].flatMap(x=>[0,1].flatMap(y=>[0,1].map(z=>[
    m[12]+m[0]*x+m[4]*y+m[8]*z,m[13]+m[1]*x+m[5]*y+m[9]*z,m[14]+m[2]*x+m[6]*y+m[10]*z,
  ]))));
  return {min:[0,1,2].map(k=>Math.min(...points.map(p=>p[k]!))),max:[0,1,2].map(k=>Math.max(...points.map(p=>p[k]!)))};
}
const near=(a:readonly number[],b:readonly number[])=>a.forEach((v,i)=>expect(v).toBeCloseTo(b[i]!,10));
it("orients the native solid and every material voxel using the same part and presentation basis",()=>{
  const parts=rotated();
  for(const yawQuarterTurns of [0,1,2,3] as const){
    const view=projectBlueprintGeometry(pattern,parts,{anchorM:[1,2,3],pivotMm:[0,0,0],firstInstanceId:100,yawQuarterTurns});
    const solid=view.solids.find(s=>s.partId==="leg0")!,cells=view.cells.filter(c=>c.partInstanceId===solid.instanceId);
    expect(solid.instanceId).toBe(101);expect(cells).toHaveLength(120);
    const a=bounds([solid.world]),b=bounds(cells.map(c=>c.world));near(a.min,b.min);near(a.max,b.max);
    const basis=[solid.world[0],solid.world[2],solid.world[8],solid.world[10]];
    const expected=[[0,-.06,.04,0],[-.06,0,0,-.04],[0,.06,-.04,0],[.06,0,0,.04]][yawQuarterTurns]!;
    near(basis,expected);
    const cellBasis=[cells[0]!.world[0],cells[0]!.world[2],cells[0]!.world[8],cells[0]!.world[10]];
    near(cellBasis,expected.map((value,i)=>value/(i<2?3:2)));
    expect(view.plan.review).toBe(inspectBlueprint(pattern,parts).review);
  }
});

it("supports each authored part turn with negative native matrix axes, exact occupancy and stable bounds",()=>{
  for(const yawQuarterTurns of [0,1,2,3] as const){
    const parts=editBlueprint(pattern,widened(),{type:"rotate",id:"leg0",yawQuarterTurns});
    const v=projectBlueprintGeometry(pattern,parts,{anchorM:[0,0,0],pivotMm:[0,0,0],firstInstanceId:1});
    const solid=v.solids.find(s=>s.partId==="leg0")!;
    const component=leg(parts),b=bounds([solid.world]);
    near(b.min,component.origin.map(n=>n/1000));
    near(b.max,component.origin.map((n,i)=>(n+component.size[i]!)/1000));
    const cb=bounds(v.cells.filter(c=>c.partInstanceId===solid.instanceId).map(c=>c.world));
    near(cb.min,b.min);near(cb.max,b.max);
    expect(solid.instanceId).toBe(2);
  }
  const original=initial();
  const inherited=Object.create({yawQuarterTurns:1}) as BlueprintPart;
  Object.assign(inherited,leg(original));
  expect(()=>inspectBlueprint(pattern,original.map(p=>p.id==="leg0"?inherited:p))).toThrow();
  const accessors={...leg(original),get yawQuarterTurns():1 {throw Error("must not evaluate accessor");}};
  expect(()=>inspectBlueprint(pattern,original.map(p=>p.id==="leg0"?accessors:p))).toThrow("Invalid voxel blueprint");
  const inheritedAccessor=Object.create({get yawQuarterTurns(){throw Error("must not evaluate inherited accessor");}}) as BlueprintPart;
  Object.assign(inheritedAccessor,leg(original));
  expect(()=>inspectBlueprint(pattern,original.map(p=>p.id==="leg0"?inheritedAccessor:p))).toThrow("Invalid voxel blueprint");
  const identityAccessor={...leg(original),get id():string{throw Error("must not evaluate identity accessor");}};
  expect(()=>inspectBlueprint(pattern,original.map(p=>p.id==="leg0"?identityAccessor:p))).toThrow("Invalid voxel blueprint");
});


it("rejects absent and inconsistent own-data descriptors before reading an admission draft",()=>{
  const original=initial();
  const {id,...withoutId}=leg(original);
  expect(()=>inspectBlueprint(pattern,original.map(p=>p.id===id?withoutId as unknown as BlueprintPart:p)))
    .toThrow("Invalid voxel blueprint");
  // The snapshot must not accept a claimed own key whose descriptor
  // disappears during admission (e.g. a volatile proxy rather than data).
  let originChecks=0;
  const volatile=new Proxy({...leg(original),yawQuarterTurns:1 as const},{
    getOwnPropertyDescriptor(target,key){
      if(key==="origin"&&++originChecks===2)return undefined;
      return Reflect.getOwnPropertyDescriptor(target,key);
    },
  });
  expect(()=>inspectBlueprint(pattern,original.map(p=>p.id===id?volatile:p)))
    .toThrow("Invalid voxel blueprint");
  expect(originChecks).toBe(2);
});
