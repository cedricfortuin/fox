const { app, BrowserWindow, globalShortcut, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs/promises')

const CONFIG_FILE = path.join(__dirname, 'config', 'keybinds.json')

let currentMode = null
let currentPage = 1

const readConfig = async () => JSON.parse(await fs.readFile(CONFIG_FILE, 'utf-8'))

const normalizeShortcut = shortcut =>
    String(shortcut).replaceAll('Ctrl+', 'CommandOrControl+')

const getPageNames = categoryData =>
    Object.keys(categoryData?.pages ?? {}).sort((a, b) =>
        Number(a.replace('page_', '')) - Number(b.replace('page_', ''))
    )

const clampPage = (categoryData, page) => {
    const total = getPageNames(categoryData).length || 1
    return Math.max(1, Math.min(page, total))
}

const sendState = win => {
    win.webContents.send('state', {
        mode: currentMode,
        page: currentPage
    })
}

async function registerShortcuts(win) {
    globalShortcut.unregisterAll()

    const config = await readConfig()
    const categories = Object.keys(config.sounds)

    categories.forEach((category, index) => {
        const n = index + 1
        if (n > 9) return

        const shortcut = normalizeShortcut(`Ctrl+Alt+Shift+${n}`)
        const ok = globalShortcut.register(shortcut, () => {
            currentMode = category
            currentPage = 1
            sendState(win)
        })

        if (!ok) console.warn(`Kon mode shortcut niet registreren: ${shortcut}`)
    })

    globalShortcut.register('[', () => {
        if (!currentMode) return
        currentPage = clampPage(config.sounds[currentMode], currentPage - 1)
        sendState(win)
    })

    globalShortcut.register(']', () => {
        if (!currentMode) return
        currentPage = clampPage(config.sounds[currentMode], currentPage + 1)
        sendState(win)
    })

    const sfxKeys = new Set()
    Object.values(config.sounds).forEach(categoryData => {
        Object.values(categoryData.pages ?? {}).forEach(pageSounds => {
            Object.values(pageSounds).forEach(sound => {
                if (sound.key) sfxKeys.add(String(sound.key).toUpperCase())
            })
        })
    })

    sfxKeys.forEach(key => {
        const ok = globalShortcut.register(key, () => {
            if (!currentMode) return

            const pageSounds = config.sounds[currentMode]?.pages?.[`page_${currentPage}`]
            if (!pageSounds) return

            const match = Object.entries(pageSounds).find(([, sound]) =>
                String(sound.key).toUpperCase() === key
            )

            if (!match) return
            const [name] = match

            win.webContents.send('toggle-sfx', {
                category: currentMode,
                name
            })
        })

        if (!ok) console.warn(`Kon SFX shortcut niet registreren: ${key}`)
    })

    Object.entries(config.ambience ?? {}).forEach(([name, track]) => {
        const shortcut = normalizeShortcut(track.keybind)
        const ok = globalShortcut.register(shortcut, () => {
            win.webContents.send('toggle-ambience', { name })
        })

        if (!ok) console.warn(`Kon ambience shortcut niet registreren: ${shortcut}`)
    })
}

app.whenReady().then(async () => {
    const win = new BrowserWindow({
        width: 1440,
        height: 920,
        backgroundColor: '#0f172a',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    })

    ipcMain.handle('getConfig', readConfig)

    ipcMain.handle('getState', async () => ({
        mode: currentMode,
        page: currentPage
    }))

    ipcMain.handle('setMode', async (_, category) => {
        const config = await readConfig()
        if (!config.sounds[category]) throw new Error(`Onbekende categorie: ${category}`)

        currentMode = category
        currentPage = 1
        sendState(win)

        return { mode: currentMode, page: currentPage }
    })

    ipcMain.handle('setPage', async (_, page) => {
        const config = await readConfig()
        if (!currentMode) throw new Error('Geen actieve mode')

        currentPage = clampPage(config.sounds[currentMode], Number(page))
        sendState(win)

        return { mode: currentMode, page: currentPage }
    })

    await win.loadFile(path.join(__dirname, 'content', 'renderer', 'index.html'))
    await registerShortcuts(win)

    const config = await readConfig()
    currentMode = Object.keys(config.sounds)[0] ?? null
    currentPage = 1
    sendState(win)
})

app.on('window-all-closed', () => {
    globalShortcut.unregisterAll()
    if (process.platform !== 'darwin') app.quit()
})