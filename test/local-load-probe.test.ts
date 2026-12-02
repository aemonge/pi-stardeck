import assert from 'node:assert/strict';
import test from 'node:test';
import { COCKPIT_COMPOSITION, COCKPIT_SURFACES } from '../src/index.ts';
import {
  EXPECTED_EXTENSION_ENTRYPOINTS,
  inspectLocalPackage,
} from '../src/local-load-probe.ts';

const EXPECTED_COMMANDS = [
  'galactica-status',
  'galactica-status-debug',
  'galactica-status-refresh',
  'pi-status',
  'stardeck-health',
];
const EXPECTED_TOOLS: string[] = [];

test('chrome-only deck composition activates header footer and status', () => {
  assert.equal(COCKPIT_SURFACES.contextHeader, 'deck');
  assert.deepEqual(COCKPIT_COMPOSITION, [
    'footer:telemetry',
    'galactica-status:provider',
    'galactica-context-header:deck',
  ]);
});

test('one package activates the root cockpit composition entrypoint', async () => {
  const result = await inspectLocalPackage();

  assert.equal(result.packageName, '@aemonge-dev/pi-stardeck');
  assert.deepEqual(result.entrypoints, [...EXPECTED_EXTENSION_ENTRYPOINTS]);
  assert.equal(result.registrations.length, EXPECTED_EXTENSION_ENTRYPOINTS.length);
  assert.deepEqual(
    result.registrations.map(({ entrypoint }) => entrypoint),
    [...EXPECTED_EXTENSION_ENTRYPOINTS],
  );
});

test('composed factories register unique commands and tools', async () => {
  const result = await inspectLocalPackage();

  assert.deepEqual(result.commands, EXPECTED_COMMANDS);
  assert.deepEqual(result.tools, EXPECTED_TOOLS);
  for (const registration of result.registrations) {
    assert.ok(
      registration.lifecycleEvents.length + registration.eventChannels.length > 0,
      registration.entrypoint,
    );
  }
});

test('composition wires the footer telemetry channel end to end', async () => {
  const result = await inspectLocalPackage();
  const composition = result.registrations[0];

  assert.equal(composition?.entrypoint, EXPECTED_EXTENSION_ENTRYPOINTS[0]);
  assert.ok(composition?.eventChannels.includes('pi-stardeck:footer-telemetry/v1'));
});

test('the working line gets a second chance after the session_start fan-out', async () => {
  const result = await inspectLocalPackage();
  const { lifecycleEvents } = result.registrations[0];
  assert.ok(lifecycleEvents.includes('session_start'));
  assert.ok(
    lifecycleEvents.includes('resources_discover'),
    'project-scope packages load before pi-vim-editor',
  );
});
