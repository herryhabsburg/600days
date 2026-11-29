#!/usr/bin/env node
/* ============================================================================
   600 天纪念站 · 照片/视频上传 + 未来清单小服务
   - 零依赖，只用 Node.js 内置模块（Node 14+ 即可）
   - 配合 Nginx 使用：Nginx 负责静态页面，把 /api/ 反向代理到本服务
   - 本地预览：node server/server.js --static，然后打开 http://localhost:3001
   环境变量：
     PORT            监听端口，默认 3001
     SITE_ROOT       站点目录，默认本文件上一级
     EDIT_CODE       上传/删除用的暗号，默认 600days（设为空字符串则关闭校验）
     MAX_UPLOAD_MB   单个文件上限（MB），默认 200
   ========================================================================== */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3001);
const SITE_ROOT = path.resolve(process.env.SITE_ROOT || path.join(__dirname, ".."));
const EDIT_CODE = process.env.EDIT_CODE == null ? "600days" : String(process.env.EDIT_CODE);
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 200);
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
const SERVE_STATIC = process.argv.indexOf("--static") !== -1;

const MEDIA_DIR = path.join(SITE_ROOT, "media");
const UPLOAD_DIR = path.join(MEDIA_DIR, "uploads");
const UPLOADS_JSON = path.join(MEDIA_DIR, "uploads.json");
const DATA_DIR = path.join(SITE_ROOT, "data");
const PLANS_JSON = path.join(DATA_DIR, "plans.json");
const PLANS_SEED = path.join(DATA_DIR, "plans.seed.json");
const STORIES_JSON = path.join(DATA_DIR, "stories.json");
const STORIES_SEED = path.join(DATA_DIR, "stories.seed.json");
const SETTINGS_JSON = path.join(DATA_DIR, "settings.json");
const SETTINGS_SEED = path.join(DATA_DIR, "settings.seed.json");
const CHECKINS_JSON = path.join(DATA_DIR, "checkins.json");
const CHECKINS_SEED = path.join(DATA_DIR, "checkins.seed.json");
const ISLAND_MEMBERS_JSON = path.join(DATA_DIR, "island-members.json");
const ISLAND_PLAYERS_JSON = path.join(DATA_DIR, "island-players.json");
const ISLAND_SOCIAL_JSON = path.join(DATA_DIR, "island-social.json");
const ISLAND_BLESSINGS_JSON = path.join(DATA_DIR, "island-blessings.json");

const PHOTO_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif"
};

const VIDEO_EXT = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v"
};

const STATIC_MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v"
};

const UPLOAD_ROOT = path.resolve(UPLOAD_DIR) + path.sep;

/* ------------------------------- 小工具 ---------------------------------- */

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    return fallback;
  }
}

