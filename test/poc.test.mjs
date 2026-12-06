import assert from "node:assert/strict";
import { test } from "node:test";
import { modelLabel, findComposer, shrinkComposer, restoreComposer, diagnoseComposer, compactListHeight, sameComposer, resolveMode, showProbeState, showSessionMetrics, executionLabel, observedModelMetrics, formatSessionMetrics } from "../poc.mjs";

function makeFixture(labels = ["Subagents","Shell","Terminals","esc"]) {
  const box = (...children) => ({kind:"box",visible:true,getChildren:()=>children,paddingTop:1,paddingBottom:1,gap:1});
  const text = value => ({kind:"text",visible:true,plainText:value,chunks:[]});
  const header = box(box(...labels.slice(0,-1).map(text)),text(labels.at(-1)));
  const stack = box(header,box(),box());
  const inner = box(stack);
  const outer = box(inner);
  const anchor = box();
  anchor.parent = box(anchor,outer);
  return {anchor,outer,inner,stack,isBox:n=>n?.kind==="box",isText:n=>n?.kind==="text",box};
}

test("active assistant model uses observed provider and catalog name", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m"},time:{created:1}}],[{providerID:"p",id:"m",name:"Model M"}],"running"),"Running · Model M (p)") });

test("no assistant is pending rather than inherited root model", ()=>{assert.equal(modelLabel([{type:"user",model:{providerID:"root",id:"x"}}],[],"running"),"Running · Model: pending")});

test("completed assistant does not imply session idle", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m"},time:{completed:2}}],[],"running"),"Running · p/m")});

test("latest assistant wins over earlier model", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"old"},time:{completed:1}},{type:"assistant",model:{providerID:"q",id:"new"},time:{created:2}}],[],"running"),"Running · q/new")});

test("malformed model is not guessed", ()=>{assert.equal(modelLabel([{type:"assistant",model:{id:"m"}}],[],"running"),"Running · Model: pending")});

test("control characters are removed", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m\nx"}}],[],"running"),"Running · p/m x")});

test("composer fingerprint permits pinned layout and reversible padding change", ()=>{const f=makeFixture();const target=findComposer(f.anchor,f.isBox,f.isText);assert.equal(target.inner,f.inner);assert.equal(shrinkComposer(target).ok,true);assert.equal(f.inner.paddingTop,0);assert.equal(f.inner.paddingBottom,0);assert.equal(f.stack.gap,1);assert.equal(restoreComposer(target),true);assert.equal(f.inner.paddingTop,1);assert.equal(f.inner.paddingBottom,1);assert.equal(f.stack.gap,1)});

test("two-tab composer supported", ()=>{const f=makeFixture(["Subagents","Shell","esc"]);assert.equal(findComposer(f.anchor,f.isBox,f.isText).outer,f.outer)});

test("unrecognized header is rejected", ()=>{const f=makeFixture(["Permission","Shell","esc"]);assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined);assert.equal(f.inner.paddingTop,1)});

test("hidden composer is rejected", ()=>{const f=makeFixture();f.outer.visible=false;assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined)});

test("interposed sibling is rejected without scanning other nodes", ()=>{const f=makeFixture();f.anchor.parent=f.box(f.anchor,f.box(),f.outer);assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined)});

test("partial mutation rolls back and reports failure", ()=>{const f=makeFixture();Object.defineProperty(f.stack,"gap",{set(value){if(value===0)throw Error("fixture");}});const result=shrinkComposer(findComposer(f.anchor,f.isBox,f.isText),"dense");assert.equal(result.ok,false);assert.equal(result.restored,true);assert.equal(f.inner.paddingTop,1);assert.equal(f.inner.paddingBottom,1)});

test("idle and unknown statuses do not imply an active model", ()=>{
  const messages=[{type:"assistant",model:{providerID:"p",id:"m"},time:{completed:2}}];
  assert.equal(modelLabel(messages,[],"idle"),"Idle · Last: p/m");
  assert.equal(modelLabel(messages,[],undefined),"Unknown · p/m");
});

