
"use strict";

// =====================================================
// ANIMATION STUDIO
// REALISTIC CINEMATIC 3D + 2D
// CHOLA KINGDOM STORY ENGINE
// =====================================================

const canvas = document.getElementById("videoCanvas");
const ctx = canvas.getContext("2d");

const threeContainer = document.getElementById("clay3DContainer");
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

// =====================================================
// GLOBAL STATE
// =====================================================

let scenes = [];

let isPlaying = false;
let animationFrame = null;
let startTime = 0;
let currentMode = "idle";

let recorder = null;
let recordingStream = null;
let recordedChunks = [];
let recordingMimeType = "video/webm";

let threeScene = null;
let threeCamera = null;
let threeRenderer = null;
let threeWorld = null;

let active3DScene = null;
let lastFrameTime = 0;

const THREE_AVAILABLE = typeof THREE !== "undefined";

// =====================================================
// STATUS
// =====================================================

function updateStatus(message) {
    statusMessage.textContent = message;
}

function is3DMode() {
    return styleInput.value === "realistic3d";
}

// =====================================================
// VIDEO SIZE
// =====================================================

function getVideoDimensions() {
    if (ratioInput.value === "16:9") {
        return { width: 1920, height: 1080 };
    }

    if (ratioInput.value === "1:1") {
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

// =====================================================
// STORY SPLITTER
// =====================================================

function splitPrompt(text, count) {
    const clean = text.replace(/\s+/g, " ").trim();

    if (!clean) return [];

    const sentences = clean.match(/[^.!?]+[.!?]?/g) || [clean];
    const parts = sentences.map(s => s.trim()).filter(Boolean);

    const result = [];

    for (let i = 0; i < count; i++) {
        const start = Math.floor(i * parts.length / count);
        const end = Math.floor((i + 1) * parts.length / count);

        if (end > start) {
            result.push(parts.slice(start, end).join(" "));
        }
    }

    if (result.length === 0) {
        result.push(clean);
    }

    // If the story has fewer sentences than requested scenes,
    // divide the story into meaningful word groups.
    if (result.length < count) {
        const words = clean.split(" ");
        result.length = 0;

        for (let i = 0; i < count; i++) {
            const start = Math.floor(i * words.length / count);
            const end = Math.floor((i + 1) * words.length / count);

            result.push(words.slice(start, end).join(" "));
        }
    }

    return result;
}

// =====================================================
// VISUAL DETECTION
// =====================================================

function detectVisualType(description) {
    const text = description.toLowerCase();

    if (/consecration|kumbabhishekam|inaugurat|completed temple|temple opening/.test(text)) {
        return "consecration";
    }

    if (/temple|vimana|gopuram|shiva|rajarajeswaram|brihadeeswarar|peruvudaiyar/.test(text)) {
        return "temple";
    }

    if (/stone|granite|sculptor|construction|builder|carving|architecture|worker/.test(text)) {
        return "construction";
    }

    if (/elephant|army|soldier|warrior|battle/.test(text)) {
        return "army";
    }

    if (/king|raja|chola|emperor|palace|royal|coronation|court/.test(text)) {
        return "kingdom";
    }

    if (/cauvery|kaveri|river|boat|water|flood/.test(text)) {
        return "water";
    }

    if (/farmer|farming|paddy|rice|field|agriculture|harvest|village/.test(text)) {
        return "village";
    }

    if (/forest|jungle|woodland/.test(text)) {
        return "forest";
    }

    if (/city|town|street|market|trade|merchant/.test(text)) {
        return "city";
    }

    if (/mountain|hill|valley/.test(text)) {
        return "mountain";
    }

    return "nature";
}

// =====================================================
// CREATE SCENES
// =====================================================

function createScenesFromText() {
    const prompt = promptInput.value.trim();

    if (!prompt) {
        updateStatus("Please enter your story first.");
        promptInput.focus();
        return;
    }

    stopAnimation();

    const count = Math.max(
        1,
        Math.min(30, Number(sceneCountInput.value) || 5)
    );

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
        drawScene(scenes[0], 0, 0);
    }

    updateStatus(`${scenes.length} scenes created successfully.`);
}

// =====================================================
// ADD SCENE
// =====================================================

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

// =====================================================
// SCENE EDITOR
// =====================================================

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
                    updateStatus(`Scene ${index + 1} image loaded.`);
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
                drawScene(scenes[0], 0, 0);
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

// =====================================================
// 2D BACKGROUND
// =====================================================

function draw2DBackground() {
    const w = canvas.width;
    const h = canvas.height;

    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#18243b");
    gradient.addColorStop(0.55, "#b76b43");
    gradient.addColorStop(1, "#293c2b");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "#ffdc9b";
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.22, Math.min(w, h) * 0.075, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#40513b";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.65);
    ctx.quadraticCurveTo(w * 0.4, h * 0.48, w, h * 0.64);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
}

// =====================================================
// 2D ENVIRONMENT
// =====================================================

function draw2DEnvironment(type) {
    const w = canvas.width;
    const h = canvas.height;

    if (type === "water") {
        ctx.fillStyle = "#267caa";
        ctx.fillRect(0, h * 0.48, w, h * 0.52);

        ctx.strokeStyle = "#9ce4ee";
        ctx.lineWidth = Math.max(2, w * 0.003);

        for (let i = 0; i < 12; i++) {
            ctx.beginPath();
            ctx.moveTo(w * 0.05, h * (0.55 + i * 0.035));
            ctx.lineTo(w * 0.95, h * (0.55 + i * 0.035));
            ctx.stroke();
        }
        return;
    }

    if (["temple", "consecration", "kingdom"].includes(type)) {
        ctx.fillStyle = "#715038";
        ctx.fillRect(w * 0.25, h * 0.65, w * 0.5, h * 0.25);

        ctx.fillStyle = "#bd8950";

        for (let i = 0; i < 8; i++) {
            const tierWidth = w * (0.44 - i * 0.045);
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

    if (type === "village" || type === "forest" || type === "nature") {
        ctx.fillStyle = "#467d42";
        ctx.fillRect(0, h * 0.68, w, h * 0.32);

        for (let i = 0; i < 8; i++) {
            const x = w * (i / 7);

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

// =====================================================
// 2D TEXT
// =====================================================

function draw2DText(scene) {
    const w = canvas.width;
    const h = canvas.height;

    const panelY = h * 0.79;
    const panelHeight = h * 0.18;

    ctx.fillStyle = "rgba(12,15,24,0.84)";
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

// =====================================================
// 2D SCENE
// =====================================================

function draw2DScene(scene) {
    draw2DBackground();

    if (scene.image && scene.image.complete && scene.image.naturalWidth) {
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

// =====================================================
// 3D MATERIALS
// =====================================================

function material(color, roughness = 0.85, metalness = 0) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness
    });
}

function box(parent, w, h, d, mat, x, y, z) {
    const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        mat
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);
    return mesh;
}

function sphere(parent, radius, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 24, 20),
        mat
    );

    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);
    return mesh;
}

function cylinder(parent, top, bottom, height, mat, x, y, z, segments = 16) {
    const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(top, bottom, height, segments),
        mat
    );

    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);
    return mesh;
}

