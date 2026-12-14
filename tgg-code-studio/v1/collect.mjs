/**
 * Fixed, read-only GitHub PR #634 files endpoint. No user-supplied URL,
 * no redirects, no POST/PATCH/merge, no repository-wide bearer credentials.
 */
import {collectGithubEvidence} from '../../tgg-autopilot/v1/github-readonly.mjs';
import {reviewStudioPacket} from './review.mjs';

const FILES_URL='https://api.github.com/repos/tggm803sc/tggm/pulls/634/files?per_page=100';
export async function readChesterDiff({fetchImpl=fetch,token=process.env.GITHUB_TOKEN}={}){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetchImpl(FILES_URL,{
      method:'GET',redirect:'error',signal:controller.signal,
      headers:{
        Accept:'application/vnd.github+json',
        'X-GitHub-Api-Version':'2022-11-28',
        ...(token?{Authorization:'Bearer '+token}:{}),
      },
    });
    if(!response.ok)throw Error('github_diff_read_failed_'+response.status);
    const body=await response.text();
    if(body.length>700000)throw Error('github_diff_oversize');
    const entries=JSON.parse(body);
    if(!Array.isArray(entries)||entries.length>100)throw Error('github_diff_invalid');
    return entries;
  }finally{clearTimeout(timeout);}
}
export async function collectCodeStudioPacket(options={}){
  const [evidence,files]=await Promise.all([
    collectGithubEvidence(options),readChesterDiff(options),
  ]);
  return reviewStudioPacket(evidence,files);
}
