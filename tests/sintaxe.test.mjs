import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

// Um erro de sintaxe num script da página não aparece no build: a página só abre em branco.
test('scripts_do_site_sem_erro_de_sintaxe', () => {
  const arquivos = fs.globSync('public/assets/js/**/*.js');
  assert.ok(arquivos.length > 5);
  for (const f of arquivos) {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(f) });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});