// =====================================================
// 3D GROUND
// =====================================================

function createGround(parent, color = "#687b3e") {
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(160, 160),
        material(color)
    );

    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.08;
    ground.receiveShadow = true;

    parent.add(ground);
}

// =====================================================
// 3D TREE
// =====================================================

function createTree(parent, x, z, size = 1) {
    const tree = new THREE.Group();

    const trunk = material("#65402b");
    const leaves = material("#315d36");

    cylinder(tree, 0.12 * size, 0.2 * size, 1.7 * size,
        trunk, 0, 0.85 * size, 0);

    sphere(tree, 0.85 * size, leaves,
        0, 1.9 * size, 0, 1, 1.15, 0.9);

    sphere(tree, 0.55 * size, leaves,
        -0.45 * size, 1.75 * size, 0.05 * size, 1, 1, 1);

    sphere(tree, 0.55 * size, leaves,
        0.45 * size, 1.75 * size, -0.05 * size, 1, 1, 1);

    tree.position.set(x, 0, z);
    parent.add(tree);

    return tree;
}

// =====================================================
// ANCIENT HOUSE
// =====================================================

function createAncientHouse(parent, x, z, size = 1) {
    const house = new THREE.Group();

    const wall = material("#c7a477");
    const roofMat = material("#75412e");
    const dark = material("#38251c");

    box(house, 2.3 * size, 1.7 * size, 1.9 * size,
        wall, 0, 0.85 * size, 0);

    const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.65 * size, 1.1 * size, 4),
        roofMat
    );

    roof.position.y = 2.15 * size;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);

    box(house, 0.55 * size, 1.1 * size, 0.08 * size,
        dark, 0, 0.55 * size, 0.97 * size);

    house.position.set(x, 0, z);
    parent.add(house);

    return house;
}

// =====================================================
// CHOLA TEMPLE
// =====================================================

