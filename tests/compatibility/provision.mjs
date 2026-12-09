import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const runDirectory = new URL('./.run/', import.meta.url);
const target = JSON.parse(process.env.OP_TARGET || 'null');

function wpEnv(args, capture = false) {
  return execFileSync('bash', ['tests/compatibility/wp-env.sh', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
}

function wp(args, capture = false) {
  return wpEnv(['run', 'cli', '--', 'wp', ...args], capture);
}

async function provision() {
  if (!target || !/^\d+\.\d+(?:\.\d+)?(?:-(?:beta|RC)\d+)?$/.test(target.wordpress)
    || !/^\d+\.\d+$/.test(target.php) || !/^\d+(?:\.\d+)+$/.test(target.cf7)
    || (target.source !== 'checkout' && (target.source !== 'published' || !/^\d+(?:\.\d+)+$/.test(target.openporte)))) {
    throw new Error('OP_TARGET must be a version target from resolve-versions.mjs.');
  }
  const checkout = target.source === 'checkout';
  const mappings = { 'wp-content/openporte-tests': fileURLToPath(new URL('./fixture/', import.meta.url)) };
  if (checkout) {
    mappings['wp-content/plugins/openporte'] = root;
  }
  await mkdir(runDirectory, { recursive: true });
  await writeFile(new URL('wp-env.json', runDirectory), JSON.stringify({
    core: `https://wordpress.org/wordpress-${target.wordpress}.zip`,
    phpVersion: target.php,
    port: 8888,
    testsEnvironment: false,
    plugins: [],
    mappings,
    config: {
      WP_DEBUG: true,
      WP_DEBUG_DISPLAY: false,
      WP_DEBUG_LOG: true,
      AUTOMATIC_UPDATER_DISABLED: true,
    },
  }));
  wpEnv(['start', '--runtime=docker']);

  if (checkout) {
    wp(['plugin', 'activate', 'openporte']);
  } else {
    wp(['plugin', 'install', `https://downloads.wordpress.org/plugin/openporte.${target.openporte}.zip`, '--activate']);
  }
  wp(['plugin', 'install', `https://downloads.wordpress.org/plugin/contact-form-7.${target.cf7}.zip`, '--activate']);
  // WP-CLI on new PHP versions can print notices to stdout: parse only the last JSON line.
  const output = wp(['eval-file', 'wp-content/openporte-tests/setup.php', '--quiet'], true);
  const json = output.trim().split('\n').findLast((line) => line.startsWith('{'));
  if (!json) {
    throw new Error(`The fixture printed no version report: ${output}`);
  }
  const installed = JSON.parse(json);
  const webPhp = wpEnv(['run', 'wordpress', '--', 'php', '-r', 'echo PHP_VERSION;'], true).trim();
  const expectedHash = checkout
    ? createHash('sha256').update(await readFile(new URL('../../openporte.php', import.meta.url))).digest('hex')
    : null;
  if (installed.wordpress !== target.wordpress || installed.cf7 !== target.cf7
    || !installed.php.startsWith(`${target.php}.`) || !webPhp.startsWith(`${target.php}.`)
    || installed.checkout !== checkout
    || (checkout ? installed.entryHash !== expectedHash : installed.openporte !== target.openporte)) {
    throw new Error(`Loaded stack does not match the requested target. Requested ${JSON.stringify(target)}, loaded ${JSON.stringify({ ...installed, webPhp })}.`);
  }
  // On pull_request, GITHUB_SHA is the temporary merge commit: record the PR head too.
  const revision = process.env.OP_HEAD_SHA
    ? `PR head ${process.env.OP_HEAD_SHA}, merged into ${process.env.GITHUB_SHA}`
    : process.env.GITHUB_SHA || 'local';
  const description = checkout ? `checkout ${revision}` : 'WordPress.org package';
  const summary = [
    '## Installed stack',
    '',
    `- OpenPorte ${installed.openporte} (${description.trim()})`,
    `- WordPress ${installed.wordpress}`,
    `- PHP ${webPhp} (web), ${installed.php} (CLI)`,
    `- Contact Form 7 ${installed.cf7}`,
    `- Database ${installed.database}`,
    '',
  ].join('\n');
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

provision().catch((error) => {
  console.error(`Compatibility setup failed: ${error.message}`);
  process.exitCode = 1;
});
