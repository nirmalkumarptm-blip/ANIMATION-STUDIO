
"use strict";

// ==========================================
// ANIMATION STUDIO - 2D + CINEMATIC 3D
// ==========================================

const canvas = document.getElementById("videoCanvas");
const ctx = canvas.getContext("2d");

const sceneList = document.getElementById("sceneList");

const addSceneBtn = document.getElementById("addScene");
const generateScenesBtn = document.getElementById("generateScenesBtn");
const previewBtn = document.getElementById("previewBtn");
const stopBtn = document.getElementById("stopBtn");
const exportBtn = document.getElementById("exportBtn");

const statusMessage = document.getElementById("statusMessage");

const promptInput = document.getElementById("videoPrompt");
const titleInput = document.getElementById("videoTitle");
const styleInput = document.getElementById("videoStyle");
const durationInput = document.getElementById("videoDuration");
const ratioInput = document.getElementById("videoRatio");
const sceneCountInput = document.getElementById("sceneCount");

const threeContainer = document.getElementById("clay3DContainer");

let scenes = [];
let animationFrame = null;
let startTime = 0;
let isPlaying = false;
let currentMode = "idle";

let recorder = null;
let recordingStream = null;
let recordedChunks = [];
let recordingMimeType = "video/webm";
let recordingExtension = "webm";

let threeScene = null;
let threeCamera = null;
let threeRenderer = null;
let threeWorld = null;

let active3DScene = null;
let lastRenderedScene = null;

const THREE_AVAILABLE = typeof THREE !== "undefined";

// ==========================================
// STATUS
// ==========================================

function updateStatus(message) {
    if (statusMessage) {
        statusMessage.textContent = message;
    }
}

function is3DMode() {
    return styleInput.value === "realistic3d";
}

// ==========================================
// VIDEO DIMENSIONS
// ==========================================

function getVideoDimensions() {
    const ratio = ratioInput.value;

    if (ratio === "16:9") {
        return { width: 1920, height: 1080 };
    }

    if (ratio === "1:1") {
        return { width: 1080, height: 1080 };
    }

    return { width: 1080, height: 1920 };
}

function setCanvasSize(preview = false) {
    let size = getVideoDimensions();

    if (preview) {
        if (ratioInput.value === "16:9") {
            size = { width: 960, height: 540 };
        } else if (ratioInput.value === "1:1") {
            size = { width: 540, height: 540 };
        } else {
            size = { width: 540, height: 960 };
        }
    }

    canvas.width = size.width;
    canvas.height = size.height;

    if (threeRenderer) {
        resize3DRenderer();
    }
}

// ==========================================
// PROMPT SPLITTER
// ==========================================

function splitPrompt(text, count) {
    const cleanText = text.replace(/\s+/g, " ").trim();

    if (!cleanText) return [];

    const sentences = cleanText.match(/[^.!?]+[.!?]?/g) || [cleanText];
    const parts = sentences.map(item => item.trim()).filter(Boolean);

    if (parts.length >= count) {
        const result = [];

        for (let i = 0; i < count; i++) {
            const start = Math.floor(i * parts.length / count);
            const end = Math.floor((i + 1) * parts.length / count);

            result.push(parts.slice(start, end).join(" "));
        }

        return result;
    }

    const words = cleanText.split(" ");
    const result = [];

    for (let i = 0; i < count; i++) {
        const start = Math.floor(i * words.length / count);
        const end = Math.floor((i + 1) * words.length / count);

        const part = words.slice(start, end).join(" ");

        if (part) result.push(part);
    }

    return result;
}

// ==========================================
// VISUAL DETECTION
// ==========================================

function detectVisualType(description) {
    const text = description.toLowerCase();

    if (/temple|mandir|gopuram|shrine|worship|shiva|rajarajeswaram|vimana/.test(text)) {
        return "temple";
    }

    if (/king|raja|chola|emperor|palace|royal|court/.test(text)) {
        return "kingdom";
    }

    if (/elephant|army|soldier|warrior|battle/.test(text)) {
        return "army";
    }

    if (/stone|granite|sculptor|construction|builder|worker/.test(text)) {
        return "construction";
    }

    if (/village|farm|farmer|hut|rural|countryside/.test(text)) {
        return "village";
    }

    if (/forest|jungle|tree|wildlife|woodland/.test(text)) {
        return "forest";
    }

    if (/mountain|hill|valley|peak|waterfall/.test(text)) {
        return "mountain";
    }

    if (/city|town|street|building|traffic|urban/.test(text)) {
        return "city";
    }

    if (/river|cauvery|kaveri|lake|ocean|sea|beach|boat/.test(text)) {
        return "water";
    }

    return "nature";
}

// ==========================================
// CREATE SCENES
// ==========================================

function createScenesFromText() {
    const prompt = promptInput.value.trim();

    if (!prompt) {
        updateStatus("Please enter your video story first.");
        promptInput.focus();
        return;
    }

    stopAnimation();

    const count = Math.max(1, Math.min(30, Number(sceneCountInput.value) || 5));
    const parts = splitPrompt(prompt, count);

    scenes = parts.map((description, index) => ({
        id: Date.now() + index,
        title: index === 0
            ? titleInput.value.trim() || "Introduction"
            : `Scene ${index + 1}`,
        description,
        visualType: detectVisualType(description),
        image: null
    }));

    renderScenes();

    active3DScene = null;

    if (scenes.length) {
        drawScene(scenes[0], 0);
    }

    updateStatus(`${scenes.length} scenes created successfully.`);
}

