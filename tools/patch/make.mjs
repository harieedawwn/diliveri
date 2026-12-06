// npm run patch:make -- <name>  -> patches-out/<date>-<name>.zip with only changed/new files,
// DELETE.txt for removed files, PATCH_NOTES.md and a fresh .patch-base.json.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, BASE_FILE, snapshot, makeZip} from './lib.mjs';

const name = (process.argv[2] || 'patch').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'patch';
const basePath = path.join(ROOT, BASE_FILE);
if (!fs.existsSync(basePath)) {
  console.error('Thiếu .patch-base.json. Chạy `npm run patch:base` TRƯỚC khi sửa code, rồi làm lại.');
  process.exit(1);
}
const base = JSON.parse(fs.readFileSync(basePath, 'utf8')).files;
const now = snapshot();
const changed = Object.keys(now).filter((f) => base[f] !== now[f]);
const removed = Object.keys(base).filter((f) => !(f in now));
if (!changed.length && !removed.length) { console.error('Không có thay đổi nào so với .patch-base.json.'); process.exit(1); }

const entries = changed.map((f) => ({name: f, data: fs.readFileSync(path.join(ROOT, f))}));
if (removed.length) entries.push({name: 'DELETE.txt', data: Buffer.from(removed.join('\n') + '\n')});
const notesPath = path.join(ROOT, 'PATCH_NOTES.md');
const notes = fs.existsSync(notesPath) ? fs.readFileSync(notesPath, 'utf8')
  : `# Patch ${name}\n\n## What\n(TODO)\n\n## Why\n(TODO)\n\n## How to test\n(TODO)\n`;
const list = `\n\n## Files\n${changed.map((f) => `- ${base[f] ? 'M' : 'A'} ${f}`).concat(removed.map((f) => `- D ${f}`)).join('\n')}\n`;
entries.push({name: 'PATCH_NOTES.md', data: Buffer.from(notes.trimEnd() + list)});
// Ship the new baseline so the repo's .patch-base.json matches after the patch is applied.
entries.push({name: BASE_FILE, data: Buffer.from(JSON.stringify({created: new Date().toISOString(), files: now}, null, 1) + '\n')});

const date = new Date().toISOString().slice(0, 10);
const out = path.join(ROOT, 'patches-out', `${date}-${name}.zip`);
fs.mkdirSync(path.dirname(out), {recursive: true});
fs.writeFileSync(out, makeZip(entries));
console.log(`Đã tạo patches-out/${date}-${name}.zip  (+${changed.length} sửa/mới, -${removed.length} xoá)`);
console.log('Upload file patches-out/' + `${date}-${name}.zip lên thư mục patches/ trên GitHub (Add file → Upload files) rồi Commit. Workflow sẽ tự áp patch và cập nhật link game.`);
