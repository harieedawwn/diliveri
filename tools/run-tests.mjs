// npm test: runs src/**/*.test.ts, skipping files listed in tools/test-skip.txt (known-red, owned by a phase).
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const skip = fs.existsSync('tools/test-skip.txt')
  ? fs.readFileSync('tools/test-skip.txt', 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean) : [];
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, {withFileTypes: true})) { const p = path.posix.join(d, e.name); e.isDirectory() ? walk(p) : /\.test\.tsx?$/.test(e.name) && !skip.includes(p) && files.push(p); } };
walk('src');
if (skip.length) console.log('Skipped (known red):', skip.join(', '));
process.exit(spawnSync('npx', ['tsx', '--test', ...files], {stdio: 'inherit', shell: process.platform === 'win32'}).status ?? 1);
