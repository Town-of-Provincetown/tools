// Runs only inside the scheduled workflow. Only the public projection of each
// response becomes part of the cache. Keep the ephemeral job token out of Pages.
'use strict'
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { isDeepStrictEqual } = require('node:util')
const Bigboard = require('./assets/github.js')

function githubFetch(token, transport = fetch) {
  return async (url, init) => {
    const { origin, pathname } = new URL(url)
    if (origin !== 'https://api.github.com' || !/^\/(orgs|repos)\/Town-of-Provincetown\//.test(pathname))
      throw new Error('Unexpected API destination')
    const options = { ...init, redirect: 'error' }
    const headers = { 'User-Agent': 'Provincetown-Bigboard', Accept: 'application/vnd.github+json' }
    // Only discover public repositories. An installation token can be scoped
    // to tools alone and must not narrow the inventory.
    const authenticated = token && pathname.startsWith('/repos/')
    if (authenticated) headers.Authorization = 'Bearer ' + token
    let res = await transport(url, { ...options, headers })
    // Some app installations can only read sibling repositories anonymously.
    if (
      authenticated &&
      [403, 404].includes(res.status) &&
      res.headers.get('x-ratelimit-remaining') !== '0' &&
      !res.headers.has('retry-after') &&
      !pathname.startsWith('/repos/Town-of-Provincetown/tools/')
    ) {
      await res.body?.cancel()
      const { Authorization, ...publicHeaders } = headers
      res = await transport(url, { ...options, headers: publicHeaders })
    }
    if (!res.ok) console.error('GitHub returned HTTP ' + res.status + ' for ' + pathname)
    return res
  }
}

// Keep the extra reads in the scheduled job. The browser can still render
// workflow evidence from older snapshots or a direct, rate-limited API read.
async function checkPages(api, gates, read = fetch) {
  async function compare(file, expected, i) {
    if (!expected) return { state: 'different', file }
    try {
      const response = await read(Bigboard.siteURL(i, file), {
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      })
      if (!response.ok)
        return { state: response.status === 404 ? 'failed' : 'unknown', file, status: response.status }
      const bytes = Buffer.from(await response.arrayBuffer())
      // The Alpha publisher writes directory IDs. Static Pages files can be
      // compared directly to the Git blob IDs for this exact branch tip.
      const actual = file.endsWith('/revision.txt')
        ? bytes.toString().trim()
        : createHash('sha1')
            .update('blob ' + bytes.length + '\0')
            .update(bytes)
            .digest('hex')
      return actual === expected ? { state: 'ok' } : { state: 'different', file }
    } catch {
      return { state: 'unknown', file }
    }
  }
  const results = []
  for (const [i, { head }] of gates.entries()) {
    if (!head) {
      results.push(null)
      continue
    }
    const tree = await api.get('repos/Town-of-Provincetown/tools/git/trees/' + head + '?recursive=1')
    if (tree.truncated) throw Error('Incomplete Tools tree')
    const ids = new Map(tree.tree.map(({ path, sha }) => [path, sha]))
    const checks = {}
    for (const { id, files, direct, sources = {} } of Bigboard.projects) {
      // Direct Alpha tools have no release on the other branches.
      if (direct && i !== 2) {
        checks[id] = { state: 'na' }
        continue
      }
      const matches = await Promise.all(
        files.map((file) => compare(file, ids.get(sources[file] || file.replace(/\/revision\.txt$/, '')), i)),
      )
      checks[id] = Bigboard.worst(matches)
    }
    results.push({ head, checks })
  }
  return results
}

function content(cache) {
  return Object.fromEntries(
    Object.entries(cache.repos).map(([name, repo]) => {
      // Ignore clock fields and the pushed_at change from our own cache branch.
      const { checked, pushed, pullsAt, ...records } = repo
      return [name, records]
    }),
  )
}
function shouldPublish(previous, next) {
  if (!Bigboard.isSnapshot(next)) throw Error('Incomplete Bigboard sync')
  // Reconfirm unchanged data at least hourly without committing every run.
  return (
    !previous ||
    Date.parse(next.at) - Date.parse(previous.at) >= 60 * Bigboard.minute ||
    !isDeepStrictEqual(content(previous), content(next))
  )
}
async function run(previousPath, outPath) {
  const previous = fs.existsSync(previousPath) ? JSON.parse(fs.readFileSync(previousPath, 'utf8')) : null
  if (previous && !Bigboard.isSnapshot(previous)) throw Error('Unrecognized previous snapshot')
  const token = process.env.BIGBOARD_READ_TOKEN
  const api = Bigboard.client(githubFetch(token))
  const next = await Bigboard.sync(api, previous, { scheduled: true, progress: console.log })
  const tools = next.repos.tools
  tools.pages = await checkPages(api, tools.pipeline.gates)
  next.at = next.sharedAt = new Date().toISOString()
  const data = Bigboard.model(next)
  const summary =
    Object.keys(data.repos).length +
    ' repositories, ' +
    Object.keys(data.issues).length +
    ' issues, ' +
    Object.keys(data.pulls).length +
    ' pull requests. ' +
    api.calls +
    ' API requests.'
  console.log(summary)
  if (!shouldPublish(previous, next)) {
    console.log('No data changes.')
    return
  }
  const body = JSON.stringify(next) + '\n'
  if (token && body.includes(token)) throw Error('Unsafe snapshot content')
  fs.writeFileSync(outPath, body, { flag: 'wx' })
}
module.exports = { run, shouldPublish, githubFetch, checkPages }
if (require.main === module)
  run(...process.argv.slice(2)).catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
