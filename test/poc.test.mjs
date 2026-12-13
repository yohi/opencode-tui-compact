import assert from "node:assert/strict";
import { test } from "node:test";
import { EventEmitter } from "node:events";
import { isSupportedHostVersion, modelLabel, findComposer, shrinkComposer, restoreComposer, diagnoseComposer, compactListHeight, sameComposer, resolveMode, showProbeState, showSessionMetrics, executionLabel, observedModelMetrics, formatSessionMetrics, statusLayout, observeRenderRows, planComposer, sameComposerPlan, displayOptions, statusTone, contextTone, toneColor, modelStatusParts, sessionMetricParts } from "../poc.mjs";

test("host version matcher accepts only verified exact versions", ()=>{
  for (const version of ["2.3.2","2.5.1"]) assert.equal(isSupportedHostVersion(version),true);
  for (const version of ["2.4.2","2.5.0","2.5.2","2.6.0","2.5.1-preview.1","",undefined,null,2.5]) {
    assert.equal(isSupportedHostVersion(version),false);
  }
});

function makeFixture(labels = ["Subagents","Shell","Terminals","esc"]) {
  const box = (...children) => ({kind:"box",visible:true,getChildren:()=>children,paddingTop:1,paddingBottom:1,gap:1});
  const text = value => ({kind:"text",visible:true,plainText:value,chunks:[]});
  const header = box(box(...labels.slice(0,-1).map(text)),text(labels.at(-1)));
  const subagents = box();
  const shell = {kind:"placeholder",visible:false};
  const terminals = {kind:"placeholder",visible:false};
  const footer = box();
  footer.primaryAxis = "row";
  const stack = labels.includes("Terminals")
    ? box(header,subagents,shell,terminals,footer)
    : box(header,subagents,shell,footer);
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
  return {...f,rows,list,children,isBox,isScroll,hostVersion:"2.3.2"};
}
const match=f=>findComposer(f.anchor,f.isBox,f.isText,f.isScroll,f.hostVersion);

function childComposerFixture({active="Subagents",terminals=false}={}) {
  const labels=terminals
    ? ["Subagents","Shell","Terminals","esc"]
    : ["Subagents","Shell","esc"];
  const f=makeFixture(labels);
  const rows=[f.box()];
  const subagents=f.box(...rows);
  subagents.kind="scroll";subagents.maxHeight=5;
  subagents.getChildren=()=>rows;
  const shell=f.box();shell.kind="scroll";shell.maxHeight=5;
  const scripts={kind:"placeholder",visible:false};
  const terminal=f.box();terminal.kind="scroll";terminal.maxHeight=5;
  const terminalSlot={kind:"placeholder",visible:false};
  const footer=f.box();footer.primaryAxis="row";
  subagents.visible=active==="Subagents";
  shell.visible=active==="Shell";
  terminal.visible=active==="Terminals";
  const children=terminals
    ? [f.stack.getChildren()[0],subagents,shell,scripts,terminal,footer]
    : [f.stack.getChildren()[0],subagents,shell,scripts,terminalSlot,footer];
  f.stack.getChildren=()=>children;
  const isBox=n=>n?.kind==="box"||n?.kind==="scroll";
  const isScroll=n=>n?.kind==="scroll";
  return {...f,children,subagents,shell,scripts,terminal,terminalSlot,isBox,isScroll,hostVersion:"2.5.1"};
}

test("2.5.1 Child Session recognizes Scripts placeholder without a Scripts tab label",()=>{
  for (const terminals of [false,true]) {
    const f=childComposerFixture({terminals});
    const target=match(f);
    assert.equal(target?.list,f.subagents);
    assert.equal(shrinkComposer(target).ok,true);
    assert.equal(f.subagents.maxHeight,1);
    assert.equal(f.shell.maxHeight,5);
    assert.equal(f.scripts.visible,false);
    assert.equal(terminals ? f.terminal.visible : f.terminalSlot.visible,false);
    if (terminals) assert.equal(f.terminal.maxHeight,5);
    assert.equal(restoreComposer(target),true);
  }
});

test("2.5.1 Child Session with Shell or Terminals active does not cap its ScrollBox",()=>{
  for (const active of ["Shell","Terminals"]) {
    const f=childComposerFixture({active,terminals:true});
    const target=match(f);
    assert.equal(target.list,undefined);
    shrinkComposer(target);
    assert.equal(f.subagents.maxHeight,5);
    assert.equal(f.shell.maxHeight,5);
    assert.equal(f.terminal.maxHeight,5);
  }
});

