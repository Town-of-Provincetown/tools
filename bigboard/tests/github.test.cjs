const test = require('node:test')
const assert = require('node:assert/strict')
const B = require('../assets/github.js')
const org = 'Town-of-Provincetown'
const a = 'a'.repeat(40),
  b = 'b'.repeat(40),
  c = 'c'.repeat(40)
const now = new Date().toISOString()
const response = (value, headers = {}, status = 200) => Response.json(value, { headers, status })

test('distinguishes explicit issue links, cross-repo links and mentions', () => {
  assert.deepEqual(
    B.links(
      'tools',
      'Board (Refs #1)',
      `Related #2. Refs #2, #3 and #4.
Fixes https://github.com/town-of-provincetown/pierkeeper/issues/222
Closes Town-of-Provincetown/data-catalog#70 and Outside/other#5. See #6.`,
    ),
    {
      'tools#1': 'Title reference',
      'tools#2': 'Reference',
      'tools#3': 'Reference',
      'tools#4': 'Reference',
      'pierkeeper#222': 'Closing keyword',
      'data-catalog#70': 'Closing keyword',
      'tools#6': 'Mention',
    },
  )
})

test('a merged PR follows the merge commit, while an open draft follows its head', () => {
  const p = {
    title: 'Test',
    state: 'open',
    base: { ref: 'development' },
    head: { sha: a, ref: 'a' },
    draft: true,
    merge_commit_sha: b,
  }
  const draft = B.pull('tools', p)
  assert.equal(draft.state, 'DRAFT')
  assert.equal(draft.sha, a)
  const merged = B.pull('tools', { ...p, merged_at: now })
  assert.equal(merged.state, 'MERGED')
  assert.equal(merged.sha, b)
  assert.equal(merged.head, a)
})

test('branch ancestry alone never proves a release and preview bundles stay distinct', () => {
  const graph = { [c]: { parents: [b] }, [b]: { parents: [a] } }
  const p = B.gateModel('data-catalog', [c, b, b])
  p.gates[0].env = 'catalog-development'
  B.record(p, 0, { sha: c, state: 'ok' }, 'artifact')
  B.record(p, 2, { sha: a, state: 'ok' })
  B.record(p, 2, { sha: b, state: 'failed' })
  const locate = B.locator(p, graph)
  assert.equal(locate(c), 'A--')
  assert.equal(locate(b), 'PBF')
  assert.equal(locate(a), 'PBD')
  assert.equal(p.gates[2].verified, a)
  assert.equal(locate(null), '---')
})

test('a successful scoped tools promotion only follows matching promotion PRs', () => {
  const runs = [
    [9, 'staging'],
    [15, 'production'],
  ].map(([id, env]) => ({
    name: `water-level to ${env} ${id}`,
    id,
    file: 'release.yml',
    conclusion: 'success',
    updated_at: now,
    head_branch: 'production',
  }))
  const pulls = {
    'tools#9': {
      merged: now,
      source: a,
      base: 'staging',
      sha: b,
      branch: 'promote/water-level/staging/source',
    },
    'tools#15': {
      merged: now,
      source: b,
      base: 'production',
      sha: c,
      branch: 'promote/water-level/production/source',
    },
  }
  const p = B.gateModel('tools', [a, b, c])
  B.tools(
    p,
    runs,
    pulls,
    {},
    () => null,
  )
  const locate = B.locator(p, {})
  assert.equal(locate(c), 'TTT')
  assert.equal(locate(b), 'TTT')
  assert.equal(locate(a), 'B--')
  assert.equal(p.events[1][c][4], 9)
  assert.equal(p.events[2][c][4], 15)
  assert.equal(p.events[0][c][6], 'source')
})

test('Railway deployments are scoped to the right environment and retain the previous success', async () => {
  const api = {
    get: async (path) => {
      if (path.includes('deployments?'))
        return [
          { id: 1, environment: 'pierkeeper / dev', sha: c },
          { id: 2, environment: 'pierkeeper / dev', sha: b },
          { id: 3, environment: 'unrelated', sha: c },
        ]
      if (path.includes('/1/statuses')) return [{ state: 'pending', created_at: now }]
      if (path.includes('/2/statuses')) return [{ state: 'success', created_at: now }]
      assert.fail(path)
    },
  }
  const p = await B.pipeline(api, 'pierkeeper', [c, b, b], [], {}, {}, null, {})
  assert.equal(p.gates[0].verified, b)
  const locate = B.locator(p, { [b]: { parents: [a] } })
  assert.equal(locate(c), 'R--')
  assert.equal(locate(a), 'IBB')
  assert.equal(locate(b), 'DBB')
})

