const scene = document.querySelector('a-scene');
const catTarget = document.querySelector('#cat-target');
const itemTarget = document.querySelector('#item-target');
const dragonTarget = document.querySelector('#dragon-target');

const catMotion = document.querySelector('#cat-motion');
const catModel = document.querySelector('#cat-model-entity');
const powerRing = document.querySelector('#power-ring');
const deadFx = document.querySelector('#dead-fx');
const explodeFx = document.querySelector('#explode-fx');

const itemMotion = document.querySelector('#item-motion');
const fishModel = document.querySelector('#fish-model-entity');
const fishChompFx = document.querySelector('#fish-chomp-fx');
const fishGodFx = document.querySelector('#fish-god-fx');

const dragonMotion = document.querySelector('#dragon-motion');
const dragonModel = document.querySelector('#dragon-model-entity');
const dragonAura = document.querySelector('#dragon-aura');
const dragonSlashFx = document.querySelector('#dragon-slash-fx');
const dragonExplodeFx = document.querySelector('#dragon-explode-fx');
const dragonDeadFx = document.querySelector('#dragon-dead-fx');

const catStatus = document.querySelector('#cat-status');
const itemStatus = document.querySelector('#item-status');
const dragonStatus = document.querySelector('#dragon-status');
const message = document.querySelector('#message');

const demoMode = new URLSearchParams(location.search).has('demo');
// เก็บสถานะการ์ดแยกกัน ทำให้ส่องใบไหนก่อนก็ได้
const state = { catSeen: false, itemSeen: false, dragonSeen: false };

let currentMode = null;
let loadedTargets = 0;

let catParts = [];
let explodeRafId = null;
let fxGroup = null;

let dragonExplodeRafId = null;
let dragonFxGroup = null;

let slashRafId = null;
let slashFxGroup = null;

let slashTimerId = null;
let smiteTimerId = null;

function clearAnimAttrs(el, names) {
  if (!el) return;
  for (const name of names) {
    el.removeAttribute(name);
  }
}

function disposeGroup(group, hostEl) {
  if (!group) return;
  group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
  if (group.parent) group.parent.remove(group);
  if (hostEl) hostEl.setAttribute('visible', false);
}

// ============================================================
// 1) เก็บชิ้นส่วน 3D ของแมว & ระเบิดแมวตัวแตก (เจอมังกรฟัน)
// ============================================================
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

function clearCatFx() {
  if (explodeRafId !== null) {
    cancelAnimationFrame(explodeRafId);
    explodeRafId = null;
  }
  disposeGroup(fxGroup, explodeFx);
  fxGroup = null;
}

function triggerCatExplosion() {
  clearCatFx();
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

  let flashMesh = null;
  let ringMesh = null;
  const particles = [];

  if (explodeFx && explodeFx.object3D) {
    fxGroup = new THREE.Group();

    flashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffaa22, transparent: true, opacity: 0.95 })
    );
    fxGroup.add(flashMesh);

    ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.22, 28),
      new THREE.MeshBasicMaterial({ color: 0xff4d2e, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
    );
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
    if (currentMode !== 'dragon_kills_cat') return;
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
      flashMesh.scale.setScalar(0.6 + t * 5.2);
      flashMesh.material.opacity = Math.max(0, 0.95 * (1 - t));
      flashMesh.visible = t < 1;
    }

    if (ringMesh) {
      const t = Math.min(elapsed / 0.45, 1);
      ringMesh.scale.setScalar(0.8 + t * 6.8);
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
      clearCatFx();
    }
  }

  explodeRafId = requestAnimationFrame(step);
}

function resetCatParts() {
  clearCatFx();
  for (const part of catParts) {
    part.mesh.position.copy(part.origPos);
    part.mesh.quaternion.copy(part.origQuat);
    part.mesh.scale.copy(part.origScale);
  }
}

// ============================================================
// 2) เอฟเฟกต์มังกรพุ่งฟัน (Dragon Slash Arc)
// ============================================================
function clearDragonSlash() {
  if (slashRafId !== null) {
    cancelAnimationFrame(slashRafId);
    slashRafId = null;
  }
  disposeGroup(slashFxGroup, dragonSlashFx);
  slashFxGroup = null;
}

