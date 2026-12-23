const cv = document.getElementById('c'), g = cv.getContext('2d');
const T = 16, W = 480, H = 272, ROWS = 17;
let COLS = 80, stage = 1, goal, boss, key, banner, gun, shots = [], cool = 0, armed = false, hearts = [], wait = 0;
let map, foes, items, sparks = [], rockets = [], p, cam = 0, score, coins, lives = 3, time, state = 'title', check, tick = 0, mute = false;
const keys = {};

const NAMES = ['', 'Rintangan 1: musuh musuh ini harus ditaklukan', 'Rintangan 2: cari jalan keluarnya', 'Rintangan 3: lawan monsternya untuk bertemu Cassian', 'Rintangan 4: sebentar lagi sampai di rumah Cassian'];
function build() {
  COLS = [0,80,90,30,80][stage];
  goal = [0,74,86,27,70][stage];
  map = Array.from({length: ROWS}, () => Array(COLS).fill(0));
  const put = (x, y, v) => map[y][x] = v;
  const row = (y, a, b, v) => { for (let x = a; x <= b; x++) put(x, y, v); };
  const pits = [[], [[34,36],[56,59]], [], [], [[22,24],[40,43]]][stage];
  for (let x = 0; x < COLS; x++)
    if (!pits.some(([a,b]) => x >= a && x < b)) put(x,15,1), put(x,16,1);
  let list = [];
  boss = null; key = null; items = []; shots = []; gun = null;
  if (stage === 1) {
    row(11,20,23,2); put(14,11,3); put(21,11,6); put(22,7,3); row(11,46,48,3); put(66,11,3);
    for (const x of [28,62]) for (let y = 13; y < 15; y++) put(x,y,5), put(x+1,y,5);
    list = [18,32,42,50,68];
  }
  if (stage === 2) {
    row(1,0,89,2); row(9,0,89,2);
    for (const a of [29,50]) row(9,a,a+5,0), row(12,a+2,a+3,2);
    for (let y = 10; y < 15; y++) put(40,y,2);
    for (let y = 2; y < 9; y++) put(64,y,2);
    put(12,12,6); key = {x:4*T, y:7*T, w:12, h:16};
    list = [20,70,78];
  }
  if (stage === 3) boss = {x:20*T, y:11*T, w:44, h:44, vx:-1, vy:0, hp:10, inv:0};
  if (stage === 3) gun = {x:7*T, y:14*T, w:14, h:14};
  if (stage === 4) { put(12,11,6); row(11,30,32,3); row(11,50,52,2); list = [16,28,36,47,55,62]; }
  for (let x = 6; x < goal - 4; x += 7) if (stage !== 3 && !map[13][x]) put(x,13,7);
  hearts = [[], [[24,13],[54,13]], [[15,8],[60,13]], [[14,13]], [[35,13]]][stage]
    .map(([x,y]) => ({x:x*T+2, y:y*T+3, w:12, h:11}));
  foes = list.map(x => ({x:x*T, y:14*T, w:14, h:16, vx:-.6, vy:0, dead:0}));
}

// Ucapan saat Maeve mengambil hati (nyawa), bergantian
const UCAPAN = ['Semangat!', 'I love u Cassian', 'Go to my love, Cassian!'];
let giliran = 0, ucapan = '', lamaUcapan = 0;

function spawn() {
  lamaUcapan = 0;
  p = {x:40, y:13*T, w:12, h:18, vx:0, vy:0, big:false, ground:false, face:1, safe:90, happy:0}; armed = false;
  cam = 0; time = 200; banner = 180;
}
function load(n) { stage = n; build(); spawn(); }
function newGame() { score = coins = 0; lives = 5; armed = false; load(1); state = 'play'; }

let ac;
function beep(f, d = .1, type = 'square') {
  if (mute || !ac) return;
  const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f*1.6, t+d);
  v.gain.setValueAtTime(.05, t); v.gain.exponentialRampToValueAtTime(.001, t+d);
  o.connect(v).connect(ac.destination); o.start(); o.stop(t+d);
}