function createCholaTemple(parent, x = 0, z = -15, scale = 1) {
    const temple = new THREE.Group();

    const granite = material("#96765b");
    const darkGranite = material("#73563f");
    const gold = material("#c49a43", 0.5, 0.3);
    const door = material("#38241b");
    const pillar = material("#b2936a");

    // Base
    box(temple, 8 * scale, 0.8 * scale, 7 * scale,
        darkGranite, 0, 0.4 * scale, 0);

    box(temple, 7 * scale, 0.5 * scale, 6 * scale,
        granite, 0, 1.05 * scale, 0);

    // Main shrine
    box(temple, 4.5 * scale, 3.2 * scale, 4 * scale,
        darkGranite, 0, 2.8 * scale, -0.2 * scale);

    // Entrance
    box(temple, 1.1 * scale, 2.2 * scale, 0.12 * scale,
        door, 0, 2.1 * scale, 1.83 * scale);

    // Pillars
    for (const px of [-2.6, -1.7, 1.7, 2.6]) {
        cylinder(temple, 0.16 * scale, 0.21 * scale,
            2.5 * scale, pillar,
            px * scale, 1.8 * scale, 2.2 * scale);
    }

    // Vimana tiers
    for (let i = 0; i < 10; i++) {
        const width = (5.5 - i * 0.48) * scale;
        const height = 0.62 * scale;

        box(
            temple,
            width,
            height,
            width * 0.82,
            i % 2 === 0 ? granite : darkGranite,
            0,
            (4.65 + i * 0.56) * scale,
            0
        );

        box(
            temple,
            width * 1.04,
            0.09 * scale,
            width * 0.84,
            gold,
            0,
            (4.34 + i * 0.56) * scale,
            0
        );
    }

    // Top stone dome and finial
    sphere(temple, 0.58 * scale, gold,
        0, 10.25 * scale, 0, 1, 0.7, 1);

    const finial = new THREE.Mesh(
        new THREE.ConeGeometry(0.28 * scale, 0.8 * scale, 12),
        gold
    );

    finial.position.y = 10.85 * scale;
    temple.add(finial);

    // Small decorative columns
    for (let i = 0; i < 4; i++) {
        const y = 1.5 + i * 0.65;
        sphere(temple, 0.13 * scale, gold,
            -2.8 * scale, y * scale, 2.25 * scale);
        sphere(temple, 0.13 * scale, gold,
            2.8 * scale, y * scale, 2.25 * scale);
    }

    temple.position.set(x, 0, z);
    parent.add(temple);

    return temple;
}

// =====================================================
// HUMAN CHARACTER
// =====================================================

function createHuman(parent, x, z, options = {}) {
    const person = new THREE.Group();

    const skin = material(options.skin || "#a96e4c");
    const cloth = material(options.cloth || "#a62f24");
    const gold = material("#d4a33d", 0.55, 0.3);
    const dark = material("#241b17");
    const white = material("#e8dfc7");

    // Body
    const body = box(
        person, 0.82, 1.2, 0.48,
        cloth, 0, 1.55, 0
    );

    // Lower garment
    box(person, 0.9, 0.55, 0.5,
        white, 0, 0.72, 0);

    // Head
    sphere(person, 0.38, skin,
        0, 2.48, 0, 0.9, 1.1, 0.85);

    // Hair
    sphere(person, 0.37, dark,
        0, 2.75, -0.06, 1, 0.45, 0.9);

    // Eyes
    sphere(person, 0.035, dark, -0.13, 2.5, 0.32);
    sphere(person, 0.035, dark, 0.13, 2.5, 0.32);

    // Arms
    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();

    cylinder(leftArm, 0.12, 0.16, 0.82,
        skin, 0, -0.4, 0);

    cylinder(rightArm, 0.12, 0.16, 0.82,
        skin, 0, -0.4, 0);

    leftArm.position.set(-0.55, 1.9, 0);
    rightArm.position.set(0.55, 1.9, 0);

    person.add(leftArm, rightArm);

    // Gold necklace for royal characters
    if (options.royal) {
        const necklace = new THREE.Mesh(
            new THREE.TorusGeometry(0.34, 0.045, 8, 24, Math.PI),
            gold
        );

        necklace.position.set(0, 2.05, 0.3);
        necklace.rotation.x = Math.PI;
        person.add(necklace);

        // Crown
        cylinder(person, 0.25, 0.36, 0.18,
            gold, 0, 2.83, 0);

        const crown = new THREE.Mesh(
            new THREE.ConeGeometry(0.31, 0.65, 10),
            gold
        );

        crown.position.y = 3.2;
        person.add(crown);

        // Royal belt
        box(person, 0.9, 0.12, 0.55,
            gold, 0, 1.08, 0);
    }

    person.position.set(x, 0, z);

    person.userData.leftArm = leftArm;
    person.userData.rightArm = rightArm;
    person.userData.body = body;
    person.userData.phase = Math.random() * Math.PI * 2;
    person.userData.isPerson = true;
    person.userData.walking = options.walking || false;

    parent.add(person);

    return person;
}

