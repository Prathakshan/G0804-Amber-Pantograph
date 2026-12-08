
'use strict';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const phaseSelect = $('phase-select');
const pressed = new Set();
const STORAGE_KEY = 'amber-pantograph-progress';
const W = 960;
const H = 540;

const game = {
  phases: [],
  phaseIndex: 0,
  player: { x: 90, y: 460, radius: 9, speed: 205 },
  nodes: [],
  locked: [],
  blocks: [],
  drips: [],
  particles: [],
  elapsed: 0,
  dripClock: 0,
  pulse: 0,
  beltDirection: 1,
  jointFreeze: 0,
  tableOffset: 0,
  traceComplete: false,
  won: false,
  lastTime: 0,
  toastTimer: 0,
  sound: false,
  audio: null,
};

function loadPhases() {
  const files = Array.from({ length: 30 }, (_, index) =>
    `phases/phase-${String(index + 1).padStart(2, '0')}.js`);
  files.reduce((chain, file) => chain.then(() => new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = file;
    tag.onload = resolve;
    tag.onerror = () => reject(new Error(`Unable to load phase data: ${file}`));
    document.head.appendChild(tag);
  })), Promise.resolve()).then(() => {
    if (!Array.isArray(window.AmberPhases) || window.AmberPhases.length !== 30) {
      throw new Error('The expedition must contain exactly 30 phases.');
    }
    game.phases = window.AmberPhases;
    initializeInterface();
    resetPhase();
    requestAnimationFrame(frame);
  }).catch((error) => {
    document.querySelector('.intro').innerHTML = `<p class="error-message">${error.message}</p>`;
    console.error(error);
  });
}

function initializeInterface() {
  game.phases.forEach((phase, index) => {
    const option = document.createElement('option');
    option.value = index;
    option.textContent = `${String(index + 1).padStart(2, '0')} · ${phase.title}`;
    phaseSelect.appendChild(option);
  });
  phaseSelect.addEventListener('change', () => loadPhase(Number(phaseSelect.value)));
  $('restart-button').addEventListener('click', resetPhase);
  $('next-button').addEventListener('click', () => {
    if (game.phaseIndex < game.phases.length - 1) loadPhase(game.phaseIndex + 1);
    else showToast('EXPEDITION COMPLETE · THE WALL REMEMBERS');
  });
  $('sound-button').addEventListener('click', toggleSound);
  document.querySelectorAll('[data-move]').forEach((button) => {
    const direction = button.dataset.move;
    const down = (event) => { event.preventDefault(); pressed.add(direction); };
    const up = () => pressed.delete(direction);
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointerleave', up);
    button.addEventListener('pointercancel', up);
  });
  document.querySelector('[data-action="lock"]').addEventListener('click', lockNode);
  document.querySelector('[data-action="pulse"]').addEventListener('click', activatePulse);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => pressed.clear());
  window.addEventListener('resize', fitCanvas);
  fitCanvas();
}

function fitCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(bounds.width * ratio);
  const height = Math.round(bounds.height * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    ctx.setTransform(width / W, 0, 0, height / H, 0, 0);
  }
}

function onKeyDown(event) {
  const key = event.key.toLowerCase();
  const direction = { w: 'up', arrowup: 'up', a: 'left', arrowleft: 'left',
    s: 'down', arrowdown: 'down', d: 'right', arrowright: 'right' }[key];
  if (direction) {
    event.preventDefault();
    pressed.add(direction);
  }
  if (!event.repeat && key === 'e') lockNode();
  if (!event.repeat && key === ' ') {
    event.preventDefault();
    activatePulse();
  }
  if (!event.repeat && key === 'r') resetPhase();
}

function onKeyUp(event) {
  const key = event.key.toLowerCase();
  const direction = { w: 'up', arrowup: 'up', a: 'left', arrowleft: 'left',
    s: 'down', arrowdown: 'down', d: 'right', arrowright: 'right' }[key];
  if (direction) pressed.delete(direction);
}

function loadPhase(index) {
  if (index < 0 || index >= game.phases.length) return;
  game.phaseIndex = index;
  phaseSelect.value = String(index);
  resetPhase();
}

