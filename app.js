const scene = document.querySelector('a-scene');
const catTarget = document.querySelector('#cat-target');
const itemTarget = document.querySelector('#item-target');
const dragonTarget = document.querySelector('#dragon-target');
const catMotion = document.querySelector('#cat-motion');
const catModel = document.querySelector('#cat-model-entity');
const dragonModel = document.querySelector('#dragon-model-entity');
const powerRing = document.querySelector('#power-ring');
const deadFx = document.querySelector('#dead-fx');
const explodeFx = document.querySelector('#explode-fx');
const catStatus = document.querySelector('#cat-status');
const itemStatus = document.querySelector('#item-status');
const dragonStatus = document.querySelector('#dragon-status');
const message = document.querySelector('#message');

const demoMode = new URLSearchParams(location.search).has('demo');
// เก็บสถานะการ์ดแยกกัน ทำให้ส่องใบไหนก่อนก็ได้
const state = { catSeen: false, itemSeen: false, dragonSeen: false };
let powered = false;
let dead = false;
let loadedTargets = 0;
let catParts = [];
let explodeRafId = null;
let fxGroup = null;

function captureCatParts() {
  if (catParts.length > 0 || !catModel) return;
  const meshRoot = catModel.getObject3D('mesh');
  if (!meshRoot) return;

  meshRoot.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(meshRoot.matrixWorld).invert();
  const centerRef = new THREE.Vector3(0, 0.32, 0);

  meshRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const center = obj.geometry.boundingBox
      .getCenter(new THREE.Vector3())
      .applyMatrix4(obj.matrixWorld)
      .applyMatrix4(invRoot);

    const dirRoot = center.sub(centerRef);
    if (dirRoot.lengthSq() < 1e-4) {
      dirRoot.set(0.2, 0.85, 0.5);
    }
    dirRoot.normalize();

    catParts.push({
      mesh: obj,
      origPos: obj.position.clone(),
      origQuat: obj.quaternion.clone(),
      origScale: obj.scale.clone(),
      dirRoot,
      vel: new THREE.Vector3(),
      spinAxis: new THREE.Vector3(0, 1, 0),
      spinSpeed: 0,
    });
  });
}

function clearFxGroup() {
  if (!fxGroup) return;
  fxGroup.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
  if (fxGroup.parent) fxGroup.parent.remove(fxGroup);
  fxGroup = null;
  if (explodeFx) explodeFx.setAttribute('visible', false);
}