test("2.5.1 Child Session rejects a Scripts label or an unexpected sibling",()=>{
  const labeled=childComposerFixture();
  const labels=["Subagents","Shell","Scripts","esc"];
  const header=labeled.box(
    labeled.box(...labels.slice(0,-1).map(value=>({kind:"text",visible:true,plainText:value}))),
    {kind:"text",visible:true,plainText:"esc"},
  );
  labeled.stack.getChildren=()=>[
    header,
    ...labeled.children.slice(1),
  ];
  assert.equal(match(labeled),undefined);

  const extra=childComposerFixture();
  extra.stack.getChildren=()=>[...extra.children.slice(0,-1),extra.box(),extra.children.at(-1)];
  assert.equal(match(extra),undefined);
});

test("2.5.1 Child Session rejects a visible non-Subagents position for list resizing",()=>{
  const f=childComposerFixture();
  f.scripts.visible=true;
  const target=match(f);
  assert.equal(target.list,undefined);
  shrinkComposer(target);
  assert.equal(f.subagents.maxHeight,5);
  assert.equal(f.shell.maxHeight,5);
});

test("2.5.1 Child Session tree is not accepted under the 2.3.2 contract",()=>{
  const f=childComposerFixture();
  assert.equal(findComposer(f.anchor,f.isBox,f.isText,f.isScroll,"2.3.2"),undefined);
});

test("unsupported Host versions are rejected by the composer matcher and diagnostics",()=>{
  const f=childComposerFixture();
  assert.equal(findComposer(f.anchor,f.isBox,f.isText,f.isScroll,"2.5.2"),undefined);
  assert.equal(diagnoseComposer(f.anchor,f.isBox,f.isText,"2.5.2").matchStage,"unsupported-host");
  assert.equal(f.inner.paddingTop,1);
  assert.equal(f.stack.gap,1);
});

test("2.5.1 tab change restores the previously compacted Subagents list",()=>{
  const f=childComposerFixture();
  const previous=match(f);
  shrinkComposer(previous);
  f.subagents.visible=false;
  f.shell.visible=true;
  assert.equal(sameComposer(previous,match({...f,active:"Shell"})),false);
  assert.equal(restoreComposer(previous),true);
  assert.equal(f.subagents.maxHeight,5);
});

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

test("adaptive layout is opt-in and preserves all baseline presets", () => {
  for (const mode of ["dense","compact","comfortable","native"]) {
    for (const metrics of [true,false]) {
      const expected={bottom:mode==="dense"?0:1,metrics};
      for (const adaptive of [undefined,false,"true",1,null]) {
        assert.deepEqual(statusLayout({mode,metrics,adaptive},8),expected);
      }
      assert.deepEqual(statusLayout({mode,metrics,adaptive:true},21),expected);
    }
  }
});
test("adaptive thresholds save one row at 13–20 rows and a metrics row at 12 or fewer", () => {
  const options={mode:"comfortable",metrics:true,adaptive:true};
  for (const rows of [1,8,12]) assert.deepEqual(statusLayout(options,rows),{bottom:0,metrics:false});
  for (const rows of [13,16,20]) assert.deepEqual(statusLayout(options,rows),{bottom:0,metrics:true});
  for (const rows of [21,40]) assert.deepEqual(statusLayout(options,rows),{bottom:1,metrics:true});
});
test("adaptive never enables disabled metrics and preserves dense spacing", () => {
  assert.deepEqual(statusLayout({adaptive:true,metrics:false},15),{bottom:0,metrics:false});
  assert.deepEqual(statusLayout({adaptive:true,metrics:"true"},40),{bottom:1,metrics:false});
  assert.deepEqual(statusLayout({adaptive:true,mode:"dense",metrics:true},40),{bottom:0,metrics:true});
  assert.deepEqual(statusLayout({adaptive:true,mode:"dense",metrics:true},10),{bottom:0,metrics:false});
});
test("diagnostics takes precedence at every size", () => {
  for (const mode of ["dense","compact","comfortable","native"]) {
    for (const rows of [1,12,20,21]) {
      assert.deepEqual(statusLayout({adaptive:true,metrics:true,diagnostics:true,mode},rows),
        {bottom:mode==="dense"?0:1,metrics:false});
    }
  }
});
test("invalid or missing render height preserves original layout", () => {
  for (const rows of [undefined,null,0,-1,1.5,"10",NaN,Infinity]) {
    assert.deepEqual(statusLayout({adaptive:true,metrics:true,mode:"comfortable"},rows),{bottom:1,metrics:true});
  }
});
test("resize observation reads accepted geometry, supports shrinking and growing", () => {
  const renderer=Object.assign(new EventEmitter(),{height:40,width:100});
  const options={adaptive:true,metrics:true,mode:"comfortable"};
  const layouts=[];
  const dispose=observeRenderRows(renderer,rows=>layouts.push(statusLayout(options,rows)));
  for (const height of [20,12,13,21]) {
    renderer.height=height;
    renderer.emit("resize",100,height);
  }
  assert.deepEqual(layouts,[
    {bottom:1,metrics:true},{bottom:0,metrics:true},{bottom:0,metrics:false},
    {bottom:0,metrics:true},{bottom:1,metrics:true},
  ]);
  dispose();
  assert.equal(renderer.listenerCount("resize"),0);
  renderer.height=8;
  renderer.emit("resize",100,8);
  assert.equal(layouts.length,5);
});
test("resize listener lifetimes are independent and initial read failure is cleaned up", () => {
  const renderer=Object.assign(new EventEmitter(),{height:22});
  let a=0,b=0;
  const removeA=observeRenderRows(renderer,()=>a++);
  const removeB=observeRenderRows(renderer,()=>b++);
  removeA();
  renderer.emit("resize");
  assert.equal(a,1);
  assert.equal(b,2);
  assert.throws(()=>observeRenderRows(renderer,()=>{throw Error("initial read failed");}),/initial read failed/);
  assert.equal(renderer.listenerCount("resize"),1);
  removeB();
  assert.equal(renderer.listenerCount("resize"),0);
});