test('a commit that Railway skips stays verified only when no application file changed', async () => {
  const load = (files, extra = {}, previous = null) => {
    const calls = []
    const api = {
      get: async (path) => {
        calls.push(path)
        if (path.includes('deployments?'))
          return [
            { id: 1, environment: 'pierkeeper / production', sha: c },
            { id: 2, environment: 'pierkeeper / production', sha: b },
          ]
        if (path.includes('/1/statuses')) return [{ state: 'inactive', created_at: now }]
        if (path.includes('/2/statuses')) return [{ state: 'success', created_at: now }]
        if (path.endsWith(`compare/${b}...${c}`))
          return { status: 'ahead', files: files.map((filename) => ({ filename })), ...extra }
        assert.fail(path)
      },
    }
    return B.pipeline(api, 'pierkeeper', [null, null, c], [], {}, {}, previous, {}).then((p) => ({ p, calls }))
  }
  const { p } = await load(['.github/workflows/alpha.yml', 'docs/a.txt', 'README.md'])
  assert.equal(p.gates[2].state, 'ok')
  assert.match(p.gates[2].note, new RegExp('still runs ' + b.slice(0, 7)))
  // Later reads reuse the proof and keep the explanation.
  const again = await load([], {}, p)
  assert.equal(again.p.gates[2].state, 'ok')
  assert.equal(again.p.gates[2].note, p.gates[2].note)
  assert.equal(again.calls.length, 1)
  for (const [files, extra] of [
    [['README.md', 'web/src/app.ts']],
    [[]],
    [['README.md'], { status: 'diverged' }],
    [[], { files: [{ filename: 'docs/a.go', previous_filename: 'backend/a.go' }] }],
  ])
    assert.equal((await load(files, extra)).p.gates[2].state, 'branch')
})

test('skipped commits are compared with the newest running build, not an older success', async () => {
  const older = 'd'.repeat(40)
  const states = { 1: 'inactive', 2: 'inactive', 3: 'success', 4: 'inactive' }
  const api = {
    get: async (path) => {
      if (path.includes('deployments?'))
        return [c, a, b, older].map((sha, i) => ({ id: i + 1, environment: 'pierkeeper / dev', sha }))
      const id = path.match(/deployments\/(\d)\/statuses/)?.[1]
      if (id) return [{ state: states[id], created_at: now }]
      if (path.endsWith(`compare/${b}...${c}`)) return { status: 'ahead', files: [{ filename: 'AGENTS.md' }] }
      if (path.includes('/runs/7/'))
        return { jobs: [{ id: 1, name: 'Verify development', conclusion: 'success', completed_at: now }] }
      assert.fail(path)
    },
  }
  const previous = B.gateModel('pierkeeper', [older, null, null])
  B.record(previous, 0, { sha: older, state: 'ok', id: 4 })
  const run = { id: 7, name: 'Release', file: 'release.yml', event: 'push', head_branch: 'development', head_sha: b, status: 'completed', conclusion: 'success' }
  const read = (last) => B.pipeline(api, 'pierkeeper', [c, null, null], [run], {}, {}, last, {})
  const p = await read(previous)
  assert.equal(p.gates[0].state, 'ok')
  assert.equal(p.gates[0].running, b)
  assert.equal(p.ci.state, 'ok')
  assert.equal((await read(p)).ci.state, 'ok')
})

test('a rebuilt documentation commit uses the last Release check, but an application change does not', async () => {
  const read = (files) =>
    B.pipeline(
      {
        get: async (path) => {
          if (path.includes('deployments?')) return [{ id: 1, environment: 'pierkeeper / dev', sha: c }]
          if (path.includes('/1/statuses')) return [{ state: 'success', created_at: now }]
          if (path.endsWith(`compare/${b}...${c}`))
            return { status: 'ahead', files: files.map((filename) => ({ filename })) }
          if (path.includes('/runs/7/'))
            return { jobs: [{ id: 1, name: 'Verify development', conclusion: 'success', completed_at: now }] }
          assert.fail(path)
        },
      },
      'pierkeeper',
      [c, null, null],
      [{ id: 7, name: 'Release', file: 'release.yml', event: 'push', head_branch: 'development', head_sha: b, status: 'completed', conclusion: 'success' }],
      {},
      {},
      null,
      {},
    )
  assert.equal((await read(['AGENTS.md', '.github/CODEOWNERS'])).ci.state, 'ok')
  assert.equal((await read(['AGENTS.md', 'backend/main.go'])).ci.state, 'unknown')
})

