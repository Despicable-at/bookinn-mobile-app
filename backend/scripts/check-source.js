const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const roots = ['src', 'scripts', 'tests'];
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(full);
  }
}
for (const item of roots) {
  const full = path.join(root, item);
  if (fs.existsSync(full)) walk(full);
}
let failed = false;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed = true;
    console.error(`FAIL ${path.relative(root, file)}\n${result.stderr || result.stdout}`);
  } else console.log(`OK   ${path.relative(root, file)}`);
}
if (failed) process.exit(1);
console.log(`\nChecked ${files.length} JavaScript files.`);