// Lagu latar dari file lagu.mp3 (satu folder dengan index.html). Suara efek tetap pakai beep()
const musik = new Audio('lagu.mp3');
musik.loop = true; musik.volume = .25;   // 0 sampai 1, naikkan kalau lagunya kurang keras
let disentuh = false;                    // browser baru mengizinkan suara setelah ada sentuhan/tombol
function aturLagu() {
  const boleh = disentuh && !mute && state !== 'over' && !portrait.matches && !document.hidden;
  if (!boleh) musik.pause();
  else if (musik.paused) musik.play().catch(() => {});
}
function mulaiLagu() { disentuh = true; aturLagu(); }
addEventListener('pointerup', mulaiLagu);
addEventListener('keydown', mulaiLagu);
document.addEventListener('visibilitychange', aturLagu);

const tileAt = (x,y) => x < 0 || x >= COLS ? 1 : (y < 0 || y >= ROWS ? 0 : map[y][x]);
const solid = v => v > 0 && v < 7;
const hit = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;

function move(o, onHead) {
  for (const axis of ['x','y']) {
    const v = o['v'+axis];
    o[axis] += v;
    if (axis === 'y') o.ground = false;
    for (let ty = Math.floor(o.y/T); ty <= Math.floor((o.y+o.h-.01)/T); ty++)
      for (let tx = Math.floor(o.x/T); tx <= Math.floor((o.x+o.w-.01)/T); tx++) {
        if (!solid(tileAt(tx,ty))) continue;
        if (axis === 'x') {
          o.x = v > 0 ? tx*T - o.w : (tx+1)*T;
          o.hitWall = true;
        } else if (v > 0) { o.y = ty*T - o.h; o.vy = 0; o.ground = true; }
        else if (v < 0) { o.y = (ty+1)*T; o.vy = 0; onHead && onHead(tx,ty); }
      }
  }
}

function bump(x,y) {
  const v = map[y][x];
  if (v === 3) { map[y][x] = 4; coins++; score += 200; beep(880); burst(x*T+8, y*T-8, 12); }
  else if (v === 6) { map[y][x] = 4; items.push({x:x*T+2, y:(y-1)*T, w:12, h:14, vx:1, vy:-2}); beep(300,.25); }
  else if (v === 2 && p.big) { map[y][x] = 0; score += 50; burst(x*T+8, y*T+8, 10, '#c9674a'); beep(120); }
  else beep(90,.05);
  foes.forEach(f => { if (!f.dead && Math.abs(f.x-x*T) < 14 && Math.abs(f.y+f.h-y*T) < 3) f.dead = 30, score += 100; });
}

function grow(big) { const h = big ? 26 : 18; p.y += p.h - h; p.h = h; p.big = big; }

function die() {
  lives--; beep(200,.5,'sawtooth');
  if (lives <= 0) state = 'over'; else load(stage);
}

const portrait = matchMedia('(pointer:coarse) and (orientation:portrait)');
function wide() {              // layar penuh + kunci landscape (kalau browser mendukung)
  if (!matchMedia('(pointer:coarse)').matches || document.fullscreenElement) return;
  try { document.documentElement.requestFullscreen().then(() => screen.orientation.lock('landscape')).catch(() => {}); } catch (e) {}
}
addEventListener('pointerup', wide);
addEventListener('pointerup', () => ac && ac.resume());   // HP: suara baru boleh jalan setelah jari diangkat
portrait.addEventListener('change', () => Object.keys(keys).forEach(k => keys[k] = false));

