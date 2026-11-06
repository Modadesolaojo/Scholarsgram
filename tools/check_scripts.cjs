const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]).filter(file => file.startsWith('js/'));
const names = new Map();
let combined = '';
for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  new vm.Script(source, { filename: file });
  combined += source + '\n';
  for (const match of source.matchAll(/^(?:async )?function ([A-Za-z_$][\w$]*)|^(?:const|let) ([A-Za-z_$][\w$]*)/gm)) {
    const name = match[1] || match[2];
    if (names.has(name)) throw new Error('Duplicate global ' + name + ': ' + names.get(name) + ', ' + file);
    names.set(name, file);
  }
}
new vm.Script(combined, { filename: 'classic-script-global-scope.js' });
console.log(files.length + ' scripts parse; no duplicate top-level names.');