test("diagnosis identifies header mismatch without exposing arbitrary text", ()=>{
  const f=makeFixture(["secret-example","Shell","esc"]);
  const d=diagnoseComposer(f.anchor,f.isBox,f.isText);
  assert.equal(d.matchStage,"header-fingerprint");
  assert.equal(JSON.stringify(d).includes("secret-example"),false);
  assert.equal(f.inner.paddingTop,1);
  assert.equal(f.stack.gap,1);
});

test("host-style empty chunks and rendered plainText identify composer", ()=>{
  const f=makeFixture();
  const label=f.stack.getChildren()[0].getChildren()[0].getChildren()[0];
  label.chunks=[];
  label.plainText="Subagents";
  const d=diagnoseComposer(f.anchor,f.isBox,f.isText);
  assert.equal(d.matchStage,"match");
  assert.equal(findComposer(f.anchor,f.isBox,f.isText).outer,f.outer);
  assert.ok(JSON.stringify(d).includes('"plainLabel":"Subagents"'));
  assert.ok(JSON.stringify(d).includes('"chunksLabel":"empty"'));
});

test("diagnosis never emits node IDs, custom kind names or arbitrary fields", ()=>{
  const f=makeFixture();
  f.outer.id="private-path";
  f.outer.constructor={name:"private-class"};
  f.outer.secret="private-credential";
  const d=diagnoseComposer(f.anchor,f.isBox,f.isText);
  const s=JSON.stringify(d);
  for(const value of ["private-path","private-class","private-credential"]) assert.equal(s.includes(value),false);
  assert.equal(d.matchStage,"match");
});

test("diagnosis is bounded on a large cyclic render tree", ()=>{
  const f=makeFixture();
  const large=f.box();
  large.getChildren=()=>[large,...Array.from({length:1000},()=>f.box(f.box()))];
  f.anchor.parent=f.box(f.anchor,large);
  const d=diagnoseComposer(f.anchor,f.isBox,f.isText);
  assert.equal(d.truncated,true);
  assert.ok(JSON.stringify(d).length<50000);
});

test("missing anchor is a reportable observation", ()=>{
  assert.deepEqual(diagnoseComposer(undefined,()=>false,()=>false),{schema:1,matchStage:"anchor-missing",ancestors:[],truncated:false});
});

function liveFixture(count=1, tabs=3) {
  const f=makeFixture(tabs===3?["Subagents","Shell","Terminals","esc"]:["Subagents","Shell","esc"]);
  const header=f.stack.getChildren()[0];
  const rows=Array.from({length:count},()=>f.box());
  const list=f.box(...rows);
  list.kind="scroll";
  list.maxHeight=5;
  list.getChildren=()=>rows;
  const footer=f.box();
  footer.primaryAxis="row";
  const placeholder=()=>({visible:false});
  const shell=placeholder();
  const terminals=placeholder();
  const children=tabs===3?[header,list,shell,terminals,footer]:[header,list,shell,footer];
  f.stack.getChildren=()=>children;
  const isBox=n=>n?.kind==="box"||n?.kind==="scroll";
  const isScroll=n=>n?.kind==="scroll";
  return {...f,rows,list,children,isBox,isScroll};
}
const match=f=>findComposer(f.anchor,f.isBox,f.isText,f.isScroll);

test("observed host tree: one row, empty chunks, visible Subagents scrollbox", ()=>{
  const f=liveFixture();
  const t=match(f);
  assert.equal(t.list,f.list);
  assert.equal(t.listHeight,1);
  assert.equal(shrinkComposer(t).ok,true);
  assert.equal(f.inner.paddingTop,0);
  assert.equal(f.inner.paddingBottom,0);
  assert.equal(f.stack.gap,1);
  assert.equal(f.list.maxHeight,1);
  assert.equal(restoreComposer(t),true);
  assert.equal(f.list.maxHeight,5);
  assert.equal(f.inner.paddingTop,1);
  assert.equal(f.stack.gap,1);
});

test("two-tab composer compacts the Subagents list", ()=>{
  const f=liveFixture(2,2);
  assert.equal(match(f).listHeight,2);
});

test("empty fallback is at least one row and larger lists preserve five-row cap", ()=>{
  for(const [count,expected] of [[0,1],[1,1],[3,3],[5,5],[9,5]]) {
    const f=liveFixture(count);
    assert.equal(compactListHeight(f.list),expected);
    assert.equal(shrinkComposer(match(f)).ok,true);
    assert.equal(f.list.maxHeight,expected);
    assert.equal(f.list.getChildren().length,count);
  }
});

