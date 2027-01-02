import type { ItemDefinition, StockSnapshot } from "@plasius/game-inventory";
import type { ItemCraftingAccessState } from "./index.js";
import { isItemCraftingDiscipline, isWorkshopTier } from "./discipline.js";
import {
  commitBlueprint, inspectBlueprint,
  type BlueprintBoxMm, type BlueprintPart, type BlueprintPattern, type BlueprintQuarterTurn,
} from "./blueprint.js";
import { projectBlueprintGeometry, type BlueprintPlacement } from "./blueprint-projection.js";

type XYZ = readonly [number, number, number];
/** Trusted, versioned host catalogue, not a player-authored recipe or price. */
export interface FreeformBlueprintPolicy extends Pick<BlueprintPattern, "id" | "discipline" | "minimumTier" | "output" | "materials"> {
  readonly boundsMm: XYZ;
  readonly maxComponents: number;
}
export interface FreeformComponent {
  readonly slot: number;
  readonly kind: string;
  readonly origin: XYZ;
  /** Local material-axis dimensions before rotation. */
  readonly size: XYZ;
  readonly turn: BlueprintQuarterTurn;
  /** Optional local rectangular mortise, including a single-cell carve. */
  readonly cutout: BlueprintBoxMm | null;
}
export interface FreeformDraft {
  readonly policy: string;
  readonly revision: number;
  readonly frames: readonly (readonly FreeformComponent[])[];
  readonly cursor: number;
}
export type FreeformEdit =
  | { readonly type: "add"; readonly component: FreeformComponent }
  | { readonly type: "remove"; readonly slot: number }
  | { readonly type: "replace"; readonly component: FreeformComponent }
  | { readonly type: "undo" | "redo" | "cancel" };
export interface FreeformReview {
  readonly owner: string;
  readonly stockRevision: number;
  readonly draftRevision: number;
  readonly review: string;
}