function triggerDragonSlash() {
  clearDragonSlash();
  if (!dragonSlashFx || !dragonSlashFx.object3D) return;

  slashFxGroup = new THREE.Group();
  const bladeMat = new THREE.MeshBasicMaterial({
    color: 0xff4518, side: THREE.DoubleSide, transparent: true, opacity: 0.95,
  });
  const blade = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 28, Math.PI * 0.85), bladeMat);
  blade.rotation.z = -Math.PI * 0.25;
  slashFxGroup.add(blade);

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffe47a, side: THREE.DoubleSide, transparent: true, opacity: 0.95,
  });
  const core = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.02, 8, 24, Math.PI * 0.78), coreMat);
  core.rotation.z = -Math.PI * 0.22;
  slashFxGroup.add(core);

  const sparks = [];
  for (let i = 0; i < 14; i++) {
    const sMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.035, 0.035),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xff7722 : 0xffe066, transparent: true, opacity: 1 })
    );
    const sVel = new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, 0.3 + Math.random() * 0.6);
    slashFxGroup.add(sMesh);
    sparks.push({ mesh: sMesh, vel: sVel });
  }

  dragonSlashFx.object3D.add(slashFxGroup);
  dragonSlashFx.setAttribute('visible', true);

  const start = performance.now();
  function step(now) {
    const elapsed = (now - start) / 1000;
    const t = Math.min(elapsed / 0.5, 1);

    slashFxGroup.rotation.z = -0.9 + t * 2.1;
    slashFxGroup.scale.setScalar(0.6 + t * 0.95);
    bladeMat.opacity = Math.max(0, 0.95 * (1 - t));
    coreMat.opacity = Math.max(0, 0.95 * (1 - t));

    for (const sp of sparks) {
      sp.mesh.position.copy(sp.vel).multiplyScalar(elapsed);
      sp.mesh.material.opacity = Math.max(0, 1 - t);
    }

    if (t < 1) {
      slashRafId = requestAnimationFrame(step);
    } else {
      clearDragonSlash();
    }
  }
  slashRafId = requestAnimationFrame(step);
}

// ============================================================
// 3) ระเบิดมังกรตัวแตก (เมื่อปลาวิวัฒนาการเป็นพระเจ้า)
// ============================================================
function clearDragonExplosionFx() {
  if (dragonExplodeRafId !== null) {
    cancelAnimationFrame(dragonExplodeRafId);
    dragonExplodeRafId = null;
  }
  disposeGroup(dragonFxGroup, dragonExplodeFx);
  dragonFxGroup = null;
}

function setDragonMeshVisible(visible) {
  if (!dragonModel) return;
  const meshRoot = dragonModel.getObject3D('mesh');
  if (meshRoot) meshRoot.visible = visible;
}