test('a catalog run with nothing to publish keeps the verified release of the same commit only', async () => {
  const run = { id: 9, name: 'Catalog Pages', file: 'catalog-pages.yml', event: 'workflow_dispatch', head_branch: 'production', head_sha: c, status: 'completed', conclusion: 'success' }
  const api = {
    get: async (path) => {
      assert.match(path, /runs\/9\/jobs/)
      return { jobs: [{ id: 1, name: 'publish', conclusion: 'skipped', completed_at: now }] }
    },
  }
  const read = (sha, status = 'completed', conclusion = 'success') => {
    const previous = B.gateModel('data-catalog', [null, null, sha])
    B.record(previous, 2, { sha, state: 'ok', at: '2026-01-01T00:00:00Z', link: 'https://github.com/x' })
    return B.pipeline(api, 'data-catalog', [null, null, c], [{ ...run, status, conclusion }], {}, {}, previous, {})
  }
  const same = (await read(c)).gates[2]
  assert.equal(same.state, 'ok')
  assert.equal(same.at, '2026-01-01T00:00:00Z')
  assert.equal((await read(b)).gates[2].state, 'job')
  assert.equal((await read(c, 'in_progress', null)).gates[2].state, 'ok')
  assert.equal((await read(b, 'in_progress', null)).gates[2].state, 'running')
  assert.equal((await read(c, 'completed', 'failure')).gates[2].state, 'failed')
})

const merged = (head) => ({ 'x#1': { merged: now, sha: c, head } })
const release = (id, file, event, head_sha, extra = {}) => ({
  id,
  file,
  event,
  head_sha,
  name: 'Release',
  head_branch: event === 'push' ? 'production' : 'alpha/topic',
  status: 'completed',
  conclusion: 'success',
  ...extra,
})
const jobAPI = (rows) => ({
  remaining: () => 60,
  get: async (path) => ({
    jobs: Object.entries(rows[path.match(/runs\/(\d+)\/jobs/)[1]] || {}).map(([name, conclusion], id) => ({
      name,
      id,
      conclusion,
      status: 'completed',
      completed_at: now,
    })),
  }),
})
const label = 'Alpha production checks'

test('WoodBlock is verified by its publish job and by the checks on the merged pull request', async () => {
  const runs = [
    release(1, 'alpha.yml', 'push', c),
    // An automatic release note has an empty pull request run and a real one.
    release(2, 'alpha.yml', 'pull_request', a, { conclusion: 'failure' }),
    release(3, 'alpha.yml', 'workflow_dispatch', a),
  ]
  const read = (publish) =>
    B.pipeline(
      jobAPI({ 1: { publish, [label]: 'skipped' }, 3: { [label]: 'success', publish: 'skipped' } }),
      'woodblock', [b, b, c], runs, merged(a), {}, null, {},
    )
  const p = await read('success')
  assert.deepEqual(p.gates.map((g) => g.state), ['na', 'na', 'ok'])
  assert.equal(p.gates[2].verified, c)
  assert.equal(p.ci.state, 'ok')
  assert.match(p.ci.link, /runs\/3\/job/)
  assert.equal(B.locator(p, {})(c), '--D')
  assert.equal((await read('failure')).gates[2].state, 'failed')
  const unpublished = await B.pipeline(jobAPI({}), 'woodblock', [b, b, c], [], merged(a), {}, null, {})
  assert.equal(unpublished.gates[2].state, 'branch')
})

test('direct production releases replace the older promoted revision', async () => {
  const design = await B.pipeline(
    jobAPI({ 1: { publish: 'success' }, 2: { [label]: 'success' } }),
    'design-system', [b, b, c],
    [release(1, 'alpha.yml', 'push', c), release(2, 'alpha.yml', 'pull_request', a)],
    merged(a), {}, null, {},
  )
  assert.equal(design.gates[2].verified, c)
  assert.equal(design.ci.sha, a)
  const lex = await B.pipeline(
    jobAPI({ 1: { [label]: 'success', 'deploy-production': 'failure' } }),
    'lex', [b, b, c], [release(1, 'ci.yml', 'push', c)], {}, {}, null, {},
  )
  assert.equal(lex.ci.state, 'ok')
  assert.equal(lex.gates[2].state, 'failed')
})