const adaptiveComposerOptions = {adaptiveComposer:true};

test("adaptive composer is independently opt-in and preserves existing settings", ()=>{
  const f=liveFixture(8);
  const t=match(f);
  for(const options of [{},{adaptive:true},{adaptiveComposer:false},{adaptiveComposer:"true"},{adaptiveComposer:1}]) {
    for(const mode of ["dense","compact","comfortable"]) {
      assert.deepEqual(planComposer(t,mode,options,8),{target:t,mode});
    }
  }
});
test("adaptive composer caps matched list to 1, 3 or 5 rows without removing entries", ()=>{
  for(const [rows,cap] of [[1,1],[12,1],[13,3],[20,3],[21,5],[40,5]]) {
    const f=liveFixture(8);
    const t=match(f);
    const plan=planComposer(t,"comfortable",adaptiveComposerOptions,rows);
    assert.equal(plan.target.listHeight,cap);
    assert.equal(plan.mode,rows<=12?"dense":"comfortable");
    assert.equal(shrinkComposer(plan.target,plan.mode).ok,true);
    assert.equal(f.list.maxHeight,cap);
    assert.equal(f.rows.length,8);
    assert.equal(f.inner.paddingTop,rows<=12?0:1);
    assert.equal(f.inner.paddingBottom,rows<=12?0:1);
    assert.equal(f.stack.gap,rows<=12?0:1);
    assert.equal(t.listHeight,5);
  }
});
test("adaptive never expands a list beyond its actual visible row count", ()=>{
  for(const count of [0,1,2,4,8]) {
    const f=liveFixture(count);
    for(const [rows,cap] of [[10,1],[16,3],[30,5]]) {
      const p=planComposer(match(f),"compact",adaptiveComposerOptions,rows);
      assert.equal(p.target.listHeight,Math.max(1,Math.min(count,cap)));
    }
  }
});
test("adaptive composer ignores invalid heights, native mode and diagnostics", ()=>{
  const f=liveFixture(8), t=match(f);
  for(const rows of [undefined,null,0,-1,NaN,Infinity,12.5,"12"]) {
    assert.deepEqual(planComposer(t,"comfortable",adaptiveComposerOptions,rows),{target:t,mode:"comfortable"});
  }
  for(const mode of ["native","invalid","constructor"]) {
    assert.deepEqual(planComposer(t,mode,adaptiveComposerOptions,8),{target:t,mode});
  }
  assert.deepEqual(planComposer(t,"comfortable",{adaptiveComposer:true,diagnostics:true},8),{target:t,mode:"comfortable"});
});
test("adaptive composer leaves Shell, Terminals and ambiguous list matching at baseline", ()=>{
  for(const tab of [2,3]) {
    const f=liveFixture(8);
    const before=planComposer(match(f),"comfortable",adaptiveComposerOptions,8);
    shrinkComposer(before.target,before.mode);
    const other=f.box();other.kind="scroll";other.maxHeight=5;
    f.children[1]={visible:false};
    f.children[tab]=other;
    const t=match(f);
    const next=planComposer(t,"comfortable",adaptiveComposerOptions,8);
    assert.equal(t.list,undefined);
    assert.deepEqual(next,{target:t,mode:"comfortable"});
    assert.equal(sameComposerPlan(before,next),false);
    assert.equal(restoreComposer(before.target),true);
    assert.equal(f.list.maxHeight,5);
    shrinkComposer(next.target,next.mode);
    assert.equal(other.maxHeight,5);
    assert.equal(f.inner.paddingTop,1);
  }
  const f=liveFixture(8);f.children[2].visible=true;
  const t=match(f);
  assert.equal(t.list,undefined);
  assert.deepEqual(planComposer(t,"comfortable",adaptiveComposerOptions,8),{target:t,mode:"comfortable"});
});
test("same plan detects effective spacing changes even when one list row remains", ()=>{
  const f=liveFixture(1);
  const plans=[40,12,13,21].map(rows=>planComposer(match(f),"comfortable",adaptiveComposerOptions,rows));
  assert.equal(sameComposerPlan(undefined,plans[0]),false);
  assert.equal(sameComposerPlan(plans[0],plans[1]),false);
  assert.equal(sameComposerPlan(plans[1],plans[2]),false);
  assert.equal(sameComposerPlan(plans[2],plans[3]),true);
  assert.equal(sameComposerPlan(plans[0],planComposer(match(liveFixture(1)),"comfortable",adaptiveComposerOptions,40)),false);
});
test("resize and row changes update same list and restore configured preset on expansion", ()=>{
  const f=liveFixture(8);
  let prior;
  for(const [rows,cap,mode] of [[40,5,"comfortable"],[16,3,"comfortable"],[12,1,"dense"],[40,5,"comfortable"]]) {
    const p=planComposer(match(f),"comfortable",adaptiveComposerOptions,rows);
    assert.equal(sameComposerPlan(prior,p),false);
    assert.equal(shrinkComposer(p.target,p.mode).ok,true);
    assert.equal(f.list.maxHeight,cap);
    assert.equal(p.mode,mode);
    prior=p;
  }
  assert.equal(sameComposerPlan(prior,planComposer(match(f),"comfortable",adaptiveComposerOptions,40)),true);
  f.rows.splice(2);
  const next=planComposer(match(f),"comfortable",adaptiveComposerOptions,40);
  assert.equal(sameComposerPlan(prior,next),false);
  shrinkComposer(next.target,next.mode);
  assert.equal(f.list.maxHeight,2);
  assert.equal(restoreComposer(next.target),true);
  assert.equal(f.list.maxHeight,5);
  assert.equal(f.stack.gap,1);
  assert.equal(f.inner.paddingTop,1);
});
test("adaptive setter failure restores pinned native defaults", ()=>{
  const f=liveFixture(8);
  let height=5;
  Object.defineProperty(f.list,"maxHeight",{get:()=>height,set(value){height=value;if(value===1)throw Error("fixture");}});
  const p=planComposer(match(f),"comfortable",adaptiveComposerOptions,8);
  assert.deepEqual(shrinkComposer(p.target,p.mode),{ok:false,restored:true});
  assert.equal(height,5);
  assert.equal(f.inner.paddingTop,1);
  assert.equal(f.inner.paddingBottom,1);
  assert.equal(f.stack.gap,1);
});

