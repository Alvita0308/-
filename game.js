// =============================================
// 蜜蜂授粉小遊戲
//   佈局：花、蜻蜓、青蔥隨機擺放（不重疊）
//   操作：方向鍵（按住才移動，放開即停）；畫面方向鈕同效
//   上／下／左／右＝往上／往下／往後（左）／往前（右）
//   碰到蜻蜓：持續加速（移動速度隨時間上升）
//   碰到青蔥：持續減速（移動速度隨時間下降）
//   碰到花朵：該朵花上方顯示 ok.png；兩朵都碰到後顯示「授粉成功」
//   音效：移動 click.mp3；碰到蜻蜓 errorse.mp3；碰到青蔥 rightse.mp3；授粉完成 winse.mp3
//   （請解壓 audio-*.zip，將 audio 資料夾放在與 index.html 同一層）
// =============================================

const GAME_W = 960;
const GAME_H = 540;
const FB_X_MAX = 750;

const BEE_W = 110;
const BEE_H = 110;

const FA_W = 120, FA_H = 120;
const FB_W = 130, FB_H = 130;
const DF_W = 100, DF_H = 100;
const ON_W = 90, ON_H = 90;

const COMPANION_GAP = 12;
const OBJECT_MARGIN = 60;
const GROUP_MIN_GAP = 160;
const MAX_TRIES = 600;

/** 蜻蜓、青蔥、兩朵花的碰撞框（佈局完成後寫入） */
const dragonflyRect = { x: 0, y: 0, w: DF_W, h: DF_H };
const onionRect = { x: 0, y: 0, w: ON_W, h: ON_H };
const flowerARect = { x: 0, y: 0, w: FA_W, h: FA_H };
const flowerBRect = { x: 0, y: 0, w: FB_W, h: FB_H };

/** ok 圖示尺寸（與 style.css .flower-ok 一致） */
const OK_W = 52;
const OK_H = 52;
const OK_GAP_ABOVE = 8;

let pollinatedA = false;
let pollinatedB = false;
let successShown = false;

let beeX = 20;
let beeY = (GAME_H - BEE_H) / 2;

/** 移動速度（px／秒） */
let moveSpeed = 120;
const SPEED_MIN = 30;
const SPEED_MAX = 800;
/** 碰到蜻蜓時，每秒增加多少移動速度（px／秒² 概念） */
const SPEED_ACCEL_DRAGONFLY = 160;
/** 碰到青蔥時，每秒減少多少移動速度 */
const SPEED_DECEL_ONION = 360;

const keys = { up: false, down: false, left: false, right: false };

let prevHitDragonfly = false;
let prevHitOnion = false;

/** 教材 audio 壓縮檔解壓後：與 index.html 同層的 audio/ */
const SFX_BASE = 'audio/';
const SFX_BASE_ALT = '上課資源-20260507T055737Z-3-001/上課資源/';
const AUDIO_CLICK = 'click.mp3';
const AUDIO_DRAGON = 'errorse.mp3';
const AUDIO_DRAGON_ALT = 'errose.mp3';
const AUDIO_RIGHT = 'rightse.mp3';
const AUDIO_WIN = 'winse.mp3';
const MOVE_CLICK_INTERVAL_MS = 90;

let clickAudio = null;
let lastMoveClickTs = 0;
let audioUnlocked = false;
let sfxUnlockBound = false;
let missingSfxWarned = false;

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    const ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
}

function bindAudioUnlock() {
  if (sfxUnlockBound) return;
  sfxUnlockBound = true;
  const go = () => unlockAudio();
  window.addEventListener('pointerdown', go, { capture: true, passive: true });
  window.addEventListener('keydown', go, { capture: true, passive: true });
  window.addEventListener('touchstart', go, { capture: true, passive: true });
}

function playOneShot(filename) {
  unlockAudio();
  const bases = [SFX_BASE, SFX_BASE_ALT];
  let bi = 0;
  function tryNextBase() {
    if (bi >= bases.length) {
      if (!missingSfxWarned) {
        missingSfxWarned = true;
        console.warn(
          '[音效] 找不到',
          filename,
          '。請將 audio-*.zip 解壓縮，使路徑存在：audio/' +
            filename +
            '（與 index.html 同一層的 audio 資料夾）。'
        );
      }
      return;
    }
    const a = new Audio(bases[bi] + filename);
    a.volume = 0.88;
    a.addEventListener(
      'error',
      () => {
        bi++;
        tryNextBase();
      },
      { once: true }
    );
    a.play().catch(() => {
      bi++;
      tryNextBase();
    });
  }
  tryNextBase();
}

/** 蜻蜓音效：教材檔名為 errorse.mp3，另嘗試 errose.mp3 */
function playDragonSfx() {
  unlockAudio();
  const bases = [SFX_BASE, SFX_BASE_ALT];
  const names = [AUDIO_DRAGON, AUDIO_DRAGON_ALT];
  function tryAt(bi, ni) {
    if (ni >= names.length) return;
    if (bi >= bases.length) {
      tryAt(0, ni + 1);
      return;
    }
    const a = new Audio(bases[bi] + names[ni]);
    a.volume = 0.88;
    const fail = () => tryAt(bi + 1, ni);
    a.addEventListener('error', fail, { once: true });
    a.play().catch(fail);
  }
  tryAt(0, 0);
}

