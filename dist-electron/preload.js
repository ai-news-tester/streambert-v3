"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const listeners = new Map();
electron_1.ipcRenderer.on("sb:event", (_e, channel, payload) => {
    listeners.get(channel)?.forEach((cb) => cb(payload));
});
function subscribe(channel, cb) {
    if (!listeners.has(channel))
        listeners.set(channel, new Set());
    listeners.get(channel).add(cb);
    return () => listeners.get(channel)?.delete(cb);
}
electron_1.contextBridge.exposeInMainWorld("streambert", {
    storage: {
        get: (key) => electron_1.ipcRenderer.invoke("storage:get", key),
        set: (key, value) => electron_1.ipcRenderer.invoke("storage:set", key, value),
    },
    adblock: {
        getStats: () => electron_1.ipcRenderer.invoke("adblock:getStats"),
        setEnabled: (enabled) => electron_1.ipcRenderer.invoke("adblock:setEnabled", enabled),
        onUpdate: (cb) => subscribe("adblock:stats", cb),
    },
    ids: {
        getImdbId: (type, tmdbId, token) => electron_1.ipcRenderer.invoke("ids:imdb", type, tmdbId, token),
    },
    window: {
        minimize: () => electron_1.ipcRenderer.send("win:minimize"),
        maximize: () => electron_1.ipcRenderer.send("win:maximize"),
        close: () => electron_1.ipcRenderer.send("win:close"),
    },
    popout: {
        open: (target) => electron_1.ipcRenderer.invoke("popout:open", target),
    },
    rpc: {
        setEnabled: (enabled) => electron_1.ipcRenderer.invoke("rpc:setEnabled", enabled),
        activity: (activity) => electron_1.ipcRenderer.invoke("rpc:activity", activity),
    },
    tmdb: {
        getProxyPort: () => electron_1.ipcRenderer.invoke("tmdb:proxyPort"),
    },
});
