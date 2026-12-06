import assert from "node:assert/strict";
import { test } from "node:test";
import { modelLabel, findComposer, shrinkComposer, restoreComposer, diagnoseComposer } from "../poc.mjs";

function makeFixture(labels = ["Subagents","Shell","Terminals","esc"]) {
  const box = (...children) => ({kind:"box",visible:true,getChildren:()=>children,paddingTop:1,paddingBottom:1,gap:1});
  const text = value => ({kind:"text",chunks:[{text:value}]});
  const header = box(box(...labels.slice(0,-1).map(text)),text(labels.at(-1)));
  const stack = box(header,box(),box());
  const inner = box(stack);
  const outer = box(inner);
  const anchor = box();
  anchor.parent = box(anchor,outer);
  return {anchor,outer,inner,stack,isBox:n=>n?.kind==="box",isText:n=>n?.kind==="text",box};
}

test("active assistant model uses observed provider and catalog name", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m"},time:{created:1}}],[{providerID:"p",id:"m",name:"Model M"}],"running"),"Running · Observed model: Model M (p)") });

test("no assistant is pending rather than inherited root model", ()=>{assert.equal(modelLabel([{type:"user",model:{providerID:"root",id:"x"}}],[],"running"),"Running · Model: pending")});

test("completed assistant does not imply session idle", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m"},time:{completed:2}}],[],"running"),"Running · Observed model: p/m")});

test("latest assistant wins over earlier model", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"old"},time:{completed:1}},{type:"assistant",model:{providerID:"q",id:"new"},time:{created:2}}],[],"running"),"Running · Observed model: q/new")});

test("malformed model is not guessed", ()=>{assert.equal(modelLabel([{type:"assistant",model:{id:"m"}}],[],"running"),"Running · Model: pending")});

test("control characters are removed", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m\nx"}}],[],"running"),"Running · Observed model: p/m x")});

test("composer fingerprint permits pinned layout and reversible padding change", ()=>{const f=makeFixture();const target=findComposer(f.anchor,f.isBox,f.isText);assert.equal(target.inner,f.inner);assert.equal(shrinkComposer(target).ok,true);assert.equal(f.inner.paddingTop,0);assert.equal(f.inner.paddingBottom,0);assert.equal(f.stack.gap,0);assert.equal(restoreComposer(target),true);assert.equal(f.inner.paddingTop,1);assert.equal(f.inner.paddingBottom,1);assert.equal(f.stack.gap,1)});

test("two-tab composer supported", ()=>{const f=makeFixture(["Subagents","Shell","esc"]);assert.equal(findComposer(f.anchor,f.isBox,f.isText).outer,f.outer)});

test("unrecognized header is rejected", ()=>{const f=makeFixture(["Permission","Shell","esc"]);assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined);assert.equal(f.inner.paddingTop,1)});

test("hidden composer is rejected", ()=>{const f=makeFixture();f.outer.visible=false;assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined)});

test("interposed sibling is rejected without scanning other nodes", ()=>{const f=makeFixture();f.anchor.parent=f.box(f.anchor,f.box(),f.outer);assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined)});

test("partial mutation rolls back and reports failure", ()=>{const f=makeFixture();Object.defineProperty(f.stack,"gap",{set(value){if(value===0)throw Error("fixture");}});const result=shrinkComposer(findComposer(f.anchor,f.isBox,f.isText));assert.equal(result.ok,false);assert.equal(result.restored,true);assert.equal(f.inner.paddingTop,1);assert.equal(f.inner.paddingBottom,1)});

test("idle and unknown statuses do not imply an active model", ()=>{
  const messages=[{type:"assistant",model:{providerID:"p",id:"m"},time:{completed:2}}];
  assert.equal(modelLabel(messages,[],"idle"),"Idle · Last model: p/m");
  assert.equal(modelLabel(messages,[],undefined),"Unknown · Observed model: p/m");
});

test("diagnosis identifies header mismatch without exposing arbitrary text", ()=>{
  const f=makeFixture(["secret-example","Shell","esc"]);
  const d=diagnoseComposer(f.anchor,f.isBox,f.isText);
  assert.equal(d.matchStage,"header-fingerprint");
  assert.equal(JSON.stringify(d).includes("secret-example"),false);
  assert.equal(f.inner.paddingTop,1);
  assert.equal(f.stack.gap,1);
});

test("diagnosis distinguishes chunks from plain text and leaves matcher unchanged", ()=>{
  const f=makeFixture();
  const label=f.stack.getChildren()[0].getChildren()[0].getChildren()[0];
  label.chunks=[];
  label.plainText="Subagents";
  const d=diagnoseComposer(f.anchor,f.isBox,f.isText);
  assert.equal(d.matchStage,"header-fingerprint");
  assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined);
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
