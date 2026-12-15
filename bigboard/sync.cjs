// Runs only inside the scheduled workflow. Only the public projection of each
// response becomes part of the cache. Keep the ephemeral job token out of Pages.
'use strict'
const fs = require('node:fs')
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
module.exports = { run, shouldPublish, githubFetch }
if (require.main === module)
  run(...process.argv.slice(2)).catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
