import { readFileSync, writeFileSync } from 'node:fs';

/** 从 CHANGELOG 里按 tag 截取本版本段；截不到直接失败，避免把整个 CHANGELOG 贴进 Release。 */
const args = process.argv.slice(2);
const tagIndex = args.indexOf('--tag');
const tag = tagIndex >= 0 ? args[tagIndex + 1] : '';
const outIndex = args.indexOf('--out');
const out = outIndex >= 0 ? args[outIndex + 1] : '';
const stdout = args.includes('--stdout');

if (!tag) {
  console.error('usage: node scripts/release-notes.mjs --tag v0.1.0 [--out RELEASE_NOTES.md] [--stdout]');
  process.exit(2);
}

const text = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
const lines = text.split(/\r?\n/);
const start = lines.findIndex((line) => line.startsWith(`## ${tag}`));
if (start < 0) {
  console.error(`CHANGELOG.md 里没有 ${tag} 的版本段`);
  process.exit(1);
}

let end = lines.length;
for (let index = start + 1; index < lines.length; index += 1) {
  if (lines[index].startsWith('## ')) {
    end = index;
    break;
  }
}

const section = lines.slice(start, end).join('\n').trim();
if (!section) {
  console.error(`${tag} 的版本段是空的`);
  process.exit(1);
}

if (out) {
  writeFileSync(out, `${section}\n`, 'utf8');
}
if (stdout || (!out && !stdout)) {
  process.stdout.write(`${section}\n`);
}