function resetPhase() {
  const phase = game.phases[game.phaseIndex];
  const points = makePoints(phase);
  game.nodes = points.map((point, index) => ({
    x: point.x, y: point.y,
    x2: 405 + (point.x - 100) * Math.min(phase.scale, 1.9),
    y2: 115 + (point.y - 138) * Math.min(phase.scale, 1.2),
    index,
  }));
  game.locked = [];
  game.blocks = [];
  game.drips = [];
  game.particles = [];
  game.elapsed = 0;
  game.dripClock = 0;
  game.pulse = 0;
  game.beltDirection = 1;
  game.jointFreeze = 0;
  game.tableOffset = 0;
  game.traceComplete = false;
  game.won = false;
  game.player = { x: 90, y: 456, radius: 9, speed: phase.playerSpeed || 205 };
  $('win-overlay').hidden = true;
  $('act-label').textContent = `${phase.act} · ${phase.actTitle}`;
  $('phase-title').textContent = phase.title;
  $('phase-description').textContent = phase.description;
  $('phase-number').textContent = String(game.phaseIndex + 1).padStart(2, '0');
  $('ratio-value').textContent = `1 : ${phase.ratio}`;
  $('node-value').textContent = `0 / ${game.nodes.length}`;
  $('pulse-value').textContent = '0 / 3';
  $('pulse-meter-fill').style.width = '0%';
  $('machine-status').textContent = 'READY';
  $('objective-copy').textContent = phase.objective;
  $('win-heading').textContent = phase.winTitle || 'The wall remembers.';
  $('win-copy').textContent = phase.winCopy || 'The fossil mural glows with amber light.';
  $('next-button').textContent = game.phaseIndex === game.phases.length - 1 ? 'Expedition complete' : 'Next phase →';
  showToast(`PHASE ${String(game.phaseIndex + 1).padStart(2, '0')} · ${phase.title.toUpperCase()}`);
}

function makePoints(phase) {
  const patterns = {
    line: [[.1, .53], [.85, .53]],
    triangle: [[.14, .73], [.5, .15], [.86, .73]],
    square: [[.18, .2], [.82, .2], [.82, .78], [.18, .78]],
    hourglass: [[.15, .16], [.85, .16], [.5, .5], [.15, .84], [.85, .84]],
    diamond: [[.5, .08], [.91, .5], [.5, .92], [.09, .5]],
    spiral: [[.5,.1],[.86,.24],[.88,.62],[.58,.85],[.25,.78],[.16,.48],[.35,.3],[.64,.34],[.68,.56],[.5,.66]],
    rune: [[.13,.2],[.5,.77],[.86,.17],[.63,.88],[.14,.6]],
    gear: [[.5,.08],[.75,.22],[.91,.5],[.74,.77],[.5,.91],[.24,.76],[.09,.5],[.25,.23],[.5,.08]],
    star: [[.5,.04],[.62,.39],[.98,.4],[.69,.61],[.8,.96],[.5,.73],[.2,.96],[.31,.61],[.02,.4],[.38,.39],[.5,.04]],
    ammonite: [[.5,.12],[.78,.2],[.88,.46],[.75,.72],[.48,.83],[.27,.69],[.2,.46],[.35,.3],[.57,.32],[.68,.48],[.6,.62],[.47,.62]],
    gauntlet: [[.08,.77],[.24,.25],[.42,.67],[.59,.17],[.77,.62],[.94,.2]],
  };
  const raw = patterns[phase.shape] || patterns.rune;
  return raw.map(([x, y]) => ({ x: 100 + x * 250, y: 138 + y * 265 }));
}

function lockNode() {
  if (game.won) return;
  if (game.jointFreeze > 0) {
    showToast(`LINKAGE FROZEN · ${Math.ceil(game.jointFreeze)} SECONDS`);
    return;
  }
  const node = game.nodes[game.locked.length];
  if (!node) return;
  if (Math.hypot(game.player.x - node.x, game.player.y - node.y) > 42) {
    showToast('MOVE CLOSER TO THE GLOWING TRACER NODE');
    return;
  }
  game.locked.push(node.index);
  activatePulse();
  if (game.phases[game.phaseIndex].vertexBlocks) {
    game.blocks.push({ x: node.x + 25, y: node.y + 16, w: 18, h: 18, direction: 0, beltIndex: 0, age: 0 });
  }
  addParticles(node.x, node.y, 16);
  playTone(520 + game.locked.length * 45, .09);
  $('node-value').textContent = `${game.locked.length} / ${game.nodes.length}`;
  $('machine-status').textContent = 'ENGAGED';
  if (game.pulse !== 0) showToast(`NODE ${game.locked.length} LOCKED`);
  if (game.locked.length === game.nodes.length) finishTrace();
}

