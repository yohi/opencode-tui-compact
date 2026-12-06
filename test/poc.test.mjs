import assert from "node:assert/strict";
import { test } from "node:test";
import { modelLabel, findComposer, shrinkComposer, restoreComposer } from "../poc.mjs";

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

test("active assistant model uses observed provider and catalog name", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m"},time:{created:1}}],[{providerID:"p",id:"m",name:"Model M"}],"running"),"Model: Model M (p)") });

test("no assistant is pending rather than inherited root model", ()=>{assert.equal(modelLabel([{type:"user",model:{providerID:"root",id:"x"}}],[],"running"),"Model: pending")});

test("completed previous message is explicitly last even while running", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m"},time:{completed:2}}],[],"running"),"Last model: p/m")});

test("latest assistant wins over earlier model", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"old"},time:{completed:1}},{type:"assistant",model:{providerID:"q",id:"new"},time:{created:2}}],[],"running"),"Model: q/new")});

test("malformed model is not guessed", ()=>{assert.equal(modelLabel([{type:"assistant",model:{id:"m"}}],[],"running"),"Model: pending")});

test("control characters are removed", ()=>{assert.equal(modelLabel([{type:"assistant",model:{providerID:"p",id:"m\nx"}}],[],"running"),"Model: p/m x")});

test("composer fingerprint permits pinned layout and reversible padding change", ()=>{const f=makeFixture();const target=findComposer(f.anchor,f.isBox,f.isText);assert.equal(target.inner,f.inner);assert.equal(shrinkComposer(target).ok,true);assert.equal(f.inner.paddingTop,0);assert.equal(f.inner.paddingBottom,0);assert.equal(f.stack.gap,0);assert.equal(restoreComposer(target),true);assert.equal(f.inner.paddingTop,1);assert.equal(f.inner.paddingBottom,1);assert.equal(f.stack.gap,1)});

test("two-tab composer supported", ()=>{const f=makeFixture(["Subagents","Shell","esc"]);assert.equal(findComposer(f.anchor,f.isBox,f.isText).outer,f.outer)});

test("unrecognized header is rejected", ()=>{const f=makeFixture(["Permission","Shell","esc"]);assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined);assert.equal(f.inner.paddingTop,1)});

test("hidden composer is rejected", ()=>{const f=makeFixture();f.outer.visible=false;assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined)});

test("interposed sibling is rejected without scanning other nodes", ()=>{const f=makeFixture();f.anchor.parent=f.box(f.anchor,f.box(),f.outer);assert.equal(findComposer(f.anchor,f.isBox,f.isText),undefined)});

test("partial mutation rolls back and reports failure", ()=>{const f=makeFixture();Object.defineProperty(f.stack,"gap",{set(value){if(value===0)throw Error("fixture");}});const result=shrinkComposer(findComposer(f.anchor,f.isBox,f.isText));assert.equal(result.ok,false);assert.equal(result.restored,true);assert.equal(f.inner.paddingTop,1);assert.equal(f.inner.paddingBottom,1)});
