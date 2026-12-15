'use strict'

const http = require('node:http')
const { createHmac, timingSafeEqual } = require('node:crypto')

const org = 'town-of-provincetown'
const maxBytes = 2 * 1024 * 1024
const clean = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').slice(0, 200) : '')
const sha = (s) => (/^[a-f0-9]{40}$/.test(s) ? s : undefined)
const num = (n) => (Number.isSafeInteger(n) && n > 0 ? n : undefined)

// A single signing key belongs to the organization hook. Never forward the
// delivery body, user profiles, PR descriptions, secrets or private activity.
function summarize(type, p) {
  const repo = p.repository
  if (
    repo?.private !== false ||
    repo.visibility !== 'public' ||
    repo.owner?.login?.toLowerCase() !== org ||
    !/^[\w.-]+$/.test(repo.name) ||
    repo.name in Object.prototype
  )
    return null
  const e = { repo: repo.name, type, action: clean(p.action), at: new Date().toISOString() }
  if (type === 'issues' || type === 'pull_request' || type === 'pull_request_review') {
    const x = p.issue || p.pull_request
    if (!x || !num(x.number)) return null
    const review = type === 'pull_request_review'
    return {
      ...e,
      number: x.number,
      title: clean(x.title),
      action: review ? clean(p.review?.state) : x.merged ? 'merged' : e.action,
      sha: sha(x.merged ? x.merge_commit_sha : x.head?.sha),
      branch: clean(x.base?.ref),
      state: x.merged ? 'merged' : x.draft && x.state === 'open' ? 'draft' : clean(x.state),
      updated: clean(x.updated_at),
    }
  }
  if (type === 'push') {
    if (!p.ref?.startsWith('refs/heads/') || p.ref === 'refs/heads/bigboard-cache' || p.deleted) return null
    return {
      ...e,
      action: 'pushed',
      sha: sha(p.after),
      branch: clean(p.ref.slice(11)),
      title: clean(p.head_commit?.message?.split('\n')[0]),
    }
  }
  if (type === 'workflow_run' || type === 'workflow_job') {
    const x = p[type]
    if (!x || x.path?.endsWith('/bigboard-sync.yml') || [x.name, x.workflow_name].includes('Sync Bigboard'))
      return null
    return {
      ...e,
      title: clean(x.name),
      branch: clean(x.head_branch),
      sha: sha(x.head_sha),
      run: num(x.run_id || x.id),
      job: type === 'workflow_job' ? num(x.id) : undefined,
      action: clean(x.conclusion || x.status || p.action),
    }
  }
  if (type === 'deployment_status') {
    const d = p.deployment,
      s = p.deployment_status
    if (!s || !d || !num(d.id)) return null
    return {
      ...e,
      title: clean(d.environment),
      deployment: d.id,
      sha: sha(d.sha),
      action: clean(s.state),
      updated: clean(s.created_at),
    }
  }
  return null
}

function validSignature(body, secret, header) {
  if (typeof header !== 'string' || !/^sha256=[a-f0-9]{64}$/.test(header)) return false
  const expected = createHmac('sha256', secret).update(body).digest()
  return timingSafeEqual(expected, Buffer.from(header.slice(7), 'hex'))
}

function createServer(secret) {
  if (!secret || secret.length < 32) throw new Error('A strong BIGBOARD_WEBHOOK_SECRET is required')
  const clients = new Set(),
    seen = new Set(),
    recent = []
  let lastDelivery = null
  const write = (res, event, data) => {
    if (res.writableLength > 256 * 1024) {
      res.destroy()
      return
    }
    res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n')
  }
  const heartbeat = setInterval(() => {
    for (const c of clients) c.write(': keepalive\n\n')
  }, 15000)
  heartbeat.unref()
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-transform')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const reply = (code, value) => {
      res.writeHead(code, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(value))
    }
    if (req.method === 'GET' && req.url === '/health') return reply(200, { ok: true, lastDelivery })
    if (req.method === 'GET' && req.url === '/events') {
      if (clients.size >= 500) return reply(503, { busy: true })
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Access-Control-Allow-Origin': '*',
        'X-Accel-Buffering': 'no',
      })
      res.write('retry: 4000\n\n')
      write(res, 'ready', { lastDelivery, events: recent })
      clients.add(res)
      res.on('close', () => clients.delete(res))
      return
    }
    if (req.method !== 'POST' || req.url !== '/github') return reply(404, { ok: false })
    if (!req.headers['content-type']?.startsWith('application/json')) return reply(415, { ok: false })
    const id = req.headers['x-github-delivery'],
      type = req.headers['x-github-event']
    if (!/^[a-f0-9-]{32,40}$/i.test(id || '') || !type) return reply(400, { ok: false })
    const chunks = []
    let size = 0
    try {
      for await (const chunk of req) {
        size += chunk.length
        if (size > maxBytes) return reply(413, { ok: false })
        chunks.push(chunk)
      }
      const body = Buffer.concat(chunks)
      if (!validSignature(body, secret, req.headers['x-hub-signature-256'])) return reply(401, { ok: false })
      if (seen.has(id)) return reply(202, { duplicate: true })
      const p = JSON.parse(body)
      if (p.organization && p.organization.login?.toLowerCase() !== org) return reply(202, { ignored: true })
      const event = summarize(type, p)
      const ping =
        type === 'ping' &&
        (p.organization?.login?.toLowerCase() === org || p.repository?.owner?.login?.toLowerCase() === org)
      if (!event && !ping) return reply(202, { ignored: true })
      seen.add(id)
      if (seen.size > 2048) seen.delete(seen.keys().next().value)
      lastDelivery = new Date().toISOString()
      if (event) {
        event.id = id
        recent.unshift(event)
        recent.length = Math.min(recent.length, 40)
        for (const c of clients) write(c, 'change', event)
      } else for (const c of clients) write(c, 'ready', { lastDelivery, events: recent })
      return reply(202, { ok: true })
    } catch {
      if (!res.headersSent) reply(400, { ok: false })
    }
  })
  server.on('close', () => clearInterval(heartbeat))
  return server
}
module.exports = { createServer, summarize, validSignature }
if (require.main === module) {
  const server = createServer(process.env.BIGBOARD_WEBHOOK_SECRET)
  server.listen(Number(process.env.PORT || 8080), '0.0.0.0')
  process.on('SIGTERM', () => {
    server.close()
    server.closeAllConnections()
  })
}