function triggerDragonExplosion() {
  clearDragonExplosionFx();
  setDragonMeshVisible(false);
  if (dragonAura) dragonAura.setAttribute('visible', false);

  if (!dragonExplodeFx || !dragonExplodeFx.object3D) return;
  dragonFxGroup = new THREE.Group();

  // ลำแสงลงทัณฑ์จากฟ้า
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff08a, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.30, 2.2, 16), beamMat);
  beam.position.set(0, 0.45, 0);
  dragonFxGroup.add(beam);

  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffe466, transparent: true, opacity: 0.98 });
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), flashMat);
  dragonFxGroup.add(flash);

  const ringGoldMat = new THREE.MeshBasicMaterial({
    color: 0xffd700, side: THREE.DoubleSide, transparent: true, opacity: 0.95,
  });
  const ringGold = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.25, 32), ringGoldMat);
  dragonFxGroup.add(ringGold);

  const ringFireMat = new THREE.MeshBasicMaterial({
    color: 0xff4518, side: THREE.DoubleSide, transparent: true, opacity: 0.95,
  });
  const ringFire = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.19, 28), ringFireMat);
  dragonFxGroup.add(ringFire);

  // เศษชิ้นส่วนมังกร 42 ชิ้น (หินออบซิเดียน เกล็ดแดง ประกายทอง เปลวไฟ)
  const chunkPalette = [0x26212a, 0x3b2d38, 0xb8291e, 0xff5a1f, 0xffd24c];
  const chunks = [];
  for (let i = 0; i < 42; i++) {
    const r = 0.045 + Math.random() * 0.045;
    let geo;
    if (i % 3 === 0) geo = new THREE.TetrahedronGeometry(r * 1.15, 0);
    else if (i % 3 === 1) geo = new THREE.DodecahedronGeometry(r, 0);
    else geo = new THREE.BoxGeometry(r * 1.4, r * 0.95, r * 1.1);

    const mat = new THREE.MeshStandardMaterial({
      color: chunkPalette[i % chunkPalette.length],
      emissive: i % 5 >= 2 ? chunkPalette[i % chunkPalette.length] : 0x000000,
      emissiveIntensity: i % 5 >= 2 ? 0.55 : 0,
      roughness: 0.45,
      metalness: 0.25,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const origin = new THREE.Vector3(
      (Math.random() - 0.5) * 0.24,
      (Math.random() - 0.5) * 0.30,
      (Math.random() - 0.5) * 0.18
    );
    const dir = new THREE.Vector3(
      Math.random() - 0.5,
      0.15 + Math.random() * 0.75,
      (Math.random() - 0.5) * 0.8 + 0.25
    ).normalize();
    const dist = 0.38 + Math.random() * 0.62;
    dragonFxGroup.add(mesh);
    chunks.push({
      mesh,
      origin,
      disp: dir.multiplyScalar(dist),
      rot: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10),
    });
  }

  dragonExplodeFx.object3D.add(dragonFxGroup);
  dragonExplodeFx.setAttribute('visible', true);

  const start = performance.now();
  function step(now) {
    if (currentMode !== 'fish_god_kills_dragon' && currentMode !== 'god_fish_saves_cat') return;
    const elapsed = (now - start) / 1000;
    const ease = 1 - Math.exp(-3.6 * elapsed);

    const bt = Math.min(elapsed / 0.45, 1);
    beam.scale.set(1 - bt * 0.7, 1 + bt * 0.4, 1 - bt * 0.7);
    beamMat.opacity = Math.max(0, 0.92 * (1 - bt));
    beam.visible = bt < 1;

    const ft = Math.min(elapsed / 0.35, 1);
    flash.scale.setScalar(0.7 + ft * 5.6);
    flashMat.opacity = Math.max(0, 0.98 * (1 - ft));
    flash.visible = ft < 1;

    const rt = Math.min(elapsed / 0.55, 1);
    ringGold.scale.setScalar(0.8 + rt * 6.5);
    ringGoldMat.opacity = Math.max(0, 0.95 * (1 - rt));
    ringGold.visible = rt < 1;

    ringFire.scale.setScalar(0.6 + rt * 5.2);
    ringFireMat.opacity = Math.max(0, 0.95 * (1 - rt));
    ringFire.visible = rt < 1;

    for (const c of chunks) {
      c.mesh.position.copy(c.origin).addScaledVector(c.disp, ease);
      c.mesh.position.y -= 0.14 * ease * ease;
      c.mesh.rotation.set(c.rot.x * ease, c.rot.y * ease, c.rot.z * ease);
    }

    if (elapsed < 1.25) {
      dragonExplodeRafId = requestAnimationFrame(step);
    } else {
      dragonExplodeRafId = null;
    }
  }

  dragonExplodeRafId = requestAnimationFrame(step);
}

function resetDragonExplosion() {
  clearDragonExplosionFx();
  setDragonMeshVisible(true);
  if (dragonAura) dragonAura.setAttribute('visible', true);
  if (dragonDeadFx) dragonDeadFx.setAttribute('visible', false);
}

// ============================================================
// 4) แอนิเมชันปกติ & ต่อสู้ของแต่ละตัว
// ============================================================
function setFishGodGlow(enabled) {
  if (!fishModel) return;
  const meshRoot = fishModel.getObject3D('mesh');
  if (!meshRoot) return;
  meshRoot.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat.emissive) {
        mat.emissive.setHex(enabled ? 0xffc82e : 0x000000);
        mat.emissiveIntensity = enabled ? 0.55 : 0;
        mat.needsUpdate = true;
      }
    }
  });
}