function writeJson(file, value) {
  const tmp = file + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

function loadUploads() {
  const data = readJson(UPLOADS_JSON, null);
  if (!data || !Array.isArray(data.photos) || !Array.isArray(data.videos)) {
    return { photos: [], videos: [] };
  }
  return data;
}

function saveUploads(data) {
  writeJson(UPLOADS_JSON, data);
}

function loadRuntime(file, seedFile, fallback) {
  if (fs.existsSync(file)) {
    const data = readJson(file, null);
    if (data !== null) return data;
  }
  const seed = readJson(seedFile, fallback);
  const value = seed === null || seed === undefined ? fallback : seed;
  writeJson(file, value);
  return value;
}

function loadStories() {
  const data = loadRuntime(STORIES_JSON, STORIES_SEED, []);
  return Array.isArray(data) ? data : [];
}

function saveStories(items) {
  writeJson(STORIES_JSON, items);
}

function loadSettings() {
  const data = loadRuntime(SETTINGS_JSON, SETTINGS_SEED, {});
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

function saveSettings(settings) {
  writeJson(SETTINGS_JSON, settings);
}

function loadCheckins() {
  const data = loadRuntime(CHECKINS_JSON, CHECKINS_SEED, {});
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

function saveCheckins(all) {
  writeJson(CHECKINS_JSON, all);
}

function isValidDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && !isNaN(new Date(String(value) + "T00:00:00").getTime());
}

function localDateString(date) {
  const d = date || new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function loadPlans() {
  if (fs.existsSync(PLANS_JSON)) {
    const data = readJson(PLANS_JSON, null);
    if (Array.isArray(data)) return data;
  }
  const seed = readJson(PLANS_SEED, []);
  const items = Array.isArray(seed) ? seed : [];
  writeJson(PLANS_JSON, items);
  return items;
}

function authorized(req) {
  if (!EDIT_CODE) return true;
  const header = String(req.headers.authorization || "");
  const token = header.replace(/^Bearer\s+/i, "").trim();
  const given = Buffer.from(token, "utf8");
  const expected = Buffer.from(EDIT_CODE, "utf8");
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function notFound(res) {
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("404 Not Found");
}

function readBody(req, limit, callback) {
  let body = "";
  let size = 0;
  let done = false;

  function finish(error, value) {
    if (done) return;
    done = true;
    callback(error, value);
  }

  req.on("data", function (chunk) {
    if (done) return;
    size += chunk.length;
    if (size > limit) {
      finish(new Error("too large"));
      req.destroy();
      return;
    }
    body += chunk;
  });
  req.on("end", function () { finish(null, body); });
  req.on("error", function (error) { finish(error); });
}

/* ------------------------------ 上传接口 --------------------------------- */

function handleUpload(req, res) {
  if (!authorized(req)) {
    return sendJson(res, 401, { ok: false, error: "unauthorized" });
  }

  let rawName = "upload";
  try {
    rawName = decodeURIComponent(String(req.headers["x-filename"] || "upload"));
  } catch (error) {}

  const ext = path.extname(rawName).toLowerCase();
  const isPhoto = Object.prototype.hasOwnProperty.call(PHOTO_EXT, ext);
  const isVideo = Object.prototype.hasOwnProperty.call(VIDEO_EXT, ext);
  if (!isPhoto && !isVideo) {
    return sendJson(res, 415, { ok: false, error: "unsupported file type" });
  }
  const kind = isPhoto ? "photo" : "video";

  const declared = Number(req.headers["content-length"] || 0);
  if (declared && declared > MAX_UPLOAD_BYTES) {
    return sendJson(res, 413, { ok: false, error: "file too large" });
  }

  const id = Date.now().toString(36) + crypto.randomBytes(5).toString("hex");
  const filename = id + ext;
  const dest = path.join(UPLOAD_DIR, filename);
  const stream = fs.createWriteStream(dest);
  let received = 0;
  let aborted = false;

  function abort(status, message) {
    if (aborted) return;
    aborted = true;
    req.unpipe(stream);
    stream.destroy();
    fs.unlink(dest, function () {});
    sendJson(res, status, { ok: false, error: message });
  }

  req.on("data", function (chunk) {
    received += chunk.length;
    if (received > MAX_UPLOAD_BYTES) abort(413, "file too large");
  });
  req.on("error", function () { abort(500, "request error"); });
  stream.on("error", function () { abort(500, "write failed"); });

  stream.on("finish", function () {
    if (aborted) return;

    const captionBase = path.basename(rawName, ext)
      .replace(/[\\/:*?"<>|\r\n\t]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || (kind === "photo" ? "照片" : "视频");

    const item = {
      id: id,
      type: kind,
      src: "media/uploads/" + filename,
      caption: captionBase,
      date: new Date().toISOString(),
      size: received,
      uploaded: true
    };

    const purpose = String(req.headers["x-purpose"] || "");
    if (purpose !== "hero") {
      const data = loadUploads();
      data[kind === "photo" ? "photos" : "videos"].push(item);
      saveUploads(data);
    }
    sendJson(res, 200, { ok: true, item: item });
  });

  req.pipe(stream);
}

/* ------------------------------ 删除接口 --------------------------------- */

function handleDeleteMedia(res, url) {
  const id = url.searchParams.get("id") || "";
  if (!id) return sendJson(res, 400, { ok: false, error: "missing id" });

  const data = loadUploads();
  let removed = null;

  ["photos", "videos"].forEach(function (key) {
    data[key] = data[key].filter(function (item) {
      if (item.id !== id) return true;
      removed = item;
      return false;
    });
  });

  if (!removed) return sendJson(res, 404, { ok: false, error: "not found" });

  const relative = String(removed.src || "").replace(/^\/+/, "");
  const filePath = path.resolve(SITE_ROOT, relative);
  if (filePath.indexOf(UPLOAD_ROOT) === 0) {
    fs.unlink(filePath, function () {});
  }
  saveUploads(data);
  sendJson(res, 200, { ok: true });
}

/* ------------------------------ 未来清单 --------------------------------- */

function handlePlansPost(req, res) {
  readBody(req, 64 * 1024, function (error, body) {
    if (error) return sendJson(res, 413, { ok: false, error: "body too large" });

    let payload;
    try {
      payload = JSON.parse(body || "{}");
    } catch (parseError) {
      return sendJson(res, 400, { ok: false, error: "bad json" });
    }

    const items = loadPlans();
    const action = payload.action;

    if (action === "add") {
      const text = String(payload.text || "").trim().slice(0, 80);
      if (!text) return sendJson(res, 400, { ok: false, error: "empty text" });
      items.push({
        id: "p" + Date.now().toString(36) + crypto.randomBytes(3).toString("hex"),
        text: text,
        done: false
      });
    } else if (action === "toggle" || action === "remove") {
      const id = String(payload.id || "");
      const index = items.findIndex(function (item) { return item.id === id; });
      if (index < 0) return sendJson(res, 404, { ok: false, error: "not found" });
      if (action === "toggle") items[index].done = !items[index].done;
      else items.splice(index, 1);
    } else {
      return sendJson(res, 400, { ok: false, error: "unknown action" });
    }

    writeJson(PLANS_JSON, items);
    sendJson(res, 200, { ok: true, items: items });
  });
}

/* ------------------------------- 我们的故事 ------------------------------ */

function storyItems() {
  return loadStories().slice().sort(function (a, b) {
    return String(a.date || "").localeCompare(String(b.date || ""));
  });
}

function handleStoriesPost(req, res) {
  readBody(req, 64 * 1024, function (error, body) {
    if (error) return sendJson(res, 413, { ok: false, error: "body too large" });

    let payload;
    try {
      payload = JSON.parse(body || "{}");
    } catch (parseError) {
      return sendJson(res, 400, { ok: false, error: "bad json" });
    }

    const items = loadStories();
    const action = payload.action;

    if (action === "add") {
      const date = String(payload.date || "").trim();
      const title = String(payload.title || "").trim().slice(0, 24);
      const text = String(payload.text || "").trim().slice(0, 140);
      if (!isValidDate(date) || !title) {
        return sendJson(res, 400, { ok: false, error: "invalid story" });
      }
      items.push({
        id: "s" + Date.now().toString(36) + crypto.randomBytes(3).toString("hex"),
        date: date,
        title: title,
        text: text
      });
    } else if (action === "remove") {
      const id = String(payload.id || "");
      const index = items.findIndex(function (item) { return item.id === id; });
      if (index < 0) return sendJson(res, 404, { ok: false, error: "not found" });
      items.splice(index, 1);
    } else {
      return sendJson(res, 400, { ok: false, error: "unknown action" });
    }

    saveStories(items);
    sendJson(res, 200, { ok: true, items: storyItems() });
  });
}

/* ------------------------------ 首页照片设置 ----------------------------- */

function handleSettingsPost(req, res) {
  readBody(req, 16 * 1024, function (error, body) {
    if (error) return sendJson(res, 413, { ok: false, error: "body too large" });

    let payload;
    try {
      payload = JSON.parse(body || "{}");
    } catch (parseError) {
      return sendJson(res, 400, { ok: false, error: "bad json" });
    }

    const settings = loadSettings();

    if (typeof payload.heroPhoto === "string") {
      const next = payload.heroPhoto.trim();
      if (next && !/^media\/uploads\/[A-Za-z0-9._-]+$/.test(next)) {
        return sendJson(res, 400, { ok: false, error: "bad path" });
      }
      if (next) {
        const filePath = path.resolve(SITE_ROOT, next);
        if (filePath.indexOf(UPLOAD_ROOT) !== 0 || !fs.existsSync(filePath)) {
          return sendJson(res, 400, { ok: false, error: "file not found" });
        }
      }
      const previous = settings.heroPhoto || "";
      settings.heroPhoto = next;

      if (previous && previous !== next) {
        const oldPath = path.resolve(SITE_ROOT, previous);
        if (oldPath.indexOf(UPLOAD_ROOT) === 0 && fs.existsSync(oldPath)) {
          const media = loadUploads();
          const referenced = media.photos.concat(media.videos).some(function (item) {
            return item.src === previous;
          });
          if (!referenced) fs.unlink(oldPath, function () {});
        }
      }
    }

    saveSettings(settings);
    sendJson(res, 200, { ok: true, settings: settings });
  });
}

/* ------------------------------- 媒体排序 -------------------------------- */

function handleMediaOrder(req, res) {
  readBody(req, 64 * 1024, function (error, body) {
    if (error) return sendJson(res, 413, { ok: false, error: "body too large" });

    let payload;
    try {
      payload = JSON.parse(body || "{}");
    } catch (parseError) {
      return sendJson(res, 400, { ok: false, error: "bad json" });
    }

    const key = payload.kind === "video" ? "videos" : "photos";
    const ids = Array.isArray(payload.ids) ? payload.ids.map(String) : null;
    if (!ids) return sendJson(res, 400, { ok: false, error: "missing ids" });

    const data = loadUploads();
    const remaining = new Map();
    data[key].forEach(function (item) { remaining.set(item.id, item); });

    const ordered = [];
    ids.forEach(function (id) {
      const item = remaining.get(id);
      if (!item) return;
      ordered.push(item);
      remaining.delete(id);
    });
    remaining.forEach(function (item) { ordered.push(item); });

    data[key] = ordered;
    saveUploads(data);
    sendJson(res, 200, { ok: true, photos: data.photos, videos: data.videos });
  });
}

/* -------------------------------- 我们的日常 ------------------------------ */

function checkinRecord(record) {
  if (!record) return null;
  return { mood: record.mood || "", time: record.time || "" };
}

function checkinDay(date) {
  const all = loadCheckins();
  const record = all[date] || {};
  return { date: date, host: checkinRecord(record.host), partner: checkinRecord(record.partner) };
}

function checkinMonth(month) {
  const all = loadCheckins();
  const days = [];
  Object.keys(all).forEach(function (date) {
    if (String(date).indexOf(month + "-") !== 0) return;
    const record = all[date] || {};
    days.push({ date: date, host: checkinRecord(record.host), partner: checkinRecord(record.partner) });
  });
  days.sort(function (a, b) { return a.date.localeCompare(b.date); });
  return { ok: true, month: month, days: days };
}

function handleCheckinGet(res, url) {
  const date = url.searchParams.get("date");
  if (date) {
    if (!isValidDate(date)) return sendJson(res, 400, { ok: false, error: "bad date" });
    return sendJson(res, 200, { ok: true, day: checkinDay(date) });
  }
  const month = url.searchParams.get("month") || localDateString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return sendJson(res, 400, { ok: false, error: "bad month" });
  sendJson(res, 200, checkinMonth(month));
}

function handleCheckinPost(req, res) {
  readBody(req, 16 * 1024, function (error, body) {
    if (error) return sendJson(res, 413, { ok: false, error: "body too large" });

    let payload;
    try {
      payload = JSON.parse(body || "{}");
    } catch (parseError) {
      return sendJson(res, 400, { ok: false, error: "bad json" });
    }

    const date = String(payload.date || "").trim();
    const who = payload.who;
    const mood = String(payload.mood || "").trim().slice(0, 40);

    if (!isValidDate(date) || (who !== "host" && who !== "partner")) {
      return sendJson(res, 400, { ok: false, error: "bad request" });
    }

    const all = loadCheckins();
    const record = all[date] || {};
    record[who] = { mood: mood, time: new Date().toISOString() };
    all[date] = record;
    saveCheckins(all);
    sendJson(res, 200, { ok: true, day: checkinDay(date) });
  });
}

/* ------------------------------ 天气系统 -------------------------------- */

const ISLAND_WEATHER_MS = 3 * 60 * 1000;
const ISLAND_WEATHERS = {
  sunny: { name: "晴朗", tag: "心情好，走得快", speed: 1.15, catchRate: 1.1, rareRate: 1.25, petBonus: 1, frozen: false, noSeaFish: false },
  cloudy: { name: "多云", tag: "普普通通", speed: 1.0, catchRate: 1.0, rareRate: 1.0, petBonus: 0, frozen: false, noSeaFish: false },
  rain: { name: "下雨", tag: "鱼儿活跃", speed: 0.95, catchRate: 1.35, rareRate: 1.05, petBonus: -1, frozen: false, noSeaFish: false },
  storm: { name: "暴雨", tag: "不能出海，不能钓鱼捕猎", speed: 0.85, catchRate: 1.6, rareRate: 0.8, petBonus: -2, frozen: false, noSeaFish: true },
  snow: { name: "下雪", tag: "海面结冰，可以直接走", speed: 0.95, catchRate: 0.8, rareRate: 0.9, petBonus: 1, frozen: true, noSeaFish: false },
  hot: { name: "炎热", tag: "走得慢，小狗懒洋洋", speed: 0.78, catchRate: 0.75, rareRate: 0.9, petBonus: -1, frozen: false, noSeaFish: false }
};
const ISLAND_WEATHER_TYPES = Object.keys(ISLAND_WEATHERS);
let islandWeather = { type: "sunny", since: Date.now() };

function islandPickWeather() {
  let next = ISLAND_WEATHER_TYPES[Math.floor(Math.random() * ISLAND_WEATHER_TYPES.length)];
  if (next === islandWeather.type && ISLAND_WEATHER_TYPES.length > 1) {
    next = ISLAND_WEATHER_TYPES[(ISLAND_WEATHER_TYPES.indexOf(next) + 1) % ISLAND_WEATHER_TYPES.length];
  }
  return next;
}

function islandWeatherPayload() {
  const weather = ISLAND_WEATHERS[islandWeather.type] || ISLAND_WEATHERS.sunny;
  return {
    type: islandWeather.type,
    name: weather.name,
    tag: weather.tag,
    speed: weather.speed,
    catchRate: weather.catchRate,
    rareRate: weather.rareRate,
    petBonus: weather.petBonus,
    frozen: !!weather.frozen,
    noSeaFish: !!weather.noSeaFish,
    since: islandWeather.since,
    nextAt: islandWeather.since + ISLAND_WEATHER_MS
  };
}

function islandSetWeather(type, announce) {
  if (!ISLAND_WEATHERS[type]) return false;
  if (islandWeather.type === type) return true;
  islandWeather = { type: type, since: Date.now() };
  if (announce) {
    islandChatPush("system", "", "天气变了：" + ISLAND_WEATHERS[type].name);
  }
  return true;
}

function islandCycleWeather() {
  islandSetWeather(islandPickWeather(), true);
}

setInterval(islandCycleWeather, ISLAND_WEATHER_MS);

/* ---------------------------- 岛上实时状态 ------------------------------- */

const ISLAND_STALE_MS = 30000;
const ISLAND_EVENT_KEEP_MS = 60000;
const ISLAND_ACTIONS = { wave: true, heart: true, flower: true, hug: true };
const islandPresence = new Map();
const islandEvents = [];
const islandRate = new Map();
let islandEventSeq = 1;

let islandMembers = {};
let islandMembersTimer = null;

function islandLoadMembers() {
  try {
    const data = JSON.parse(fs.readFileSync(ISLAND_MEMBERS_JSON, "utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) islandMembers = data;
  } catch (error) {}
}

function islandSaveMembersSoon() {
  if (islandMembersTimer) return;
  islandMembersTimer = setTimeout(function () {
    islandMembersTimer = null;
    try {
      fs.writeFileSync(ISLAND_MEMBERS_JSON, JSON.stringify(islandMembers, null, 2));
    } catch (error) {}
  }, 3000);
}

function islandRemember(entry) {
  const old = islandMembers[entry.id];
  islandMembers[entry.id] = {
    id: entry.id,
    name: entry.name,
    gender: entry.gender,
    lookId: entry.lookId,
    skin: entry.skin || "",
    lastSeen: Date.now()
  };
  if (!old || old.name !== entry.name || old.lookId !== entry.lookId || old.skin !== (entry.skin || "") || Date.now() - old.lastSeen > 30000) {
    islandSaveMembersSoon();
  }
}

function islandPrune() {
  const now = Date.now();
  islandPresence.forEach(function (entry, session) {
    if (now - entry.seen > ISLAND_STALE_MS) islandPresence.delete(session);
  });
  while (islandEvents.length && now - islandEvents[0].at > ISLAND_EVENT_KEEP_MS) islandEvents.shift();
}

function islandSafeId(value) {
  const text = String(value || "").trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(text) ? text : "";
}

function islandSafeName(value) {
  return String(value || "").replace(/[<>&\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 12);
}

function islandNumber(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(5000, n));
}

function islandPresencePayload(entry) {
  return {
    session: entry.session,
    id: entry.id,
    name: entry.name,
    gender: entry.gender,
    lookId: entry.lookId,
    x: Math.round(entry.x),
    y: Math.round(entry.y),
    facing: entry.facing < 0 ? -1 : 1,
    walking: entry.walking ? 1 : 0,
    sailing: entry.sailing ? 1 : 0,
    sleeping: entry.sleeping ? 1 : 0,
    skin: entry.skin || ""
  };
}

let islandSleepSkipLock = false;
let islandSleepWakeAt = 0;

function islandMaybeSkipWeatherBySleep() {
  const now = Date.now();
  let active = 0;
  let allAsleep = true;
  islandPresence.forEach(function (entry) {
    if (now - entry.seen > ISLAND_STALE_MS) return;
    active++;
    if (!entry.sleeping || entry.sailing) allAsleep = false;
  });
  if (active > 0 && allAsleep) {
    if (islandSleepSkipLock) return false;
    islandSleepSkipLock = true;
    islandSleepWakeAt = Date.now();
    const next = islandPickWeather();
    islandSetWeather(next, true);
    islandChatPush("system", "", "大家都睡着了，一起跳到了：" + ISLAND_WEATHERS[next].name);
    return true;
  }
  islandSleepSkipLock = false;
  return false;
}

function handleIslandSync(req, res) {
  readBody(req, 8 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const session = islandSafeId(body.session);
    const id = islandSafeId(body.id);
    const name = islandSafeName(body.name);
    const lookId = islandSafeId(body.lookId);
    const gender = body.gender === "girl" ? "girl" : "boy";
    if (!session || !id || !name || !lookId) return sendJson(res, 400, { ok: false, error: "bad character" });

    islandPrune();
    const now = Date.now();
    const previous = islandPresence.get(session);
    islandPresence.set(session, {
      session: session,
      id: id,
      name: name,
      gender: gender,
      lookId: lookId,
      skin: typeof body.skin === "string" ? body.skin.slice(0, 512) : "",
      x: islandNumber(body.x, 0),
      y: islandNumber(body.y, 0),
      facing: Number(body.facing) < 0 ? -1 : 1,
      walking: !!body.walking,
      sailing: !!body.sailing,
      sleeping: !!body.sleeping,
      seen: now
    });
    const wasMember = !!islandMembers[id];
    islandRemember(islandPresence.get(session));
    if (!previous) {
      islandChatPush("system", "", name + (wasMember ? " 上岛了" : " 上岛了，先去祝福墙写句祝福吧（写完能领贝壳币）"));
    } else if (!!previous.sleeping !== !!body.sleeping) {
      islandChatPush("system", "", name + (body.sleeping ? " 去梦乡小屋睡着了" : " 睡醒了"));
    } else if (!!previous.sailing !== !!body.sailing) {
      islandChatPush("system", "", name + (body.sailing ? " 出海了" : " 回到岛上了"));
    }

    const sleepSkip = islandMaybeSkipWeatherBySleep();

    let since = Number(body.since);
    if (!Number.isFinite(since) || since < 0) since = 0;

    const characters = [];
    islandPresence.forEach(function (entry, key) {
      if (key !== session) characters.push(islandPresencePayload(entry));
    });
    const requests = islandIncomingRequests(id);
    const notifications = islandNotificationCount(id);
    const events = islandEvents.filter(function (event) {
      return event.id > since && (event.toSession === session || event.fromSession === session);
    });
    let chatSince = Number(body.chatSince);
    if (!Number.isFinite(chatSince) || chatSince < 0) chatSince = 0;
    const chat = islandChatLog.filter(function (message) { return message.id > chatSince; });
    return sendJson(res, 200, {
      ok: true,
      now: now,
      characters: characters,
      events: events,
      chat: chat,
      chatCursor: islandChatSeq - 1,
      weather: islandWeatherPayload(),
      sleepSkip: sleepSkip,
      sleepWakeAt: islandSleepWakeAt,
      requests: requests,
      notifications: notifications,
      cursor: islandEventSeq - 1
    });
  });
}

function handleIslandInteract(req, res) {
  readBody(req, 4 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const session = islandSafeId(body.session);
    const toSession = islandSafeId(body.toSession);
    const action = String(body.action || "");
    if (!session || !toSession || !ISLAND_ACTIONS[action]) return sendJson(res, 400, { ok: false, error: "bad request" });
    if (session === toSession) return sendJson(res, 400, { ok: false, error: "self" });

    islandPrune();
    const from = islandPresence.get(session);
    const target = islandPresence.get(toSession);
    if (!from || !target) return sendJson(res, 404, { ok: false, error: "offline" });
    if (!islandPair(from.id, target.id).friends) return sendJson(res, 403, { ok: false, error: "not_friends" });

    const now = Date.now();
    const last = islandRate.get(session) || 0;
    if (now - last < 700) return sendJson(res, 429, { ok: false, error: "slow down" });
    islandRate.set(session, now);

    const event = {
      id: islandEventSeq++,
      action: action,
      fromSession: session,
      fromName: from.name,
      toSession: toSession,
      toName: target.name,
      duration: 2800,
      at: now
    };
    islandEvents.push(event);
    islandFavorAdd(from.id, target.id, 1);
    return sendJson(res, 200, { ok: true, event: event });
  });
}

function islandMemberList() {
  islandPrune();
  const byId = {};
  islandPresence.forEach(function (entry) {
    if (!byId[entry.id]) byId[entry.id] = { status: entry.sailing ? "sailing" : "island", seen: entry.seen };
  });
  const list = [];
  Object.keys(islandMembers).forEach(function (id) {
    const member = islandMembers[id];
    if (!member || !member.name) return;
    const online = byId[id];
    list.push({
      id: member.id,
      name: member.name,
      gender: member.gender,
      lookId: member.lookId,
      skin: member.skin || "",
      status: online ? online.status : "offline",
      lastSeen: member.lastSeen
    });
  });
  islandPresence.forEach(function (entry) {
    if (islandMembers[entry.id]) return;
    list.push({
      id: entry.id,
      name: entry.name,
      gender: entry.gender,
      lookId: entry.lookId,
      status: entry.sailing ? "sailing" : "island",
      lastSeen: Date.now()
    });
  });
  list.sort(function (a, b) {
    const order = { island: 0, sailing: 0, offline: 1 };
    const diff = (order[a.status] || 0) - (order[b.status] || 0);
    if (diff !== 0) return diff;
    return (b.lastSeen || 0) - (a.lastSeen || 0);
  });
  return list.slice(0, 60);
}

function handleIslandMembers(res) {
  return sendJson(res, 200, { ok: true, members: islandMemberList() });
}

function handleIslandLeave(req, res) {
  readBody(req, 1024, function (error, raw) {
    if (!error) {
      try {
        const body = JSON.parse(raw || "{}");
        const session = islandSafeId(body.session);
        if (session) {
          const leaving = islandPresence.get(session);
          islandPresence.delete(session);
          islandRate.delete(session);
          if (leaving) islandChatPush("system", "", leaving.name + " 下岛了");
        }
      } catch (e) {}
    }
    return sendJson(res, 200, { ok: true });
  });
}

/* ---------------------------- 宠物好感度 / 储物袋 ------------------------- */

const ISLAND_ITEMS = {
  fish_small: { name: "小鱼", food: 6, color: "#9EC6D8" },
  fish_big: { name: "大鱼", food: 9, color: "#7FA8BC" },
  kelp: { name: "海带", food: 4, color: "#6E8F5E" },
  crab: { name: "螃蟹", food: 7, color: "#D08A6A" },
  starfish: { name: "海星", food: 0, color: "#E8A0B0" },
  pearl: { name: "珍珠", food: 0, color: "#F2EDE4" },
  bottle: { name: "旧瓶子", food: 0, color: "#A8C3D8" },
  dogfood: { name: "狗粮", food: 8, color: "#B98A63" },
  bouquet: { name: "花束", food: 0, color: "#E8A0B0" },
  crucian: { name: "鲫鱼", food: 5, color: "#B9D3C2" },
  koi: { name: "锦鲤", food: 0, color: "#F2A7A0" },
  shrimp: { name: "河虾", food: 5, color: "#E8B48A" },
  lotus: { name: "莲蓬", food: 0, color: "#A8C98A" },
  mussel: { name: "湖蚌", food: 3, color: "#9EC6D8" },
  oldboot: { name: "旧靴子", food: 0, color: "#8A7B6D" }
};

const ISLAND_SHOP = {
  fish_small: { buy: 10, sell: 4 },
  fish_big: { buy: 18, sell: 8 },
  kelp: { buy: 6, sell: 2 },
  crab: { buy: 14, sell: 6 },
  starfish: { buy: 24, sell: 10 },
  pearl: { buy: 45, sell: 22 },
  bottle: { buy: 0, sell: 1 },
  dogfood: { buy: 12, sell: 3 },
  bouquet: { buy: 30, sell: 10 },
  crucian: { buy: 10, sell: 4 },
  koi: { buy: 45, sell: 20 },
  shrimp: { buy: 8, sell: 3 },
  lotus: { buy: 15, sell: 6 },
  mussel: { buy: 16, sell: 6 },
  oldboot: { buy: 0, sell: 1 }
};

const ISLAND_GIFT_COINS = 5;

const ISLAND_PET_IDS = ["doudou", "meimei", "huahua"];
const ISLAND_PET_NAMES = { doudou: "豆豆", meimei: "妹妹", huahua: "花花" };
const ISLAND_PET_LINES = {
  doudou: {
    pet: [
      "豆豆扑过来，把头塞进你手心里。",
      "豆豆绕着你蹦了两圈，尾巴快摇成风车了。",
      "豆豆一屁股坐在你脚边，仰着头等你摸。",
      "豆豆把爪子搭在你膝盖上，眼睛亮亮的。",
      "豆豆蹭了蹭你的手心，赖着不肯走。"
    ],
    feed: [
      "豆豆三两下就吃完了，还舔了舔碗。",
      "豆豆边吃边摇尾巴，碗都快被它拱翻了。",
      "豆豆吃完还眼巴巴看着你，像没吃够。",
      "豆豆把最后一粒也舔干净，抬头冲你笑。"
    ],
    play: [
      "豆豆追着自己的尾巴转了三圈。",
      "豆豆叼来一根小树枝，放在你脚边要你扔。",
      "豆豆在草地上打了个滚，又蹦起来蹭你。",
      "豆豆假装咬你的鞋，其实一点力气都没用。"
    ]
  },
  meimei: {
    pet: [
      "妹妹安静地让你摸头，眼睛眯了起来。",
      "妹妹把头轻轻靠在你手心里，慢慢摇了摇尾巴。",
      "妹妹看了你一会儿，往前挪了半步，让你摸得更顺手。",
      "妹妹很乖地坐着，耳朵随着你的手动了动。"
    ],
    feed: [
      "妹妹慢慢吃完，轻轻舔了舔你的手。",
      "妹妹吃得很斯文，吃完还抬头看了看你。",
      "妹妹把碗里的吃得干干净净，才趴下来。"
    ],
    play: [
      "妹妹看了你一眼，没动，但尾巴摇了一下。",
      "妹妹慢吞吞地翻了个身，把肚皮朝向你。",
      "妹妹陪着你坐了一会儿，头一点一点快睡着了。"
    ]
  },
  huahua: {
    pet: [
      "花花扭来扭去，勉强让你摸了一下。",
      "花花用头顶开你的手，又绕回来闻了闻。",
      "花花安静不到两秒，就跑去追蝴蝶了。",
      "花花突然翻过身，把肚皮露给你，又立刻翻身跑掉。"
    ],
    petBad: [
      "花花不太想被摸，扭头躲开了。",
      "花花假装咬了你一口，扭头就跑。",
      "花花翻了个白眼，甩着尾巴走开了。"
    ],
    feed: [
      "花花叼起吃的就跑，绕了一圈又回来了。",
      "花花吃得满脸都是，还来蹭你的裤腿。",
      "花花一边吃一边东张西望，像怕被谁抢走。",
      "花花吃完舔了舔嘴，又盯上了你的口袋。"
    ],
    play: [
      "花花叼着你的鞋带就跑了，根本不听话。",
      "花花追着自己的影子横冲直撞，撞到了树上。",
      "花花突然加速冲出去，又假装没事地跑回来。",
      "花花抢走了树枝，围着你转圈挑衅。"
    ],
    playBad: [
      "花花不领情，扭头跑了。",
      "花花把树枝抢走，躲到树后不理你。",
      "花花玩到一半突然没兴趣，自己走了。"
    ]
  }
};

const ISLAND_PET_COOLDOWN = { pet: 8000, play: 8000, feed: 1800 };

// 更多随机语录（在基础语录上继续加）
ISLAND_PET_LINES.doudou.pet.push(
  "豆豆激动得原地转圈，差点把自己绊倒。",
  "豆豆把脑袋往你手心里拱，尾巴摇得像小马达。",
  "豆豆趴下来，把肚皮翻给你，眼睛一直看着你。",
  "豆豆用鼻尖碰了碰你的手，又轻轻舔了一下。"
);
ISLAND_PET_LINES.doudou.feed.push(
  "豆豆吃得太急噎了一下，又马上埋头继续。",
  "豆豆吃完在地上打了个滚，把碗都踢歪了。"
);
ISLAND_PET_LINES.doudou.play.push(
  "豆豆把球拱到你脚边，退后两步等你扔。",
  "豆豆在草地上疯跑一圈，回来时嘴里还叼着草。",
  "豆豆假装自己是小马，绕着你哒哒哒跑。"
);
ISLAND_PET_LINES.meimei.pet.push(
  "妹妹把下巴搭在你的鞋上，慢慢闭上眼睛。",
  "妹妹轻轻叹了口气，往你手边又靠了靠。",
  "妹妹的尾巴在地面上扫了两下，算是回应。",
  "妹妹很配合地抬起头，让你摸到耳朵后面。"
);
ISLAND_PET_LINES.meimei.feed.push(
  "妹妹慢慢吃完，把碗推到一边，趴下晒太阳。",
  "妹妹吃完舔了舔鼻子，安静地看着你。"
);
ISLAND_PET_LINES.meimei.play.push(
  "妹妹陪你坐了一会儿，把头靠在你腿上。",
  "妹妹慢慢地跟着你走了一小段，又坐下了。",
  "妹妹看你拿着树枝，还是给面子地闻了闻。"
);
ISLAND_PET_LINES.huahua.pet.push(
  "花花在你手底下扭成一条，像一条不情愿的毛巾。",
  "花花突然舔了你一下，又装作什么都没发生。",
  "花花把屁股对着你，过两秒又自己转回来。"
);
ISLAND_PET_LINES.huahua.petBad.push(
  "花花打了个喷嚏，甩甩头走了。",
  "花花假装没看见你，跑去闻别的东西。"
);
ISLAND_PET_LINES.huahua.feed.push(
  "花花护着碗吃，谁也不许靠近。",
  "花花吃一半突然抬头看你，像在确认你不会抢。"
);
ISLAND_PET_LINES.huahua.play.push(
  "花花把树枝抢走，绕着树跑了一圈又一圈。",
  "花花突然开始原地转圈，把自己转得东倒西歪。",
  "花花蹦起来想咬你的袖子，没够着又开始蹦。"
);
ISLAND_PET_LINES.huahua.playBad.push(
  "花花玩到一半突然趴下，怎么叫都不动了。",
  "花花把头扭到一边，假装听不懂你说话。"
);

function islandPickLine(petId, action, bad) {
  const set = ISLAND_PET_LINES[petId] || {};
  let lines = set[action] || [];
  if (bad && set[action + "Bad"]) lines = set[action + "Bad"];
  if (!lines.length) return "汪。";
  return lines[Math.floor(Math.random() * lines.length)];
}

let islandPlayers = {};
let islandPlayersTimer = null;

function islandLoadPlayers() {
  try {
    const data = JSON.parse(fs.readFileSync(ISLAND_PLAYERS_JSON, "utf8"));
    if (data && typeof data === "object" && !Array.isArray(data)) islandPlayers = data;
  } catch (error) {}
}

function islandSavePlayersSoon() {
  if (islandPlayersTimer) return;
  islandPlayersTimer = setTimeout(function () {
    islandPlayersTimer = null;
    try {
      fs.writeFileSync(ISLAND_PLAYERS_JSON, JSON.stringify(islandPlayers, null, 2));
    } catch (error) {}
  }, 2000);
}

function islandPlayer(characterId) {
  let player = islandPlayers[characterId];
  if (!player || typeof player !== "object") {
    player = { pets: {}, bag: {}, last: {}, coins: 20 };
    ISLAND_PET_IDS.forEach(function (id) {
      player.pets[id] = { affection: 20 };
    });
    islandPlayers[characterId] = player;
  }
  ISLAND_PET_IDS.forEach(function (id) {
    if (!player.pets[id]) player.pets[id] = { affection: 20 };
    player.pets[id].affection = Math.max(0, Math.min(100, Number(player.pets[id].affection) || 0));
  });
  if (!player.bag || typeof player.bag !== "object") player.bag = {};
  if (!Number.isFinite(Number(player.coins))) player.coins = 20;
  player.coins = Math.max(0, Math.floor(Number(player.coins)));
  if (!player.last || typeof player.last !== "object") player.last = {};
  return player;
}

function islandBagList(player) {
  return Object.keys(player.bag)
    .filter(function (id) { return ISLAND_ITEMS[id] && player.bag[id] > 0; })
    .map(function (id) {
      const item = ISLAND_ITEMS[id];
      return { id: id, name: item.name, count: player.bag[id], food: item.food, color: item.color };
    })
    .sort(function (a, b) { return (b.food || 0) - (a.food || 0) || a.name.localeCompare(b.name); });
}

function islandPlayerPayload(characterId) {
  const player = islandPlayer(characterId);
  return { character: characterId, pets: player.pets, bag: islandBagList(player), coins: player.coins };
}

function islandPickFood(player) {
  let chosen = null;
  Object.keys(player.bag).forEach(function (id) {
    const item = ISLAND_ITEMS[id];
    if (!item || !item.food || player.bag[id] <= 0) return;
    if (!chosen || item.food < chosen.food) chosen = { id: id, food: item.food, name: item.name };
  });
  return chosen;
}

function islandFeedBonus(petId, food) {
  if (petId === "doudou") return food + 1;
  if (petId === "huahua") return food + 2;
  return food;
}

function handleIslandPlayer(res, url) {
  const character = islandSafeId(url.searchParams.get("character"));
  if (!character) return sendJson(res, 400, { ok: false, error: "bad character" });
  const player = islandPlayer(character);
  islandSavePlayersSoon();
  return sendJson(res, 200, { ok: true, player: islandPlayerPayload(character) });
}

function handleIslandPet(req, res) {
  readBody(req, 4 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const petId = String(body.pet || "");
    const action = String(body.action || "");
    if (!character || ISLAND_PET_IDS.indexOf(petId) === -1 || ["pet", "feed", "play"].indexOf(action) === -1) {
      return sendJson(res, 400, { ok: false, error: "bad request" });
    }
    const player = islandPlayer(character);
    const pet = player.pets[petId];
    const cooldownKey = "pet:" + petId + ":" + action;
    const now = Date.now();
    const lastAt = Number(player.last[cooldownKey] || 0);
    const cooldown = ISLAND_PET_COOLDOWN[action] || 0;
    if (cooldown && now - lastAt < cooldown) {
      return sendJson(res, 429, { ok: false, error: "cooldown", wait: cooldown - (now - lastAt) });
    }
    let delta = 0;
    let message = "";
    const weatherBonus = Number((ISLAND_WEATHERS[islandWeather.type] || ISLAND_WEATHERS.sunny).petBonus) || 0;

    if (action === "feed") {
      const food = islandPickFood(player);
      if (!food) return sendJson(res, 400, { ok: false, error: "no_food" });
      player.bag[food.id] = player.bag[food.id] - 1;
      if (player.bag[food.id] <= 0) delete player.bag[food.id];
      delta = islandFeedBonus(petId, food.food);
      message = "喂了一份" + food.name + "。" + islandPickLine(petId, "feed", false);
    } else if (action === "pet") {
      delta = petId === "doudou" ? 5 : (petId === "meimei" ? 4 : 3);
      let bad = false;
      if (petId === "huahua" && Math.random() < 0.25) { delta = -2; bad = true; }
      message = islandPickLine(petId, "pet", bad);
    } else {
      if (petId === "huahua") {
        if (Math.random() < 0.4) { delta = -3; message = islandPickLine("huahua", "play", true); }
        else { delta = 4; message = islandPickLine("huahua", "play", false); }
      } else if (petId === "doudou") {
        delta = 3;
        message = islandPickLine("doudou", "play", false);
      } else {
        delta = 2;
        message = islandPickLine("meimei", "play", false);
      }
    }

    if (delta !== 0) delta += weatherBonus;
    player.last[cooldownKey] = now;
    pet.affection = Math.max(0, Math.min(100, pet.affection + delta));
    if (action === "feed") {
      islandChatPush("system", "", islandNameOf(character) + " 喂了 " + (ISLAND_PET_NAMES[petId] || "小狗") + " 一份吃的");
    }
    islandSavePlayersSoon();
    return sendJson(res, 200, {
      ok: true,
      pet: petId,
      affection: pet.affection,
      delta: delta,
      weatherBonus: weatherBonus,
      message: message,
      player: islandPlayerPayload(character)
    });
  });
}

const ISLAND_LOOT = {
  fish: [
    { id: "fish_small", weight: 34 },
    { id: "fish_big", weight: 13 },
    { id: "kelp", weight: 12 },
    { id: "crab", weight: 8 },
    { id: "bottle", weight: 9 },
    { id: "nothing", weight: 24 }
  ],
  net: [
    { id: "crab", weight: 22 },
    { id: "fish_small", weight: 12 },
    { id: "starfish", weight: 15 },
    { id: "kelp", weight: 8 },
    { id: "pearl", weight: 6 },
    { id: "bottle", weight: 8 },
    { id: "nothing", weight: 29 }
  ],
  pond: [
    { id: "crucian", weight: 28 },
    { id: "shrimp", weight: 16 },
    { id: "mussel", weight: 14 },
    { id: "lotus", weight: 12 },
    { id: "oldboot", weight: 8 },
    { id: "koi", weight: 6 },
    { id: "nothing", weight: 16 }
  ]
};

const ISLAND_GATHER_COOLDOWN = { fish: 6500, net: 13000, pond: 18000 };

function islandLootSegments(kind, weatherType) {
  const weather = ISLAND_WEATHERS[weatherType || islandWeather.type] || ISLAND_WEATHERS.sunny;
  return (ISLAND_LOOT[kind] || ISLAND_LOOT.fish).map(function (row) {
    if (row.id === "nothing") return { id: "nothing", name: "空手", color: "#9A8C7E", weight: row.weight };
    const item = ISLAND_ITEMS[row.id];
    let weight = row.weight * weather.catchRate;
    if (row.id === "pearl" || row.id === "koi" || row.id === "starfish") weight *= weather.rareRate;
    return { id: row.id, name: item ? item.name : row.id, color: item ? item.color : "#E8C6C9", weight: Math.max(1, Math.round(weight * 10) / 10) };
  });
}

function islandPickLoot(kind) {
  const table = ISLAND_LOOT[kind] || ISLAND_LOOT.fish;
  let total = 0;
  table.forEach(function (row) { total += row.weight; });
  let roll = Math.random() * total;
  for (let i = 0; i < table.length; i++) {
    roll -= table[i].weight;
    if (roll <= 0) return table[i].id;
  }
  return table[table.length - 1].id;
}

function handleIslandGather(req, res) {
  readBody(req, 2 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const action = String(body.action || "");
    if (!character || ["fish", "net", "pond"].indexOf(action) === -1) return sendJson(res, 400, { ok: false, error: "bad request" });
    if ((ISLAND_WEATHERS[islandWeather.type] || {}).noSeaFish) {
      return sendJson(res, 403, { ok: false, error: "storm", weather: islandWeatherPayload() });
    }
    const player = islandPlayer(character);
    const now = Date.now();
    const cooldown = ISLAND_GATHER_COOLDOWN[action] || 6000;
    const last = Number(player.last[action] || 0);
    if (now - last < cooldown) {
      return sendJson(res, 429, { ok: false, error: "cooldown", wait: cooldown - (now - last) });
    }
    player.last[action] = now;
    const itemId = islandPickLoot(action);
    let item = null;
    if (itemId !== "nothing") {
      player.bag[itemId] = (player.bag[itemId] || 0) + 1;
      item = { id: itemId, name: ISLAND_ITEMS[itemId].name, count: player.bag[itemId], food: ISLAND_ITEMS[itemId].food };
      islandChatPush("system", "", islandNameOf(character) + (action === "fish" ? " 钓到了 " : action === "net" ? " 捕到了 " : " 在湖里钓到了 ") + item.name);
    } else {
      islandChatPush("system", "", islandNameOf(character) + (action === "fish" ? " 这次什么都没钓到" : action === "net" ? " 这次什么都没捕到" : " 这次湖里什么都没钓到"));
    }
    islandSavePlayersSoon();
    return sendJson(res, 200, {
      ok: true,
      action: action,
      item: item,
      segments: islandLootSegments(action, islandWeather.type),
      cooldownMs: cooldown,
      player: islandPlayerPayload(character)
    });
  });
}

function islandShopBuyList() {
  return Object.keys(ISLAND_SHOP).filter(function (id) {
    return ISLAND_SHOP[id].buy > 0 && ISLAND_ITEMS[id];
  }).map(function (id) {
    const item = ISLAND_ITEMS[id];
    return { id: id, name: item.name, price: ISLAND_SHOP[id].buy, color: item.color, food: item.food };
  });
}

function handleIslandShopGet(res, url) {
  const character = islandSafeId(url.searchParams.get("character"));
  if (!character) return sendJson(res, 400, { ok: false, error: "bad character" });
  const player = islandPlayer(character);
  islandSavePlayersSoon();
  const sell = islandBagList(player).filter(function (item) {
    return ISLAND_SHOP[item.id] && ISLAND_SHOP[item.id].sell > 0;
  }).map(function (item) {
    return { id: item.id, name: item.name, count: item.count, price: ISLAND_SHOP[item.id].sell, color: item.color, food: item.food };
  });
  return sendJson(res, 200, {
    ok: true,
    coins: player.coins,
    buy: islandShopBuyList(),
    sell: sell
  });
}

function handleIslandShopPost(req, res) {
  readBody(req, 4 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const itemId = String(body.item || "");
    const action = String(body.action || "");
    if (!character || !ISLAND_ITEMS[itemId] || (action !== "buy" && action !== "sell")) {
      return sendJson(res, 400, { ok: false, error: "bad request" });
    }
    const shop = ISLAND_SHOP[itemId] || { buy: 0, sell: 0 };
    const player = islandPlayer(character);
    if (action === "buy") {
      if (!shop.buy) return sendJson(res, 400, { ok: false, error: "not for sale" });
      if (player.coins < shop.buy) return sendJson(res, 400, { ok: false, error: "no_coins" });
      player.coins -= shop.buy;
      player.bag[itemId] = (player.bag[itemId] || 0) + 1;
      islandChatPush("system", "", islandNameOf(character) + " 在商店买了 " + ISLAND_ITEMS[itemId].name);
    } else {
      if (!shop.sell || !(player.bag[itemId] > 0)) return sendJson(res, 400, { ok: false, error: "cannot sell" });
      player.coins += shop.sell;
      player.bag[itemId] -= 1;
      if (player.bag[itemId] <= 0) delete player.bag[itemId];
      islandChatPush("system", "", islandNameOf(character) + " 卖掉了 " + ISLAND_ITEMS[itemId].name);
    }
    islandSavePlayersSoon();
    return sendJson(res, 200, {
      ok: true,
      coins: player.coins,
      message: (action === "buy" ? "买到了 " : "卖掉了 ") + ISLAND_ITEMS[itemId].name,
      player: islandPlayerPayload(character)
    });
  });
}

const ISLAND_COIN_SPOT_COUNT = 6;
const ISLAND_COIN_RESPAWN_MS = 5 * 60 * 1000;

function islandAvailableCoinSpots(player) {
  const now = Date.now();
  const spots = [];
  if (!player.coinSpots || typeof player.coinSpots !== "object") player.coinSpots = {};
  for (let i = 0; i < ISLAND_COIN_SPOT_COUNT; i++) {
    const last = Number(player.coinSpots[i] || 0);
    if (!last || now - last >= ISLAND_COIN_RESPAWN_MS) spots.push(i);
  }
  return spots;
}

function handleIslandCoinsGet(res, url) {
  const character = islandSafeId(url.searchParams.get("character"));
  if (!character) return sendJson(res, 400, { ok: false, error: "bad character" });
  const player = islandPlayer(character);
  return sendJson(res, 200, {
    ok: true,
    spots: islandAvailableCoinSpots(player),
    respawnMs: ISLAND_COIN_RESPAWN_MS
  });
}

function handleIslandCoinsPost(req, res) {
  readBody(req, 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const spot = Number(body.spot);
    if (!character || !Number.isInteger(spot) || spot < 0 || spot >= ISLAND_COIN_SPOT_COUNT) {
      return sendJson(res, 400, { ok: false, error: "bad request" });
    }
    const player = islandPlayer(character);
    if (!player.coinSpots || typeof player.coinSpots !== "object") player.coinSpots = {};
    const now = Date.now();
    const last = Number(player.coinSpots[spot] || 0);
    if (last && now - last < ISLAND_COIN_RESPAWN_MS) {
      return sendJson(res, 429, { ok: false, error: "cooldown", wait: ISLAND_COIN_RESPAWN_MS - (now - last) });
    }
    const amount = 2 + Math.floor(Math.random() * 4);
    player.coinSpots[spot] = now;
    player.coins = Number(player.coins || 0) + amount;
    islandSavePlayersSoon();
    islandChatPush("system", "", islandNameOf(character) + " 在岛上捡到了 " + amount + " 枚贝壳币");
    return sendJson(res, 200, {
      ok: true,
      amount: amount,
      coins: player.coins,
      spots: islandAvailableCoinSpots(player),
      player: islandPlayerPayload(character)
    });
  });
}

/* ------------------------------ 照片 / 视频馆门票 ------------------------- */

const ISLAND_MEDIA_PRICE = 52;
const ISLAND_MEDIA_PLACES = ["studio", "cinema"];

function handleIslandMediaAccess(req, res) {
  readBody(req, 2 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const place = String(body.place || "");
    const mode = String(body.mode || "coins");
    if (!character || ISLAND_MEDIA_PLACES.indexOf(place) === -1) return sendJson(res, 400, { ok: false, error: "bad request" });
    if (!islandMembers[character]) return sendJson(res, 403, { ok: false, error: "join first" });
    if (mode === "code") {
      if (String(body.code || "") !== EDIT_CODE) return sendJson(res, 403, { ok: false, error: "bad_code" });
      return sendJson(res, 200, { ok: true, mode: "code", coins: islandPlayer(character).coins, price: ISLAND_MEDIA_PRICE });
    }
    if (mode !== "coins") return sendJson(res, 400, { ok: false, error: "bad mode" });
    const player = islandPlayer(character);
    if (Number(player.coins || 0) < ISLAND_MEDIA_PRICE) {
      return sendJson(res, 400, { ok: false, error: "no_coins", coins: player.coins, price: ISLAND_MEDIA_PRICE });
    }
    player.coins = Number(player.coins || 0) - ISLAND_MEDIA_PRICE;
    islandSavePlayersSoon();
    islandChatPush("system", "", islandNameOf(character) + " 花 " + ISLAND_MEDIA_PRICE + " 枚贝壳币" + (place === "cinema" ? "进了海边电影院" : "进了回忆照相馆"));
    return sendJson(res, 200, {
      ok: true,
      mode: "coins",
      coins: player.coins,
      price: ISLAND_MEDIA_PRICE,
      player: islandPlayerPayload(character)
    });
  });
}

/* ---------------------------- 世界聊天 / 好友 / 祝福墙 -------------------- */

const ISLAND_CHAT_KEEP = 80;
const islandChatLog = [];
const islandChatRate = new Map();
let islandChatSeq = 1;

function islandChatPush(type, name, text) {
  const message = { id: islandChatSeq++, type: type, name: name || "", text: String(text || "").slice(0, 140), at: Date.now() };
  islandChatLog.push(message);
  while (islandChatLog.length > ISLAND_CHAT_KEEP) islandChatLog.shift();
  return message;
}

function islandNameOf(id) {
  const member = islandMembers[id];
  return member && member.name ? member.name : "岛民";
}

function islandOnlineStatus(id) {
  let status = "offline";
  islandPresence.forEach(function (entry) {
    if (entry.id === id) status = entry.sailing ? "sailing" : "island";
  });
  return status;
}

let islandSocial = { pairs: {} };
let islandSocialTimer = null;

function islandSocialLoad() {
  try {
    const data = JSON.parse(fs.readFileSync(ISLAND_SOCIAL_JSON, "utf8"));
    if (data && typeof data === "object" && data.pairs) islandSocial = data;
  } catch (error) {}
}

function islandSocialSaveSoon() {
  if (islandSocialTimer) return;
  islandSocialTimer = setTimeout(function () {
    islandSocialTimer = null;
    try { fs.writeFileSync(ISLAND_SOCIAL_JSON, JSON.stringify(islandSocial, null, 2)); } catch (error) {}
  }, 2000);
}

function islandPairKey(a, b) {
  return [a, b].sort().join("|");
}

function islandPair(a, b) {
  const key = islandPairKey(a, b);
  if (!islandSocial.pairs[key]) {
    islandSocial.pairs[key] = { members: [a, b], favor: 0, friends: false, requestFrom: null, requestAt: 0, messages: [], reads: {} };
  }
  return islandSocial.pairs[key];
}

function islandPairReady(pair) {
  if (!pair.reads || typeof pair.reads !== "object") pair.reads = {};
  if (!Array.isArray(pair.messages)) pair.messages = [];
  return pair;
}

function islandFavorAdd(a, b, delta) {
  if (!a || !b || a === b) return;
  const pair = islandPair(a, b);
  pair.favor = Math.max(0, Math.min(100, (pair.favor || 0) + delta));
  islandSocialSaveSoon();
}

function islandFriendList(character) {
  const friends = [];
  Object.keys(islandSocial.pairs).forEach(function (key) {
    const pair = islandSocial.pairs[key];
    if (!pair || !pair.friends || pair.members.indexOf(character) === -1) return;
    const otherId = pair.members[0] === character ? pair.members[1] : pair.members[0];
    const member = islandMembers[otherId];
    if (!member) return;
    islandPairReady(pair);
    const last = pair.messages.length ? pair.messages[pair.messages.length - 1] : null;
    const readAt = Number(pair.reads[character] || 0);
    const unread = pair.messages.filter(function (message) { return message.from !== character && message.at > readAt; }).length;
    friends.push({
      id: otherId,
      name: member.name,
      gender: member.gender,
      lookId: member.lookId,
      skin: member.skin || "",
      favor: pair.favor || 0,
      status: islandOnlineStatus(otherId),
      lastMessage: last ? last.text : "",
      lastAt: last ? last.at : 0,
      unread: unread
    });
  });
  const order = { island: 0, sailing: 0, offline: 1 };
  friends.sort(function (a, b) {
    const diff = (order[a.status] || 0) - (order[b.status] || 0);
    if (diff !== 0) return diff;
    return (b.lastAt || 0) - (a.lastAt || 0);
  });
  return friends;
}

function islandIncomingRequests(character) {
  const list = [];
  Object.keys(islandSocial.pairs).forEach(function (key) {
    const pair = islandSocial.pairs[key];
    if (!pair || pair.friends || !pair.requestFrom) return;
    if (pair.requestFrom === character || pair.members.indexOf(character) === -1) return;
    const from = pair.requestFrom;
    const member = islandMembers[from];
    if (!member) return;
    list.push({
      id: from,
      name: member.name,
      gender: member.gender,
      lookId: member.lookId,
      skin: member.skin || "",
      at: pair.requestAt || 0
    });
  });
  list.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  return list;
}

function islandOutgoingRequests(character) {
  const list = [];
  Object.keys(islandSocial.pairs).forEach(function (key) {
    const pair = islandSocial.pairs[key];
    if (!pair || pair.friends || pair.requestFrom !== character) return;
    const toId = pair.members[0] === character ? pair.members[1] : pair.members[0];
    const member = islandMembers[toId];
    if (!member) return;
    list.push({ id: toId, name: member.name, at: pair.requestAt || 0 });
  });
  return list;
}

function islandNotificationCount(character) {
  const requests = islandIncomingRequests(character).length;
  let unread = 0;
  Object.keys(islandSocial.pairs).forEach(function (key) {
    const pair = islandSocial.pairs[key];
    if (!pair || !pair.friends || pair.members.indexOf(character) === -1) return;
    islandPairReady(pair);
    const readAt = Number(pair.reads[character] || 0);
    unread += pair.messages.filter(function (message) { return message.from !== character && message.at > readAt; }).length;
  });
  return { requests: requests, unread: unread, total: requests + unread };
}

function handleIslandProfile(res, url) {
  const character = islandSafeId(url.searchParams.get("character"));
  const viewer = islandSafeId(url.searchParams.get("viewer"));
  if (!character) return sendJson(res, 400, { ok: false, error: "bad character" });
  const member = islandMembers[character];
  if (!member) return sendJson(res, 404, { ok: false, error: "not found" });
  const player = islandPlayer(character);
  let relation = null;
  if (viewer && viewer !== character) {
    const pair = islandPair(viewer, character);
    islandPairReady(pair);
    relation = { friends: !!pair.friends, favor: pair.favor || 0 };
  }
  return sendJson(res, 200, {
    ok: true,
    member: {
      id: character,
      name: member.name,
      gender: member.gender,
      lookId: member.lookId,
      skin: member.skin || "",
      status: islandOnlineStatus(character)
    },
    player: islandPlayerPayload(character),
    friends: islandFriendList(character),
    relation: relation
  });
}

function handleIslandSocial(res, url) {
  const character = islandSafeId(url.searchParams.get("character"));
  if (!character) return sendJson(res, 400, { ok: false, error: "bad character" });
  return sendJson(res, 200, {
    ok: true,
    friends: islandFriendList(character),
    requests: islandIncomingRequests(character),
    outgoing: islandOutgoingRequests(character)
  });
}

function handleIslandDmGet(res, url) {
  const character = islandSafeId(url.searchParams.get("character"));
  const friend = islandSafeId(url.searchParams.get("friend"));
  if (!character || !friend) return sendJson(res, 400, { ok: false, error: "bad request" });
  const pair = islandPair(character, friend);
  if (!pair.friends) return sendJson(res, 403, { ok: false, error: "not friends" });
  islandPairReady(pair);
  pair.reads[character] = Date.now();
  islandSocialSaveSoon();
  return sendJson(res, 200, { ok: true, messages: pair.messages.slice(-100) });
}

function handleIslandDmPost(req, res) {
  readBody(req, 8 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const friend = islandSafeId(body.to);
    const text = String(body.text || "").replace(/[<>]/g, "").trim().slice(0, 140);
    if (!character || !friend || !text) return sendJson(res, 400, { ok: false, error: "bad request" });
    const pair = islandPair(character, friend);
    if (!pair.friends) return sendJson(res, 403, { ok: false, error: "not friends" });
    const message = { from: character, text: text, at: Date.now() };
    pair.messages.push(message);
    while (pair.messages.length > 100) pair.messages.shift();
    islandSocialSaveSoon();
    return sendJson(res, 200, { ok: true, message: message });
  });
}

