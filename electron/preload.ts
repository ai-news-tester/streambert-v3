import { ipcRenderer, contextBridge } from "electron";

// The bridge must only exist in our own top-level windows — never inside
// hoster/ad iframes, which could otherwise drive storage, ad-block, RPC,
// or spawn popouts.
if (window.top !== window) {
  throw new Error("streambert bridge: top frame only");
}

const listeners = new Map<string, Set<(payload: unknown) => void>>();

ipcRenderer.on("sb:event", (_e, channel: string, payload: unknown) => {
  listeners.get(channel)?.forEach((cb) => cb(payload));
});

function subscribe(channel: string, cb: (payload: unknown) => void) {
  if (!listeners.has(channel)) listeners.set(channel, new Set());
  listeners.get(channel)!.add(cb);
  return () => listeners.get(channel)?.delete(cb);
}

contextBridge.exposeInMainWorld("streambert", {
  storage: {
    get: (key: string) => ipcRenderer.invoke("storage:get", key),
    set: (key: string, value: unknown) => ipcRenderer.invoke("storage:set", key, value),
  },
  adblock: {
    getStats: () => ipcRenderer.invoke("adblock:getStats"),
    setEnabled: (enabled: boolean) => ipcRenderer.invoke("adblock:setEnabled", enabled),
    onUpdate: (cb: (stats: unknown) => void) => subscribe("adblock:stats", cb),
  },
  ids: {
    getImdbId: (type: string, tmdbId: number, token?: string) => ipcRenderer.invoke("ids:imdb", type, tmdbId, token),
  },
  window: {
    minimize: () => ipcRenderer.send("win:minimize"),
    maximize: () => ipcRenderer.send("win:maximize"),
    close: () => ipcRenderer.send("win:close"),
  },
  popout: {
    open: (target: unknown) => ipcRenderer.invoke("popout:open", target),
  },
  rpc: {
    setEnabled: (enabled: boolean) => ipcRenderer.invoke("rpc:setEnabled", enabled),
    activity: (activity: unknown) => ipcRenderer.invoke("rpc:activity", activity),
  },
  tmdb: {
    getProxyPort: () => ipcRenderer.invoke("tmdb:proxyPort"),
  },
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke("shell:openExternal", url),
  },
});
