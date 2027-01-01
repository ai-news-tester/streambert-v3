"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.discordSetEnabled = discordSetEnabled;
exports.discordUpdateActivity = discordUpdateActivity;
exports.registerDiscordIpc = registerDiscordIpc;
exports.discordShutdown = discordShutdown;
const electron_1 = require("electron");
const net = __importStar(require("node:net"));
const path = __importStar(require("node:path"));
// ── Discord Rich Presence (zero-dependency IPC client, TS port) ───────────────
// Talks directly to the local Discord client through its named pipe / unix socket.
// Frame = uint32LE opcode + uint32LE length + JSON payload.
// Ported from Streambert v2's src/ipc/discordRpc.js (GPL-3.0).
const CLIENT_ID = "1522558650076627076";
const MIN_SEND_INTERVAL_MS = 15000;
const RECONNECT_DELAY_MS = 15000;
const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2 };
const DEBUG = !!process.env.DISCORD_RPC_DEBUG;
const debug = (...args) => DEBUG && console.log("[discord-rpc]", ...args);
function candidatePipePaths() {
    if (process.platform === "win32") {
        return Array.from({ length: 10 }, (_, i) => `\\\\.\\pipe\\discord-ipc-${i}`);
    }
    const base = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || process.env.TEMP || "/tmp";
    const dirs = [
        base,
        path.join(base, ".flatpak/dev.vencord.Vesktop/xdg-run"),
        path.join(base, "app/com.discordapp.Discord"),
        path.join(base, "snap.discord"),
    ];
    const paths = [];
    for (const dir of dirs)
        for (let i = 0; i < 10; i++)
            paths.push(path.join(dir, `discord-ipc-${i}`));
    return paths;
}
const makeNonce = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
function encodeFrame(op, obj) {
    const payload = Buffer.from(JSON.stringify(obj), "utf8");
    const header = Buffer.alloc(8);
    header.writeUInt32LE(op, 0);
    header.writeUInt32LE(payload.length, 4);
    return Buffer.concat([header, payload]);
}
let enabled = false;
let socket = null;
let ready = false;
let recvBuffer = Buffer.alloc(0);
let reconnectTimer = null;
let pendingActivity;
let hasPending = false;
let lastSentAt = 0;
let flushTimer = null;
const clearReconnectTimer = () => {
    if (reconnectTimer)
        (clearTimeout(reconnectTimer), (reconnectTimer = null));
};
const clearFlushTimer = () => {
    if (flushTimer)
        (clearTimeout(flushTimer), (flushTimer = null));
};
function scheduleReconnect() {
    if (!enabled || reconnectTimer)
        return;
    debug("no connection, retrying in", RECONNECT_DELAY_MS, "ms");
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (enabled)
            connect();
    }, RECONNECT_DELAY_MS);
}
function teardownSocket() {
    ready = false;
    recvBuffer = Buffer.alloc(0);
    if (socket) {
        socket.removeAllListeners();
        socket.destroy();
        socket = null;
    }
}
function onSocketDown() {
    debug("socket closed or errored");
    teardownSocket();
    scheduleReconnect();
}
function handleFrame(op, obj) {
    debug("received frame", op, obj?.cmd, obj?.evt);
    if (op === OP.FRAME && obj?.cmd === "DISPATCH" && obj?.evt === "READY") {
        ready = true;
        flush();
    }
}
function onData(chunk) {
    recvBuffer = Buffer.concat([recvBuffer, chunk]);
    while (recvBuffer.length >= 8) {
        const op = recvBuffer.readUInt32LE(0);
        const len = recvBuffer.readUInt32LE(4);
        if (recvBuffer.length < 8 + len)
            break;
        const payload = recvBuffer.subarray(8, 8 + len);
        recvBuffer = recvBuffer.subarray(8 + len);
        try {
            handleFrame(op, JSON.parse(payload.toString("utf8")));
        }
        catch (err) {
            debug("failed to parse frame", err?.message);
        }
    }
}
function tryPaths(paths, index) {
    if (!enabled || index >= paths.length) {
        scheduleReconnect();
        return;
    }
    const target = paths[index];
    debug("trying", target);
    const sock = net.createConnection(target);
    let settled = false;
    const failNext = (err) => {
        if (settled)
            return;
        settled = true;
        if (!err || err.code !== "ENOENT")
            debug("failed", target, err?.code ?? "timeout");
        clearTimeout(timeout);
        sock.removeAllListeners();
        sock.destroy();
        tryPaths(paths, index + 1);
    };
    const timeout = setTimeout(() => failNext(), 1000);
    sock.once("connect", () => {
        if (settled)
            return;
        settled = true;
        clearTimeout(timeout);
        debug("connected to", target);
        socket = sock;
        socket.on("data", onData);
        socket.on("close", onSocketDown);
        socket.on("error", onSocketDown);
        socket.write(encodeFrame(OP.HANDSHAKE, { v: 1, client_id: CLIENT_ID }));
    });
    sock.once("error", failNext);
}
function connect() {
    if (!enabled || socket)
        return;
    clearReconnectTimer();
    tryPaths(candidatePipePaths(), 0);
}
function doSend() {
    if (!hasPending || !socket || !ready)
        return;
    const activity = pendingActivity;
    hasPending = false;
    lastSentAt = Date.now();
    debug("sending SET_ACTIVITY", activity ? "(activity)" : "(clear)");
    try {
        socket.write(encodeFrame(OP.FRAME, {
            cmd: "SET_ACTIVITY",
            args: { pid: process.pid, activity: activity ?? null },
            nonce: makeNonce(),
        }));
    }
    catch {
        onSocketDown();
    }
}
function flush() {
    if (!hasPending || !socket || !ready)
        return;
    clearFlushTimer();
    const elapsed = Date.now() - lastSentAt;
    if (elapsed >= MIN_SEND_INTERVAL_MS)
        doSend();
    else
        flushTimer = setTimeout(() => ((flushTimer = null), flush()), MIN_SEND_INTERVAL_MS - elapsed);
}
function discordSetEnabled(next) {
    if (next === enabled)
        return;
    enabled = next;
    if (enabled)
        connect();
    else {
        clearReconnectTimer();
        clearFlushTimer();
        hasPending = false;
        pendingActivity = undefined;
        teardownSocket();
    }
}
function discordUpdateActivity(activity) {
    if (!enabled)
        return;
    pendingActivity = activity;
    hasPending = true;
    flush();
}
function registerDiscordIpc() {
    electron_1.ipcMain.handle("rpc:setEnabled", (_e, next) => discordSetEnabled(Boolean(next)));
    electron_1.ipcMain.handle("rpc:activity", (_e, activity) => discordUpdateActivity(activity));
}
// Tear down the RPC client completely (socket + timers). Non-async, and safe
// to call multiple times or while already disconnected — used on app quit.
function discordShutdown() {
    enabled = false;
    clearReconnectTimer();
    clearFlushTimer();
    hasPending = false;
    pendingActivity = undefined;
    teardownSocket();
}