function update() {
  if (portrait.matches) return;
  tick++;
  if (tick % (state === 'win' || state === 'scene' ? 14 : 45) === 0)
    rockets.push({x:30+Math.random()*420, y:H, top:25+Math.random()*100});
  rockets = rockets.filter(r => { r.y -= 4; if (r.y > r.top) return true; burst(r.x+cam*1, r.y, 36); if (state === 'win') beep(150,.2,'triangle'); return false; });
  sparks = sparks.filter(s => { s.x += s.vx; s.y += s.vy; s.vy += .03; return --s.life > 0; });
  if (state === 'win' || state === 'scene') wait++;
  if (state === 'win') p.y = 15*T - p.h - Math.abs(Math.sin(tick/14))*30;
  if (state !== 'play') return;

  const max = keys.run ? 3.2 : 2;
  const dir = (keys.right?1:0) - (keys.left?1:0);
  if (dir) { p.vx = Math.max(-max, Math.min(max, p.vx + dir*.15)); p.face = dir; }
  else p.vx = Math.abs(p.vx) < .15 ? 0 : p.vx*.85;
  if (keys.jump && !keys.held && p.ground) { p.vy = -6.6; beep(330,.12); }
  keys.held = keys.jump;
  p.vy = Math.min(7, p.vy + (p.vy < 0 && !keys.jump ? .75 : .32));
  move(p, bump);
  cam = Math.max(0, Math.min(p.x - 200, COLS*T - W));
  p.x = Math.max(0, p.x);
  if (banner) banner--;
  if (key && hit(p,key)) { key = null; score += 500; beep(700,.4); }
  if (p.safe) p.safe--;

  for (let ty = Math.floor(p.y/T); ty <= Math.floor((p.y+p.h)/T); ty++)
    for (let tx = Math.floor(p.x/T); tx <= Math.floor((p.x+p.w)/T); tx++)
      if (tileAt(tx,ty) === 7) { map[ty][tx] = 0; coins++; score += 100; beep(990,.07); }

  items = items.filter(i => {
    i.vy += .25; i.hitWall = false; const vx = i.vx; move(i); if (i.hitWall) i.vx = -vx;
    if (!hit(p,i)) return i.y < H;
    if (!p.big) grow(true); score += 1000; beep(520,.3); return false;
  });

  for (const f of foes) {
    if (f.dead) { f.dead--; if (!f.dead) f.gone = true; continue; }
    if (f.x > cam + W + 16) continue;
    f.vy += .3; f.hitWall = false; const vx = f.vx; move(f); if (f.hitWall) f.vx = -vx;
    if (f.y > H) f.gone = true;
    if (!hit(p,f)) continue;
    if (p.vy > 0 && p.y + p.h - f.y < 10) { f.dead = 30; p.vy = keys.jump ? -6 : -4; score += 100; beep(180); }
    else if (!p.safe && !p.happy) {
      if (p.big) { grow(false); p.safe = 90; beep(140,.3); } else return die();
    }
  }
  foes = foes.filter(f => !f.gone);

  if (gun && hit(p,gun)) { gun = null; armed = true; beep(600,.3); }
  if (cool) cool--;
  if (p.happy) p.happy--;
  if (lamaUcapan) lamaUcapan--;
  hearts = hearts.filter(h => {
    if (!hit(p,h) || lives >= 5) return true;   // maksimal 5 nyawa
    lives++; p.happy = 90; ucapan = UCAPAN[giliran++ % UCAPAN.length]; lamaUcapan = 120; burst(p.x+6, p.y, 30, '#ffc94a'); beep(520,.15); beep(780,.35); return false;
  });
  if (keys.fire && armed && !cool) { shots.push({x:p.x+(p.face>0?12:-6), y:p.y+7, w:6, h:4, vx:p.face*5}); cool = 18; beep(420,.08); }
  shots = shots.filter(s => {
    s.x += s.vx;
    if (boss && hit(s,boss)) { damage(); burst(s.x, s.y, 8); return false; }
    return s.x > cam - 8 && s.x < cam + W && !solid(tileAt(Math.floor(s.x/T), Math.floor(s.y/T)));
  });
  if (boss) {
    const b = boss; b.vy += .3; b.hitWall = false; const vx = b.vx; move(b); if (b.hitWall) b.vx = -vx;
    if (b.ground && tick % 100 === 0) b.vy = -6;
    if (b.inv) b.inv--;
    else if (hit(p,b)) {
      if (p.vy > 0 && p.y + p.h - b.y < 18) {
        b.inv = 45; p.vy = -6; p.safe = 40; damage();
      } else if (!p.safe && !p.happy) { if (p.big) { grow(false); p.safe = 90; } else return die(); }
    }
  }
  if (tick % 60 === 0) time--;
  if (p.y > H || time <= 0) return die();
  if (p.x >= goal*T && !boss && !key && (stage !== 2 || p.y > 9*T)) {
    score += time*10; beep(660,.6);
    if (stage < 4) load(stage+1); else { state = 'win'; wait = 0; p.x = goal*T; p.vx = 0; p.face = 1; p.safe = 0; p.ground = true; }
  }
}

