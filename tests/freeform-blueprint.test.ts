import { describe, expect, it } from "vitest";
import {
  createFreeformDraft, editFreeformDraft, restoreFreeformDraft, projectFreeformBlueprint,
  reviewFreeformBlueprint, commitFreeformBlueprint,
  type FreeformBlueprintPolicy,type FreeformComponent,type FreeformDraft,type FreeformEdit,
} from "../src/index.js";

const policy:FreeformBlueprintPolicy={
  id:"bench-v1",discipline:"carpentry",minimumTier:"local",output:"stool",
  materials:[{kind:"oak",pitchMm:20,voxelsPerUnit:20},{kind:"leather",pitchMm:10,voxelsPerUnit:400}],
  boundsMm:[400,400,400],maxComponents:32,
};
const stock={owner:"owner",capacity:5,revision:7,stock:[{kind:"oak",quantity:60},{kind:"leather",quantity:5}]};
const access={discipline:"carpentry",workshopTier:"local",apprenticeshipReady:true} as const;
const items=["oak","leather","stool"].map(kind=>({kind,units:1,stackLimit:100}));
const placement={anchorM:[0,0,0] as const,pivotMm:[0,0,0] as const,firstInstanceId:101,cutoutQueries:true as const};
const frame:FreeformComponent={slot:1,kind:"oak",origin:[0,0,0],size:[100,40,80],turn:0,cutout:null};
const mortise={...frame,turn:1 as const,cutout:{origin:[20,0,20] as const,size:[40,40,20] as const}};
const tenon:FreeformComponent={slot:14,kind:"oak",origin:[20,0,40],size:[20,60,40],turn:0,cutout:null};
const voxel:FreeformComponent={slot:0,kind:"oak",origin:[20,60,40],size:[20,20,20],turn:0,cutout:null};
const edit=(draft:FreeformDraft,command:FreeformEdit)=>editFreeformDraft(policy,draft,draft.revision,command);
const add=(draft:FreeformDraft,component:FreeformComponent)=>edit(draft,{type:"add",component});
const initial=()=>createFreeformDraft(policy);
const assembled=()=>add(add(add(initial(),mortise),tenon),voxel);
const project=(d:FreeformDraft)=>projectFreeformBlueprint(policy,d,placement);

