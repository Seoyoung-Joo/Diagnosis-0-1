let mediaRecorder;
let recordedChunks = [];
let recording = false;

let mode = 1;
let cutMode = true;

const PASTEL = [
  "#C9A7B8", "#B7C3B1", "#B8D2C8",
  "#C7C0D9", "#D9C6A5", "#B7B1A6",
  "#BFC7D0", "#B9C45A"
];

const BLACKS = ["#000000", "#111111", "#1A1A1A"];

let settleFrames = 20;
let originalBlocksData = [];

let cell = 24;
let cols, rows;

let blocks = [];
let moveInterval = 10;

let osc, env;
let audioOn = false;
let paused = false;

let bandRows = [8, 14, 22, 30];
let bandDigits = ["0", "2", "4", "8"];

let fallingDigits = [];
let prevTouched = [];
let droppedThisLoop = [];

let diagCount = 0;
let diagStepFrames = 8;
let diagHoldFrames = 180;
let diagHolding = false;
let diagHoldStart = 0;


function setup() {
  createCanvas(888, 888);

  diagStepFrames = 99999;
  moveInterval = 99999;

  setTimeout(() => {
    diagStepFrames = 8;
    moveInterval = 10;
  }, 10000);

  cols = floor(width / cell);
  rows = floor(height / cell);

  textFont("monospace");
  textSize(cell * 0.6);
  textAlign(LEFT, TOP);

  osc = new p5.Oscillator("square");
  env = new p5.Envelope();
  env.setADSR(0.001, 0.03, 0.0, 0.05);
  env.setRange(0.15, 0);
  osc.start();
  osc.amp(0);

  blocks.push(new Block(2, 2, 6, 6));
  blocks.push(new Block(22, 3, 12, 10));
  blocks.push(new Block(10, 10, 8, 8));
  blocks.push(new Block(6, 18, 4, 12));
  blocks.push(new Block(28, 20, 6, 14));
  blocks.push(new Block(14, 26, 10, 8));
  blocks.push(new Block(17, 5, 1, 12));
  blocks.push(new Block(24, 12, 1, 10));
  blocks.push(new Block(8, 8, 1, 10));

  for (let r = 0; r < rows; r++) {
    prevTouched[r] = [];
    droppedThisLoop[r] = [];
    for (let c = 0; c < cols; c++) {
      prevTouched[r][c] = false;
      droppedThisLoop[r][c] = false;
    }
  }

  saveOriginalBlocks();
}


function draw() {
  if (mode === 0) {
    background(245, 238, 226);
    stroke(200, 170, 140);
  } else if (mode === 1) {
    background(200);
    stroke(170);
  } else {
    background("#FFE600");
    stroke(0, 0, 0, 35);
  }

  strokeWeight(1);

  for (let i = 0; i < cols; i++) line(i * cell, 0, i * cell, height);
  for (let j = 0; j < rows; j++) line(0, j * cell, width, j * cell);

  applyDiagonalHitsToBand();
  drawBandRow(8);
  drawBandRow(14);
  drawBandRow(22);
  drawBandRow(30);

  drawDiagonalEllipses();

  if (cutMode) {
    cutBlocksByDiagonal();
    settleFragmentsToRects();
  }

  updateFallingDigits();

  blocks = blocks.filter(b => !b.dead);

  let movedThisFrame = false;
  for (let b of blocks) {
    if (frameCount % moveInterval === 0) {
      let didMove = b.step();
      if (didMove) movedThisFrame = true;
    }
    b.display();
  }

  if (movedThisFrame) playTick();
}


function getBandText(rowIndex) {
  let idx = bandRows.indexOf(rowIndex);
  if (idx === -1) return "";
  return bandDigits[idx].repeat(2);
}

function drawBandRow(rowIndex) {
  let y = rowIndex * cell + cell * 0.5;
  textAlign(CENTER, CENTER);
  textSize(cell * 0.65);
  if (mode === 2) fill(0);
  else if (mode === 0) fill("#743014");
  else fill(40);
  noStroke();
  let txt = getBandText(rowIndex);
  for (let c = 0; c < cols; c++) {
    if (droppedThisLoop[rowIndex][c]) continue;
    text(txt, c * cell + cell * 0.5, y);
  }
  textStyle(NORMAL);
  textSize(cell * 0.6);
  textAlign(LEFT, TOP);
}


