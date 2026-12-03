// Next-Gen Avatar Creator for TGG World
// Real-time 3D character creation with face, body, hair, clothing customization

import * as THREE from 'three';
import { DEFAULT_AVATAR, validateAvatar, createDefaultAvatar } from './avatar-data.js';

export class AvatarCreator {
  constructor(options = {}) {
    this.container = options.container;
    this.width = options.width || 800;
    this.height = options.height || 600;
    this.onChange = options.onChange || (() => {});

    // Three.js setup
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.character = null;
    this.characterGroup = null;

    // Animation
    this.mixer = null;
    this.clips = [];
    this.currentAction = null;
    this.idleAction = null;
    this.walkAction = null;

    // Lighting
    this.lights = {};
    this.studioLights = [];

    // Controls
    this.orbitControls = null;
    this.autoRotate = true;
    this.rotationSpeed = 0.3;

    // Avatar data
    this.avatarData = createDefaultAvatar();
    this.history = [];
    this.historyIndex = -1;
    this.maxHistory = 50;

    // Loading state
    this.isLoading = false;
    this.loadProgress = 0;

    // Callbacks
    this.onReady = options.onReady || (() => {});
    this.onError = options.onError || (console.error);

    // Initialize
    this.init();
  }

  async init() {
    try {
      this.setupRenderer();
      this.setupCamera();
      this.setupScene();
      this.setupLights();
      this.setupControls();
      await this.createCharacter();
      this.setupAnimations();
      this.startRenderLoop();
      this.saveToHistory();
      this.onReady(this);
    } catch (error) {
      this.onError(error);
    }
  }

  setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    if (this.container) {
      this.container.appendChild(this.renderer.domElement);
    }

