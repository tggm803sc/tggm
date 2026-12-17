#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const version = '0.1.0';
const help = [
  'TGG Studio Shell ' + version,
  'Usage: node studio-shell.mjs [--tunnel] [status|models|infer MODEL PROMPT|help|version]',
  'No command opens the interactive console. On Android, open the SSH tunnel first.',
  'status  Check Ollama and, in studio mode, the Studio Cloud worker.',
  'models  List installed Ollama models without pulling anything.',
  'infer   Send a prompt to an already installed local model.',
  'exit    Leave the console.'
].join('\n');

function reason(err) {
  return (err.cause?.code || err.message || 'Unknown error').toString();
}

async function request(fetcher, url, { timeout = 5000, body } = {}) {
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
    ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {})
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

export async function runCommand(argv, { tunnel = false, fetcher = fetch, out = console.log, err = console.error } = {}) {
  const [command = 'help', ...args] = argv;
  const endpoint = 'http://127.0.0.1:' + (tunnel ? '11435' : '11434');
  async function modelNames() {
    const data = await request(fetcher, endpoint + '/api/tags');
    if (!Array.isArray(data?.models)) throw new Error('Unexpected Ollama catalog');
    return data.models.map(model => model?.name).filter(name => typeof name === 'string' && name);
  }
  try {
    switch (command) {
    case '--help': case 'help':
      if (args.length) throw new Error('Usage: help');
      out(help);
      return 0;
    case '--version': case 'version':
      if (args.length) throw new Error('Usage: version');
      out('TGG Studio Shell ' + version);
      return 0;
    case 'models': {
      if (args.length) throw new Error('Usage: models');
      const names = await modelNames();
      out(names.length ? names.join('\n') : 'No models installed.');
      return 0;
    }
    case 'status': {
      if (args.length) throw new Error('Usage: status');
      const checks = [['Ollama (' + endpoint + ')', async () => (await modelNames()).length + ' installed model(s)']];
      if (!tunnel) checks.push(['Studio Cloud (127.0.0.1:8789)', async () => {
        const health = await request(fetcher, 'http://127.0.0.1:8789/health');
        if (health?.service !== 'tgg-studio-cloud' || health.status !== 'ok') throw new Error('Unexpected Studio Cloud health response');
        if (!health.workerConnected) throw new Error('Server replied, but no worker is connected');
        return 'server healthy; worker connected';
      }]);
      const results = await Promise.allSettled(checks.map(([, check]) => check()));
      results.forEach((result, index) => {
        const label = checks[index][0];
        if (result.status === 'fulfilled') out(label + ': ' + result.value);
        else err(label + ': ' + reason(result.reason));
      });
      return results.some(result => result.status === 'rejected') ? 1 : 0;
    }
    case 'infer': {
      const [model, ...words] = args;
      const prompt = words.join(' ').trim();
      // Reject cloud-tag variants even if they appear in the loopback catalog.
      if (!model || !prompt || /(?:^cloud:|:cloud(?:$|-)|-cloud(?:$|:))/i.test(model)) {
        throw new Error('Usage: infer INSTALLED_LOCAL_MODEL PROMPT');
      }
      if (!(await modelNames()).includes(model)) throw new Error('Local model not listed. Use models for the exact name; nothing was downloaded.');
      const result = await request(fetcher, endpoint + '/api/generate', {
        timeout: 120000, body: { model, prompt, stream: false }
      });
      if (result?.done !== true || typeof result.response !== 'string' || !result.response.trim()) throw new Error('Ollama did not return a completed text response');
      out(result.response.trim());
      return 0;
    }
    default:
      throw new Error('Unknown TGG command. Type help.');
    }
  } catch (error) {
    err(reason(error));
    return 1;
  }
}

async function main(args) {
  const tunnel = args[0] === '--tunnel';
  const command = tunnel ? args.slice(1) : args;
  if (command.length) return runCommand(command, { tunnel });
  console.log('TGG Studio Shell ' + version + ' | ' + (tunnel ? 'Android tunnel' : 'studio') + ' | type help');
  if (!process.stdin.isTTY) {
    console.error('Use a terminal for interactive mode, or pass a command, such as status.');
    return 1;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    rl.setPrompt('tgg> ');
    rl.prompt();
    for await (const line of rl) {
      const words = line.trim().split(/\s+/);
      if (words[0] === 'exit' || words[0] === 'quit') break;
      if (words[0]) await runCommand(words, { tunnel });
      rl.prompt();
    }
  } finally { rl.close(); }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) { console.error(reason(error)); process.exitCode = 1; }
}