function damage() {
  boss.hp--; score += 300; beep(150,.15);
  if (boss.hp <= 0) { burst(boss.x+22, boss.y+22, 60); score += 2000; boss = null; }
}

function burst(x, y, n, color) {
  const c = color || ['#ff5d8f','#ffc94a','#5ef2d6','#b48bff','#fff4d6'][Math.random()*5|0];
  for (let i = 0; i < n; i++) {
    const a = i/n*Math.PI*2, s = .6 + Math.random()*1.4;
    sparks.push({x, y, vx:Math.cos(a)*s, vy:Math.sin(a)*s, life:35+Math.random()*25, c});
  }
}

const rect = (c,x,y,w,h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
function text(s, x, y, size = 10, align = 'left', c = '#fff4d6') {
  g.font = `${size}px Silkscreen, monospace`; g.textAlign = align;
  g.fillStyle = '#000'; g.fillText(s, x+1, y+1); g.fillStyle = c; g.fillText(s, x, y);
}

function background() {
  const sky = g.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,'#070a26'); sky.addColorStop(1,'#3b2a6e');
  g.fillStyle = sky; g.fillRect(0,0,W,H);
  for (let i = 0; i < 60; i++) if ((tick/30+i|0) % 7) rect('#cfd6ff', (i*97)%W, (i*53)%140, 1, 1);
  rect('#fff4d6',404,34,22,22); rect('#1a1b48',398,30,20,20);
  for (let i = 0; i < 16; i++) {           // kota (parallax)
    const x = ((i*46 - (cam||0)*.3) % 736 + 736) % 736 - 46, h = 50 + (i*37)%70;
    rect('#181a45', x, 240-h, 40, h);
    for (let y = 248-h; y < 232; y += 12) for (let k = 5; k < 35; k += 10)
      if ((i+y+k)%3) rect('#e8b45a', x+k, y, 4, 4);
  }
}

function tile(v, x, y) {
  if (v === 1) { rect('#4a3560',x,y,T,T); rect('#2f2244',x+3,y+6,4,3); rect('#2f2244',x+10,y+11,3,3); rect('#7d5f99',x,y,T,3); }
  if (v === 2) { rect('#a94f45',x,y,T,T); rect('#5c2430',x,y+7,T,1); rect('#5c2430',x+8,y,1,7); rect('#5c2430',x+4,y+8,1,8); }
  if (v === 3 || v === 6) { rect('#d83a68',x+1,y+1,14,14); rect('#ffc94a',x+7,y+1,3,14); rect('#ffc94a',x+1,y+6,14,3); rect('#ffc94a',x+4,y,9,2); }
  if (v === 4) { rect('#5a5478',x+1,y+1,14,14); rect('#3a3558',x+4,y+4,8,8); }
  if (v === 5) { rect('#1f8a8a',x,y,T,T); rect('#5ef2d6',x,y,T,2); rect('#12565f',x,y+9,T,2); }
  if (v === 7) { const w = [8,6,2,6][(tick/8|0)%4]; rect('#ffc94a',x+8-w/2,y+2,w,12); rect('#fff4d6',x+7,y+5,2,6); }
}

