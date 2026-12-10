
'use strict';

// Cloudflare Worker URL deploy pannina piragu inga paste pannu.
const API_BASE_URL = 'https://animation-studio-api.nirmalkumarptm.workers.dev';

const storyInput = document.getElementById('storyInput');
const planBtn = document.getElementById('planBtn');
const statusMessage = document.getElementById('statusMessage');
const charCount = document.getElementById('charCount');
const scenesSection = document.getElementById('scenesSection');
const sceneList = document.getElementById('sceneList');
const sceneCount = document.getElementById('sceneCount');
const videoPreview = document.getElementById('videoPreview');
const previewEmpty = document.getElementById('previewEmpty');
const previewTag = document.getElementById('previewTag');
const previewName = document.getElementById('previewName');
const previewDownload = document.getElementById('previewDownload');

let plannedScenes = [];
let characterBible = '';
let activeObjectUrl = null;

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle('error', isError);
}

function apiReady() {
  if (!API_BASE_URL || API_BASE_URL.includes('PASTE_YOUR')) {
    setStatus('First deploy worker.js and paste its URL into script.js.', true);
    return false;
  }
  return true;
}

async function apiPost(path, body) {
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Server error (${response.status})`);
  }

  return data;
}

storyInput.addEventListener('input', () => {
  charCount.textContent = `${storyInput.value.length.toLocaleString()} / 12,000`;
});

planBtn.addEventListener('click', planStory);

async function planStory() {
  const story = storyInput.value.trim();

  if (!story) {
    return setStatus('First un full story type pannu buddy.', true);
  }

  if (!apiReady()) return;

  planBtn.disabled = true;
  planBtn.querySelector('span:first-child').textContent = 'Planning scenes…';

  setStatus('AI story director is creating the scene plan…');

  scenesSection.hidden = true;
  sceneList.innerHTML = '';
  plannedScenes = [];

  try {
    const data = await apiPost('/plan-scenes', { story });

    plannedScenes = Array.isArray(data.scenes) ? data.scenes : [];
    characterBible = data.character_bible || '';

    if (!plannedScenes.length) {
      throw new Error('AI did not return any scenes. Try a more detailed story.');
    }

    renderScenes();
    scenesSection.hidden = false;
    sceneCount.textContent = `${plannedScenes.length} SCENES`;

    setStatus(`Scene plan ready. ${plannedScenes.length} individual clips can be generated.`);

    scenesSection.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

  } catch (error) {
    setStatus(error.message, true);

  } finally {
    planBtn.disabled = false;
    planBtn.querySelector('span:first-child').textContent = 'Break story into scenes';
  }
}

function renderScenes() {
  sceneList.innerHTML = '';

  plannedScenes.forEach((scene, index) => {
    const card = document.createElement('article');
    card.className = 'scene-card';
    card.dataset.sceneIndex = String(index);

    const top = document.createElement('div');
    top.className = 'scene-card-top';

    const number = document.createElement('span');
    number.className = 'scene-number';
    number.textContent = `SCENE ${String(index + 1).padStart(2, '0')}`;

    const state = document.createElement('span');
    state.className = 'scene-state';
    state.textContent = 'NOT GENERATED';
    state.dataset.state = 'true';

    top.append(number, state);

    const title = document.createElement('h3');
    title.textContent = scene.title || `Scene ${index + 1}`;

    const description = document.createElement('p');
    description.className = 'scene-description';
    description.textContent = scene.summary || scene.prompt;

    const meta = document.createElement('div');
    meta.className = 'scene-meta';

    [
      scene.camera || 'Cinematic shot',
      `${scene.duration || 5}s`,
      scene.location || 'Story location'
    ].forEach(value => {
      const tag = document.createElement('span');
      tag.textContent = value;
      meta.appendChild(tag);
    });

    const generate = document.createElement('button');
    generate.className = 'scene-generate';
    generate.textContent = 'GENERATE THIS CLIP';

    generate.addEventListener('click', () => {
      generateSceneClip(index, card, generate);
    });

    card.append(top, title, description, meta, generate);
    sceneList.appendChild(card);
  });
}

async function generateSceneClip(index, card, button) {
  if (!apiReady()) return;

  const scene = plannedScenes[index];
  const state = card.querySelector('[data-state]');
  const oldError = card.querySelector('.scene-error');

  if (oldError) oldError.remove();

  button.disabled = true;
  button.textContent = 'STARTING GENERATION…';

  state.textContent = 'QUEUED';
  state.classList.remove('done');

  setStatus(`Generating Scene ${index + 1}. This uses paid video-generation credits.`);

  try {
    const started = await apiPost('/generate-scene', {
      prompt: scene.video_prompt || scene.prompt,
      character_bible: characterBible,
      duration: Number(scene.duration || 5),
      aspect_ratio: '16:9'
    });

    const requestId = started.request_id;

    if (!requestId) {
      throw new Error('Video service did not return a request ID.');
    }

    button.textContent = 'GENERATING CLIP…';

    const result = await waitForResult(requestId, state);

    const videoUrl = result.video?.url || result.video_url;

    if (!videoUrl) {
      throw new Error('Generation finished but no video URL was returned.');
    }

    state.textContent = 'READY';
    state.classList.add('done');

    button.textContent = 'GENERATE AGAIN';
    button.disabled = false;

    addDownloadLink(card, videoUrl, index);

    showPreview(
      videoUrl,
      scene.title || `Scene ${index + 1}`,
      index
    );

    setStatus(`Scene ${index + 1} generated. You can preview and download this clip.`);

  } catch (error) {
    state.textContent = 'FAILED';
    button.textContent = 'RETRY THIS CLIP';
    button.disabled = false;

    const message = document.createElement('p');
    message.className = 'scene-error';
    message.textContent = error.message;

    card.appendChild(message);

    setStatus(`Scene ${index + 1}: ${error.message}`, true);
  }
}

async function waitForResult(requestId, stateElement) {
  const maxAttempts = 120;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 5000));

    const status = await apiPost('/scene-status', {
      request_id: requestId
    });

    const value = String(status.status || '').toUpperCase();

    stateElement.textContent =
      value === 'IN_PROGRESS' ? 'GENERATING' : value;

    if (value === 'COMPLETED') {
      return await apiPost('/scene-result', {
        request_id: requestId
      });
    }

    if (value === 'FAILED' || value === 'CANCELLED') {
      throw new Error(
        status.error || 'The video provider could not complete this clip.'
      );
    }
  }

  throw new Error(
    'This clip is taking longer than expected. Retry after checking your provider dashboard.'
  );
}

function addDownloadLink(card, videoUrl, index) {
  const existing = card.querySelector('.scene-download');

  if (existing) existing.remove();

  const link = document.createElement('a');

  link.className = 'scene-download';
  link.href = videoUrl;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = `Open / download Scene ${index + 1} ↓`;

  card.appendChild(link);
}

function showPreview(url, title, index) {
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }

  videoPreview.src = url;
  videoPreview.hidden = false;
  previewEmpty.hidden = true;

  previewTag.textContent = `SCENE ${String(index + 1).padStart(2, '0')}`;
  previewName.textContent = title;

  previewDownload.href = url;
  previewDownload.hidden = false;
  previewDownload.target = '_blank';
  previewDownload.rel = 'noopener';
}