function setCatPose(pose) {
  clearAnimAttrs(catMotion, ['animation__idle', 'animation__power', 'animation__eat', 'animation__eatrot']);
  if (catMotion) {
    catMotion.setAttribute('position', '0 0 0');
    catMotion.setAttribute('rotation', '0 0 0');
  }
  if (powerRing) powerRing.setAttribute('visible', pose === 'eat' || pose === 'celebrate');
  if (deadFx) deadFx.setAttribute('visible', pose === 'dead');

  if (pose === 'dead') return;

  resetCatParts();
  if (catModel) {
    const clip = (pose === 'eat' || pose === 'celebrate') ? 'jump' : 'idle';
    const ts = pose === 'eat' ? 1.35 : 1.0;
    catModel.setAttribute('animation-mixer', `clip: ${clip}; loop: repeat; timeScale: ${ts}`);
  }

  if (!catMotion) return;
  if (pose === 'eat') {
    // แมวกระโดดงับปลาไปข้างหน้าอย่างร่าเริง
    catMotion.setAttribute('animation__eat', {
      property: 'position', from: '0 0 0', to: '0 0.24 0.14',
      dur: 340, dir: 'alternate', loop: true, easing: 'easeOutQuad',
    });
    catMotion.setAttribute('animation__eatrot', {
      property: 'rotation', from: '-8 0 0', to: '18 0 0',
      dur: 340, dir: 'alternate', loop: true, easing: 'easeInOutSine',
    });
  } else if (pose === 'celebrate') {
    catMotion.setAttribute('animation__power', {
      property: 'position', from: '0 0 0', to: '0 0.14 0',
      dur: 380, dir: 'alternate', loop: true, easing: 'easeInOutSine',
    });
  } else {
    // ท่าปกติ: หายใจขยับเบาๆ
    catMotion.setAttribute('animation__idle', {
      property: 'position', from: '0 0 0', to: '0 0.03 0',
      dur: 1200, dir: 'alternate', loop: true, easing: 'easeInOutSine',
    });
  }
}

function setFishPose(pose) {
  clearAnimAttrs(itemMotion, ['animation__idle', 'animation__eaten', 'animation__eatenrot', 'animation__godfloat']);
  clearAnimAttrs(fishModel, ['animation__godscale', 'animation__godpos']);

  if (itemMotion) {
    itemMotion.setAttribute('position', '0 0 0.02');
    itemMotion.setAttribute('rotation', '0 0 0');
    itemMotion.setAttribute('scale', '1 1 1');
  }
  if (fishChompFx) fishChompFx.setAttribute('visible', pose === 'eaten');
  if (fishGodFx) fishGodFx.setAttribute('visible', pose === 'god');

  if (pose === 'god') {
    setFishGodGlow(true);
    if (fishModel) {
      fishModel.setAttribute('animation-mixer', 'clip: swim; loop: repeat; timeScale: 1.5');
      fishModel.setAttribute('animation__godscale', {
        property: 'scale', to: '1.32 1.32 1.32', dur: 420, easing: 'easeOutBack',
      });
      fishModel.setAttribute('animation__godpos', {
        property: 'position', to: '0 0.14 0.34', dur: 420, easing: 'easeOutBack',
      });
    }
    if (itemMotion) {
      itemMotion.setAttribute('animation__godfloat', {
        property: 'position', from: '0 -0.02 0', to: '0 0.08 0.05',
        dur: 900, dir: 'alternate', loop: true, easing: 'easeInOutSine',
      });
    }
  } else if (pose === 'eaten') {
    setFishGodGlow(false);
    if (fishModel) {
      fishModel.setAttribute('scale', '0.72 0.72 0.72');
      fishModel.setAttribute('position', '0 0 0.22');
      fishModel.setAttribute('animation-mixer', 'clip: swim; loop: repeat; timeScale: 2.3');
    }
    if (itemMotion) {
      itemMotion.setAttribute('animation__eaten', {
        property: 'scale', from: '1 1 1', to: '0.72 0.72 0.72',
        dur: 280, dir: 'alternate', loop: true, easing: 'easeInOutQuad',
      });
      itemMotion.setAttribute('animation__eatenrot', {
        property: 'rotation', from: '-10 -14 -12', to: '10 14 12',
        dur: 220, dir: 'alternate', loop: true, easing: 'easeInOutSine',
      });
    }
  } else {
    setFishGodGlow(false);
    if (fishModel) {
      fishModel.setAttribute('scale', '0.72 0.72 0.72');
      fishModel.setAttribute('position', '0 0 0.22');
      fishModel.setAttribute('animation-mixer', 'clip: swim; loop: repeat; timeScale: 1');
    }
    if (itemMotion) {
      itemMotion.setAttribute('animation__idle', {
        property: 'position', from: '-0.03 -0.02 0', to: '0.03 0.03 0.03',
        dur: 1350, dir: 'alternate', loop: true, easing: 'easeInOutSine',
      });
    }
  }
}

