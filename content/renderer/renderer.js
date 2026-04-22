const AUDIO_ROOT = '../sounds'
const FADE_DURATION = 200

const state = {
    config: null,
    mode: null,
    page: 1,
    volumes: {
        sfx: 1,
        ambience: 0.5
    }
}

const audioBank = {
    sfx: {},
    ambience: {}
}

const $ = selector => document.querySelector(selector)

const escapeHtml = value =>
    String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;')

async function init() {
    state.config = await window.electronAPI.getConfig()
    const current = await window.electronAPI.getState()

    state.mode = current.mode
    state.page = current.page

    buildAudio()
    render()
    bindUI()
}

function buildAudio() {
    Object.entries(state.config.sounds).forEach(([category, categoryData]) => {
        Object.entries(categoryData.pages ?? {}).forEach(([, pageSounds]) => {
            Object.entries(pageSounds).forEach(([name, sound]) => {
                const id = `${category}::${name}`
                if (audioBank.sfx[id]) return

                const audio = new Audio(`${AUDIO_ROOT}/SFX/${category}/${sound.path}.wav`)
                audio.loop = Boolean(sound.loop)
                audio.volume = state.volumes.sfx

                const layer = { audio, playing: false }

                audio.addEventListener('ended', () => {
                    layer.playing = false
                    renderCurrentPageSounds()
                })

                audioBank.sfx[id] = layer
            })
        })
    })

    Object.entries(state.config.ambience ?? {}).forEach(([name, track]) => {
        const audio = new Audio(`${AUDIO_ROOT}/Ambience/${track.path}.wav`)
        audio.loop = Boolean(track.loop)
        audio.volume = state.volumes.ambience

        const layer = { audio, playing: false }

        audio.addEventListener('ended', () => {
            layer.playing = false
            renderAmbienceList()
        })

        audioBank.ambience[name] = layer
    })
}

function render() {
    renderHeader()
    renderModeList()
    renderAmbienceList()
}

function renderHeader() {
    $('#status').innerHTML = `
        <div class="stat">
            <span class="label">Mode</span>
            <strong>${escapeHtml(state.mode ?? 'Geen')}</strong>
        </div>
        <div class="stat">
            <span class="label">Pagina</span>
            <strong>${state.page}</strong>
        </div>
    `
}

function renderModeList() {
    const container = $('#sfx-categories')
    const categories = Object.keys(state.config.sounds)

    container.innerHTML = categories.map((category, index) => {
        const active = category === state.mode
        const totalPages = Object.keys(state.config.sounds[category].pages ?? {}).length || 1

        return `
            <button class="category-chip ${active ? 'active' : ''}" data-mode="${escapeHtml(category)}">
                <span>${escapeHtml(category)}</span>
                <small>Ctrl+Alt+Shift+${index + 1} · ${totalPages} pag.</small>
            </button>
        `
    }).join('')

    container.querySelectorAll('[data-mode]').forEach(button => {
        button.addEventListener('click', async () => {
            await window.electronAPI.setMode(button.dataset.mode)
        })
    })

    renderCurrentPageSounds()
}

function renderCurrentPageSounds() {
    const container = $('#sfx-list')

    if (!state.mode) {
        container.innerHTML = `<div class="empty">Geen actieve mode</div>`
        return
    }

    const categoryData = state.config.sounds[state.mode]
    const pageSounds = categoryData?.pages?.[`page_${state.page}`] ?? {}

    const items = Object.entries(pageSounds)

    container.innerHTML = `
        <div class="section-title-row">
            <h3>${escapeHtml(state.mode)}</h3>
            <div class="page-controls">
                <button id="prev-page">←</button>
                <span>Pagina ${state.page}</span>
                <button id="next-page">→</button>
            </div>
        </div>

        <div class="sound-grid">
            ${items.map(([name, sound]) => {
        const id = `${state.mode}::${name}`
        const playing = audioBank.sfx[id]?.playing

        return `
                    <button class="sound-card ${playing ? 'playing' : ''}" data-sfx="${escapeHtml(name)}">
                        <div class="sound-key">${escapeHtml(sound.key)}</div>
                        <div class="sound-name">${escapeHtml(name.split('/').pop())}</div>
                        <div class="sound-path">${escapeHtml(name)}</div>
                    </button>
                `
    }).join('')}
        </div>
    `

    $('#prev-page')?.addEventListener('click', () => window.electronAPI.setPage(state.page - 1))
    $('#next-page')?.addEventListener('click', () => window.electronAPI.setPage(state.page + 1))

    container.querySelectorAll('[data-sfx]').forEach(button => {
        button.addEventListener('click', () => {
            toggleSfx({ category: state.mode, name: button.dataset.sfx })
        })
    })
}