const MAX_HISTORY = 16;
const axes = [0,1,2] as const;
function check(ok: boolean): asserts ok {
  if (!ok) throw new TypeError("Invalid freeform blueprint");
}
const integer = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n>=min && n<=max;
const token = (s: string) => typeof s==="string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,63}$/.test(s);
function record<T extends object>(object:T,keys:readonly string[]):T {
  check(!!object && typeof object==="object" && (Object.getPrototypeOf(object)===Object.prototype||Object.getPrototypeOf(object)===null) &&
    Reflect.ownKeys(object).length===keys.length);
  for(const key of keys){
    const field=Object.getOwnPropertyDescriptor(object,key);
    check(!!field && field.enumerable===true && Object.hasOwn(field,"value"));
  }
  return object;
}
function list<T>(value:readonly T[],max:number):readonly T[]{
  check(Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1);
  for(let i=0;i<value.length;i++){
    const field=Object.getOwnPropertyDescriptor(value,String(i));
    check(!!field&&field.enumerable===true&&Object.hasOwn(field,"value"));
  }
  return value;
}
function xyz(value:XYZ,min:number):XYZ {
  check(list(value,3).length===3&&axes.every(i=>integer(value[i],min,4096)));
  return Object.freeze([value[0],value[1],value[2]]);
}
function policyKey(policy:FreeformBlueprintPolicy):string{
  record(policy,["id","discipline","minimumTier","output","materials","boundsMm","maxComponents"]);
  check(token(policy.id)&&token(policy.output)&&isItemCraftingDiscipline(policy.discipline)&&isWorkshopTier(policy.minimumTier)&&integer(policy.maxComponents,1,32));
  xyz(policy.boundsMm,1);
  check(list(policy.materials,16).length>0);
  const kinds=new Set<string>();
  for(const m of policy.materials){
    record(m,["kind","pitchMm","voxelsPerUnit"]);
    check(token(m.kind)&&m.kind!==policy.output&&!kinds.has(m.kind)&&integer(m.pitchMm,1,4096)&&integer(m.voxelsPerUnit,1,4096));
    kinds.add(m.kind);
  }
  return JSON.stringify([policy.id,policy.discipline,policy.minimumTier,policy.output,policy.boundsMm,policy.maxComponents,
    policy.materials.map(m=>[m.kind,m.pitchMm,m.voxelsPerUnit])]);
}
function normalizeComponent(policy:FreeformBlueprintPolicy,c:FreeformComponent):FreeformComponent {
  record(c,["slot","kind","origin","size","turn","cutout"]);
  const m=policy.materials.find(m=>m.kind===c.kind);
  check(!!m&&integer(c.slot,0,policy.maxComponents-1)&&integer(c.turn,0,3));
  const origin=xyz(c.origin,0),size=xyz(c.size,1);
  const occupiedSize=orient(size,c.turn);
  check(axes.every(i=>origin[i]%m.pitchMm===0&&size[i]%m.pitchMm===0&&origin[i]+occupiedSize[i]<=policy.boundsMm[i]));
  let cutout:BlueprintBoxMm|null=null;
  if(c.cutout!==null){
    record(c.cutout,["origin","size"]);
    const origin=xyz(c.cutout.origin,0), extent=xyz(c.cutout.size,1);
    check(axes.every(i=>origin[i]%m.pitchMm===0&&extent[i]%m.pitchMm===0&&origin[i]+extent[i]<=size[i]));
    cutout=Object.freeze({origin,size:extent});
  }
  return Object.freeze({slot:c.slot,kind:c.kind,origin,size,turn:c.turn,cutout});
}
const orient=(size:XYZ,turn:BlueprintQuarterTurn):XYZ=>turn%2===0?size:[size[2],size[1],size[0]];
const partId=(slot:number)=>"slot-"+slot;
/** Compile bounded user geometry into existing package blueprint, not a new stock/shape engine. */
function compile(policy:FreeformBlueprintPolicy,frame:readonly FreeformComponent[]){
  const canonical=list(frame,policy.maxComponents).map(c=>normalizeComponent(policy,c)).sort((a,b)=>a.slot-b.slot);
  const slots=new Map(canonical.map(c=>[c.slot,c]));
  check(slots.size===canonical.length);
  const defaultMaterial=policy.materials[0]!;
  const pattern:BlueprintPattern={
    id:policy.id,discipline:policy.discipline,minimumTier:policy.minimumTier,output:policy.output,
    materials:policy.materials,descriptions:[],
    // Reserved absent slots preserve native pick IDs across edits.
    parts:Array.from({length:policy.maxComponents},(_,slot)=>{
      const c=slots.get(slot);
      return c?{id:partId(slot),kind:c.kind,origin:c.origin,size:c.size,allowedYawQuarterTurns:[0,1,2,3],
        ...(c.cutout===null?{}:{allowedCutout:c.cutout})}:
        {id:partId(slot),kind:defaultMaterial.kind,origin:[0,0,0],size:[defaultMaterial.pitchMm,defaultMaterial.pitchMm,defaultMaterial.pitchMm],optional:true};
    }),
  };
  const parts:BlueprintPart[]=canonical.map(c=>({id:partId(c.slot),origin:c.origin,size:orient(c.size,c.turn),
    ...(c.turn===0?{}:{yawQuarterTurns:c.turn}),...(c.cutout===null?{}:{cutout:true})}));
  // Existing exact material lattice, envelope budget, overlap, cutout connectivity,
  // and positive face contacts decide validity. No surface shell is authoritative.
  const plan=inspectBlueprint(pattern,parts);
  const grounded=plan.voxels.some(c=>c.origin[1]===0);
  return {frame:Object.freeze(canonical),pattern,parts:plan.parts,plan,complete:plan.complete&&grounded};
}
export function createFreeformDraft(policy:FreeformBlueprintPolicy):FreeformDraft {
  return Object.freeze({policy:policyKey(policy),revision:0,frames:Object.freeze([Object.freeze([])]),cursor:0});
}
/** Restore only canonical validated bounded history under the same trusted policy. */
export function restoreFreeformDraft(policy:FreeformBlueprintPolicy,draft:FreeformDraft):FreeformDraft {
  record(draft,["policy","revision","frames","cursor"]);
  check(draft.policy===policyKey(policy)&&integer(draft.revision,0,Number.MAX_SAFE_INTEGER)&&
    list(draft.frames,MAX_HISTORY).length>0&&integer(draft.cursor,0,draft.frames.length-1)&&draft.revision>=draft.frames.length-1);
  return Object.freeze({policy:draft.policy,revision:draft.revision,
    frames:Object.freeze(draft.frames.map(f=>compile(policy,f).frame)),cursor:draft.cursor});
}
export function editFreeformDraft(policy:FreeformBlueprintPolicy,draft:FreeformDraft,expectedRevision:number,edit:FreeformEdit):FreeformDraft {
  const source=restoreFreeformDraft(policy,draft);
  check(expectedRevision===source.revision&&source.revision<Number.MAX_SAFE_INTEGER);
  const revision=source.revision+1;
  check(!!edit && typeof edit==="object" && Object.hasOwn(Object.getOwnPropertyDescriptor(edit,"type")??{},"value"));
  if(edit.type==="cancel"){
    record(edit,["type"]);
    return Object.freeze({...createFreeformDraft(policy),revision});
  }
  if(edit.type==="undo"||edit.type==="redo"){
    record(edit,["type"]);
    const cursor=source.cursor+(edit.type==="undo"?-1:1);
    check(integer(cursor,0,source.frames.length-1));
    return Object.freeze({...source,revision,cursor});
  }
  const parts=[...source.frames[source.cursor]!];
  if(edit.type==="add"||edit.type==="replace"){
    record(edit,["type","component"]);
    const c=normalizeComponent(policy,edit.component);
    const index=parts.findIndex(p=>p.slot===c.slot);
    if(edit.type==="add"){check(index<0);parts.push(c);}
    else {check(index>=0);parts[index]=c;}
  }else{
    check(edit.type==="remove");
    record(edit,["type","slot"]);
    const index=parts.findIndex(p=>p.slot===edit.slot);
    check(index>=0);parts.splice(index,1);
  }
  const frame=compile(policy,parts).frame;
  const frames=Object.freeze([...source.frames.slice(0,source.cursor+1),frame].slice(-MAX_HISTORY));
  return Object.freeze({...source,revision,frames,cursor:frames.length-1});
}
export function projectFreeformBlueprint(policy:FreeformBlueprintPolicy,draft:FreeformDraft,placement:BlueprintPlacement){
  const source=restoreFreeformDraft(policy,draft);
  const {pattern,parts,complete}=compile(policy,source.frames[source.cursor]!);
  return Object.freeze({revision:source.revision,complete,geometry:projectBlueprintGeometry(pattern,parts,placement)});
}
/** Non-spending capacity/material quote; host must revalidate owner and CAS on commit. */
export function reviewFreeformBlueprint(policy:FreeformBlueprintPolicy,draft:FreeformDraft,items:readonly ItemDefinition[],access:ItemCraftingAccessState,current:StockSnapshot){
  const source=restoreFreeformDraft(policy,draft);
  const {pattern,parts,plan,complete}=compile(policy,source.frames[source.cursor]!);
  if(!complete)return {ok:false,reason:"incomplete"} as const;
  const quote=commitBlueprint(pattern,parts,items,access,current,{expectedRevision:current.revision,review:plan.review});
  if(!quote.ok)return quote;
  return Object.freeze({ok:true as const,ingredients:quote.consumed,review:Object.freeze({owner:current.owner,stockRevision:current.revision,
    draftRevision:source.revision,review:JSON.stringify([source.policy,plan.review])})});
}
/** Pure prepared transition, not a world write. Host persists inventory and exact draft together by owner/revision CAS, once. */
export function commitFreeformBlueprint(policy:FreeformBlueprintPolicy,draft:FreeformDraft,items:readonly ItemDefinition[],access:ItemCraftingAccessState,current:StockSnapshot,review:FreeformReview){
  const source=restoreFreeformDraft(policy,draft);
  record(review,["owner","stockRevision","draftRevision","review"]);
  if(review.owner!==current.owner||review.stockRevision!==current.revision||review.draftRevision!==source.revision)
    return {ok:false,reason:"stale"} as const;
  const {pattern,parts,plan,complete}=compile(policy,source.frames[source.cursor]!);
  if(!complete)return {ok:false,reason:"incomplete"} as const;
  if(review.review!==JSON.stringify([source.policy,plan.review]))return {ok:false,reason:"changed"} as const;
  const result=commitBlueprint(pattern,parts,items,access,current,{expectedRevision:review.stockRevision,review:plan.review});
  return result.ok?Object.freeze({...result,draft:source}):result;
}
