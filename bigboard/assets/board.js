'use strict'
let D = { repos: {}, issues: {}, pulls: {}, commits: {} }
const $ = (id) => document.getElementById(id)
const GH = 'https://github.com/Town-of-Provincetown/'
const envs = ['Development', 'Staging', 'Production'],
  short = ['Dev', 'Staging', 'Prod']
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const git = (name, path = '') => GH + encodeURIComponent(name) + path
const ext = (url, label) =>
  /^https:\/\/(?:github\.com|api\.github\.com|town-of-provincetown\.github\.io)\//.test(url)
    ? '<a href="' +
      esc(url) +
      '" target="_blank" rel="noopener noreferrer">' +
      esc(label) +
      ' ' +
      icon('out') +
      '</a>'
    : esc(label)
const fmt = (t, opt) =>
  t ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', ...opt }).format(new Date(t)) : ''
const day = (t) => fmt(t, { month: 'short', day: 'numeric', year: 'numeric' })
const clock = (t) => fmt(t, { hour: 'numeric', minute: '2-digit', hour12: true })
const stamp = (t) => (t ? day(t) + ' · ' + clock(t) + ' ET' : '')
const sha = (s) => (s ? s.slice(0, 7) : '—'),
  num = (k) => k?.split('#')[1],
  repo = (k) => k?.split('#')[0]
const changeURL = (k) =>
  git(repo(k), D.issues[k] ? '/issues/' + num(k) : D.pulls[k] ? '/pull/' + num(k) : '/commit/' + num(k))
const shaLink = (r, s) => (s ? ext(git(r, '/commit/' + s), sha(s)) : '—')
const paths = {
  check: 'm5 12 4.5 4.5L19 7',
  cross: 'm6 6 12 12M18 6 6 18',
  skip: 'M6 12h12',
  unknown: 'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 4h.01',
  cube: 'm3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M8 4l9 5',
  issue: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  pr: 'M6 8v8m0 0a2.5 2.5 0 1 1-.01 0M6 3a2.5 2.5 0 1 1-.01 0M18 16a2.5 2.5 0 1 1-.01 0M18 16V9q0-4-4-4h-2m3-3-3 3 3 3',
  commit: 'M2 12h5m10 0h5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  branch: 'M6 3v13m0 0a2.5 2.5 0 1 1-.01 0M18 3a2.5 2.5 0 1 1-.01 0M18 8q0 6-6 6t-6 4',
  out: 'M6 18 18 6M7 6h11v11',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  down: 'm6 9 6 6 6-6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  alert: 'M12 3 2 21h20ZM12 9v5m0 3v.1',
  back: 'M20 12H4m6-6-6 6 6 6',
  pierkeeper: 'M12 8a3 3 0 1 1 .01 0M12 8v13m-5-9h10M3 14q1 7 9 7t9-7m-18 0 4 2m14-2-4 2',
  macmillan: 'M2 16 12 21l10-5M2 12l10 5 10-5M2 8l10-5 10 5-10 5z',
  tools: 'M20 7a6 6 0 0 1-7.5 7.5l-5 5a2.5 2.5 0 0 1-3.5-3.5l5-5A6 6 0 0 1 16.5 3L13 6.5l3.5 3.5z',
  'design-system': 'M3 3h7v7H3zM14 6.5a3.5 3.5 0 1 1 7 0 3.5 3.5 0 1 1-7 0M6.5 13 11 21H2zM14 14h7v7h-7z',
  lex: 'M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  'data-catalog': 'M20 6a8 3 0 1 1-16 0 8 3 0 1 1 16 0M4 6v12a8 3 0 0 0 16 0V6m0 6a8 3 0 0 1-16 0',
}
function icon(k) {
  return (
    '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="' +
    (paths[k] || paths.branch) +
    '"/></svg>'
  )
}
function mark(r) {
  return '<span class="mark">' + icon(r) + '</span>'
}
const states = {
  ok: ['Verified', 'check'],
  artifact: ['Preview', 'cube'],
  tool: ['By tool', 'check'],
  failed: ['Failed', 'cross'],
  skipped: ['Skipped', 'skip'],
  running: ['Running', 'clock'],
  unknown: ['No record', 'unknown'],
  different: ['Differs', 'alert'],
  na: ['N/A', 'skip'],
  branch: ['Branch only', 'branch'],
  job: ['Job passed', 'check'],
  D: ['Deployed', 'check'],
  A: ['Preview', 'cube'],
  I: ['Included', 'check'],
  P: ['In preview', 'cube'],
  T: ['By tool', 'check'],
  S: ['Skipped', 'skip'],
  B: ['Branch only', 'branch'],
  R: ['Running', 'clock'],
  F: ['Failed', 'cross'],
  empty: ['No record', 'skip'],
}
const label = (s) => states[s]?.[0] || 'No record'
const node = (s) => '<span aria-hidden="true" class="node">' + icon(states[s]?.[1] || 'skip') + '</span>'
const tag = (s, txt, ic) => '<span class="tag ' + s + '">' + (ic ? icon(ic) : '') + esc(txt) + '</span>'
const mini = (s) =>
  s === '-'
    ? '<span class="nodata" aria-label="No matching record">—</span>'
    : '<span class="mini ' + s + '">' + node(s) + label(s) + '</span>'
const tone = (s) =>
  ({
    OPEN: 'ok',
    MERGED: 'artifact',
    CLOSED: 'unknown',
    DRAFT: 'branch',
    SUCCESS: 'ok',
    FAILURE: 'failed',
    PENDING: 'running',
    ERROR: 'failed',
  })[s] || 'unknown'
const cap = (s) => s.charAt(0) + s.slice(1).toLowerCase()
const action = (k, t) => '<button data-work="' + esc(k) + '" class="textbtn">' + esc(t) + '</button>'
let showAll = false
let repos = [],
  others = 0,
  problems = [],
  issueLinks = {},
  mentions = {},
  shaToPR = {},
  index = [],
  byKey = {}
const projectLabel = (state) => (state === 'unknown' ? 'Unverified' : label(state))
const health = (state) => (state === 'ok' ? 'Healthy' : projectLabel(state))
const projectSteps = ['Checks', ...envs]
function workCount([issues, prs]) {
  return [issues.length, prs.length]
    .map((n, i) => (n ? n + ' ' + (i ? 'PR' : 'issue') + (n === 1 ? '' : 's') : ''))
    .filter(Boolean)
    .join(' · ')
}
function projectRows(projects) {
  const rows = projects.filter((p) => showAll || !p.hidden).map((p) => {
    const steps = [p.check, ...p.stages]
    const count = workCount(p.work)
    const captions = steps.map(({ state }, i) => (!i && state === 'ok' ? 'Passed' : projectLabel(state)))
    const results = steps.map(({ state }, i) => {
      const text = captions[i]
      return `<span class="mini ${state}"><span class="mobile">${['Check', ...short][i]}</span>${node(state)}<span class="step-label">${text}</span></span>`
    })
    const description = captions.map((text, i) => projectSteps[i] + ' ' + text).join(', ')
    const heading = [p.name, p.level || 'Pages', count, health(p.state)].filter(Boolean).join(', ')
    return `<button class="gridline project" data-project="${p.id}" aria-label="${esc(heading + '. ' + description)}">
      <span class="project-info"><span class="project-name">${esc(p.name)} <small>${p.level || 'Pages'}</small>
        ${count ? `<small class="work-count">${count}</small>` : ''}</span>
      ${tag(p.state, health(p.state))}</span>
      ${results.join('')}<span class="arr">${icon('right')}</span></button>`
  })
  return `<div id="tool-projects" ${$('tool-projects')?.hidden === false ? '' : 'hidden'}>${rows.join('')}</div>`
}

