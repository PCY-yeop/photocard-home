// Operator helper for the Studio Web Push setup. Reads secrets from .env.push.local (git-ignored) and passes
// them to the Supabase CLI through files/env — values are never printed.
// Requires `npx supabase login` first. Project: rqlvyeuctwnmqtesmjpj.
//
//   node scripts/push-ops.mjs secrets   # set NJS_VAPID_* and NJS_WEBHOOK_SECRET as Edge Function secrets
//   node scripts/push-ops.mjs deploy    # deploy njs-admin-push (server-side bundle, JWT verification off)
//   node scripts/push-ops.mjs vault     # create/update Vault secret 'njs_webhook_secret' (same value)
//   node scripts/push-ops.mjs migrate   # apply supabase/migrations/20261203_njs_push_webhook.sql
//   node scripts/push-ops.mjs probe     # call the function: no header / wrong header / correct header
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REF = 'rqlvyeuctwnmqtesmjpj';
const FN_URL = `https://${REF}.supabase.co/functions/v1/njs-admin-push`;
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const envFile = join(root, '.env.push.local');
const env = Object.fromEntries(
  readFileSync(envFile, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);

function cli(args, input) {
  const r = spawnSync('npx', ['--yes', 'supabase@3.4.0', ...args], { cwd: root, shell: true, encoding: 'utf8', input });
  // Print CLI output but mask anything that looks like one of our secret values.
  const mask = (s) => [env.NJS_VAPID_PRIVATE_KEY, env.NJS_WEBHOOK_SECRET].reduce((t, v) => (v ? t.split(v).join('***') : t), s ?? '');
  process.stdout.write(mask(r.stdout));
  process.stderr.write(mask(r.stderr));
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const step = process.argv[2];
if (step === 'secrets') {
  cli(['secrets', 'set', `--remote=${REF}`, '--env-file', envFile, '--yes']);
} else if (step === 'deploy') {
  cli(['functions', 'deploy', 'njs-admin-push', `--remote=${REF}`, '--use-api', '--no-verify-jwt', '--yes']);
} else if (step === 'vault' || step === 'migrate') {
  const dir = mkdtempSync(join(tmpdir(), 'njs-'));
  const file = join(dir, 'q.sql');
  try {
    if (step === 'vault') {
      const v = env.NJS_WEBHOOK_SECRET.replace(/'/g, "''");
      writeFileSync(
        file,
        `do $$ begin
           if exists (select 1 from vault.secrets where name = 'njs_webhook_secret') then
             perform vault.update_secret((select id from vault.secrets where name = 'njs_webhook_secret'), '${v}');
           else
             perform vault.create_secret('${v}', 'njs_webhook_secret', 'x-njs-webhook-secret for njs-admin-push');
           end if;
         end $$;
         select name, created_at from vault.secrets where name = 'njs_webhook_secret';`,
        { mode: 0o600 },
      );
    } else {
      writeFileSync(file, readFileSync(join(root, 'supabase/migrations/20261203_njs_push_webhook.sql'), 'utf8'));
    }
    cli(['db', 'query', `--remote=${REF}`, '--file', file, '--yes']);
  } finally {
    rmSync(dir, { recursive: true, force: true }); // the temp file held the secret
  }
} else if (step === 'probe') {
  for (const [label, headers] of [
    ['헤더 없음', {}],
    ['틀린 헤더', { 'x-njs-webhook-secret': 'wrong-value' }],
    ['올바른 헤더', { 'x-njs-webhook-secret': env.NJS_WEBHOOK_SECRET }],
  ]) {
    const r = await fetch(FN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: '{}' });
    console.log(`${label}: HTTP ${r.status} ${(await r.text()).slice(0, 120)}`);
  }
} else {
  console.log('usage: node scripts/push-ops.mjs secrets|deploy|vault|migrate|probe');
  process.exit(1);
}