function triggerCatExplosion() {
  if (explodeRafId !== null) {
    cancelAnimationFrame(explodeRafId);
    explodeRafId = null;
  }
  clearFxGroup();
  captureCatParts();

  if (catModel) catModel.removeAttribute('animation-mixer');

  const meshRoot = catModel && catModel.getObject3D('mesh');
  const rootQuat = new THREE.Quaternion();
  const parentQuat = new THREE.Quaternion();
  if (meshRoot) {
    meshRoot.updateMatrixWorld(true);
    meshRoot.getWorldQuaternion(rootQuat);
  }

  for (const part of catParts) {
    part.mesh.position.copy(part.origPos);
    part.mesh.quaternion.copy(part.origQuat);
    part.mesh.scale.copy(part.origScale);

    // แปลงทิศทางกระจายจากพิกัดรวมของแมวเข้าสู่พิกัด parent ของแต่ละชิ้น
    const dir = part.dirRoot.clone();
    dir.x += (Math.random() - 0.5) * 0.55;
    dir.y += 0.35 + Math.random() * 0.45;
    dir.z += (Math.random() - 0.5) * 0.55;
    dir.normalize();

    if (meshRoot && part.mesh.parent) {
      part.mesh.parent.getWorldQuaternion(parentQuat);
      const localFromRoot = parentQuat.invert().multiply(rootQuat);
      dir.applyQuaternion(localFromRoot).normalize();
    }

    const dist = 0.65 + Math.random() * 0.65;
    part.vel.copy(dir).multiplyScalar(dist);
    part.spinAxis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    part.spinSpeed = 6 + Math.random() * 8;
  }

  // สร้างแสงวาบ คลื่นกระแทก และเศษสะเก็ด 3D ที่ #explode-fx
  let flashMesh = null;
  let ringMesh = null;
  const particles = [];

  if (explodeFx && explodeFx.object3D) {
    fxGroup = new THREE.Group();

    const flashGeo = new THREE.SphereGeometry(0.18, 16, 12);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffaa22, transparent: true, opacity: 0.95 });
    flashMesh = new THREE.Mesh(flashGeo, flashMat);
    fxGroup.add(flashMesh);

    const ringGeo = new THREE.RingGeometry(0.14, 0.22, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff4d2e, side: THREE.DoubleSide, transparent: true, opacity: 0.95,
    });
    ringMesh = new THREE.Mesh(ringGeo, ringMat);
    fxGroup.add(ringMesh);

    const palette = [0xff7b00, 0xffe066, 0xff2e4c, 0xf5a65b, 0x3a3a44];
    for (let i = 0; i < 28; i++) {
      const geo = i % 2 === 0
        ? new THREE.BoxGeometry(0.055, 0.055, 0.055)
        : new THREE.DodecahedronGeometry(0.038, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length], transparent: true, opacity: 1.0,
      });
      const pMesh = new THREE.Mesh(geo, mat);
      const pDir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.25, Math.random() - 0.5).normalize();
      const speed = 0.75 + Math.random() * 1.15;
      fxGroup.add(pMesh);
      particles.push({
        mesh: pMesh,
        vel: pDir.multiplyScalar(speed),
        rotVel: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
      });
    }

    explodeFx.object3D.add(fxGroup);
    explodeFx.setAttribute('visible', true);
  }

  const startTime = performance.now();
  const spinQuat = new THREE.Quaternion();

  function step(now) {
    if (!dead) return;
    const elapsed = (now - startTime) / 1000;
    const ease = 1 - Math.exp(-3.4 * elapsed);

    for (const part of catParts) {
      part.mesh.position.copy(part.origPos).addScaledVector(part.vel, ease);
      part.mesh.position.y -= 0.16 * ease * ease;
      spinQuat.setFromAxisAngle(part.spinAxis, part.spinSpeed * ease);
      part.mesh.quaternion.copy(part.origQuat).premultiply(spinQuat);
    }

    if (flashMesh) {
      const t = Math.min(elapsed / 0.35, 1);
      const s = 0.6 + t * 5.2;
      flashMesh.scale.setScalar(s);
      flashMesh.material.opacity = Math.max(0, 0.95 * (1 - t));
      flashMesh.visible = t < 1;
    }

    if (ringMesh) {
      const t = Math.min(elapsed / 0.45, 1);
      const s = 0.8 + t * 6.8;
      ringMesh.scale.setScalar(s);
      ringMesh.material.opacity = Math.max(0, 0.95 * (1 - t));
      ringMesh.visible = t < 1;
    }

    const pt = Math.min(elapsed / 0.95, 1);
    for (const p of particles) {
      p.mesh.position.copy(p.vel).multiplyScalar(elapsed);
      p.mesh.position.y -= 0.65 * elapsed * elapsed;
      p.mesh.rotation.set(p.rotVel.x * elapsed, p.rotVel.y * elapsed, p.rotVel.z * elapsed);
      p.mesh.scale.setScalar(Math.max(0.01, 1 - pt * 0.85));
      p.mesh.material.opacity = Math.max(0, 1 - pt);
      p.mesh.visible = pt < 1;
    }

    if (elapsed < 1.4) {
      explodeRafId = requestAnimationFrame(step);
    } else {
      explodeRafId = null;
      clearFxGroup();
    }
  }

  explodeRafId = requestAnimationFrame(step);
}

function resetCatExplosion() {
  if (explodeRafId !== null) {
    cancelAnimationFrame(explodeRafId);
    explodeRafId = null;
  }
  clearFxGroup();

  for (const part of catParts) {
    part.mesh.position.copy(part.origPos);
    part.mesh.quaternion.copy(part.origQuat);
    part.mesh.scale.copy(part.origScale);
  }
  if (catModel) {
    catModel.setAttribute('animation-mixer', 'clip: idle; loop: repeat');
  }
}

if (catModel) {
  if (catModel.getObject3D('mesh')) captureCatParts();
  catModel.addEventListener('model-loaded', () => {
    captureCatParts();
    if (dead) triggerCatExplosion();
  });
}

if (dragonModel) {
  dragonModel.addEventListener('model-error', () => {
    message.textContent = 'โหลดโมเดลมังกรไม่สำเร็จ · ตรวจสอบ assets/dragon.glb';
  });
}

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
  catStatus.textContent = nextDead ? 'ตัวแตกแล้ว 💥' : (state.catSeen ? 'พบแล้ว' : 'ยังไม่พบ');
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
      triggerCatExplosion();
    } else {
      resetCatExplosion();
    }
  }

  if (dead) {
    message.textContent = 'แมวเจอมังกรเพลิง... แมวตัวแตกกระจาย! 💥🐉';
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
    message.textContent = loadedTargets > 0
      ? `ส่องการ์ดแมว การ์ดไอเท็ม หรือการ์ดมังกร (พร้อม ${loadedTargets} การ์ด)`
      : 'ส่องการ์ดแมว การ์ดไอเท็ม หรือการ์ดมังกร';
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
scene.addEventListener('arReady', () => {
  const sys = scene.systems && scene.systems['mindar-image-system'];
  loadedTargets = sys && sys.controller && sys.controller.markerDimensions
    ? sys.controller.markerDimensions.length
    : 0;
  render();
});
scene.addEventListener('arError', () => {
  message.textContent = 'เปิด AR ไม่ได้ · ตรวจสิทธิ์กล้องและพาธไฟล์ .mind';
});
if (!window.isSecureContext) {
  message.textContent = 'เปิดผ่านลิงก์ HTTPS ของ GitHub Pages เพื่อใช้กล้อง';
}
