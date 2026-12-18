import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, RULES, step } from '../shared/game.js'
import { sites } from '../shared/arena.js'
import { bindManifest, evacuationResult, evacuationWinner, routes, syncManifest } from '../client/evacuation.js'

test('the sign follows only a finished match, including spectator and reconnect snapshots', () => {
  assert.equal(evacuationWinner(null),null)
  for (const winner of ['a','b']) {
    for (const phase of ['buy','live','end']) assert.equal(evacuationWinner({phase,winner}),null)
    assert.equal(evacuationWinner({phase:'finished',winner}),winner)
  }
})

test('only the first finished snapshot and rematch change the manifest, including a late join', () => {
  const marks=[]
  bindManifest(winner=>marks.push(winner))
  const live={map:'ridge',phase:'live'}
  const round={...live,phase:'end',winner:'a'}
  const finished={...live,phase:'finished',winner:'b'}
  try {
    syncManifest(round,live)
    syncManifest(finished,round)
    syncManifest({...finished},finished)
    syncManifest({...live,phase:'buy'},finished)
    syncManifest(finished,null)
    syncManifest(null,finished)
    syncManifest({...finished,map:'cape'},null)
    assert.deepEqual(marks,['b',null,'b',null])
  } finally {
    bindManifest(null)
  }
})

for (const [map,anchor] of [['storm',/20:09/],['ridge',/Rosa/],['cape',/Jetty A/]]) {
  test(map+' resolves evacuation only on the winning uplink or defence, then clears it', () => {
    const outcomes = new Set()
    for (const team of ['a','b']) {
      const game=createGame({map})
      for (const p of game.players) p.bot=false
      for (let i=1;i<=RULES.wins;i++) {
        assert.equal(evacuationResult(map,game),'')
        game.phase='live'
        game.remaining=.001
        if (team==='a') game.device={...sites[0],site:'A',remaining:game.remaining}
        step(game)
        assert.equal(game.winner,team)
        assert.equal(game.score[team],i)
        const text=evacuationResult(map,game)
        if (i<RULES.wins) assert.equal(text,'')
        else {
          assert.equal(text,routes[map][team])
          assert.match(text,anchor)
          outcomes.add(text)
        }
        game.remaining=.001
        step(game)
      }
      assert.equal(game.phase,'buy')
      assert.equal(game.round,1)
      assert.equal(evacuationResult(map,game),'')
    }
    assert.equal(outcomes.size,2)
  })
}
