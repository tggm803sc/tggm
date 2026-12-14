#!/usr/bin/env node
/**
 * Preview a connected TGG handoff. No network access, GitHub dispatch, or writes.
 * This CLI is intentionally not a scheduler or an approval mechanism.
 */
import {planTask} from './bridge.mjs';
const fields={'--operation':'operation','--issue':'issueNumber','--agent':'agent',
  '--site':'site','--path':'path','--pr':'prNumber'};
function parse(argv){
  const values={};
  while(argv.length){
    const flag=argv.shift(),key=fields[flag];
    if(!key||!argv.length||Object.hasOwn(values,key))
      throw new Error('one_os_invalid_arguments');
    values[key]=argv.shift();
  }
  if(values.prNumber!==undefined){
    if(!/^[1-9][0-9]{0,7}$/.test(values.prNumber))throw new Error('one_os_invalid_pr');
    values.prNumber=Number(values.prNumber);
  }
  if(!values.operation)throw new Error('one_os_operation_required');
  return values;
}
try{
  const task=planTask(parse(process.argv.slice(2)));
  process.stdout.write(JSON.stringify(task,null,2)+'\n');
}catch(error){
  process.stderr.write(String(error?.message||'one_os_unknown_error').slice(0,90)+'\n');
  process.exitCode=2;
}