// ==========================================
// ADD SCENE
// ==========================================

function addScene() {
    scenes.push({
        id: Date.now() + Math.random(),
        title: "New Scene",
        description: "",
        visualType: "nature",
        image: null
    });

    renderScenes();
    updateStatus("New scene added.");
}

// ==========================================
// SCENE EDITOR
// ==========================================

function renderScenes() {
    sceneList.innerHTML = "";

    scenes.forEach((scene, index) => {
        const card = document.createElement("div");
        card.className = "scene-card";

        const heading = document.createElement("h3");
        heading.textContent = `SCENE ${index + 1}`;

        const titleGroup = document.createElement("div");
        titleGroup.className = "form-group";

        const titleLabel = document.createElement("label");
        titleLabel.textContent = "Scene Title";

        const titleField = document.createElement("input");
        titleField.type = "text";
        titleField.value = scene.title;

        titleField.addEventListener("input", () => {
            scene.title = titleField.value;
        });

        titleGroup.append(titleLabel, titleField);

        const descriptionGroup = document.createElement("div");
        descriptionGroup.className = "form-group";

        const descriptionLabel = document.createElement("label");
        descriptionLabel.textContent = "Scene Description";

        const descriptionField = document.createElement("textarea");
        descriptionField.value = scene.description;

        descriptionField.addEventListener("input", () => {
            scene.description = descriptionField.value;
            scene.visualType = detectVisualType(scene.description);
            active3DScene = null;
        });

        descriptionGroup.append(descriptionLabel, descriptionField);

        const imageGroup = document.createElement("div");
        imageGroup.className = "form-group";

        const imageLabel = document.createElement("label");
        imageLabel.textContent = "Upload Illustration (Optional)";

        const imageField = document.createElement("input");
        imageField.type = "file";
        imageField.accept = "image/*";

        imageField.addEventListener("change", () => {
            const file = imageField.files[0];

            if (!file) return;

            const reader = new FileReader();

            reader.onload = () => {
                const image = new Image();

                image.onload = () => {
                    scene.image = image;
                    updateStatus(`Scene ${index + 1} illustration loaded.`);
                };

                image.src = reader.result;
            };

            reader.readAsDataURL(file);
        });

        imageGroup.append(imageLabel, imageField);

        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.className = "remove-btn";
        removeButton.textContent = "Remove Scene";

        removeButton.addEventListener("click", () => {
            stopAnimation();

            scenes = scenes.filter(item => item.id !== scene.id);

            renderScenes();

            active3DScene = null;

            if (scenes.length) {
                drawScene(scenes[0], 0);
            } else {
                draw2DBackground();
            }

            updateStatus("Scene removed.");
        });

        card.append(
            heading,
            titleGroup,
            descriptionGroup,
            imageGroup,
            removeButton
        );

        sceneList.appendChild(card);
    });
}

// ==========================================
// 2D BACKGROUND
// ==========================================

function draw2DBackground() {
    const w = canvas.width;
    const h = canvas.height;

    const gradient = ctx.createLinearGradient(0, 0, 0, h);

    gradient.addColorStop(0, "#18243b");
    gradient.addColorStop(0.55, "#b76b43");
    gradient.addColorStop(1, "#293c2b");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "rgba(255,221,145,0.9)";
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.23, Math.min(w, h) * 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(35,45,47,0.45)";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.63);
    ctx.quadraticCurveTo(w * 0.25, h * 0.48, w * 0.5, h * 0.63);
    ctx.quadraticCurveTo(w * 0.75, h * 0.78, w, h * 0.59);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
}

// ==========================================
// 2D ENVIRONMENT
// ==========================================