function setDragonPose(pose) {
  clearAnimAttrs(dragonMotion, ['animation__idle', 'animation__slash', 'animation__slashrot', 'animation__shudder']);
  if (dragonMotion) {
    dragonMotion.setAttribute('position', '0 0 0');
    dragonMotion.setAttribute('rotation', '0 0 0');
  }

  if (pose === 'smite') return;

  resetDragonExplosion();
  clearDragonSlash();

  if (!dragonMotion) return;
  if (pose === 'slash') {
    dragonMotion.setAttribute('animation__slash', {
      property: 'position', from: '0 -0.04 -0.06', to: '0 0.10 0.20',
      dur: 280, dir: 'alternate', loop: true, easing: 'easeInOutBack',
    });
    dragonMotion.setAttribute('animation__slashrot', {
      property: 'rotation', from: '-12 -18 -8', to: '16 14 10',
      dur: 280, dir: 'alternate', loop: true, easing: 'easeInOutSine',
    });
  } else {
    dragonMotion.setAttribute('animation__idle', {
      property: 'position', from: '0 -0.02 0', to: '0 0.06 0.04',
      dur: 1200, dir: 'alternate', loop: true, easing: 'easeInOutSine',
    });
  }
}

// ============================================================
// 5) ตัวคุมโหมดการต่อสู้เป่ายิ้งฉุบของ 3 การ์ด
// ============================================================
function cancelPendingBattleTimers() {
  if (slashTimerId !== null) {
    clearTimeout(slashTimerId);
    slashTimerId = null;
  }
  if (smiteTimerId !== null) {
    clearTimeout(smiteTimerId);
    smiteTimerId = null;
  }
}

function shouldPowerCat() {
  return state.catSeen && state.itemSeen;
}

function shouldKillCat() {
  return state.catSeen && state.dragonSeen;
}

function shouldFishAscend() {
  return state.itemSeen && state.dragonSeen;
}

function computeMode() {
  if (shouldFishAscend()) {
    return state.catSeen ? 'god_fish_saves_cat' : 'fish_god_kills_dragon';
  }
  if (shouldKillCat()) return 'dragon_kills_cat';
  if (demoMode ? state.catSeen && state.itemSeen : shouldPowerCat()) return 'cat_eats_fish';
  return 'idle';
}

function applyMode(nextMode) {
  if (nextMode === currentMode) return;
  currentMode = nextMode;
  cancelPendingBattleTimers();

  if (nextMode === 'cat_eats_fish') {
    setCatPose('eat');
    setFishPose('eaten');
    setDragonPose('idle');
  } else if (nextMode === 'dragon_kills_cat') {
    setFishPose('idle');
    setDragonPose('slash');
    triggerDragonSlash();
    setCatPose('idle');
    slashTimerId = setTimeout(() => {
      slashTimerId = null;
      if (currentMode !== 'dragon_kills_cat') return;
      if (deadFx) deadFx.setAttribute('visible', true);
      if (powerRing) powerRing.setAttribute('visible', false);
      triggerCatExplosion();
    }, 260);
  } else if (nextMode === 'fish_god_kills_dragon' || nextMode === 'god_fish_saves_cat') {
    setCatPose(nextMode === 'god_fish_saves_cat' ? 'celebrate' : 'idle');
    setFishPose('god');
    setDragonPose('idle');
    if (dragonMotion) {
      dragonMotion.setAttribute('animation__shudder', {
        property: 'position', from: '-0.04 0 0', to: '0.04 0.03 0',
        dur: 65, dir: 'alternate', loop: true,
      });
    }
    smiteTimerId = setTimeout(() => {
      smiteTimerId = null;
      if (currentMode !== 'fish_god_kills_dragon' && currentMode !== 'god_fish_saves_cat') return;
      clearAnimAttrs(dragonMotion, ['animation__idle', 'animation__shudder']);
      if (dragonDeadFx) dragonDeadFx.setAttribute('visible', true);
      triggerDragonExplosion();
    }, 420);
  } else {
    setCatPose('idle');
    setFishPose('idle');
    setDragonPose('idle');
  }
}

