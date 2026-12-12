import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTargets, validateBaseline } from './resolve-versions.mjs';

const readme = '=== OpenPorte ===\nTested up to: 7.1\n';
const pins = { wordpress: '7.1.5', php: '8.5', cf7: '6.2.6' };

function archive(...versions) {
  return `<h2>Latest release</h2><h2>Beta &amp; RC releases</h2>
${versions.map((version) => `<a href="https://wordpress.org/wordpress-${version}.zip">zip</a>`).join('\n')}`;
}

test('PRs keep stable pins and select the newest published candidate', () => {
  const targets = resolveTargets({
    readme,
    pins,
    archive: archive('7.1.6', '7.2-beta5', '7.2-RC10', '7.2-RC9', '7.2-alpha1'),
    event: 'pull_request',
  });

  assert.deepEqual(targets.stable.map(({ wordpress, cf7 }) => [wordpress, cf7]), [['7.1.5', '6.2.6']]);
  assert.equal(targets.prerelease.wordpress, '7.2-RC10');
  assert.equal(targets.prerelease.cf7, '6.2.6');
  assert.equal(targets.prerelease.source, 'checkout');
});

test('the schedule tests latest patches and promotes a final release immediately', () => {
  const targets = resolveTargets({
    readme,
    pins,
    archive: archive('7.1.5', '7.1.6', '7.2', '7.2-RC4'),
    event: 'schedule',
    latestCf7: '6.2.7.1',
    publishedOpenPorte: '1.30.3',
  });

  assert.deepEqual(targets.stable.map(({ wordpress }) => wordpress), ['7.1.6', '7.2']);
  assert.ok(targets.stable.every(({ source, openporte, cf7 }) =>
    source === 'published' && openporte === '1.30.3' && cf7 === '6.2.7.1'));
  assert.equal(targets.prerelease, null);
});

test('manual runs reproduce the requested candidate and CF7 version on main', () => {
  const targets = resolveTargets({
    readme,
    pins,
    archive: archive('7.1.5', '7.2-RC4'),
    event: 'workflow_dispatch',
    source: 'main',
    wordpressOverride: '7.2-RC3',
    cf7Override: '6.2.5',
  });

  assert.deepEqual(targets.stable, []);
  assert.equal(targets.prerelease.wordpress, '7.2-RC3');
  assert.equal(targets.prerelease.cf7, '6.2.5');
  assert.equal(targets.prerelease.source, 'checkout');
});

test('a malformed source is distinguishable from an archive with no active candidate', () => {
  const pr = { readme, pins, event: 'pull_request' };
  assert.throws(() => resolveTargets({ ...pr, archive: '<html>Unavailable</html>' }), /release archive/);
  assert.equal(resolveTargets({ ...pr, archive: archive('7.1.5', '7.1-RC5') }).prerelease, null);
  const stableOnly = resolveTargets(pr);
  assert.equal(stableOnly.stable[0].wordpress, '7.1.5');
});

test('manual overrides and the baseline are validated before anything runs', () => {
  const manual = { readme, pins, event: 'workflow_dispatch', source: 'main', cf7Override: '6.2.6' };
  assert.throws(() => resolveTargets({ ...manual, wordpressOverride: '7.2-rc1' }), /exact WordPress/);
  assert.throws(() => resolveTargets({ ...manual, wordpressOverride: '7.2', cf7Override: '6.2.6 --force' }), /Contact Form 7/);
  assert.throws(() => resolveTargets({ ...manual, pins: { ...pins, wordpress: '7.2.1' }, wordpressOverride: '7.1.5' }), /Invalid baseline/);
});

test('a Tested up to bump without a new pin names both files', () => {
  const bumped = '=== OpenPorte ===\nTested up to: 7.2\n';
  assert.throws(() => validateBaseline({ readme: bumped, pins }), /Tested up to: 7\.2.*WordPress 7\.1\.5.*same commit/);
  assert.equal(validateBaseline({ readme: bumped, pins: { ...pins, wordpress: '7.2' } }), '7.2');
});