function playTick() {
  if (!audioOn) return;
  let f = random([220, 247, 262, 294, 330, 392]);
  osc.freq(f);
  env.play(osc);
}


function isOnDiagonalCell(c, r) {
  if (c < 0 || c >= diagCount) return false;
  return r === (rows - 1 - c);
}


class Block {
  constructor(gx, gy, gw, gh, cells = null) {
    this.gx = gx; this.gy = gy;
    this.gw = gw; this.gh = gh;
    this.dx = -1; this.dy = 1;
    this.col = pickBlockColor();
    this.cells = cells;
    this.baseGX = gx; this.baseGY = gy;
    this.wigX = 0; this.wigY = 0; this.wigTimer = 0;
    this.age = 0; this.dead = false;
  }

  isFragment() { return this.cells !== null; }

  updateWiggle() {
    if (this.wigTimer <= 0) {
      this.wigX = random([-1, 0, 1]);
      this.wigY = 0;
      this.wigTimer = 6;
    } else {
      this.wigTimer--;
      if (this.wigTimer === 1) { this.wigX = 0; this.wigY = 0; }
    }
  }

  step() {
    if (this.isFragment()) {
      this.updateWiggle();
      let sx = this.dx;
      let sy = (frameCount % 3 === 0) ? this.dy : 0;
      let nx = this.gx + sx;
      let ny = this.gy + sy;
      if (nx + this.gw < 0) nx = cols - 1;
      if (nx > cols) nx = -this.gw;
      if (ny > rows) { this.dead = true; return true; }
      this.gx = nx; this.gy = ny;
      this.baseGX = this.gx; this.baseGY = this.gy;
      this.age++;
      return true;
    }

    let sx = this.dx, sy = this.dy;
    if (random() < 0.2) { sx = random([-1,0,1]); sy = random([-1,0,1]); }
    let nx = this.gx + sx;
    let ny = this.gy + sy;
    if (nx + this.gw < 0) nx = cols - 1;
    if (nx > cols) nx = -this.gw;
    if (ny > rows) ny = -this.gh;
    if (ny + this.gh < 0) ny = rows - 1;
    this.gx = nx; this.gy = ny;
    return (sx !== 0 || sy !== 0);
  }

  display() {
    if (this.isFragment()) { this.drawCells(); return; }

    noStroke(); fill(this.col);
    for (let rr = 0; rr < this.gh; rr++) {
      for (let cc = 0; cc < this.gw; cc++) {
        let wc = this.gx + cc, wr = this.gy + rr;
        if (cutMode && isOnDiagonalCell(wc, wr)) continue;
        rect(wc * cell, wr * cell, cell, cell);
      }
    }

    if (mode === 0) stroke("#84592B");
    else if (mode === 1) stroke(255, 255, 255, 100);
    else stroke(255, 255, 255, 85);
    strokeWeight(1);

    for (let rr = 0; rr < this.gh; rr++) {
      for (let cc = 0; cc < this.gw; cc++) {
        let wc = this.gx + cc, wr = this.gy + rr;
        if (cutMode && isOnDiagonalCell(wc, wr)) continue;
        let x = wc * cell, y = wr * cell;
        line(x, y, x+cell, y); line(x, y, x, y+cell);
        line(x+cell, y, x+cell, y+cell); line(x, y+cell, x+cell, y+cell);
      }
    }

    noStroke(); fill(255, 255, 255, 180);
    let d = random(["0","1","2","3","4","5","6","7","8","9"]);
    text(d, this.gx*cell + cell*0.2, this.gy*cell + cell*0.15);
    text(d, this.gx*cell + cell*5,   this.gy*cell + cell*2.5);
  }