function draw2DEnvironment(type) {
    const w = canvas.width;
    const h = canvas.height;

    if (type === "water") {
        ctx.fillStyle = "#267caa";
        ctx.fillRect(0, h * 0.48, w, h * 0.52);

        ctx.strokeStyle = "#8bd5e8";
        ctx.lineWidth = Math.max(2, w * 0.003);

        for (let i = 0; i < 10; i++) {
            ctx.beginPath();
            ctx.moveTo(w * 0.08, h * (0.55 + i * 0.04));
            ctx.lineTo(w * 0.85, h * (0.55 + i * 0.04));
            ctx.stroke();
        }

        return;
    }

    if (type === "temple" || type === "kingdom") {
        ctx.fillStyle = "#6b4930";
        ctx.fillRect(w * 0.25, h * 0.65, w * 0.5, h * 0.25);

        ctx.fillStyle = "#bd8950";

        for (let i = 0; i < 7; i++) {
            const tierWidth = w * (0.43 - i * 0.045);
            const y = h * (0.65 - i * 0.055);

            ctx.beginPath();
            ctx.moveTo(w / 2 - tierWidth / 2, y);
            ctx.lineTo(w / 2 + tierWidth / 2, y);
            ctx.lineTo(w / 2 + tierWidth / 2 - 20, y - h * 0.045);
            ctx.lineTo(w / 2 - tierWidth / 2 + 20, y - h * 0.045);
            ctx.closePath();
            ctx.fill();
        }

        return;
    }

    if (type === "forest" || type === "nature" || type === "village") {
        ctx.fillStyle = "#467d42";
        ctx.fillRect(0, h * 0.68, w, h * 0.32);

        for (let i = 0; i < 7; i++) {
            const x = w * (i / 6);

            ctx.fillStyle = "#704b32";
            ctx.fillRect(x - 15, h * 0.48, 30, h * 0.22);

            ctx.fillStyle = "#397b47";
            ctx.beginPath();
            ctx.arc(x, h * 0.46, h * 0.08, 0, Math.PI * 2);
            ctx.fill();
        }

        return;
    }

    if (type === "mountain") {
        ctx.fillStyle = "#718b9d";
        ctx.beginPath();
        ctx.moveTo(0, h * 0.75);
        ctx.lineTo(w * 0.3, h * 0.2);
        ctx.lineTo(w * 0.52, h * 0.75);
        ctx.fill();

        ctx.fillStyle = "#536f83";
        ctx.beginPath();
        ctx.moveTo(w * 0.35, h * 0.75);
        ctx.lineTo(w * 0.7, h * 0.12);
        ctx.lineTo(w, h * 0.75);
        ctx.fill();

        return;
    }

    ctx.fillStyle = "#6caa70";
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
}

// ==========================================
// 2D TEXT
// ==========================================

function draw2DText(scene) {
    const w = canvas.width;
    const h = canvas.height;

    const panelY = h * 0.79;
    const panelHeight = h * 0.18;

    ctx.fillStyle = "rgba(12,15,24,0.82)";
    ctx.fillRect(0, panelY, w, panelHeight);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const scale = Math.min(w, h) / 1080;

    ctx.fillStyle = "#f6d58c";
    ctx.font = `bold ${Math.max(16, 42 * scale)}px Georgia`;

    ctx.fillText(
        scene.title || "ANIMATION STUDIO",
        w / 2,
        panelY + panelHeight * 0.28,
        w * 0.88
    );

    ctx.fillStyle = "#ffffff";
    ctx.font = `${Math.max(12, 25 * scale)}px Arial`;

    ctx.fillText(
        scene.description || "",
        w / 2,
        panelY + panelHeight * 0.62,
        w * 0.85
    );
}

// ==========================================
// 2D RENDER
// ==========================================

function draw2DScene(scene) {
    draw2DBackground();

    if (scene.image && scene.image.complete && scene.image.naturalWidth > 0) {
        const image = scene.image;

        const scale = Math.max(
            canvas.width / image.width,
            canvas.height / image.height
        );

        const iw = image.width * scale;
        const ih = image.height * scale;

        ctx.drawImage(
            image,
            (canvas.width - iw) / 2,
            (canvas.height - ih) / 2,
            iw,
            ih
        );
    } else {
        draw2DEnvironment(scene.visualType || "nature");
    }

    draw2DText(scene);
}

// ==========================================
// 3D MATERIALS AND OBJECT HELPERS
// ==========================================

function makeMaterial(color, roughness = 0.9, metalness = 0) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness
    });
}

function addBox(parent, w, h, d, material, x, y, z) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        material
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);

    return mesh;
}

function addSphere(parent, radius, material, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 24, 20),
        material
    );

    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;

    parent.add(mesh);

    return mesh;
}

function addCylinder(parent, top, bottom, height, material, x, y, z, segments = 16) {
    const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(top, bottom, height, segments),
        material
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;

    parent.add(mesh);

    return mesh;
}

// ==========================================
// 3D TREE
// ==========================================

function createTree(parent, x, z, size = 1) {
    const tree = new THREE.Group();

    const trunkMaterial = makeMaterial("#65402b");
    const leafMaterial = makeMaterial("#315d36");

    addCylinder(
        tree,
        0.12 * size,
        0.2 * size,
        1.7 * size,
        trunkMaterial,
        0,
        0.85 * size,
        0
    );

    addSphere(
        tree,
        0.85 * size,
        leafMaterial,
        0,
        1.9 * size,
        0,
        1,
        1.15,
        0.9
    );

    tree.position.set(x, 0, z);
    parent.add(tree);

    return tree;
}

// ==========================================
// ANCIENT HOUSE
// ==========================================

function createAncientHouse(parent, x, z, size = 1) {
    const house = new THREE.Group();

    const wall = makeMaterial("#c7a477");
    const roofMaterial = makeMaterial("#75412e");
    const dark = makeMaterial("#38251c");

    addBox(
        house,
        2.3 * size,
        1.7 * size,
        1.9 * size,
        wall,
        0,
        0.85 * size,
        0
    );

    const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.65 * size, 1.1 * size, 4),
        roofMaterial
    );

    roof.position.y = 2.15 * size;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);

    addBox(
        house,
        0.55 * size,
        1.1 * size,
        0.08 * size,
        dark,
        0,
        0.55 * size,
        0.97 * size
    );

    house.position.set(x, 0, z);
    parent.add(house);

    return house;
}

// ==========================================
// CHOLA TEMPLE
// ==========================================

