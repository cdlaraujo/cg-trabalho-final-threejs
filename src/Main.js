import { Config } from './Config.js';
import { Input, HUD } from './UI.js';
import { CameraManager } from './CameraManager.js';
import { LevelMap } from './LevelMap.js';
import { Player } from './Player.js';
import { Guardian } from './Guardian.js';

Input.init();
const scene = new THREE.Scene();
scene.background = new THREE.Color(Config.COLORS.background);
scene.fog = new THREE.FogExp2(Config.COLORS.fog, Config.LIGHTS.fogDensity);

// Fontes de iluminação global
const { ambient, hemi, moon } = Config.LIGHTS;
const ambientLight = new THREE.AmbientLight(ambient.color, ambient.intensity);
const hemiLight = new THREE.HemisphereLight(hemi.sky, hemi.ground, hemi.intensity);
const moonLight = new THREE.DirectionalLight(moon.color, moon.intensity);
moonLight.position.set(...moon.pos);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
moonLight.shadow.camera.left = -32;
moonLight.shadow.camera.right = 32;
moonLight.shadow.camera.top = 32;
moonLight.shadow.camera.bottom = -32;
moonLight.shadow.camera.near = 1;
moonLight.shadow.camera.far = 60;
moonLight.shadow.bias = -0.0005;
scene.add(ambientLight, hemiLight, moonLight);

const camera = new THREE.PerspectiveCamera(
  Config.CAMERA.fov,
  window.innerWidth / window.innerHeight,
  Config.CAMERA.near,
  Config.CAMERA.far
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Config.LIGHTS.exposure;
document.body.appendChild(renderer.domElement);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const level = new LevelMap(scene);
level.build();

const player = new Player(scene, level);
const cameraManager = new CameraManager(camera, player, level);

const guardians = [];
function setGuardianCount(count) {
  while (guardians.length > count) {
    const removed = guardians.pop();
    scene.remove(removed.group);
  }
  while (guardians.length < count) {
    const spawn = Config.GUARDIAN.spawns[guardians.length];
    const g = new Guardian(scene, level, player, spawn);
    g.onRelicCollected(level.collectedRelics);
    guardians.push(g);
  }
  HUD.setGuardianCount(count);
}
setGuardianCount(1);

let isGameOver = false;
const releasePointer = () => {
  if (document.pointerLockElement) document.exitPointerLock?.();
};

renderer.domElement.addEventListener('click', () => {
  if (!isGameOver && cameraManager.mode === 3 && document.pointerLockElement !== renderer.domElement) {
    renderer.domElement.requestPointerLock?.();
  }
});

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();

  if (isGameOver) {
    if (key === 'r') location.reload();
    return;
  }

  if (key === 'c') {
    const mode = cameraManager.toggleMode();
    HUD.setCameraMode(mode);
    if (mode !== 3) releasePointer();
  } else if (['1', '2', '3', '4'].includes(key)) {
    setGuardianCount(Number(key));
  } else if (key === '5') {
    ambientLight.visible = !ambientLight.visible;
    HUD.setLightStatus('5', ambientLight.visible);
  } else if (key === '6') {
    hemiLight.visible = !hemiLight.visible;
    HUD.setLightStatus('6', hemiLight.visible);
  } else if (key === '7') {
    moonLight.visible = !moonLight.visible;
    HUD.setLightStatus('7', moonLight.visible);
  } else if (key === '8') {
    HUD.setLightStatus('8', player.toggleTorch());
  } else if (key === '9') {
    HUD.setLightStatus('9', level.toggleWallTorches());
  }
});

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const deltaTime = Math.min(clock.getDelta(), 0.1);

  const relicCollected = level.update(deltaTime, isGameOver ? null : player.group.position);

  if (!isGameOver) {
    player.update(deltaTime, cameraManager.mode);

    let minDist = Infinity;
    let topState = 'PATROL';
    for (const g of guardians) {
      g.update(deltaTime);
      const dist = g.group.position.distanceTo(player.group.position);
      if (dist < minDist) minDist = dist;

      const state = g.getState();
      if (state === 'HUNT') topState = 'HUNT';
      else if (state === 'SEARCH' && topState !== 'HUNT') topState = 'SEARCH';
    }

    HUD.update(player, topState, minDist);

    if (relicCollected) {
      HUD.setScore(level.collectedRelics, level.totalRelics);
      for (const g of guardians) g.onRelicCollected(level.collectedRelics);

      if (level.collectedRelics >= level.totalRelics) {
        isGameOver = true;
        releasePointer();
        HUD.showVictory();
      }
    }

    if (!isGameOver && minDist < Config.GUARDIAN.catchRadius) {
      isGameOver = true;
      releasePointer();
      HUD.showGameOver();
    }
  }

  cameraManager.update();
  renderer.render(scene, camera);
}

animate();