  drawCells() {
    noStroke(); fill(this.col);
    for (let p of this.cells) {
      let c = (this.baseGX + this.wigX) + p.c;
      let r = (this.baseGY + this.wigY) + p.r;
      if (cutMode && isOnDiagonalCell(c, r)) continue;
      rect(c*cell, r*cell, cell, cell);
    }

    if (mode === 0) stroke("#84592B");
    else if (mode === 1) stroke(255, 255, 255, 100);
    else stroke(255, 255, 255, 85);
    strokeWeight(1);

    for (let p of this.cells) {
      let c = (this.baseGX + this.wigX) + p.c;
      let r = (this.baseGY + this.wigY) + p.r;
      if (cutMode && isOnDiagonalCell(c, r)) continue;
      let x = c*cell, y = r*cell;
      line(x, y, x+cell, y); line(x, y, x, y+cell);
      line(x+cell, y, x+cell, y+cell); line(x, y+cell, x+cell, y+cell);
    }
  }
}


function drawDiagonalEllipses() {
  let maxDiag = min(cols, rows);
  if (!diagHolding) {
    if (frameCount % diagStepFrames === 0 && diagCount < maxDiag) diagCount++;
    if (diagCount >= maxDiag) { diagHolding = true; diagHoldStart = frameCount; }
  } else {
    if (frameCount - diagHoldStart >= diagHoldFrames) {
      diagCount = 0; diagHolding = false; resetBandLoop();
    }
  }
  for (let i = 0; i < diagCount; i++) {
    let cx = i * cell + cell * 0.5;
    let cy = (rows - 1 - i) * cell + cell * 0.5;
    ellipse(cx, cy, cell * 0.55, cell * 0.55);
  }
}


function pickBlockColor() {
  if (mode === 0) return color(random(PASTEL));
  if (mode === 1) return color(30, 60, 200);
  return color(random(BLACKS));
}


function mousePressed() {
  userStartAudio();
  audioOn = !audioOn;
}

function keyPressed() {
  if (key === "1") mode = 0;
  if (key === "2") mode = 1;
  if (key === "3") mode = 2;
  if (key === "c" || key === "C") cutMode = !cutMode;
  if (key === "r" || key === "R") window.location.reload();
  if (key === "p" || key === "P" || key === " ") {
    paused = !paused;
    if (paused) noLoop();
    else loop();
    return false;
  }

  for (let b of blocks) b.col = pickBlockColor();

  if (key === "s" || key === "S") saveCanvas('diagnosis', 'png');

  if (key === "v" || key === "V") {
    if (!recording) {
      recordedChunks = [];
      userStartAudio();

      let audioCtx = getAudioContext();
      let audioDest = audioCtx.createMediaStreamDestination();
      p5.soundOut.output.connect(audioDest);

      let canvasEl = document.querySelector('canvas');
      let canvasStream = canvasEl.captureStream(30);
      canvasStream.addTrack(audioDest.stream.getAudioTracks()[0]);

      let mimeType = MediaRecorder.isTypeSupported('video/webm; codecs=vp9,opus')
        ? 'video/webm; codecs=vp9,opus'
        : 'video/webm';

      mediaRecorder = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: 256000000 });
      mediaRecorder.ondataavailable = e => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };
      mediaRecorder.onstop = () => {
        p5.soundOut.output.disconnect(audioDest);
        let blob = new Blob(recordedChunks, { type: 'video/webm' });
        let a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'diagnosis.webm';
        a.click();
      };

      mediaRecorder.start();
      recording = true;
      audioOn = true;
      console.log('Recording started');

    } else {
      mediaRecorder.stop();
      recording = false;
      console.log('Recording stopped');
    }
  }
}


function applyDiagonalHitsToBand() {
  let nowTouched = {};
  for (let i = 0; i < diagCount; i++) {
    let c = i, r = (rows - 1) - i;
    if (bandRows.indexOf(r) === -1) continue;
    nowTouched[`${r},${c}`] = true;
    if (!prevTouched[r][c] && !droppedThisLoop[r][c]) {
      spawnFallingDigit(c, r, getBandText(r));
      droppedThisLoop[r][c] = true;
    }
  }
  for (let k = 0; k < bandRows.length; k++) {
    let r = bandRows[k];
    for (let c = 0; c < cols; c++) prevTouched[r][c] = !!nowTouched[`${r},${c}`];
  }
}