test("hidden rows are excluded from height", ()=>{
  const f=liveFixture(3);
  f.rows[1].visible=false;
  assert.equal(match(f).listHeight,2);
});

test("row count changes can update the same scrollbox without replacing it", ()=>{
  const f=liveFixture();
  const old=match(f);
  shrinkComposer(old);
  f.rows.push(f.box(),f.box());
  const next=match(f);
  assert.equal(sameComposer(old,next),true);
  assert.equal(next.listHeight,3);
  assert.equal(shrinkComposer(next).ok,true);
  assert.equal(f.list.maxHeight,3);
  f.rows.splice(1);
  assert.equal(shrinkComposer(match(f)).ok,true);
  assert.equal(f.list.maxHeight,1);
});

test("Shell tab is not capped and prior Subagents list can be restored", ()=>{
  const f=liveFixture();
  const old=match(f);
  shrinkComposer(old);
  const shell=f.box();
  shell.kind="scroll";shell.maxHeight=5;
  f.children[1]={visible:false};
  f.children[2]=shell;
  const next=match(f);
  assert.equal(next.list,undefined);
  assert.equal(sameComposer(old,next),false);
  assert.equal(restoreComposer(old),true);
  assert.equal(f.list.maxHeight,5);
  shrinkComposer(next);
  assert.equal(shell.maxHeight,5);
});

test("Terminals tab is not capped", ()=>{
  const f=liveFixture();
  f.children[1]={visible:false};
  const terminal=f.box();terminal.kind="scroll";terminal.maxHeight=5;
  f.children[3]=terminal;
  const t=match(f);
  assert.equal(t.list,undefined);
  shrinkComposer(t);
  assert.equal(terminal.maxHeight,5);
});

test("ambiguous tab structure leaves list height unchanged", ()=>{
  const f=liveFixture();
  f.children[2].visible=true;
  assert.equal(match(f).list,undefined);
  shrinkComposer(match(f));
  assert.equal(f.list.maxHeight,5);
});

test("rendered unexpected or missing header never falls back to stale chunks", ()=>{
  const f=liveFixture();
  const text=f.stack.getChildren()[0].getChildren()[0].getChildren()[0];
  text.chunks=[{text:"Subagents"}];
  text.plainText="Unexpected";
  assert.equal(match(f),undefined);
  delete text.plainText;
  assert.equal(match(f),undefined);
});

test("partial list height setter failure restores all pinned defaults", ()=>{
  const f=liveFixture();
  let height=5;
  Object.defineProperty(f.list,"maxHeight",{get:()=>height,set(value){height=value;if(value===1)throw Error("fixture");}});
  const result=shrinkComposer(match(f));
  assert.equal(result.ok,false);
  assert.equal(result.restored,true);
  assert.equal(height,5);
  assert.equal(f.inner.paddingTop,1);
  assert.equal(f.inner.paddingBottom,1);
  assert.equal(f.stack.gap,1);
});

test("destroyed list is skipped when restoring a remounted tab", ()=>{
  const f=liveFixture();
  const old=match(f);
  shrinkComposer(old);
  f.list.isDestroyed=true;
  Object.defineProperty(f.list,"maxHeight",{set(){throw Error("destroyed");}});
  assert.equal(restoreComposer(old),true);
  assert.equal(f.inner.paddingTop,1);
});

test("compact is the default including legacy true; false is native", ()=>{
  assert.equal(resolveMode(), "compact");
  assert.equal(resolveMode({compact:true}), "compact");
  assert.equal(resolveMode({compact:false}), "native");
});

test("explicit modes override the legacy flag", ()=>{
  for (const mode of ["dense","compact","comfortable","native"]) {
    assert.equal(resolveMode({mode,compact:false}),mode);
    assert.equal(resolveMode({mode,compact:true}),mode);
  }
});

test("invalid modes and legacy types degrade to native", ()=>{
  for (const mode of ["typo","constructor","__proto__",null,1,undefined]) {
    assert.equal(resolveMode({mode,compact:true}),"native");
  }
  assert.equal(resolveMode({compact:"true"}),"native");
});