function createCholaTemple(parent, x = 0, z = -12, scale = 1) {
    const temple = new THREE.Group();

    const granite = makeMaterial("#96765b");
    const darkGranite = makeMaterial("#73563f");
    const gold = makeMaterial("#c49a43", 0.55, 0.25);

    addBox(temple, 7 * scale, 0.8 * scale, 5 * scale,
        darkGranite, 0, 0.4 * scale, 0);

    addBox(temple, 6.2 * scale, 0.4 * scale, 4.4 * scale,
        granite, 0, 0.95 * scale, 0);

    addBox(temple, 4.3 * scale, 3.2 * scale, 3.8 * scale,
        darkGranite, 0, 2.7 * scale, -0.2 * scale);

    const door = makeMaterial("#38241b");

    addBox(temple, 1.1 * scale, 2.3 * scale, 0.12 * scale,
        door, 0, 2.1 * scale, 1.76 * scale);

    const pillarMaterial = makeMaterial("#b2936a");

    for (const px of [-2.5, -1.7, 1.7, 2.5]) {
        addCylinder(
            temple,
            0.16 * scale,
            0.2 * scale,
            2.4 * scale,
            pillarMaterial,
            px * scale,
            1.8 * scale,
            2.1 * scale
        );
    }

    // Vimana tiers
    for (let i = 0; i < 9; i++) {
        const width = (5.1 - i * 0.47) * scale;
        const height = 0.68 * scale;

        addBox(
            temple,
            width,
            height,
            width * 0.8,
            i % 2 === 0 ? granite : darkGranite,
            0,
            (4.6 + i * 0.58) * scale,
            0
        );

        addBox(
            temple,
            width * 1.04,
            0.09 * scale,
            width * 0.84,
            gold,
            0,
            (4.27 + i * 0.58) * scale,
            0
        );
    }

    addSphere(
        temple,
        0.6 * scale,
        gold,
        0,
        10.2 * scale,
        0,
        1,
        0.7,
        1
    );

    const finial = new THREE.Mesh(
        new THREE.ConeGeometry(0.28 * scale, 0.8 * scale, 12),
        gold
    );

    finial.position.y = 10.85 * scale;
    temple.add(finial);

    temple.position.set(x, 0, z);
    parent.add(temple);

    return temple;
}

// ==========================================
// RAJA RAJA CHOLA CHARACTER
// ==========================================

function createCholaKing(parent, x = 0, z = 2) {
    const king = new THREE.Group();

    const skin = makeMaterial("#a96e4c");
    const gold = makeMaterial("#d4a33d", 0.55, 0.35);
    const cloth = makeMaterial("#a62f24");
    const dark = makeMaterial("#211b18");
    const white = makeMaterial("#e8dfc7");

    addSphere(king, 0.22, skin, -0.27, 0.2, 0.05, 1.5, 0.6, 2);
    addSphere(king, 0.22, skin, 0.27, 0.2, 0.05, 1.5, 0.6, 2);

    addBox(king, 0.85, 1.3, 0.5, white, 0, 0.85, 0);
    addBox(king, 1.05, 0.35, 0.58, cloth, 0, 1.3, 0);

    addSphere(king, 0.58, skin, 0, 2.05, 0, 1, 1.2, 0.7);

    const necklace = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.045, 8, 32, Math.PI),
        gold
    );

    necklace.position.set(0, 2.2, 0.39);
    necklace.rotation.x = Math.PI;
    king.add(necklace);

    addSphere(king, 0.42, skin, 0, 3.05, 0, 0.9, 1.08, 0.85);
    addSphere(king, 0.43, dark, 0, 3.27, -0.05, 1, 0.5, 0.9);

    const eyeMaterial = makeMaterial("#17120f");

    addSphere(king, 0.045, eyeMaterial, -0.15, 3.1, 0.36);
    addSphere(king, 0.045, eyeMaterial, 0.15, 3.1, 0.36);

    addSphere(king, 0.12, dark, 0, 2.91, 0.38, 1.8, 0.35, 0.4);

    addCylinder(king, 0.31, 0.39, 0.25, gold, 0, 3.48, 0);

    const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 0.75, 12),
        gold
    );

    crown.position.y = 3.95;
    king.add(crown);

    const leftArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.14, 0.8, 8, 12),
        skin
    );

    leftArm.position.set(-0.68, 2.05, 0);
    leftArm.rotation.z = -0.5;
    king.add(leftArm);

    const rightArm = leftArm.clone();
    rightArm.position.x = 0.68;
    rightArm.rotation.z = 0.5;
    king.add(rightArm);

    const bracelet = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.045, 8, 16),
        gold
    );

    bracelet.position.set(-0.93, 1.85, 0);
    king.add(bracelet);

    const bracelet2 = bracelet.clone();
    bracelet2.position.x = 0.93;
    king.add(bracelet2);

    king.position.set(x, 0, z);
    king.scale.setScalar(0.95);

    king.userData.leftArm = leftArm;
    king.userData.rightArm = rightArm;

    parent.add(king);

    return king;
}

// ==========================================
// ELEPHANT
// ==========================================