function repoName(r, x) {
  const name = `<button data-repo="${esc(r)}" class="rname">${mark(r)}<span><b>${esc(r)}</b><small>${esc(x.service)}</small></span></button>`
  if (!x.projects) return name
  const visible = x.projects.filter((p) => showAll || !p.hidden)
  const count = visible.length
  const passed = visible.filter((p) => p.state === 'ok').length
  return `<div class="tools-name">${name}
    <button id="project-toggle" aria-controls="tool-projects" aria-expanded="${$('tool-projects')?.hidden === false}"
      aria-label="${count} projects, ${passed} healthy" title="${passed} of ${count} healthy">${count} projects ${icon('down')}</button></div>`
}

function filterPipelines(view) {
  const attention = view === 'attention'
  $('views').hidden = false
  $('views').querySelectorAll('button').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.view === view))
  })
  let visible = 0
  for (const row of $('pipelines').querySelectorAll('.repo')) {
    row.hidden = attention && !row.hasAttribute('data-attention')
    if (!row.hidden) visible++
  }
  $('repo-count').textContent = attention ? visible + ' of ' + repos.length : repos.length
  $('no-problems').hidden = !attention || visible > 0
}

function overview() {
  const order = (r) => Bigboard.shown.indexOf(r) + 1 || 99
  const every = Object.keys(D.repos).sort((a, b) => order(a) - order(b))
  repos = every.filter((r) => showAll || Bigboard.shown.includes(r))
  others = every.length - every.filter((r) => Bigboard.shown.includes(r)).length
  // A failure in a repository that is not on screen still counts.
  problems = every.flatMap((r) =>
    [D.repos[r].ci, ...D.repos[r].gates].filter((g) => g.state === 'failed').map((x) => [r, x]),
  )

  $('asof').textContent = 'Checked ' + stamp(D.at)
  $('legend').innerHTML = [
    ['ok', 'Passed'],
    ['artifact', 'Preview artifact'],
    ['failed', 'Failed'],
    ['skipped', 'Skipped'],
  ]
    .map(([s, l]) => ' <span class="inline ' + s + '">' + node(s) + l + '</span>')
    .join('')
  $('pipelines').innerHTML = repos
    .map((r) => {
      const x = D.repos[r]
      const qty = (n, k, ic, label) =>
        `<button class="qty ${n ? '' : 'zero'}" data-filter="${k}" data-r="${esc(r)}" aria-label="${esc(r)}, ${n} open ${label}" title="View open ${label}">${icon(ic)} ${k === 'review' && !x.checked ? '—' : n}<small class="mobile">${label}</small></button>`
      const lane = (s, i) => {
        const state = s.state,
          gateName = ['Checks', ...short][i]
        const text = s.total ? projectLabel(state === 'tool' ? 'ok' : state) : !i && state === 'ok' ? 'Passed' : label(state)
        const sub = s.total
          ? s.passed + ' of ' + s.total + (s.total === 1 ? ' project' : ' projects')
          : i === 0
            ? s.label
            : state === 'na'
              ? s.gate
              : state === 'skipped'
                ? 'Upstream'
                : sha(state === 'failed' ? s.sha : s.head)
        const ttl =
          (i ? envs[i - 1] + ' · ' + s.gate : s.label) + (x.checked ? ' · Checked ' + stamp(x.checked) : '')
        return `<button class="lane ${state} ${i === 0 ? 'start' : i === 3 ? 'end' : ''}" data-repo="${esc(r)}" aria-label="${esc(r + ' · ' + gateName + ' · ' + text + ' · ' + sub)}" title="${esc(ttl)}">
    <span class="mobile">${gateName}</span>${node(state)}<span class="stat"><b>${text}</b><small class="${i && !['skipped', 'na'].includes(state) && !s.total ? 'mono' : ''}">${esc(sub)}</small></span></button>`
      }
      const needsAttention = [x.ci, ...x.gates].some(
        (step) => step.state === 'failed' || step.state === 'different' || (step.total && step.state === 'unknown'),
      )
      return `<div class="gridline repo"${needsAttention ? ' data-attention' : ''}>
   ${repoName(r, x)}
   ${qty(x.open[0], 'open', 'issue', 'issues') + qty(x.open[1], 'review', 'pr', 'PRs')}
   ${[x.ci, ...x.gates].map(lane).join('')}
   <button data-repo="${esc(r)}" class="arr" aria-label="View ${esc(r)} pipeline">${icon('right')}</button></div>
   ${x.projects ? projectRows(x.projects) : ''}`
    })
    .join('')
  filterPipelines($('views').querySelector('[aria-pressed="true"]').dataset.view)
  let sums = [0, 1].map((i) => repos.reduce((n, r) => n + D.repos[r].open[i], 0))
  $('totals').innerHTML =
    `<span class="summary"><strong>${sums[0]}</strong> open issues &nbsp; · &nbsp; <strong>${sums[1]}</strong> open pull requests${repos.some((r) => !D.repos[r].checked) ? ' loaded' : ''}</span>` +
    (problems.length
      ? `<button class="attention" data-problems>${icon('alert')}${problems.length} failed ${problems.length === 1 ? 'step' : 'steps'} ${icon('right')}</button>`
      : '<span>Latest recorded results</span>') +
    (others
      ? `<button class="textbtn" id="show-all" aria-pressed="${showAll}">${showAll ? 'Show public tools only' : 'Show ' + others + ' more ' + (others === 1 ? 'repository' : 'repositories')}</button>`
      : '')
  $('scope').textContent =
    `${Object.keys(D.issues).length.toLocaleString()} issues and ${Object.keys(D.pulls).length.toLocaleString()} pull requests across ${every.length} repositories. Select a row to follow its release.`
  const selected = $('choose').value
  $('choose').innerHTML =
    '<option value="">All repositories</option>' +
    every.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('')
  if (every.includes(selected)) $('choose').value = selected
}
function initIcons() {
  $('searchbox').insertAdjacentHTML('beforeend', icon('search'))
  document.querySelectorAll('.select').forEach((el) => el.insertAdjacentHTML('beforeend', icon('down')))
  $('close').innerHTML = icon('cross')
  $('prev').insertAdjacentHTML('afterbegin', icon('left'))
  $('next').insertAdjacentHTML('beforeend', icon('right'))
}
function rebuild() {
  issueLinks = {}
  mentions = {}
  shaToPR = {}
  for (let [k, v] of [...Object.entries(D.pulls), ...Object.entries(D.commits)]) {
    if (D.pulls[k] && v.sha) shaToPR[repo(k) + '#' + v.sha] = k
    for (let [i, how] of Object.entries(v.issues || {})) {
      const list = how === 'Mention' ? mentions : issueLinks
      ;(list[i] ??= []).push(k)
    }
  }
  for (let i in issueLinks) issueLinks[i] = dedupe(issueLinks[i])
  index = types
    .flatMap((type, j) =>
      Object.keys([D.issues, D.pulls, D.commits][j]).map((k) => {
        const o = get(k),
          rel = j ? linked(k) : issueLinks[k] || []
        const keys = [k, ...rel],
          shas = keys.flatMap((x) => {
            let d = get(x)
            return [d.sha, d.head, D.commits[x] ? num(x) : null].filter(Boolean)
          })
        const ps = rel.filter((x) => D.pulls[x])
        const best = j ? k : rel[0]
        const flags = get(best)?.flags || '---'
        let fields = [k, o.title, o.branch, ...rel.flatMap((x) => [x, get(x).title, get(x).branch]), ...shas]
        const dt = j ? o.at : [o.at, ...rel.map(latest)].sort().at(-1)
        return {
          k,
          o,
          rel,
          keys,
          ps,
          best,
          type,
          dt,
          flags,
          fields: fields.filter(Boolean).join(' ').toLowerCase(),
          r: repo(k),
          extra: j === 2 && (!!shaToPR[k] || rel.length > 0),
          hasIssue: j === 1 && rel.length > 0,
        }
      }),
    )
    .sort((a, b) => b.dt.localeCompare(a.dt) || types.indexOf(a.type) - types.indexOf(b.type))
  byKey = Object.fromEntries(index.map((x) => [x.k, x]))
}
const get = (k) => D.issues[k] || D.pulls[k] || D.commits[k]
const latest = (k) => get(k).merged || get(k).at
const byDate = (a, b) => latest(b).localeCompare(latest(a)) || b.localeCompare(a)
function dedupe(keys) {
  return [...new Set(keys.map((k) => shaToPR[k] || k))].sort(byDate)
}
const linked = (k) => Object.keys(get(k)?.issues || {}).filter((i) => get(k).issues[i] !== 'Mention')
const types = ['issues', 'prs', 'commits']
const pageSize = 12
let page = 0
const ratio = (n, total) => Math.min(n, total)
function queryMiddle(row, terms) {
  return terms.every((word) => {
    const id = word.match(/^(?:([\w.-]+)#|#?)(\d+)$/)
    if (id)
      return (
        row.keys.some((k) => (!id[1] || repo(k) === id[1]) && num(k) === id[2]) ||
        (word.length >= 6 && row.fields.includes(word))
      )
    return row.fields.includes(word)
  })
}
function search() {
  const q = $('q')
    .value.toLowerCase()
    .trim()
    .replace(/(?:https?:\/\/)?github\.com\/town-of-provincetown\//g, '')
    .replace(/\/(?:pull|issues)\/(\d+)/g, '#$1')
    .replace(/\/commit\//g, ' ')
  const terms = q.split(/\s+/).filter(Boolean),
    kind = $('kind').value,
    r = $('choose').value
  let matches = index.filter((row) => {
    if (r && row.r !== r) return false
    const { type, o, flags, ps, hasIssue, extra } = row,
      issue = type === 'issues',
      pr = type === 'prs'
    if (kind === 'open' && (!issue || o.state !== 'OPEN')) return false
    if (kind === 'review' && (!pr || !['OPEN', 'DRAFT'].includes(o.state))) return false
    if (kind === 'missing' && (!issue || ps.length)) return false
    if (kind === 'none' && (!pr || hasIssue)) return false
    if (kind === 'failed' && (!flags.includes('F') || extra)) return false
    if (kind === 'prod' && (!'DIT'.includes(flags[2]) || extra)) return false
    if (kind === 'waiting' && (!pr || o.state !== 'MERGED' || 'DIT'.includes(flags[2]))) return false
    if (types.includes(kind) && kind !== type) return false
    if (!kind && !q && (extra || hasIssue)) return false
    return queryMiddle(row, terms)
  })
  if (q) {
    function score(row) {
      const k = row.k.toLowerCase()
      if ([k, '#' + num(k), num(k)].includes(q) || (D.commits[k] && num(k).startsWith(q))) return 0
      if (row.o.title.toLowerCase().includes(q) || row.o.branch?.toLowerCase().includes(q)) return 1
      return 2
    }
    matches.sort((a, b) => score(a) - score(b))
  }
  page = Math.min(page, Math.max(0, Math.ceil(matches.length / pageSize) - 1))
  $('clear').hidden = !(q || kind || r)
  $('matches').innerHTML = matches.length
    ? matches
        .slice(page * pageSize, (page + 1) * pageSize)
        .map(showRow)
        .join('')
    : '<div class="emptylist"><h3>No matching changes</h3><p>Try another repository, number or term.</p><button class="btn" data-reset>Show all changes</button></div>'
  $('range').textContent = matches.length
    ? `${page * pageSize + 1}–${ratio((page + 1) * pageSize, matches.length)} of ${matches.length.toLocaleString()} results`
    : '0 results'
  $('prev').disabled = page === 0
  $('next').disabled = (page + 1) * pageSize >= matches.length
}
function showRow({ k, o, type, ps, best, flags, r, rel }) {
  const i = type === 'issues',
    c = type === 'commits',
    pr = i ? (D.pulls[best] ? best : null) : c ? shaToPR[k] : k
  const id = c ? r + ' · ' + sha(num(k)) : k
  const n = i ? ps.length - (pr ? 1 : 0) : 0
  let status = pr
    ? tag(
        tone(D.pulls[pr].state),
        (repo(pr) === r ? '' : repo(pr)) + '#' + num(pr) + ' · ' + cap(D.pulls[pr].state),
        'pr',
      )
    : '<span class="small">' + (best ? 'Commit ' + sha(num(best)) : 'No linked PR') + '</span>'
  let caption = pr
    ? n
      ? '+' + n + ' more PR' + (n > 1 ? 's' : '')
      : '→ ' + D.pulls[pr].base
    : best
      ? 'No linked PR'
      : ''
  if (!i && !c && rel.length) caption = rel.length + ' linked issue' + (rel.length === 1 ? '' : 's')
  return `<button data-work="${esc(k)}" class="tracegrid tr">
 <span><span class="primary">${esc(o.title)}</span><span class="extra"><span class="id">${icon(i ? 'issue' : c ? 'commit' : 'pr')} ${esc(id)}</span>· ${i ? cap(o.state) : c ? 'Commit' : 'Pull request'} · ${day(o.at)}</span></span>
 <span class="prcol">${status}<span class="sub">${esc(caption)}</span></span>
 ${[...flags].map((s, j) => `<span class="stagecol"><span class="mobile">${short[j]}</span>${mini(s)}</span>`).join('')}
 <span class="arr">${icon('right')}</span></button>`
}
function filter(r = '', kind = '') {
  $('q').value = ''
  $('choose').value = r
  $('kind').value = kind
  page = 0
  search()
  if ($('drawer').open) hide()
  $('index').scrollIntoView({ block: 'start' })
}
function show(label, content, key) {
  const d = $('drawer')
  $('dlabel').textContent = label
  $('inside').innerHTML = content
  if (!d.open) d.showModal()
  $('close').focus({ preventScroll: true })
  d.scrollTop = 0
  setHash(key)
}
let activePanel = ''
function setHash(k) {
  activePanel = k
  try {
    history.replaceState(
      null,
      '',
      location.pathname + location.search + (k ? '#' + encodeURIComponent(k) : ''),
    )
  } catch {}
}
function hide() {
  $('drawer').close()
  setHash('')
}
function stop(s, title, subtitle, contents, badge, shape) {
  return `<div class="stop ${s} ${shape ? 'prnode' : ''}">${shape ? '<span class="node">' + icon(shape) + '</span>' : node(s)}<div class="stitle">${esc(title)} ${tag(s, badge || label(s))}</div>
 ${subtitle ? `<div class="desc">${esc(subtitle)}</div>` : ''}${contents || ''}</div>`
}
function line(a, b) {
  return `<div class="item"><span>${a}</span><small>${b}</small></div>`
}
function logLink(s, txt = 'View run') {
  return `<div class="small row wrap">${s.link ? ext(s.link, txt) : ''} ${esc(stamp(s.at))}</div>`
}
function sourceTitle(r) {
  return `<div class="topmeta row">${mark(r)} ${esc(r)} · ${esc(D.repos[r].service)}</div>`
}
function errors(s) {
  return s.error ? `<div class="err">Failed step · ${esc(s.error)}</div>` : ''
}
function projectView(id) {
  const x = D.repos.tools
  const p = x?.projects.find((p) => p.id === id)
  if (!p) return
  let h = `<button class="textbtn" data-repo="tools">${icon('left')} Tools pipeline</button>
    <h2 id="dtitle">${esc(p.name)}</h2>
    <div class="row">${tag(p.state, health(p.state), states[p.state][1])} ${p.level || 'GitHub Pages'}</div>
    <p>${esc(p.note)}</p>`
  if (x.pagesAt) h += '<div class="small">Published files checked ' + stamp(x.pagesAt) + '</div>'
  h += '<div class="timeline">'
  if (p.check.state !== 'na') {
    const title = p.direct ? 'Alpha production checks' : 'Protected development tests'
    h += stop(
      p.check.state,
      title,
      '',
      logLink(p.check) + errors(p.check),
      p.check.state === 'ok' ? 'Passed' : null,
    )
  }
  for (const [i, { state, head, run, page }] of p.stages.entries()) {
    if (state === 'na') {
      h += stop(state, envs[i], p.direct ? 'This tool publishes straight to production.' : 'This branch does not include ' + p.name + '.')
      continue
    }
    let body = '<div class="small">Branch · ' + shaLink('tools', head) + '</div>'
    if (run) {
      const pr = 'tools#' + run.pr
      if (D.pulls[pr])
        body += `<div class="small">${action(pr, 'PR #' + run.pr)}${run.source ? ' · Source ' + shaLink('tools', run.source) : ''}</div>`
      body += run.link
        ? logLink(run, (p.direct ? 'Publish' : i ? 'Promotion' : 'Shared run') + ' · ' + label(run.state)) + errors(run)
        : '<div class="small">No matching release run.</div>'
      if (run.reason) body += '<div class="small">' + esc(run.reason) + '</div>'
    }
    const msg =
      {
        ok: 'Published files match the branch.',
        failed: 'Published file missing.',
        different: 'Published files differ from the branch.',
        unknown: 'Could not verify published files.',
      }[page?.state] || 'Waiting for the next scheduled file check.'
    const files = page?.file ? [page.file] : p.files
    body += '<div class="small">' + msg + (page?.status ? ' HTTP ' + esc(page.status) : '') + '</div>'
    body +=
      '<div class="small row wrap">' +
      files.map((file) => ext(Bigboard.siteURL(i, file), file)).join('') +
      '</div>'
    h += stop(state, envs[i], '', body, projectLabel(state))
  }
  h += '</div>'
  const work = p.work.flat()
  if (work.length) h += '<h3>Open work</h3>' + linkedList(work)
  const path = p.path ?? p.id + '/'
  h +=
    '<div class="links row wrap">' +
    ext(Bigboard.siteURL(2, path), 'Open site') +
    ext(git('tools', '/tree/production/' + (p.path ? '' : path)), 'Source') +
    '</div>'
  show('Tools project', h, 'project:' + id)
}
function repoView(r) {
  const x = D.repos[r]
  if (!Object.hasOwn(D.repos, r)) return
  let h = `${sourceTitle(r)}<h2 id="dtitle">${esc(r)}</h2><p>${esc(x.summary)}</p>
 <div class="row wrap links"><button class="btn" data-filter="issues" data-r="${esc(r)}">${icon('issue')} ${x.counts[0]} issues</button>
 <button class="btn" data-filter="prs" data-r="${esc(r)}">${icon('pr')} ${x.counts[1]} PRs</button>
 <button class="btn" data-filter="commits" data-r="${esc(r)}">${icon('commit')} Commits</button></div>`
  if (x.checked) h += '<div class="small">Release records checked ' + stamp(x.checked) + '</div>'
  if (x.partial)
    h +=
      '<div class="note">Older commit history is still loading. Some changes may have no matching branch evidence yet.</div>'
  if (!x.checked)
    h += '<div class="note">Waiting for GitHub to provide pull requests and release evidence.</div>'
  if (x.projects) {
    h += '<h3>Project health</h3>'
    for (const p of x.projects.filter((p) => showAll || !p.hidden))
      h += `<button class="project-link between" data-project="${p.id}"><span>${esc(p.name)}</span>
        <span class="row">${tag(p.state, health(p.state))}${icon('right')}</span></button>`
  }
  h += '<div class="timeline">'
  h += stop(
    x.ci.state,
    'Checks',
    x.ci.label + (x.ci.sha ? ' · ' + sha(x.ci.sha) : ''),
    logLink(x.ci) + errors(x.ci),
    x.ci.state === 'ok' ? 'Passed' : null,
  )
  for (const [i, g] of x.gates.entries()) {
    let body = `<div class="small">Branch · ${shaLink(r, g.head)} ${g.head ? action(r + '#' + g.head, 'Trace commit') : ''}</div>`
    if (g.state === 'na') {
      h += stop('na', envs[i], g.gate, '')
      continue
    }
    if (g.note) body += '<div class="small">' + esc(g.note) + '</div>'
    if (g.sha && g.sha !== g.head) body += '<div class="small">Candidate · ' + shaLink(r, g.sha) + '</div>'
    if (g.state !== 'tool') body += logLink(g, g.link?.endsWith('/deployments') ? 'Deployments' : 'Evidence')
    if (g.marker) body += '<div class="small">' + ext(g.marker, 'Site revision') + '</div>'
    body += errors(g)
    if (g.verified && (g.verified !== g.head || g.state === 'failed' || g.state === 'skipped'))
      body += `<div class="note">Last success · ${shaLink(r, g.verified)}<br>${ext(g.verifiedLink, stamp(g.verifiedAt) || 'Publication record')}</div>`
    if (x.parts.length) {
      for (let p of x.parts) {
        let a = p.stages[i]
        if (a.state === 'na') continue
        body += line(
          ext(a.link, p.name) + ' ' + (a.pr ? action(r + '#' + a.pr, '#' + a.pr) : ''),
          [label(a.state), clock(a.at), a.source && sha(a.source)].filter(Boolean).join(' · '),
        )
      }
    }
    for (const p of (x.projects || []).filter((p) => showAll || !p.hidden)) {
      const stage = p.stages[i]
      if (!['ok', 'na'].includes(stage.state) && stage.state !== stage.run?.state)
        body += line(
          `<button data-project="${p.id}">${esc(p.name)} files</button>`,
          projectLabel(stage.state),
        )
    }
    h += stop(g.state, envs[i], g.gate, body, x.projects && projectLabel(g.state))
  }
  h += '</div>'
  if (Object.keys(x.evidence).length) {
    h += '<h3>Related runs</h3>'
    for (const [name, s] of Object.entries(x.evidence))
      h += line(ext(s.link, name), label(s.state) + ' ' + clock(s.at))
  }
  h +=
    '<details><summary>Recent workflow definitions</summary><p class="small">Links open workflow files for recent runs. The default branch is <code>' +
    esc(x.default) +
    '</code>.</p>'
  const groups = {}
  for (let [s, path, branches, oid] of x.flow) {
    groups[oid] ??= { s, path, branches: [] }
    groups[oid].branches.push(...branches)
  }
  for (const g of Object.values(groups))
    h += line(
      ext(git(r, '/blob/' + g.s + '/.github/workflows/' + encodeURIComponent(g.path)), g.path),
      esc(g.branches.join(', ')),
    )
  h +=
    '</details><div class="links row wrap">' +
    ext(git(r), 'Repository') +
    ext(git(r, '/actions'), 'All runs') +
    ext(git(r, '/deployments'), 'Deployments') +
    '</div>'
  show('Repository pipeline', h, 'repo:' + r)
}

const meanings = {
  D: 'A successful deployment or site verification covers this exact commit.',
  I: 'The commit is in the history of a successfully published revision. Later changes may have altered or reverted it.',
  A: 'The preview job uploaded a bundle for this commit. It does not establish a live deployment.',
  P: 'The commit is in the history of the preview bundle.',
  T: 'A promotion run verified the selected tool files. This result covers those paths only.',
  B: 'The branch history contains this commit. There is no matching publication proof for this change.',
  F: 'The attempt for this commit failed.',
  S: 'The workflow skipped this job for the candidate.',
  R: 'The recorded run is still in progress.',
  '-': 'No matching branch or release evidence for this commit.',
}
function describe(r, s, flags) {
  let x = D.repos[r],
    h = ''
  for (let i = 0; i < 3; i++) {
    let g = x.gates[i],
      f = flags[i],
      record = x.events[i][s],
      body = '',
      why = meanings[f]
    if (f === '-' && !s) why = 'No linked commit to check.'
    if (record && 'DATFSR'.includes(f)) {
      body = logLink(
        { link: record[2], at: record[1] },
        record[2]?.endsWith('/deployments') ? 'Deployments' : 'Evidence',
      )
      if (f === 'T' && record[6] === 'direct') {
        why = 'The Direct Alpha production job verified the published Alpha tools.'
      } else if (f === 'T') {
        why =
          record[6] === 'source'
            ? 'The staging run verified this tool on the development site before promotion.'
            : 'The successful promotion run verified the selected tool at this stage.'
        body +=
          '<div class="small">' +
          esc(record[3]) +
          ' · ' +
          action('tools#' + record[4], 'PR #' + record[4]) +
          ' · Source ' +
          shaLink('tools', record[5]) +
          '</div>'
      }
      if (typeof record[3] === 'number')
        body +=
          '<div class="small">GitHub deployment ' +
          ext(
            'https://api.github.com/repos/Town-of-Provincetown/' +
              r +
              '/deployments/' +
              record[3] +
              '/statuses',
            '#' + record[3],
          ) +
          '</div>'
    }
    if ('IP'.includes(f)) {
      body = `<div class="small">Verified revision · ${shaLink(r, g.verified)} · ${ext(g.verifiedLink, 'Evidence')}</div>`
      if (s !== g.verified)
        body += `<div class="small">${ext(git(r, '/compare/' + s + '...' + g.verified), 'Compare changes')}</div>`
    }
    if (f === 'B') body = '<div class="small">Branch tip · ' + shaLink(r, g.head) + '</div>'
    if (f === 'F' && g.sha === s) {
      body += errors(g)
      if (!record) body += logLink(g)
      if (g.verified)
        body += '<div class="small">Last successful revision · ' + shaLink(r, g.verified) + '</div>'
    }
    if (f === 'R' && !record) body += logLink(g)
    if (f === '-' && g.head && s) body += '<div class="small">Branch tip · ' + shaLink(r, g.head) + '</div>'
    h += stop(f === '-' ? 'empty' : f, envs[i], why, body, label(f))
  }
  return h
}
function linkedList(keys) {
  return keys
    .map((k) =>
      line(
        action(k, (D.commits[k] ? sha(num(k)) : k) + ' · ' + get(k).title),
        D.commits[k] ? day(get(k).at) : cap(get(k).state),
      ),
    )
    .join('')
}
function workView(k, pick) {
  const row = byKey[k]
  if (!Object.hasOwn(byKey, k)) return
  const { r, o, rel, type } = row
  const issue = type === 'issues',
    commit = type === 'commits'
  const choices = issue ? rel : commit && shaToPR[k] ? [shaToPR[k]] : [k]
  const current = choices.includes(pick) ? pick : choices[0],
    p = D.pulls[current],
    val = get(current)
  const dest = repo(current) || r,
    s = p ? p.sha : num(current)
  const ids = issue ? [k] : linked(current || k)
  const extra = issue
    ? dedupe(mentions[k] || []).filter((x) => !choices.includes(x))
    : Object.keys(val?.issues || {}).filter((i) => val.issues[i] === 'Mention')
  let h = `${sourceTitle(r)}<h2 id="dtitle">${esc(o.title)}</h2><div class="row wrap topmeta">
 ${!commit ? tag(tone(o.state), cap(o.state), issue ? 'issue' : 'pr') : tag('branch', 'Commit', 'commit')}
 ${ext(changeURL(k), commit ? sha(num(k)) : k)} <span>${day(o.at)}</span></div>`
  if (issue && o.labels.length)
    h +=
      '<div class="row wrap" style="margin-top:12px">' +
      o.labels.map((l) => tag('unknown', l)).join('') +
      '</div>'
  if (issue && choices.length > 1) {
    h += '<h3>Linked changes</h3><div class="related">'
    for (let v of choices) {
      h += `<button class="btn ${v === current ? 'selected' : ''}" data-work="${esc(k)}" data-pick="${esc(v)}" aria-pressed="${v === current}">${D.pulls[v] ? icon('pr') + esc((repo(v) === r ? '' : repo(v)) + '#' + num(v)) + ' · ' + cap(D.pulls[v].state) : icon('commit') + sha(num(v))}</button>`
    }
    h += '</div>'
  }
  if (issue && !choices.length)
    h +=
      '<div class="note">No explicit PR or commit link was found. Issue status alone does not identify a release.</div>'
  if (s && val?.flags?.includes('F'))
    h +=
      '<div class="note problem">The deployment failed in ' +
      envs[val.flags.indexOf('F')].toLowerCase() +
      ' for ' +
      shaLink(dest, s) +
      '.</div>'
  if (!issue && ids.length) {
    h += '<h3>Linked issues</h3>' + linkedList(ids)
  } else if (!issue && !ids.length) h += '<div class="note">No explicit GitHub issue link was found.</div>'
  if (issue && current && r !== dest)
    h +=
      '<div class="note">This change is in ' + esc(dest) + '. The stages below follow that repository.</div>'
  if (current) {
    if (D.repos[dest].partial && val.flags.includes('-'))
      h += '<div class="note">Older history is still loading. Some branch matches may be missing.</div>'
    h += '<div class="timeline">'
    if (p) {
      const ref = issue ? p.issues[k] || D.commits[dest + '#' + s]?.issues?.[k] : ''
      let txt = `<div class="small">${ext(changeURL(current), current)} → <code>${esc(p.base)}</code> ${ref ? ' · ' + esc(ref) : ''}</div>`
      if (p.merged) txt += '<div class="small">Merged · ' + stamp(p.merged) + '</div>'
      txt +=
        '<div class="small">' + (p.merged ? 'Merge commit' : 'PR head') + ' · ' + shaLink(dest, s) + '</div>'
      if (p.merged)
        txt +=
          '<div class="small">PR head · ' +
          shaLink(dest, p.head) +
          (p.head === s ? ' · Same commit' : '') +
          '</div>'
      if (current !== k) txt += '<div class="small">' + action(current, 'Open PR trace') + '</div>'
      h += stop(tone(p.state), 'Pull request', issue || commit ? p.title : p.branch, txt, cap(p.state), 'pr')
      if (p.check) {
        h += stop(
          tone(p.check),
          'Checks on PR head',
          'Latest PR workflow for ' + sha(p.head) + '',
          '<div class="small">' + ext(changeURL(current) + '/checks', 'Check details') + '</div>',
          cap(p.check),
        )
      }
      if (p.state !== 'MERGED' && val.flags !== '---') {
        h +=
          '<div class="note">The PR did not merge. GitHub records its head commit separately in the release history.</div>'
      }
    } else {
      h += stop(
        'branch',
        'Commit',
        val.title,
        '<div class="small">' + shaLink(dest, s) + ' · ' + stamp(val.at) + '</div>',
        'No linked PR',
        'commit',
      )
    }
    for (let [name, run] of Object.entries(D.repos[dest].checks?.[s] || {})) {
      h += stop(run.state, name, 'Workflow on ' + sha(s), logLink(run), run.state === 'ok' ? 'Passed' : null)
    }
    h += describe(dest, s, val.flags) + '</div>'
    h += `<div class="row wrap links"><button class="btn" data-repo="${esc(dest)}">${icon('branch')} ${esc(dest)} pipeline</button>
    <button class="btn" data-filter="prs" data-r="${esc(dest)}">Browse PRs</button></div>`
  }
  if (extra.length)
    h +=
      '<details><summary>Other mentions (' +
      extra.length +
      ')</summary><p class="small">These references provide context. They do not establish a release link.</p>' +
      linkedList(extra) +
      '</details>'
  h += '<div class="links"><button class="textbtn" data-about>How to read the evidence</button></div>'
  show(
    issue ? 'Issue trace' : commit ? 'Commit trace' : 'Pull request trace',
    h,
    'work:' + k + (pick ? '|' + pick : ''),
  )
}
function problemView() {
  let h =
    '<h2 id="dtitle">Failed pipeline steps</h2><p>Latest failures by repository and stage at ' +
    stamp(D.at) +
    '.</p>'
  for (let [r, g] of problems) {
    const x = D.repos[r],
      i = x.gates.indexOf(g)
    const commitKey = r + '#' + g.sha,
      k = shaToPR[commitKey] || commitKey
    const affected = x.projects?.filter((p) => (i < 0 ? p.check : p.stages[i]).state === 'failed') || []
    h += `<h3>${esc(r)} · ${envs[i] || 'Checks'}</h3>${errors(g)}
  ${affected.map((p) => `<button class="project-link between" data-project="${p.id}">${esc(p.name)} ${icon('right')}</button>`).join('')}
  ${g.sha && byKey[k] ? line(action(k, (D.pulls[k] ? k : sha(g.sha)) + ' · ' + get(k).title), sha(g.sha)) : ''}
  ${logLink(g, 'Inspect failure')}
  ${g.verified ? '<p class="small">Last success · ' + shaLink(r, g.verified) + ' · ' + stamp(g.verifiedAt) + '</p>' : ''}
  <div class="links"><button class="btn" data-repo="${esc(r)}">View pipeline ${icon('right')}</button></div>`
  }
  show('Release checks', h, 'problems')
}
function help() {
  let h = `<h2 id="dtitle">Reading the tracker</h2>
 <p>Open Activity to follow public issues, pull requests, pushes, workflow jobs and deployments. A live connection shows signed GitHub deliveries as they arrive. The checked time marks the last data read. Select a repository for its release check time.</p>
 <h3>Repository pipelines</h3><p>Needs attention shows repositories with failed steps, publication differences or unverified project checks. Totals cover the rows on screen. Use the link below the list to show every public repository. Issue and PR counts show open work. The named check is one release gate. Click a repository to inspect its triggers, specific runs, and branch tips. Stage results can refer to different commits.</p>
 <h3>Tools project health</h3><p>Choose a project to see its latest runs, promotion PRs and published files. Healthy means its available release checks passed and the scheduled file comparisons matched. The Alpha tools share one publish job. N/A marks a stage or check that does not apply.</p>
 <p>A failure takes priority over a running job, a file difference, a skipped step or an unverified result. A difference can occur while a release is catching up. Between scheduled comparisons, the board relies on the release job, which checks the live site itself. These checks cover releases and selected files. They cannot confirm service uptime or the freshness of weather data.</p>
 <p>Project rows show open work when a title prefix, label or branch path names the project. All open work counts toward the repository total. Issue and PR counts do not affect release health.</p>
 <h3>Tracing a change</h3><p>Search for a number such as <code>#222</code>, a full identifier such as <code>pierkeeper#817</code>, or a GitHub URL. All changes groups related work under its issue. Select an issue to switch between its PRs and commits. The list shows its most recent linked change.</p>
 <p>Links use references in PR titles, closing keywords and explicit references in PR or commit messages. Other mentions stay separate. Manually linked work without a text reference may be missing.</p>`
  for (let f of ['D', 'I', 'A', 'P', 'T', 'B', 'F', 'S', 'R', '-'])
    h += '<div class="key">' + mini(f) + '<p>' + meanings[f] + '</p></div>'
  h += `<h3>Sources and limits</h3>
 <p>Commit ancestry comes from the history of development, staging and production. Bigboard checks the latest 40 Actions runs per repository, selected jobs, catalog preview runs, Railway deployment records and MacMillan’s published revisions. Older commits load gradually when GitHub permits more requests. An issue can stay open after a release. A published revision is not a current uptime check.</p>
 <p>Bigboard tracks release workflows. Scheduled data jobs, backups, editorial runs and manual test suites are available through the workflow links. GitHub search can lag behind a change.</p>
 <h3>Automatic updates</h3><p>GitHub Actions reconciles all public repositories on a schedule and after each Tools release. GitHub often runs the schedule hours apart. It saves changes immediately and reconfirms unchanged data hourly. Runs can start late. ${ext(GH + 'tools/actions/workflows/bigboard-sync.yml', 'Check sync runs')}</p>
 <p>While visible, the page also checks issues and PRs every two minutes and pushes every six minutes. It keeps the last good data locally if GitHub is unavailable. Public API limits are shared across your network.</p>
 <div class="links">${ext(GH.slice(0, -1), 'Town of Provincetown on GitHub')}</div>`
  show('About the data', h, 'about')
}
function route(key) {
  let h
  try {
    h = typeof key === 'string' ? key : decodeURIComponent(location.hash.slice(1))
  } catch {
    return
  }
  if (h === 'about') help()
  else if (h === 'problems') problemView()
  else if (h.startsWith('project:')) projectView(h.slice(8))
  else if (h.startsWith('repo:')) repoView(h.slice(5))
  else if (h.startsWith('work:')) workView(...h.slice(5).split('|'))
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  const a = b.dataset
  if (a.view) filterPipelines(a.view)
  else if (b.id === 'show-all') {
    showAll = !showAll
    overview()
    $('show-all')?.focus({ preventScroll: true })
  }
  else if (b.id === 'project-toggle') {
    const rows = $('tool-projects')
    rows.hidden = !rows.hidden
    b.setAttribute('aria-expanded', String(!rows.hidden))
  } else if (a.work) workView(a.work, a.pick)
  else if (a.project) projectView(a.project)
  else if (a.repo) repoView(a.repo)
  else if ('filter' in a) filter(a.r, a.filter)
  else if ('about' in a) help()
  else if ('problems' in a) problemView()
  else if ('reset' in a) filter()
})
$('close').onclick = hide
$('drawer').addEventListener('cancel', () => setHash(''))
$('drawer').addEventListener('click', (e) => {
  if (e.target === $('drawer') && e.clientX < $('drawer').getBoundingClientRect().left) hide()
})
for (let id of ['q', 'choose', 'kind'])
  $(id).addEventListener('input', () => {
    page = 0
    search()
  })
for (let id of ['prev', 'next'])
  $(id).onclick = () => {
    page += id === 'prev' ? -1 : 1
    search()
    $('index').scrollIntoView({ block: 'start' })
  }
window.addEventListener('hashchange', route)
initIcons()

const cacheKey = 'town-bigboard-cache-v1'
const pollEvery = 2 * Bigboard.minute
let cache = null,
  busy = false,
  timer,
  due = 0,
  failures = 0
const api = Bigboard.client()
const snapshotUrl =
  'https://raw.githubusercontent.com/Town-of-Provincetown/tools/bigboard-cache/snapshot.json'
const streamUrl = 'https://bigboard-production-2be51964.up.railway.app/events'
let stream,
  connected = false,
  lastDelivery = null,
  lastSnapshotRead = 0,
  repaintTimer
const deliveries = []
const pending = new Map()

function activityItem(e) {
  const kind =
    {
      issues: 'Issue',
      pull_request: 'PR',
      pull_request_review: 'Review',
      push: 'Push',
      workflow_job: 'Job',
      workflow_run: 'Workflow',
      deployment_status: 'Deploy',
    }[e.type] || 'Run'
  const subject = e.number ? '#' + e.number : e.branch || sha(e.sha)
  const text = [kind + ' ' + subject, e.title, (e.action || '').replaceAll('_', ' ')]
    .filter(Boolean)
    .join(' · ')
  const path = e.number
    ? (e.type === 'issues' ? '/issues/' : '/pull/') + e.number
    : e.run
      ? '/actions/runs/' + e.run + (e.job ? '/job/' + e.job : '')
      : e.deployment
        ? '/deployments'
        : e.sha
          ? '/commit/' + e.sha
          : '/actions'
  const key = e.repo + '#' + (e.number || e.sha)
  const at = fmt(e.at, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
  const link = byKey[key] ? action(key, text) : ext(e.link || git(e.repo, path), text)
  return {
    title: e.repo + ' · ' + text,
    html: `<div class="entry"><span class="mono">${at}</span><b>${esc(e.repo)}</b><span>${link}</span></div>`,
  }
}
function drawActivity() {
  const live = connected && lastDelivery
  $('stream-state').textContent = live ? 'Live activity' : 'Activity'
  $('activity').classList.toggle('streaming', !!live)
  const runs = []
  for (const [repo, pipeline] of Object.entries(D.repos)) {
    for (const checks of Object.values(pipeline.checks)) {
      for (const [title, info] of Object.entries(checks)) {
        if (info.at && info.link)
          runs.push({ repo, title, ...info, action: info.state === 'ok' ? 'passed' : info.state })
      }
    }
  }
  const history = deliveries.length ? deliveries : runs.sort((a, b) => b.at.localeCompare(a.at))
  const items = history.slice(0, 30).map(activityItem)
  const newest = items[0]?.title || 'Waiting for activity'
  if ($('latest').textContent !== newest) $('latest').textContent = newest
  $('history').innerHTML = items.map((x) => x.html).join('')
  const status = !connected
    ? 'Reconnecting to the stream'
    : !lastDelivery
      ? 'Waiting for a signed GitHub delivery'
      : 'Last webhook · ' + stamp(lastDelivery)
  $('stream-note').textContent =
    status +
    '  ·  ' +
    (deliveries.length ? 'Recent events' : 'Recent workflow runs') +
    '  ·  Eastern time' +
    (cache?.sharedAt ? '  ·  Shared cache · ' + stamp(cache.sharedAt) : '')
}
function receive(events) {
  const added = events.filter((e) => e.id && !deliveries.some((d) => d.id === e.id))
  if (!added.length) return drawActivity()
  deliveries.unshift(...added)
  deliveries.length = Math.min(deliveries.length, 40)
  lastDelivery = deliveries[0].at
  for (const e of added) {
    if (!cache || e.at > cache.started)
      pending.set(e.repo, e.type === 'pull_request' || pending.get(e.repo) === true)
  }
  drawActivity()
  if (cache && !document.hidden) {
    clearTimeout(repaintTimer)
    repaintTimer = setTimeout(() => paint(cache), 160)
    // Render each event right away. Group bursts of jobs into one evidence read.
    if (pending.size && !busy && !failures && !cache.limitedUntil)
      schedule(Math.min(due || Infinity, Math.max(Date.now() + 4000, Date.parse(cache.at) + 30000)))
  }
}
function connect() {
  if (stream || document.hidden || !window.EventSource) return
  stream = new EventSource(streamUrl)
  stream.addEventListener('ready', (e) => {
    const data = JSON.parse(e.data)
    connected = true
    lastDelivery = data.lastDelivery || lastDelivery
    receive(data.events)
  })
  stream.addEventListener('change', (e) => receive([JSON.parse(e.data)]))
  stream.onerror = () => {
    connected = false
    drawActivity()
  }
}

async function sharedSnapshot() {
  try {
    // Revalidate through GitHub's CDN. A stale or missing copy can never
    // replace a newer browser read or prevent a direct API check.
    const res = await fetch(snapshotUrl, {
      cache: 'no-cache',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(6500),
    })
    if (!res.ok) return
    const snapshot = await res.json()
    if (
      Bigboard.isSnapshot(snapshot) &&
      (!cache ||
        snapshot.at > cache.at ||
        (snapshot.at > (cache.sharedAt || cache.fullAt || '') && api.remaining() > 10))
    )
      return snapshot
  } catch {}
}
function readCache() {
  try {
    const value = JSON.parse(localStorage.getItem(cacheKey))
    if (value?.version === 1 && Object.keys(value.repos).length && Date.parse(value.at) <= Date.now() + 60000)
      return value
  } catch {}
  return null
}
function statusText(state, text, notice = '') {
  $('status').dataset.state = state
  $('status').textContent = text
  $('notice').hidden = !notice
  $('notice').textContent = notice
}
function showFreshness() {
  if (cache.limitedUntil && cache.limitedUntil > Date.now()) {
    statusText(
      'warning',
      'Partial refresh',
      'GitHub limited requests. Issue updates continue. Some PRs and release checks may be delayed until ' +
        clock(cache.limitedUntil) +
        ' ET.',
    )
  } else if (Date.now() - Date.parse(cache.at) >= pollEvery) {
    statusText('warning', 'Cached')
  } else statusText('ok', 'Auto-refresh')
}
function paint(value, partial = false) {
  const wasOpen = $('drawer').open
  const offset = $('drawer').scrollTop
  const expanded = [...$('inside').querySelectorAll('details')].map((x) => x.open)
  const focus = document.activeElement
  D = Bigboard.model(Bigboard.overlay(value, deliveries))
  rebuild()
  overview()
  search()
  $('content').hidden = false
  $('index').hidden = false
  $('loading').hidden = true
  if (partial) {
    const repos = Object.values(D.repos)
    $('asof').textContent =
      'Reading releases · ' + repos.filter((r) => r.checked).length + ' of ' + repos.length
  }
  if (wasOpen && activePanel) {
    route(activePanel)
    $('inside')
      .querySelectorAll('details')
      .forEach((x, i) => (x.open = !!expanded[i]))
    $('drawer').scrollTop = offset
  } else if (!cache && !partial) route()
  if (focus?.id === 'project-toggle') {
    $('project-toggle')?.focus({ preventScroll: true })
  } else if (focus?.dataset?.project) {
    document
      .querySelector(`${wasOpen ? '#inside' : '#pipelines'} [data-project="${focus.dataset.project}"]`)
      ?.focus({ preventScroll: true })
  } else if (focus?.dataset?.work || focus?.dataset?.repo) {
    const next = [...document.querySelectorAll('button')].find(
      (b) =>
        b.className === focus.className &&
        b.innerText === focus.innerText &&
        b.dataset.work === focus.dataset.work &&
        b.dataset.repo === focus.dataset.repo,
    )
    next?.focus({ preventScroll: true })
  }
  if (!partial) cache = value
  drawActivity()
}
function schedule(when) {
  clearTimeout(timer)
  due = when
  if (!document.hidden) timer = setTimeout(() => refresh(), Math.max(0, when - Date.now()))
}
async function refresh(force = false) {
  if (busy || document.hidden) return
  busy = true
  clearTimeout(timer)
  $('refresh').disabled = true
  const useLatest = async () => {
    const other = readCache()
    if (other && (!cache || other.at > cache.at)) {
      paint(other)
      if (!force && Date.now() - Date.parse(other.at) < pollEvery) return
    }
    let baseline = cache
    if (!cache || failures || cache.limitedUntil || Date.now() - lastSnapshotRead >= 5 * Bigboard.minute) {
      lastSnapshotRead = Date.now()
      const shared = await sharedSnapshot()
      if (shared) baseline = shared
      if (shared && (!cache || shared.at > cache.at)) {
        paint(shared)
        try {
          localStorage.setItem(cacheKey, JSON.stringify(shared))
        } catch {}
        if (!force && !pending.size && Date.now() - Date.parse(shared.at) < pollEvery) return
      }
    }
    const targets = new Map(pending)
    if (baseline && targets.size) {
      baseline = structuredClone(baseline)
      for (const [name, pulls] of targets) {
        if (!Object.hasOwn(baseline.repos, name)) continue
        baseline.repos[name].dirty = true
        if (pulls) baseline.repos[name].refreshPulls = true
      }
    }
    const fresh = await Bigboard.sync(api, baseline, {
      force,
      preview: (value) => paint(value, true),
      progress: (text) => {
        $('progress').textContent = text + '…'
      },
    })
    paint(fresh)
    for (const [name, pulls] of targets) if (pending.get(name) === pulls) pending.delete(name)
    try {
      localStorage.setItem(cacheKey, JSON.stringify(fresh))
    } catch {}
  }
  try {
    statusText('busy', cache ? 'Updating' : 'Connecting')
    if (navigator.locks?.request) await navigator.locks.request(cacheKey, useLatest)
    else await useLatest()
    showFreshness()
    failures = 0
    const next = Date.now() + pollEvery
    schedule(cache.limitedUntil > Date.now() ? Math.min(next, cache.limitedUntil) : next)
  } catch (e) {
    failures++
    const retry =
      e.retryAt || Date.now() + Math.min(10 * Bigboard.minute, 30000 * 2 ** Math.min(failures - 1, 5))
    const why =
      e instanceof Bigboard.Limit
        ? 'GitHub request limit reached.'
        : navigator.onLine === false
          ? 'Offline.'
          : 'GitHub refresh failed.'
    const fallback = cache
      ? 'Showing the last successful check.'
      : $('content').hidden
        ? 'No data has loaded yet.'
        : 'Showing partial results.'
    statusText(
      'warning',
      cache ? 'Cached' : 'Waiting',
      why + ' ' + fallback + ' Retrying at ' + clock(retry) + ' ET.',
    )
    if (!cache) $('progress').textContent = 'Waiting for GitHub. This page will retry automatically.'
    schedule(Math.min(retry, Date.now() + pollEvery))
  } finally {
    busy = false
    $('refresh').disabled = false
  }
}
$('refresh').onclick = () => refresh(true)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTimeout(timer)
    stream?.close()
    stream = null
    connected = false
  } else {
    connect()
    if (!busy) schedule(due)
  }
})
window.addEventListener('online', () => refresh())
window.addEventListener('offline', () => {
  statusText(
    'warning',
    'Offline',
    cache
      ? 'Showing the last successful check. Updates resume when you reconnect.'
      : 'Waiting for a connection.',
  )
})
const saved =
  readCache() || (document.getElementById('start-cache') && JSON.parse($('start-cache').textContent))
if (saved) {
  try {
    paint(saved)
    showFreshness()
  } catch {
    cache = null
  }
}
connect()
schedule(cache ? Date.parse(cache.at) + pollEvery : 0)