function activatePulse() {
  if (game.won) return;
  game.pulse = (game.pulse + 1) % 3;
  $('pulse-value').textContent = `${game.pulse} / 3`;
  $('pulse-meter-fill').style.width = `${game.pulse * 33.333}%`;
  if (game.pulse === 0) {
    game.beltDirection *= -1;
    game.blocks.forEach((block) => { block.direction = game.beltDirection; });
    showToast('THIRD PULSE · CONVEYORS REVERSED');
    playTone(240, .24);
    if (game.locked.length === game.nodes.length) finishTrace();
  }
}

function finishTrace() {
  const phase = game.phases[game.phaseIndex];
  if (phase.exactMultiple && game.pulse !== 0) {
    showToast('CYCLE OFF-BEAT · ADD ACTIVATIONS TO COMPLETE A 3-PULSE CYCLE');
    return;
  }
  game.traceComplete = true;
  if (phase.exitGate) showToast('CYCLE ALIGNED · REACH THE EXIT GATE');
  else completePhase();
}

function completePhase() {
  if (game.won) return;
  game.won = true;
  $('machine-status').textContent = 'ALIGNED';
  $('win-overlay').hidden = false;
  const progress = Math.max(Number(localStorage.getItem(STORAGE_KEY) || 0), game.phaseIndex + 1);
  localStorage.setItem(STORAGE_KEY, String(progress));
  addParticles(530, 260, 42);
  playTone(740, .35);
}

function update(dt) {
  if (game.won) return;
  const phase = game.phases[game.phaseIndex];
  game.elapsed += dt;
  if (game.jointFreeze > 0) game.jointFreeze = Math.max(0, game.jointFreeze - dt);
  if (phase.movingTable) {
    const offset = Math.sin(game.elapsed * .65) * 62;
    const shift = offset - game.tableOffset;
    game.tableOffset = offset;
    game.nodes.forEach((node) => { node.x += shift; node.x2 += shift * 1.4; });
    game.player.x = Math.max(25, Math.min(W - 25, game.player.x + shift));
  }
  let dx = Number(pressed.has('right')) - Number(pressed.has('left'));
  let dy = Number(pressed.has('down')) - Number(pressed.has('up'));
  if (dx && dy) { dx *= .7071; dy *= .7071; }
  let speed = game.player.speed;
  if (phase.drag && game.player.y > 394 && game.player.x > 115 && game.player.x < 350) speed *= .58;
  if (phase.freezeJoint && game.jointFreeze > 0) { dx = 0; dy = 0; }
  if (game.player.y > 413 && game.player.y < 492) {
    const beltIndex = Math.min(phase.conveyors - 1, Math.floor(Math.max(0, game.player.x - 132) / (790 / phase.conveyors)));
    const beltSpeedFactor = phase.multiSpeed ? (beltIndex % 2 === 0 ? 1.45 : .55) : 1;
    const beltForce = phase.beltForce === undefined ? .3 : phase.beltForce;
    dx += game.beltDirection * beltForce * beltSpeedFactor;
  }
  const nextX = Math.max(25, Math.min(W - 25, game.player.x + dx * speed * dt));
  const nextY = Math.max(95, Math.min(H - 26, game.player.y + dy * speed * dt));
  if (!hitsBlock(nextX, nextY)) {
    game.player.x = nextX;
    game.player.y = nextY;
  } else if (!hitsBlock(nextX, game.player.y)) game.player.x = nextX;
  else if (!hitsBlock(game.player.x, nextY)) game.player.y = nextY;

  game.dripClock += dt;
  if (phase.dripInterval > 0 && game.dripClock >= phase.dripInterval) {
    game.dripClock = 0;
    spawnDrip(phase);
  }
  updateDrips(dt, phase);
  updateBlocks(dt, phase);
  if (game.traceComplete && phase.exitGate
    && Math.hypot(game.player.x - 900, game.player.y - 456) < 30) completePhase();
  game.particles = game.particles.filter((particle) => {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 90 * dt;
    return particle.life > 0;
  });
  if (game.toastTimer > 0 && (game.toastTimer -= dt) <= 0) $('toast').classList.remove('visible');
}