test('a quiet branch keeps its proof after its run leaves the recent list', async () => {
  const api = jobAPI({ 1: { publish: 'success' } })
  const previous = await B.pipeline(
    api, 'design-system', [null, null, c], [release(1, 'alpha.yml', 'push', c)], {}, {}, null, {},
  )
  const read = (head) => B.pipeline(api, 'design-system', [null, null, head], [], {}, {}, previous, {})
  assert.equal((await read(c)).gates[2].state, 'ok')
  assert.equal((await read(b)).gates[2].state, 'branch')
})

test('the shared rules repository reports its checks and has nothing to publish', async () => {
  const p = await B.pipeline(
    jobAPI({}), '.github', [b, b, c], [release(1, 'procedure.yml', 'push', c)], {}, {}, null, {},
  )
  assert.equal(p.ci.state, 'ok')
  assert.deepEqual(p.gates.map((g) => g.state), ['na', 'na', 'na'])
})

test('Lex records failed and skipped jobs independently from tests and the Pages reader', async () => {
  const run = {
    name: 'CI',
    file: 'ci.yml',
    head_branch: 'development',
    head_sha: b,
    event: 'push',
    id: 1,
    conclusion: 'failure',
    status: 'completed',
  }
  const api = {
    get: async () => ({
      jobs: ['reader-and-server-tests', 'deploy-development', 'deploy-staging', 'deploy-production'].map(
        (name, id) => ({
          name,
          id,
          conclusion: ['success', 'failure', 'skipped', 'skipped'][id],
          steps: id === 1 ? [{ name: 'Deploy server', conclusion: 'failure' }] : [],
        }),
      ),
    }),
  }
  const p = await B.pipeline(api, 'lex', [b, b, b], [run], {}, {}, null, {})
  assert.equal(p.ci.state, 'ok')
  assert.equal(p.gates[0].error, 'Deploy server')
  assert.equal(B.locator(p, {})(b), 'FSS')
})

function github() {
  const calls = []
  const issue = {
    number: 1,
    repository_url: `https://api.github.com/repos/${org}/sample`,
    title: 'First issue',
    updated_at: now,
    state: 'open',
    labels: [],
  }
  const pr = {
    number: 2,
    title: 'Fixes #1',
    state: 'open',
    head: { sha: a, ref: 'fix' },
    base: { ref: 'development' },
    updated_at: now,
  }
  const state = { issue, pr, calls, queries: [], changes: [], limit: false, fail: false }
  const fetcher = async (url, init) => {
    const { pathname, searchParams } = new URL(url)
    const path = pathname.replace(`/repos/${org}/sample/`, '/')
    calls.push(path)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.referrerPolicy, 'no-referrer')
    if (path === '/search/issues') {
      const query = searchParams.get('q')
      const kinds = query.match(/\bis:(?:issue|pr)\b/g)
      if (kinds?.length !== 1) return response({ message: 'A search type is required' }, {}, 422)
      state.queries.push(kinds[0])
      const items = query.includes('updated:2008-')
        ? [issue]
        : state.changes.filter((i) => Boolean(i.pull_request) === (kinds[0] === 'is:pr'))
      return response({ items, total_count: items.length })
    }
    if (state.limit)
      return response(
        {},
        { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.ceil(Date.now() / 1000) + 120) },
        403,
      )
    if (state.fail) return response({}, {}, 503)
    if (path === `/orgs/${org}/repos`)
      return response([
        { name: 'sample', owner: { login: org }, default_branch: 'development', pushed_at: now },
      ])
    if (path === '/pulls')
      return searchParams.get('page') === '1'
        ? response([], { link: '<https://api.github.com/next>; rel="next"' })
        : response([pr])
    if (path === '/branches') return response([{ name: 'development', commit: { sha: b } }])
    if (path === '/actions/runs') return response({ workflow_runs: [] })
    if (path === '/commits')
      return response([{ sha: b, parents: [], commit: { message: 'Fixes #1', committer: { date: now } } }])
    assert.fail(url)
  }
  state.api = B.client(fetcher)
  return state
}