// =====================================================
// RAJA RAJA CHOLA
// =====================================================

function createCholaKing(parent, x = 0, z = 3) {
    const king = createHuman(parent, x, z, {
        royal: true,
        cloth: "#a62f24",
        skin: "#a96e4c"
    });

    king.scale.setScalar(1.12);
    king.userData.isKing = true;

    return king;
}

// =====================================================
// ELEPHANT
// =====================================================

function createElephant(parent, x, z, size = 1) {
    const elephant = new THREE.Group();

    const grey = material("#686d70");
    const ivory = material("#e6d7b9");
    const decorative = material("#b88a39");

    // Body and head
    sphere(elephant, 0.8, grey,
        0, 1.25, 0, 1.3, 0.9, 1.6);

    sphere(elephant, 0.55, grey,
        0, 1.65, 0.85, 1, 1, 0.9);

    // Trunk
    const trunk = new THREE.Group();

    cylinder(trunk, 0.14, 0.19, 0.9,
        grey, 0, -0.4, 0);

    trunk.position.set(0, 1.25, 1.25);
    trunk.rotation.x = -0.4;
    elephant.add(trunk);

    // Ears
    sphere(elephant, 0.4, grey,
        -0.6, 1.65, 0.8, 0.35, 1, 0.8);

    sphere(elephant, 0.4, grey,
        0.6, 1.65, 0.8, 0.35, 1, 0.8);

    // Tusks
    [-1, 1].forEach(side => {
        const tusk = new THREE.Mesh(
            new THREE.ConeGeometry(0.1, 0.55, 12),
            ivory
        );

        tusk.position.set(side * 0.4, 1.35, 1.35);
        tusk.rotation.x = -Math.PI / 2;
        elephant.add(tusk);
    });

    // Legs
    const legs = [];

    for (const lx of [-0.48, 0.48]) {
        for (const lz of [-0.48, 0.48]) {
            const leg = new THREE.Group();

            cylinder(leg, 0.16, 0.2, 0.85,
                grey, 0, -0.4, 0);

            leg.position.set(lx, 0.65, lz);
            elephant.add(leg);
            legs.push(leg);
        }
    }

    // Royal cloth
    box(elephant, 1.1, 0.12, 1.1,
        decorative, 0, 2.0, -0.1);

    elephant.position.set(x, 0, z);
    elephant.scale.setScalar(size);

    elephant.userData.legs = legs;
    elephant.userData.trunk = trunk;
    elephant.userData.phase = Math.random() * 5;
    elephant.userData.isElephant = true;

    parent.add(elephant);

    return elephant;
}

// =====================================================
// STONE BLOCKS
// =====================================================

function createStone(parent, x, y, z, size = 1) {
    const stone = new THREE.Group();

    const granite = material("#77736c");

    box(
        stone,
        1.8 * size,
        1.1 * size,
        1.4 * size,
        granite,
        0,
        0.55 * size,
        0
    );

    // Rough stone details
    sphere(stone, 0.25 * size, granite,
        0.65 * size, 0.9 * size, 0.3 * size, 1, 0.5, 1);

    stone.position.set(x, y, z);
    parent.add(stone);

    return stone;
}

// =====================================================
// RIVER
// =====================================================

function createRiver(parent) {
    const riverMaterial = new THREE.MeshStandardMaterial({
        color: "#287f9e",
        roughness: 0.22,
        metalness: 0.12
    });

    const river = new THREE.Mesh(
        new THREE.PlaneGeometry(100, 35, 40, 20),
        riverMaterial
    );

    river.rotation.x = -Math.PI / 2;
    river.position.set(0, 0.04, -10);
    river.receiveShadow = true;

    parent.add(river);

    const bank = material("#b29a65");

    box(parent, 100, 0.35, 3,
        bank, 0, 0.05, 8);

    river.userData.isRiver = true;

    return river;
}

// =====================================================
// PADDY FIELDS
// =====================================================

function createFields(parent) {
    const soil = material("#547b38");
    const crop = material("#9aaa43");

    const field = new THREE.Mesh(
        new THREE.PlaneGeometry(120, 120),
        soil
    );

    field.rotation.x = -Math.PI / 2;
    field.position.y = -0.03;
    field.receiveShadow = true;

    parent.add(field);

    for (let row = 0; row < 24; row++) {
        box(
            parent,
            100,
            0.025,
            0.045,
            crop,
            0,
            0.025,
            -45 + row * 4
        );
    }

    // Small irrigation channels
    const water = material("#438ba0");

    for (let i = 0; i < 5; i++) {
        box(
            parent,
            100,
            0.025,
            0.12,
            water,
            0,
            0.035,
            -38 + i * 18
        );
    }
}