function createElephant(parent, x, z, size = 1) {
    const elephant = new THREE.Group();

    const grey = makeMaterial("#686d70");
    const ivory = makeMaterial("#e6d7b9");

    addSphere(elephant, 0.8, grey, 0, 1.25, 0, 1.3, 0.9, 1.6);
    addSphere(elephant, 0.55, grey, 0, 1.65, 0.85, 1, 1, 0.9);

    const trunk = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, 0.75, 8, 12),
        grey
    );

    trunk.position.set(0, 1.05, 1.35);
    trunk.rotation.x = -0.55;
    elephant.add(trunk);

    [-1, 1].forEach(side => {
        const tusk = new THREE.Mesh(
            new THREE.ConeGeometry(0.1, 0.55, 12),
            ivory
        );

        tusk.position.set(side * 0.4, 1.35, 1.35);
        tusk.rotation.x = -Math.PI / 2;
        elephant.add(tusk);
    });

    for (const lx of [-0.48, 0.48]) {
        for (const lz of [-0.48, 0.48]) {
            addCylinder(
                elephant,
                0.17,
                0.2,
                0.85,
                grey,
                lx,
                0.45,
                lz
            );
        }
    }

    elephant.position.set(x, 0, z);
    elephant.scale.setScalar(size);

    parent.add(elephant);

    return elephant;
}

// ==========================================
// RIVER
// ==========================================

function createRiver(parent) {
    const material = new THREE.MeshStandardMaterial({
        color: "#287f9e",
        roughness: 0.25,
        metalness: 0.1
    });

    const river = new THREE.Mesh(
        new THREE.PlaneGeometry(75, 24, 32, 16),
        material
    );

    river.rotation.x = -Math.PI / 2;
    river.position.set(0, 0.035, -7);
    river.receiveShadow = true;

    parent.add(river);

    const bankMaterial = makeMaterial("#b29a65");

    addBox(parent, 75, 0.35, 2.5, bankMaterial, 0, 0.05, 6);

    return river;
}

// ==========================================
// FIELDS
// ==========================================

function createFields(parent) {
    const soil = makeMaterial("#547b38");
    const crop = makeMaterial("#719b42");

    const field = new THREE.Mesh(
        new THREE.PlaneGeometry(100, 100),
        soil
    );

    field.rotation.x = -Math.PI / 2;
    field.position.y = -0.02;
    field.receiveShadow = true;

    parent.add(field);

    for (let row = 0; row < 18; row++) {
        addBox(
            parent,
            90,
            0.025,
            0.045,
            crop,
            0,
            0.02,
            -35 + row * 4
        );
    }
}

// ==========================================
// ANCIENT CHOLA CITY
// ==========================================

function createCholaCity(parent) {
    for (let i = 0; i < 12; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (9 + Math.floor(i / 2) * 4);
        const z = -24 + Math.floor(i / 2) * 7;

        createAncientHouse(parent, x, z, 0.8 + (i % 3) * 0.12);
    }

    for (let i = 0; i < 10; i++) {
        const side = i % 2 === 0 ? -1 : 1;

        createTree(
            parent,
            side * (12 + Math.floor(i / 2) * 5),
            12 - Math.floor(i / 2) * 8,
            0.8 + (i % 3) * 0.2
        );
    }
}

// ==========================================
// CLOUDS
// ==========================================

function createCloud(parent, x, y, z, scale = 1) {
    const cloud = new THREE.Group();

    const material = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 1,
        transparent: true,
        opacity: 0.85
    });

    const parts = [
        [-0.7, 0, 0, 0.65],
        [0, 0.2, 0, 0.85],
        [0.7, 0, 0, 0.6],
        [0.1, -0.1, 0.35, 0.65]
    ];

    parts.forEach(([px, py, pz, size]) => {
        addSphere(cloud, size, material, px, py, pz, 1.2, 0.8, 0.9);
    });

    cloud.position.set(x, y, z);
    cloud.scale.setScalar(scale);
    cloud.userData.isCloud = true;

    parent.add(cloud);

    return cloud;
}

// ==========================================
// 3D WORLD BUILD
// ==========================================

function dispose3DGroup(group) {
    group.traverse(object => {
        if (object.geometry) {
            object.geometry.dispose();
        }

        if (object.material) {
            if (Array.isArray(object.material)) {
                object.material.forEach(material => material.dispose());
            } else {
                object.material.dispose();
            }
        }
    });
}