function hero() {
  if (p.safe % 8 > 3) return;
  const joy = p.happy ? Math.abs(Math.sin(p.happy/7))*7 : 0;    // lompat girang
  const ride = Math.abs(p.vx) > .3 || !p.ground;          // bergerak = naik skateboard
  const b = p.h - 18, m = b/2;
  const foot = p.y + p.h - (ride ? 4 : 0) - joy, top = foot - 24 - b;
  g.save(); g.translate(Math.round(p.x - cam) + 6, 0); g.scale(p.face, 1); // ikut arah hadap
  rect('#1c1620',-6,top,11,4); rect('#1c1620',-6,top+3,4,9);      // rambut sebahu
  rect('#f2c4a0',-2,top+3,7,7); rect('#1c1620',-2,top+3,7,2);      // wajah, poni
  rect('#1c1620',2,top+6,1,2); rect('#ffc94a',-2,top+8,1,2);       // mata, anting
  rect('#b9bcc4',-5,top+10,10,7+m);                               // kaos abu
  rect('#a8323e',-3,top+12,7,2); rect('#2f3a55',-3,top+15,6,1);   // sablon
  rect('#f2c4a0',4,top+13,2,4);                                   // tangan
  rect('#b08d5e',-5,top+17+m,10,3);                               // celana cargo
  rect('#b08d5e',-6,top+20+m,5,2+m); rect('#b08d5e',1,top+20+m,5,2+m);
  rect('#8a6b43',-5,top+19+m,3,2);
  rect('#1f6b4f',-6,foot-2,5,2); rect('#1f6b4f',1,foot-2,6,2);     // sepatu hijau
  rect('#fff4d6',-6,foot-1,5,1); rect('#fff4d6',1,foot-1,6,1);
  if (ride) {                                                     // papan di bawah kaki
    rect('#c98a35',-10,foot,21,2); rect('#c98a35',10,foot-1,2,1); rect('#c98a35',-11,foot-1,2,1);
    rect('#e8e8ee',-8,foot+2,3,2); rect('#e8e8ee',6,foot+2,3,2);
  } else if (state !== 'scene') {                                 // papan dipegang tegak
    rect('#c98a35',7,foot-17,4,17); rect('#8a5a20',8,foot-12,2,6);
    rect('#e8e8ee',11,foot-15,2,3); rect('#e8e8ee',11,foot-5,2,3);
    rect('#f2c4a0',5,foot-18,4,2);
  }
  if (p.happy) {                                                  // tangan terangkat + aura
    rect('#f2c4a0',-8,top+6,2,7); rect('#f2c4a0',6,top+6,2,7);
    for (let i = 0; i < 6; i++) { const a = i + tick/8; rect('#ffc94a', Math.cos(a)*14-1, top+14+Math.sin(a)*16, 2, 2); }
  }
  g.restore();
}

function guy(x, foot) {
  const b = p.h - 18, m = b/2, y = foot - 24 - b; // setinggi si cewek
      rect('#141019',x-1,y,12,4); rect('#141019',x+7,y+3,4,6);                       // rambut hitam
      rect('#f2c4a0',x+1,y+3,7,7); rect('#141019',x+1,y+3,2,4); rect('#141019',x+5,y+3,3,2); // poni belah
      rect('#141019',x+3,y+6,1,2);
      rect('#6f7178',x+1,y+10,8,8+m); rect('#c9a0e0',x+3,y+12,4,1); rect('#ffc94a',x+3,y+14,4,1); rect('#ff5d8f',x+3,y+16,3,1); // kaos bersablon
      rect('#14151c',x-1,y+10,4,8+m); rect('#14151c',x+7,y+10,4,8+m);                 // jaket hitam terbuka
      rect('#d8d8e0',x+4,y+10,2,1); rect('#f2c4a0',x-1,y+17+m,2,2); rect('#f2c4a0',x+9,y+17+m,2,2); rect('#d8d8e0',x-1,y+16+m,2,1); // kalung, tangan, gelang
      rect('#7395b8',x+1,y+18+m,8,2); rect('#7395b8',x+1,y+20+m,3,3+m); rect('#7395b8',x+6,y+20+m,3,3+m); // jeans
      rect('#23222b',x,foot-1,4,1); rect('#23222b',x+6,foot-1,4,1);
}

function bouquet(x, y) {
  rect('#e9d3a8',x+1,y+4,6,4); rect('#e9d3a8',x+3,y+8,2,3);
  rect('#3f8f4f',x,y+2,8,3);
  rect('#ff5d8f',x,y,3,3); rect('#fff4d6',x+3,y-1,3,3); rect('#e0453a',x+5,y+1,3,3);
}