function handleIslandFriend(req, res) {
  readBody(req, 2 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const target = islandSafeId(body.to);
    if (!character || !target || character === target) return sendJson(res, 400, { ok: false, error: "bad request" });
    if (!islandMembers[target]) return sendJson(res, 404, { ok: false, error: "not found" });
    const pair = islandPair(character, target);
    if (pair.friends) {
      return sendJson(res, 200, { ok: true, friends: islandFriendList(character), already: true });
    }
    if (pair.requestFrom && pair.requestFrom !== character) {
      pair.friends = true;
      pair.requestFrom = null;
      pair.requestAt = 0;
      pair.favor = Math.min(100, (pair.favor || 0) + 2);
      islandSocialSaveSoon();
      islandChatPush("system", "", islandNameOf(character) + " 和 " + islandNameOf(target) + " 成为了好友");
      return sendJson(res, 200, { ok: true, accepted: true, friends: islandFriendList(character) });
    }
    if (pair.requestFrom === character) {
      return sendJson(res, 200, { ok: true, pending: true, requests: islandOutgoingRequests(character) });
    }
    pair.requestFrom = character;
    pair.requestAt = Date.now();
    islandSocialSaveSoon();
    return sendJson(res, 200, { ok: true, pending: true, requests: islandOutgoingRequests(character) });
  });
}

