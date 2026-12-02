import assert from 'node:assert/strict';
import test from 'node:test';

import {
  credentialFreeProbeEnvironment,
  packedPathsFromNpmJson,
  REQUIRED_FILES,
  validateDemoSources,
  validatePackedFiles,
} from '../scripts/check-package.mjs';

test('minimal package contents retain runtime entrypoints, docs, and licenses', () => {
  const result = validatePackedFiles(REQUIRED_FILES);

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.files, [...REQUIRED_FILES].sort());
});

test('package contents reject development, planning, test, and private paths', () => {
  const result = validatePackedFiles([
    ...REQUIRED_FILES,
    '.env.private',
    '.pi/settings.json',
    'AGENTS.md',
    'baseline/source.sha256',
    'openspec/changes/plan/tasks.md',
    'packages/pi-vim-top-border/test/editor.test.ts',
    'scripts/private.mjs',
    'src/health.test.ts',
    'tsconfig.json',
  ]);

  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0] ?? '', /\.env\.private/u);
  assert.match(result.errors[0] ?? '', /openspec/u);
  assert.match(result.errors[0] ?? '', /editor\.test\.ts/u);
});

test('clean-room Pi probe environment cannot inherit provider or session secrets', () => {
  const environment = credentialFreeProbeEnvironment('/tmp/clean-home', '/usr/bin');

  assert.deepEqual(Object.keys(environment).sort(), [
    'HOME',
    'LANG',
    'PATH',
    'PI_CODING_AGENT_DIR',
    'PI_OFFLINE',
    'TERM',
  ]);
  assert.equal(environment.PI_OFFLINE, '1');
  for (const key of ['ANTHROPIC_API_KEY', 'AWS_ACCESS_KEY_ID', 'PI_SESSION_FILE']) {
    assert.equal(key in environment, false);
  }
});

test('README and VHS source preserve the credential-free public health demo', () => {
  const readme = [
    'docs/assets/pi-stardeck.gif',
    'nvim +terminal',
    '/stardeck-health',
    '## Installation',
    'pi install npm:@aemonge-dev/pi-stardeck',
    '### Rollback',
    '## Reproducible VHS demo',
    'demo/theme.json',
    'demo/fixtures',
  ].join('\n');
  const tape = [
    'Output docs/assets/pi-stardeck.gif',
    'Set Theme "Gruvbox Light"',
    'Set Height 640',
    'Set Padding 20',
    '--model demo/demo-chat',
    'Hide',
    'Type "source demo/setup-demo.sh"',
    'Type "pi install npm:@aemonge-dev/pi-stardeck"',
    'Wait+Screen@30s /Installed npm:@aemonge-dev\\/pi-stardeck/',
    'Type "pi install npm:pi-title"',
    'Enter',
    'Wait+Screen@30s /Installed npm:pi-title/',
    'Type "pi install npm:pi-vim-editor"',
    'Wait+Screen@30s /Installed npm:pi-vim-editor/',
    'Type "pi install $REPO_ROOT/demo/fixtures"',
    'Wait+Screen@30s /Installed .*demo\\/fixtures/',
    'Type "cd $DEMO_HOME/demo-room && clear && pi --offline --model demo/demo-chat --no-session --no-context-files --tui-mode regular"',
    'Wait+Screen@60s /demo-room/',
    'Type "/name Public cockpit demo"',
    'Enter',
    'Wait+Screen /Public cockpit demo/',
    'Type "/stardeck-health"',
    'Wait+Screen /pi-stardeck health/',
  ].join('\n');

  assert.deepEqual(validateDemoSources(readme, tape), []);
  const misordered = tape.replace(
    'Type "pi install npm:@aemonge-dev/pi-stardeck"\nWait+Screen@30s /Installed npm:@aemonge-dev\\/pi-stardeck/',
    'Wait+Screen@30s /Installed npm:@aemonge-dev\\/pi-stardeck/\nType "pi install npm:@aemonge-dev/pi-stardeck"',
  );
  assert.match(validateDemoSources(readme, misordered).join('\n'), /order invalid/u);

  for (const forbidden of [
    'Type "--api-key secret"',
    'Type "--provider private"',
    'Type "nvim"',
    'Type "i"',
    'Type ":x"',
    'Type "externalEditor"',
  ]) {
    assert.match(
      validateDemoSources(readme, `${tape}\n${forbidden}`).join('\n'),
      /forbidden/u,
    );
  }
});

test('npm pack JSON exposes exactly one validated path list', () => {
  assert.deepEqual(
    packedPathsFromNpmJson({
      'pi-stardeck': {
        files: [{ path: 'README.md' }, { path: 'src/index.ts' }],
      },
    }),
    ['README.md', 'src/index.ts'],
  );
  assert.throws(() => packedPathsFromNpmJson([]), /non-object/u);
  assert.throws(
    () => packedPathsFromNpmJson({ first: { files: [] }, second: { files: [] } }),
    /2 package results/u,
  );
});