function scene() {
  const t = wait, b = p.h - 18, top = -24 - b;
  const gx = t < 90 ? 40 - t*26/90 : t < 250 ? 14 : Math.max(3, 14 - (t-250)/4);
  p.x = cam - 6; p.y = -p.h; p.vx = 0; p.ground = true; p.face = 1; p.safe = 0; p.happy = 0;
  rect('#2f2244',0,222,W,50);
  g.save(); g.translate(225, 222); g.scale(4, 4);
  hero(); guy(Math.round(gx), 0);
  if (t > 260) {                                            // berpelukan
    rect('#14151c',-4,top+13,10,3); rect('#f2c4a0',-5,top+13,2,3);
    rect('#b9bcc4',3,top+16,6,2); rect('#f2c4a0',9,top+16,2,2);
  }
  bouquet(t < 180 ? Math.round(gx) - 7 : 3, top + (t > 260 ? 19 : 11));
  g.restore();
  const ny = 222 + 4*top - 6;   // nama di atas kepala
  text('Maeve', 238, ny, 10, 'right', '#ff5d8f'); text('Cassian', 232 + gx*4, ny, 10, 'left', '#5ef2d6');
  if (t > 90 && t < 250) text('Cassian: Bunga ini untukmu, amor', W/2, 40, 12, 'center');
  if (t > 290) {
    text('HAPPY NEW YEAR 2027', W/2, 40, 20, 'center', '#ffc94a');
    for (let i = 0; i < 6; i++) { const x = 150 + i*36, y = 120 - (t+i*23)%60; rect('#ff5d8f',x,y,4,4); rect('#ff5d8f',x+6,y,4,4); rect('#ff5d8f',x,y+3,10,3); rect('#ff5d8f',x+3,y+6,4,3); }
  }
  if (t > 360) text('Tekan Enter atau Lompat untuk main lagi', W/2, 264, 10, 'center');
}

