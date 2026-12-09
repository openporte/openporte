import { appendFile, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const STABLE = /^\d+\.\d+(?:\.\d+)?$/;
const PRERELEASE = /^(\d+\.\d+(?:\.\d+)?)-(beta|RC)(\d+)$/;
const PLUGIN_VERSION = /^\d+(?:\.\d+)+$/;
const PHP_SERIES = /^\d+\.\d+$/;
const ARCHIVE = 'https://wordpress.org/download/releases/';

function series(version) {
  return version.split(/[.-]/).slice(0, 2).join('.');
}

function compareVersions(left, right) {
  return left.localeCompare(right, 'en', { numeric: true });
}

function compareCandidates(left, right) {
  const [, leftVersion, leftStage, leftNumber] = left.match(PRERELEASE);
  const [, rightVersion, rightStage, rightNumber] = right.match(PRERELEASE);
  return compareVersions(leftVersion, rightVersion)
    || Number(leftStage === 'RC') - Number(rightStage === 'RC')
    || Number(leftNumber) - Number(rightNumber);
}

function parseArchive(archive) {
  const packages = new Set(
    Array.from(archive.matchAll(/href=["']https:\/\/wordpress\.org\/wordpress-([\w.-]+)\.zip["']/g), ([, version]) => version),
  );
  const stable = [...packages].filter((version) => STABLE.test(version)).sort(compareVersions);
  if (!stable.length || !/Beta\s*(?:&amp;|&)\s*RC releases/i.test(archive)) {
    throw new Error('WordPress release archive is missing the expected release tables.');
  }
  return {
    stable,
    prereleases: [...packages].filter((version) => PRERELEASE.test(version)).sort(compareCandidates),
  };
}

// Check readme.txt and versions.json agree before any network call, so a
// stale pin fails with its own cause rather than as a discovery error.
export function validateBaseline({ readme, pins }) {
  const declared = readme.match(/^Tested up to:[ \t]*(\d+\.\d+)[ \t]*\r?$/mi)?.[1];
  if (!declared) {
    throw new Error('Invalid baseline: readme.txt has no major.minor "Tested up to" header.');
  }
  if (!STABLE.test(pins.wordpress) || series(pins.wordpress) !== declared) {
    throw new Error(`Invalid baseline: readme.txt declares "Tested up to: ${declared}" but tests/compatibility/versions.json pins WordPress ${pins.wordpress}. Update both in the same commit.`);
  }
  if (!PLUGIN_VERSION.test(pins.cf7) || !PHP_SERIES.test(pins.php)) {
    throw new Error('Invalid baseline: versions.json needs a stable CF7 version and a PHP major.minor series.');
  }
  return declared;
}

export function resolveTargets({
  readme, pins, archive, event, source, latestCf7, publishedOpenPorte, wordpressOverride, cf7Override,
}) {
  const declared = validateBaseline({ readme, pins });

  const pullRequest = event === 'pull_request';
  const checkout = pullRequest || source === 'main';
  const cf7 = pullRequest ? pins.cf7 : cf7Override || latestCf7;
  if (!PLUGIN_VERSION.test(cf7) || (!checkout && !PLUGIN_VERSION.test(publishedOpenPorte))) {
    throw new Error('Expected published numeric versions for Contact Form 7 and OpenPorte.');
  }
  const target = (wordpress) => ({
    wordpress,
    cf7,
    php: pins.php,
    source: checkout ? 'checkout' : 'published',
    openporte: checkout ? null : publishedOpenPorte,
  });

  if (wordpressOverride) {
    if (STABLE.test(wordpressOverride)) {
      return { stable: [target(wordpressOverride)], prerelease: null };
    }
    if (PRERELEASE.test(wordpressOverride)) {
      return { stable: [], prerelease: target(wordpressOverride) };
    }
    throw new Error('Expected an exact WordPress stable, beta, or RC version.');
  }
  if (pullRequest && archive === undefined) {
    return { stable: [target(pins.wordpress)], prerelease: null };
  }

  const releases = parseArchive(archive);
  const latestStable = releases.stable.at(-1);
  const latestStableSeries = series(latestStable);
  const prerelease = releases.prereleases.findLast((version) =>
    [declared, latestStableSeries].every((stableSeries) => compareVersions(series(version), stableSeries) > 0),
  );
  const inDeclaredSeries = releases.stable.findLast((version) => series(version) === declared);
  if (!pullRequest && !inDeclaredSeries) {
    throw new Error(`No stable WordPress package found in the declared ${declared} series.`);
  }
  const stable = pullRequest ? [pins.wordpress] : [...new Set([inDeclaredSeries, latestStable])];
  return {
    stable: stable.map(target),
    prerelease: prerelease ? target(prerelease) : null,
  };
}

async function fetchReleaseData(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) {
    throw new Error(`${url} returned HTTP ${response.status}.`);
  }
  return response;
}

async function pluginVersion(slug) {
  const url = new URL('https://api.wordpress.org/plugins/info/1.2/');
  url.searchParams.set('action', 'plugin_information');
  url.searchParams.set('request[slug]', slug);
  const { version, download_link: download } = await (await fetchReleaseData(url)).json();
  if (!PLUGIN_VERSION.test(version) || download !== `https://downloads.wordpress.org/plugin/${slug}.${version}.zip`) {
    throw new Error(`WordPress.org did not return a versioned stable ZIP for ${slug}.`);
  }
  return version;
}

async function main() {
  const readme = await readFile(new URL('../../readme.txt', import.meta.url), 'utf8');
  const pins = JSON.parse(await readFile(new URL('./versions.json', import.meta.url), 'utf8'));
  validateBaseline({ readme, pins });
  const event = process.env.GITHUB_EVENT_NAME || 'pull_request';
  const manual = event === 'workflow_dispatch';
  const source = manual ? process.env.OP_SOURCE : 'published';
  if (manual && source === 'main' && process.env.GITHUB_REF !== `refs/heads/${process.env.OP_DEFAULT_BRANCH}`) {
    throw new Error('Select the default branch when running against the main checkout.');
  }
  const wordpressOverride = manual ? process.env.OP_WORDPRESS : '';
  const cf7Override = manual ? process.env.OP_CF7 : '';
  const pullRequest = event === 'pull_request';
  const [latestCf7, publishedOpenPorte] = await Promise.all([
    pullRequest || cf7Override ? undefined : pluginVersion('contact-form-7'),
    pullRequest || source === 'main' ? undefined : pluginVersion('openporte'),
  ]);
  const options = { readme, pins, event, source, latestCf7, publishedOpenPorte, wordpressOverride, cf7Override };

  let targets;
  let prereleaseError = false;
  try {
    const archive = wordpressOverride ? undefined : await (await fetchReleaseData(ARCHIVE)).text();
    targets = resolveTargets({ ...options, archive });
  } catch (error) {
    if (!pullRequest) {
      throw error;
    }
    // Keep reproducible PR checks runnable during an upstream archive outage.
    console.error(`Pre-release discovery failed: ${error.message}`);
    prereleaseError = true;
    targets = resolveTargets(options);
  }

  const result = { ...targets, prereleaseError };
  if (process.env.GITHUB_OUTPUT) {
    const entries = Object.entries(result).map(([name, value]) => `${name}=${JSON.stringify(value)}\n`);
    await appendFile(process.env.GITHUB_OUTPUT, entries.join(''));
  }
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`Compatibility setup failed: ${error.message}`);
    process.exitCode = 1;
  });
}
