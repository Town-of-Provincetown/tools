const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID, randomBytes, createHmac } = require('node:crypto')
const { once } = require('node:events')
const { summarize, createServer } = require('../receiver/server.cjs')
const repository = {
  name: 'tools',
  private: false,
  visibility: 'public',
  owner: { login: 'Town-of-Provincetown' },
}
const event = {
  repository,
  action: 'closed',
  pull_request: {
    number: 35,
    merged: true,
    title: 'Show activity',
    body: 'do not forward',
    merge_commit_sha: 'a'.repeat(40),
    base: { ref: 'production' },
  },
}
test('restrict the live stream to public Town repositories and exclude cache jobs', () => {
  assert.equal(summarize('pull_request', { ...event, repository: { ...repository, private: true } }), null)
  assert.equal(
    summarize('pull_request', { ...event, repository: { ...repository, owner: { login: 'another-org' } } }),
    null,
  )
  assert.equal(summarize('push', { repository, ref: 'refs/heads/bigboard-cache' }), null)
  assert.equal(summarize('workflow_run', { repository, workflow_run: { name: 'Sync Bigboard' } }), null)
  const pr = summarize('pull_request', event)
  assert.equal(pr.action, 'merged')
  assert.equal(pr.branch, 'production')
  assert.ok(!JSON.stringify(pr).includes('do not forward'))
  const job = summarize('workflow_job', {
    repository,
    workflow_job: { name: 'deploy-production', run_id: 4, id: 5, conclusion: 'success' },
  })
  assert.deepEqual([job.action, job.run, job.job], ['success', 4, 5])
  const deployment = summarize('deployment_status', {
    repository,
    deployment: { environment: 'staging', id: 282 },
    deployment_status: { state: 'success' },
  })
  assert.deepEqual([deployment.title, deployment.action], ['staging', 'success'])
})
test(
  'verify the exact bytes, deduplicate deliveries and replay a bounded summary after reconnect',
  { timeout: 8000 },
  async (t) => {
    const secret = randomBytes(32).toString('hex')
    const server = createServer(secret)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => {
      server.close()
      server.closeAllConnections()
    })
    const base = 'http://127.0.0.1:' + server.address().port
    const req = async (id, body, sign = true) =>
      fetch(base + '/github', {
        method: 'POST',
        body,
        headers: {
          'content-type': 'application/json',
          'x-github-delivery': id,
          'x-github-event': 'pull_request',
          'x-hub-signature-256':
            'sha256=' +
            createHmac('sha256', secret)
              .update(sign ? body : 'tampered')
              .digest('hex'),
        },
      })
    const id = randomUUID(),
      body = JSON.stringify(event)
    assert.equal((await req(id, body, false)).status, 401)
    assert.equal((await req(id, '{')).status, 400)
    const stream = await fetch(base + '/events')
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader()
    assert.match((await reader.read()).value, /event: ready/)
    assert.equal((await req(id, body)).status, 202)
    const msg = (await reader.read()).value
    assert.match(msg, /event: change/)
    assert.match(msg, /Show activity/)
    assert.doesNotMatch(msg, /do not forward/)
    assert.deepEqual(await (await req(id, body)).json(), { duplicate: true })
    await reader.cancel()
    const replay = await fetch(base + '/events')
    const first = await replay.body.pipeThrough(new TextDecoderStream()).getReader().read()
    assert.equal(first.value.split(id).length, 2)
    assert.ok((await (await fetch(base + '/health')).json()).lastDelivery)
  },
)