// =====================================================
// CHOLA CITY
// =====================================================

function createCholaCity(parent) {
    for (let i = 0; i < 16; i++) {
        const side = i % 2 === 0 ? -1 : 1;

        const x = side * (10 + Math.floor(i / 2) * 3.5);
        const z = -30 + Math.floor(i / 2) * 7;

        createAncientHouse(
            parent,
            x,
            z,
            0.8 + (i % 3) * 0.12
        );
    }

    for (let i = 0; i < 12; i++) {
        const side = i % 2 === 0 ? -1 : 1;

        createTree(
            parent,
            side * (12 + Math.floor(i / 2) * 4),
            12 - Math.floor(i / 2) * 8,
            0.8 + (i % 3) * 0.15
        );
    }

    // City road
    const road = material("#aa916b");

    box(parent, 7, 0.08, 100,
        road, 0, 0.01, -15);
}

// =====================================================
// CLOUDS
// =====================================================

function createCloud(parent, x, y, z, size = 1) {
    const cloud = new THREE.Group();

    const white = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 1,
        transparent: true,
        opacity: 0.9
    });

    const parts = [
        [-0.7, 0, 0, 0.65],
        [0, 0.2, 0, 0.85],
        [0.7, 0, 0, 0.6],
        [0.1, -0.1, 0.35, 0.65]
    ];

    parts.forEach(([px, py, pz, radius]) => {
        sphere(
            cloud,
            radius,
            white,
            px,
            py,
            pz,
            1.2,
            0.8,
            0.9
        );
    });

    cloud.position.set(x, y, z);
    cloud.scale.setScalar(size);

    cloud.userData.isCloud = true;
    cloud.userData.speed = 0.25 + Math.random() * 0.2;

    parent.add(cloud);

    return cloud;
}

// =====================================================
// WORKERS
// =====================================================

function createWorkers(parent) {
    const workers = [];

    for (let i = 0; i < 7; i++) {
        const worker = createHuman(
            parent,
            -7 + i * 2.2,
            3 + (i % 2) * 2,
            {
                cloth: i % 2 === 0 ? "#a85c2a" : "#b99a46",
                walking: true
            }
        );

        worker.scale.setScalar(0.8);
        workers.push(worker);
    }

    return workers;
}

// =====================================================
// TEMPLE CONSTRUCTION SITE
// =====================================================

function createConstructionSite(parent) {
    const actors = [];

    // Partially built temple
    createCholaTemple(parent, 0, -17, 0.8);

    // Stone blocks
    for (let i = 0; i < 8; i++) {
        const stone = createStone(
            parent,
            -9 + (i % 4) * 2.3,
            0,
            4 + Math.floor(i / 4) * 2,
            0.8
        );

        actors.push(stone);
    }

    // Workers
    actors.push(...createWorkers(parent));

    // Elephants moving stones
    const elephant = createElephant(parent, 7, 5, 0.9);
    actors.push(elephant);

    return actors;
}

// =====================================================
// PALACE / ROYAL COURT
// =====================================================

function createRoyalCourt(parent) {
    const gold = material("#c49a43", 0.5, 0.3);
    const wall = material("#ad8556");
    const dark = material("#493126");

    box(parent, 15, 0.8, 10,
        wall, 0, 0.4, -10);

    // Palace pillars
    for (let i = -3; i <= 3; i++) {
        cylinder(parent, 0.25, 0.32, 7,
            gold, i * 1.8, 4, -5);

        cylinder(parent, 0.45, 0.45, 0.35,
            dark, i * 1.8, 7.6, -5);
    }

    // Palace roof
    box(parent, 16, 0.7, 11,
        dark, 0, 7.8, -10);

    // King
    const king = createCholaKing(parent, 0, 0);

    // Courtiers
    const courtiers = [];

    for (let i = 0; i < 5; i++) {
        courtiers.push(
            createHuman(parent, -6 + i * 3, 4, {
                cloth: "#a96e35"
            })
        );
    }

    return [king, ...courtiers];
}

// =====================================================
// 3D WORLD DISPOSAL
// =====================================================

function dispose3DGroup(group) {
    group.traverse(object => {
        if (object.geometry) {
            object.geometry.dispose();
        }

        if (object.material) {
            if (Array.isArray(object.material)) {
                object.material.forEach(mat => mat.dispose());
            } else {
                object.material.dispose();
            }
        }
    });
}

