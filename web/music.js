// Saltwake soundtrack, second version. Three original tracks written as note patterns and played live.
// Every drum is synthesised below; there are no recordings, loops or samples.
const hz = n => 440 * Math.pow(2, (n - 69) / 12);
// drum rows: X accent, x normal, o ghost, . rest. Two bars each.
const row = s => [...s.replace(/[ |]/g, '')].map(c => ({ X: 1, x: .72, o: .3 })[c] || 0);
const TRACKS = [
  { name: 'Breakwater', bpm: 132, swing: .06, style: 'Layered electronica', about: 'Interlocking patterns of different lengths drift in and out of step over a bouncing bass hook, then a wide lead opens up the bends.',
    kick: row('X...X...X...X... X...X...X...X.x.'), snare: row('....x..o....x... ....x..o.o..x..o'), clap: row('....X.......X... ....X.......X...'),
    hat: row('o.X.o.X.o.X.o.Xo o.X.o.X.o.X.ooXo'), brk: row('x..o..x.o.x..o.. x..o.ox...x.o.oo'),
    prog: [0, 0, -4, 3], key: 38, kind: 'round',
    bass: [[0,0,1],[2,0,1],[3,12,1],[5,0,1],[6,7,1],[8,0,1],[10,0,1],[11,10,1],[13,12,1],[14,7,1], [16,0,1],[18,0,1],[19,12,1],[21,0,1],[22,7,1],[24,3,2],[26,5,1],[27,7,2],[29,10,1],[30,12,1,1]],
    chord: [0,7,10,15], arpA: [0,2,1,3,2,1], arpB: [3,-1,2,3,-1,1,2,-1,3,1], stab: [[0,2],[6,2],[12,1],[22,2]],
    lead: [[0,81,3],[3,79,3],[6,77,2],[8,74,7],[16,77,3],[19,79,3],[22,81,2],[24,84,4],[28,79,4]], lead2: [[0,81,3],[3,79,3],[6,77,2],[8,74,5],[13,72,3],[16,74,6],[22,77,2],[24,79,2],[26,77,2],[28,74,4]] },
  { name: 'Calving Front', bpm: 170, swing: .03, style: 'Breakbeat rush', about: 'Fast, chopped drums with a growling bass that asks a question in the first bar and answers it in the second.',
    kick: row('X..x..x...X..... X..x......X..x..'), snare: row('....X..o.o..X..o ....X..o.o..X.xo'), clap: row('................ ................'),
    hat: row('X.x.X.x.X.x.X.x. X.x.X.xoX.x.X.xx'), brk: row('x.o.x.oxo.x.x.o. x.oox.o.x.xox.oo'),
    prog: [0, 0, 3, -2], key: 28, kind: 'reese',
    bass: [[0,12,3],[3,12,1],[6,24,2,1],[10,15,2],[12,12,1],[14,10,2], [16,12,3],[19,19,1],[22,22,2,1],[26,17,2],[28,15,2],[30,10,2,1]],
    chord: [24,31,34,39], arpA: [0,3,1,2,3], arpB: [2,-1,-1,3,-1,1,-1], stab: [[0,3],[10,2],[19,1],[26,2]],
    lead: [[0,83,4],[4,86,2],[6,83,2],[8,78,6],[16,81,4],[20,79,2],[22,78,2],[24,76,8]], lead2: [[0,83,4],[4,86,2],[6,88,2],[8,86,6],[16,83,4],[20,81,2],[22,78,2],[24,79,4],[28,76,4]] },
  { name: 'Undertow', bpm: 138, swing: .1, style: 'Big beat', about: 'A heavy, swaggering break under a dirty bass riff, with stabs that shout back at it. The loudest course gets the loudest tune.',
    kick: row('X.....x...X..x.. X..x..x...X.....'), snare: row('....X..o....X..o ....X..o.o..X.o.'), clap: row('....x.......x... ....x.......x...'),
    hat: row('x.x.x.x.x.x.x.X. x.x.x.x.x.x.xoX.'), brk: row('X.oox.o.oxo.x.oo X.oxx.o.o.xox.ox'),
    prog: [0, 0, 0, 3], key: 28, kind: 'dirt',
    bass: [[0,12,2],[3,12,1],[4,24,1],[6,15,2,1],[10,12,1],[11,10,1],[12,12,2],[14,17,1],[15,18,1,1], [16,12,2],[19,12,1],[20,24,1],[22,22,2,1],[26,19,1],[27,18,1],[28,17,2,1],[30,15,2]],
    chord: [36,39,43,46], arpA: [0,-1,-1,2,-1,-1,1,-1], arpB: [3,-1,2,-1,-1], stab: [[2,1],[8,1],[9,1],[18,1],[24,2]],
    lead: [[0,76,1],[2,76,1],[3,79,3],[7,74,2],[10,76,4],[24,82,1],[25,81,1],[26,79,2],[28,76,3]], lead2: [[0,76,1],[2,76,1],[3,79,3],[7,83,2],[10,81,3],[14,79,1],[16,76,6],[26,71,1],[27,74,1],[28,76,3]] }
];
// four bars per block. k kick, s snare, h hats, r extra break layer, b bass, c stabs, a and e arpeggios, p pad, l lead, u build-up into the next block
const FORM = ['khau', 'kshb', 'kshbr', 'kshbrc', 'kshbrcau', 'kshbrcal', 'kshbrcael', 'pae', 'pelu', 'kshbrcal', 'kshbrcael', 'khbre', 'kshbrc', 'hbau', 'kshbrcael', 'kshbrcaelu'];

