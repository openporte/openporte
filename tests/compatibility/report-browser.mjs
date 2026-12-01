import { appendFile, readFile } from 'node:fs/promises';

function outcomes(suites) {
  return suites.flatMap((suite) => [
    ...(suite.specs || []).flatMap(({ title, tests }) =>
      tests.map(({ results }) => `- ${title} — ${results.at(-1)?.status || 'not run'}`),
    ),
    ...outcomes(suite.suites || []),
  ]);
}

const report = await readFile(new URL('./.run/browser.json', import.meta.url), 'utf8').catch((error) => {
  if (error.code !== 'ENOENT') {
    throw error;
  }
  return '';
});
const lines = report ? outcomes(JSON.parse(report).suites) : [];
const summary = [
  '',
  '## Browser checks',
  '',
  ...(lines.length ? lines : ['The browser runner did not report individual outcomes.']),
  '',
].join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
}