// =====================================================
// BUILD 3D WORLD
// =====================================================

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

    // Common environment
    createGround(threeWorld, "#6c7844");

    // Background trees
    for (let i = 0; i < 14; i++) {
        const side = i % 2 === 0 ? -1 : 1;

        createTree(
            threeWorld,
            side * (9 + Math.random() * 17),
            -30 + Math.random() * 50,
            0.8 + Math.random() * 0.5
        );
    }

    // Clouds
    actors.push(
        createCloud(threeWorld, -15, 18, -35, 2),
        createCloud(threeWorld, 7, 20, -40, 2.5),
        createCloud(threeWorld, 22, 17, -25, 1.8)
    );

    // Scene-specific environments
    if (type === "water") {
        actors.push(createRiver(threeWorld));
        createFields(threeWorld);
        createCholaCity(threeWorld);
    }

    else if (type === "village") {
        createFields(threeWorld);
        createCholaCity(threeWorld);

        for (let i = 0; i < 5; i++) {
            actors.push(
                createHuman(
                    threeWorld,
                    -6 + i * 3,
                    5,
                    { cloth: "#a76c35", walking: true }
                )
            );
        }
    }

    else if (type === "city") {
        createCholaCity(threeWorld);
        createFields(threeWorld);
    }

    else if (type === "kingdom") {
        createRoyalCourt(threeWorld).forEach(a => actors.push(a));

        createCholaTemple(threeWorld, -12, -25, 0.65);
    }

    else if (type === "temple") {
        createCholaTemple(threeWorld, 0, -16, 1.15);

        const king = createCholaKing(threeWorld, 5, 3);
        actors.push(king);

        for (let i = 0; i < 4; i++) {
            actors.push(
                createHuman(threeWorld, -5 + i * 2.2, 5, {
                    cloth: "#a56b37"
                })
            );
        }
    }

    else if (type === "consecration") {
        createCholaTemple(threeWorld, 0, -16, 1.15);

        const king = createCholaKing(threeWorld, 5, 3);
        actors.push(king);

        // Temple ceremonial flags
        const flagMaterial = material("#b52e25");

        for (let i = -2; i <= 2; i++) {
            cylinder(threeWorld, 0.04, 0.04, 8,
                material("#c49a43"), i * 3, 4, 3);

            box(threeWorld, 1.2, 0.8, 0.06,
                flagMaterial, i * 3 + 0.6, 7.2, 3);
        }

        for (let i = 0; i < 8; i++) {
            actors.push(
                createHuman(threeWorld, -9 + i * 2.5, 6, {
                    cloth: i % 2 ? "#a94c29" : "#d1a54b"
                })
            );
        }
    }

    else if (type === "construction") {
        actors.push(...createConstructionSite(threeWorld));
    }

    else if (type === "army") {
        createCholaCity(threeWorld);

        actors.push(createCholaKing(threeWorld, 0, 5));

        for (let i = 0; i < 3; i++) {
            actors.push(createElephant(threeWorld, -8 + i * 8, 1, 0.9));
        }

        for (let i = 0; i < 6; i++) {
            actors.push(
                createHuman(threeWorld, -7 + i * 2.8, 7, {
                    cloth: "#8b3926"
                })
            );
        }
    }

    else if (type === "forest") {
        createFields(threeWorld);
    }

    else if (type === "mountain") {
        const mountainMat = material("#647b83");

        for (let i = 0; i < 5; i++) {
            const mountain = new THREE.Mesh(
                new THREE.ConeGeometry(9 + i, 15 + Math.random() * 8, 5),
                mountainMat
            );

            mountain.position.set(
                -25 + i * 13,
                5,
                -35 - Math.random() * 10
            );

            mountain.castShadow = true;
            threeWorld.add(mountain);
        }
    }

    else {
        createFields(threeWorld);
        createCholaCity(threeWorld);
    }

    // Story keyword overrides
    if (/elephant/.test(description) && type !== "army" && type !== "construction") {
        actors.push(createElephant(threeWorld, -5, 4, 1));
    }

    if (/king|raja|emperor|rajaraja/.test(description) &&
        !["kingdom", "temple", "consecration", "army"].includes(type)) {
        actors.push(createCholaKing(threeWorld, 3, 4));
    }

    if (/worker|sculptor|artisan|carving/.test(description) &&
        type !== "construction") {
        actors.push(...createWorkers(threeWorld));
    }

    if (/temple|brihadeeswarar|rajarajeswaram/.test(description) &&
        !["temple", "consecration", "construction"].includes(type)) {
        createCholaTemple(threeWorld, 0, -16, 0.85);
    }

    // Camera composition
    if (type === "temple" || type === "consecration") {
        threeCamera.position.set(13, 11, 25);
        threeCamera.lookAt(0, 5, -15);
    }

    else if (type === "construction") {
        threeCamera.position.set(14, 10, 23);
        threeCamera.lookAt(0, 3, -10);
    }

    else if (type === "kingdom") {
        threeCamera.position.set(14, 10, 24);
        threeCamera.lookAt(0, 4, -10);
    }

    else if (type === "water") {
        threeCamera.position.set(0, 19, 30);
        threeCamera.lookAt(0, 0, -10);
    }

    else if (type === "army") {
        threeCamera.position.set(15, 10, 26);
        threeCamera.lookAt(0, 2, 0);
    }

    else {
        threeCamera.position.set(0, 17, 30);
        threeCamera.lookAt(0, 2, -10);
    }

    threeWorld.userData.baseCamera = threeCamera.position.clone();
    threeWorld.userData.baseTarget = new THREE.Vector3(0, 3, -10);
    threeWorld.userData.actors = actors;
}

