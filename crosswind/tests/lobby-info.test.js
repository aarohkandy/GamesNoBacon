import test from 'node:test'
import assert from 'node:assert/strict'
import { createInfoReader } from '../client/lobby-info.js'

const info = map => ({ ok:true, json:async () => ({ map, urls:['http://127.0.0.1:4781','http://192.168.1.14:4781'] }) })

test('old LAN responses cannot restore the previous map, even when received after lobby release', async () => {
  const requests = [], updates = [], errors = []
  const refresh = createInfoReader(x => updates.push(x), e => errors.push(e),
    () => new Promise(resolve => requests.push(resolve)))
  const pending = refresh()
  const newer = refresh(true)
  requests[1](info(undefined))
  await newer
  requests[0](info('storm'))
  await pending
  assert.deepEqual(updates, [{ map:undefined, urls:['http://192.168.1.14:4781'] }])
  assert.deepEqual(errors, [])
})

test('the next setup may reuse identical settings, and only current failures are surfaced', async () => {
  const responses = [info('cape'), info('cape'), info('cape'), {ok:false,status:503}, info('ridge'), {ok:false,status:500}]
  const updates = [], errors = []
  const refresh = createInfoReader(x => updates.push(x.map), e => errors.push(e.message), async () => responses.shift())
  await refresh()
  await refresh()
  await refresh(true)
  await Promise.all([refresh(),refresh()])
  await refresh()
  assert.deepEqual(updates, ['cape','cape','ridge'])
  assert.deepEqual(errors, ['HTTP 500'])
})