function handleIslandFriendRespond(req, res) {
  readBody(req, 2 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const from = islandSafeId(body.from);
    const accept = !!body.accept;
    if (!character || !from || character === from) return sendJson(res, 400, { ok: false, error: "bad request" });
    const pair = islandPair(character, from);
    if (pair.requestFrom !== from) return sendJson(res, 400, { ok: false, error: "no request" });
    pair.requestFrom = null;
    pair.requestAt = 0;
    if (accept) {
      pair.friends = true;
      pair.favor = Math.min(100, (pair.favor || 0) + 2);
      islandChatPush("system", "", islandNameOf(character) + " 和 " + islandNameOf(from) + " 成为了好友");
    }
    islandSocialSaveSoon();
    return sendJson(res, 200, {
      ok: true,
      accepted: accept,
      friends: islandFriendList(character),
      requests: islandIncomingRequests(character)
    });
  });
}

function handleIslandGiftItem(req, res) {
  readBody(req, 2 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const target = islandSafeId(body.to);
    if (!character || !target || character === target) return sendJson(res, 400, { ok: false, error: "bad request" });
    if (!islandPair(character, target).friends) return sendJson(res, 403, { ok: false, error: "not_friends" });
    const sender = islandPlayer(character);
    const receiver = islandPlayer(target);
    const requested = islandSafeId(body.item);
    let giftId = null;
    if (requested) {
      if (ISLAND_ITEMS[requested] && Number(sender.bag[requested] || 0) > 0) giftId = requested;
    } else {
      Object.keys(sender.bag).forEach(function (id) {
        const item = ISLAND_ITEMS[id];
        if (!giftId && item && !item.food && sender.bag[id] > 0) giftId = id;
      });
    }
    if (!giftId) return sendJson(res, 400, { ok: false, error: "no_item" });
    sender.bag[giftId] -= 1;
    if (sender.bag[giftId] <= 0) delete sender.bag[giftId];
    receiver.bag[giftId] = (receiver.bag[giftId] || 0) + 1;
    islandFavorAdd(character, target, 6);
    islandSavePlayersSoon();
    const item = ISLAND_ITEMS[giftId];
    islandChatPush("system", "", islandNameOf(character) + " 送给 " + islandNameOf(target) + " 一个" + item.name);
    return sendJson(res, 200, {
      ok: true,
      item: { id: giftId, name: item.name },
      favor: islandPair(character, target).favor,
      player: islandPlayerPayload(character)
    });
  });
}

