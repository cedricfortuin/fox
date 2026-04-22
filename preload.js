const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
    getConfig: () => ipcRenderer.invoke('getConfig'),
    getState: () => ipcRenderer.invoke('getState'),
    setMode: category => ipcRenderer.invoke('setMode', category),
    setPage: page => ipcRenderer.invoke('setPage', page),
    onState: callback => ipcRenderer.on('state', callback),
    onToggleSfx: callback => ipcRenderer.on('toggle-sfx', callback),
    onToggleAmbience: callback => ipcRenderer.on('toggle-ambience', callback)
})