function renderAmbienceList() {
    const container = $('#ambience-list')
    const items = Object.entries(state.config.ambience ?? {})

    container.innerHTML = `
        <div class="section-title-row">
            <h3>Ambience</h3>
        </div>

        <div class="sound-grid">
            ${items.map(([name, track]) => {
        const playing = audioBank.ambience[name]?.playing

        return `
                    <button class="sound-card ${playing ? 'playing ambience' : 'ambience'}" data-ambience="${escapeHtml(name)}">
                        <div class="sound-key">${escapeHtml(track.keybind)}</div>
                        <div class="sound-name">${escapeHtml(name)}</div>
                        <div class="sound-path">${escapeHtml(track.path)}</div>
                    </button>
                `
    }).join('')}
        </div>
    `

    container.querySelectorAll('[data-ambience]').forEach(button => {
        button.addEventListener('click', () => {
            toggleAmbience({ name: button.dataset.ambience })
        })
    })
}

function bindUI() {
    $('#sfx-volume').addEventListener('input', event => {
        state.volumes.sfx = Number(event.target.value)
        $('#sfx-volume-value').textContent = `${Math.round(state.volumes.sfx * 100)}%`

        Object.values(audioBank.sfx).forEach(layer => {
            layer.audio.volume = layer.playing ? state.volumes.sfx : layer.audio.volume
        })
    })

    $('#ambience-volume').addEventListener('input', event => {
        state.volumes.ambience = Number(event.target.value)
        $('#ambience-volume-value').textContent = `${Math.round(state.volumes.ambience * 100)}%`

        Object.values(audioBank.ambience).forEach(layer => {
            layer.audio.volume = layer.playing ? state.volumes.ambience : layer.audio.volume
        })
    })
}

function fade(audio, from, to, duration, callback) {
    const steps = 20
    const stepTime = duration / steps
    const volumeStep = (to - from) / steps

    let currentStep = 0
    audio.volume = from

    const timer = setInterval(() => {
        currentStep++
        audio.volume = Math.min(Math.max(audio.volume + volumeStep, 0), 1)

        if (currentStep >= steps) {
            clearInterval(timer)
            audio.volume = to
            callback?.()
        }
    }, stepTime)
}

async function toggleSfx({ category, name }) {
    const id = `${category}::${name}`
    const layer = audioBank.sfx[id]
    if (!layer) return

    if (layer.playing) {
        fade(layer.audio, layer.audio.volume, 0, FADE_DURATION, () => {
            layer.audio.pause()
            layer.audio.currentTime = 0
        })
    } else {
        layer.audio.volume = 0
        await layer.audio.play().catch(() => { })
        fade(layer.audio, 0, state.volumes.sfx, FADE_DURATION)
    }

    layer.playing = !layer.playing
    renderCurrentPageSounds()
}

async function toggleAmbience({ name }) {
    const layer = audioBank.ambience[name]
    if (!layer) return

    if (layer.playing) {
        fade(layer.audio, layer.audio.volume, 0, FADE_DURATION, () => {
            layer.audio.pause()
            layer.audio.currentTime = 0
        })
    } else {
        layer.audio.volume = 0
        await layer.audio.play().catch(() => { })
        fade(layer.audio, 0, state.volumes.ambience, 400)
    }

    layer.playing = !layer.playing
    renderAmbienceList()
}

window.electronAPI.onState((_, nextState) => {
    state.mode = nextState.mode
    state.page = nextState.page
    render()
})

window.electronAPI.onToggleSfx((_, payload) => {
    toggleSfx(payload)
})

window.electronAPI.onToggleAmbience((_, payload) => {
    toggleAmbience(payload)
})

init().catch(console.error)