function handleIslandGift(req, res) {
  readBody(req, 2 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const target = islandSafeId(body.to);
    if (!character || !target || character === target) return sendJson(res, 400, { ok: false, error: "bad request" });
    const sender = islandPlayer(character);
    const receiver = islandPlayer(target);
    if (!islandPair(character, target).friends) return sendJson(res, 403, { ok: false, error: "not_friends" });
    let amount = Math.floor(Number(body.amount));
    if (!Number.isFinite(amount) || amount < 1) amount = ISLAND_GIFT_COINS;
    amount = Math.min(amount, 9999);
    if (sender.coins < amount) return sendJson(res, 400, { ok: false, error: "no_coins", coins: sender.coins, amount: amount });
    sender.coins -= amount;
    receiver.coins += amount;
    islandFavorAdd(character, target, 6);
    islandSavePlayersSoon();
    islandChatPush("system", "", islandNameOf(character) + " 送给 " + islandNameOf(target) + " " + amount + " 枚贝壳币");
    return sendJson(res, 200, {
      ok: true,
      amount: amount,
      favor: islandPair(character, target).favor,
      player: islandPlayerPayload(character)
    });
  });
}

function handleIslandChatPost(req, res) {
  readBody(req, 4 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const text = String(body.text || "").replace(/[<>]/g, "").trim().slice(0, 80);
    if (!character || !text) return sendJson(res, 400, { ok: false, error: "bad request" });
    if (!islandMembers[character]) return sendJson(res, 403, { ok: false, error: "join first" });
    const now = Date.now();
    if (now - (islandChatRate.get(character) || 0) < 1200) return sendJson(res, 429, { ok: false, error: "slow down" });
    islandChatRate.set(character, now);
    const message = islandChatPush("chat", islandNameOf(character), text);
    return sendJson(res, 200, { ok: true, message: message });
  });
}

