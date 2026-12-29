// Release metadata drifts silently: the badge, the tarball name, the changelog
// heading and the CI pnpm version are all written by hand. Check them together
// so a version bump cannot leave a stale copy behind.
//
// Run locally or in CI: node tools/ci/check-release.mjs
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Optional root argument lets the test run the same checks against a fixture.
const root = process.argv[2] ? resolve(process.argv[2]) : resolve(import.meta.dirname, '..', '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')
const pkg = JSON.parse(read('package.json'))
const version = pkg.version
const problems = []
const expect = (ok, message) => { if (!ok) problems.push(message) }

const readme = read('README.md')
const readmeEn = read('README.en.md')
const development = read('docs/development.md')
const changelog = read('CHANGELOG.md')

expect(/^\d+\.\d+\.\d+$/.test(version), `package.json version is not x.y.z: ${version}`)
// The Chinese badge label is URL-encoded in the shields.io URL.
expect(readme.includes(`版本-${version}-`) || readme.includes(`%E7%89%88%E6%9C%AC-${version}-`), `README.md badge does not say ${version}`)
expect(readmeEn.includes(`version-${version}-`), `README.en.md badge does not say ${version}`)
expect(readme.includes(`dsh-grind-${version}.tgz`), `README.md does not name dsh-grind-${version}.tgz`)
expect(readmeEn.includes(`dsh-grind-${version}.tgz`), `README.en.md does not name dsh-grind-${version}.tgz`)
expect(development.includes(`现在是 \`${version}\``), `docs/development.md does not say the version is ${version}`)

const headings = [...changelog.matchAll(/^## \[([^\]]+)\](?: — (\d{4}-\d{2}-\d{2}))?/gm)]
expect(headings[0]?.[1] === version, `CHANGELOG.md top entry is ${headings[0]?.[1] ?? 'missing'}, expected ${version}`)
expect(headings[0]?.[2] !== undefined, `CHANGELOG.md entry for ${version} has no date`)
expect(headings.filter(([, name]) => name === version).length === 1, `CHANGELOG.md has more than one entry for ${version}`)

const pnpm = /^pnpm@(.+)$/.exec(pkg.packageManager ?? '')?.[1]
expect(pnpm !== undefined, 'package.json has no packageManager pin')
const workflows = ['ci.yml', 'release.yml'].filter((name) => existsSync(resolve(root, '.github/workflows', name)))
expect(workflows.includes('ci.yml'), 'the CI workflow is missing')
for (const name of workflows) {
  expect(pnpm !== undefined && read(`.github/workflows/${name}`).includes(`version: ${pnpm}`), `${name} pnpm version does not match packageManager ${pnpm}`)
}
expect(development.includes(pkg.engines.node), `docs/development.md does not state the Node range ${pkg.engines.node}`)
expect(development.includes(pkg.engines.dsh.replace(/ <.*$/, '')), `docs/development.md does not state the DSH range ${pkg.engines.dsh}`)

if (problems.length > 0) {
  console.error(`release metadata is inconsistent for ${version}:`)
  for (const problem of problems) console.error(`- ${problem}`)
  process.exit(1)
}
console.log(`release metadata is consistent for ${version}`)
