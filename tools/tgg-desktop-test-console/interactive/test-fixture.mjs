import {execFileSync} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
// A TEMP directory can sit below an unrelated Git checkout on Windows. Give
// the synthetic World its OWN Git boundary; never relax the production guard.
export async function initFixtureRepository(world){
 await mkdir(world,{recursive:true});
 const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.toUpperCase().startsWith('GIT_')));
 execFileSync('git',['-c','init.defaultBranch=main','init','--quiet'],{cwd:world,env,windowsHide:true,stdio:'ignore'});
}