// =====================================================
// INITIALIZE THREE.JS
// =====================================================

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
    threeScene.fog = new THREE.FogExp2("#b6c9d2", 0.0035);

    threeCamera = new THREE.PerspectiveCamera(
        42,
        9 / 16,
        0.1,
        400
    );

    threeCamera.position.set(0, 17, 30);
    threeCamera.lookAt(0, 2, -10);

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
    threeRenderer.toneMappingExposure = 1.2;

    threeRenderer.domElement.style.width = "100%";
    threeRenderer.domElement.style.height = "100%";
    threeRenderer.domElement.style.display = "block";

    threeContainer.innerHTML = "";
    threeContainer.appendChild(threeRenderer.domElement);

    // Natural daylight
    const ambient = new THREE.HemisphereLight(
        "#e1efff",
        "#6e573d",
        2.1
    );

    threeScene.add(ambient);

    const sunlight = new THREE.DirectionalLight("#ffe0ad", 3.4);

    sunlight.position.set(-25, 40, 20);
    sunlight.castShadow = true;

    sunlight.shadow.mapSize.width = 2048;
    sunlight.shadow.mapSize.height = 2048;

    sunlight.shadow.camera.left = -50;
    sunlight.shadow.camera.right = 50;
    sunlight.shadow.camera.top = 50;
    sunlight.shadow.camera.bottom = -50;

    threeScene.add(sunlight);

    const fillLight = new THREE.DirectionalLight("#b7d5ee", 0.8);
    fillLight.position.set(20, 12, -20);
    threeScene.add(fillLight);

    resize3DRenderer();

    build3DWorld({
        visualType: "village",
        description: "Ancient Chola village and green paddy fields"
    });

    threeRenderer.render(threeScene, threeCamera);

    return true;
}

// =====================================================
// RESIZE RENDERER
// =====================================================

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

// =====================================================
// ANIMATE 3D ACTORS
// =====================================================

function animate3DActors(elapsed) {
    if (!threeWorld) return;

    const actors = threeWorld.userData.actors || [];

    actors.forEach(actor => {
        const phase = actor.userData.phase || 0;

        // Moving clouds
        if (actor.userData.isCloud) {
            actor.position.x += actor.userData.speed * 0.012;

            if (actor.position.x > 40) {
                actor.position.x = -40;
            }
        }

        // Human movement
        if (actor.userData.isPerson) {
            const swing = Math.sin(elapsed * 2.2 + phase) * 0.12;

            if (actor.userData.leftArm) {
                actor.userData.leftArm.rotation.z =
                    -0.25 + swing;
            }

            if (actor.userData.rightArm) {
                actor.userData.rightArm.rotation.z =
                    0.25 - swing;
            }

            if (actor.userData.walking) {
                actor.position.y =
                    Math.abs(Math.sin(elapsed * 3 + phase)) * 0.06;
            }
        }

        // King breathing and hand movement
        if (actor.userData.isKing) {
            actor.position.y =
                Math.sin(elapsed * 1.5) * 0.035;
        }

        // Elephant walking
        if (actor.userData.isElephant) {
            if (actor.userData.legs) {
                actor.userData.legs.forEach((leg, index) => {
                    leg.rotation.x =
                        Math.sin(elapsed * 2 + phase + index * Math.PI) * 0.12;
                });
            }

            if (actor.userData.trunk) {
                actor.userData.trunk.rotation.x =
                    -0.4 + Math.sin(elapsed * 1.5 + phase) * 0.12;
            }
        }

        // River animation
        if (actor.userData.isRiver && actor.material) {
            actor.material.roughness =
                0.2 + Math.sin(elapsed * 1.5) * 0.04;
        }
    });
}

// =====================================================
// 3D FRAME
// =====================================================

