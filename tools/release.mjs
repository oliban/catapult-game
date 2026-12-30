// Freezes the committed game as the next version: a read-only build under releases/vN plus a git tag kingfall-vN.
// Usage: node tools/release.mjs "what changed"
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';

const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
if (run('git', 'status', '--porcelain')) throw new Error('Commit first: a release must match a commit.');
mkdirSync('releases', { recursive: true });
const n = 1 + Math.max(0, ...readdirSync('releases').filter((d) => /^v\d+$/.test(d)).map((d) => +d.slice(1)));
const dir = `releases/v${n}`, note = process.argv[2] || '';
if (existsSync(dir)) throw new Error(`${dir} already exists`);
run('npx', 'vite', 'build', '--outDir', dir, '--emptyOutDir');
run('chmod', '-R', 'a-w', dir);
const commit = run('git', 'rev-parse', '--short', 'HEAD');
const log = existsSync('releases/log.json') ? JSON.parse(readFileSync('releases/log.json', 'utf8')) : [];
log.unshift({ n, commit, note, at: new Date().toTimeString().slice(0, 5) });
writeFileSync('releases/log.json', JSON.stringify(log, null, 1));
writeFileSync('releases/index.html', `<!doctype html><meta charset="utf-8"><title>Kingfall versions</title>
<body style="font:17px Georgia;background:#1a1020;color:#fbeed0;max-width:700px;margin:40px auto">
<h1>Kingfall versions</h1><p>Each version is frozen: it never changes while you play it.</p>
${log.map((r) => `<p><a style="color:#ffd978" href="/v${r.n}/">v${r.n}</a> (${r.at}, ${r.commit}) ${r.note.replace(/</g, '&lt;')}</p>`).join('\n')}`);
run('git', 'tag', `kingfall-v${n}`);
run('git', 'push', '-q', 'origin', `kingfall-v${n}`);
console.log(`v${n} -> http://localhost:5200/v${n}/  (${commit})`);
