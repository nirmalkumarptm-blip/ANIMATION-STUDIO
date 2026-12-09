
"use strict";

/* =========================================================
   ANIMATION STUDIO — CINEMATIC 3D ENGINE v1
   Three.js + GLTF/GLB + AnimationMixer + Auto Camera
   One prompt = One cinematic scene
========================================================= */

(() => {
    // ---------- DOM ----------
    const $ = (id) => document.getElementById(id);

    const canvas = $("videoCanvas");
    const container = $("clay3DContainer");

    const previewBtn = $("previewBtn");
    const stopBtn = $("stopBtn");
    const exportBtn = $("exportBtn");
    const generateBtn = $("generateSceneBtn");

    const status = $("statusMessage");
    const titleInput = $("videoTitle");
    const sceneTitleInput = $("sceneTitle");
    const promptInput = $("videoPrompt");

    const styleInput = $("videoStyle");
    const durationInput = $("sceneDuration");
    const ratioInput = $("videoRatio");
    const qualityInput = $("renderQuality");

    const characterReferenceInput = $("characterReference");
    const assetUploadInput = $("assetUpload");
    const assetLibraryMount = $("assetLibraryMount");

    const voiceUploadInput = $("voiceUpload");
    const musicUploadInput = $("musicUpload");

    if (!canvas) {
        console.error("ANIMATION STUDIO: videoCanvas not found.");
        return;
    }

    // ---------- ENGINE STATE ----------
    let renderer = null;
    let scene = null;
    let camera = null;
    let clock = null;

    let animationFrame = null;
    let isPlaying = false;
    let isRendering = false;

    let activeScene = null;
    let activeCharacter = null;
    let activeMixer = null;

    let characterReferenceURL = null;

    const mixers = [];
    const loadedAssets = [];
    const assetURLs = [];

    let voiceAudio = null;
    let musicAudio = null;
    let audioContext = null;
    let audioDestination = null;
    const audioSources = new WeakMap();

    let recorder = null;
    let recordedChunks = [];

    const engine = {
        width: 1920,
        height: 1080,
        duration: 6,
        elapsed: 0,
        quality: "balanced",
        style: "realistic3d",
        cameraType: "tracking",
        prompt: "",
        sceneTitle: "Untitled Scene"
    };

    const THREE = window.THREE;

    if (!THREE) {
        showStatus(
            "Three.js load aagala. index.html-la Three.js CDN check pannunga.",
            true
        );
        return;
    }

    // ---------- STATUS ----------
    function showStatus(message, error = false) {
        if (!status) return;

        status.textContent = message;
        status.style.color = error ? "#ff7777" : "#c8ff00";
    }

    // ---------- VIDEO DIMENSIONS ----------
    function updateDimensions() {
        const ratio = ratioInput?.value || "16:9";

        if (ratio === "9:16") {
            engine.width = 1080;
            engine.height = 1920;
        } else if (ratio === "1:1") {
            engine.width = 1080;
            engine.height = 1080;
        } else {
            engine.width = 1920;
            engine.height = 1080;
        }

        const quality = qualityInput?.value || "balanced";

        engine.quality = quality;

        let scale = 1;

        if (quality === "performance") scale = 0.5;
        if (quality === "balanced") scale = 0.75;

        renderer?.setPixelRatio(
            Math.min(window.devicePixelRatio || 1, 2)
        );

        renderer?.setSize(
            Math.round(engine.width * scale),
            Math.round(engine.height * scale),
            false
        );

        canvas.width = Math.round(engine.width * scale);
        canvas.height = Math.round(engine.height * scale);

        if (camera) {
            camera.aspect = engine.width / engine.height;
            camera.updateProjectionMatrix();
        }
    }

    // ---------- THREE.JS INITIALIZATION ----------
    function initializeEngine() {
        if (renderer) return;

        renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false,
            preserveDrawingBuffer: true
        });

        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x080d17);

        camera = new THREE.PerspectiveCamera(
            55,
            16 / 9,
            0.1,
            1000
        );

        camera.position.set(0, 4, 10);

        clock = new THREE.Clock();

        updateDimensions();

        window.addEventListener("resize", updateDimensions);

        renderer.render(scene, camera);
    }

    // ---------- LIGHTING ----------
    function createLighting() {
        const ambient = new THREE.HemisphereLight(
            0x9eb5d4,
            0x17151c,
            1.1
        );

        scene.add(ambient);

        const moonLight = new THREE.DirectionalLight(
            0xb9d2ff,
            2.1
        );

        moonLight.position.set(-8, 15, 6);
        moonLight.castShadow = true;

        moonLight.shadow.mapSize.set(2048, 2048);
        moonLight.shadow.camera.left = -35;
        moonLight.shadow.camera.right = 35;
        moonLight.shadow.camera.top = 35;
        moonLight.shadow.camera.bottom = -35;

        scene.add(moonLight);

        const fill = new THREE.PointLight(
            0x8caeff,
            35,
            50
        );

        fill.position.set(5, 5, -8);
        scene.add(fill);
    }

    // ---------- MATERIAL HELPERS ----------
    function makeMaterial(color, roughness = 0.85, metalness = 0) {
        return new THREE.MeshStandardMaterial({
            color,
            roughness,
            metalness
        });
    }

    function addBox(parent, name, size, position, material) {
        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(...size),
            material
        );

        mesh.name = name;
        mesh.position.set(...position);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        parent.add(mesh);
        return mesh;
    }

    // ---------- ENVIRONMENT ----------
    function createEnvironment(prompt) {
        const text = prompt.toLowerCase();

        scene.fog = new THREE.FogExp2(
            0x111827,
            text.includes("fog") || text.includes("mist")
                ? 0.027
                : 0.012
        );

        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(300, 300),
            makeMaterial(0x20251f, 1)
        );

        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.05;
        ground.receiveShadow = true;

        scene.add(ground);

        if (
            text.includes("road") ||
            text.includes("car") ||
            text.includes("drive")
        ) {
            createRoad();
        }

        if (
            text.includes("forest") ||
            text.includes("tree") ||
            text.includes("jungle")
        ) {
            createForest();
        }

        if (
            text.includes("house") ||
            text.includes("mansion") ||
            text.includes("building")
        ) {
            createHouse();
        }

        if (
            text.includes("rain") ||
            text.includes("storm")
        ) {
            createRain();
        }

        if (
            text.includes("water") ||
            text.includes("river")
        ) {
            createWater();
        }
    }

    function createRoad() {
        const road = new THREE.Mesh(
            new THREE.PlaneGeometry(10, 180),
            makeMaterial(0x24262a, 0.95)
        );

        road.rotation.x = -Math.PI / 2;
        road.position.set(0, 0.01, -45);
        scene.add(road);

        const lineMaterial = new THREE.MeshBasicMaterial({
            color: 0xd6c9a4
        });

        for (let z = 15; z > -110; z -= 8) {
            addBox(
                scene,
                "road-line",
                [0.12, 0.025, 3.5],
                [0, 0.035, z],
                lineMaterial
            );
        }
    }

    function createForest() {
        const treeMaterial = makeMaterial(0x172c20);
        const trunkMaterial = makeMaterial(0x493426);

        for (let i = 0; i < 75; i++) {
            const side = Math.random() > 0.5 ? 1 : -1;

            const x = side * (7 + Math.random() * 28);
            const z = 20 - Math.random() * 130;

            const height = 5 + Math.random() * 8;

            const tree = new THREE.Group();

            const trunk = new THREE.Mesh(
                new THREE.CylinderGeometry(
                    0.18,
                    0.35,
                    height * 0.55,
                    7
                ),
                trunkMaterial
            );

            trunk.position.y = height * 0.27;
            trunk.castShadow = true;
            tree.add(trunk);

            const leaves = new THREE.Mesh(
                new THREE.ConeGeometry(
                    1.4 + Math.random(),
                    height * 0.75,
                    8
                ),
                treeMaterial
            );

            leaves.position.y = height * 0.75;
            leaves.castShadow = true;
            tree.add(leaves);

            tree.position.set(x, 0, z);
            scene.add(tree);
        }
    }

    function createHouse() {
        const house = new THREE.Group();

        const wall = makeMaterial(0x48413b);
        const roof = makeMaterial(0x24201e);
        const wood = makeMaterial(0x251a15);

        addBox(
            house,
            "house-body",
            [12, 7, 9],
            [0, 3.5, -18],
            wall
        );

        const roofMesh = new THREE.Mesh(
            new THREE.ConeGeometry(8.5, 4.5, 4),
            roof
        );

        roofMesh.position.set(0, 9.2, -18);
        roofMesh.rotation.y = Math.PI / 4;
        roofMesh.scale.set(1, 0.65, 0.8);
        roofMesh.castShadow = true;

        house.add(roofMesh);

        addBox(
            house,
            "front-door",
            [1.7, 3.7, 0.2],
            [0, 1.85, -13.4],
            wood
        );

        const windowMaterial = new THREE.MeshStandardMaterial({
            color: 0xffbd63,
            emissive: 0xff7b18,
            emissiveIntensity: 2.5
        });

        addBox(
            house,
            "window",
            [1.5, 1.6, 0.15],
            [3.5, 4.6, -13.3],
            windowMaterial
        );

        const windowLight = new THREE.PointLight(
            0xffa34c,
            15,
            18
        );

        windowLight.position.set(3.5, 4.6, -11);
        scene.add(windowLight);

        scene.add(house);
    }

    function createWater() {
        const water = new THREE.Mesh(
            new THREE.PlaneGeometry(100, 100),
            new THREE.MeshStandardMaterial({
                color: 0x172f42,
                metalness: 0.55,
                roughness: 0.18,
                transparent: true,
                opacity: 0.88
            })
        );

        water.rotation.x = -Math.PI / 2;
        water.position.set(0, 0.03, -15);

        scene.add(water);
        activeScene.water = water;
    }

    // ---------- RAIN PARTICLES ----------
    function createRain() {
        const count = 1800;
        const positions = new Float32Array(count * 3);

        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 65;
            positions[i * 3 + 1] = Math.random() * 35;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 100;
        }

        const geometry = new THREE.BufferGeometry();

        geometry.setAttribute(
            "position",
            new THREE.BufferAttribute(positions, 3)
        );

        const rain = new THREE.Points(
            geometry,
            new THREE.PointsMaterial({
                color: 0xb7cce5,
                size: 0.075,
                transparent: true,
                opacity: 0.65
            })
        );

        rain.name = "rain-particles";
        scene.add(rain);

        activeScene.rain = rain;
    }

    // ---------- PROCEDURAL CHARACTER ----------
    // Fallback only. A rigged GLB character is preferred.
    function createFallbackCharacter() {
        const character = new THREE.Group();
        character.name = "fallback-character";

        const skin = makeMaterial(0xb98768);
        const clothes = makeMaterial(0x20232d);
        const pants = makeMaterial(0x252b38);
        const shoes = makeMaterial(0x111111);

        const torso = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.48, 1.05, 5, 10),
            clothes
        );

        torso.position.y = 2.25;
        torso.castShadow = true;
        character.add(torso);

        const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.37, 20, 16),
            skin
        );

        head.position.y = 3.35;
        head.scale.set(0.85, 1.12, 0.9);
        head.castShadow = true;
        character.add(head);

        const hair = new THREE.Mesh(
            new THREE.SphereGeometry(0.38, 16, 12),
            makeMaterial(0x111111)
        );

        hair.position.set(0, 3.57, -0.035);
        hair.scale.set(0.88, 0.55, 0.95);
        character.add(hair);

        const leftArm = new THREE.Group();
        const rightArm = new THREE.Group();

        function makeLimb(parent, x, material, length) {
            const limb = new THREE.Mesh(
                new THREE.CapsuleGeometry(0.15, length, 4, 8),
                material
            );

            limb.position.y = -length * 0.45;
            limb.castShadow = true;

            parent.position.set(x, 2.85, 0);
            parent.add(limb);

            character.add(parent);
        }

        makeLimb(leftArm, -0.58, clothes, 0.75);
        makeLimb(rightArm, 0.58, clothes, 0.75);

        const leftLeg = new THREE.Group();
        const rightLeg = new THREE.Group();

        function makeLeg(parent, x) {
            const leg = new THREE.Mesh(
                new THREE.CapsuleGeometry(0.19, 0.8, 4, 8),
                pants
            );

            leg.position.y = -0.55;
            leg.castShadow = true;

            const shoe = new THREE.Mesh(
                new THREE.BoxGeometry(0.38, 0.18, 0.65),
                shoes
            );

            shoe.position.set(0, -1.05, 0.13);
            shoe.castShadow = true;

            parent.position.set(x, 1.45, 0);
            parent.add(leg, shoe);

            character.add(parent);
        }

        makeLeg(leftLeg, -0.24);
        makeLeg(rightLeg, 0.24);

        character.userData.parts = {
            leftArm,
            rightArm,
            leftLeg,
            rightLeg
        };

        character.userData.fallback = true;

        character.position.set(0, 0, 5);
        scene.add(character);

        return character;
    }

    // ---------- GLTF / GLB LOADER ----------
    let GLTFLoaderClass = null;

    async function getGLTFLoader() {
        if (GLTFLoaderClass) return GLTFLoaderClass;

        try {
            const module = await import(
                "https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js"
            );

            GLTFLoaderClass = module.GLTFLoader;
            return GLTFLoaderClass;
        } catch (error) {
            console.error("GLTFLoader import failed:", error);
            throw new Error("GLTFLoader load aagala.");
        }
    }

    async function loadModel(url, filename) {
        const Loader = await getGLTFLoader();
        const loader = new Loader();

        return new Promise((resolve, reject) => {
            loader.load(
                url,
                (gltf) => {
                    const model = gltf.scene;

                    model.name = filename;
                    model.traverse((object) => {
                        if (object.isMesh) {
                            object.castShadow = true;
                            object.receiveShadow = true;

                            if (object.material) {
                                object.material.needsUpdate = true;
                            }
                        }
                    });

                    const entry = {
                        name: filename,
                        scene: model,
                        animations: gltf.animations || [],
                        mixer: null
                    };

                    loadedAssets.push(entry);
                    resolve(entry);
                },
                undefined,
                reject
            );
        });
    }

    function findAsset(keywords) {
        return loadedAssets.find((asset) => {
            const name = asset.name.toLowerCase();

            return keywords.some((word) =>
                name.includes(word)
            );
        });
    }

    function cloneAsset(asset) {
        if (!asset) return null;

        const model = asset.scene.clone(true);

        model.traverse((object) => {
            if (object.isMesh) {
                object.castShadow = true;
                object.receiveShadow = true;
            }
        });

        return model;
    }

    function playModelAnimations(asset, model) {
        if (!asset || !asset.animations.length) return null;

        const mixer = new THREE.AnimationMixer(model);

        asset.animations.forEach((clip) => {
            mixer.clipAction(clip).play();
        });

        mixers.push(mixer);

        return mixer;
    }

    // ---------- AUTOMATIC ASSET PLACEMENT ----------
    function placeUploadedAssets(prompt) {
        const text = prompt.toLowerCase();

        const carAsset = findAsset([
            "car", "vehicle", "automobile"
        ]);

        const houseAsset = findAsset([
            "house", "mansion", "building"
        ]);

        const treeAsset = findAsset([
            "tree", "forest"
        ]);

        const characterAsset = findAsset([
            "character", "man", "person", "hero"
        ]);

        if (text.includes("car") && carAsset) {
            const car = cloneAsset(carAsset);

            car.position.set(0, 0, 5);
            car.scale.setScalar(1);
            scene.add(car);

            activeScene.car = car;
        }

        if (
            (text.includes("house") || text.includes("mansion")) &&
            houseAsset
        ) {
            const house = cloneAsset(houseAsset);

            house.position.set(0, 0, -18);
            scene.add(house);
        }

        if (text.includes("forest") && treeAsset) {
            for (let i = 0; i < 12; i++) {
                const tree = cloneAsset(treeAsset);

                const side = i % 2 ? 1 : -1;

                tree.position.set(
                    side * (8 + Math.random() * 20),
                    0,
                    10 - i * 10
                );

                scene.add(tree);
            }
        }

        if (characterAsset) {
            const character = cloneAsset(characterAsset);

            character.position.set(0, 0, 5);
            scene.add(character);

            activeCharacter = character;
            activeMixer = playModelAnimations(
                characterAsset,
                character
            );
        } else {
            activeCharacter = createFallbackCharacter();
        }
    }

    // ---------- AUTO CAMERA DIRECTOR ----------
    function detectCamera(prompt) {
        const text = prompt.toLowerCase();

        if (
            text.includes("drone") ||
            text.includes("aerial") ||
            text.includes("bird's eye")
        ) return "drone";

        if (
            text.includes("close-up") ||
            text.includes("close up") ||
            text.includes("face")
        ) return "close";

        if (
            text.includes("over the shoulder") ||
            text.includes("over-shoulder")
        ) return "overShoulder";

        if (
            text.includes("low angle") ||
            text.includes("low-angle")
        ) return "low";

        if (text.includes("orbit")) return "orbit";

        if (
            text.includes("wide shot") ||
            text.includes("establishing shot")
        ) return "wide";

        if (
            text.includes("tracking") ||
            text.includes("follow")
        ) return "tracking";

        if (
            text.includes("running") ||
            text.includes("chase")
        ) return "tracking";

        return "cinematic";
    }

    function updateCamera(time) {
        if (!camera || !activeScene) return;

        const duration = engine.duration;
        const progress = Math.min(time / duration, 1);

        const character = activeCharacter;
        const target = character
            ? character.position
            : new THREE.Vector3(0, 0, 0);

        const cameraType = engine.cameraType;

        let x = 0;
        let y = 4;
        let z = 10;

        if (cameraType === "drone") {
            x = Math.sin(progress * Math.PI * 1.5) * 9;
            y = 18 - progress * 3;
            z = 13 - progress * 18;
        } else if (cameraType === "close") {
            x = 1.2;
            y = 3.15;
            z = 2.2;
        } else if (cameraType === "low") {
            x = 0;
            y = 1.15;
            z = 7;
        } else if (cameraType === "overShoulder") {
            x = 0.8;
            y = 3.1;
            z = 3.5;
        } else if (cameraType === "wide") {
            x = 0;
            y = 9;
            z = 20;
        } else if (cameraType === "orbit") {
            const angle = progress * Math.PI * 2;

            x = Math.cos(angle) * 8;
            y = 4.5;
            z = Math.sin(angle) * 8;
        } else {
            x = Math.sin(progress * Math.PI * 0.7) * 3;
            y = 4.2;
            z = 10 - progress * 5;
        }

        if (cameraType === "tracking") {
            x += Math.sin(progress * Math.PI * 1.2) * 1.5;
        }

        camera.position.lerp(
            new THREE.Vector3(
                target.x + x,
                target.y + y,
                target.z + z
            ),
            0.045
        );

        camera.lookAt(
            target.x,
            target.y + (cameraType === "close" ? 2.9 : 1.5),
            target.z - 2
        );
    }

    // ---------- CHARACTER MOVEMENT ----------
    function animateFallbackCharacter(time, prompt) {
        if (!activeCharacter?.userData?.fallback) return;

        const parts = activeCharacter.userData.parts;
        const text = prompt.toLowerCase();

        const walking =
            text.includes("walk") ||
            text.includes("running") ||
            text.includes("run") ||
            text.includes("chase") ||
            text.includes("climb");

        const running =
            text.includes("running") ||
            text.includes("run") ||
            text.includes("chase");

        const speed = running ? 12 : 6;
        const movement = walking
            ? Math.sin(time * speed)
            : 0;

        if (walking) {
            parts.leftLeg.rotation.x = movement * 0.55;
            parts.rightLeg.rotation.x = -movement * 0.55;

            parts.leftArm.rotation.x = -movement * 0.4;
            parts.rightArm.rotation.x = movement * 0.4;

            activeCharacter.position.z =
                5 - Math.min(time * (running ? 1.7 : 0.75), 12);
        } else {
            parts.leftArm.rotation.x =
                Math.sin(time * 1.2) * 0.035;

            parts.rightArm.rotation.x =
                Math.cos(time * 1.1) * 0.035;
        }

        activeCharacter.position.y =
            Math.abs(Math.sin(time * speed)) *
            (running ? 0.09 : 0.035);

        if (text.includes("turn")) {
            activeCharacter.rotation.y =
                Math.sin(time * 1.2) * 0.5;
        }
    }

    // ---------- ANIMATION UPDATE ----------
    function updateAnimation(delta, time) {
        mixers.forEach((mixer) => {
            mixer.update(delta);
        });

        if (activeScene?.rain) {
            const positions =
                activeScene.rain.geometry.attributes.position;

            for (let i = 0; i < positions.count; i++) {
                let y = positions.getY(i);

                y -= delta * 28;

                if (y < 0) {
                    y = 25 + Math.random() * 10;
                }

                positions.setY(i, y);
            }

            positions.needsUpdate = true;
        }

        if (activeScene?.water) {
            activeScene.water.position.y =
                0.03 + Math.sin(time * 2) * 0.025;
        }

        if (activeScene?.car) {
            activeScene.car.position.z =
                5 - Math.min(time * 2, 14);
        }

        animateFallbackCharacter(
            time,
            engine.prompt
        );

        updateCamera(time);
    }

    // ---------- RESET SCENE ----------
    function clearScene() {
        if (!scene) return;

        while (scene.children.length) {
            const object = scene.children[0];

            scene.remove(object);

            object.traverse?.((child) => {
                if (child.geometry) {
                    child.geometry.dispose();
                }

                if (child.material) {
                    const materials = Array.isArray(child.material)
                        ? child.material
                        : [child.material];

                    materials.forEach((material) => {
                        material.dispose();
                    });
                }
            });
        }

        mixers.length = 0;

        activeCharacter = null;
        activeMixer = null;
        activeScene = null;
    }

    // ---------- SCENE GENERATION ----------
    async function generateScene() {
        const prompt = promptInput?.value.trim();

        if (!prompt) {
            showStatus("First scene prompt type pannunga.", true);
            return;
        }

        initializeEngine();

        if (isPlaying) stopPreview();

        engine.prompt = prompt;
        engine.duration = Number(durationInput?.value || 6);
        engine.style = styleInput?.value || "realistic3d";
        engine.cameraType = detectCamera(prompt);
        engine.sceneTitle =
            sceneTitleInput?.value.trim() || "Untitled Scene";

        engine.elapsed = 0;

        clearScene();

        activeScene = {
            prompt,
            title: engine.sceneTitle,
            duration: engine.duration,
            camera: engine.cameraType
        };

        createLighting();
        createEnvironment(prompt);
        placeUploadedAssets(prompt);

        camera.position.set(0, 4, 10);
        camera.lookAt(0, 1.5, -3);

        updateDimensions();

        renderer.render(scene, camera);

        showStatus(
            "Scene ready. Camera: " +
            engine.cameraType +
            " | Duration: " +
            engine.duration +
            " seconds."
        );
    }

    // ---------- 2D STYLE PREVIEW ----------
    function draw2DScene(time) {
        const ctx = canvas.getContext("2d");

        if (!ctx) return;

        const width = canvas.width;
        const height = canvas.height;

        const prompt = engine.prompt.toLowerCase();

        ctx.clearRect(0, 0, width, height);

        const gradient = ctx.createLinearGradient(
            0, 0, 0, height
        );

        gradient.addColorStop(0, "#111b2b");
        gradient.addColorStop(0.65, "#273344");
        gradient.addColorStop(1, "#090d13");

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);

        // Ground
        ctx.fillStyle = "#182019";
        ctx.fillRect(0, height * 0.68, width, height * 0.32);

        // Environment silhouettes
        if (
            prompt.includes("forest") ||
            prompt.includes("tree")
        ) {
            ctx.fillStyle = "#101d19";

            for (let i = 0; i < 18; i++) {
                const x = i * width / 17;

                ctx.beginPath();
                ctx.moveTo(x - 55, height * 0.7);
                ctx.lineTo(x, height * (0.25 + (i % 4) * 0.04));
                ctx.lineTo(x + 55, height * 0.7);
                ctx.fill();
            }
        }

        if (
            prompt.includes("house") ||
            prompt.includes("mansion")
        ) {
            ctx.fillStyle = "#17191e";
            ctx.fillRect(
                width * 0.63,
                height * 0.35,
                width * 0.24,
                height * 0.38
            );

            ctx.fillStyle = "#e8a54d";
            ctx.fillRect(
                width * 0.73,
                height * 0.47,
                width * 0.035,
                height * 0.07
            );
        }

        if (
            prompt.includes("road") ||
            prompt.includes("car")
        ) {
            ctx.fillStyle = "#24272b";

            ctx.beginPath();
            ctx.moveTo(width * 0.35, height);
            ctx.lineTo(width * 0.47, height * 0.64);
            ctx.lineTo(width * 0.57, height * 0.64);
            ctx.lineTo(width * 0.78, height);
            ctx.fill();
        }

        // Moving character silhouette
        const movement = Math.sin(time * 5) * 14;
        const characterX =
            width * 0.5 + Math.min(time * width * 0.018, width * 0.15);

        ctx.fillStyle = "#11151b";

        ctx.beginPath();
        ctx.arc(
            characterX,
            height * 0.48,
            height * 0.035,
            0,
            Math.PI * 2
        );
        ctx.fill();

        ctx.fillRect(
            characterX - 18,
            height * 0.52,
            36,
            height * 0.16
        );

        ctx.save();
        ctx.translate(characterX, height * 0.56);

        ctx.strokeStyle = "#11151b";
        ctx.lineWidth = 12;

        ctx.beginPath();
        ctx.moveTo(-8, 20);
        ctx.lineTo(-22 + movement * 0.3, 65);
        ctx.moveTo(8, 20);
        ctx.lineTo(22 - movement * 0.3, 65);
        ctx.stroke();

        ctx.restore();

        // Atmospheric fog
        const fog = ctx.createLinearGradient(
            0,
            height * 0.55,
            0,
            height
        );

        fog.addColorStop(0, "rgba(190,205,220,0)");
        fog.addColorStop(1, "rgba(190,205,220,0.12)");

        ctx.fillStyle = fog;
        ctx.fillRect(0, 0, width, height);
    }

    // ---------- RENDER LOOP ----------
    function renderLoop() {
        if (!isPlaying) return;

        const delta = Math.min(clock.getDelta(), 0.05);

        engine.elapsed += delta;

        const time = Math.min(
            engine.elapsed,
            engine.duration
        );

        if (engine.style === "realistic3d") {
            updateAnimation(delta, time);
            renderer.render(scene, camera);
        } else {
            draw2DScene(time);
        }

        if (engine.elapsed >= engine.duration) {
            stopPreview();
            showStatus("Scene preview completed.");
            return;
        }

        animationFrame = requestAnimationFrame(renderLoop);
    }

    // ---------- AUDIO ----------
    function loadAudioFile(input, type) {
        if (!input?.files?.length) return;

        const file = input.files[0];
        const url = URL.createObjectURL(file);

        if (type === "voice") {
            if (voiceAudio) {
                voiceAudio.pause();
                voiceAudio.removeAttribute("src");
            }

            voiceAudio = new Audio(url);
            voiceAudio.preload = "auto";
        } else {
            if (musicAudio) {
                musicAudio.pause();
                musicAudio.removeAttribute("src");
            }

            musicAudio = new Audio(url);
            musicAudio.preload = "auto";
            musicAudio.loop = true;
        }

        showStatus(
            type === "voice"
                ? "Voice audio loaded."
                : "Background music loaded."
        );
    }

    function setupAudioCapture(audio) {
        if (!audio || !audioContext) return;

        if (audioSources.has(audio)) return;

        const source =
            audioContext.createMediaElementSource(audio);

        source.connect(audioContext.destination);
        source.connect(audioDestination);

        audioSources.set(audio, source);
    }

    async function playAudio() {
        if (!voiceAudio && !musicAudio) return;

        try {
            audioContext =
                audioContext ||
                new AudioContext();

            audioDestination =
                audioDestination ||
                audioContext.createMediaStreamDestination();

            await audioContext.resume();

            setupAudioCapture(voiceAudio);
            setupAudioCapture(musicAudio);

            if (voiceAudio) {
                voiceAudio.currentTime = 0;
                await voiceAudio.play().catch(() => {});
            }

            if (musicAudio) {
                musicAudio.currentTime = 0;
                await musicAudio.play().catch(() => {});
            }
        } catch (error) {
            console.warn("Audio playback issue:", error);
        }
    }

    function stopAudio() {
        [voiceAudio, musicAudio].forEach((audio) => {
            if (audio) {
                audio.pause();
                audio.currentTime = 0;
            }
        });
    }

    // ---------- PREVIEW ----------
    async function startPreview() {
        if (!activeScene) {
            await generateScene();

            if (!activeScene) return;
        }

        stopPreview();

        engine.elapsed = 0;
        isPlaying = true;

        clock.start();

        if (engine.style !== "realistic3d") {
            draw2DScene(0);
        }

        playAudio();

        showStatus("Playing cinematic scene...");

        animationFrame = requestAnimationFrame(renderLoop);
    }

    function stopPreview() {
        isPlaying = false;

        if (animationFrame) {
            cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }

        stopAudio();
    }

    // ---------- VIDEO EXPORT ----------
    function getSupportedMimeType() {
        const types = [
            "video/webm;codecs=vp9,opus",
            "video/webm;codecs=vp8,opus",
            "video/webm"
        ];

        return types.find((type) =>
            MediaRecorder.isTypeSupported(type)
        ) || "";
    }

    async function exportVideo() {
        if (!activeScene) {
            await generateScene();

            if (!activeScene) return;
        }

        if (!canvas.captureStream || !window.MediaRecorder) {
            showStatus(
                "Indha browser video export support pannala.",
                true
            );
            return;
        }

        stopPreview();

        recordedChunks = [];

        const fps = 30;
        const stream = canvas.captureStream(fps);

        await playAudio();

        if (audioDestination) {
            audioDestination.stream
                .getAudioTracks()
                .forEach((track) => stream.addTrack(track));
        }

        const mimeType = getSupportedMimeType();

        try {
            recorder = new MediaRecorder(
                stream,
                mimeType
                    ? {
                        mimeType,
                        videoBitsPerSecond: 8000000
                    }
                    : undefined
            );
        } catch (error) {
            showStatus(
                "Video recorder start aagala: " + error.message,
                true
            );
            return;
        }

        recorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) {
                recordedChunks.push(event.data);
            }
        };

        recorder.onerror = (event) => {
            showStatus("Export error: " + event.error, true);
        };

        recorder.onstop = () => {
            const blob = new Blob(recordedChunks, {
                type: recorder.mimeType || "video/webm"
            });

            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");

            const safeTitle = (
                titleInput?.value || "animation-scene"
            ).replace(/[^a-z0-9-_]/gi, "_");

            const safeScene = (
                sceneTitleInput?.value || "scene"
            ).replace(/[^a-z0-9-_]/gi, "_");

            link.href = url;
            link.download =
                safeTitle + "-" + safeScene + ".webm";

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 10000);

            stream.getTracks().forEach((track) => track.stop());

            stopAudio();

            isRendering = false;
            showStatus("Video export completed.");
        };

        isRendering = true;

        recorder.start();

        engine.elapsed = 0;
        isPlaying = true;
        clock.start();

        showStatus("Rendering video... Please wait.");

        renderLoop();

        const checkExport = setInterval(() => {
            if (!isPlaying || engine.elapsed >= engine.duration) {
                clearInterval(checkExport);

                if (recorder && recorder.state !== "inactive") {
                    recorder.stop();
                }
            }
        }, 100);
    }

    // ---------- CHARACTER REFERENCE ----------
    function loadCharacterReference() {
        const file = characterReferenceInput?.files?.[0];

        if (!file) return;

        if (characterReferenceURL) {
            URL.revokeObjectURL(characterReferenceURL);
        }

        characterReferenceURL = URL.createObjectURL(file);

        showStatus(
            "Character reference loaded. Idhu visual reference mattum; automatic 3D conversion illa."
        );
    }

    // ---------- ASSET UPLOAD ----------
    async function loadUploadedFiles() {
        const files = Array.from(
            assetUploadInput?.files || []
        );

        if (!files.length) return;

        let success = 0;

        for (const file of files) {
            const extension =
                file.name.split(".").pop().toLowerCase();

            if (!["glb", "gltf"].includes(extension)) {
                showStatus(
                    file.name +
                    " image/texture file. GLB/GLTF model dhaan 3D model-ah load aagum."
                );
                continue;
            }

            const url = URL.createObjectURL(file);
            assetURLs.push(url);

            try {
                await loadModel(url, file.name);
                success++;
            } catch (error) {
                console.error(error);

                showStatus(
                    file.name + " load aagala.",
                    true
                );
            }
        }

        renderAssetLibrary();

        showStatus(
            success +
            " 3D model(s) loaded successfully."
        );
    }

    function renderAssetLibrary() {
        if (!assetLibraryMount) return;

        assetLibraryMount.innerHTML = "";

        if (!loadedAssets.length) {
            assetLibraryMount.textContent =
                "Uploaded 3D models inga display aagum.";
            return;
        }

        loadedAssets.forEach((asset) => {
            const item = document.createElement("div");

            item.textContent =
                "✓ " + asset.name +
                (asset.animations.length
                    ? " — " + asset.animations.length + " animation(s)"
                    : " — No embedded animation");

            item.style.padding = "8px";
            item.style.marginBottom = "6px";
            item.style.background = "#272b3b";
            item.style.borderRadius = "8px";

            assetLibraryMount.appendChild(item);
        });
    }

    // ---------- BUTTON EVENTS ----------
    generateBtn?.addEventListener("click", generateScene);
    previewBtn?.addEventListener("click", startPreview);
    stopBtn?.addEventListener("click", stopPreview);
    exportBtn?.addEventListener("click", exportVideo);

    characterReferenceInput?.addEventListener(
        "change",
        loadCharacterReference
    );

    assetUploadInput?.addEventListener(
        "change",
        loadUploadedFiles
    );

    voiceUploadInput?.addEventListener(
        "change",
        () => loadAudioFile(voiceUploadInput, "voice")
    );

    musicUploadInput?.addEventListener(
        "change",
        () => loadAudioFile(musicUploadInput, "music")
    );

    ratioInput?.addEventListener(
        "change",
        updateDimensions
    );

    qualityInput?.addEventListener(
        "change",
        updateDimensions
    );

    // ---------- INITIAL STATE ----------
    initializeEngine();

    showStatus(
        "ANIMATION STUDIO 3D Engine ready. Enter one scene prompt."
    );

    console.log(
        "ANIMATION STUDIO Cinematic Engine initialized."
    );

})();
