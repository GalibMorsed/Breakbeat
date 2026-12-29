export const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const draw = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export const code = () => Array.from({ length: 5 }, () => alphabet[draw(32)]).join('');
const check = (ok, msg) => { if (!ok)
    throw Error(msg); };
export function create(cup = false) {
    return { cup: !!cup, players: [], round: 0, stage: 'lobby', until: 0, seq: [] };
}
function begin(g, t) {
    g.stage = 'watch';
    g.round++;
    g.seq = [];
    while (g.seq.length < g.round + 2) {
        let pad = draw(9);
        if (g.seq.at(-1) !== pad)
            g.seq.push(pad);
    }
    for (const p of g.players) {
        p.done = false;
        p.gain = 0;
    }
    g.until = t + 3000 + g.seq.length * 720;
}
function rank(g) { return [...g.players].sort((a, b) => Number(b.active) - Number(a.active) || b.score - a.score || b.perfect - a.perfect); }
function advance(g, t) {
    while (g.until && t >= g.until) {
        if (g.stage === 'watch') {
            g.stage = 'play';
            g.until += 14000;
        }
        else if (g.stage === 'play') {
            g.stage = 'scores';
            g.until += 5500;
        }
        else if (g.round === (g.cup ? 8 : 5)) {
            g.stage = 'end';
            g.until = 0;
        }
        else if (g.stage === 'scores' && g.cup && g.round === 5) {
            const order = rank(g);
            order.forEach((p, i) => { p.active = i < 4; p.qualifier = p.score; if (p.active)
                p.score = p.perfect = 0; });
            g.stage = 'final';
            g.until += 6500;
        }
        else
            begin(g, g.until);
    }
}
export function move(g, q, t = Date.now()) {
    const { token, action } = q;
    check(typeof token === 'string' && /^[a-f0-9-]{36}$/i.test(token), 'Invalid session');
    advance(g, t);
    let p = g.players.find(x => x.token === token);
    if (action === 'join' && !p) {
        const name = String(q.name ?? '').trim();
        check(g.stage === 'lobby', 'Match already started');
        check(name.length && name.length <= 18, 'Enter a name up to 18 characters');
        check(!g.players.some(x => x.name.toLowerCase() === name.toLowerCase()), 'Name taken. Try another.');
        check(g.players.length < 64, 'Room full');
        p = { name, token, score: 0, perfect: 0, active: true, done: false, gain: 0 };
        g.players.push(p);
    }
    check(p, 'Join this room again');
    const host = p === g.players[0];
    if (action === 'start') {
        check(host && g.stage === 'lobby', 'Only the host can start from the lobby');
        check(g.players.length >= (g.cup ? 5 : 2), g.cup ? 'Need 5 players' : 'Need 2 players');
        begin(g, t);
    }
    if (action === 'reset') {
        check(host && g.stage === 'end', 'Finish this match first');
        Object.assign(g, create(g.cup), { players: g.players.map(({ token, name }) => ({ token, name, active: true, score: 0, perfect: 0, gain: 0, done: false })) });
    }
    if (action === 'answer') {
        check(g.stage === 'play' && p.active && q.round === g.round && !p.done, 'Round closed or answer already saved');
        check(Array.isArray(q.taps) && q.taps.length === g.seq.length, 'Incomplete answer');
        const hits = q.taps.filter((v, i) => v === g.seq[i]).length;
        const perfect = hits === g.seq.length;
        p.gain = hits * 100 + (perfect ? 200 : 0);
        p.score += p.gain;
        p.perfect += Number(perfect);
        p.done = true;
    }
    const order = rank(g);
    const players = order.map(({ token: id, ...rest }) => ({ ...rest, me: id === token, host: id === g.players[0].token }));
    return { players, host, stage: g.stage, round: g.round, cup: g.cup, until: g.until, now: t,
        length: g.seq.length, seq: g.stage === 'watch' || g.stage === 'scores' ? g.seq : [] };
}