function render3DFrame(sceneData, progress = 0, elapsed = 0) {
    if (!threeRenderer || !threeScene || !threeCamera) return;

    if (active3DScene !== sceneData) {
        active3DScene = sceneData;
        build3DWorld(sceneData);
    }

    if (!threeWorld) return;

    const baseCamera = threeWorld.userData.baseCamera;
    const target = threeWorld.userData.baseTarget;

    // Cinematic camera movement
    const zoom = Math.sin(progress * Math.PI) * 1.4;
    const cameraDrift = Math.sin(elapsed * 0.22) * 0.65;

    threeCamera.position.x =
        baseCamera.x + cameraDrift;

    threeCamera.position.y =
        baseCamera.y + Math.sin(elapsed * 0.35) * 0.25;

    threeCamera.position.z =
        baseCamera.z - zoom;

    threeCamera.lookAt(
        target.x,
        target.y + Math.sin(elapsed * 0.4) * 0.15,
        target.z
    );

    animate3DActors(elapsed);

    threeRenderer.render(threeScene, threeCamera);
}

// =====================================================
// DRAW SCENE
// =====================================================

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

// =====================================================
// STOP ANIMATION
// =====================================================

function stopAnimation() {
    isPlaying = false;

    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }
}

// =====================================================
// PREVIEW
// =====================================================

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
    lastFrameTime = 0;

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

            drawScene(
                scenes[scenes.length - 1],
                1,
                totalDuration / 1000
            );

            updateStatus("Preview completed.");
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

        animationFrame = requestAnimationFrame(animate);
    }

    animationFrame = requestAnimationFrame(animate);

    updateStatus(
        is3DMode()
            ? "Playing Cinematic 3D preview..."
            : "Playing 2D preview..."
    );
}

// =====================================================
// STOP PREVIEW OR EXPORT
// =====================================================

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
        drawScene(scenes[0], 0, 0);
    } else {
        draw2DBackground();
    }

    updateStatus("Animation stopped.");
}

// =====================================================
// RECORDING FORMAT
// =====================================================

function getSupportedRecordingType() {
    if (!window.MediaRecorder) return "";

    const types = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
    ];

    return types.find(type =>
        MediaRecorder.isTypeSupported(type)
    ) || "";
}

// =====================================================
// VIDEO EXPORT
// =====================================================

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
        updateStatus("This browser does not support WebM export.");
        return;
    }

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
            link.download = "animation-studio-video.webm";
            link.style.display = "none";

            document.body.appendChild(link);
            link.click();
            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 30000);

            updateStatus("Video ready. WEBM format. Check Downloads.");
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
    lastFrameTime = 0;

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

// =====================================================
// STYLE SWITCH
// =====================================================

styleInput.addEventListener("change", () => {
    stopAnimation();

    if (currentMode === "export" &&
        recorder &&
        recorder.state !== "inactive") {
        recorder.stop();
    }

    currentMode = "idle";
    active3DScene = null;

    if (is3DMode()) {
        if (!init3D()) return;

        canvas.style.display = "none";
        threeContainer.style.display = "block";

        if (scenes.length) {
            drawScene(scenes[0], 0, 0);
        } else {
            build3DWorld({
                visualType: "village",
                description: "Ancient Chola village and paddy fields"
            });

            threeRenderer.render(threeScene, threeCamera);
        }

        updateStatus("Cinematic 3D mode selected.");
    } else {
        threeContainer.style.display = "none";
        canvas.style.display = "block";

        setCanvasSize(false);

        if (scenes.length) {
            drawScene(scenes[0], 0, 0);
        } else {
            draw2DBackground();
        }

        updateStatus("2D animation mode selected.");
    }
});

// =====================================================
// BUTTON EVENTS
// =====================================================

generateScenesBtn.addEventListener("click", createScenesFromText);
addSceneBtn.addEventListener("click", addScene);
previewBtn.addEventListener("click", playAnimation);
stopBtn.addEventListener("click", stopPreview);
exportBtn.addEventListener("click", exportVideo);

// =====================================================
// VIDEO RATIO CHANGE
// =====================================================

ratioInput.addEventListener("change", () => {
    if (currentMode !== "idle") return;

    setCanvasSize(false);

    if (is3DMode()) {
        resize3DRenderer();

        if (scenes.length) {
            active3DScene = null;
            drawScene(scenes[0], 0, 0);
        }
    } else if (scenes.length) {
        drawScene(scenes[0], 0, 0);
    } else {
        draw2DBackground();
    }
});

// =====================================================
// INITIALIZE APP
// =====================================================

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

console.log("ANIMATION STUDIO: Chola Cinematic 3D Engine Loaded.");