test("spacing profiles preserve native list behavior and restore pinned defaults", ()=>{
  for (const [mode,padding,gap] of [["dense",0,0],["compact",0,1],["comfortable",1,1]]) {
    const f=liveFixture();
    const t=match(f);
    assert.equal(shrinkComposer(t,mode).ok,true);
    assert.equal(f.inner.paddingTop,padding);
    assert.equal(f.inner.paddingBottom,padding);
    assert.equal(f.stack.gap,gap);
    assert.equal(f.list.maxHeight,1);
    assert.equal(restoreComposer(t),true);
    assert.equal(f.inner.paddingTop,1);
    assert.equal(f.inner.paddingBottom,1);
    assert.equal(f.stack.gap,1);
    assert.equal(f.list.maxHeight,5);
  }
});

test("native and invalid modes do not perform any layout writes", ()=>{
  const f=liveFixture();
  const t=match(f);
  for(const [node,key] of [[f.inner,"paddingTop"],[f.inner,"paddingBottom"],[f.stack,"gap"],[f.list,"maxHeight"]]) {
    Object.defineProperty(node,key,{set(){throw Error("unexpected write");}});
  }
  for(const mode of ["native","constructor","invalid"]) assert.equal(shrinkComposer(t,mode).ok,true);
});

test("all compact profiles keep up to five list rows", ()=>{
  for(const mode of ["dense","compact","comfortable"]) {
    const f=liveFixture(8);
    assert.equal(shrinkComposer(match(f),mode).ok,true);
    assert.equal(f.list.maxHeight,5);
    assert.equal(f.list.getChildren().length,8);
  }
});

test("short model label includes actual assistant agent when known", ()=>{
  assert.equal(modelLabel([{type:"assistant",agent:"explore",model:{providerID:"p",id:"m"}}],[{providerID:"p",id:"m",name:"Model M"}],"running","fallback"),"Running · Explore · Model M (p)");
});

test("session agent may label a pending model but never supplies a model guess", ()=>{
  assert.equal(modelLabel([],[],"running","explore"),"Running · Explore · Model: pending");
});

test("debug text is opt-in and diagnostics keeps its state visible", ()=>{
  assert.equal(showProbeState({}),false);
  assert.equal(showProbeState({compact:true}),false);
  assert.equal(showProbeState({debug:true}),true);
  assert.equal(showProbeState({diagnostics:true}),true);
});

const usage = (input = 1000) => ({input,output:100,reasoning:50,cache:{read:200,write:150}});
const assistant = (id, model = "m", variant = "high", tokens = usage()) =>
  ({id,type:"assistant",model:{providerID:"p",id:model,variant},tokens});
const catalog = [{providerID:"p",id:"m",limit:{context:10000}},
  {providerID:"p",id:"other",limit:{context:20000}}];