function build3DWorld(sceneData) {
    if (!threeScene) return;

    if (threeWorld) {
        threeScene.remove(threeWorld);
        dispose3DGroup(threeWorld);
    }

    threeWorld = new THREE.Group();
    threeScene.add(threeWorld);

    const description = (sceneData.description || "").toLowerCase();
    const type = sceneData.visualType || detectVisualType(description);

    const actors = [];

    createFields(threeWorld);
    createCholaCity(threeWorld);

    if (type === "water" || /cauvery|kaveri|river|water/.test(description)) {
        const river = createRiver(threeWorld);
        actors.push(river);
    }

    if (type === "temple" || /temple|rajarajeswaram|vimana|shiva/.test(description)) {
        createCholaTemple(threeWorld, 0, -14, 1.05);
    }

    if (type === "kingdom" || /king|raja|chola|emperor|palace/.test(description)) {
        createCholaTemple(threeWorld, -9, -18, 0.75);
    }

    if (
        type === "army" ||
        type === "construction" ||
        /elephant|stone|granite|workers|sculptor|construction/.test(description)
    ) {
        const elephant1 = createElephant(threeWorld, -4, 3, 1.15);
        const elephant2 = createElephant(threeWorld, 4, 4, 1);

        actors.push(elephant1, elephant2);
    }

    if (/raja|king|emperor|sculptor|worker|soldier|priest|chola/.test(description)) {
        const king = createCholaKing(threeWorld, 2.5, 4);
        actors.push(king);
    }

    for (let i = 0; i < 16; i++) {
        const side = i % 2 === 0 ? -1 : 1;

        createTree(
            threeWorld,
            side * (8 + Math.random() * 15),
            -30 + Math.random() * 48,
            0.8 + Math.random() * 0.65
        );
    }

    const cloud1 = createCloud(threeWorld, -12, 17, -35, 2.2);
    const cloud2 = createCloud(threeWorld, 8, 19, -42, 2.6);
    const cloud3 = createCloud(threeWorld, 22, 16, -25, 1.8);

    actors.push(cloud1, cloud2, cloud3);

    // Camera composition
    if (type === "temple") {
        threeCamera.position.set(12, 9, 22);
        threeCamera.lookAt(0, 5, -12);
    } else if (type === "water") {
        threeCamera.position.set(0, 17, 27);
        threeCamera.lookAt(0, 0, -12);
    } else if (type === "kingdom" || type === "army" || type === "construction") {
        threeCamera.position.set(13, 8, 20);
        threeCamera.lookAt(0, 2, -12);
    } else {
        threeCamera.position.set(0, 17, 30);
        threeCamera.lookAt(0, 0, -10);
    }

    threeWorld.userData.baseCamera = threeCamera.position.clone();
    threeWorld.userData.baseTarget = new THREE.Vector3(0, 2, -10);
    threeWorld.userData.actors = actors;
}

// ==========================================
// INITIALIZE THREE.JS
// ==========================================

function init3D() {
    if (!THREE_AVAILABLE) {
        updateStatus("Three.js could not load. Check your internet connection.");
        return false;
    }

    if (!threeContainer) {
        updateStatus("3D preview container not found.");
        return false;
    }

    if (threeRenderer) {
        resize3DRenderer();
        return true;
    }

    threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color("#b6c9d2");
    threeScene.fog = new THREE.FogExp2("#b6c9d2", 0.004);

    threeCamera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 300);
    threeCamera.position.set(0, 17, 30);
    threeCamera.lookAt(0, 0, -10);

    threeRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true
    });

    threeRenderer.setPixelRatio(1);
    threeRenderer.shadowMap.enabled = true;
    threeRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

    threeRenderer.outputColorSpace = THREE.SRGBColorSpace;
    threeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    threeRenderer.toneMappingExposure = 1.15;

    threeRenderer.domElement.style.width = "100%";
    threeRenderer.domElement.style.height = "100%";
    threeRenderer.domElement.style.display = "block";

    threeContainer.innerHTML = "";
    threeContainer.appendChild(threeRenderer.domElement);

    const ambient = new THREE.HemisphereLight("#dceeff", "#6e573d", 2);
    threeScene.add(ambient);

    const sunlight = new THREE.DirectionalLight("#ffe1ae", 3.2);

    sunlight.position.set(-20, 35, 15);
    sunlight.castShadow = true;

    sunlight.shadow.mapSize.width = 1024;
    sunlight.shadow.mapSize.height = 1024;

    sunlight.shadow.camera.left = -45;
    sunlight.shadow.camera.right = 45;
    sunlight.shadow.camera.top = 45;
    sunlight.shadow.camera.bottom = -45;

    threeScene.add(sunlight);

    const fillLight = new THREE.DirectionalLight("#b7d5ee", 0.8);
    fillLight.position.set(20, 10, -20);
    threeScene.add(fillLight);

    resize3DRenderer();

    build3DWorld({
        visualType: "water",
        description: "Ancient Chola kingdom and Cauvery river"
    });

    threeRenderer.render(threeScene, threeCamera);

    return true;
}

// ==========================================
// RESIZE 3D RENDERER
// ==========================================

function resize3DRenderer() {
    if (!threeRenderer || !threeCamera) return;

    const size = getVideoDimensions();

    threeCamera.aspect = size.width / size.height;
    threeCamera.updateProjectionMatrix();

    threeRenderer.setSize(size.width, size.height, false);

    threeRenderer.domElement.style.width = "100%";
    threeRenderer.domElement.style.height = "100%";

    if (threeScene) {
        threeRenderer.render(threeScene, threeCamera);
    }
}

// ==========================================
// 3D FRAME RENDER
// ==========================================

