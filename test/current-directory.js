const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'pprettier-'));
const cli = require.resolve('../dist/index');
try {
  fs.mkdirSync(path.join(cwd, 'src'));
  fs.mkdirSync(path.join(cwd, 'node_modules'));
  fs.writeFileSync(path.join(cwd, 'src/example.js'), 'const x=1;');
  fs.writeFileSync(path.join(cwd, 'ignored.js'), 'const y=2;');
  fs.writeFileSync(path.join(cwd, 'node_modules/dependency.js'), 'const z=3;');
  fs.writeFileSync(path.join(cwd, '.prettierignore'), 'ignored.js\n');
  fs.writeFileSync(path.join(cwd, 'unknown.xyz'), 'not source code');

  if (process.platform !== 'win32') {
    fs.symlinkSync('node_modules', path.join(cwd, 'linked'));
    fs.symlinkSync('ignored.js', path.join(cwd, 'linked.js'));
    fs.symlinkSync('missing.js', path.join(cwd, 'dangling.js'));
  }

  const check = (dir) =>
    spawnSync(process.execPath, [cli, '--check', '--quiet', dir], {
      cwd,
      encoding: 'utf8',
    });
  const result = check('.');
  assert.ifError(result.error);
  assert.strictEqual(result.status, 1, result.stderr);
  assert.strictEqual(result.stdout.trim(), path.join('src', 'example.js'), result.stderr);
  fs.writeFileSync(path.join(cwd, 'src/example.js'), 'const x = 1;\n');
  const clean = check('./');
  assert.ifError(clean.error);
  assert.strictEqual(clean.status, 0, clean.stderr);
} finally {
  fs.rmSync(cwd, { recursive: true, force: true });
}
