#!/usr/bin/env node
import {createAgentServer, TggAgent} from './agent.mjs';

const agent = new TggAgent({
  agentId: process.env.TGG_KILON_AGENT_ID || 'kilo-code'
});

createAgentServer({agent});

process.on('unhandledRejection', (error)=>{
  console.error(JSON.stringify({ok:false, service:'tgg-agent', error: String(error?.message||error)}));
});