let islandBlessings = [];
let islandBlessingsTimer = null;
const ISLAND_BLESS_REWARD = 10;

function islandBlessingsLoad() {
  try {
    const data = JSON.parse(fs.readFileSync(ISLAND_BLESSINGS_JSON, "utf8"));
    if (Array.isArray(data)) islandBlessings = data;
  } catch (error) {}
}

function islandBlessingsSaveSoon() {
  if (islandBlessingsTimer) return;
  islandBlessingsTimer = setTimeout(function () {
    islandBlessingsTimer = null;
    try { fs.writeFileSync(ISLAND_BLESSINGS_JSON, JSON.stringify(islandBlessings, null, 2)); } catch (error) {}
  }, 1000);
}

function handleIslandBlessingsGet(res) {
  const list = islandBlessings.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  return sendJson(res, 200, { ok: true, blessings: list });
}

function handleIslandBlessingsPost(req, res) {
  readBody(req, 4 * 1024, function (error, raw) {
    if (error) return sendJson(res, 400, { ok: false, error: "bad body" });
    let body;
    try { body = JSON.parse(raw || "{}"); } catch (e) { return sendJson(res, 400, { ok: false, error: "bad json" }); }
    const character = islandSafeId(body.character);
    const text = String(body.text || "").replace(/[<>]/g, "").trim().slice(0, 120);
    if (!character || !text) return sendJson(res, 400, { ok: false, error: "bad request" });
    const member = islandMembers[character];
    if (!member) return sendJson(res, 403, { ok: false, error: "join first" });
    const alreadyBlessed = islandBlessings.some(function (item) { return item.character === character; });
    islandBlessings = islandBlessings.filter(function (item) { return item.character !== character; });
    islandBlessings.push({
      character: character,
      name: member.name,
      gender: member.gender,
      lookId: member.lookId,
      skin: member.skin || "",
      text: text,
      at: Date.now()
    });
    let reward = 0;
    if (!alreadyBlessed) {
      const player = islandPlayer(character);
      reward = ISLAND_BLESS_REWARD;
      player.coins = Number(player.coins || 0) + reward;
      islandSavePlayersSoon();
    }
    islandBlessingsSaveSoon();
    islandChatPush("system", "", member.name + " 在祝福墙写了一句祝福" + (reward ? "，领到了 " + reward + " 枚贝壳币" : ""));
    return sendJson(res, 200, {
      ok: true,
      reward: reward,
      player: islandPlayerPayload(character),
      blessings: islandBlessings.slice().sort(function (a, b) { return (b.at || 0) - (a.at || 0); })
    });
  });
}

