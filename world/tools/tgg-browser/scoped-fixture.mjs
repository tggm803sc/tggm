#!/usr/bin/env node
import {runScopedFixture} from './src/scoped-fixture.mjs';
// Explicit operator CLI approval, fixed synthetic workflow only. No arbitrary URL/selector/data.
if(process.argv.length!==3||process.argv[2]!=='--allow-fixture'){
 console.error('HOLD: explicitly approve this disposable fixture with --allow-fixture');process.exitCode=2;
}else{
 const controller=new AbortController();const revoke=()=>controller.abort();process.once('SIGINT',revoke);process.once('SIGTERM',revoke);
 try{console.log(JSON.stringify(await runScopedFixture({approved:true,takeBackSignal:controller.signal})));}
 catch{console.error('HOLD: scoped fixture failed, expired, or Take Back selected');process.exitCode=1;}
 finally{process.removeListener('SIGINT',revoke);process.removeListener('SIGTERM',revoke);}
}