function render3DFrame(sceneData, progress = 0, elapsed = 0) {
    if (!threeRenderer || !threeScene || !threeCamera) return;

    if (active3DScene !== sceneData) {
        active3DScene = sceneData;
        build3DWorld(sceneData);
    }

    const base = threeWorld.userData.baseCamera;
    const target = threeWorld.userData.baseTarget;

    const movement = progress * 1.8;

    threeCamera.position.x = base.x + Math.sin(elapsed * 0.25) * 0.8;
    threeCamera.position.y = base.y + Math.sin(elapsed * 0.35) * 0.35;
    threeCamera.position.z = base.z - movement;

    threeCamera.lookAt(
        target.x,
        target.y + Math.sin(elapsed * 0.4) * 0.2,
        target.z - movement * 0.3
    );

    const actors = threeWorld.userData.actors || [];

    actors.forEach(actor => {
        if (actor.userData.isCloud) {
            actor.position.x += 0.003;

            if (actor.position.x > 35) {
                actor.position.x = -35;
            }
        }

        if (actor.userData.leftArm && actor.userData.rightArm) {
            actor.userData.leftArm.rotation.z = -0.5 + Math.sin(elapsed * 2) * 0.08;
            actor.userData.rightArm.rotation.z = 0.5 - Math.sin(elapsed * 2) * 0.08;
        }

        if (actor.children && actor.children.length > 10 && actor.userData.isMoving) {
            actor.position.x += 0.005;
        }
    });

    threeRenderer.render(threeScene, threeCamera);
}

// ==========================================
// DRAW SCENE
// ==========================================

function drawScene(scene, progress = 0, elapsed = 0) {
    if (!scene) {
        draw2DBackground();
        return;
    }

    if (is3DMode()) {
        if (!init3D()) return;

        canvas.style.display = "none";
        threeContainer.style.display = "block";

        render3DFrame(scene, progress, elapsed);
    } else {
        threeContainer.style.display = "none";
        canvas.style.display = "block";

        draw2DScene(scene);
    }
}

// ==========================================
// STOP ANIMATION
// ==========================================

function stopAnimation() {
    isPlaying = false;

    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }
}

// ==========================================
// PREVIEW
// ==========================================

function playAnimation() {
    if (!scenes.length) {
        updateStatus("Create scenes from your text first.");
        return;
    }

    if (currentMode === "export") {
        updateStatus("Stop the current recording first.");
        return;
    }

    stopAnimation();

    currentMode = "preview";

    if (is3DMode()) {
        if (!init3D()) {
            currentMode = "idle";
            return;
        }

        canvas.style.display = "none";
        threeContainer.style.display = "block";
        resize3DRenderer();
    } else {
        setCanvasSize(true);

        canvas.style.display = "block";
        threeContainer.style.display = "none";
    }

    const totalDuration = Number(durationInput.value) * 1000;
    const sceneDuration = totalDuration / scenes.length;

    startTime = performance.now();
    isPlaying = true;

    let lastFrameTime = 0;

    function animate(now) {
        if (!isPlaying || currentMode !== "preview") return;

        if (now - lastFrameTime < 1000 / 24) {
            animationFrame = requestAnimationFrame(animate);
            return;
        }

        lastFrameTime = now;

        const elapsed = now - startTime;

        if (elapsed >= totalDuration) {
            stopAnimation();
            currentMode = "idle";

            drawScene(scenes[scenes.length - 1], 1, totalDuration / 1000);
            updateStatus("Preview completed.");
            return;
        }

        const sceneIndex = Math.min(
            Math.floor(elapsed / sceneDuration),
            scenes.length - 1
        );

        const progress = (elapsed % sceneDuration) / sceneDuration;

        drawScene(scenes[sceneIndex], progress, elapsed / 1000);

        animationFrame = requestAnimationFrame(animate);
    }

    animationFrame = requestAnimationFrame(animate);

    updateStatus(
        is3DMode()
            ? "Playing Cinematic 3D preview..."
            : "Playing 2D preview..."
    );
}

// ==========================================
// STOP PREVIEW / EXPORT
// ==========================================

function stopPreview() {
    const wasExporting = currentMode === "export";

    stopAnimation();

    if (wasExporting && recorder && recorder.state !== "inactive") {
        updateStatus("Stopping video recording...");
        recorder.stop();
        return;
    }

    currentMode = "idle";

    if (scenes.length) {
        drawScene(scenes[0], 0);
    } else {
        draw2DBackground();
    }

    updateStatus("Animation stopped.");
}

// ==========================================
// VIDEO MIME TYPE
// ==========================================

function getSupportedRecordingType() {
    const types = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
    ];

    if (!window.MediaRecorder) return "";

    return types.find(type => MediaRecorder.isTypeSupported(type)) || "";
}

// ==========================================
// VIDEO EXPORT
// ==========================================

