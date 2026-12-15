const test = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const B = require('../assets/github.js')
const { checkPages } = require('../sync.cjs')

const heads = ['a', 'b', 'c'].map((c) => c.repeat(40))
const now = '2026-12-15T10:00:00Z'
const later = '2026-12-15T10:10:00Z'
const branches = ['development', 'staging', 'production']

async function fixture() {
  function run(id, file, name, dev = false) {
    return {
      id,
      file,
      name,
      head_branch: dev ? 'development' : 'production',
      head_sha: dev ? heads[0] : heads[2],
      event: dev ? 'push' : 'workflow_dispatch',
      updated_at: now,
      conclusion: 'success',
    }
  }
  const runs = [
    run(1, 'alpha.yml', 'Build Alpha tools', true),
    run(2, 'pages.yml', 'Promote Alpha'),
    run(3, 'checked-dev.yml', 'Check development tools', true),
    run(4, 'release.yml', 'both to development '),
  ]
  const pulls = {}
  for (const tool of ['harbormaster-forecast', 'water-level']) {
    for (const base of ['staging', 'production']) {
      const n = runs.length + 1
      runs.push(run(n, 'release.yml', tool + ' to ' + base + ' ' + n))
      pulls['tools#' + n] = {
        base,
        branch: 'promote/' + tool + '/' + base + '/candidate',
        sha: String(n).repeat(40),
        source: base === 'staging' ? heads[0] : String(n - 1).repeat(40),
        merged: now,
        state: 'MERGED',
      }
    }
  }
  const jobs = branches.map((name, id) => ({ name, id, conclusion: 'success', completed_at: now }))
  const api = { get: async () => ({ jobs }) }
  const pipeline = await B.pipeline(api, 'tools', heads, runs, pulls, {}, null, {})
  const tools = { pipeline, pulls, graph: {}, issues: {}, checked: now }
  return { at: now, started: now, sharedAt: now, repos: { tools } }
}

const body = 'a public page · é'
const blob = createHash('sha1')
  .update('blob ' + Buffer.byteLength(body) + '\0' + body)
  .digest('hex')