test('discovery, pagination and incremental PR updates use the public API without credentials', async () => {
  const x = github()
  const initial = await B.sync(x.api, null)
  const d = B.model(initial)
  assert.deepEqual(d.repos.sample.open, [1, 1])
  assert.deepEqual(d.pulls['sample#2'].issues, { 'sample#1': 'Closing keyword' })
  assert.equal(d.pulls['sample#2'].flags, '---')
  assert.equal(x.calls.filter((s) => s === '/pulls').length, 2)
  x.calls.length = 0
  x.changes = [{ ...x.issue, title: 'Renamed' }]
  const next = await B.sync(x.api, initial)
  assert.deepEqual(x.calls, ['/search/issues', '/search/issues'])
  assert.equal(B.model(next).issues['sample#1'].title, 'Renamed')
  assert.equal(B.model(initial).issues['sample#1'].title, 'First issue')
  x.pr.updated_at = new Date(Date.now() + 1000).toISOString()
  x.pr.merged_at = now
  x.pr.merge_commit_sha = b
  x.changes = [{ ...x.issue, number: 2, pull_request: {}, updated_at: x.pr.updated_at }]
  const merged = B.model(await B.sync(x.api, next))
  assert.deepEqual(merged.repos.sample.open, [1, 0])
  assert.equal(merged.pulls['sample#2'].flags, 'B--')
})

test('the first load uses one typed search and each refresh requests issues and PRs separately', async () => {
  const x = github()
  const initial = await B.sync(x.api, null)
  assert.deepEqual(x.queries, ['is:issue'])
  const next = await B.sync(x.api, initial)
  await B.sync(x.api, next)
  assert.deepEqual(x.queries, ['is:issue', 'is:issue', 'is:pr', 'is:issue', 'is:pr'])
})

test('core exhaustion preserves evidence, continues issue updates and retries outstanding PRs', async () => {
  const x = github()
  const initial = await B.sync(x.api, null)
  x.limit = true
  x.changes = [
    { ...x.issue, title: 'Changed during limit' },
    { ...x.issue, number: 2, pull_request: {}, updated_at: '2026-01-01' },
  ]
  const partial = await B.sync(x.api, initial)
  assert.ok(partial.limitedUntil > Date.now())
  assert.equal(B.model(partial).issues['sample#1'].title, 'Changed during limit')
  assert.equal(B.model(partial).pulls['sample#2'].state, 'OPEN')
  x.limit = false
  x.api.limits.core.reset = 0
  x.pr.state = 'closed'
  x.changes = []
  const recovered = await B.sync(x.api, partial)
  assert.equal(B.model(recovered).pulls['sample#2'].state, 'CLOSED')
  assert.equal(recovered.limitedUntil, undefined)
})

test('upstream errors leave the last successful data intact and rate limits give a retry time', async () => {
  const x = github()
  const initial = await B.sync(x.api, null)
  const copy = structuredClone(initial)
  x.fail = true
  await assert.rejects(B.sync(x.api, initial, { force: true }), /503/)
  assert.deepEqual(initial, copy)
  const api = B.client(async () => response({}, { 'retry-after': '120' }, 429))
  await assert.rejects(
    api.get('search/issues'),
    (e) => e instanceof B.Limit && e.retryAt > Date.now() + 110000,
  )
})

test('catalog failures remain traceable until a later deployment includes their commits', async () => {
  const run = (id, sha, state) => ({
    id,
    file: 'catalog-pages.yml',
    head_branch: 'production',
    head_sha: sha,
    event: 'push',
    name: 'Catalog Pages',
    status: 'completed',
    conclusion: state,
    updated_at: now,
  })
  const api = {
    get: async (path) => ({
      jobs: [
        { id: 10, name: 'build-and-deploy', conclusion: path.includes('runs/3/') ? 'success' : 'failure' },
      ],
    }),
  }
  const graph = { [b]: { parents: [a] }, [c]: { parents: [b] } }
  const failed = await B.pipeline(
    api,
    'data-catalog',
    [null, null, b],
    [run(2, b, 'failure'), run(1, a, 'failure')],
    {},
    graph,
    null,
    {},
  )
  assert.equal(B.locator(failed, graph)(a), '--F')
  const retry = await B.pipeline(
    api,
    'data-catalog',
    [null, null, c],
    [run(3, c, 'success')],
    {},
    graph,
    failed,
    {},
  )
  assert.equal(B.locator(retry, graph)(a), '--I')
  assert.equal(B.locator(retry, graph)(c), '--D')
})