/* ---------------------------- 本地静态服务 ------------------------------- */

function serveStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") return notFound(res);

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch (error) {
    return notFound(res);
  }
  if (pathname === "/") pathname = "/index.html";
  if (pathname.endsWith("/")) pathname += "index.html";

  const filePath = path.resolve(SITE_ROOT, "." + pathname);
  const rootPrefix = SITE_ROOT + path.sep;
  if (filePath !== SITE_ROOT && filePath.indexOf(rootPrefix) !== 0) {
    return notFound(res);
  }

  fs.stat(filePath, function (error, stat) {
    if (error || !stat.isFile()) return notFound(res);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": STATIC_MIME[ext] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": "no-cache"
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

/* -------------------------------- 路由 ----------------------------------- */

const server = http.createServer(function (req, res) {
  const url = new URL(req.url || "/", "http://localhost");

  try {
    if (url.pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
    }

    if (url.pathname === "/api/media") {
      if (req.method === "GET") {
        const data = loadUploads();
        return sendJson(res, 200, { ok: true, photos: data.photos, videos: data.videos });
      }
      if (req.method === "DELETE") {
        if (!authorized(req)) return sendJson(res, 401, { ok: false, error: "unauthorized" });
        return handleDeleteMedia(res, url);
      }
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/upload" && req.method === "POST") {
      return handleUpload(req, res);
    }

    if (url.pathname === "/api/media/order" && req.method === "POST") {
      if (!authorized(req)) return sendJson(res, 401, { ok: false, error: "unauthorized" });
      return handleMediaOrder(req, res);
    }

    if (url.pathname === "/api/stories") {
      if (req.method === "GET") return sendJson(res, 200, { ok: true, items: storyItems() });
      if (req.method === "POST") {
        if (!authorized(req)) return sendJson(res, 401, { ok: false, error: "unauthorized" });
        return handleStoriesPost(req, res);
      }
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/settings") {
      if (req.method === "GET") return sendJson(res, 200, { ok: true, settings: loadSettings() });
      if (req.method === "POST") {
        if (!authorized(req)) return sendJson(res, 401, { ok: false, error: "unauthorized" });
        return handleSettingsPost(req, res);
      }
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/island/sync" && req.method === "POST") {
      return handleIslandSync(req, res);
    }

    if (url.pathname === "/api/island/members" && req.method === "GET") {
      return handleIslandMembers(res);
    }

    if (url.pathname === "/api/island/player" && req.method === "GET") {
      return handleIslandPlayer(res, url);
    }

    if (url.pathname === "/api/island/pet" && req.method === "POST") {
      return handleIslandPet(req, res);
    }

    if (url.pathname === "/api/island/gather" && req.method === "POST") {
      return handleIslandGather(req, res);
    }

    if (url.pathname === "/api/island/chat" && req.method === "POST") {
      return handleIslandChatPost(req, res);
    }

    if (url.pathname === "/api/island/social" && req.method === "GET") {
      return handleIslandSocial(res, url);
    }

    if (url.pathname === "/api/island/profile" && req.method === "GET") {
      return handleIslandProfile(res, url);
    }

    if (url.pathname === "/api/island/dm") {
      if (req.method === "GET") return handleIslandDmGet(res, url);
      if (req.method === "POST") return handleIslandDmPost(req, res);
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/island/friend" && req.method === "POST") {
      return handleIslandFriend(req, res);
    }

    if (url.pathname === "/api/island/friend/respond" && req.method === "POST") {
      return handleIslandFriendRespond(req, res);
    }

    if (url.pathname === "/api/island/gift" && req.method === "POST") {
      return handleIslandGift(req, res);
    }

    if (url.pathname === "/api/island/gift-item" && req.method === "POST") {
      return handleIslandGiftItem(req, res);
    }

    if (url.pathname === "/api/island/media-access" && req.method === "POST") {
      return handleIslandMediaAccess(req, res);
    }

    if (url.pathname === "/api/island/weather") {
      if (req.method === "GET") return sendJson(res, 200, { ok: true, weather: islandWeatherPayload() });
      if (req.method === "POST") {
        if (!authorized(req)) return sendJson(res, 401, { ok: false, error: "unauthorized" });
        return readBody(req, 1024, function (error, raw) {
          let body = {};
          try { body = JSON.parse(raw || "{}"); } catch (e) {}
          if (!islandSetWeather(String(body.type || ""), true)) return sendJson(res, 400, { ok: false, error: "bad weather" });
          return sendJson(res, 200, { ok: true, weather: islandWeatherPayload() });
        });
      }
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/island/coins") {
      if (req.method === "GET") return handleIslandCoinsGet(res, url);
      if (req.method === "POST") return handleIslandCoinsPost(req, res);
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/island/shop") {
      if (req.method === "GET") return handleIslandShopGet(res, url);
      if (req.method === "POST") return handleIslandShopPost(req, res);
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/island/blessings") {
      if (req.method === "GET") return handleIslandBlessingsGet(res);
      if (req.method === "POST") return handleIslandBlessingsPost(req, res);
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/island/interact" && req.method === "POST") {
      return handleIslandInteract(req, res);
    }

    if (url.pathname === "/api/island/leave" && req.method === "POST") {
      return handleIslandLeave(req, res);
    }

    if (url.pathname === "/api/checkin") {
      if (req.method === "GET") return handleCheckinGet(res, url);
      if (req.method === "POST") return handleCheckinPost(req, res);
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (url.pathname === "/api/plans") {
      if (req.method === "GET") {
        return sendJson(res, 200, { ok: true, items: loadPlans() });
      }
      if (req.method === "POST") {
        return handlePlansPost(req, res);
      }
      return sendJson(res, 405, { ok: false, error: "method not allowed" });
    }

    if (SERVE_STATIC) return serveStatic(req, res, url);
    return notFound(res);
  } catch (error) {
    console.error("[600days] unhandled error:", error);
    return sendJson(res, 500, { ok: false, error: "server error" });
  }
});

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });
loadPlans();
loadStories();
loadSettings();
loadCheckins();
islandLoadMembers();
islandLoadPlayers();
islandSocialLoad();
islandBlessingsLoad();

server.listen(PORT, function () {
  console.log("[600days] 服务已启动：http://127.0.0.1:" + PORT + (SERVE_STATIC ? "（含静态页面，本地预览用）" : ""));
  console.log("[600days] 站点目录：" + SITE_ROOT);
  console.log("[600days] 上传上限：" + MAX_UPLOAD_MB + "MB");
  if (!EDIT_CODE) {
    console.log("[600days] 注意：EDIT_CODE 为空，任何人都能上传/删除。");
  }
});
