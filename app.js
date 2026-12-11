const scene = document.querySelector('a-scene');
const catTarget = document.querySelector('#cat-target');
const itemTarget = document.querySelector('#item-target');
const dragonTarget = document.querySelector('#dragon-target');
const catMotion = document.querySelector('#cat-motion');
const catModel = document.querySelector('#cat-model-entity');
const powerRing = document.querySelector('#power-ring');
const deadFx = document.querySelector('#dead-fx');
const catStatus = document.querySelector('#cat-status');
const itemStatus = document.querySelector('#item-status');
const dragonStatus = document.querySelector('#dragon-status');
const message = document.querySelector('#message');

const demoMode = new URLSearchParams(location.search).has('demo');
// เก็บสถานะการ์ดแยกกัน ทำให้ส่องใบไหนก่อนก็ได้
const state = { catSeen: false, itemSeen: false, dragonSeen: false };
let powered = false;
let dead = false;

function shouldPowerCat() {
  return state.catSeen && state.itemSeen;
}

function shouldKillCat() {
  return state.catSeen && state.dragonSeen;
}

function render() {
  // หน้าเดโม (?demo) ใช้เงื่อนไขที่เตรียมไว้ URL ปกติเรียก shouldPowerCat() ที่นิสิตเติม
  const nextDead = shouldKillCat();
  const nextPowered = !nextDead && (demoMode ? state.catSeen && state.itemSeen : shouldPowerCat());
  catStatus.textContent = nextDead ? 'ตายแล้ว 💀' : (state.catSeen ? 'พบแล้ว' : 'ยังไม่พบ');
  itemStatus.textContent = state.itemSeen ? 'พบแล้ว' : 'ยังไม่พบ';
  if (dragonStatus) dragonStatus.textContent = state.dragonSeen ? 'พบแล้ว' : 'ยังไม่พบ';

  if (nextPowered !== powered) {
    powered = nextPowered;
    powerRing.setAttribute('visible', powered);
    message.classList.toggle('powered', powered);

    if (powered) {
      catMotion.setAttribute('animation__power', {
        property: 'position', from: '0 0 0', to: '0 0.12 0',
        dur: 420, dir: 'alternate', loop: true, easing: 'easeInOutSine'
      });
    } else {
      catMotion.removeAttribute('animation__power');
      catMotion.setAttribute('position', '0 0 0');
    }
  }

  if (nextDead !== dead) {
    dead = nextDead;
    if (deadFx) deadFx.setAttribute('visible', dead);
    message.classList.toggle('dead', dead);

    if (dead) {
      if (catModel) catModel.setAttribute('animation-mixer', 'timeScale', 0);
      catMotion.setAttribute('animation__dead', {
        property: 'rotation', from: '0 0 0', to: '18 0 180',
        dur: 380, easing: 'easeInBack'
      });
    } else {
      catMotion.removeAttribute('animation__dead');
      catMotion.setAttribute('rotation', '0 0 0');
      if (catModel) catModel.setAttribute('animation-mixer', 'timeScale', 1);
    }
  }

  if (dead) {
    message.textContent = 'แมวเจอมังกรเพลิง... แมวตายแล้ว! 💀🔥';
  } else if (powered) {
    message.textContent = 'แมวได้พลังปลาเต็มพิกัดแล้ว! ✨';
  } else if (state.dragonSeen) {
    message.textContent = 'พบมังกรเพลิง Nemesis แล้ว! 🐉';
  } else if (state.catSeen && state.itemSeen) {
    message.textContent = 'พบทั้งสองใบแล้ว · เติม TODO ให้แมวตอบสนอง';
  } else if (state.catSeen) {
    message.textContent = 'แมวรอไอเท็ม · ขยับการ์ดไอเท็มเข้ากล้อง';
  } else if (state.itemSeen) {
    message.textContent = 'พบไอเท็ม · ขยับการ์ดแมวเข้ากล้อง';
  } else {
    message.textContent = 'ส่องการ์ดแมว การ์ดไอเท็ม หรือการ์ดมังกร';
  }
}

// key ระบุว่าจะอัปเดต catSeen หรือ itemSeen ตามการ์ดที่ส่งเข้ามา
function watchTarget(target, key) {
  // พบการ์ดใบนี้ ให้ตั้งสถานะเป็น true แล้วตรวจเงื่อนไขทั้งคู่อีกครั้ง
  target.addEventListener('targetFound', () => {
    state[key] = true;
    render();
  });
  // ติดตามการ์ดใบนี้ไม่ได้แล้ว ให้ตั้งสถานะเป็น false แล้วอัปเดตหน้าจอและพลังของแมว
  target.addEventListener('targetLost', () => {
    state[key] = false;
    render();
  });
}

watchTarget(catTarget, 'catSeen');
watchTarget(itemTarget, 'itemSeen');
watchTarget(dragonTarget, 'dragonSeen');
scene.addEventListener('arReady', render);
scene.addEventListener('arError', () => {
  message.textContent = 'เปิด AR ไม่ได้ · ตรวจสิทธิ์กล้องและพาธไฟล์ .mind';
});
if (!window.isSecureContext) {
  message.textContent = 'เปิดผ่านลิงก์ HTTPS ของ GitHub Pages เพื่อใช้กล้อง';
}
