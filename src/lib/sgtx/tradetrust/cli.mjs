import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runReadOnlyVerification } from './runner.mjs';
import { readRpcChainId } from './rpc.mjs';
import { verifyWithTrustVC } from './trustvc-adapter.mjs';

function argsFrom(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--input') args.input = argv[++i];
    else if (argv[i] === '--out') args.out = argv[++i];
    else if (argv[i] === '--help' || argv[i] === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return args;
}

async function loadEnvironment() {
  let fileText = '';
  try { fileText = await readFile(path.resolve(process.cwd(), '.env'), 'utf8'); } catch { /* .env is optional; the process environment may be used instead. */ }
  const fromFile = {};
  for (const rawLine of fileText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith(') && value.endsWith(')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    fromFile[match[1]] = value;
  }
  return { ...fromFile, ...process.env };
}

async function main() {
  const args = argsFrom(process.argv.slice(2));
  if (args.help) {
    process.stdout.write('Usage: node src/cli.mjs --input <envelope.json> [--out <report.json>]\n');
    return;
  }
  if (!args.input) throw new Error('--input is required.');
  const inputPath = path.resolve(process.cwd(), args.input);
  let envelope;
  try {
    envelope = JSON.parse(await readFile(inputPath, 'utf8'));
  } catch {
    throw new Error('Input file could not be parsed as JSON. Document contents were not logged.');
  }
  const env = await loadEnvironment();
  const result = await runReadOnlyVerification(envelope, env, { readRpcChainId, verifyWithTrustVC });
  const serialized = `${JSON.stringify(result.report, null, 2)}\n`;
  if (args.out) await writeFile(path.resolve(process.cwd(), args.out), serialized, { mode: 0o600 });
  else process.stdout.write(serialized);
  process.exitCode = result.exitCode;
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'PoC failed.'}\n`);
  process.exitCode = 2;
});
