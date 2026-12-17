import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

// The format rejects malformed values; only the generator guarantees random bytes.
const MASTER_FORMAT=/^tgm_[A-Za-z0-9_-]{43}$/;
export function generateMasterToken(){
  return 'tgm_'+crypto.randomBytes(32).toString('base64url');
}
export function isMasterTokenFormat(token){
  if(typeof token!=='string'||!MASTER_FORMAT.test(token))return false;
  const encoded=token.slice(4);
  const decoded=Buffer.from(encoded,'base64url');
  return decoded.length===32&&decoded.toString('base64url')===encoded;
}
export const LEGACY_TOKEN_HARD_SUNSET='2027-01-31T23:59:59Z';
export function requireMasterToken(token,{allowLegacy=false,legacyUntil=process.env.TGG_CONNECT_LEGACY_TOKEN_MIGRATION_UNTIL,now=Date.now()}={}){
  if(isMasterTokenFormat(token))return 'generated-format';
  const until=Date.parse(String(legacyUntil||''));
  const hard=Date.parse(LEGACY_TOKEN_HARD_SUNSET);
  if(allowLegacy&&Number.isFinite(until)&&until<=hard&&now<=until&&now<=hard
    &&typeof token==='string'&&token.length>=32)return 'legacy-migration';
  throw new Error('TGG_CONNECT_TOKEN_requires_generated_tgm_32_byte_token');
}
// Run only by an operator in a trusted terminal; never commit or log the value.
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.stdout.write(generateMasterToken()+'\n');
}