describe("freeform workbench",()=>{
  it("edits real occupied voxel/part lattice; native IDs stable, mortise contact and exact costs",()=>{
    const empty=initial();expect(project(empty).geometry.plan.voxels).toHaveLength(0);
    const whole=add(empty,frame),turned=edit(whole,{type:"replace",component:mortise});
    expect(project(whole).geometry.plan.voxels).toHaveLength(40);
    expect(project(turned).geometry.plan.voxels).toHaveLength(36);
    expect(project(turned).geometry.solids[0]?.instanceId).toBe(102);
    expect(project(turned).geometry.solids[0]?.queryOccupancy?.solid.filter(v=>v===0)).toHaveLength(4);
    expect(project(turned).geometry.plan.voxels.some(v=>v.origin.join(",")==="20,0,40")).toBe(false);
    const joined=add(turned,tenon),full=add(joined,voxel);
    expect(project(full).complete).toBe(true);
    expect(project(full).geometry.plan.voxels).toHaveLength(43);
    expect(project(full).geometry.plan.ingredients).toEqual([{kind:"oak",quantity:3}]);
    expect(project(full).geometry.solids.map(v=>v.instanceId)).toEqual([101,102,115]);
    const removed=edit(full,{type:"remove",slot:0});
    expect(project(removed).geometry.solids.map(v=>v.instanceId)).toEqual([102,115]);
    expect(project(edit(removed,{type:"undo"})).geometry).toEqual(project(full).geometry);
    expect(project(edit(edit(removed,{type:"undo"}),{type:"redo"})).geometry).toEqual(project(removed).geometry);
    expect(()=>projectFreeformBlueprint(policy,full,{...placement,cutoutQueries:undefined})).toThrow();
  });

  it("restores exact immutable canonical history, truncates redo after branching and bounds history",()=>{
    const full=assembled();
    const reopened=restoreFreeformDraft(policy,JSON.parse(JSON.stringify(full)));
    expect(reopened).toEqual(full);expect(project(reopened)).toEqual(project(full));
    expect(Object.isFrozen(reopened.frames[1]?.[0]?.origin)).toBe(true);
    expect(Object.isFrozen(reopened.frames[1]?.[0]?.cutout?.origin)).toBe(true);
    const undone=edit(reopened,{type:"undo"});
    const branch=edit(undone,{type:"add",component:{...voxel,slot:2}});
    expect(()=>edit(branch,{type:"redo"})).toThrow();
    let edited=branch;
    for(let i=0;i<22;i++)edited=edit(edited,{type:"replace",component:{...voxel,slot:2,turn:i%2 as 0|1}});
    expect(edited.frames).toHaveLength(16);expect(edited.cursor).toBe(15);
    expect(restoreFreeformDraft(policy,JSON.parse(JSON.stringify(edited)))).toEqual(edited);
    expect(()=>edit(initial(),{type:"undo"})).toThrow();
    expect(()=>editFreeformDraft(policy,full,0,{type:"undo"})).toThrow();
    expect(()=>restoreFreeformDraft({...policy,boundsMm:[300,400,400]},full)).toThrow();
    expect(()=>restoreFreeformDraft(policy,{...full,cursor:99})).toThrow();
    expect(()=>restoreFreeformDraft(policy,{...full,revision:0})).toThrow();
  });

  it("quotes authoritative stock without spending and commits exactly current owner/revision/draft and explicit review",()=>{
    const draft=assembled(),quote=reviewFreeformBlueprint(policy,draft,items,access,stock);
    expect(quote.ok).toBe(true);if(!quote.ok)throw Error("quote");
    expect(quote.ingredients).toEqual([{kind:"oak",quantity:3}]);
    const raw=JSON.stringify(stock);
    const result=commitFreeformBlueprint(policy,draft,items,access,stock,quote.review);
    expect(result.ok).toBe(true);if(!result.ok)throw Error("commit");
    expect(result.inventory.stock).toEqual([{kind:"leather",quantity:5},{kind:"oak",quantity:57},{kind:"stool",quantity:1}]);
    expect(result.draft).toEqual(draft);expect(result.object.parts).toEqual(project(draft).geometry.plan.parts);
    expect(JSON.stringify(stock)).toBe(raw);
    expect(commitFreeformBlueprint(policy,draft,items,access,result.inventory,quote.review)).toEqual({ok:false,reason:"stale"});
    expect(commitFreeformBlueprint(policy,draft,items,access,{...stock,owner:"other"},quote.review)).toEqual({ok:false,reason:"stale"});
    expect(commitFreeformBlueprint(policy,edit(draft,{type:"undo"}),items,access,stock,quote.review)).toEqual({ok:false,reason:"stale"});
    const cancelled=edit(draft,{type:"cancel"});
    expect(project(cancelled).complete).toBe(false);expect(cancelled.frames).toEqual([[]]);
    expect(commitFreeformBlueprint(policy,cancelled,items,access,stock,quote.review)).toEqual({ok:false,reason:"stale"});
    expect(commitFreeformBlueprint(policy,draft,items,access,stock,{...quote.review,review:"changed"})).toEqual({ok:false,reason:"changed"});
    expect(commitFreeformBlueprint(policy,draft,items,{...access,apprenticeshipReady:false},stock,quote.review)).toEqual({ok:false,reason:"access"});
    expect(reviewFreeformBlueprint(policy,draft,items,access,{...stock,stock:[]})).toEqual({ok:false,reason:"ingredients"});
    expect(reviewFreeformBlueprint(policy,draft,items,{...access,apprenticeshipReady:false},stock)).toEqual({ok:false,reason:"access"});
  });

  it("rejects overlapping, unsupported, off-grid, untrusted, disconnected and excess envelope inputs",()=>{
    const draft=add(initial(),frame);
    const floating=add(initial(),{...frame,origin:[0,20,0]});
    const disconnected=add(draft,{...voxel,origin:[200,0,0]});
    for(const bad of [floating,disconnected,initial()]){
      expect(project(bad).complete).toBe(false);
      expect(reviewFreeformBlueprint(policy,bad,items,access,stock)).toEqual({ok:false,reason:"incomplete"});
      expect(commitFreeformBlueprint(policy,bad,items,access,stock,{owner:stock.owner,stockRevision:7,draftRevision:bad.revision,review:"x"})).toEqual({ok:false,reason:"incomplete"});
    }
    expect(()=>add(draft,frame)).toThrow();
    expect(()=>add(draft,{...voxel,origin:[0,0,0]})).toThrow();
    for(const invalid of [
      {...frame,slot:-1},{...frame,slot:32},{...frame,kind:"gold"},{...frame,origin:[1,0,0] as const},
      {...frame,size:[100,41,80] as const},{...frame,origin:[360,0,0] as const},
      {...frame,cutout:{origin:[20,0,0] as const,size:[20,40,80] as const}},
      {...frame,cutout:{origin:[20,0,0] as const,size:[100,40,80] as const}},
      {...frame,cutout:{origin:[1,0,0] as const,size:[20,20,20] as const}},
      {...frame,cutout:{origin:[0,0,0] as const,size:frame.size}},
    ])expect(()=>add(initial(),invalid)).toThrow();
    expect(()=>edit(draft,{type:"replace",component:voxel})).toThrow();
    expect(()=>edit(draft,{type:"remove",slot:31})).toThrow();
    expect(()=>edit(draft,{type:"unsupported"} as unknown as FreeformEdit)).toThrow();
    const dense={...policy,boundsMm:[4096,4096,4096] as const,materials:[{kind:"oak",pitchMm:1,voxelsPerUnit:20}]};
    expect(()=>editFreeformDraft(dense,createFreeformDraft(dense),0,{type:"add",component:{...frame,size:[100,100,100]}})).toThrow();
  });

  it("strictly validates host catalogue and serialized data, without invoking accessor",()=>{
    for(const bad of [
      {...policy,id:"bad id"},{...policy,output:"bad id"},{...policy,maxComponents:33},{...policy,materials:[]},
      {...policy,materials:[policy.materials[0]!,policy.materials[0]!]},{...policy,materials:[{...policy.materials[0]!,kind:"stool"}]},
      {...policy,materials:[{...policy.materials[0]!,pitchMm:0}]},{...policy,boundsMm:[0,100,100] as const},
    ])expect(()=>createFreeformDraft(bad)).toThrow();
    expect(createFreeformDraft(Object.assign(Object.create(null),policy))).toEqual(initial());
    expect(()=>edit(initial(),{} as FreeformEdit)).toThrow();
    let invoked=false;
    const malicious=Object.defineProperty({...frame},"turn",{get(){invoked=true;return 0;}});
    expect(()=>add(initial(),malicious)).toThrow();expect(invoked).toBe(false);
    const hidden=Object.defineProperty({...frame},"turn",{value:0,enumerable:false});
    expect(()=>add(initial(),hidden)).toThrow();
    const sparse=Array<FreeformComponent>(1);
    expect(()=>restoreFreeformDraft(policy,{...initial(),frames:[sparse]})).toThrow();
    expect(()=>edit(initial(),Object.defineProperty({}, "type",{get(){invoked=true;return "cancel";}}) as FreeformEdit)).toThrow();
    expect(invoked).toBe(false);
  });
});
