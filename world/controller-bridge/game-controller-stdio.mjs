/**
 * Draft TGG game-controller MCP stdio transport. The trusted disposable host
 * owns authentication, approval, heartbeat and revocation, never MCP.
 */
const VERSION = '2025-11-25';
const LIMIT = 8192;
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const empty = value => object(value) && Object.keys(value).length === 0;
const tools = [
  {name:'tgg_room_status', description:'Read the disposable room state; does not grant game control.',
    inputSchema:{type:'object', additionalProperties:false}},
  {name:'tgg_game_action', description:'Queue one forward step only after the disposable host approves.',
    inputSchema:{type:'object', properties:{action:{type:'string',enum:['forward']}},
      required:['action'],additionalProperties:false}},
];
const reply = value => ({content:[{type:'text',text:JSON.stringify(value)}]});

export async function serveGameController({input, output, host, disposable} = {}) {
  if (disposable !== true || !input?.[Symbol.asyncIterator] || typeof output?.write !== 'function' ||
    !host || !['status','stepForward','close'].every(key=>typeof host[key]==='function')) {
    throw new TypeError('An explicit disposable host and stdio streams are required.');
  }
  let init = false, ready = false;
  const send = (id, result, error) => output.write(JSON.stringify({jsonrpc:'2.0',id,
    ...(error ? {error} : {result})})+'\n');
  const fail = (id, code, message) => send(id,null,{code,message});
  function frame(line) {
    let r;
    try { r=JSON.parse(line); } catch { return fail(null,-32700,'Invalid JSON'); }
    if (!object(r) || r.jsonrpc !== '2.0' || typeof r.method !== 'string')
      return fail(null,-32600,'Invalid request');
    if (!Object.hasOwn(r,'id')) {
      if (init && r.method==='notifications/initialized') ready=true;
      return;
    }
    const id=r.id;
    if (!(typeof id==='string' || Number.isSafeInteger(id))) return fail(null,-32600,'Invalid id');
    if (r.method==='initialize') {
      if (init || !object(r.params) || typeof r.params.protocolVersion!=='string')
        return fail(id,-32602,'Invalid initialization');
      init=true;
      return send(id,{protocolVersion:VERSION,capabilities:{tools:{}},
        serverInfo:{name:'tgg-disposable-game-controller',version:'0.1.0'}});
    }
    if (!ready) return fail(id,-32002,'Server is not initialized');
    if (r.method==='ping') return send(id,{});
    if (r.method==='tools/list') return send(id,{tools});
    if (r.method!=='tools/call') return fail(id,-32601,'Unknown method');
    if (!object(r.params)) return fail(id,-32602,'Invalid tool request');
    try {
      const {name}=r.params;
      const a=Object.hasOwn(r.params,'arguments') ? r.params.arguments : {};
      if (name==='tgg_room_status' && empty(a)) {
        const s=host.status();
        return send(id,reply({disposable:true,closed:s.closed===true,connected:s.connected===true,
          awaitingAcknowledgement:s.awaitingAcknowledgement===true,stepRequested:s.stepped===true}));
      }
      if (name==='tgg_game_action' && object(a) && Object.keys(a).length===1 && a.action==='forward') {
        const s=host.status();
        const queued=s.closed===false && s.connected===true && s.approved===true &&
          s.stepped===false && host.stepForward()===true;
        return send(id,{...reply({queued,movementVerified:false,
          detail:queued?'Await game evidence; queued does not prove movement.':'No valid unused game grant.'}),
          ...(queued?{}:{isError:true})});
      }
      return fail(id,-32602,'Unsupported tool or arguments');
    } catch { return fail(id,-32603,'Disposable host unavailable'); }
  }
  let fragments=[], size=0;
  try {
    for await (const raw of input) {
      const chunk=Buffer.isBuffer(raw)?raw:Buffer.from(raw);
      let cursor=0;
      while (cursor<chunk.length) {
        const end=chunk.indexOf(10,cursor);
        const piece=chunk.subarray(cursor,end<0?chunk.length:end);
        size+=piece.length;
        if (size>LIMIT) { fail(null,-32600,'Frame too large'); return; }
        if (piece.length) fragments.push(piece);
        if (end<0) break;
        const line=Buffer.concat(fragments,size).toString('utf8');
        fragments=[]; size=0; cursor=end+1;
        if (line.trim()) frame(line);
      }
    }
    if (size) fail(null,-32700,'Incomplete frame');
  } finally { host.close(); }
}