const treeAPI = {
  async get(path) {
    const head = path.match(/^repos\/Town-of-Provincetown\/tools\/git\/trees\/(\w+)\?recursive=1$/)[1]
    const tree = []
    assert.ok(heads.includes(head))
    for (const project of B.projects) {
      tree.push({ path: project.id, sha: heads[0] })
      for (const file of project.files) tree.push({ path: file, sha: blob })
    }
    return { tree }
  },
}
async function pages(cache, changes = {}) {
  const tools = cache.repos.tools
  tools.pages = await checkPages(treeAPI, tools.pipeline.gates, async (url, init) => {
    assert.match(url, /^https:\/\/town-of-provincetown\.github\.io\/tools\//)
    assert.equal(init.headers, undefined)
    const path = new URL(url).pathname.slice('/tools/'.length)
    if (path in changes) return changes[path]()
    return new Response(path.endsWith('revision.txt') ? heads[0] + '\n' : body)
  })
}
function projects(cache) {
  return Object.fromEntries(B.model(cache).repos.tools.projects.map((p) => [p.id, p]))
}

test('legacy group evidence expands to projects without inventing portal releases or changing totals', async () => {
  const c = await fixture()
  c.repos.tools.pipeline.parts[0].name = 'Bid Manager + Lex Lean'
  const original = structuredClone(c)
  const p = projects(c)
  assert.equal(p['bid-manager'].check.link, p['lex-lean'].check.link)
  assert.equal(p['bid-manager'].state, 'ok')
  assert.equal(p['water-level'].stages[0].run.link, p['harbormaster-forecast'].stages[0].run.link)
  assert.equal(p['water-level'].stages[2].run.pr, 8)
  assert.equal(p['harbormaster-forecast'].stages[2].run.pr, 6)
  assert.equal(p.bigboard.state, 'unknown')
  assert.equal(p.portal.state, 'unknown')
  assert.deepEqual(Object.keys(B.model(c).repos), ['tools'])
  assert.deepEqual(c, original)
})

test('Bigboard shows promotion evidence before the first scheduled file comparison', async () => {
  const c = await fixture()
  const p = projects(c)
  assert.equal(p.bigboard.state, 'ok')
  assert.equal(p.bigboard.check.link, p['bid-manager'].check.link)
  assert.deepEqual(
    p.bigboard.stages.map((s) => s.run.link),
    p['lex-lean'].stages.map((s) => s.run.link),
  )
  assert.equal(p.portal.state, 'unknown')
})

test('a legacy branch with no Bigboard directory has no published dashboard to check', async () => {
  const c = await fixture()
  const { pipeline } = c.repos.tools
  const legacy = {
    async get(path) {
      const { tree } = await treeAPI.get(path)
      return { tree: tree.filter((entry) => !entry.path.startsWith('bigboard')) }
    },
  }
  c.repos.tools.pages = await checkPages(legacy, pipeline.gates, async () => new Response(body))
  assert.deepEqual(
    projects(c).bigboard.stages.map((s) => s.state),
    ['na', 'na', 'na'],
  )
})

test('actual file checks distinguish all three Alpha projects', async () => {
  const c = await fixture()
  await pages(c, { 'staging/lex-lean/revision.txt': () => new Response(heads[1]) })
  const p = projects(c)
  assert.equal(p['bid-manager'].state, 'ok')
  assert.equal(p['lex-lean'].state, 'different')
  assert.equal(p['lex-lean'].stages[1].run.state, 'ok')
  assert.equal(p['lex-lean'].stages[1].page.file, 'lex-lean/revision.txt')
  assert.deepEqual(
    p.bigboard.stages.map((s) => s.state),
    ['ok', 'ok', 'ok'],
  )
  assert.equal(p.bigboard.level, 'Alpha')
  assert.equal(p.bigboard.check.link, p['bid-manager'].check.link)
  assert.equal(p.bigboard.stages[2].run.link, p['lex-lean'].stages[2].run.link)
  assert.equal(p.bigboard.state, 'ok')
  assert.equal(p.portal.state, 'ok')
  const { gates } = B.model(c).repos.tools
  assert.deepEqual(
    gates.map((g) => [g.state, g.passed, g.total]),
    [
      ['tool', 6, 6],
      ['different', 5, 6],
      ['tool', 6, 6],
    ],
  )
})

test('a stale Bigboard revision or asset affects only its own published site', async () => {
  const c = await fixture()
  await pages(c, {
    'staging/bigboard/revision.txt': () => new Response(heads[1]),
    'bigboard/assets/github.js': () => new Response('stale'),
  })
  const p = projects(c)
  assert.equal(p.bigboard.stages[1].page.file, 'bigboard/revision.txt')
  assert.equal(p.bigboard.stages[2].page.file, 'bigboard/assets/github.js')
  assert.equal(p.bigboard.state, 'different')
  assert.equal(p['lex-lean'].state, 'ok')
  assert.equal(p['bid-manager'].state, 'ok')
})

test('missing and unreadable files are distinct and the legacy redirect affects only Forecast', async () => {
  const c = await fixture()
  await pages(c, {
    'wind-and-tide/index.html': () => new Response('', { status: 404 }),
    'bigboard/assets/board.js': () => {
      throw Error('offline')
    },
    'staging/catalog-pin.json': () => new Response('', { status: 503 }),
  })
  const p = projects(c)
  assert.equal(p['harbormaster-forecast'].state, 'failed')
  assert.equal(p['water-level'].state, 'ok')
  assert.equal(p.bigboard.state, 'unknown')
  assert.equal(p.portal.state, 'unknown')
  assert.equal(B.model(c).repos.tools.gates[2].state, 'failed')
  assert.ok(!JSON.stringify(c).includes(body))
  await assert.rejects(
    checkPages({ get: async () => ({ truncated: true }) }, [{ head: heads[0] }]),
    /Incomplete/,
  )
})

test('shared failures, active jobs, skipped jobs and unmatched promotions stay scoped', async () => {
  const c = await fixture()
  await pages(c)
  const { pipeline, pulls } = c.repos.tools
  pipeline.evidence['Alpha build'].state = 'failed'
  pipeline.parts[0].stages[1].state = 'skipped'
  pipeline.parts[2].stages[2].state = 'running'
  delete pulls['tools#6']
  const p = projects(c)
  assert.equal(p['bid-manager'].state, 'failed')
  assert.equal(p['lex-lean'].state, 'failed')
  assert.equal(p.bigboard.state, 'failed')
  assert.equal(p['lex-lean'].stages[1].state, 'skipped')
  assert.equal(p['water-level'].state, 'running')
  assert.equal(p['harbormaster-forecast'].state, 'unknown')
  assert.equal(pipeline.parts[1].stages[2].state, 'ok')
  assert.equal(B.model(c).repos.tools.ci.state, 'failed')
})

test('a new branch head or run invalidates older comparisons without losing the release history', async () => {
  const c = await fixture()
  await pages(c)
  const live = B.overlay(c, [
    { repo: 'tools', type: 'push', at: later, branch: 'production', sha: 'd'.repeat(40) },
  ])
  assert.equal(projects(live).bigboard.state, 'unknown')
  assert.equal(projects(c).bigboard.state, 'ok')
  c.repos.tools.pipeline.parts[2].stages[1].at = later
  assert.equal(projects(c)['water-level'].state, 'unknown')
  assert.equal(projects(c)['harbormaster-forecast'].state, 'ok')
  assert.equal(B.model(c).pulls['tools#8'].flags, 'TTT')
})

test('only explicitly scoped open work appears under a project and counts once at repository level', async () => {
  const c = await fixture()
  const tools = c.repos.tools
  tools.issues = {
    'tools#10': { title: 'Harbormaster Forecast: Add a water level graph', state: 'OPEN' },
    'tools#11': { title: 'Update', labels: ['lex-lean'], state: 'OPEN' },
    'tools#12': { title: '[Bigboard] Add details', state: 'CLOSED' },
    'tools#13': { title: 'General maintenance', state: 'OPEN' },
  }
  tools.pulls['tools#14'] = {
    title: 'Next release',
    branch: 'promote/water-level/staging/sha',
    state: 'DRAFT',
  }
  const p = projects(c)
  assert.deepEqual(p['harbormaster-forecast'].work, [['tools#10'], []])
  assert.deepEqual(p['water-level'].work, [[], ['tools#14']])
  assert.deepEqual(p['lex-lean'].work, [['tools#11'], []])
  assert.deepEqual(p.bigboard.work, [[], []])
  assert.deepEqual(B.model(c).repos.tools.open, [3, 1])
})
