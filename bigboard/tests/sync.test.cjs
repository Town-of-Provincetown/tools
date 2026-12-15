const test = require('node:test')
const assert = require('node:assert/strict')
const B = require('../assets/github.js')
const { githubFetch, shouldPublish } = require('../sync.cjs')
const org = 'Town-of-Provincetown'
const json = (data, status = 200) => Response.json(data, { status })
const read = async (url) => {
  const { pathname, searchParams } = new URL(url)
  if (pathname.startsWith('/orgs/'))
    return json(
      ['tools', 'sample', 'private'].map((name) => ({
        name,
        private: name === 'private',
        owner: { login: org },
        default_branch: 'production',
      })),
    )
  if (pathname.includes('private') || pathname.includes('search')) assert.fail(pathname)
  if (pathname.endsWith('/issues'))
    return json([
      {
        number: 1,
        title: 'Item',
        state: 'open',
        updated_at: new Date().toISOString(),
        body: 'do not publish',
      },
      { number: 2, pull_request: {} },
    ])
  if (pathname.endsWith('/pulls') || pathname.endsWith('/branches')) return json([])
  if (pathname.endsWith('/runs')) {
    if (pathname.includes('/tools/')) assert.match(pathname, /\/actions\/workflows\//)
    return json({ workflow_runs: [] })
  }
  assert.fail(pathname + searchParams)
}
test('scheduled reads reconcile public repos without Search and omit raw issue bodies', async () => {
  const c = await B.sync(B.client(read), null, { scheduled: true })
  assert.equal(B.isSnapshot(c), true)
  assert.deepEqual(Object.keys(c.repos), ['tools', 'sample'])
  assert.deepEqual(Object.keys(c.repos.tools.issues), ['tools#1'])
  assert.doesNotMatch(JSON.stringify(c), /do not publish/)
  assert.equal(shouldPublish(null, c), true)
  const newer = structuredClone(c)
  newer.repos.tools.pushed = 'new time'
  assert.equal(shouldPublish(c, newer), false)
  newer.repos.sample.issues['sample#1'].state = 'CLOSED'
  assert.equal(shouldPublish(c, newer), true)
  newer.limitedUntil = Date.now() + 60000
  assert.throws(() => shouldPublish(c, newer), /Incomplete/)
  assert.equal(B.isSnapshot({ ...c, sharedAt: null }), false)
})
test('a failed or incomplete sync never replaces a known good cache', async () => {
  const previous = await B.sync(B.client(read), null, { scheduled: true })
  const copy = structuredClone(previous)
  for (const status of [429, 500]) {
    const api = B.client((url) => (url.includes('/sample/') ? json({}, status) : read(url)))
    await assert.rejects(B.sync(api, previous, { scheduled: true }))
    assert.deepEqual(previous, copy)
  }
})
test('job credentials stay within the Town API and public fallbacks omit auth', async () => {
  const calls = []
  const fetch = githubFetch('fake', async (url, request) => {
    calls.push(request.headers.Authorization)
    assert.equal(request.redirect, 'error')
    return json([], request.headers.Authorization ? 403 : 200)
  })
  await fetch('https://api.github.com/orgs/' + org + '/repos', {})
  await fetch('https://api.github.com/repos/' + org + '/sample/pulls', {})
  assert.deepEqual(calls, [undefined, 'Bearer fake', undefined])
  await assert.rejects(fetch('https://other.invalid/repos/' + org + '/sample', {}), /Unexpected/)
})

test('signed events update issue and PR traces and exact Railway proof without mutating the snapshot', () => {
  const started = '2026-11-20T00:00:00Z'
  const at = '2026-11-20T00:00:03Z'
  const sha = 'd'.repeat(40)
  const c = {
    started,
    at: started,
    repos: {
      pierkeeper: {
        checked: started,
        issues: {},
        pulls: {},
        graph: {},
        pipeline: B.gateModel('pierkeeper', [null, null, null]),
      },
    },
  }
  const events = [
    { type: 'issues', number: 1, title: 'Show feature', state: 'open' },
    { type: 'pull_request', number: 2, branch: 'development', title: 'Fixes #1', state: 'merged', sha },
    { type: 'push', branch: 'development', sha, title: 'New feature' },
    { type: 'deployment_status', title: 'pierkeeper / dev', action: 'success', sha, deployment: 5 },
    { type: 'workflow_job', title: 'Test', action: 'in_progress', sha, job: 1, run: 2 },
  ]
    .map((x) => ({ repo: 'pierkeeper', at, ...x }))
    .reverse()
  const live = B.model(B.overlay(c, events))
  assert.equal(live.pulls['pierkeeper#2'].flags, 'D--')
  assert.equal(live.pulls['pierkeeper#2'].issues['pierkeeper#1'], 'Closing keyword')
  assert.equal(live.repos.pierkeeper.checks[sha].Test.state, 'running')
  assert.deepEqual(c.repos.pierkeeper.issues, {})
  assert.equal(c.repos.pierkeeper.pipeline.gates[0].head, null)
  const later = { ...c, started: at, repos: { pierkeeper: { ...c.repos.pierkeeper, checked: at } } }
  assert.deepEqual(B.overlay(later, events), later)
})