function render() {
  const nextMode = computeMode();
  applyMode(nextMode);

  message.classList.toggle('powered', nextMode === 'cat_eats_fish');
  message.classList.toggle('dead', nextMode === 'dragon_kills_cat');
  message.classList.toggle('god', nextMode === 'fish_god_kills_dragon' || nextMode === 'god_fish_saves_cat');

  if (nextMode === 'cat_eats_fish') {
    catStatus.textContent = 'กระโดดกินปลา! 😋';
    itemStatus.textContent = 'โดนแมวงับ! 🐟';
    if (dragonStatus) dragonStatus.textContent = 'ยังไม่พบ';
    message.textContent = 'แมวกระโดดกินปลา! ได้พลังเต็มพิกัด ✨🐱🐟';
  } else if (nextMode === 'dragon_kills_cat') {
    catStatus.textContent = 'โดนฟันตัวแตก! 💥';
    itemStatus.textContent = 'ยังไม่พบ';
    if (dragonStatus) dragonStatus.textContent = 'ฟันแมว! ⚔️🔥';
    message.textContent = 'มังกรเพลิงฟันแมว! แมวตัวแตกกระจาย! ⚔️💥';
  } else if (nextMode === 'fish_god_kills_dragon' || nextMode === 'god_fish_saves_cat') {
    catStatus.textContent = state.catSeen ? 'รอดปลอดภัย! 🎉' : 'ยังไม่พบ';
    itemStatus.textContent = 'ร่างพระเจ้า! 👑✨';
    if (dragonStatus) dragonStatus.textContent = 'โดนฟาดตัวแตก! 💥';
    message.textContent = state.catSeen
      ? 'ปลาวิวัฒนาการเป็นพระเจ้า ฟาดมังกรตัวแตกช่วยแมว! 🐟👑💥'
      : 'ปลาวิวัฒนาการร่างเป็นพระเจ้า! ฟาดมังกรตัวแตกกระจาย! 🐟👑⚡💥';
  } else {
    catStatus.textContent = state.catSeen ? 'พบแล้ว' : 'ยังไม่พบ';
    itemStatus.textContent = state.itemSeen ? 'พบแล้ว' : 'ยังไม่พบ';
    if (dragonStatus) dragonStatus.textContent = state.dragonSeen ? 'พบแล้ว' : 'ยังไม่พบ';

    if (state.catSeen) {
      message.textContent = 'แมวรอไอเท็ม · ขยับการ์ดปลาหรือการ์ดมังกรเข้ากล้อง';
    } else if (state.itemSeen) {
      message.textContent = 'พบปลา · ขยับการ์ดแมวหรือการ์ดมังกรเข้ากล้อง';
    } else if (state.dragonSeen) {
      message.textContent = 'พบมังกรเพลิง Nemesis แล้ว! 🐉';
    } else {
      message.textContent = loadedTargets > 0
        ? `ส่องการ์ดแมว การ์ดปลา หรือการ์ดมังกร (พร้อม ${loadedTargets} การ์ด)`
        : 'ส่องการ์ดแมว การ์ดปลา หรือการ์ดมังกร';
    }
  }
}

// ============================================================
// 6) ผูก event โหลดโมเดลและการจับ Marker
// ============================================================
if (catModel) {
  if (catModel.getObject3D('mesh')) captureCatParts();
  catModel.addEventListener('model-loaded', () => {
    captureCatParts();
    if (currentMode === 'dragon_kills_cat') triggerCatExplosion();
  });
}

if (fishModel) {
  fishModel.addEventListener('model-loaded', () => {
    setFishGodGlow(currentMode === 'fish_god_kills_dragon' || currentMode === 'god_fish_saves_cat');
  });
}

if (dragonModel) {
  dragonModel.addEventListener('model-loaded', () => {
    if (currentMode === 'fish_god_kills_dragon' || currentMode === 'god_fish_saves_cat') {
      setDragonMeshVisible(false);
    }
  });
  dragonModel.addEventListener('model-error', () => {
    message.textContent = 'โหลดโมเดลมังกรไม่สำเร็จ · ตรวจสอบ assets/dragon.glb';
  });
}

function watchTarget(target, key) {
  target.addEventListener('targetFound', () => {
    state[key] = true;
    render();
  });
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