test("metrics require explicit true and diagnostics takes precedence", () => {
  for (const options of [{},{metrics:false},{metrics:"true"},{metrics:1},{metrics:true,diagnostics:true}])
    assert.equal(showSessionMetrics(options),false);
  assert.equal(showSessionMetrics({metrics:true,mode:"native"}),true);
  assert.equal(showSessionMetrics({metrics:true,mode:"dense"}),true);
});
test("elapsed execution uses host busy time, not session creation", () => {
  assert.equal(executionLabel({created:1,busy:1000,idle:500},"running",74000),"Run 1m 13s");
  assert.equal(executionLabel({busy:1000},"running",1500),"Run 0s");
  assert.equal(executionLabel({busy:1000},"running",3661000),"Run 1h 1m");
});
test("idle execution freezes at host idle timestamp", () => {
  assert.equal(executionLabel({busy:1000,idle:74000},"idle",100000),"Last run 1m 13s");
  assert.equal(executionLabel({busy:1000,idle:74000},"idle",200000),"Last run 1m 13s");
});
test("stale or missing execution timestamps are not guessed", () => {
  for (const [time,state,now] of [
    [{created:1},"running",10000],[{busy:1000,idle:2000},"running",10000],
    [{busy:1000,idle:1000},"running",10000],[{busy:11000},"running",10000],
    [{busy:1000,idle:500},"idle",10000],[{busy:1000},"idle",10000],
    [{busy:1000,idle:12000},"idle",10000],[{busy:1000},"unknown",10000],
    [{busy:"1000"},"running",10000],[{busy:1000,idle:NaN},"running",10000],
    [{busy:1000},"running",NaN],
  ]) assert.equal(executionLabel(time,state,now),undefined);
});
test("context follows host token formula and exact model/provider", () => {
  assert.deepEqual(observedModelMetrics([assistant("a")],catalog),{variant:"high",tokens:1500,percent:15});
  assert.deepEqual(observedModelMetrics([assistant("a")],[{providerID:"q",id:"m",limit:{context:10}}]),
    {variant:"high",tokens:1500,percent:undefined});
});
test("latest observed step usage is not cumulative", () => {
  assert.deepEqual(observedModelMetrics([assistant("a"),assistant("b","m","low",usage(3000))],catalog),
    {variant:"low",tokens:3500,percent:35});
});
test("pending latest step may display last usage of the same model", () => {
  const latest = {...assistant("b","m","low"),tokens:undefined};
  assert.deepEqual(observedModelMetrics([assistant("a"),latest],catalog),{variant:"low",tokens:1500,percent:15});
});
test("previous model usage is not attributed to the new model", () => {
  const latest = {...assistant("b","other","low"),tokens:undefined};
  assert.deepEqual(observedModelMetrics([assistant("a"),latest],catalog),{variant:"low"});
  const otherProvider = {...latest,model:{providerID:"q",id:"m",variant:"low"}};
  assert.deepEqual(observedModelMetrics([assistant("a"),otherProvider],catalog),{variant:"low"});
});
test("completed compaction clears prior context usage but not variant", () => {
  const compacted = {id:"c",type:"compaction",status:"completed",tokens:usage()};
  assert.deepEqual(observedModelMetrics([assistant("a"),compacted],catalog),{variant:"high"});
  assert.deepEqual(observedModelMetrics([assistant("a"),compacted,assistant("b","m","low",usage(2000))],catalog),
    {variant:"low",tokens:2500,percent:25});
  assert.equal(observedModelMetrics([assistant("a"),{...compacted,status:"failed"}],catalog).percent,15);
});
test("revert boundary excludes reverted metrics and missing boundary fails closed", () => {
  const messages=[assistant("a"),{id:"r",type:"user"}];
  assert.equal(observedModelMetrics(messages,catalog,"r").percent,15);
  assert.deepEqual(observedModelMetrics([...messages,assistant("b")],catalog,"r"),{});
  assert.deepEqual(observedModelMetrics(messages,catalog,"missing"),{});
});
test("malformed tokens and missing variant are not fabricated", () => {
  for (const tokens of [null,{},usage(-1),usage(Infinity),{...usage(),cache:{read:0}},
    {input:0,output:0,reasoning:0,cache:{read:0,write:0}}])
    assert.deepEqual(observedModelMetrics([assistant("a","m","high",tokens)],catalog),{variant:"high"});
  const item=assistant("a");delete item.model.variant;
  assert.equal(observedModelMetrics([item],catalog).variant,undefined);
  assert.equal(observedModelMetrics([{...item,model:{providerID:"p",id:"m",variant:"  h\u001bigh  "}}],catalog).variant,"h igh");
});
test("missing model or messages omit attribution", () => {
  assert.deepEqual(observedModelMetrics([],catalog),{});
  assert.deepEqual(observedModelMetrics([{type:"assistant",model:{id:"m"}}],catalog),{});
});
test("unknown context limit shows token count, over-limit percentage is not clamped", () => {
  assert.equal(formatSessionMetrics("Run 4s",observedModelMetrics([assistant("a")],undefined)),
    "Run 4s · Ctx last 1,500t · Var high");
  assert.equal(observedModelMetrics([assistant("a","m","high",usage(12000))],catalog).percent,125);
});
test("metrics line represents unknowns and retains elapsed / last usage semantics", () => {
  assert.equal(formatSessionMetrics(undefined,{}),"Run — · Ctx last — · Var —");
  assert.equal(formatSessionMetrics("Last run 3s",{tokens:1500,percent:15,variant:"high"}),
    "Last run 3s · Ctx last 15% · Var high");
});