function playMoveClick(ts) {
  unlockAudio();
  if (!clickAudio) {
    clickAudio = new Audio(SFX_BASE + AUDIO_CLICK);
    clickAudio.preload = 'auto';
    clickAudio.volume = 0.55;
    clickAudio.addEventListener(
      'error',
      () => {
        clickAudio.src = SFX_BASE_ALT + AUDIO_CLICK;
        clickAudio.load();
      },
      { once: true }
    );
  }
  if (ts - lastMoveClickTs < MOVE_CLICK_INTERVAL_MS) return;
  lastMoveClickTs = ts;
  try {
    clickAudio.currentTime = 0;
    clickAudio.play().catch(() => {});
  } catch (_) {}
}

function resetPollinationState() {
  pollinatedA = false;
  pollinatedB = false;
  successShown = false;
  prevHitDragonfly = false;
  prevHitOnion = false;
  document.getElementById('ok-a')?.classList.remove('is-visible');
  document.getElementById('ok-b')?.classList.remove('is-visible');
  document.getElementById('success-overlay')?.classList.remove('is-visible');
}

function layoutFlowerOkBadges(fax, fay, fbx, fby) {
  flowerARect.x = fax;
  flowerARect.y = fay;
  flowerBRect.x = fbx;
  flowerBRect.y = fby;
  const topA = Math.max(2, Math.round(fay - OK_GAP_ABOVE - OK_H));
  const topB = Math.max(2, Math.round(fby - OK_GAP_ABOVE - OK_H));
  placeEl('ok-a', Math.round(fax + FA_W / 2 - OK_W / 2), topA);
  placeEl('ok-b', Math.round(fbx + FB_W / 2 - OK_W / 2), topB);
}

function syncPollinationUI() {
  const okA = document.getElementById('ok-a');
  const okB = document.getElementById('ok-b');
  const overlay = document.getElementById('success-overlay');
  if (okA) okA.classList.toggle('is-visible', pollinatedA);
  if (okB) okB.classList.toggle('is-visible', pollinatedB);
  if (pollinatedA && pollinatedB && !successShown) {
    successShown = true;
    playOneShot(AUDIO_WIN);
    if (overlay) overlay.classList.add('is-visible');
  }
}

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function overlaps(a, b, margin) {
  const m = margin !== undefined ? margin : OBJECT_MARGIN;
  return !(
    a.x + a.w + m <= b.x ||
    b.x + b.w + m <= a.x ||
    a.y + a.h + m <= b.y ||
    b.y + b.h + m <= a.y
  );
}

function placeEl(id, x, y) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.style.bottom = '';
  el.style.right = '';
}

/** 遊戲用 AABB（貼邊即視為碰到） */
function aabbTouch(a, b) {
  return !(
    a.x + a.w <= b.x ||
    b.x + b.w <= a.x ||
    a.y + a.h <= b.y ||
    b.y + b.h <= a.y
  );
}

function renderBee() {
  const bee = document.getElementById('bee');
  if (!bee) return;
  bee.style.left = beeX + 'px';
  bee.style.top = beeY + 'px';
  bee.style.transform = 'none';
}

function initLayout() {
  let fax, fay, dfx, dfy, fbx, fby, onx, ony;
  let success = false;

  for (let t = 0; t < MAX_TRIES; t++) {
    fax = rand(170, 330);
    fay = rand(260, 295);
    const flowerA = { x: fax, y: fay, w: FA_W, h: FA_H };

    dfx = clamp(fax + Math.floor((FA_W - DF_W) / 2), 0, GAME_W - DF_W);
    dfy = fay + FA_H + COMPANION_GAP;
    if (dfy + DF_H > GAME_H) continue;
    const dragonfly = { x: dfx, y: dfy, w: DF_W, h: DF_H };
    if (overlaps(flowerA, dragonfly, 0)) continue;

    const groupA_right = Math.max(fax + FA_W, dfx + DF_W);
    const fbxMin = groupA_right + GROUP_MIN_GAP;
    const fbxMax = FB_X_MAX - FB_W;
    if (fbxMin > fbxMax) continue;

    fbx = rand(fbxMin, fbxMax);
    fby = rand(260, 295);
    const flowerB = { x: fbx, y: fby, w: FB_W, h: FB_H };

    onx = clamp(fbx + Math.floor((FB_W - ON_W) / 2), 0, GAME_W - ON_W);
    ony = fby + FB_H + COMPANION_GAP;
    if (ony + ON_H > GAME_H) continue;
    const onion = { x: onx, y: ony, w: ON_W, h: ON_H };

    const all = [flowerA, dragonfly, flowerB, onion];
    let valid = true;
    outer: for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        if (overlaps(all[i], all[j])) {
          valid = false;
          break outer;
        }
      }
    }

    if (valid) {
      success = true;
      break;
    }
  }

  if (!success) {
    console.warn('[佈局] 超過嘗試次數，使用預設位置');
    fax = 190;
    fay = 270;
    dfx = 195;
    dfy = 400;
    fbx = 560;
    fby = 270;
    onx = 570;
    ony = 410;
  }

  placeEl('flower-a', fax, fay);
  placeEl('dragonfly', dfx, dfy);
  placeEl('flower-b', fbx, fby);
  placeEl('onion', onx, ony);

  dragonflyRect.x = dfx;
  dragonflyRect.y = dfy;
  onionRect.x = onx;
  onionRect.y = ony;

  layoutFlowerOkBadges(fax, fay, fbx, fby);

  console.log(
    '[佈局完成]',
    `花A(${fax},${fay})`,
    `蜻蜓(${dfx},${dfy})`,
    `| 花B(${fbx},${fby})`,
    `青蔥(${onx},${ony})`
  );
}

