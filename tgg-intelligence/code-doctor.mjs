/* Deterministic, read-only log diagnostics for TGG Code Doctor.
 * This module parses supplied text only: it never executes commands, reads
 * project files, or sends log content to an external provider.
 */
import {stripVTControlCharacters} from 'node:util';

const MAX_LOG_CHARS = 200000;
const MAX_DIAGNOSTICS = 500;
const SECRET_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi,
  /\b(api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password)\s*[:=]\s*["']?[^"'\s,;]+/gi,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bsk-[A-Za-z0-9_-]{20,}\b/g
];

function redact(value){
  let text=String(value??'');
  for(const pattern of SECRET_PATTERNS)text=text.replace(pattern,'[REDACTED]');
  return text;
}

function classifyHint(code,message){
  const value=(String(code||'')+' '+String(message||'')).toLowerCase();
  if(/module_not_found|cannot find module|module not found|failed to resolve import|could not resolve|is not exported by/.test(value))
    return {category:'dependency_or_import',hint:'A referenced package or module may be missing or unresolved.',confidence:'medium'};
  if(/cannot find name|cannot find symbol|is not defined|undeclared identifier|undefined reference|unresolved reference/.test(value))
    return {category:'missing_symbol',hint:'A symbol may be misspelled, out of scope, or not imported/declared.',confidence:'low'};
  if(/permission denied|eacces|eperm|access is denied/.test(value))
    return {category:'permissions',hint:'The process may lack permission for the referenced resource.',confidence:'medium'};
  if(/assertionerror|assertion failed|expected .* to (equal|be|match)|test failed|not ok\s+\d+/.test(value))
    return {category:'test_assertion',hint:'A test expectation failed; compare expected behavior with the actual result.',confidence:'low'};
  if(/type error|type mismatch|not assignable|cannot convert/.test(value))
    return {category:'type_mismatch',hint:'The reported value or expression may not satisfy the expected type.',confidence:'low'};
  if(/out of memory|heap out of memory|allocation failed/.test(value))
    return {category:'resource_exhaustion',hint:'The process may have exceeded its available memory budget.',confidence:'medium'};
  return {category:'unclassified',hint:'Review the diagnostic and surrounding log context; no reliable root-cause pattern matched.',confidence:'low'};
}