    // Handle resize
    window.addEventListener('resize', () => this.onResize());
  }

  setupCamera() {
    this.camera = new THREE.PerspectiveCamera(
      50,
      this.width / this.height,
      0.1,
      100
    );
    this.camera.position.set(0, 1.6, 3.5);
    this.camera.lookAt(0, 1.6, 0);
  }

  setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0e14);

    // Character group for easy manipulation
    this.characterGroup = new THREE.Group();
    this.scene.add(this.characterGroup);

    // Ground plane for shadows
    const groundGeometry = new THREE.PlaneGeometry(10, 10);
    const groundMaterial = new THREE.ShadowMaterial({ opacity: 0.15 });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  setupLights() {
    // Studio lighting setup - cinematic character lighting
    // Key light (main)
    this.lights.key = new THREE.DirectionalLight(0xffffee, 2.5);
    this.lights.key.position.set(3, 4, 3);
    this.lights.key.castShadow = true;
    this.lights.key.shadow.mapSize.width = 2048;
    this.lights.key.shadow.mapSize.height = 2048;
    this.lights.key.shadow.camera.near = 0.5;
    this.lights.key.shadow.camera.far = 15;
    this.lights.key.shadow.camera.left = -4;
    this.lights.key.shadow.camera.right = 4;
    this.lights.key.shadow.camera.top = 4;
    this.lights.key.shadow.camera.bottom = -4;
    this.lights.key.shadow.bias = -0.0005;
    this.scene.add(this.lights.key);

    // Fill light (softer, opposite side)
    this.lights.fill = new THREE.DirectionalLight(0x88aaff, 0.8);
    this.lights.fill.position.set(-4, 2, 2);
    this.scene.add(this.lights.fill);

    // Rim light (backlight for separation)
    this.lights.rim = new THREE.DirectionalLight(0xfff0e0, 1.2);
    this.lights.rim.position.set(0, 3, -4);
    this.scene.add(this.lights.rim);

    // Accent lights for studio feel
    this.lights.accent1 = new THREE.PointLight(0xc7ff00, 0.5, 5);
    this.lights.accent1.position.set(3, 1, -2);
    this.scene.add(this.lights.accent1);

    this.lights.accent2 = new THREE.PointLight(0x00ffff, 0.3, 5);
    this.lights.accent2.position.set(-3, 1.5, -2);
    this.scene.add(this.lights.accent2);

    // Ambient for overall illumination
    this.lights.ambient = new THREE.AmbientLight(0x222833, 0.6);
    this.scene.add(this.lights.ambient);

    // Hemisphere for natural sky/ground bounce
    this.lights.hemi = new THREE.HemisphereLight(0x445566, 0x111822, 0.8);
    this.scene.add(this.lights.hemi);

    // Store studio lights for easy access
    this.studioLights = [
      this.lights.key,
      this.lights.fill,
      this.lights.rim,
      this.lights.accent1,
      this.lights.accent2,
    ];
  }

  setupControls() {
    // Simple orbit controls without external dependency
    let isDragging = false;
    let previousMouse = { x: 0, y: 0 };
    let targetRotation = 0;
    let currentRotation = 0;
    let zoom = this.camera.position.z;
    let targetZoom = zoom;
    let targetY = this.camera.position.y;
    let currentY = targetY;

    const domElement = this.renderer.domElement;

    const onPointerDown = (event) => {
      isDragging = true;
      previousMouse.x = event.clientX;
      previousMouse.y = event.clientY;
      this.autoRotate = false;
      domElement.style.cursor = 'grabbing';
      event.preventDefault();
    };

    const onPointerMove = (event) => {
      if (!isDragging) return;

      const deltaX = event.clientX - previousMouse.x;
      const deltaY = event.clientY - previousMouse.y;

      targetRotation -= deltaX * 0.008;
      targetY = THREE.MathUtils.clamp(targetY - deltaY * 0.008, 0.5, 3);

      previousMouse.x = event.clientX;
      previousMouse.y = event.clientY;
    };

    const onPointerUp = () => {
      isDragging = false;
      domElement.style.cursor = 'grab';
    };

    const onWheel = (event) => {
      event.preventDefault();
      targetZoom = THREE.MathUtils.clamp(targetZoom + event.deltaY * 0.005, 1.5, 8);
    };

    const onTouchStart = (event) => {
      if (event.touches.length === 1) {
        isDragging = true;
        previousMouse.x = event.touches[0].clientX;
        previousMouse.y = event.touches[0].clientY;
        this.autoRotate = false;
      } else if (event.touches.length === 2) {
        // Pinch to zoom
        this.initialPinchDistance = Math.hypot(
          event.touches[0].clientX - event.touches[1].clientX,
          event.touches[0].clientY - event.touches[1].clientY
        );
      }
    };

    const onTouchMove = (event) => {
      if (event.touches.length === 1 && isDragging) {
        const deltaX = event.touches[0].clientX - previousMouse.x;
        const deltaY = event.touches[0].clientY - previousMouse.y;

        targetRotation -= deltaX * 0.008;
        targetY = THREE.MathUtils.clamp(targetY - deltaY * 0.008, 0.5, 3);

        previousMouse.x = event.touches[0].clientX;
        previousMouse.y = event.touches[0].clientY;
      } else if (event.touches.length === 2) {
        const currentDistance = Math.hypot(
          event.touches[0].clientX - event.touches[1].clientX,
          event.touches[0].clientY - event.touches[1].clientY
        );
        const delta = currentDistance - this.initialPinchDistance;
        targetZoom = THREE.MathUtils.clamp(targetZoom - delta * 0.01, 1.5, 8);
        this.initialPinchDistance = currentDistance;
      }
    };

    const onTouchEnd = () => {
      isDragging = false;
    };

    domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domElement.addEventListener('wheel', onWheel, { passive: false });
    domElement.addEventListener('touchstart', onTouchStart, { passive: false });
    domElement.addEventListener('touchmove', onTouchMove, { passive: false });
    domElement.addEventListener('touchend', onTouchEnd);

    domElement.style.cursor = 'grab';
    domElement.style.touchAction = 'none';

    // Store for cleanup
    this._controlHandlers = { onPointerDown, onPointerMove, onPointerUp, onWheel, onTouchStart, onTouchMove, onTouchEnd };
    this._controlState = { targetRotation, currentRotation, targetZoom, zoom, targetY, currentY, isDragging };

    // Auto-rotate when not dragging
    this._autoRotateUpdate = () => {
      if (this.autoRotate && !isDragging) {
        targetRotation += this.rotationSpeed * 0.01;
      }
      currentRotation = THREE.MathUtils.lerp(currentRotation, targetRotation, 0.05);
      zoom = THREE.MathUtils.lerp(zoom, targetZoom, 0.1);
      currentY = THREE.MathUtils.lerp(currentY, targetY, 0.1);

      // Update camera position
      const radius = zoom;
      this.camera.position.x = Math.sin(currentRotation) * radius;
      this.camera.position.z = Math.cos(currentRotation) * radius;
      this.camera.position.y = currentY;
      this.camera.lookAt(0, 1.6, 0);
    };
  }

  async createCharacter() {
    this.isLoading = true;
    this.loadProgress = 0;

    // Create procedural character using Three.js primitives and morph targets
    this.character = await this.buildProceduralCharacter();

    this.characterGroup.add(this.character);
    this.character.castShadow = true;
    this.character.receiveShadow = true;

    this.applyAvatarData(this.avatarData);
    this.isLoading = false;
    this.loadProgress = 1;
  }

  async buildProceduralCharacter() {
    const group = new THREE.Group();
    group.name = 'avatar-character';

    // Materials
    this.materials = {
      skin: this.createSkinMaterial(),
      hair: this.createHairMaterial(),
      clothing: {},
      eyes: this.createEyeMaterial(),
      teeth: new THREE.MeshStandardMaterial({ color: 0xf5f0e8, roughness: 0.3 }),
    };

    // Build body parts
    this.bodyParts = {
      head: this.createHead(),
      neck: this.createNeck(),
      torso: this.createTorso(),
      leftArm: this.createArm('left'),
      rightArm: this.createArm('right'),
      leftLeg: this.createLeg('left'),
      rightLeg: this.createLeg('right'),
      hair: this.createHair(),
      facialHair: this.createFacialHair(),
      clothing: new THREE.Group(),
    };

    // Position parts
    this.bodyParts.head.position.y = 1.45;
    this.bodyParts.neck.position.y = 1.25;
    this.bodyParts.torso.position.y = 0.9;
    this.bodyParts.leftArm.position.set(-0.35, 1.15, 0);
    this.bodyParts.rightArm.position.set(0.35, 1.15, 0);
    this.bodyParts.leftLeg.position.set(-0.15, 0.45, 0);
    this.bodyParts.rightLeg.position.set(0.15, 0.45, 0);

    // Add to group
    Object.values(this.bodyParts).forEach(part => {
      if (part) group.add(part);
    });

    // Enable shadows
    group.traverse(child => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return group;
  }

  createSkinMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0xd4b896,
      roughness: 0.4,
      metalness: 0.02,
      subsurfaceScattering: true,
      transparent: false,
    });
  }

  createHairMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0x2d1b14,
      roughness: 0.6,
      metalness: 0.05,
      sheen: 0.3,
      sheenColor: new THREE.Color(0x3d2a1f),
    });
  }

  createEyeMaterial() {
    return new THREE.MeshStandardMaterial({
      color: 0x4a3223,
      roughness: 0.1,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
  }

  createHead() {
    const group = new THREE.Group();
    group.name = 'head';

    // Head base geometry with morph targets
    const geometry = new THREE.SphereGeometry(0.22, 64, 64);
    geometry.scale(1, 1.15, 1);

    // Create morph targets for face customization
    this.createFaceMorphTargets(geometry);

    const head = new THREE.Mesh(geometry, this.materials.skin);
    head.name = 'head-mesh';
    head.castShadow = true;
    head.receiveShadow = true;
    group.add(head);

    // Eyes
    const eyeGeometry = new THREE.SphereGeometry(0.028, 32, 32);
    eyeGeometry.scale(1.2, 1, 0.6);

    this.eyeLeft = new THREE.Mesh(eyeGeometry, this.materials.eyes.clone());
    this.eyeLeft.position.set(-0.055, 0.02, 0.19);
    this.eyeLeft.rotation.y = 0.15;
    group.add(this.eyeLeft);

    this.eyeRight = new THREE.Mesh(eyeGeometry, this.materials.eyes.clone());
    this.eyeRight.position.set(0.055, 0.02, 0.19);
    this.eyeRight.rotation.y = -0.15;
    group.add(this.eyeRight);

    // Pupils
    const pupilGeometry = new THREE.SphereGeometry(0.012, 16, 16);
    pupilGeometry.scale(1, 1, 0.5);
    const pupilMaterial = new THREE.MeshBasicMaterial({ color: 0x0a0a0a });

    this.pupilLeft = new THREE.Mesh(pupilGeometry, pupilMaterial);
    this.pupilLeft.position.set(-0.055, 0.02, 0.215);
    group.add(this.pupilLeft);

    this.pupilRight = new THREE.Mesh(pupilGeometry, pupilMaterial.clone());
    this.pupilRight.position.set(0.055, 0.02, 0.215);
    group.add(this.pupilRight);

    // Eyelids (simple planes)
    this.createEyelids(group);

    // Eyebrows
    this.createEyebrows(group);

    // Nose
    this.createNose(group);

    // Mouth
    this.createMouth(group);

    // Ears
    this.createEars(group);

    // Store reference to head mesh for morphing
    this.headMesh = head;

    return group;
  }

  createFaceMorphTargets(geometry) {
    const position = geometry.attributes.position;
    const count = position.count;

    // Base positions
    const basePositions = new Float32Array(position.array);

    // Morph target: face width
    const faceWidth = new Float32Array(count * 3);
    // Morph target: face height
    const faceHeight = new Float32Array(count * 3);
    // Morph target: jaw width
    const jawWidth = new Float32Array(count * 3);
    // Morph target: jaw height
    const jawHeight = new Float32Array(count * 3);
    // Morph target: chin width
    const chinWidth = new Float32Array(count * 3);
    // Morph target: chin height
    const chinHeight = new Float32Array(count * 3);
    // Morph target: cheekbone height
    const cheekboneHeight = new Float32Array(count * 3);
    // Morph target: cheekbone width
    const cheekboneWidth = new Float32Array(count * 3);
    // Morph target: forehead width
    const foreheadWidth = new Float32Array(count * 3);
    // Morph target: forehead height
    const foreheadHeight = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const x = basePositions[i * 3];
      const y = basePositions[i * 3 + 1];
      const z = basePositions[i * 3 + 2];
      const normalizedY = (y + 0.22 * 1.15) / (0.22 * 1.15 * 2); // 0 to 1
      const normalizedZ = (z + 0.22) / (0.22 * 2); // 0 to 1 (front to back)

      // Face width - affects sides of face
      if (Math.abs(x) > 0.08 && normalizedY > 0.3 && normalizedY < 0.85) {
        faceWidth[i * 3] = Math.sign(x) * 0.03;
      }

      // Face height - stretches vertically
      faceHeight[i * 3 + 1] = (normalizedY - 0.5) * 0.04;

      // Jaw width - lower face sides
      if (Math.abs(x) > 0.06 && normalizedY < 0.35) {
        jawWidth[i * 3] = Math.sign(x) * 0.04;
      }

      // Jaw height - chin area
      if (normalizedY < 0.2) {
        jawHeight[i * 3 + 1] = (0.2 - normalizedY) * 0.05;
      }

      // Chin width
      if (normalizedY < 0.15 && Math.abs(x) < 0.08) {
        chinWidth[i * 3] = Math.sign(x) * 0.025;
      }

      // Chin height
      if (normalizedY < 0.1) {
        chinHeight[i * 3 + 1] = (0.1 - normalizedY) * 0.06;
      }

      // Cheekbone height
      if (Math.abs(x) > 0.07 && Math.abs(x) < 0.15 && normalizedY > 0.4 && normalizedY < 0.7) {
        cheekboneHeight[i * 3 + 1] = 0.02;
        cheekboneWidth[i * 3] = Math.sign(x) * 0.02;
      }

      // Forehead width/height
      if (normalizedY > 0.75) {
        foreheadWidth[i * 3] = Math.sign(x) * 0.02;
        foreheadHeight[i * 3 + 1] = (normalizedY - 0.75) * 0.03;
      }
    }

    geometry.morphAttributes.position = [
      { name: 'faceWidth', array: faceWidth },
      { name: 'faceHeight', array: faceHeight },
      { name: 'jawWidth', array: jawWidth },
      { name: 'jawHeight', array: jawHeight },
      { name: 'chinWidth', array: chinWidth },
      { name: 'chinHeight', array: chinHeight },
      { name: 'cheekboneHeight', array: cheekboneHeight },
      { name: 'cheekboneWidth', array: cheekboneWidth },
      { name: 'foreheadWidth', array: foreheadWidth },
      { name: 'foreheadHeight', array: foreheadHeight },
    ];

    geometry.morphTargetsRelative = true;
  }

  createEyelids(group) {
    const eyelidGeometry = new THREE.PlaneGeometry(0.06, 0.02);
    const eyelidMaterial = this.materials.skin.clone();

    // Upper eyelids
    this.eyelidUpperLeft = new THREE.Mesh(eyelidGeometry, eyelidMaterial);
    this.eyelidUpperLeft.position.set(-0.055, 0.035, 0.195);
    this.eyelidUpperLeft.rotation.x = -0.2;
    group.add(this.eyelidUpperLeft);

    this.eyelidUpperRight = new THREE.Mesh(eyelidGeometry, eyelidMaterial);
    this.eyelidUpperRight.position.set(0.055, 0.035, 0.195);
    this.eyelidUpperRight.rotation.x = -0.2;
    group.add(this.eyelidUpperRight);

    // Lower eyelids
    this.eyelidLowerLeft = new THREE.Mesh(eyelidGeometry, eyelidMaterial);
    this.eyelidLowerLeft.position.set(-0.055, 0.005, 0.195);
    this.eyelidLowerLeft.rotation.x = 0.1;
    group.add(this.eyelidLowerLeft);

    this.eyelidLowerRight = new THREE.Mesh(eyelidGeometry, eyelidMaterial);
    this.eyelidLowerRight.position.set(0.055, 0.005, 0.195);
    this.eyelidLowerRight.rotation.x = 0.1;
    group.add(this.eyelidLowerRight);
  }

  createEyebrows(group) {
    const browGeometry = new THREE.PlaneGeometry(0.055, 0.012);
    const browMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a1008,
      roughness: 0.8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });

    this.eyebrowLeft = new THREE.Mesh(browGeometry, browMaterial);
    this.eyebrowLeft.position.set(-0.055, 0.055, 0.195);
    this.eyebrowLeft.rotation.x = -0.15;
    group.add(this.eyebrowLeft);

    this.eyebrowRight = new THREE.Mesh(browGeometry, browMaterial.clone());
    this.eyebrowRight.position.set(0.055, 0.055, 0.195);
    this.eyebrowRight.rotation.x = -0.15;
    group.add(this.eyebrowRight);
  }

  createNose(group) {
    // Nose bridge
    const bridgeGeometry = new THREE.CapsuleGeometry(0.012, 0.035, 8, 16);
    const bridge = new THREE.Mesh(bridgeGeometry, this.materials.skin);
    bridge.position.set(0, 0.005, 0.195);
    bridge.rotation.x = -0.1;
    group.add(bridge);
    this.noseBridge = bridge;

    // Nose tip
    const tipGeometry = new THREE.SphereGeometry(0.014, 16, 16);
    tipGeometry.scale(1.2, 0.8, 1);
    const tip = new THREE.Mesh(tipGeometry, this.materials.skin);
    tip.position.set(0, -0.02, 0.215);
    group.add(tip);
    this.noseTip = tip;

    // Nostrils
    const nostrilGeometry = new THREE.SphereGeometry(0.007, 8, 8);
    nostrilGeometry.scale(1, 0.5, 1);

    this.nostrilLeft = new THREE.Mesh(nostrilGeometry, this.materials.skin);
    this.nostrilLeft.position.set(-0.012, -0.022, 0.21);
    group.add(this.nostrilLeft);

    this.nostrilRight = new THREE.Mesh(nostrilGeometry, this.materials.skin);
    this.nostrilRight.position.set(0.012, -0.022, 0.21);
    group.add(this.nostrilRight);
  }

  createMouth(group) {
    const mouthGeometry = new THREE.PlaneGeometry(0.07, 0.015);
    const mouthMaterial = new THREE.MeshStandardMaterial({
      color: 0x8b4a3a,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });

    this.mouthMesh = new THREE.Mesh(mouthGeometry, mouthMaterial);
    this.mouthMesh.position.set(0, -0.05, 0.195);
    this.mouthMesh.rotation.x = -0.1;
    group.add(this.mouthMesh);

    // Upper lip
    const upperLipGeometry = new THREE.PlaneGeometry(0.07, 0.01);
    const upperLip = new THREE.Mesh(upperLipGeometry, this.materials.skin);
    upperLip.position.set(0, -0.038, 0.195);
    upperLip.rotation.x = -0.15;
    group.add(upperLip);
    this.upperLip = upperLip;

    // Lower lip
    const lowerLipGeometry = new THREE.PlaneGeometry(0.07, 0.012);
    const lowerLip = new THREE.Mesh(lowerLipGeometry, this.materials.skin);
    lowerLip.position.set(0, -0.058, 0.195);
    lowerLip.rotation.x = 0.1;
    group.add(lowerLip);
    this.lowerLip = lowerLip;
  }

  createEars(group) {
    const earGeometry = new THREE.SphereGeometry(0.025, 16, 16);
    earGeometry.scale(0.6, 1.2, 0.3);

    this.earLeft = new THREE.Mesh(earGeometry, this.materials.skin);
    this.earLeft.position.set(-0.13, 0.01, 0.02);
    this.earLeft.rotation.y = Math.PI / 2;
    group.add(this.earLeft);

    this.earRight = new THREE.Mesh(earGeometry, this.materials.skin);
    this.earRight.position.set(0.13, 0.01, 0.02);
    this.earRight.rotation.y = -Math.PI / 2;
    group.add(this.earRight);
  }

  createNeck() {
    const geometry = new THREE.CylinderGeometry(0.07, 0.09, 0.2, 24);
    const neck = new THREE.Mesh(geometry, this.materials.skin);
    neck.name = 'neck';
    return neck;
  }

  createTorso() {
    const group = new THREE.Group();
    group.name = 'torso';

    // Upper body
    const torsoGeometry = new THREE.CapsuleGeometry(0.18, 0.35, 16, 24);
    this.torsoMesh = new THREE.Mesh(torsoGeometry, this.materials.skin.clone());
    this.torsoMesh.position.y = 0.15;
    group.add(this.torsoMesh);

    // Collarbones area
    const collarGeometry = new THREE.TorusGeometry(0.16, 0.015, 8, 32, Math.PI);
    const collar = new THREE.Mesh(collarGeometry, this.materials.skin);
    collar.position.y = 0.38;
    collar.rotation.x = Math.PI / 2;
    group.add(collar);

    return group;
  }

  createArm(side) {
    const group = new THREE.Group();
    group.name = `arm-${side}`;
    const sign = side === 'left' ? 1 : -1;

    // Upper arm
    const upperGeometry = new THREE.CapsuleGeometry(0.055, 0.25, 12, 16);
    const upperArm = new THREE.Mesh(upperGeometry, this.materials.skin);
    upperArm.position.set(sign * 0.055, -0.05, 0);
    upperArm.rotation.z = sign * -0.15;
    group.add(upperArm);
    this[`upperArm${side}`] = upperArm;

    // Forearm
    const lowerGeometry = new THREE.CapsuleGeometry(0.045, 0.23, 12, 16);
    const forearm = new THREE.Mesh(lowerGeometry, this.materials.skin);
    forearm.position.set(sign * 0.055, -0.33, 0);
    forearm.rotation.z = sign * -0.1;
    group.add(forearm);
    this[`forearm${side}`] = forearm;

    // Hand
    const handGeometry = new THREE.BoxGeometry(0.07, 0.035, 0.1);
    handGeometry.translate(0, -0.015, 0.02);
    const hand = new THREE.Mesh(handGeometry, this.materials.skin);
    hand.position.set(sign * 0.055, -0.5, 0);
    group.add(hand);
    this[`hand${side}`] = hand;

    return group;
  }

  createLeg(side) {
    const group = new THREE.Group();
    group.name = `leg-${side}`;
    const sign = side === 'left' ? -1 : 1;

    // Thigh
    const thighGeometry = new THREE.CapsuleGeometry(0.07, 0.35, 12, 16);
    const thigh = new THREE.Mesh(thighGeometry, this.materials.skin);
    thigh.position.set(sign * 0.04, -0.1, 0);
    group.add(thigh);
    this[`thigh${side}`] = thigh;

    // Calf
    const calfGeometry = new THREE.CapsuleGeometry(0.055, 0.32, 12, 16);
    const calf = new THREE.Mesh(calfGeometry, this.materials.skin);
    calf.position.set(sign * 0.035, -0.48, 0);
    group.add(calf);
    this[`calf${side}`] = calf;

    // Foot
    const footGeometry = new THREE.BoxGeometry(0.085, 0.04, 0.18);
    footGeometry.translate(0, -0.02, 0.05);
    const foot = new THREE.Mesh(footGeometry, this.materials.skin);
    foot.position.set(sign * 0.035, -0.72, 0.03);
    group.add(foot);
    this[`foot${side}`] = foot;

    return group;
  }

  createHair() {
    const group = new THREE.Group();
    group.name = 'hair';

    // Base hair cap (scalp coverage)
    const capGeometry = new THREE.SphereGeometry(0.23, 32, 32, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.hairCap = new THREE.Mesh(capGeometry, this.materials.hair);
    group.add(this.hairCap);

    // Hair strands/layers (procedural)
    this.hairStrands = new THREE.Group();
    group.add(this.hairStrands);

    return group;
  }

  createFacialHair() {
    const group = new THREE.Group();
    group.name = 'facial-hair';
    group.visible = false;
    return group;
  }

  updateHairStyle(styleId) {
    // Clear existing strands
    this.hairStrands.clear();

    const style = this.getHairStyle(styleId);
    if (!style || style.mesh === 'none') return;

    // Generate procedural hair based on style
    this.generateHairStrands(style);
  }

  getHairStyle(styleId) {
    const { HAIR_STYLES } = require('./avatar-data.js');
    return HAIR_STYLES.find(s => s.id === styleId);
  }

  generateHairStrands(style) {
    // This would generate procedural hair geometry
    // For now, we use the hair cap with different scales
    const styleParams = this.getHairStyleParams(style.id);

    this.hairCap.scale.setScalar(styleParams.scale);
    this.hairCap.position.y = styleParams.offsetY;

    // Add strands for longer styles
    if (style.category === 'long' || style.category === 'medium') {
      this.addHairStrands(styleParams);
    }
  }

  getHairStyleParams(styleId) {
    const params = {
      'buzz': { scale: 1.02, offsetY: 0, density: 0 },
      'crew': { scale: 1.04, offsetY: 0.01, density: 100 },
      'pixie': { scale: 1.06, offsetY: 0.015, density: 200 },
      'fade': { scale: 1.03, offsetY: 0.005, density: 150 },
      'undercut': { scale: 1.05, offsetY: 0.02, density: 180 },
      'bob': { scale: 1.08, offsetY: 0.02, density: 300 },
      'lob': { scale: 1.1, offsetY: 0.025, density: 350 },
      'textured-crop': { scale: 1.06, offsetY: 0.015, density: 250 },
      'side-part': { scale: 1.07, offsetY: 0.02, density: 280 },
      'shag': { scale: 1.1, offsetY: 0.03, density: 400 },
      'straight-long': { scale: 1.15, offsetY: 0.04, density: 500 },
      'wavy-long': { scale: 1.18, offsetY: 0.05, density: 600 },
      'curly-long': { scale: 1.2, offsetY: 0.06, density: 700 },
      'ponytail': { scale: 1.12, offsetY: 0.03, density: 400 },
      'bun': { scale: 1.1, offsetY: 0.05, density: 300 },
      'afro': { scale: 1.35, offsetY: 0.08, density: 800 },
      'braids': { scale: 1.15, offsetY: 0.03, density: 500 },
      'cornrows': { scale: 1.08, offsetY: 0.02, density: 300 },
      'locs': { scale: 1.12, offsetY: 0.03, density: 400 },
      'twist-out': { scale: 1.18, offsetY: 0.05, density: 600 },
      'frohawk': { scale: 1.25, offsetY: 0.06, density: 500 },
    };
    return params[styleId] || params['textured-crop'];
  }

  addHairStrands(params) {
    // Add individual hair strands for realism
    const strandGeometry = new THREE.CapsuleGeometry(0.002, 0.08, 4, 8);
    const strandMaterial = this.materials.hair.clone();

    for (let i = 0; i < Math.min(params.density, 500); i++) {
      const strand = new THREE.Mesh(strandGeometry, strandMaterial);

      // Random position on scalp
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.5; // Upper hemisphere
      const radius = 0.23 + Math.random() * 0.02;

      strand.position.setFromSphericalCoords(radius, phi, theta);
      strand.lookAt(0, 0, 0);
      strand.rotateX(Math.PI / 2);

      // Add some variation
      strand.rotation.z = Math.random() * Math.PI * 2;
      strand.scale.y = 0.5 + Math.random() * 0.5;

      this.hairStrands.add(strand);
    }
  }

  updateFacialHair(styleId) {
    this.facialHairGroup = this.bodyParts.facialHair;
    this.facialHairGroup.clear();

    if (styleId === 'none') {
      this.facialHairGroup.visible = false;
      return;
    }

    this.facialHairGroup.visible = true;

    // Generate facial hair geometry
    const facialHairMaterial = this.materials.hair.clone();

    switch (styleId) {
      case 'stubble':
        this.addStubble(facialHairMaterial);
        break;
      case 'short-beard':
        this.addShortBeard(facialHairMaterial);
        break;
      case 'full-beard':
        this.addFullBeard(facialHairMaterial);
        break;
      case 'goatee':
        this.addGoatee(facialHairMaterial);
        break;
      case 'mustache':
        this.addMustache(facialHairMaterial);
        break;
      case 'chin-strap':
        this.addChinStrap(facialHairMaterial);
        break;
      case 'designer-stubble':
        this.addDesignerStubble(facialHairMaterial);
        break;
    }
  }

  addStubble(material) {
    const geometry = new THREE.SphereGeometry(0.0015, 4, 4);
    for (let i = 0; i < 800; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      // Jaw area
      const x = (Math.random() - 0.5) * 0.18;
      const y = -0.04 + Math.random() * 0.08;
      const z = 0.2 + Math.random() * 0.02;
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(0.5 + Math.random() * 0.5);
      this.facialHairGroup.add(mesh);
    }
  }

  addShortBeard(material) {
    const geometry = new THREE.CapsuleGeometry(0.002, 0.015, 4, 4);
    for (let i = 0; i < 1200; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      const x = (Math.random() - 0.5) * 0.16;
      const y = -0.05 + Math.random() * 0.12;
      const z = 0.2 + Math.random() * 0.03;
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      mesh.rotateX(Math.PI / 2);
      mesh.scale.y = 0.5 + Math.random();
      this.facialHairGroup.add(mesh);
    }
  }

  addFullBeard(material) {
    const geometry = new THREE.CapsuleGeometry(0.0025, 0.04, 4, 8);
    for (let i = 0; i < 2000; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      const x = (Math.random() - 0.5) * 0.18;
      const y = -0.08 + Math.random() * 0.18;
      const z = 0.19 + Math.random() * 0.04;
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      mesh.rotateX(Math.PI / 2);
      mesh.scale.y = 0.7 + Math.random() * 0.6;
      this.facialHairGroup.add(mesh);
    }
  }

  addGoatee(material) {
    const geometry = new THREE.CapsuleGeometry(0.002, 0.03, 4, 8);
    for (let i = 0; i < 600; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      const x = (Math.random() - 0.5) * 0.06;
      const y = -0.06 + Math.random() * 0.1;
      const z = 0.2 + Math.random() * 0.02;
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      mesh.rotateX(Math.PI / 2);
      this.facialHairGroup.add(mesh);
    }
  }

  addMustache(material) {
    const geometry = new THREE.CapsuleGeometry(0.002, 0.015, 4, 8);
    for (let i = 0; i < 400; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      const x = (Math.random() - 0.5) * 0.1;
      const y = -0.01 + Math.random() * 0.02;
      const z = 0.2 + Math.random() * 0.01;
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      mesh.rotateX(Math.PI / 2);
      this.facialHairGroup.add(mesh);
    }
  }

  addChinStrap(material) {
    const geometry = new THREE.CapsuleGeometry(0.002, 0.02, 4, 8);
    for (let i = 0; i < 500; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      const angle = Math.random() * Math.PI - Math.PI / 2;
      const radius = 0.09 + Math.random() * 0.03;
      const x = Math.sin(angle) * radius;
      const y = -0.06 + Math.random() * 0.1;
      const z = Math.cos(angle) * radius + 0.19;
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      mesh.rotateX(Math.PI / 2);
      this.facialHairGroup.add(mesh);
    }
  }

  addDesignerStubble(material) {
    const geometry = new THREE.SphereGeometry(0.002, 4, 4);
    for (let i = 0; i < 1000; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      const x = (Math.random() - 0.5) * 0.2;
      const y = -0.05 + Math.random() * 0.12;
      const z = 0.19 + Math.random() * 0.03;
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(0.5 + Math.random() * 0.5);
      this.facialHairGroup.add(mesh);
    }
  }

  applyAvatarData(data) {
    this.avatarData = { ...data };

    // Face
    this.applyFaceData(data.face);
    // Body
    this.applyBodyData(data.body);
    // Hair
    this.applyHairData(data.hair);
    // Clothing
    this.applyClothingData(data.clothing);

    this.onChange(this.avatarData);
  }

  applyFaceData(face) {
    if (!this.headMesh || !this.headMesh.morphTargetInfluences) return;

    const influences = this.headMesh.morphTargetInfluences;
    const morphMap = {
      faceWidth: 0, faceHeight: 1, jawWidth: 2, jawHeight: 3,
      chinWidth: 4, chinHeight: 5, cheekboneHeight: 6, cheekboneWidth: 7,
      foreheadWidth: 8, foreheadHeight: 9,
    };

    // Map 0-1 values to -1 to 1 for morph influences
    Object.entries(morphMap).forEach(([key, index]) => {
      if (face[key] !== undefined) {
        influences[index] = (face[key] - 0.5) * 2;
      }
    });

    // Skin tone
    const skinTone = this.getSkinTone(face.skinTone);
    if (skinTone) {
      this.materials.skin.color.set(skinTone.color);
      this.materials.skin.roughness = skinTone.roughness;
      this.materials.skin.metalness = skinTone.metalness;

      // Update all skin meshes
      this.updateAllSkinMaterials();
    }

    // Eye color
    const eyeColor = this.getEyeColor(face.eyeColor);
    if (eyeColor) {
      this.materials.eyes.color.set(eyeColor.color);
      this.eyeLeft.material.color.set(eyeColor.color);
      this.eyeRight.material.color.set(eyeColor.color);
    }

    // Update facial features positions based on morph values
    this.updateFacialFeatures(face);
  }

  updateAllSkinMaterials() {
    this.character.traverse(child => {
      if (child.isMesh && child.material === this.materials.skin) {
        child.material.color.copy(this.materials.skin.color);
        child.material.roughness = this.materials.skin.roughness;
        child.material.metalness = this.materials.skin.metalness;
      }
    });
  }

  updateFacialFeatures(face) {
    // Eye position/size
    if (this.eyeLeft && this.eyeRight) {
      const eyeScale = 0.8 + face.eyeSize * 0.4;
      this.eyeLeft.scale.setScalar(eyeScale);
      this.eyeRight.scale.setScalar(eyeScale);

      const spacing = 0.045 + face.eyeSpacing * 0.03;
      this.eyeLeft.position.x = -spacing;
      this.eyeRight.position.x = spacing;

      const angle = (face.eyeAngle - 0.5) * 0.4;
      this.eyeLeft.rotation.y = 0.15 + angle;
      this.eyeRight.rotation.y = -0.15 - angle;

      // Pupils follow
      this.pupilLeft.position.x = this.eyeLeft.position.x;
      this.pupilRight.position.x = this.eyeRight.position.x;
    }

    // Eyebrows
    if (this.eyebrowLeft && this.eyebrowRight) {
      const browHeight = 0.045 + face.eyebrowHeight * 0.02;
      this.eyebrowLeft.position.y = browHeight;
      this.eyebrowRight.position.y = browHeight;

      const browAngle = (face.eyebrowAngle - 0.5) * 0.5;
      this.eyebrowLeft.rotation.x = -0.15 + browAngle;
      this.eyebrowRight.rotation.x = -0.15 + browAngle;

      const browThickness = 0.008 + face.eyebrowThickness * 0.01;
      this.eyebrowLeft.scale.y = browThickness / 0.012;
      this.eyebrowRight.scale.y = browThickness / 0.012;
    }

    // Nose
    if (this.noseBridge && this.noseTip) {
      this.noseBridge.scale.set(1, 1 + (face.noseHeight - 0.5) * 0.5, 1 + (face.noseWidth - 0.5) * 0.5);
      this.noseTip.scale.set(1 + (face.noseTipWidth - 0.5) * 0.5, 1 + (face.noseTipHeight - 0.5) * 0.5, 1);
    }

    // Mouth
    if (this.mouthMesh && this.upperLip && this.lowerLip) {
      const mouthWidth = 0.055 + face.mouthWidth * 0.03;
      this.mouthMesh.scale.x = mouthWidth / 0.07;
      this.upperLip.scale.x = mouthWidth / 0.07;
      this.lowerLip.scale.x = mouthWidth / 0.07;

      this.upperLip.scale.y = 0.5 + face.upperLipHeight;
      this.lowerLip.scale.y = 0.5 + face.lowerLipHeight;
    }

    // Ears
    if (this.earLeft && this.earRight) {
      const earScale = 0.8 + face.earSize * 0.4;
      this.earLeft.scale.setScalar(earScale);
      this.earRight.scale.setScalar(earScale);

      const earAngle = (face.earAngle - 0.5) * 0.5;
      this.earLeft.rotation.y = Math.PI / 2 + earAngle;
      this.earRight.rotation.y = -Math.PI / 2 - earAngle;

      const protrusion = 0.01 + face.earProtrusion * 0.03;
      this.earLeft.position.x = -0.13 - protrusion;
      this.earRight.position.x = 0.13 + protrusion;
    }
  }

  applyBodyData(body) {
    const type = this.getBodyType(body.type);
    const baseScale = type?.baseScale || { height: 1, shoulders: 1, chest: 1, waist: 1, hips: 1, muscle: 0.5 };

    // Overall height
    const heightScale = 0.9 + body.height * 0.2;
    this.characterGroup.scale.y = heightScale;

    // Body proportions
    if (this.torsoMesh) {
      this.torsoMesh.scale.x = 0.9 + (baseScale.chest - 1) * 0.5 + (body.chestWidth - 0.5) * 0.3;
      this.torsoMesh.scale.z = 0.9 + (body.build - 0.5) * 0.2;
      this.torsoMesh.scale.y = 0.9 + (baseScale.height - 1) * 0.3 + (body.height - 0.5) * 0.2;
    }

    // Shoulders
    const shoulderScale = 0.9 + (baseScale.shoulders - 1) * 0.5 + (body.shoulderWidth - 0.5) * 0.3;
    this.bodyParts.leftArm.position.x = -0.35 * shoulderScale;
    this.bodyParts.rightArm.position.x = 0.35 * shoulderScale;

    // Waist/hips affect legs position
    const hipScale = 0.9 + (baseScale.hips - 1) * 0.5 + (body.hipWidth - 0.5) * 0.3;
    this.bodyParts.leftLeg.position.x = -0.15 * hipScale;
    this.bodyParts.rightLeg.position.x = 0.15 * hipScale;

    // Muscle definition affects material
    if (this.materials.skin) {
      this.materials.skin.roughness = 0.45 - body.muscleDefinition * 0.15;
    }
  }

  applyHairData(hair) {
    // Hair style
    this.updateHairStyle(hair.style);

    // Hair color
    const hairColor = this.getHairColor(hair.color);
    if (hairColor) {
      this.materials.hair.color.set(hairColor.color);
      this.hairCap.material.color.set(hairColor.color);
      this.hairStrands.children.forEach(child => {
        if (child.material) child.material.color.set(hairColor.color);
      });
    }

    // Facial hair
    this.updateFacialHair(hair.facialHair);

    // Facial hair color
    if (hair.facialHair !== 'none') {
      const facialHairColor = this.getHairColor(hair.facialHairColor);
      if (facialHairColor) {
        this.facialHairGroup.children.forEach(child => {
          if (child.material) child.material.color.set(facialHairColor.color);
        });
      }
    }

    // Hair parameters
    if (this.hairCap) {
      const params = this.getHairStyleParams(hair.style);
      this.hairCap.scale.setScalar(params.scale * (0.8 + hair.volume * 0.4));
    }
  }

  applyClothingData(clothing) {
    const clothingGroup = this.bodyParts.clothing;
    clothingGroup.clear();

    // This would load actual clothing meshes
    // For now, we create placeholder geometry
    this.createClothingMeshes(clothing);
  }

  createClothingMeshes(clothing) {
    const clothingMaterial = new THREE.MeshStandardMaterial({
      color: 0x334455,
      roughness: 0.7,
      metalness: 0.05,
    });

    // Top
    if (clothing.top) {
      const topGeometry = new THREE.CapsuleGeometry(0.2, 0.35, 16, 16);
      const top = new THREE.Mesh(topGeometry, clothingMaterial.clone());
      top.position.y = 0.15;
      top.scale.set(1.05, 1, 1.05);
      this.bodyParts.clothing.add(top);
      this.clothingMeshes = this.clothingMeshes || {};
      this.clothingMeshes.top = top;
    }

    // Bottom
    if (clothing.bottom) {
      const bottomGeometry = new THREE.CylinderGeometry(0.13, 0.1, 0.45, 16);
      const bottom = new THREE.Mesh(bottomGeometry, clothingMaterial.clone());
      bottom.position.y = -0.15;
      this.bodyParts.clothing.add(bottom);
      this.clothingMeshes = this.clothingMeshes || {};
      this.clothingMeshes.bottom = bottom;
    }

    // Apply colors
    this.updateClothingColors(clothing);
  }

  updateClothingColors(clothing) {
    if (!this.clothingMeshes) return;

    const getColor = (name) => {
      const colors = {
        'black': 0x1a1a1a, 'white': 0xf5f0e8, 'gray': 0x888888,
        'navy': 0x1a2a4a, 'red': 0x8b2a2a, 'blue': 0x2a4a8b,
        'green': 0x2a6b3a, 'olive': 0x5a5a2a, 'brown': 0x5a3a2a,
        'tan': 0x8b7355, 'beige': 0xd4c4a8, 'cream': 0xf0e8d8,
        'burgundy': 0x6b2a3a, 'silver': 0xb8c0c8, 'gold': 0xc8a850,
      };
      return colors[name] || 0x334455;
    };

    if (this.clothingMeshes.top && clothing.topColor) {
      this.clothingMeshes.top.material.color.set(getColor(clothing.topColor));
    }
    if (this.clothingMeshes.bottom && clothing.bottomColor) {
      this.clothingMeshes.bottom.material.color.set(getColor(clothing.bottomColor));
    }
  }

  getSkinTone(id) {
    const { SKIN_TONES } = require('./avatar-data.js');
    return SKIN_TONES.find(t => t.id === id);
  }

  getEyeColor(id) {
    const { EYE_COLORS } = require('./avatar-data.js');
    return EYE_COLORS.find(c => c.id === id);
  }

  getHairColor(id) {
    const { HAIR_COLORS } = require('./avatar-data.js');
    return HAIR_COLORS.find(c => c.id === id);
  }

  getBodyType(id) {
    const { BODY_TYPES } = require('./avatar-data.js');
    return BODY_TYPES.find(t => t.id === id);
  }

  setupAnimations() {
    this.mixer = new THREE.AnimationMixer(this.character);

    // Create idle animation
    this.createIdleAnimation();
    // Create walk animation
    this.createWalkAnimation();

    // Play idle by default
    this.playAnimation('idle');
  }

  createIdleAnimation() {
    const tracks = [];
    const duration = 4;

    // Breathing - torso scale
    const breathingTimes = [0, 1, 2, 3, 4];
    const breathingValues = [1, 1.02, 1, 1.01, 1];
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.torso.scale[y]',
      breathingTimes,
      breathingValues.map(v => v)
    ));

    // Subtle head movement
    const headTimes = [0, 2, 4];
    const headValues = [0, 0.02, 0];
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.head.rotation[y]',
      headTimes,
      headValues
    ));

    // Arm sway
    const armTimes = [0, 1, 2, 3, 4];
    const armValues = [0, 0.05, 0, -0.05, 0];
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.leftArm.rotation[z]',
      armTimes,
      armValues
    ));
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.rightArm.rotation[z]',
      armTimes,
      armValues.map(v => -v)
    ));

    const clip = new THREE.AnimationClip('idle', duration, tracks);
    this.clips.push(clip);
    this.idleAction = this.mixer.clipAction(clip);
    this.idleAction.setLoop(THREE.LoopRepeat);
    this.idleAction.clampWhenFinished = true;
  }

  createWalkAnimation() {
    const tracks = [];
    const duration = 1;

    // Leg movement
    const legTimes = [0, 0.25, 0.5, 0.75, 1];
    const legValues = [0, 0.4, 0, -0.4, 0];
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.leftLeg.rotation[x]',
      legTimes,
      legValues
    ));
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.rightLeg.rotation[x]',
      legTimes,
      legValues.map(v => -v)
    ));

    // Arm swing
    const armValues = [0, -0.4, 0, 0.4, 0];
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.leftArm.rotation[x]',
      legTimes,
      armValues
    ));
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.rightArm.rotation[x]',
      legTimes,
      armValues.map(v => -v)
    ));

    // Body bob
    const bodyTimes = [0, 0.5, 1];
    const bodyValues = [0, -0.02, 0];
    tracks.push(new THREE.KeyframeTrack(
      '.bodyParts.torso.position[y]',
      bodyTimes,
      bodyValues
    ));

    const clip = new THREE.AnimationClip('walk', duration, tracks);
    this.clips.push(clip);
    this.walkAction = this.mixer.clipAction(clip);
    this.walkAction.setLoop(THREE.LoopRepeat);
    this.walkAction.clampWhenFinished = true;
  }

  playAnimation(name) {
    const actionMap = {
      idle: this.idleAction,
      walk: this.walkAction,
    };

    const newAction = actionMap[name];
    if (!newAction || newAction === this.currentAction) return;

    if (this.currentAction) {
      this.currentAction.fadeOut(0.3);
    }
    newAction.reset().fadeIn(0.3).play();
    this.currentAction = newAction;
  }

  setPose(pose) {
    // Set character to specific pose for preview
    switch (pose) {
      case 'front':
        this.characterGroup.rotation.y = 0;
        break;
      case 'side':
        this.characterGroup.rotation.y = Math.PI / 2;
        break;
      case 'back':
        this.characterGroup.rotation.y = Math.PI;
        break;
      case 'three-quarter':
        this.characterGroup.rotation.y = -Math.PI / 4;
        break;
    }
  }

  startRenderLoop() {
    const clock = new THREE.Clock();

    const animate = () => {
      requestAnimationFrame(animate);

      const dt = clock.getDelta();

      // Update animations
      if (this.mixer) {
        this.mixer.update(dt);
      }

      // Auto-rotate camera
      if (this._autoRotateUpdate) {
        this._autoRotateUpdate();
      }

      // Render
      this.renderer.render(this.scene, this.camera);
    };

    animate();
  }

  onResize() {
    if (!this.container) return;

    this.width = this.container.clientWidth || this.width;
    this.height = this.container.clientHeight || this.height;

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
  }

  // Public API

  setAvatarData(data) {
    if (validateAvatar(data)) {
      this.applyAvatarData(data);
      this.saveToHistory();
    }
  }

  getAvatarData() {
    return { ...this.avatarData };
  }

  updateFaceProperty(key, value) {
    this.avatarData.face[key] = value;
    this.applyFaceData(this.avatarData.face);
    this.saveToHistory();
  }

  updateBodyProperty(key, value) {
    this.avatarData.body[key] = value;
    this.applyBodyData(this.avatarData.body);
    this.saveToHistory();
  }

  updateHairProperty(key, value) {
    this.avatarData.hair[key] = value;
    this.applyHairData(this.avatarData.hair);
    this.saveToHistory();
  }

  updateClothingProperty(key, value) {
    this.avatarData.clothing[key] = value;
    this.applyClothingData(this.avatarData.clothing);
    this.saveToHistory();
  }

  setSkinTone(toneId) {
    this.updateFaceProperty('skinTone', toneId);
  }

  setHairStyle(styleId) {
    this.updateHairProperty('style', styleId);
  }

  setHairColor(colorId) {
    this.updateHairProperty('color', colorId);
  }

  setFacialHair(styleId) {
    this.updateHairProperty('facialHair', styleId);
  }

  setClothingItem(category, itemId) {
    this.avatarData.clothing[category] = itemId;
    this.applyClothingData(this.avatarData.clothing);
    this.saveToHistory();
  }

  setClothingColor(category, colorId) {
    this.avatarData.clothing[category + 'Color'] = colorId;
    this.updateClothingColors(this.avatarData.clothing);
    this.saveToHistory();
  }

  applyPreset(presetId) {
    const { OUTFIT_PRESETS } = require('./avatar-data.js');
    const preset = OUTFIT_PRESETS.find(p => p.id === presetId);
    if (preset) {
      this.avatarData.clothing = { ...this.avatarData.clothing, ...preset.items };
      this.applyClothingData(this.avatarData.clothing);
      this.avatarData.metadata.presetUsed = presetId;
      this.saveToHistory();
    }
  }

  randomize() {
    const { SKIN_TONES, EYE_COLORS, HAIR_STYLES, HAIR_COLORS, FACIAL_HAIR_STYLES, BODY_TYPES, OUTFIT_PRESETS } = require('./avatar-data.js');

    this.avatarData.face.skinTone = SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)].id;
    this.avatarData.face.eyeColor = EYE_COLORS[Math.floor(Math.random() * EYE_COLORS.length)].id;
    this.avatarData.hair.style = HAIR_STYLES[Math.floor(Math.random() * HAIR_STYLES.length)].id;
    this.avatarData.hair.color = HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)].id;
    this.avatarData.hair.facialHair = FACIAL_HAIR_STYLES[Math.floor(Math.random() * FACIAL_HAIR_STYLES.length)].id;
    this.avatarData.body.type = BODY_TYPES[Math.floor(Math.random() * BODY_TYPES.length)].id;

    // Randomize morph targets
    Object.keys(this.avatarData.face).forEach(key => {
      if (typeof this.avatarData.face[key] === 'number' && key !== 'version') {
        this.avatarData.face[key] = 0.3 + Math.random() * 0.4;
      }
    });

    // Random outfit
    const preset = OUTFIT_PRESETS[Math.floor(Math.random() * OUTFIT_PRESETS.length)];
    this.avatarData.clothing = { ...this.avatarData.clothing, ...preset.items };
    this.avatarData.metadata.presetUsed = preset.id;

    this.applyAvatarData(this.avatarData);
    this.saveToHistory();
  }

  reset() {
    this.avatarData = createDefaultAvatar();
    this.applyAvatarData(this.avatarData);
    this.history = [];
    this.historyIndex = -1;
    this.saveToHistory();
  }

  undo() {
    if (this.historyIndex > 0) {
      this.historyIndex--;
      this.avatarData = JSON.parse(JSON.stringify(this.history[this.historyIndex]));
      this.applyAvatarData(this.avatarData);
    }
  }

  redo() {
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      this.avatarData = JSON.parse(JSON.stringify(this.history[this.historyIndex]));
      this.applyAvatarData(this.avatarData);
    }
  }

  saveToHistory() {
    // Remove any future history
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(JSON.parse(JSON.stringify(this.avatarData)));
    this.historyIndex = this.history.length - 1;

    // Limit history size
    if (this.history.length > this.maxHistory) {
      this.history.shift();
      this.historyIndex--;
    }
  }

  canUndo() {
    return this.historyIndex > 0;
  }

  canRedo() {
    return this.historyIndex < this.history.length - 1;
  }

  // Export/Import

  exportAvatar() {
    this.avatarData.metadata.updatedAt = new Date().toISOString();
    return JSON.stringify(this.avatarData, null, 2);
  }

  importAvatar(json) {
    try {
      const data = JSON.parse(json);
      if (validateAvatar(data)) {
        this.setAvatarData(data);
        return { success: true };
      }
      return { success: false, error: 'Invalid avatar data' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  // Screenshot capture
  captureScreenshot(width = 800, height = 1000) {
    const originalSize = { width: this.width, height: this.height };
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.render(this.scene, this.camera);

    const dataURL = this.renderer.domElement.toDataURL('image/png');

    // Restore
    this.renderer.setSize(originalSize.width, originalSize.height);
    this.camera.aspect = originalSize.width / originalSize.height;
    this.camera.updateProjectionMatrix();

    return dataURL;
  }

  // Lighting presets
  setLightingPreset(preset) {
    const presets = {
      studio: {
        key: { intensity: 2.5, color: 0xffffee, pos: [3, 4, 3] },
        fill: { intensity: 0.8, color: 0x88aaff, pos: [-4, 2, 2] },
        rim: { intensity: 1.2, color: 0xfff0e0, pos: [0, 3, -4] },
      },
      dramatic: {
        key: { intensity: 3, color: 0xfff5e8, pos: [5, 5, 2] },
        fill: { intensity: 0.3, color: 0x445588, pos: [-3, 1, 3] },
        rim: { intensity: 2, color: 0xffddaa, pos: [0, 4, -5] },
      },
      soft: {
        key: { intensity: 1.5, color: 0xfffff0, pos: [2, 3, 3] },
        fill: { intensity: 1.2, color: 0xe8f0ff, pos: [-2, 2, 2] },
        rim: { intensity: 0.5, color: 0xfff8f0, pos: [0, 2, -3] },
      },
      neon: {
        key: { intensity: 2, color: 0xff88ff, pos: [3, 4, 2] },
        fill: { intensity: 1.5, color: 0x00ffff, pos: [-3, 3, 1] },
        rim: { intensity: 1, color: 0xffaa00, pos: [0, 3, -4] },
      },
    };

    const p = presets[preset] || presets.studio;

    if (this.lights.key) {
      this.lights.key.intensity = p.key.intensity;
      this.lights.key.color.set(p.key.color);
      this.lights.key.position.set(...p.key.pos);
    }
    if (this.lights.fill) {
      this.lights.fill.intensity = p.fill.intensity;
      this.lights.fill.color.set(p.fill.color);
      this.lights.fill.position.set(...p.fill.pos);
    }
    if (this.lights.rim) {
      this.lights.rim.intensity = p.rim.intensity;
      this.lights.rim.color.set(p.rim.color);
      this.lights.rim.position.set(...p.rim.pos);
    }
  }

  // Animation preview
  previewAnimation(name) {
    this.playAnimation(name);
    // Auto-return to idle after 3 seconds for walk
    if (name === 'walk') {
      setTimeout(() => this.playAnimation('idle'), 3000);
    }
  }

  dispose() {
    // Cleanup
    if (this._controlHandlers) {
      const dom = this.renderer?.domElement;
      if (dom) {
        dom.removeEventListener('pointerdown', this._controlHandlers.onPointerDown);
        dom.removeEventListener('wheel', this._controlHandlers.onWheel);
        dom.removeEventListener('touchstart', this._controlHandlers.onTouchStart);
        dom.removeEventListener('touchmove', this._controlHandlers.onTouchMove);
        dom.removeEventListener('touchend', this._controlHandlers.onTouchEnd);
      }
      window.removeEventListener('pointermove', this._controlHandlers.onPointerMove);
      window.removeEventListener('pointerup', this._controlHandlers.onPointerUp);
    }

    if (this.renderer) {
      this.renderer.dispose();
      if (this.container && this.renderer.domElement) {
        this.container.removeChild(this.renderer.domElement);
      }
    }

    if (this.scene) {
      this.scene.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    }

    if (this.mixer) {
      this.mixer.uncacheRoot(this.character);
    }
  }
}

// Factory function
export function createAvatarCreator(options) {
  return new AvatarCreator(options);
}