function hitsBlock(x, y) {
  const amberBlocks = game.blocks.some((block) => Math.abs(x - block.x) < block.w / 2 + 11
    && Math.abs(y - block.y) < block.h / 2 + 8);
  const clusters = game.phases[game.phaseIndex].resinCluster || [];
  return amberBlocks || clusters.some((cluster) =>
    Math.hypot(x - cluster.x, y - cluster.y) < cluster.radius + 9);
}

function spawnDrip(phase) {
  const index = Math.floor(Math.random() * phase.dripColumns.length);
  game.drips.push({ x: phase.dripColumns[index], y: 88, speed: phase.dripSpeed, radius: phase.dripSize || 6 });
}

function updateDrips(dt, phase) {
  game.drips.forEach((drip) => {
    drip.y += drip.speed * dt;
    if (!drip.hit && Math.hypot(drip.x - game.player.x, drip.y - game.player.y) < drip.radius + 11) {
      drip.hit = true;
      game.player.x = Math.max(35, game.player.x - 26);
      showToast(phase.freezeJoint ? 'JOINT JAMMED · CLEAR THE DRIP ZONE' : 'AMBER SPLASH · KEEP MOVING');
      if (phase.freezeJoint) game.jointFreeze = 3;
    }
    if (drip.y >= 420 && !drip.hardened) {
      drip.hardened = true;
      const beltIndex = Math.min(phase.conveyors - 1, Math.floor(Math.max(0, drip.x - 132) / (790 / phase.conveyors)));
      game.blocks.push({
        x: drip.x, y: 434, w: phase.blockWidth || 25, h: phase.blockHeight || 26,
        direction: game.beltDirection, beltIndex, age: 0,
      });
      addParticles(drip.x, 420, 6);
    }
  });
  game.drips = game.drips.filter((drip) => drip.y < H + 20);
}

function updateBlocks(dt, phase) {
  game.blocks.forEach((block) => {
    block.age += dt;
    const speedFactor = phase.multiSpeed ? (block.beltIndex % 2 === 0 ? 1.5 : .55) : 1;
    block.x += block.direction * (phase.beltSpeed || 24) * speedFactor * dt;
    if (phase.risingFloor && block.age > 1.5) block.y -= dt * 2;
  });
  game.blocks = game.blocks.filter((block) => block.x > -40 && block.x < W + 40 && block.y < H
    && (!phase.blockLifetime || block.age < phase.blockLifetime));
}

function render() {
  drawCave();
  drawPlatforms(game.phases[game.phaseIndex]);
  drawBlueprint(game.phases[game.phaseIndex]);
  drawBelts(game.phases[game.phaseIndex]);
  drawDrips();
  drawBlocks();
  drawNodes();
  drawPlayer();
  drawParticles();
  drawWorldLabels(game.phases[game.phaseIndex]);
}

