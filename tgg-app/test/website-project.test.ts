import test from "node:test";
import assert from "node:assert/strict";
import {parseWebsiteDocument} from "../src/lib/websites/project.ts";
const doc={name:"Living City",slug:"living-city",accent:"#c7ff00",background:"#080d14",sections:[{id:"hero",kind:"hero",title:"Hello",body:"World",action:"Enter"}]};
test("accepts the builder document and versioned export envelope",()=>{assert.equal(parseWebsiteDocument(doc).ok,true);assert.equal(parseWebsiteDocument({schema:"tgg.website-project.v1",project:doc}).ok,true)});
test("rejects unsafe slug, theme, and empty sections",()=>{assert.deepEqual(parseWebsiteDocument({...doc,slug:"../x"}),{ok:false,error:"invalid_slug"});assert.deepEqual(parseWebsiteDocument({...doc,accent:"red"}),{ok:false,error:"invalid_theme"});assert.deepEqual(parseWebsiteDocument({...doc,sections:[]}),{ok:false,error:"invalid_sections"})});
test("rejects duplicate ids and more than eighty sections",()=>{assert.deepEqual(parseWebsiteDocument({...doc,sections:[doc.sections[0],doc.sections[0]]}),{ok:false,error:"invalid_section_id"});assert.deepEqual(parseWebsiteDocument({...doc,sections:Array.from({length:81},(_,i)=>({...doc.sections[0],id:"s-"+i}))}),{ok:false,error:"invalid_sections"})});
test("rejects oversized document fields",()=>{assert.deepEqual(parseWebsiteDocument({...doc,sections:[{...doc.sections[0],body:"x".repeat(512*1024)}]}),{ok:false,error:"invalid_section_content"})});
