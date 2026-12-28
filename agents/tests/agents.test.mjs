import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const pre = html.match(/<details class="wb-disclosure">[\s\S]*?<pre[^>]*>([\s\S]*?)<\/pre>/)[1]

test('every server address on the page is the same', () => {
  const found = html.match(/https:\/\/[a-z0-9.-]+\.railway\.app\/[a-z]*/g)
  assert.ok(found.length >= 4)
  assert.equal(new Set(found).size, 1)
})

test('the example request for agents is valid', () => {
  const request = JSON.parse(pre.match(/-d '([\s\S]*?)'/)[1])
  assert.equal(request.method, 'tools/call')
  assert.equal(request.params.name, 'get_tides')
})

test('each app tab has one set of steps, and one is open', () => {
  const tabs = [...html.matchAll(/<button aria-pressed="(\w+)" value="(\w+)"/g)]
  const panels = [...html.matchAll(/<div data-app="(\w+)"( hidden)?>/g)]
  assert.deepEqual(tabs.map(t => t[2]), panels.map(p => p[1]))
  assert.deepEqual(tabs.map(t => t[1] === 'true'), panels.map(p => !p[2]))
  assert.equal(panels.filter(p => !p[2]).length, 1)
})

test('every copy button points at text on the page', () => {
  for (const [, id] of html.matchAll(/data-copy="#(\w+)"/g)) assert.match(html, new RegExp(`id="${id}"`))
})