function parseLine(line,lineNumber){
  let match=line.match(/^(.+?)\((\d+),(\d+)\)\s*:\s*(fatal error|error|warning|note)\s*([A-Za-z]+\d+)?\s*:\s*(.*)$/i);
  if(match)return {file:redact(match[1]),line:Number(match[2]),column:Number(match[3]),severity:/warning/i.test(match[4])?'warning':/note/i.test(match[4])?'info':'error',code:match[5]||null,message:redact(match[6]),log_line:lineNumber};
  match=line.match(/^(.+?):(\d+):(\d+):\s*(fatal error|error|warning|note):\s*(.*)$/i);
  if(match)return {file:redact(match[1]),line:Number(match[2]),column:Number(match[3]),severity:/warning/i.test(match[4])?'warning':/note/i.test(match[4])?'info':'error',code:null,message:redact(match[5]),log_line:lineNumber};
  match=line.match(/^(.+?):(\d+):\s*(fatal error|error|warning|note):\s*(.*)$/i);
  if(match)return {file:redact(match[1]),line:Number(match[2]),column:null,severity:/warning/i.test(match[3])?'warning':/note/i.test(match[3])?'info':'error',code:null,message:redact(match[4]),log_line:lineNumber};
  match=line.match(/^(error|warning)\s+(TS\d+)\s*:\s*(.*)$/i);
  if(match)return {file:null,line:null,column:null,severity:match[1].toLowerCase(),code:match[2],message:redact(match[3]),log_line:lineNumber};
  match=line.match(/^([ewi]):\s+(?:file:\/\/)?(.+?\.(?:kt|kts)):(\d+):(\d+):\s*(.+)$/i);
  if(match){
    const severity={e:'error',w:'warning',i:'info'}[match[1].toLowerCase()];
    return {file:redact(match[2]),line:Number(match[3]),column:Number(match[4]),severity,code:null,message:redact(match[5]),log_line:lineNumber};
  }
  match=line.match(/^(?:e: )?(?:file:\/\/)?(.+?\.(?:java|kt|kts|scala)):\s*\((\d+),\s*(\d+)\):\s*(error|warning):\s*(.*)$/i);
  if(match)return {file:redact(match[1]),line:Number(match[2]),column:Number(match[3]),severity:match[4].toLowerCase(),code:null,message:redact(match[5]),log_line:lineNumber};
  match=line.match(/^(.+?\.(?:java|kt|kts)):(\d+):\s*(error|warning):\s*(.*)$/i);
  if(match)return {file:redact(match[1]),line:Number(match[2]),column:null,severity:match[3].toLowerCase(),code:null,message:redact(match[4]),log_line:lineNumber};
  match=line.match(/^  File ["'](.+?)["'], line (\d+)(?:, in .*)?$/);
  if(match)return {file:redact(match[1]),line:Number(match[2]),column:null,severity:'error',code:'PY_TRACEBACK',message:'Python traceback frame',log_line:lineNumber};
  match=line.match(/^(.+?\.go):(\d+):(\d+):\s*(.*)$/);
  if(match)return {file:redact(match[1]),line:Number(match[2]),column:Number(match[3]),severity:'error',code:null,message:redact(match[4]),log_line:lineNumber};
  match=line.match(/^(.+?) \((\d+):(\d+)\):\s*(.+? is not exported by .+)$/);
  if(match)return {file:redact(match[1]),line:Number(match[2]),column:Number(match[3])+1,severity:'error',code:'ROLLUP_MISSING_EXPORT',message:redact(match[4]),log_line:lineNumber};
  match=line.match(/^(?:Error:\s+)?\[vite\]:\s+(Rollup failed to resolve import ["'][^"']+["'] from ["']([^"']+)["']\.?)/i);
  if(match)return {file:redact(match[2]),line:null,column:null,severity:'error',code:'VITE_UNRESOLVED_IMPORT',message:redact(match[1]),log_line:lineNumber};
  match=line.match(/^(not ok\s+\d+\s*-?\s*.*)$/i);
  if(match)return {file:null,line:null,column:null,severity:'error',code:'TEST_FAILURE',message:redact(match[1]),log_line:lineNumber};
  if(/^(AssertionError|Error:|TypeError:|ReferenceError:|SyntaxError:|NameError:|ImportError:|ModuleNotFoundError:)/.test(line.trim()))
    return {file:null,line:null,column:null,severity:'error',code:'RUNTIME_ERROR',message:redact(line.trim()),log_line:lineNumber};
  return null;
}

export function analyzeBuildLog(input,{maxDiagnostics=100}={}){
  if(typeof input!=='string')throw new Error('log_must_be_text');
  if(input.length>MAX_LOG_CHARS)throw new Error('log_too_large');
  const lines=input.split(/\r?\n/);
  const diagnostics=[];
  for(let i=0;i<lines.length && diagnostics.length<MAX_DIAGNOSTICS;i++){
    const parsed=parseLine(stripVTControlCharacters(lines[i]),i+1);
    if(!parsed)continue;
    parsed.hint=classifyHint(parsed.code,parsed.message);
    diagnostics.push(parsed);
  }
  const groups=new Map();
  for(const item of diagnostics){
    const key=[item.severity,item.code||'',item.file||'',item.message.toLowerCase().replace(/\s+/g,' ').trim()].join('|');
    const group=groups.get(key)||{severity:item.severity,code:item.code,file:item.file,message:item.message,count:0,locations:[],hint:item.hint};
    group.count++;
    if(group.locations.length<5)group.locations.push({line:item.line,column:item.column,log_line:item.log_line});
    groups.set(key,group);
  }
  const grouped=[...groups.values()].sort((a,b)=>{
    const rank={error:0,warning:1,info:2};
    return rank[a.severity]-rank[b.severity] || b.count-a.count || String(a.file||'').localeCompare(String(b.file||''));
  }).slice(0,Math.max(1,Math.min(200,Number(maxDiagnostics)||100)));
  const counts={errors:0,warnings:0,info:0};
  for(const item of diagnostics){if(item.severity==='error')counts.errors++;else if(item.severity==='warning')counts.warnings++;else counts.info++;}
  return {
    ok:true,mode:'read-only-log-analysis',source:'supplied-text-only',
    summary:{lines:lines.length,parsed:diagnostics.length,groups:grouped.length,...counts,truncated:diagnostics.length===MAX_DIAGNOSTICS},
    diagnostics:grouped
  };
}