async function exportVideo() {
    if (!scenes.length) {
        updateStatus("Create scenes before exporting.");
        return;
    }

    if (currentMode === "export") {
        updateStatus("Video recording is already running.");
        return;
    }

    stopAnimation();

    currentMode = "export";
    recordedChunks = [];
    active3DScene = null;

    const use3D = is3DMode();

    let captureCanvas;

    if (use3D) {
        if (!init3D()) {
            currentMode = "idle";
            return;
        }

        threeContainer.style.display = "block";
        canvas.style.display = "none";

        resize3DRenderer();
        captureCanvas = threeRenderer.domElement;
    } else {
        threeContainer.style.display = "none";
        canvas.style.display = "block";

        setCanvasSize(false);
        captureCanvas = canvas;
    }

    if (!captureCanvas.captureStream || !window.MediaRecorder) {
        currentMode = "idle";
        updateStatus("Video recording is not supported in this browser.");
        return;
    }

    recordingMimeType = getSupportedRecordingType();

    if (!recordingMimeType) {
        currentMode = "idle";
        updateStatus("This browser does not support WebM video export.");
        return;
    }

    recordingExtension = "webm";

    try {
        recordingStream = captureCanvas.captureStream(24);

        recorder = new MediaRecorder(recordingStream, {
            mimeType: recordingMimeType,
            videoBitsPerSecond: 8000000
        });
    } catch (error) {
        console.error(error);

        if (recordingStream) {
            recordingStream.getTracks().forEach(track => track.stop());
        }

        recordingStream = null;
        recorder = null;
        currentMode = "idle";

        updateStatus("Unable to start video recording.");
        return;
    }

    recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
            recordedChunks.push(event.data);
        }
    };

    recorder.onerror = event => {
        console.error("Recording error:", event);

        stopAnimation();
        currentMode = "idle";

        if (recordingStream) {
            recordingStream.getTracks().forEach(track => track.stop());
            recordingStream = null;
        }

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";

        updateStatus("Video recording failed.");
    };

    recorder.onstop = () => {
        const blob = new Blob(recordedChunks, {
            type: recordingMimeType
        });

        if (blob.size > 0) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = `animation-studio-video.${recordingExtension}`;
            link.style.display = "none";

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 30000);

            updateStatus("Video ready. Format: WEBM. Check Downloads.");
        } else {
            updateStatus("No video data was recorded.");
        }

        if (recordingStream) {
            recordingStream.getTracks().forEach(track => track.stop());
            recordingStream = null;
        }

        recorder = null;
        currentMode = "idle";
        isPlaying = false;
        animationFrame = null;

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";
    };

    const totalDuration = Number(durationInput.value) * 1000;
    const sceneDuration = totalDuration / scenes.length;

    exportBtn.disabled = true;
    exportBtn.textContent = "Generating...";

    try {
        recorder.start(1000);
    } catch (error) {
        console.error(error);

        if (recordingStream) {
            recordingStream.getTracks().forEach(track => track.stop());
        }

        recordingStream = null;
        recorder = null;
        currentMode = "idle";

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";

        updateStatus("Recording could not start.");
        return;
    }

    startTime = performance.now();
    isPlaying = true;

    function recordAnimation(now) {
        if (!isPlaying || currentMode !== "export") return;

        const elapsed = now - startTime;

        if (elapsed >= totalDuration) {
            stopAnimation();

            drawScene(
                scenes[scenes.length - 1],
                1,
                totalDuration / 1000
            );

            if (recorder && recorder.state !== "inactive") {
                recorder.stop();
            }

            return;
        }

        const sceneIndex = Math.min(
            Math.floor(elapsed / sceneDuration),
            scenes.length - 1
        );

        const progress = (elapsed % sceneDuration) / sceneDuration;

        drawScene(
            scenes[sceneIndex],
            progress,
            elapsed / 1000
        );

        animationFrame = requestAnimationFrame(recordAnimation);
    }

    animationFrame = requestAnimationFrame(recordAnimation);

    updateStatus(
        use3D
            ? "Generating Cinematic 3D video..."
            : "Generating 2D video..."
    );
}

// ==========================================
// STYLE SWITCH
// ==========================================

styleInput.addEventListener("change", () => {
    stopAnimation();

    if (currentMode === "export" && recorder && recorder.state !== "inactive") {
        recorder.stop();
    }

    currentMode = "idle";
    active3DScene = null;

    if (is3DMode()) {
        if (!init3D()) return;

        canvas.style.display = "none";
        threeContainer.style.display = "block";

        if (scenes.length) {
            drawScene(scenes[0], 0);
        } else {
            build3DWorld({
                visualType: "water",
                description: "Ancient Chola kingdom and Cauvery river"
            });

            threeRenderer.render(threeScene, threeCamera);
        }

        updateStatus("Cinematic 3D mode selected.");
    } else {
        threeContainer.style.display = "none";
        canvas.style.display = "block";

        setCanvasSize(false);

        if (scenes.length) {
            drawScene(scenes[0], 0);
        } else {
            draw2DBackground();
        }

        updateStatus("2D animation mode selected.");
    }
});

// ==========================================
// BUTTON EVENTS
// ==========================================

generateScenesBtn.addEventListener("click", createScenesFromText);
addSceneBtn.addEventListener("click", addScene);
previewBtn.addEventListener("click", playAnimation);
stopBtn.addEventListener("click", stopPreview);
exportBtn.addEventListener("click", exportVideo);

// ==========================================
// RATIO CHANGE
// ==========================================

ratioInput.addEventListener("change", () => {
    if (currentMode !== "idle") return;

    setCanvasSize(false);

    if (is3DMode()) {
        resize3DRenderer();
    } else if (scenes.length) {
        drawScene(scenes[0], 0);
    } else {
        draw2DBackground();
    }
});

// ==========================================
// INITIALIZE
// ==========================================

setCanvasSize(false);

if (is3DMode()) {
    if (init3D()) {
        canvas.style.display = "none";
        threeContainer.style.display = "block";

        updateStatus("Cinematic 3D engine initialized.");
    }
} else {
    canvas.style.display = "block";
    threeContainer.style.display = "none";

    draw2DBackground();
}

console.log("ANIMATION STUDIO: 2D + CINEMATIC 3D loaded.");
