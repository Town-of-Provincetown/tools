/* Public GitHub reads only. This also runs in a local copy of bigboard/index.html. */
const Bigboard = (() => {
  'use strict'
  const org = 'Town-of-Provincetown'
  const base = 'https://github.com/' + org + '/'
  const branches = ['development', 'staging', 'production']
  const toolsSite = 'https://town-of-provincetown.github.io/tools/'
  const siteURL = (i, file) => toolsSite + (i === 2 ? '' : branches[i] + '/') + file
  // Direct Alpha tools publish together when a pull request reaches production.
  const directTool = (id, name, files, note) => ({ id, name, level: 'Alpha', direct: true, files, note })
  const projects = [
    directTool(
      'bid-manager',
      'Bid Manager',
      ['bid-manager/revision.txt'],
      'Its revision file identifies the published Bid Manager source tree.',
    ),
    directTool(
      'lex-lean',
      'Lex Lean',
      ['lex-lean/revision.txt'],
      'Its revision file identifies the published Lex Lean source tree.',
    ),
    directTool(
      'weather-station',
      'Weather Station',
      ['weather-station/index.html', 'weather-station/weather.mjs'],
      'The scheduled check compares the page and its main script. It does not check the weather readings.',
    ),
    directTool(
      'agents',
      'Agents',
      ['agents/index.html', 'agents/agents.js'],
      'The scheduled check compares the page and its script. It does not check the Data Catalog server.',
    ),
    {
      id: 'water-level',
      name: 'Water Level',
      level: 'GA',
      files: ['water-level/index.html'],
      note: 'Water Level retains its protected promotion PRs and requires production approval.',
    },
    directTool(
      'bigboard',
      'Bigboard',
      [
        'bigboard/revision.txt',
        'bigboard/index.html',
        'bigboard/assets/board.js',
        'bigboard/assets/github.js',
        'bigboard/assets/bigboard.css',
      ],
      'The scheduled check compares its revision, page, scripts and stylesheet.',
    ),
    directTool(
      'public-code',
      'Public Code',
      ['public-code/revision.txt'],
      'Its revision file identifies the published source tree. The Tools home page shows the same document.',
    ),
    {
      id: 'portal',
      name: 'Harbor Tools portal',
      hidden: true,
      path: 'harbor-tools.html',
      files: ['harbor-tools.html', 'catalog-pin.json'],
      // Public Code took over the home page. Pages serves the old portal here.
      sources: { 'harbor-tools.html': 'index.html' },
      note: 'Public Code replaced this page as the Tools home page. The old portal stays at its own address.',
    },
  ]
  // The board shows finished public tools first. Every other public repository
  // stays one click away. Add a name here when a repository has a public tool.
  const shown = ['pierkeeper', 'macmillan', 'tools', 'lex', 'data-catalog', 'woodblock']
  const minute = 60_000
  const routes = {
    pierkeeper: [
      'Railway',
      'Dev health',
      'Railway builds each environment from its branch. The Release workflow then checks the application, the database and PostGIS. People promote to staging and production.',
      'Railway build and health check',
      'Promoted by a person',
      'Promoted by a person',
    ],
    macmillan: [
      'GitHub Pages',
      'Alpha build',
      'Alpha builds the digital twin once. Each Pages job checks the published revision. Production also checks the Railway relay when it changes.',
      'Publish the development site',
      'Verify the same build on staging',
      'Verify the site and any relay changes',
    ],
    'design-system': [
      'GitHub Pages',
      'Workshop',
      'Workshop Alpha builds the site and runs browser tests. Each environment has a separate Pages verification step inside the same release job.',
      'Publish and check development',
      'Publish and check staging',
      'Publish and check production',
    ],
    lex: [
      'Railway + Pages',
      'Reader tests',
      'The server workflow tests the reader, database, API and browser journeys. A development push starts three sequential Railway jobs. The Pages reader publishes separately.',
      'Deploy the development server',
      'Deploy after development passes',
      'Deploy the production server',
    ],
    'data-catalog': [
      'Artifacts + Pages',
      'Catalog checks',
      'Catalog checks cover schema, integrity, geospatial data, publication and builds. Development and staging upload preview bundles. The production branch builds the catalog browser for Pages. A PR can target production directly.',
      'Verify and upload a preview',
      'Verify and upload a preview',
      'Build and publish the catalog browser',
    ],
    tools: [
      'GitHub Pages',
      'Tool tests',
      'Alpha tools publish straight to production from a checked pull request. Water Level requires approved promotion through staging.',
      'Test protected tools',
      'Promote by tool and check the URL',
      'Publish selected paths with recovery checks',
    ],
    woodblock: [
      'GitHub Pages',
      'Pull request checks',
      'A checked pull request publishes straight to production. The publish job checks the live site.',
      'Not used',
      'Not used',
      'Publish and check production',
    ],
    '.github': [
      'Shared rules',
      'Procedure checks',
      'This repository holds the shared rules for Town repositories. It has no site or application to publish.',
      'Nothing to publish',
      'Nothing to publish',
      'Nothing to publish',
    ],
  }

  const validSHA = (s) => /^[0-9a-f]{40}$/.test(s)
  const time = () => new Date().toISOString()
  const byNewest = (a, b) => b.created_at.localeCompare(a.created_at)
  const unique = (values) => [...new Set(values.filter(Boolean))]
  function outcome(value) {
    if (['success', 'active'].includes(value)) return 'ok'
    if (['skipped', 'cancelled', 'neutral', 'stale'].includes(value)) return 'skipped'
    if (['failure', 'error', 'timed_out', 'action_required', 'startup_failure'].includes(value))
      return 'failed'
    if (['queued', 'waiting', 'pending', 'in_progress', 'requested'].includes(value)) return 'running'
    return 'unknown'
  }

  class Limit extends Error {
    constructor(retryAt, pool) {
      super('GitHub request limit reached')
      this.retryAt = retryAt
      this.pool = pool
    }
  }

  // A public browser normally has 60 core reads/hour. Search has a separate limit.
  // Requests are sequential inside a page chain, with at most two chains in flight.
  function client(fetcher = fetch, limits = {}) {
    let calls = 0
    function remaining(pool = 'core') {
      const lim = limits[pool]
      return lim && lim.reset > Date.now() ? lim.left : Infinity
    }
    async function read(path) {
      const pool = path.startsWith('search/') ? 'search' : 'core'
      if (remaining(pool) < 1) throw new Limit(limits[pool].reset, pool)
      const controller = new AbortController()
      const cancel = setTimeout(() => controller.abort(), 25000)
      try {
        calls++
        const response = await fetcher('https://api.github.com/' + path, {
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
        })
        const h = response.headers
        const left = h.get('x-ratelimit-remaining')
        const reset = Number(h.get('x-ratelimit-reset')) * 1000 + 2000
        if (left !== null && reset > Date.now()) {
          const prev = limits[pool]
          limits[pool] = {
            reset,
            left: prev?.reset === reset ? Math.min(prev.left, Number(left)) : Number(left),
          }
        }
        if (response.status === 429 || (response.status === 403 && (left === '0' || h.has('retry-after')))) {
          throw new Limit(
            Math.max(
              Date.now() + 60000,
              left === '0' ? reset : 0,
              Date.now() + Number(h.get('retry-after') || 0) * 1000,
            ),
            pool,
          )
        }
        if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status)
        const value = await response.json()
        return { value, next: /rel="next"/.test(h.get('link') || '') }
      } finally {
        clearTimeout(cancel)
      }
    }
    async function get(path) {
      return (await read(path)).value
    }
    async function pages(path, stop) {
      const rows = []
      for (let i = 1; ; i++) {
        const { value, next } = await read(path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + i)
        if (!Array.isArray(value)) throw new Error('Incomplete GitHub response')
        rows.push(...value)
        if (!next || stop?.(value)) return rows
      }
    }
    return {
      get,
      read,
      pages,
      remaining,
      limits,
      get calls() {
        return calls
      },
    }
  }

  function links(name, title, body = '') {
    const refs = {}
    const reference =
      /(?<![\w./#])(?:(?:https?:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+)(?:#|\/issues\/)|#)([1-9]\d*)\b/gi
    for (const [text, heading] of [
      [title, true],
      [body || '', false],
    ]) {
      let previous = 0,
        group = false
      for (const m of text.matchAll(reference)) {
        const before = text.slice(previous, m.index)
        previous = m.index + m[0].length
        const closing = /\b(?:closes?|closed|fix(?:es|ed)?|resolve[sd]?)\s*:?\s*$/i.test(before)
        group =
          closing ||
          /\b(?:refs?|references?|issues?|addresses)\s*:?\s*$/i.test(before) ||
          (group && /^[, &]*(?:and\s*)?$/i.test(before))
        if (m[1] && m[1].toLowerCase() !== org.toLowerCase()) continue
        const id = (m[2] || name).toLowerCase() + '#' + m[3]
        if (closing) refs[id] = 'Closing keyword'
        else if (heading) refs[id] = 'Title reference'
        else if (group && (!refs[id] || refs[id] === 'Mention')) refs[id] = 'Reference'
        else if (!refs[id]) refs[id] = 'Mention'
      }
    }
    return refs
  }

  function issue(item) {
    return {
      title: item.title,
      state: item.state.toUpperCase(),
      at: item.updated_at,
      closed: item.closed_at,
      reason: item.state_reason,
      labels: (item.labels || []).map((l) => l.name),
    }
  }

  function pull(name, p) {
    const merged = !!p.merged_at
    const source = (p.body || '').match(/^Source ([a-f0-9]{40})\b/m)?.[1]
    return {
      title: p.title,
      at: p.updated_at,
      merged: p.merged_at,
      base: p.base.ref,
      branch: p.head.ref,
      state: merged ? 'MERGED' : p.state === 'open' && p.draft ? 'DRAFT' : p.state.toUpperCase(),
      head: p.head.sha,
      sha: merged ? p.merge_commit_sha : p.head.sha,
      issues: links(name, p.title, p.body),
      source,
    }
  }

  function history(graph, sha) {
    const queue = [sha],
      seen = new Set()
    while (queue.length) {
      const next = queue.pop()
      if (next && !seen.has(next)) {
        seen.add(next)
        queue.push(...(graph[next]?.parents || []))
      }
    }
    return seen
  }

  async function loadCommits(api, name, graph, sha, page = 1) {
    if (!validSHA(sha)) return false
    const { value, next } = await api.read(
      `repos/${org}/${name}/commits?sha=${sha}&per_page=100&page=${page}`,
    )
    if (!Array.isArray(value) || (page === 1 && value[0]?.sha !== sha))
      throw new Error('Commit history is incomplete')
    for (const c of value) {
      const msg = c.commit.message
      const refs = links(name, '', msg)
      graph[c.sha] = {
        title: msg.split('\n')[0].slice(0, 220),
        at: c.commit.committer.date,
        parents: c.parents.map((x) => x.sha),
        issues: Object.fromEntries(Object.entries(refs).filter(([, v]) => v !== 'Mention')),
      }
    }
    return next
  }

  async function workUpdates(api, since, progress) {
    // Query the organization as a whole. A growing index is split by time to
    // avoid silently discarding GitHub Search results beyond its 1,000-row cap.
    const rows = new Map()
    const first = since ? Date.parse(since) - 2 * minute : Date.UTC(2008, 0, 1)
    async function windowOfWork(from, to, kind) {
      const iso = (t) => new Date(t).toISOString().slice(0, 19) + 'Z'
      const query = `org:${org} is:public is:${kind} updated:${iso(from)}..${iso(to)}`
      for (let page = 1; ; page++) {
        // A large initial read can take more than one Search rate window.
        // Wait between pages so the next attempt doesn't restart at page one.
        if (api.remaining('search') === 0 && rows.size) {
          progress('Waiting for GitHub Search to resume')
          await new Promise((resolve) =>
            setTimeout(resolve, Math.max(0, api.limits.search.reset - Date.now())),
          )
        }
        const response = await api.get(
          `search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=100&page=${page}`,
        )
        if (response.incomplete_results || !Array.isArray(response.items))
          throw new Error('GitHub search is incomplete')
        for (const item of response.items) {
          const url = new URL(item.repository_url)
          const [, prefix, owner, name] = url.pathname.split('/')
          if (
            url.host !== 'api.github.com' ||
            prefix !== 'repos' ||
            owner.toLowerCase() !== org.toLowerCase()
          )
            continue
          rows.set(name + '#' + item.number, item)
        }
        progress(`Read ${rows.size.toLocaleString()} GitHub records`)
        if (page * 100 >= response.total_count) return
        if (page === 10) {
          // Repeat the last second on the next window to keep timestamp ties.
          const end = Date.parse(response.items.at(-1)?.updated_at)
          if (!(end < to && end >= from)) throw new Error('Too many updates in one second')
          return windowOfWork(from, end, kind)
        }
      }
    }
    // App-backed GitHub connections return HTTP 422 for a mixed-type search.
    // A full read gets all PRs from /pulls, so it only needs the issue search.
    const end = Date.now() + minute
    await windowOfWork(first, end, 'issue')
    if (since) await windowOfWork(first, end, 'pr')
    return rows
  }

  function result(name, run, job) {
    if (!run) return { state: 'unknown' }
    const item = job || run
    return {
      sha: run.head_sha,
      state: outcome(item.conclusion || item.status),
      link: base + name + '/actions/runs/' + run.id + (job ? '/job/' + job.id : ''),
      at: job ? job.completed_at || job.started_at : run.updated_at,
      error: job?.steps?.find((s) => s.conclusion === 'failure')?.name,
    }
  }

  function gateModel(name, heads) {
    const [service, label, summary, ...steps] = routes[name] || [
      'GitHub',
      'Checks',
      'The release workflow has not been mapped. Branch history is shown.',
      ...branches,
    ]
    return {
      service,
      ci: { label, state: 'unknown' },
      summary,
      parts: [],
      events: [{}, {}, {}],
      checks: {},
      evidence: {},
      flow: [],
      gates: heads.map((head, i) => ({ head, gate: steps[i], state: head ? 'branch' : 'unknown' })),
    }
  }

  function record(gates, i, info, kind = 'ok') {
    const g = gates.gates[i],
      s = info.sha
    if (!validSHA(s)) return
    if (info.state === 'ok') {
      g.verified = s
      g.verifiedAt = info.at
      g.verifiedLink = info.link
    }
    Object.assign(g, info)
    if (info.state === 'ok') g.state = kind
    gates.events[i][s] = [g.state, info.at, info.link, info.id]
    if (info.state === 'unknown') g.state = g.head ? 'branch' : 'unknown'
  }

  // Railway marks a deployment inactive when a commit changes only the paths it
  // ignores. Confirm that from the changed files before trusting the older build.
  async function skippedByRailway(api, path, from, to) {
    const { status, files } = await api.get(path + 'compare/' + from + '...' + to)
    if (status !== 'ahead' || !Array.isArray(files) || !files.length || files.length >= 300) return false
    const ignored = (file) => /^(?:docs|\.github)\/|\.md$/.test(file)
    return files.every((f) => ignored(f.filename) && ignored(f.previous_filename || f.filename))
  }

  async function railway(api, path, out, previous) {
    const deployments = await api.get(path + 'deployments?per_page=100')
    for (const [i, suffix] of ['dev', 'staging', 'production'].entries()) {
      const matches = deployments.filter((d) => d.environment === 'pierkeeper / ' + suffix)
      if (!matches.length) continue
      const g = out.gates[i]
      g.env = matches[0].environment
      const last = previous?.gates[i]
      if (last?.verified) {
        g.verified = last.verified
        g.verifiedAt = last.verifiedAt
        g.verifiedLink = last.verifiedLink
      }
      let inactive
      // Several skipped commits can follow the build that still runs.
      for (const d of matches.slice(0, 8)) {
        // A successful historical deployment already proves publication.
        if (previous?.events[i][d.sha]?.[3] === d.id && previous.events[i][d.sha][0] === 'ok') {
          const [, at, link] = previous.events[i][d.sha]
          if (d.sha === g.head && !g.sha) {
            const { note, running } = last?.sha === d.sha ? last : {}
            record(out, i, { sha: d.sha, id: d.id, state: 'ok', at, link, note, running })
          }
          break
        }
        const statuses = await api.get(path + 'deployments/' + d.id + '/statuses?per_page=10')
        const recent = statuses[0]
        if (!recent) continue
        const info = {
          sha: d.sha,
          id: d.id,
          at: recent.created_at,
          state: outcome(recent.state),
          link: base + 'pierkeeper/deployments',
        }
        if (d === matches[0] && d.sha === g.head && recent.state === 'inactive') inactive = info
        if (d.sha === g.head && !g.sha) record(out, i, info)
        if (info.state === 'ok') {
          Object.assign(g, { verified: d.sha, verifiedAt: info.at, verifiedLink: info.link })
          out.events[i][d.sha] = ['ok', info.at, info.link, d.id]
          break
        }
        if (inactive && recent.state === 'inactive') continue
        if (g.verified) break
      }
      const running = g.verified
      if (inactive && running && running !== g.head) {
        if (await skippedByRailway(api, path, running, g.head)) {
          record(out, i, {
            ...inactive,
            state: 'ok',
            running,
            note: `Railway still runs ${running.slice(0, 7)}. Later commits only changed documentation or workflows.`,
          })
        }
      }
    }
  }

  function worst(results) {
    for (const state of ['failed', 'running', 'different', 'skipped', 'unknown', 'ok']) {
      const match = results.find((r) => r?.state === state)
      if (match) return match
    }
    return { state: 'na' }
  }

  function tools(out, runs, pulls, graph, find) {
    const lines = [
      // Keep the evidence for Forecast promotions from before Direct Alpha.
      ['Harbormaster Forecast', 'harbormaster-forecast'],
      ['Water Level', 'water-level'],
    ]
    const proof = new Map()
    for (const run of runs) {
      const match = run.name
        .trim()
        .match(/^(harbormaster-forecast|water-level) to (staging|production) (\d+)$/)
      if (
        !match ||
        run.conclusion !== 'success' ||
        run.file !== 'release.yml' ||
        run.head_branch !== 'production'
      )
        continue
      const [, tool, branch, number] = match
      const p = pulls['tools#' + number]
      if (!p?.merged || !p.source || p.base !== branch || !p.branch.startsWith(`promote/${tool}/${branch}/`))
        continue
      const stage = branches.indexOf(branch)
      const item = [
        'tool',
        run.updated_at,
        result('tools', run).link,
        lines.find((x) => x[1] === tool)[0],
        Number(number),
        p.source,
      ]
      out.events[stage][p.sha] = item
      proof.set(p.sha, { tool, stage, item })
    }
    // A protected promotion validates the source site before it publishes the
    // selected directories. Other files merged on these branches are not proof.
    for (const [sha, { tool, stage, item }] of proof) {
      if (stage !== 2) continue
      const ancestors = history(graph, item[5])
      const prior = [...proof].find(
        ([k, p]) => p.tool === tool && p.stage === 1 && ancestors.has(k) && p.item[1] <= item[1],
      )
      if (prior) {
        out.events[1][sha] = prior[1].item
        out.events[2][prior[0]] ??= item
      }
    }
    for (const [sha, item] of Object.entries(out.events[1])) out.events[0][sha] = [...item, 'source']
    const stages = branches.map((b, i) => {
      const prefix = (i ? 'water-level' : 'both') + ' to ' + b
      const pattern = new RegExp('^' + prefix + (i ? ' [1-9]\\d*' : '') + '$')
      const x = find('release.yml', (r) => pattern.test(r.name.trim()) && r.head_branch === 'production')
      const info = result('tools', x)
      const number = Number(x?.name.trim().slice(prefix.length))
      if (number) {
        info.pr = number
        info.source = pulls['tools#' + number]?.source
      }
      return info
    })
    out.parts.push({ name: 'Water Level', stages })
    for (const [i, g] of out.gates.entries()) {
      const { state } = stages[i]
      Object.assign(g, state === 'ok' ? { state: 'tool' } : stages[i])
    }
    out.evidence['Maintenance review'] = result('tools', find('maintenance.yml'))
  }

  async function pipeline(api, name, heads, runs, pulls, graph, previous, archive, getMarker) {
    const out = gateModel(name, heads)
    const path = `repos/${org}/${name}/`
    const find = (file, match = () => true) => runs.find((x) => x.file === file && match(x))
    const onHead = (file, i) =>
      find(
        file,
        (x) => x.head_sha === heads[i] && x.head_branch === branches[i] && x.event !== 'pull_request',
      )
    const getJobs = async (run) => {
      if (!run) return
      const key = run.id + '-' + run.run_attempt
      if (archive[key] && run.status === 'completed' && archive[key].done) return
      const data = await api.get(path + 'actions/runs/' + run.id + '/jobs?per_page=100')
      archive[key] = {
        done: run.status === 'completed',
        rows: data.jobs.map((j) => ({
          id: j.id,
          name: j.name,
          status: j.status,
          conclusion: j.conclusion,
          started_at: j.started_at,
          completed_at: j.completed_at,
          steps: (j.steps || [])
            .filter(
              (s) =>
                s.conclusion === 'failure' || /pages\.sh (check|guard)|pip install playwright/.test(s.name),
            )
            .map(({ name, conclusion, completed_at }) => ({ name, conclusion, completed_at })),
        })),
      }
    }
    const job = (run, label) =>
      run && archive[run.id + '-' + run.run_attempt]?.rows.find((j) => j.name === label)
    const info = (run, label) =>
      label && !job(run, label) ? { state: 'unknown' } : result(name, run, job(run, label))
    const check = (run, label) => Object.assign(out.ci, info(run, label))
    // Direct Alpha repositories test a pull request, then publish the merge.
    const direct = async (file, publish) => {
      const run = onHead(file, 2)
      await getJobs(run)
      const label = 'Alpha production checks'
      const passed = (r) => job(r, label) && job(r, label).conclusion !== 'skipped'
      let tested = passed(run) ? run : null
      const merged = Object.values(pulls).find((p) => p.merged && heads[2] && p.sha === heads[2])
      for (const r of tested || !merged ? [] : runs) {
        if (r.file !== file || r.head_sha !== merged.head) continue
        await getJobs(r)
        // An automatic release note also has an empty pull request run.
        if (!passed(r)) continue
        tested = r
        break
      }
      if (tested) check(tested, label)
      if (publish && job(run, publish)) record(out, 2, info(run, publish))
    }
    const paths = new Set()
    for (const run of runs) {
      const i = branches.indexOf(run.head_branch)
      if (i < 0 || !run.file.endsWith('.yml') || !validSHA(run.head_sha)) continue
      if (!paths.has(run.file) && /^[\w.-]+\.yml$/.test(run.file)) {
        out.flow.push([run.head_sha, run.file, [run.head_branch], run.file])
        paths.add(run.file)
      }
      if (run.event === 'push' || run.event === 'workflow_dispatch') {
        const checks = (out.checks[run.head_sha] ??= {})
        if (!Object.hasOwn(checks, run.name)) checks[run.name] = result(name, run)
      }
    }
    if (name === 'pierkeeper') {
      await railway(api, path, out, previous)
      // The Release workflow ignores the same paths as Railway. Its check of the
      // build that still runs covers the commits that Railway skipped.
      const { running, head } = out.gates[0]
      const build = running || head
      const released = (x) => x.event === 'push' && x.head_branch === 'development'
      let run = find('release.yml', (x) => released(x) && x.head_sha === build)
      // Railway can rebuild a commit that the Release workflow ignored. The
      // newest check covers it when only ignored files changed since then.
      const last = run || !build ? null : find('release.yml', released)
      if (validSHA(last?.head_sha) && (await skippedByRailway(api, path, last.head_sha, build))) run = last
      await getJobs(run)
      check(run, 'Verify development')
    }
    if (name === 'lex') {
      const run = onHead('ci.yml', 0)
      await getJobs(run)
      check(run, 'reader-and-server-tests')
      branches.forEach((b, i) => {
        const j = job(run, 'deploy-' + b)
        if (j) record(out, i, result(name, run, j))
      })
      // Keep a prior failed or successful release visible after a new push.
      const prior = find(
        'ci.yml',
        (x) =>
          x.head_branch === 'development' &&
          x.event === 'push' &&
          x.status === 'completed' &&
          x.head_sha !== run?.head_sha,
      )
      if (prior && api.remaining() > 16) {
        await getJobs(prior)
        branches.forEach((b, i) => {
          const j = job(prior, 'deploy-' + b)
          if (!j) return
          const p = result(name, prior, j)
          out.events[i][p.sha] = [p.state, p.at, p.link]
          if (p.state === 'ok' && !out.gates[i].verified)
            Object.assign(out.gates[i], { verified: p.sha, verifiedAt: p.at, verifiedLink: p.link })
        })
      }
      await direct('ci.yml', 'deploy-production')
      const reader = onHead('alpha.yml', 2)
      if (reader) out.evidence['Pages reader'] = info(reader)
    }
    if (name === 'macmillan') {
      const run = find('deploy-pages.yml', (x) => x.name === 'Promote Alpha')
      await getJobs(run)
      check(onHead('alpha-build.yml', 0))
      await direct('deploy-pages.yml')
      for (let i = 0; i < 3; i++) {
        const b = branches[i],
          g = out.gates[i]
        const j = job(run, b)
        // workflow_run's head SHA can be the old default branch, not the artifact.
        const url =
          'https://town-of-provincetown.github.io/macmillan/' + (i === 2 ? '' : b + '/') + 'revision.txt'
        const published = await getMarker(url).catch(() => null)
        if (j) {
          const { sha, ...signal } = result(name, run, j)
          Object.assign(g, signal)
          if (g.state === 'ok') g.state = 'job'
        }
        if (validSHA(published)) {
          Object.assign(g, { verified: published, marker: url, verifiedLink: url })
          // The published revision is the proof, even after the run ages out.
          if (published === g.head && ['job', 'branch'].includes(g.state)) {
            record(out, i, {
              state: 'ok',
              sha: published,
              link: url,
              at: j && run.head_sha === published ? j.completed_at : null,
            })
          }
        }
      }
    }
    if (name === 'design-system') {
      const run = onHead('alpha.yml', 0)
      await getJobs(run)
      const release = job(run, 'release')
      if (release) {
        const test = release.steps.find((s) => s.name.includes('pip install playwright'))
        if (test)
          Object.assign(out.ci, result(name, run, release), {
            state: outcome(test.conclusion),
            at: test.completed_at,
          })
        out.evidence['Workshop Alpha'] = result(name, run, release)
        for (const [i, b] of branches.entries()) {
          const verify = release.steps.find((s) => s.name.endsWith('pages.sh check ' + b))
          if (!verify) continue
          const state = outcome(verify.conclusion)
          const failed =
            state === 'skipped' &&
            test?.conclusion === 'success' &&
            release.conclusion === 'failure' &&
            !out.gates.some((g) => g.state === 'failed')
          const x = {
            ...result(name, run, release),
            state: failed ? 'failed' : state,
            at: verify.completed_at,
          }
          if (x.state !== 'failed') delete x.error
          record(out, i, x)
        }
      }
      await direct('alpha.yml', 'publish')
    }
    if (name === 'woodblock') {
      await direct('alpha.yml', 'publish')
      for (const g of out.gates.slice(0, 2)) g.state = 'na'
    }
    if (name === '.github') {
      check(onHead('procedure.yml', 2))
      for (const g of out.gates) g.state = 'na'
    }
    if (name === 'data-catalog') {
      check(onHead('catalog-check.yml', 2))
      // The production workflow can fail at build time, before the Pages
      // deployment exists. Keep those attempts attached to their own SHAs.
      const attempts = new Set()
      for (const run of runs) {
        if (
          run.file !== 'catalog-pages.yml' ||
          run.head_branch !== 'production' ||
          !['workflow_dispatch', 'push'].includes(run.event) ||
          attempts.has(run.head_sha)
        )
          continue
        attempts.add(run.head_sha)
        const info = result(name, run)
        if (info.state === 'failed') out.events[2][info.sha] = [info.state, info.at, info.link]
      }
      for (let i = 0; i < 2; i++) {
        const run = find(
          'catalog-check.yml',
          (x) => x.event === 'push' && x.head_sha === heads[i] && x.head_branch === branches[i],
        )
        await getJobs(run)
        if (job(run, 'preview')) record(out, i, info(run, 'preview'), 'artifact')
      }
      const pages = onHead('catalog-pages.yml', 2)
      if (pages) {
        if (pages.conclusion === 'failure') await getJobs(pages)
        const latest = job(pages, 'build-and-deploy') ? info(pages, 'build-and-deploy') : info(pages)
        // Newer multi-job publications must complete the publish job.
        if (!job(pages, 'build-and-deploy') && latest.state === 'ok') {
          await getJobs(pages)
          const publish = job(pages, 'publish') || job(pages, 'build-and-deploy')
          if (!publish || publish.conclusion !== 'success') latest.state = 'job'
        }
        record(out, 2, latest)
        out.evidence['Catalog Pages'] = latest
        if (latest.state !== 'ok') {
          const prior = find(
            'catalog-pages.yml',
            (r) => r.head_branch === 'production' && r.conclusion === 'success',
          )
          if (prior) {
            await getJobs(prior)
            const published = job(prior, 'publish') || job(prior, 'build-and-deploy')
            if (published?.conclusion === 'success') {
              const proof = result(name, prior, published)
              Object.assign(out.gates[2], {
                verified: proof.sha,
                verifiedAt: proof.at,
                verifiedLink: proof.link,
              })
              if (proof.sha !== latest.sha) out.events[2][proof.sha] = ['ok', proof.at, proof.link]
            }
          }
        }
      }
    }
    if (name === 'tools') {
      // A later Alpha-only change does not run the protected tools' tests.
      check(find('checked-dev.yml', (r) => r.head_branch === 'development' && r.event === 'push'))
      tools(out, runs, pulls, graph, find)
      // Only the production push publishes. Branch checks also use pages.yml
      // and may be newer than the actual release. Every change to an Alpha tool
      // starts this workflow, so the newest run still describes them after a
      // Water Level promotion or a maintenance change moves the branch.
      const released = history(graph, heads[2])
      const direct = find(
        'pages.yml',
        (r) =>
          r.name === 'Direct Alpha' &&
          r.event === 'push' &&
          r.head_branch === 'production' &&
          validSHA(r.head_sha) &&
          released.has(r.head_sha),
      )
      if (direct) {
        await getJobs(direct)
        const check = info(direct, 'Alpha production checks')
        const publish = info(direct, 'publish')
        const state = worst([check, publish, info(direct)]).state
        out.direct = { sha: direct.head_sha, check, publish: { ...publish, state } }
        out.evidence['Alpha production checks'] = check
        out.evidence['Direct Alpha publish'] = out.direct.publish
        if (state === 'ok') {
          out.events[2][direct.head_sha] = [
            'tool', publish.at, publish.link, 'Direct Alpha', null, direct.head_sha, 'direct',
          ]
        }
      }
    }
    for (const [i, g] of out.gates.entries()) {
      if (g.state !== 'ok' && !g.verified && previous?.gates[i]?.verified) {
        const { verified, verifiedLink, verifiedAt } = previous.gates[i]
        Object.assign(g, { verified, verifiedLink, verifiedAt })
      }
      // A later run on the same commit does not undo the release unless it fails.
      if (['job', 'running'].includes(g.state) && g.verified && g.verified === g.head)
        record(out, i, { sha: g.head, state: 'ok', at: g.verifiedAt, link: g.verifiedLink })
      // Keep recent exact events available after the branch advances.
      const events = Object.entries(previous?.events[i] || {}).filter(
        ([sha, x]) =>
          !(x[6] === 'direct' && sha === out.direct?.sha) &&
          ['ok', 'failed', 'skipped', 'artifact', 'tool'].includes(x[0]),
      )
      out.events[i] = { ...Object.fromEntries(events.slice(-120)), ...out.events[i] }
      // A quiet branch keeps its proof after the run leaves the recent list.
      const proof = out.events[i][g.head]
      if (g.state === 'branch' && !out.parts.length && ['ok', 'artifact'].includes(proof?.[0])) {
        const [kind, at, link, id] = proof
        const { note, running } = previous?.gates[i]?.sha === g.head ? previous.gates[i] : {}
        record(out, i, { sha: g.head, state: 'ok', at, link, id, note, running }, kind)
      }
    }
    return out
  }

  function locator(info, graph) {
    const trees = info.gates.map((g) => history(graph, g.head))
    const verified = info.gates.map((g) => history(graph, g.verified))
    return (sha) =>
      info.gates
        .map((g, i) => {
          if (!sha || g.state === 'na') return '-'
          const event = info.events[i][sha]
          const code = { ok: 'D', tool: 'T', artifact: 'A', failed: 'F', skipped: 'S', running: 'R' }[
            event?.[0]
          ]
          if (code && (g.verified === sha || ['D', 'T', 'A'].includes(code))) return code
          if (verified[i].has(sha)) return g.env?.startsWith('catalog-') && i < 2 ? 'P' : 'I'
          if (code) return code
          return trees[i].has(sha) ? 'B' : '-'
        })
        .join('')
  }

  // Apply recent signed deliveries to an in-memory view. The next GitHub read
  // reconciles it. Never persist tentative events as a successful API response.
  function overlay(cache, events) {
    const view = { ...cache, repos: { ...cache.repos } }
    for (const e of [...events].reverse()) {
      if (!Object.hasOwn(cache.repos, e.repo)) continue
      const checked = e.type === 'issues' ? cache.started : cache.repos[e.repo].checked
      if (Date.parse(e.at) <= Date.parse(checked)) continue
      if (view.repos[e.repo] === cache.repos[e.repo])
        view.repos[e.repo] = structuredClone(cache.repos[e.repo])
      const r = view.repos[e.repo],
        pipe = r.pipeline
      const key = e.repo + '#' + e.number
      if ((e.type === 'issues' || e.type === 'pull_request') && Number.isSafeInteger(e.number)) {
        const isPR = e.type === 'pull_request'
        const items = isPR ? r.pulls : r.issues
        const last = items[key]
        if (last && Date.parse(last.at) > Date.parse(e.updated)) continue
        if (e.action === 'deleted' || e.action === 'transferred') {
          delete items[key]
          continue
        }
        const item = {
          labels: [],
          ...last,
          at: e.updated || e.at,
          title: e.title,
          state: e.state.toUpperCase(),
        }
        if (isPR) {
          item.base = e.branch
          item.branch = last?.branch || 'Pull request'
          item.sha = e.sha || last?.sha
          item.issues = { ...last?.issues, ...links(e.repo, e.title) }
          if (e.state === 'merged') item.merged = last?.merged || item.at
          else item.head = item.sha
        }
        items[key] = item
      }
      if (!validSHA(e.sha)) continue
      if (e.type === 'push' && branches.includes(e.branch)) {
        const i = branches.indexOf(e.branch),
          gate = pipe.gates[i]
        if (gate.head !== e.sha) {
          gate.head = e.sha
          if (!pipe.parts.length) {
            gate.state = 'branch'
            for (const field of ['sha', 'at', 'link', 'error']) delete gate[field]
          }
          r.graph[e.sha] ??= {
            title: e.title || 'New commit',
            at: e.at,
            parents: [],
            issues: links(e.repo, '', e.title),
          }
        }
      }
      if (e.type === 'deployment_status' && e.repo === 'pierkeeper') {
        const i = ['pierkeeper / dev', 'pierkeeper / staging', 'pierkeeper / production'].indexOf(e.title)
        if (
          i >= 0 &&
          pipe.gates[i].head === e.sha &&
          outcome(e.action) !== 'unknown' &&
          !(Date.parse(pipe.gates[i].at) > Date.parse(e.updated))
        ) {
          record(pipe, i, {
            sha: e.sha,
            state: outcome(e.action),
            at: e.updated || e.at,
            id: e.deployment,
            link: base + e.repo + '/deployments',
          })
        }
      }
      if (e.run && e.title) {
        const checks = (pipe.checks[e.sha] ??= {})
        const link = base + e.repo + '/actions/runs/' + e.run + (e.job ? '/job/' + e.job : '')
        if (e.title !== '__proto__')
          checks[e.title] = { state: outcome(e.action), at: e.at, link, sha: e.sha }
      }
    }
    return view
  }

  // Count only explicit project names, labels and branch paths. Do not
  // assign unscoped repository work to every project or score it as a failure.
  function projectWork(project, current) {
    const { id } = project
    const name = id === 'portal' ? project.name.toLowerCase() : id.replaceAll('-', ' ')
    const normalize = (s = '') => s.toLowerCase().replaceAll('-', ' ')
    const matches = (item) => {
      if (!['OPEN', 'DRAFT'].includes(item.state)) return false
      const title = normalize(item.title).replace(/^\[([^\]]+)\]/, '$1:')
      return (
        title === name ||
        title.startsWith(name + ':') ||
        item.labels?.some((l) => normalize(l) === name) ||
        item.branch?.split('/').includes(id)
      )
    }
    return [current.issues, current.pulls].map((items) => Object.keys(items).filter((k) => matches(items[k])))
  }

  // Combine each tool's release run with the scheduled file comparison.
  function toolModel(out, current, sharedAt) {
    out.summary = routes.tools[2]
    const lineage = out.gates.map(({ head }) => history(current.graph, head))
    // A signed push has no known parents yet. Wait for the next read before
    // applying an earlier release to it.
    const direct = lineage[2].has(out.direct?.sha) ? out.direct : null
    const builds = { direct: direct?.check || { state: 'unknown' }, protected: out.ci }
    const water = out.parts.find((p) => p.name === 'Water Level')
    out.parts = [
      ...(water ? [water] : []),
      {
        name: 'Alpha tools',
        stages: [{ state: 'na' }, { state: 'na' }, direct?.publish || { state: 'unknown' }],
      },
    ]
    out.projects = projects.map((project) => {
      const group = project.direct ? out.parts.at(-1) : water
      const check = !project.level
        ? { state: 'na' }
        : project.direct
          ? builds.direct
          : group
            ? builds.protected
            : { state: 'unknown' }
      const stages = out.gates.map(({ head }, i) => {
        if (project.direct && i !== 2) return { state: 'na', head }
        const run = project.level ? { ...(group?.stages[i] || { state: 'unknown' }) } : null
        if (run?.state === 'ok' && !project.direct) {
          const pull = current.pulls['tools#' + run.pr]
          const proof = out.events[i][pull?.sha]
          // A promotion needs its merged PR. The development site has no PR, so
          // its release must follow the newest checked change on that branch.
          const matched = i
            ? pull?.merged &&
              lineage[i].has(pull.sha) &&
              proof?.[3] === project.name &&
              proof[4] === run.pr &&
              proof[2] === run.link
            : lineage[0].has(check.sha) && Date.parse(run.at) >= Date.parse(check.at)
          if (!matched) {
            run.state = 'unknown'
            run.reason = i ? 'No matching merged promotion PR' : 'No release run for the newest change'
          }
        }
        const sample = current.pages?.[i]
        // An earlier comparison cannot certify a newer branch or release.
        const page =
          sample?.head === head && !(Date.parse(run?.at) > Date.parse(sharedAt))
            ? sample?.checks[project.id]
            : null
        // The release job checks the live files itself, so its result stands
        // until the next scheduled comparison. The portal has no such job.
        let { state } = worst([run, page || (run ? null : { state: 'unknown' })])
        if (page?.state === 'na') state = 'na'
        return { state, run, page, head }
      })
      const work = projectWork(project, current)
      return { ...project, work, check, stages, state: worst([check, ...stages]).state }
    })
    out.pagesAt = current.pages && sharedAt
    out.evidence['Alpha production checks'] = builds.direct
    out.evidence['Direct Alpha publish'] = direct?.publish || { state: 'unknown' }
    out.evidence['Protected development tests'] = builds.protected
    out.ci = { state: worst(Object.values(builds)).state, label: 'Shared checks' }
    out.gates = out.gates.map(({ head, gate }, i) => {
      const results = out.projects
        .filter((p) => !p.hidden)
        .map((p) => p.stages[i])
        .filter((s) => s.state !== 'na')
      const { state } = worst(results)
      return {
        head,
        gate,
        state: state === 'ok' ? 'tool' : state,
        passed: results.filter((s) => s.state === 'ok').length,
        total: results.length,
      }
    })
  }

  function model(cache) {
    const data = { started: cache.started, at: cache.at, repos: {}, issues: {}, pulls: {}, commits: {} }
    for (const [name, repo] of Object.entries(cache.repos)) {
      Object.assign(data.issues, repo.issues)
      Object.assign(data.pulls, structuredClone(repo.pulls))
      data.repos[name] = structuredClone(repo.pipeline)
    }
    const keep = (refs) =>
      Object.fromEntries(Object.entries(refs || {}).filter(([k]) => Object.hasOwn(data.issues, k)))
    for (const [name, current] of Object.entries(cache.repos)) {
      const out = data.repos[name]
      if (name === 'tools') toolModel(out, current, cache.sharedAt)
      const locate = locator(out, current.graph)
      out.counts = [Object.keys(current.issues).length, Object.keys(current.pulls).length]
      out.open = [current.issues, current.pulls].map(
        (dict) => Object.values(dict).filter((x) => x.state === 'OPEN' || x.state === 'DRAFT').length,
      )
      out.default = current.default
      out.checked = current.checked
      out.partial = current.partial
      for (const k of Object.keys(current.pulls)) {
        const p = data.pulls[k]
        p.flags = locate(p.sha)
        p.issues = keep(p.issues)
        p.check = current.prChecks?.[p.head]
      }
      for (const [sha, c] of Object.entries(current.graph)) {
        data.commits[name + '#' + sha] = {
          title: c.title,
          at: c.at,
          issues: keep(c.issues),
          flags: locate(sha),
        }
      }
    }
    return data
  }

  function simplifyRun(x) {
    const {
      id,
      name,
      path,
      status,
      conclusion,
      created_at,
      updated_at,
      head_branch,
      head_sha,
      event,
      run_attempt,
    } = x
    return {
      id,
      name,
      file: (path || '').split('@')[0].split('/').at(-1),
      status,
      conclusion,
      created_at,
      updated_at,
      head_branch,
      head_sha,
      event,
      run_attempt,
    }
  }

  async function readMarker(url) {
    const res = await fetch(url, {
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(10000),
    })
    return res.ok ? (await res.text()).trim() : null
  }

  // Busy workflows must not push the last release of a quiet tool out of view.
  function keepRuns(rows) {
    const counts = {}
    return rows.sort(byNewest).filter((r) => (counts[r.file] = (counts[r.file] || 0) + 1) <= 40)
  }

  async function recentRuns(api, path, name, heads, repo, scheduled) {
    // Scheduled syncs can fill the entire recent-runs page on a quiet tools
    // repository. Read the release workflows directly and retain them for tabs.
    if (name === 'tools' && scheduled) {
      const releases = []
      for (const file of ['pages.yml', 'checked-dev.yml', 'release.yml', 'maintenance.yml']) {
        const page = await api.get(path + 'actions/workflows/' + file + '/runs?per_page=40')
        releases.push(...page.workflow_runs.map(simplifyRun))
      }
      repo.releaseRuns = keepRuns(releases)
      return repo.releaseRuns
    }
    const list = await api.get(path + 'actions/runs?per_page=40')
    const runs = list.workflow_runs.map(simplifyRun)
    if (name === 'tools') {
      const merged = new Map((repo.releaseRuns || []).map((r) => [r.id, r]))
      for (const run of runs) if (run.file !== 'bigboard-sync.yml') merged.set(run.id, run)
      repo.releaseRuns = keepRuns([...merged.values()])
      return repo.releaseRuns
    }
    // Production can see dozens of catalog checks between preview builds.
    // Look up missing branch tips directly instead of dropping their evidence.
    if (name === 'data-catalog') {
      const matches = (r, i) =>
        r.file === 'catalog-check.yml' &&
        r.head_branch === branches[i] &&
        r.head_sha === heads[i] &&
        r.event === 'push'
      for (let i = 0; i < 2; i++) {
        if (!heads[i] || runs.some((r) => matches(r, i))) continue
        const last = repo.previews?.find((r) => matches(r, i) && r.conclusion === 'success')
        if (last) {
          runs.push(last)
          continue
        }
        const result = await api.get(
          path + `actions/runs?event=push&branch=${branches[i]}&head_sha=${heads[i]}&per_page=10`,
        )
        runs.push(...result.workflow_runs.map(simplifyRun).filter((r) => matches(r, i)))
      }
      repo.previews = runs.filter((r) => matches(r, 0) || matches(r, 1))
    }
    return runs.sort(byNewest)
  }

  async function refreshRepo(api, name, repo, changedPR, getMarker, full = false, scheduled = false) {
    const path = `repos/${org}/${name}/`
    if (scheduled) {
      // The repository feed bypasses Search indexing lag and the Search cap.
      // The issues endpoint includes PRs, which are reconciled separately below.
      const items = await api.pages(path + 'issues?state=all&sort=created&direction=asc')
      repo.issues = {}
      for (const item of items) if (!item.pull_request) repo.issues[name + '#' + item.number] = issue(item)
    }
    if (full || changedPR || !repo.pullsAt) {
      const rows = await api.pages(
        path + 'pulls?state=all&sort=updated&direction=desc',
        (rows) =>
          !full &&
          repo.pullsAt &&
          rows.some((p) => Date.parse(p.updated_at) < Date.parse(repo.pullsAt) - 2 * minute),
      )
      if (full) repo.pulls = {}
      for (const p of rows) repo.pulls[name + '#' + p.number] = pull(name, p)
      repo.pullsAt = time()
    }
    const refs = await api.pages(path + 'branches')
    const heads = branches.map((b) => refs.find((x) => x.name === b)?.commit.sha || null)
    const runs = await recentRuns(api, path, name, heads, repo, scheduled)
    repo.prChecks = {}
    for (const run of runs) {
      if (run.event === 'pull_request') {
        const state = outcome(run.conclusion || run.status)
        const check = { ok: 'SUCCESS', failed: 'FAILURE', running: 'PENDING' }[state]
        if (check) repo.prChecks[run.head_sha] ??= check
      }
    }
    repo.archive = Object.fromEntries(
      Object.entries(repo.archive).filter(([key]) => runs.some((r) => r.id + '-' + r.run_attempt === key)),
    )
    for (const s of unique(heads)) {
      if (!repo.graph[s]) await loadCommits(api, name, repo.graph, s)
    }
    const out = await pipeline(
      api,
      name,
      heads,
      runs,
      repo.pulls,
      repo.graph,
      repo.pipeline,
      repo.archive,
      getMarker,
    )
    if (name === 'data-catalog') {
      out.gates[0].env = 'catalog-development'
      out.gates[1].env = 'catalog-staging'
    }
    repo.pipeline = out
    repo.checked = time()
    repo.active = [out.ci, ...out.gates, ...Object.values(out.evidence)].some((x) => x.state === 'running')
    repo.partial = Object.values(repo.graph).some((x) => x.parents.some((p) => !repo.graph[p]))
  }

  // Backfill older commits gradually, reserving core API calls for current work.
  async function backfill(api, cache, count = 2) {
    for (const [name, r] of Object.entries(cache.repos)) {
      if (!r.partial) continue
      while (count > 0 && api.remaining() > 32) {
        const missing = Object.values(r.graph)
          .flatMap((v) => v.parents)
          .find((s) => !r.graph[s])
        if (!missing) break
        await loadCommits(api, name, r.graph, missing)
        count--
      }
      r.partial = Object.values(r.graph).some((x) => x.parents.some((p) => !r.graph[p]))
    }
  }

  async function sync(
    api,
    previous,
    { progress = () => {}, preview, force = false, getMarker = readMarker, scheduled = false } = {},
  ) {
    const cache = previous ? structuredClone(previous) : { version: 1, repos: {} }
    const start = time()
    const due = (at, minutes) => !at || Date.parse(start) - Date.parse(at) >= minutes * minute
    const full = scheduled || due(cache.fullAt, 24 * 60)
    const changes = scheduled ? new Map() : await workUpdates(api, full ? null : cache.started, progress)
    // Keep Search polling even when core API requests have been exhausted.
    // A repository refresh is atomic. Retry unfinished repositories on reset.
    delete cache.limitedUntil
    const defer = (e) => {
      if (scheduled || !(e instanceof Limit) || e.pool !== 'core' || !Object.keys(cache.repos).length) throw e
      cache.limitedUntil = e.retryAt
    }
    for (const r of Object.values(cache.repos)) {
      if (full) {
        r.issues = {}
        r.reloadPulls = true
      }
    }
    const checkInventory =
      full || force || due(cache.listAt, 6) || [...changes.keys()].some((k) => !cache.repos[k.split('#')[0]])
    if (checkInventory)
      try {
        progress('Checking repositories')
        const inventory = await api.pages(`orgs/${org}/repos?type=public`)
        const names = inventory.filter((r) => !r.private && r.owner.login.toLowerCase() === org.toLowerCase())
        if (!names.length) throw new Error('No public repositories returned')
        for (const k of Object.keys(cache.repos)) {
          if (!names.some((r) => r.name === k)) delete cache.repos[k]
        }
        for (const item of names) {
          const name = item.name
          if (!/^[\w.-]+$/.test(name) || name in Object.prototype) continue
          const repo = (cache.repos[name] ??= {
            issues: {},
            pulls: {},
            archive: {},
            graph: {},
            reloadPulls: true,
            pipeline: gateModel(name, [null, null, null]),
          })
          if (!repo.checked || repo.pushed !== item.pushed_at) repo.dirty = true
          repo.pushed = item.pushed_at
          repo.default = item.default_branch
        }
        cache.listAt = start
      } catch (e) {
        defer(e)
      }
    let missingRepo = false
    for (const [k, item] of changes) {
      const name = k.split('#')[0],
        repo = cache.repos[name]
      if (!Object.hasOwn(cache.repos, name)) {
        missingRepo = true
        continue
      }
      if (!item.pull_request) repo.issues[k] = issue(item)
      else if (repo.pulls[k]?.at !== item.updated_at) repo.refreshPulls = true
    }
    // Rotate through quiet repositories to catch reruns without a new push.
    const work = Object.entries(cache.repos).sort(([, a], [, b]) =>
      (a.checked || '').localeCompare(b.checked || ''),
    )
    let quiet = 0
    const selected = work.filter(
      ([, r]) =>
        full ||
        force ||
        r.dirty ||
        r.refreshPulls ||
        r.reloadPulls ||
        r.active ||
        (api.remaining() > 20 && due(r.checked, 20) && quiet++ < 1),
    )
    // Let the first visitor search issues while the release evidence loads.
    // Only completed refreshes go into persistent browser storage.
    const previewFirstLoad = () => {
      if (!previous && preview) preview({ ...cache, at: start })
    }
    previewFirstLoad()
    async function worker() {
      while (selected.length && !cache.limitedUntil) {
        const [name, r] = selected.shift()
        progress('Reading ' + name)
        const copy = structuredClone(r)
        try {
          await refreshRepo(api, name, copy, force || r.refreshPulls, getMarker, r.reloadPulls, scheduled)
          delete copy.dirty
          delete copy.refreshPulls
          delete copy.reloadPulls
          cache.repos[name] = copy
          previewFirstLoad()
        } catch (e) {
          defer(e)
        }
      }
    }
    const workers = await Promise.allSettled([worker(), worker()])
    const failed = workers.find((x) => x.status === 'rejected')
    if (failed) throw failed.reason
    if (!cache.limitedUntil) await backfill(api, cache, scheduled ? 30 : 2).catch(defer)
    if (full) cache.fullAt = start
    // An unknown repository requires an inventory retry before advancing.
    if (!missingRepo || !cache.limitedUntil) cache.started = start
    cache.at = time()
    if (scheduled) cache.sharedAt = cache.at
    return cache
  }
  // A partial browser refresh must never become the shared snapshot.
  function isSnapshot(data) {
    const at = Date.parse(data?.at),
      started = Date.parse(data?.started)
    if (
      data?.version !== 1 ||
      data.sharedAt !== data.at ||
      data.limitedUntil ||
      !(started <= at && at <= Date.now() + minute) ||
      !data.repos?.tools
    )
      return false
    return Object.entries(data.repos).every(
      ([name, r]) =>
        /^[\w.-]+$/.test(name) &&
        !(name in Object.prototype) &&
        Date.parse(r?.checked) >= started &&
        Date.parse(r.checked) <= at &&
        r.issues &&
        r.pulls &&
        r.graph &&
        r.archive &&
        r.pipeline?.ci &&
        r.pipeline.gates?.length === 3 &&
        r.pipeline.events?.length === 3,
    )
  }
  return {
    projects,
    shown,
    siteURL,
    worst,
    isSnapshot,
    overlay,
    client,
    sync,
    model,
    history,
    links,
    pull,
    locator,
    gateModel,
    record,
    tools,
    Limit,
    minute,
    outcome,
    pipeline,
  }
})()
if (typeof module !== 'undefined') module.exports = Bigboard