/** 僅處理鍵盤方向鍵（不依賴 WASD） */
function bindArrowKey(code, down) {
  if (code === 'ArrowUp') keys.up = down;
  else if (code === 'ArrowDown') keys.down = down;
  else if (code === 'ArrowLeft') keys.left = down;
  else if (code === 'ArrowRight') keys.right = down;
}

function bindControlButton(id, prop) {
  const el = document.getElementById(id);
  if (!el) return;
  const set = (v) => {
    keys[prop] = v;
  };
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    set(true);
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointerup', (e) => {
    set(false);
    try {
      el.releasePointerCapture(e.pointerId);
    } catch (_) {}
  });
  el.addEventListener('pointercancel', () => set(false));
  el.addEventListener('lostpointercapture', () => set(false));
}

function initControls() {
  bindAudioUnlock();
  window.addEventListener('keydown', (e) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
      bindArrowKey(e.code, true);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
      bindArrowKey(e.code, false);
    }
  });
  window.addEventListener('blur', () => {
    keys.up = keys.down = keys.left = keys.right = false;
  });

  bindControlButton('arrow-up', 'up');
  bindControlButton('arrow-down', 'down');
  bindControlButton('arrow-left', 'left');
  bindControlButton('arrow-right', 'right');
}

let lastTs = 0;

function gameLoop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;

  const prevBeeX = beeX;
  const prevBeeY = beeY;

  // 有按方向才移動；沒按時 ix/iy 為 0，蜜蜂停在原地
  // 上＝畫面上方(y 減)、下＝下方(y 加)、左＝往後、右＝往前
  let ix = 0;
  let iy = 0;
  if (keys.up) iy -= 1;
  if (keys.down) iy += 1;
  if (keys.left) ix -= 1;
  if (keys.right) ix += 1;

  const len = Math.hypot(ix, iy);
  if (len > 0) {
    ix /= len;
    iy /= len;
    beeX += ix * moveSpeed * dt;
    beeY += iy * moveSpeed * dt;
  }

  beeX = clamp(beeX, 0, GAME_W - BEE_W);
  beeY = clamp(beeY, 0, GAME_H - BEE_H);

  const dxMove = beeX - prevBeeX;
  const dyMove = beeY - prevBeeY;
  if (len > 0 && dxMove * dxMove + dyMove * dyMove > 0.04) {
    playMoveClick(ts);
  }

  const beeBox = { x: beeX, y: beeY, w: BEE_W, h: BEE_H };
  const hitDragonfly = aabbTouch(beeBox, dragonflyRect);
  const hitOnion = aabbTouch(beeBox, onionRect);

  if (hitDragonfly && !prevHitDragonfly) {
    playDragonSfx();
  }
  prevHitDragonfly = hitDragonfly;

  if (hitOnion && !prevHitOnion) {
    playOneShot(AUDIO_RIGHT);
  }
  prevHitOnion = hitOnion;

  if (hitDragonfly) {
    moveSpeed = clamp(
      moveSpeed + SPEED_ACCEL_DRAGONFLY * dt,
      SPEED_MIN,
      SPEED_MAX
    );
  }
  if (hitOnion) {
    moveSpeed = clamp(
      moveSpeed - SPEED_DECEL_ONION * dt,
      SPEED_MIN,
      SPEED_MAX
    );
  }

  const hitFlowerA = aabbTouch(beeBox, flowerARect);
  const hitFlowerB = aabbTouch(beeBox, flowerBRect);

  if (hitFlowerA) pollinatedA = true;
  if (hitFlowerB) pollinatedB = true;
  syncPollinationUI();

  renderBee();
  requestAnimationFrame(gameLoop);
}

window.addEventListener('DOMContentLoaded', () => {
  bindAudioUnlock();
  resetPollinationState();
  initLayout();
  beeX = 20;
  beeY = (GAME_H - BEE_H) / 2;
  moveSpeed = 120;
  renderBee();
  initControls();
  requestAnimationFrame(gameLoop);
});