class Music {
  constructor(ctx, i = 0) {
    const c = this.c = ctx, G = v => { const g = c.createGain(); g.gain.value = v; return g; }, F = (type, f, q = .7, gain = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; };
    const chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n[0]; };
    const drive = (k, os = '2x') => { const w = c.createWaveShaper(), a = new Float32Array(1025); for (let j = 0; j < 1025; j++) { const v = j / 512 - 1; a[j] = Math.tanh(v * k) / Math.tanh(k); } w.curve = a; w.oversample = os; return w; };
    const comp = (th, ra, at, re, kn = 6) => { const d = c.createDynamicsCompressor(); d.threshold.value = th; d.ratio.value = ra; d.attack.value = at; d.release.value = re; d.knee.value = kn; return d; };
    this.next = 0; this.out = G(.8); this.tone = F('lowpass', 19000);
    // master: tidy lows, a little air, glue, warmth, limiter
    chain(this.tone, F('highpass', 30), F('peaking', 320, .8, -2), F('highshelf', 6500, .7, 4), comp(-12, 2, .02, .14), G(.80), drive(1.15), G(.86), comp(-3, 20, .001, .06, 0), this.out, c.destination);
    // drums: dry punch plus a crushed copy underneath
    this.dr = G(.86); this.dr.connect(this.tone); this.crush = chain(G(.55), comp(-30, 12, .002, .09), drive(3), F('highpass', 130), F('lowpass', 9000), G(.24), this.tone);
    this.kit = G(1); this.kit.connect(this.dr); this.kit.connect(this.crush);
    this.brkBus = chain(G(.5), F('highpass', 260), drive(2.4), F('peaking', 3200, 1, 3), G(.42), this.kit);
    // everything tonal ducks under the kick
    this.duck = G(1); this.duck.connect(this.tone);
    this.sub = G(.50); this.sub.connect(this.duck);
    this.bus = { dirt: chain(G(1), drive(6), F('peaking', 850, 1.1, 5), F('lowpass', 4200, .6), F('highpass', 95), G(.30), this.duck), reese: chain(G(1), drive(3), F('lowpass', 2600, .6), F('highpass', 90), G(.34), this.duck), round: chain(G(1), drive(1.8), F('highpass', 80), G(.44), this.duck) };
    // space: generated reverb and a bouncing stereo delay
    const len = Math.floor(c.sampleRate * 1.9), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let y = 0; for (let j = 0; j < len; j++) { const u = j / len; y += ((Math.random() * 2 - 1) - y) * (.75 - .6 * u); a[j] = j < c.sampleRate * .014 ? 0 : y * Math.pow(1 - u, 3.2); } }
    const cv = c.createConvolver(); cv.buffer = ir; this.rev = G(.5); chain(this.rev, F('highpass', 320), cv, G(.62), this.duck);
    this.dly = G(.34); this.d1 = c.createDelay(1.5); this.d2 = c.createDelay(1.5); const pl = c.createStereoPanner(), pr = c.createStereoPanner(); pl.pan.value = -.75; pr.pan.value = .75;
    chain(this.dly, F('highpass', 600), this.d1, pl, this.duck); chain(this.d1, this.d2, pr, this.duck); chain(this.d2, F('lowpass', 3800), G(.42), this.d1); chain(this.d2, G(.25), this.rev);
    this.makeKit(); this.track(i);
  }
  track(i) { this.i = i; this.step = 0; this.prev = 0; const s = 60 / TRACKS[i].bpm; this.d1.delayTime.value = s * .75; this.d2.delayTime.value = s * .5; }
  makeKit() {
    const sr = this.c.sampleRate, N = () => Math.random() * 2 - 1, buf = (sec, f) => { const b = this.c.createBuffer(1, Math.floor(sec * sr), sr), a = b.getChannelData(0), n = a.length; for (let j = 0; j < n; j++) a[j] = f(j / sr) * Math.min(1, (n - j) / 200); return b; };
    const osc = () => { let p = 0; return f => Math.sin(p += 6.28318 * f / sr); }, hp = k => { let l = 0; return v => { l += (v - l) * k; return v - l; }; };
    const metal = [2050, 3079, 3691, 4177, 5437, 6223], met = t => metal.reduce((s, f) => s + Math.sign(Math.sin(6.28318 * f * 1.47 * t)), 0) / 6;
    const k1 = osc(), s1 = osc(), s2 = osc(), t1 = osc(), h1 = hp(.45), h2 = hp(.62), h3 = hp(.62), h4 = hp(.5), h5 = hp(.35), h6 = hp(.4);
    this.kitB = {
      kick: buf(.42, t => Math.tanh(2.3 * k1(47 + 120 * Math.exp(-t * 34) + 700 * Math.exp(-t * 260))) * Math.exp(-t * 7.5) * .95 + N() * Math.exp(-t * 420) * .35),
      snare: buf(.34, t => Math.tanh(1.5 * (s1(186 + 90 * Math.exp(-t * 70)) * Math.exp(-t * 21) * .85 + s2(331) * Math.exp(-t * 34) * .4 + h1(N()) * (Math.exp(-t * 15) * .62 + Math.exp(-t * 120) * .6)))),
      clap: buf(.3, t => h5(N()) * (Math.exp(-((t % .011)) * 190) * (t < .033 ? .7 : 0) + (t >= .033 ? Math.exp(-(t - .033) * 19) * .75 : 0))),
      hat: buf(.07, t => (h2(met(t)) * .6 + h4(N()) * .4) * Math.exp(-t * 62)),
      open: buf(.38, t => (h3(met(t)) * .55 + h6(N()) * .4) * Math.exp(-t * 9.5)),
      tom: buf(.4, t => Math.tanh(1.8 * t1(92 + 90 * Math.exp(-t * 18))) * Math.exp(-t * 9)),
      crash: buf(2.4, t => (h2(met(t * .83)) * .3 + h4(N()) * .5) * Math.exp(-t * 1.9)),
      noise: buf(2, () => N())
    };
  }
  hit(k, t, v, to = this.kit, rate = 1, pan = 0) { const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = this.kitB[k]; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); if (pan) { const p = this.c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to); s.start(t); return g; }
  env(t, peak, len, to, att = .003, rel = .03) { const g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.setTargetAtTime(peak * .6, t + att, len * .5 + .01); g.gain.setTargetAtTime(0, t + Math.max(len, att), rel); g.connect(to); return g; }
  osc(type, f, t, end, to, det = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  lp(f, q, to, type = 'lowpass') { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }
  pan(p, to) { const n = this.c.createStereoPanner(); n.pan.value = p; n.connect(to); return n; }
  kick(t, v) { this.hit('kick', t, v); const g = this.duck.gain; g.setValueAtTime(1 - .72 * v, t); g.linearRampToValueAtTime(1, t + .17); }
  bass(t, T, n, len, slide, open) {
    const f = hz(n), e = t + len + .12, from = slide && this.prev ? this.prev : f, k = T.kind, voice = (type, m, to, d) => { const o = this.osc(type, from * m, t, e, to, d); if (slide) o.frequency.exponentialRampToValueAtTime(f * m, t + .06); };
    const g = this.env(t, .46, len * .92, this.bus[k], .003, .018);
    if (k === 'dirt') { const l = this.lp(500, 7, g); l.frequency.setValueAtTime(900 + 2600 * open, t); l.frequency.exponentialRampToValueAtTime(260 + 500 * open, t + .19); voice('sawtooth', 1, l, -9); voice('sawtooth', 1, l, 9); voice('square', .5, l, 0); }
    else if (k === 'reese') { const l = this.lp(400, 4, g); l.frequency.setValueAtTime(380 + 700 * open, t); l.frequency.linearRampToValueAtTime(900 + 1700 * open, t + len * .55); l.frequency.linearRampToValueAtTime(420, t + len + .05); voice('sawtooth', 1, l, -24); voice('sawtooth', 1, l, 22); voice('sawtooth', 2, l, 5); }
    else { const l = this.lp(300, 9, g); l.frequency.setValueAtTime(700 + 2300 * open, t); l.frequency.exponentialRampToValueAtTime(210, t + .15); voice('sawtooth', 1, l, 0); voice('square', 1, l, 7); }
    let s = n; while (s > 40) s -= 12; const so = this.osc('sine', hz(s), t, e, this.env(t, .62, len * .95, this.sub, .006, .02)); this.prev = f;
  }
  play(t0, s) { // one sixteenth note
    const T = TRACKS[this.i], six = 15 / T.bpm, bar = Math.floor(s / 16), k = s % 16, p = s % 32, blk = Math.floor(bar / 4) % FORM.length, on = FORM[blk], has = x => on.includes(x), inB = bar % 4, prog = T.prog[Math.floor(bar / 2) % 4], t = t0 + (k % 2 ? T.swing * six : 0);
    const last = inB === 3, build = has('u') ? (inB * 16 + k) / 64 : 0, gap = has('u') && last && k >= 14, fill = last && k >= 12 && has('s'), rnd = Math.abs(Math.sin(s * 12.9898) * 43758.5) % 1;
    if (gap) return; // a breath before the drop
    if (inB === 0 && k === 0 && s && (has('k') || has('p'))) { this.hit('crash', t, .30, this.kit, 1, .2); if (has('b')) { const o = this.osc('sine', 95, t, t + 1.3, this.env(t, .5, .35, this.sub, .002, .25)); o.frequency.exponentialRampToValueAtTime(31, t + .7); } }
    // drums
    if (has('k') && T.kick[p] && !(fill && k > 13)) this.kick(t, T.kick[p]);
    if (has('s')) { if (T.snare[p]) { const g = this.hit('snare', t, T.snare[p] * 1.3, this.kit, 1 + (rnd - .5) * .03); if (T.snare[p] > .7) { const r = this.c.createGain(); r.gain.value = .13; g.connect(r); r.connect(this.rev); } } if (T.clap[p]) this.hit('clap', t + .004, T.clap[p] * .62); }
    if (has('h') && T.hat[p]) this.hit(T.hat[p] === 1 ? 'open' : 'hat', t, T.hat[p] * (T.hat[p] === 1 ? .6 : .98) * (.85 + rnd * .3), this.kit, .97 + rnd * .06, k % 4 === 2 ? .22 : -.18);
    if (has('h') && k % 2 && has('r')) this.hit('hat', t, .28 + rnd * .18, this.kit, 1.25, .45);
    if (has('r') && T.brk[p]) { const v = T.brk[p], w = (p * 7 + (inB > 1 ? 3 : 0)) % 5; this.hit(w < 2 ? 'snare' : w < 4 ? 'hat' : 'tom', t, v * 1.15, this.brkBus, 1.18 + (w === 1 ? .25 : 0) + rnd * .08, w === 4 ? -.3 : .15); }
    if (fill) { const j = k - 12, alt = blk % 2; this.hit(alt ? 'tom' : 'snare', t, .5 + j * .12, this.kit, alt ? 1.5 - j * .17 : 1 + j * .05, alt ? j * .25 - .4 : 0); if (this.i === 1 || !alt) this.hit('snare', t + six / 2, .3 + j * .1, this.kit, 1.1); }
    // tension: snare roll that doubles, rising noise and pitch
    if (has('u')) { if (inB >= 2 && (inB === 3 || k % 2 === 0)) this.hit('snare', t, .12 + build * .38, this.kit, .9 + build * .5);
      if (s % 64 === 0) { const L = six * 62, g = this.c.createGain(), f = this.lp(400, 2.5, g, 'bandpass'), n = this.c.createBufferSource(); n.buffer = this.kitB.noise; n.loop = true; n.connect(f); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.24, t + L); g.gain.setTargetAtTime(0, t + L, .01); f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(8500, t + L); g.connect(this.duck); n.start(t); n.stop(t + L + .1); } }
    // bass hook; the filter opens over sixteen bars
    const open = .25 + .75 * (.5 - .5 * Math.cos((bar % 32) / 32 * 6.283));
    if (has('b')) for (const [q, n, l, sl] of T.bass) if (q === p && !(fill && k > 13 && this.i !== 2)) this.bass(t, T, T.key + n + prog, l * six * .94, sl, open);
    const ch = T.chord.map(n => T.key + n + prog + (this.i === 0 ? 24 : this.i === 1 ? 12 : 0));
    if (has('c')) for (const [q, l] of T.stab) if (q === p) { const L = l * six * .8, f = this.lp(1200 + 2600 * open, 2.5, this.env(t, .047, L, this.duck, .002, .05)); f.connect(this.dly); f.frequency.setTargetAtTime(700, t + .02, .07); for (const n of ch) for (const d of [-11, 11]) this.osc('sawtooth', hz(n + 12), t, t + L + .3, f, d); }
    // two arpeggios of different lengths, so the pattern keeps shifting
    const pluck = (n, v, pn, wave, bright) => { const f = this.lp(bright, 5, this.env(t, v, .07, this.pan(pn, this.duck), .002, .06)); f.frequency.setTargetAtTime(500, t + .01, .06); const w = this.c.createGain(); w.gain.value = v * 4; f.connect(w); w.connect(this.dly); w.connect(this.rev); this.osc(wave, hz(n), t, t + .4, f, -6); this.osc(wave, hz(n), t, t + .4, f, 6); };
    if (has('a')) { const n = T.arpA[s % T.arpA.length]; if (n >= 0) pluck(ch[n] + 12, .074, s % 2 ? .4 : -.4, 'sawtooth', 900 + 3200 * Math.max(open, build)); }
    if (has('e')) { const n = T.arpB[s % T.arpB.length]; if (n >= 0) pluck(ch[n] + 24, .058, s % 2 ? -.6 : .6, 'square', 1500 + 2500 * open); }
    if (has('p') && k === 0 && bar % 2 === 0) { const L = six * 32, g = this.c.createGain(), f = this.lp(500, .9, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.062, t + .5); g.gain.setValueAtTime(.062, t + L - .25); g.gain.linearRampToValueAtTime(0, t + L + .1); g.connect(this.duck); g.connect(this.rev); f.frequency.setValueAtTime(600 + 500 * inB, t); f.frequency.linearRampToValueAtTime(1500 + 700 * inB, t + L); ch.forEach((n, j) => { for (const d of [-14, 0, 13]) this.osc('sawtooth', hz(n), t, t + L + .15, f, d + j); }); }
    if (has('l')) for (const [q, n, l] of (inB < 2 ? T.lead : T.lead2)) if (q === p) { const L = l * six * .92, dirty = this.i === 2, e = this.env(t, dirty ? .15 : .13, L, this.duck, .008, .06), f = this.lp(dirty ? 2100 : 3400, dirty ? 4 : 1.2, e); const w = this.c.createGain(); w.gain.value = .3; e.connect(w); w.connect(this.dly); w.connect(this.rev);
      const v = this.c.createOscillator(), vg = this.c.createGain(); v.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(L > .3 ? 14 : 0, t + L); v.connect(vg); v.start(t); v.stop(t + L + .3);
      for (const d of [-15, -5, 6, 16]) { const o = this.osc(dirty && d === 6 ? 'square' : 'sawtooth', hz(n) * (dirty ? .84 : .985), t, t + L + .3, f, d); o.frequency.exponentialRampToValueAtTime(hz(n), t + (dirty ? .055 : .025)); vg.connect(o.detune); } }
  }
  pump() { // schedule a little ahead of the clock
    const c = this.c; if (this.next < c.currentTime) this.next = c.currentTime + .06;
    while (this.next < c.currentTime + .25) { this.play(this.next, this.step++); this.next += 15 / TRACKS[this.i].bpm; }
  }
  react(skim, boost) { // low water muffles the mix; a boost opens it right up
    const t = this.c.currentTime; this.tone.frequency.setTargetAtTime(boost > .1 ? 19500 : 19000 * Math.pow(.05, skim), t, .07); this.tone.Q.setTargetAtTime(.7 + skim * 3, t, .1);
    if (boost > .9 && !(this.lb > .9)) { const g = this.c.createGain(), f = this.lp(500, 1.4, g, 'bandpass'), n = this.c.createBufferSource(); n.buffer = this.kitB.noise; n.connect(f); g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .9); f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(7000, t + .5); g.connect(this.tone); n.start(t); n.stop(t + 1); }
    this.lb = boost;
  }
}
