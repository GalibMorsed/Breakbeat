import test from 'node:test';
import assert from 'node:assert/strict';
import { create, move } from './engine.mjs';
import { server } from './server.mjs';
const ids = Array.from({ length: 65 }, () => crypto.randomUUID());
const action = (g, i, a, t = 0, x = {}) => move(g, { token: ids[i], name: 'Player ' + i, action: a, ...x }, t);
function lobby(n) {
    const g = create(n > 4);
    for (let i = 0; i < n; i++)
        action(g, i, 'join');
    return g;
}
test('host, membership and capacity checks', () => {
    const g = lobby(1);
    assert.throws(() => action(g, 0, 'start'));
    assert.throws(() => action(g, 1, 'join', 0, { name: 'PLAYER 0' }));
    action(g, 1, 'join');
    assert.throws(() => action(g, 1, 'start'));
    action(g, 0, 'start');
    assert.throws(() => action(g, 2, 'join'));
    assert.throws(() => action(lobby(64), 64, 'join'));
});
test('one answer per player, partial credit, hidden sequence', () => {
    const g = lobby(2), v = action(g, 0, 'start'), t = v.until;
    assert.deepEqual(action(g, 0, 'poll', t).seq, []);
    const answer = { round: 1, taps: v.seq };
    action(g, 0, 'answer', t, answer);
    assert.throws(() => action(g, 0, 'answer', t, answer));
    action(g, 1, 'answer', t, { round: 1, taps: [v.seq[0], -1, -1] });
    assert.deepEqual(g.players.map(p => p.score), [500, 100]);
});
for (const n of [2, 64])
    test(n + ' players through results and replay', () => {
        const g = lobby(n);
        action(g, 0, 'start');
        let steps = 0;
        while (g.stage !== 'end') {
            assert.ok(++steps < 30);
            const v = action(g, 0, 'poll', g.until);
            if (v.stage === 'final') {
                assert.equal(v.players.filter(p => p.active).length, 4);
                assert.equal(v.players[0].score, 0);
            }
            if (v.stage === 'play') {
                const x = { round: v.round, taps: g.seq };
                if (v.round > 5)
                    assert.throws(() => action(g, 6, 'answer', v.now, x));
                action(g, 1, 'answer', v.now, x);
            }
        }
        assert.equal(g.round, n === 2 ? 5 : 8);
        assert.equal(action(g, 0, 'poll', 999999).players[0].name, 'Player 1');
        assert.equal(action(g, 0, 'reset', 999999).stage, 'lobby');
    });
test('concurrent HTTP joins and simultaneous answers', async (t) => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => server.close());
    let room;
    async function post(action, i, extra = {}) {
        const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/game', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, room, name: 'P' + i, token: ids[i], ...extra }) });
        assert.ok(r.ok);
        return r.json();
    }
    room = (await post('create', 0)).room;
    await Promise.all(ids.slice(1, 64).map((_, i) => post('join', i + 1)));
    const v = await post('start', 0);
    assert.equal(v.players.length, 64);
    await new Promise(resolve => setTimeout(resolve, v.until - Date.now() + 50));
    await Promise.all(ids.slice(0, 64).map((_, i) => post('answer', i, { round: 1, taps: v.seq })));
    assert.ok((await post('poll', 0)).players.every(p => p.score === 500));
});