function draw() {
  background();
  if (state === 'scene') {
    sparks.forEach(s => rect(s.c, s.x-cam, s.y, 2, 2));
    rockets.forEach(r => rect('#fff4d6', r.x, r.y, 2, 6));
    return scene();
  }
  const sewer = stage === 2 && state !== 'title';
  if (sewer) {
    rect('#14262a',0,0,W,H);
    for (let y = 0; y < H; y += 24) for (let x = -(cam%48) + (y%48); x < W; x += 48) rect('#1d363a',x,y,40,18);
    rect('#2f6f5c',0,234,W,6);
  } else {
    sparks.forEach(s => { g.globalAlpha = Math.min(1, s.life/30); rect(s.c, s.x-cam, s.y, 2, 2); });
    g.globalAlpha = 1;
    rockets.forEach(r => rect('#fff4d6', r.x, r.y, 2, 6));
  }
  if (state !== 'title') {
    for (let y = 0; y < ROWS; y++)
      for (let x = Math.floor(cam/T); x <= (cam+W)/T && x < COLS; x++) tile(map[y][x], x*T-cam, y*T);
    const gx = goal*T - cam;
    if (stage === 1) { rect('#05050c',gx,240,32,8); rect('#8a8fa8',gx-4,238,6,3); rect('#8a8fa8',gx+30,238,6,3); text('Gorong-gorong', gx+16, 226, 8, 'center'); }
    if (stage === 2) {                                        // tangga keluar
      rect('#c9a06a',gx,160,3,80); rect('#c9a06a',gx+13,160,3,80);
      for (let y = 168; y < 240; y += 10) rect('#c9a06a',gx,y,16,3);
      text(key ? 'Terkunci' : 'Keluar', gx+8, 154, 8, 'center');
      if (key) { const x = key.x-cam, y = key.y; rect('#ffc94a',x,y,8,8); rect('#14262a',x+3,y+3,2,2); rect('#ffc94a',x+3,y+8,2,8); rect('#ffc94a',x+5,y+12,4,2); }
    }
    if (stage === 4) {                                        // rumah dan pacarnya
      const hx = gx+40;
      rect('#e8c9a0',hx,170,80,70); for (let i = 0; i < 6; i++) rect('#a94f45',hx-6+i*8,164-i*6,92-i*16,6);
      rect('#6b3f2a',hx+30,206,18,34); rect('#ffe08a',hx+8,184,14,14); rect('#ffe08a',hx+58,184,14,14);
      const gf = state === 'win' ? p.y + p.h : 240;
      guy(gx+20, gf); text('Cassian', gx+19, gf-p.h-12, 8, 'left', '#5ef2d6');
    }
    foes.forEach(f => {
      const x = f.x - cam;
      if (f.dead) return rect('#e0453a', x, f.y+12, 14, 4);
      rect('#e0453a',x+1,f.y+3,12,11); rect('#ffc94a',x+1,f.y+6,12,2);
      rect('#fff',x+3,f.y+9,3,3); rect('#fff',x+8,f.y+9,3,3); rect('#000',x+4,f.y+10,1,2); rect('#000',x+9,f.y+10,1,2);
      rect(tick%10<5?'#ffc94a':'#ff5d8f',x+6,f.y,3,3);
      rect('#2a1a2e',x+(tick%20<10?1:3),f.y+14,4,2); rect('#2a1a2e',x+(tick%20<10?9:7),f.y+14,4,2);
    });
    if (boss && boss.inv % 8 < 4) {
      const x = boss.x-cam, y = boss.y;
      rect('#7a3fb0',x,y+8,44,32); rect('#7a3fb0',x+6,y+2,32,8); rect('#ffc94a',x+4,y-4,6,10); rect('#ffc94a',x+34,y-4,6,10);
      rect('#fff',x+8,y+14,10,9); rect('#fff',x+26,y+14,10,9); rect('#c0152f',x+12,y+17,4,5); rect('#c0152f',x+28,y+17,4,5);
      rect('#22102e',x+10,y+29,24,6); for (let i = 12; i < 32; i += 6) rect('#fff',x+i,y+29,3,3);
      rect('#4a2470',x+4,y+40,12,4); rect('#4a2470',x+28,y+40,12,4);
    }
    if (boss) { text('MONSTER', W/2, 38, 8, 'center'); rect('#22102e',W/2-50,42,100,6); rect('#ff5d8f',W/2-50,42,boss.hp*10,6); }
    items.forEach(i => { const x = i.x-cam; rect('#ffd23f',x+2,i.y,8,11); rect('#5fae4e',x,i.y+8,12,4); });
    if (gun) { const y = gun.y + Math.sin(tick/10)*3; rect('#5ef2d6',gun.x-cam,y+2,14,6); rect('#ffc94a',gun.x-cam+11,y,4,10); rect('#ff5d8f',gun.x-cam+2,y+8,4,6); text('Ambil', gun.x-cam+7, y-4, 8, 'center'); }
    hearts.forEach(h => { const x = h.x-cam, y = h.y + Math.sin(tick/10)*2; rect('#ff5d8f',x+1,y,4,3); rect('#ff5d8f',x+7,y,4,3); rect('#ff5d8f',x,y+2,12,4); rect('#ff5d8f',x+2,y+6,8,2); rect('#ff5d8f',x+4,y+8,4,2); rect('#fff4d6',x+2,y+2,2,2); });
    hero();
    if (state === 'win') text('Maeve', p.x-cam+14, p.y-12, 8, 'right', '#ff5d8f');
    else text('Maeve', p.x-cam+6, p.y-12, 8, 'center', '#ff5d8f');
    if (lamaUcapan && state === 'play') {       // di atas nama, tidak keluar layar
      g.font = '10px Silkscreen, monospace';
      const sisi = g.measureText(ucapan).width/2 + 4;
      text(ucapan, Math.max(sisi, Math.min(W - sisi, p.x-cam+6)), Math.max(24, p.y-26), 10, 'center', '#ffc94a');
    }
    if (armed) { rect('#5ef2d6', p.x-cam+(p.face>0?10:-6), p.y+7, 8, 4); }
    shots.forEach(s => { rect('#ffc94a',s.x-cam,s.y,6,4); rect('#ff5d8f',s.x-cam-s.vx,s.y+1,4,2); });
    text(`SKOR ${score}`, 8, 12); text(`KOIN ${coins}`, 140, 12); text(`NYAWA ${lives}`, 260, 12); text(`WAKTU ${time}`, 472, 12, 10, 'right');
    if (banner && state === 'play') text(NAMES[stage], W/2, 70, 10, 'center', '#ffc94a');
  }
  if (state === 'title') { text('PETUALANGAN', W/2, 122, 34, 'center', '#ffc94a'); text('Maeve harus menemui Cassian sebelum tahun berganti', W/2, 170, 10, 'center'); text('Tekan Enter atau Lompat', W/2, 200, 12, 'center'); }
  if (state === 'win') {
    for (let i = 0; i < 3; i++) { const x = goal*T-cam+10+(i-1)*24, y = 150 - (tick+i*20)%60; rect('#ff5d8f',x,y,4,4); rect('#ff5d8f',x+6,y,4,4); rect('#ff5d8f',x,y+3,10,3); rect('#ff5d8f',x+3,y+6,4,3); }
    text('HAPPY NEW YEAR 2027', W/2, 60, 20, 'center', '#ffc94a'); text(`Akhirnya bertemu. Skor ${score}`, W/2, 82, 10, 'center');
    if (wait > 90) { rect('#ffc94a',W/2-42,94,84,24); rect('#2a2f73',W/2-40,96,80,20); text('PRESS', W/2, 111, 12, 'center'); }
  }
  if (state === 'over') { text('PERMAINAN SELESAI', W/2, 130, 24, 'center', '#ff5d8f'); text('Enter untuk coba lagi', W/2, 156, 10, 'center'); }
}