function drawCave() {
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, '#30271c');
  gradient.addColorStop(.63, '#211c16');
  gradient.addColorStop(1, '#171512');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255, 174, 66, .035)';
  ctx.beginPath();
  ctx.ellipse(530, 245, 380, 210, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(189, 145, 84, .1)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 108 - 35, 75);
    ctx.lineTo(i * 108 + 15, 20 + (i % 3) * 11);
    ctx.lineTo(i * 108 + 51, 75);
    ctx.stroke();
  }
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(255, 201, 121, ${.06 + (i % 4) * .015})`;
    ctx.fillRect((i * 197 + 31) % W, (i * 113 + 18) % H, i % 9 === 0 ? 2 : 1, 1);
  }
}

function drawPlatforms(phase) {
  ctx.fillStyle = '#171512';
  ctx.fillRect(0, 493, W, 47);
  ctx.fillStyle = '#51412d';
  ctx.fillRect(0, 490, W, 4);
  ctx.fillStyle = '#7b6340';
  ctx.fillRect(0, 490, W, 1);
  if (phase.platforms) phase.platforms.forEach((platform) => {
    ctx.fillStyle = '#51412d';
    ctx.fillRect(platform.x, platform.y, platform.w, 9);
    ctx.fillStyle = '#9b7745';
    ctx.fillRect(platform.x, platform.y, platform.w, 2);
  });
  ctx.fillStyle = '#3a3023';
  ctx.fillRect(67, 123, 292, 306);
  ctx.fillStyle = '#241f18';
  ctx.fillRect(73, 129, 280, 294);
  ctx.strokeStyle = 'rgba(214, 172, 103, .32)';
  ctx.setLineDash([3, 5]);
  ctx.strokeRect(82, 138, 262, 276);
  ctx.setLineDash([]);
}

function drawBlueprint(phase) {
  if (game.nodes.length < 2) return;
  ctx.save();
  ctx.lineWidth = phase.lineWidth || 2;
  ctx.strokeStyle = 'rgba(255, 199, 110, .22)';
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  ctx.moveTo(game.nodes[0].x2, game.nodes[0].y2);
  game.nodes.slice(1).forEach((node) => ctx.lineTo(node.x2, node.y2));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255, 177, 69, .88)';
  ctx.shadowColor = '#f5a13a';
  ctx.shadowBlur = 12;
  if (game.locked.length > 1) {
    ctx.beginPath();
    const first = game.nodes[game.locked[0]];
    ctx.moveTo(first.x2, first.y2);
    game.locked.slice(1).forEach((index) => {
      const node = game.nodes[index];
      ctx.lineTo(node.x2, node.y2);
    });
    ctx.stroke();
  }
  ctx.restore();
}

function drawBelts(phase) {
  for (let belt = 0; belt < phase.conveyors; belt++) {
    const zoneWidth = 790 / phase.conveyors;
    const x = 132 + belt * zoneWidth;
    const width = zoneWidth - 8;
    const y = 436 + belt * 15;
    ctx.fillStyle = '#30281d';
    ctx.fillRect(x, y, width, 15);
    ctx.strokeStyle = 'rgba(220, 159, 73, .36)';
    ctx.strokeRect(x, y, width, 15);
    ctx.fillStyle = phase.beltForce === 0 ? '#76684f' : '#c18a42';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(phase.beltForce === 0 ? '— INACTIVE —'
      : game.beltDirection > 0 ? '› › › › › › ›' : '‹ ‹ ‹ ‹ ‹ ‹ ‹', x + width / 2, y + 12);
  }
  if (phase.gantry) {
    ctx.fillStyle = '#675135';
    ctx.fillRect(400, 86, 420, 5);
    ctx.fillStyle = '#dcad5f';
    ctx.fillRect(560 + Math.sin(game.elapsed) * 80, 90, 8, 24);
  }
  if (phase.pendulum) {
    const bobX = 570 + Math.sin(game.elapsed * 2.2) * 120;
    ctx.strokeStyle = '#b28a50';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(570, 102);
    ctx.lineTo(bobX, 300);
    ctx.stroke();
    ctx.fillStyle = '#efb95d';
    ctx.beginPath();
    ctx.arc(bobX, 300, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  if (phase.variablePivot) {
    ctx.fillStyle = '#ffe0a2';
    ctx.beginPath();
    ctx.arc(385 + Math.sin(game.elapsed * 1.6) * 48, 260, 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDrips() {
  game.drips.forEach((drip) => {
    if (drip.hardened) return;
    const gradient = ctx.createRadialGradient(drip.x - 2, drip.y - 2, 1, drip.x, drip.y, drip.radius + 4);
    gradient.addColorStop(0, '#fff0bd');
    gradient.addColorStop(.35, '#f5ad45');
    gradient.addColorStop(1, 'rgba(194, 109, 29, .1)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(drip.x, drip.y, drip.radius * .72, drip.radius * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawBlocks() {
  const clusters = game.phases[game.phaseIndex].resinCluster || [];
  clusters.forEach((cluster) => {
    const gradient = ctx.createRadialGradient(cluster.x - 8, cluster.y - 8, 2, cluster.x, cluster.y, cluster.radius);
    gradient.addColorStop(0, '#ffdc91');
    gradient.addColorStop(.55, '#bd7733');
    gradient.addColorStop(1, '#51331c');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cluster.x, cluster.y, cluster.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 227, 169, .5)';
    ctx.stroke();
  });
  game.blocks.forEach((block) => {
    const gradient = ctx.createLinearGradient(block.x, block.y - block.h / 2, block.x, block.y + block.h / 2);
    gradient.addColorStop(0, '#ffd780');
    gradient.addColorStop(.32, '#d78a31');
    gradient.addColorStop(1, '#75461f');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(block.x - block.w / 2, block.y - block.h / 2, block.w, block.h, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 229, 169, .45)';
    ctx.stroke();
  });
}

function drawNodes() {
  const phase = game.phases[game.phaseIndex];
  if (phase.twinNodes) {
    game.nodes.forEach((node, index) => {
      ctx.beginPath();
      ctx.arc(930 - node.x, node.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = game.locked.includes(index) ? 'rgba(255, 190, 87, .8)' : 'rgba(255, 190, 87, .25)';
      ctx.fill();
    });
  }
  game.nodes.forEach((node, index) => {
    const locked = game.locked.includes(index);
    const active = index === game.locked.length;
    ctx.beginPath();
    ctx.arc(node.x, node.y, active ? 12 : 7, 0, Math.PI * 2);
    ctx.fillStyle = locked ? '#f5a93f' : active ? 'rgba(255, 211, 125, .32)' : 'rgba(243, 176, 82, .12)';
    ctx.fill();
    ctx.strokeStyle = locked ? '#ffe0a2' : active ? '#f6c66e' : 'rgba(255, 191, 94, .36)';
    ctx.lineWidth = active ? 2 : 1;
    ctx.stroke();
    if (active) {
      ctx.beginPath();
      ctx.arc(node.x, node.y, 18 + Math.sin(game.elapsed * 5) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 202, 105, .42)';
      ctx.stroke();
    }
    ctx.fillStyle = '#efc77f';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(index + 1).padStart(2, '0'), node.x, node.y - 21);
  });
}

function drawPlayer() {
  const { x, y, radius } = game.player;
  ctx.save();
  ctx.shadowColor = '#fff0c1';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#fff0c1';
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#efad48';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(249, 183, 75, .55)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  const node = game.nodes[game.locked.length];
  if (node) ctx.lineTo(node.x, node.y);
  else ctx.lineTo(x + 24, y - 22);
  ctx.stroke();
}

function drawParticles() {
  game.particles.forEach((particle) => {
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = '#ffd17a';
    ctx.fillRect(particle.x, particle.y, 3, 3);
  });
  ctx.globalAlpha = 1;
}

function drawWorldLabels(phase) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(235, 203, 153, .6)';
  ctx.font = '9px monospace';
  ctx.fillText('MINIATURE BLUEPRINT', 82, 118);
  ctx.textAlign = 'right';
  ctx.fillText(`WALL CANVAS · ${phase.ratio}:1`, 876, 118);
  ctx.fillStyle = 'rgba(241, 169, 64, .7)';
  ctx.fillText(`PULSE ${game.pulse}/3`, 882, 155);
  if (game.jointFreeze > 0) {
    ctx.fillStyle = '#ff8e69';
    ctx.fillText(`JOINT FROZEN ${Math.ceil(game.jointFreeze)}s`, 882, 172);
  }
  if (phase.risingFloor) {
    ctx.fillStyle = 'rgba(243, 169, 65, .12)';
    ctx.fillRect(0, 480 - Math.min(42, game.elapsed * 1.4), W, 13);
  }
  if (phase.exitGate && game.traceComplete) {
    ctx.strokeStyle = '#ffc76e';
    ctx.lineWidth = 3;
    ctx.strokeRect(874, 416, 52, 74);
    ctx.fillStyle = 'rgba(255, 195, 92, .16)';
    ctx.fillRect(877, 419, 46, 68);
    ctx.fillStyle = '#ffd17a';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', 900, 407);
  }
}

function addParticles(x, y, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 25 + Math.random() * 110;
    const life = .3 + Math.random() * .65;
    game.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life, maxLife: life });
  }
}

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('visible');
  game.toastTimer = 1.7;
}

function toggleSound() {
  game.sound = !game.sound;
  $('sound-button').classList.toggle('active', game.sound);
  $('sound-button').setAttribute('aria-label', game.sound ? 'Mute sound' : 'Enable sound');
  if (game.sound && !game.audio) game.audio = new (window.AudioContext || window.webkitAudioContext)();
  showToast(game.sound ? 'AMBER CHIMES ENABLED' : 'AMBER CHIMES MUTED');
}

function playTone(frequency, duration) {
  if (!game.sound || !game.audio) return;
  const oscillator = game.audio.createOscillator();
  const gain = game.audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(.055, game.audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, game.audio.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(game.audio.destination);
  oscillator.start();
  oscillator.stop(game.audio.currentTime + duration);
}

function frame(time) {
  const dt = game.lastTime ? Math.min((time - game.lastTime) / 1000, .04) : 0;
  game.lastTime = time;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

loadPhases();