test("display defaults and invalid fields preserve the original text", ()=>{
  const defaults=displayOptions();
  assert.deepEqual(defaults,{agent:true,provider:true,elapsed:true,context:true,variant:true,model:"name",metricOrder:["elapsed","context","variant"],colors:false});
  for(const display of [null,[],true,"false",{agent:0,provider:"false",elapsed:null,context:1,variant:"false",model:"invalid",metricOrder:["elapsed","elapsed","variant"]}]) {
    assert.deepEqual(displayOptions({display}),defaults);
  }
  assert.deepEqual(displayOptions({statusColors:"true"}),defaults);
});
test("display flags omit only explicitly disabled agent and provider", ()=>{
  const msg=[{type:"assistant",agent:"general",model:{providerID:"p",id:"m"}}];
  const models=[{providerID:"p",id:"m",name:"Model M"}];
  assert.equal(modelLabel(msg,models,"idle",undefined,{display:{agent:false,provider:false}}),"Idle · Last: Model M");
  assert.equal(modelLabel(msg,[],"running",undefined,{display:{provider:false}}),"Running · General · m");
  assert.equal(modelLabel([],[],"running","general",{display:{agent:false,provider:false}}),"Running · Model: pending");
  assert.equal(modelLabel(msg,models,"idle",undefined,{display:{model:"id"}}),"Idle · General · Last: p/m");
});
test("status tones retain text and distinguish running idle unknown", ()=>{
  for(const [state,label,tone] of [["running","Running","success"],["idle","Idle","muted"],["unexpected","Unknown","info"]]) {
    const p=modelStatusParts([],[],state,"general",{statusColors:true});
    assert.deepEqual(p,{state:label,tone,detail:" · General · Model: pending"});
    assert.equal(statusTone(state,false),"muted");
  }
});
test("context tone uses recorded percentage thresholds without clamping", ()=>{
  for(const [percent,tone] of [[0,"success"],[79,"success"],[80,"warning"],[94,"warning"],[95,"error"],[100,"error"],[130,"error"]]) {
    assert.equal(contextTone({tokens:1000,percent},true),tone);
    assert.equal(contextTone({tokens:1000,percent},false),"muted");
  }
  for(const m of [{},{tokens:1000},{percent:95},{tokens:0,percent:95},{tokens:1000,percent:NaN},{tokens:1000,percent:Infinity},{tokens:1000,percent:-1},{tokens:1000,percent:"95"}]) {
    assert.equal(contextTone(m,true),"muted");
  }
});
test("theme tone resolves semantic feedback and falls back to muted", ()=>{
  const theme={text:{muted:"gray",feedback:{success:{base:"green"},warning:{base:"yellow"},error:{base:"red"},info:{base:"blue"}}}};
  for(const [tone,color] of [["muted","gray"],["success","green"],["warning","yellow"],["error","red"],["info","blue"],["constructor","gray"]]) {
    assert.equal(toneColor(theme,tone),color);
  }
  assert.equal(toneColor({text:{muted:"fallback"}},"error"),"fallback");
  theme.text.feedback.success.base="new-green";
  assert.equal(toneColor(theme,"success"),"new-green");
});
test("metric fields are independent and separators remain correct", ()=>{
  const m={tokens:1000,percent:80,variant:"high"};
  const options={metrics:true,statusColors:true,display:{elapsed:false,variant:false}};
  assert.deepEqual(sessionMetricParts("Run 3s",m,options),[{text:"Ctx last 80%",tone:"warning"}]);
  assert.equal(formatSessionMetrics("Run 3s",m,options),"Ctx last 80%");
  assert.equal(formatSessionMetrics(undefined,{}, {display:{context:false}}),"Run — · Var —");
  assert.equal(formatSessionMetrics("Run 3s",m,{display:{elapsed:false,context:false,variant:false}}),"");
});
test("metric ordering requires a complete unique permutation and filters disabled items", ()=>{
  const m={tokens:1000,percent:2,variant:"high"};
  const order=["variant","context","elapsed"];
  assert.equal(formatSessionMetrics("Run 3s",m,{display:{metricOrder:order,context:false}}),"Var high · Run 3s");
  assert.deepEqual(order,["variant","context","elapsed"]);
  for(const metricOrder of [[],["context","elapsed"],["variant","context","other"],["elapsed","elapsed","variant"],"variant"]) {
    assert.equal(formatSessionMetrics("Run 3s",m,{display:{metricOrder}}),"Run 3s · Ctx last 2% · Var high");
  }
});
test("all metrics disabled consumes no row and cannot override adaptive or master switch", ()=>{
  const display={elapsed:false,context:false,variant:false};
  assert.equal(showSessionMetrics({metrics:true,display}),false);
  for(const rows of [8,16,40]) assert.equal(statusLayout({metrics:true,adaptive:true,display},rows).metrics,false);
  assert.equal(showSessionMetrics({metrics:false,display:{elapsed:true}}),false);
  assert.equal(showSessionMetrics({metrics:true,display:{elapsed:false,context:false}}),true);
  assert.equal(statusLayout({metrics:true,adaptive:true,display:{elapsed:false}},8).metrics,false);
});
test("diagnostic mode preserves status text and suppresses metrics and colors", ()=>{
  const options={diagnostics:true,statusColors:true,metrics:true,display:{agent:false,provider:false,elapsed:false,model:"id",metricOrder:["variant","context","elapsed"]}};
  assert.deepEqual(displayOptions(options),displayOptions());
  assert.equal(showSessionMetrics(options),false);
  assert.equal(modelLabel([],[],"running","general",options),"Running · General · Model: pending");
  assert.equal(modelStatusParts([],[],"running","general",options).tone,"muted");
});