function press(k, on) {
  if (on) { ac = ac || new AudioContext(); ac.resume(); if ((k === 'jump' || k === 'start') && !keys[k]) {
    if (state === 'title' || state === 'over' || (state === 'scene' && wait > 360)) newGame();
    else if (state === 'win' && wait > 90) { state = 'scene'; wait = 0; beep(660,.4); }
  } }
  if (on && k === 'boss') { newGame(); load(3); }   // jalan pintas untuk tes
  keys[k] = on;
}
const bind = {ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right', Space:'jump', ArrowUp:'jump', KeyW:'jump', ShiftLeft:'run', ShiftRight:'run', Enter:'start', KeyF:'fire', Digit3:'boss'};
for (const [ev, on] of [['keydown',true],['keyup',false]])
  addEventListener(ev, e => { if (on && e.code === 'KeyM') mute = !mute; const k = bind[e.code]; if (k) { e.preventDefault(); press(k, on); } });
document.querySelectorAll('[data-k]').forEach(b => {
  b.onpointerdown = e => { e.preventDefault(); press(b.dataset.k, true); };
  b.onpointerup = b.onpointerleave = b.onpointercancel = () => press(b.dataset.k, false);
});
cv.onpointerdown = () => { press('start', true); press('start', false); };   // klik PRESS
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false));

let last = 0, acc = 0;
const tombolTembak = document.querySelector('[data-k="fire"]');
// 4 polaroid berisi foto asli (bukan digambar di canvas, supaya tidak jadi pixel)
const polaroid = [[112,88,-.2],[128,168,.15],[356,86,.18],[372,166,-.14]].map(([x,y,r], i) => {
  const bingkai = document.createElement('div'), img = new Image();
  bingkai.className = 'polaroid'; img.src = FOTO[i][0]; img.alt = ''; img.style.objectPosition = FOTO[i][1];
  bingkai.append(img); document.body.append(bingkai);
  return {bingkai, x, y, r};
});
function aturPolaroid() {
  const kotak = cv.getBoundingClientRect(), s = cv.clientWidth / W;
  polaroid.forEach((f, i) => {
    const tampil = state === 'scene' && wait > 250 + i*20;
    f.bingkai.style.display = tampil ? 'block' : 'none';
    if (!tampil) return;
    Object.assign(f.bingkai.style, {
      left: kotak.left + cv.clientLeft + f.x*s + 'px', top: kotak.top + cv.clientTop + f.y*s + 'px',
      width: 62*s + 'px', height: 76*s + 'px', padding: 4*s + 'px',
      transform: `translate(-50%,-50%) rotate(${f.r}rad)`
    });
  });
}
(function loop(t = 0) {
  acc += Math.min(100, t - last); last = t;
  while (acc >= 1000/60) { update(); acc -= 1000/60; }
  const bisaTembak = armed && state === 'play';   // tombol Tembak muncul setelah senjata diambil
  tombolTembak.style.visibility = bisaTembak ? 'visible' : 'hidden';
  if (!bisaTembak) keys.fire = false;
  draw(); aturPolaroid(); aturLagu(); requestAnimationFrame(loop);
})();