function resetBandLoop() {
  for (let k = 0; k < bandRows.length; k++) {
    let r = bandRows[k];
    for (let c = 0; c < cols; c++) {
      droppedThisLoop[r][c] = false;
      prevTouched[r][c] = false;
    }
  }
  fallingDigits = [];
}


function spawnFallingDigit(gc, gr, txt) {
  fallingDigits.push({ x: gc*cell + cell*0.5, y: gr*cell + cell*0.5, vy: 0, txt });
}

function updateFallingDigits() {
  textAlign(CENTER, CENTER);
  textSize(cell * 0.65);
  if (mode === 2) fill(0);
  else if (mode === 0) fill("#743014");
  else fill(40);
  noStroke();
  for (let i = fallingDigits.length - 1; i >= 0; i--) {
    let d = fallingDigits[i];
    d.vy += 0.25; d.y += d.vy;
    text(d.txt, d.x, d.y);
    if (d.y > height + cell) fallingDigits.splice(i, 1);
  }
  textAlign(LEFT, TOP);
  textSize(cell * 0.6);
}


function saveOriginalBlocks() {
  originalBlocksData = blocks.map(b => ({
    gx: b.gx, gy: b.gy, gw: b.gw, gh: b.gh, dx: b.dx, dy: b.dy,
    col: b.col?.levels ? b.col.levels.slice() : null
  }));
}

function restoreOriginalBlocks() {
  blocks = originalBlocksData.map(o => {
    let nb = new Block(o.gx, o.gy, o.gw, o.gh);
    nb.dx = o.dx; nb.dy = o.dy;
    if (o.col) nb.col = color(o.col[0], o.col[1], o.col[2], o.col[3]);
    return nb;
  });
}


function cutBlocksByDiagonal() {
  for (let bi = blocks.length - 1; bi >= 0; bi--) {
    let b = blocks[bi];
    if (b.isFragment && b.isFragment()) continue;
    let hitC = null, hitR = null;
    for (let i = 0; i < diagCount; i++) {
      let c = i, r = (rows - 1) - i;
      if (c >= b.gx && c < b.gx+b.gw && r >= b.gy && r < b.gy+b.gh) {
        hitC = c; hitR = r; break;
      }
    }
    if (hitC === null) continue;
    let pieces = splitBlockCells(b, hitC, hitR);
    if (pieces.length >= 2) { blocks.splice(bi, 1); for (let p of pieces) blocks.push(p); }
  }
}

function splitBlockCells(b, hitC, hitR) {
  let A = [], B = [];
  for (let rr = 0; rr < b.gh; rr++) {
    for (let cc = 0; cc < b.gw; cc++) {
      let wc = b.gx + cc, wr = b.gy + rr;
      if (cutMode && isOnDiagonalCell(wc, wr)) continue;
      let side = (wr - hitR) + (wc - hitC);
      if (side > 0) A.push({c: cc, r: rr});
      else if (side < 0) B.push({c: cc, r: rr});
    }
  }
  if (A.length < 2 || B.length < 2) return [];
  let p1 = new Block(b.gx, b.gy, b.gw, b.gh, A);
  let p2 = new Block(b.gx, b.gy, b.gw, b.gh, B);
  p1.col = p2.col = b.col;
  p1.dx = -3; p1.dy = 1;
  p2.dx =  3; p2.dy = 1;
  p1.baseGX = p2.baseGX = b.gx;
  p1.baseGY = p2.baseGY = b.gy;
  p1.gx -= 1; p2.gx += 1;
  return [p1, p2];
}

function settleFragmentsToRects() {
  for (let i = blocks.length - 1; i >= 0; i--) {
    let b = blocks[i];
    if (!(b.isFragment && b.isFragment())) continue;
    if (b.age < settleFrames) continue;
    let minC=99999, minR=99999, maxC=-99999, maxR=-99999;
    for (let p of b.cells) {
      minC=min(minC,p.c); minR=min(minR,p.r);
      maxC=max(maxC,p.c); maxR=max(maxR,p.r);
    }
    let nb = new Block(b.baseGX+minC, b.baseGY+minR, maxC-minC+1, maxR-minR+1);
    nb.col = b.col; nb.dx = b.dx; nb.dy = b.dy;
    blocks[i] = nb;
  }
}
