
const canvas = document.getElementById("videoCanvas");
const ctx = canvas.getContext("2d");

const sceneList = document.getElementById("sceneList");
const addSceneBtn = document.getElementById("addScene");
const previewBtn = document.getElementById("previewBtn");
const stopBtn = document.getElementById("stopBtn");
const exportBtn = document.getElementById("exportBtn");
const statusMessage = document.getElementById("statusMessage");

let scenes = [];
let currentScene = 0;
let animationFrame = null;
let startTime = 0;
let isPlaying = false;
let recorder = null;
let recordedChunks = [];

function updateStatus(message) {
    statusMessage.textContent = message;
}

function addScene() {
    const sceneId = Date.now() + Math.random();

    const scene = {
        id: sceneId,
        title: "",
        description: "",
        image: null
    };

    scenes.push(scene);
    renderScenes();
}

function renderScenes() {
    sceneList.innerHTML = "";

    scenes.forEach((scene, index) => {
        const card = document.createElement("div");
        card.className = "scene-card";

        card.innerHTML = `
            <h3>SCENE ${index + 1}</h3>

            <div class="form-group">
                <label>Scene Title</label>
                <input type="text"
                    class="scene-title"
                    placeholder="Example: Marudhamalai Temple">
            </div>

            <div class="form-group">
                <label>Scene Description</label>
                <textarea class="scene-description"
                    placeholder="Write your scene description..."></textarea>
            </div>

            <div class="form-group">
                <label>Upload Illustration</label>
                <input type="file"
                    class="scene-image"
                    accept="image/*">
            </div>

            <button class="remove-btn" type="button">
                Remove Scene
            </button>
        `;

        const titleInput = card.querySelector(".scene-title");
        const descriptionInput = card.querySelector(".scene-description");
        const imageInput = card.querySelector(".scene-image");
        const removeButton = card.querySelector(".remove-btn");

        titleInput.value = scene.title;
        descriptionInput.value = scene.description;

        titleInput.addEventListener("input", () => {
            scene.title = titleInput.value;
        });

        descriptionInput.addEventListener("input", () => {
            scene.description = descriptionInput.value;
        });

        imageInput.addEventListener("change", () => {
            const file = imageInput.files[0];

            if (!file) return;

            const reader = new FileReader();

            reader.onload = () => {
                const image = new Image();

                image.onload = () => {
                    scene.image = image;
                    updateStatus("Scene illustration loaded.");
                };

                image.src = reader.result;
            };

            reader.readAsDataURL(file);
        });

        removeButton.addEventListener("click", () => {
            scenes = scenes.filter(item => item.id !== scene.id);
            renderScenes();
        });

        sceneList.appendChild(card);
    });
}

function drawScene(scene, progress = 0) {
    const width = canvas.width;
    const height = canvas.height;

    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#101422");
    gradient.addColorStop(1, "#30334a");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    if (scene && scene.image) {
        const image = scene.image;

        const scale = Math.max(
            width / image.width,
            height / image.height
        );

        const zoom = 1 + progress * 0.08;
        const imageWidth = image.width * scale * zoom;
        const imageHeight = image.height * scale * zoom;

        const x = (width - imageWidth) / 2;
        const y = (height - imageHeight) / 2;

        ctx.drawImage(image, x, y, imageWidth, imageHeight);
    }

    const overlay = ctx.createLinearGradient(
        0, height * 0.55, 0, height
    );

    overlay.addColorStop(0, "rgba(0,0,0,0)");
    overlay.addColorStop(1, "rgba(0,0,0,0.85)");

    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";

    ctx.font = "bold 65px Georgia";
    ctx.fillText(
        scene && scene.title ? scene.title : "ANIMATION STUDIO",
        width / 2,
        height * 0.78,
        width - 100
    );

    ctx.font = "34px Arial";

    const description = scene && scene.description
        ? scene.description
        : "Create beautiful animated stories";

    ctx.fillStyle = "#eeeeee";
    ctx.fillText(
        description.substring(0, 65),
        width / 2,
        height * 0.83,
        width - 100
    );
}

function stopAnimation() {
    isPlaying = false;

    if (animationFrame) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }
}

function playAnimation() {
    if (scenes.length === 0) {
        updateStatus("Please add at least one scene.");
        return;
    }

    stopAnimation();

    currentScene = 0;
    startTime = performance.now();
    isPlaying = true;

    function animate(now) {
        if (!isPlaying) return;

        const elapsed = now - startTime;
        const sceneDuration = 5000;

        const sceneIndex = Math.floor(elapsed / sceneDuration);

        if (sceneIndex >= scenes.length) {
            stopAnimation();
            drawScene(scenes[scenes.length - 1], 1);
            updateStatus("Preview completed.");
            return;
        }

        currentScene = sceneIndex;

        const progress = (elapsed % sceneDuration) / sceneDuration;

        drawScene(scenes[currentScene], progress);

        animationFrame = requestAnimationFrame(animate);
    }

    animationFrame = requestAnimationFrame(animate);
    updateStatus("Playing animation preview...");
}

function stopPreview() {
    stopAnimation();

    if (scenes.length > 0) {
        drawScene(scenes[0], 0);
    } else {
        drawScene(null, 0);
    }

    updateStatus("Preview stopped.");
}

async function exportVideo() {
    if (scenes.length === 0) {
        updateStatus("Add scenes before exporting.");
        return;
    }

    if (!canvas.captureStream || !window.MediaRecorder) {
        updateStatus("Video recording is not supported in this browser.");
        return;
    }

    stopAnimation();

    recordedChunks = [];

    const stream = canvas.captureStream(30);

    const mimeType = MediaRecorder.isTypeSupported(
        "video/webm;codecs=vp9"
    ) ? "video/webm;codecs=vp9" : "video/webm";

    try {
        recorder = new MediaRecorder(stream, {
            mimeType: mimeType
        });
    } catch (error) {
        updateStatus("Unable to start video recording.");
        return;
    }

    recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) {
            recordedChunks.push(event.data);
        }
    };

    recorder.onstop = () => {
        const blob = new Blob(recordedChunks, {
            type: "video/webm"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "animation-studio-video.webm";
        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

        stream.getTracks().forEach(track => track.stop());

        exportBtn.disabled = false;
        exportBtn.textContent = "Generate Video";

        updateStatus("Video exported successfully.");
    };

    exportBtn.disabled = true;
    exportBtn.textContent = "Generating...";

    recorder.start();

    const sceneDuration = 5000;
    const totalDuration = scenes.length * sceneDuration;

    startTime = performance.now();
    isPlaying = true;

    function recordAnimation(now) {
        if (!isPlaying) return;

        const elapsed = now - startTime;
        const sceneIndex = Math.floor(elapsed / sceneDuration);

        if (sceneIndex >= scenes.length) {
            stopAnimation();
            recorder.stop();
            return;
        }

        const progress = (elapsed % sceneDuration) / sceneDuration;

        drawScene(scenes[sceneIndex], progress);

        animationFrame = requestAnimationFrame(recordAnimation);
    }

    animationFrame = requestAnimationFrame(recordAnimation);

    updateStatus(
        "Recording video... " + Math.ceil(totalDuration / 1000) + " seconds."
    );
}

addSceneBtn.addEventListener("click", addScene);
previewBtn.addEventListener("click", playAnimation);
stopBtn.addEventListener("click", stopPreview);
exportBtn.addEventListener("click", exportVideo);

drawScene(null, 0);
addScene();

