/* ==========================================================================
   像素纪念岛 · 引擎
   Canvas 2D 像素世界：岛、两个牵手的小人、相机、日夜、地点门牌
   ========================================================================== */
(function () {
  "use strict";

  var C = window.ISLAND_CONTENT || {};

  /* ------------------------------ 基础常量 -------------------------------- */

  var TILE = 16;
  var COLS = 56;
  var ROWS = 44;
  var WORLD_W = COLS * TILE;
  var WORLD_H = ROWS * TILE;

  var T = {
    DEEP: 0,
    SEA: 1,
    SHALLOW: 2,
    SAND: 3,
    GRASS: 4,
    GRASS2: 5,
    PATH: 6,
    POND: 7,
    DOCK: 8
  };

  var PAL = {
    deep: "#4F8FA2",
    deep2: "#478596",
    sea: "#7FB9C6",
    sea2: "#8FC6D0",
    shallow: "#A9D8DE",
    foam: "#DCF2EE",
    sand: "#F0DDB9",
    sand2: "#E6CFA6",
    sand3: "#F6E7CA",
    grass: "#BFD8A8",
    grass2: "#AFCB97",
    grass3: "#D1E5BD",
    grassDark: "#9DBA85",
    path: "#E9D3AC",
    path2: "#D9BF94",
    pond: "#8FD0D4",
    pond2: "#6FB8C0",
    wood: "#B98A63",
    wood2: "#9A6F4E",
    wood3: "#C99B72",
    ink: "#4B3A3A",
    ink2: "#3A2C2C",
    paper: "#FFF9F0",
    cream: "#FBF6F0",
    pink: "#E8C6C9",
    rose: "#C98D94",
    rose2: "#A96F75",
    blue: "#7A94AC",
    blue2: "#5F7B95",
    gold: "#FFD98A",
    green: "#6E8F5E",
    green2: "#4F6B45",
    brown: "#8A6248",
    brown2: "#6F4E38",
    white: "#FFFFFF",
    glass: "#BFE3E8"
  };

  /* ------------------------------ 画布 / 视图 ------------------------------ */

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = false;

  var view = { w: 480, h: 270, pixel: 3 };
  var cam = { x: 0, y: 0 };

  /* ------------------------------ 世界数据 -------------------------------- */

  var terrain = new Uint8Array(COLS * ROWS);
  var blocked = new Uint8Array(COLS * ROWS);
  var buildings = [];
  var decos = [];
  var lights = [];
  var pets = [];
  var islanders = [];
  var labels = {};
  var particles = [];
  var shells = [];
  var fishJumps = [];
  var ripples = [];
  var worldCanvas = document.createElement("canvas");
  var worldCtx = worldCanvas.getContext("2d");

  var player = {
    x: 28 * TILE + 8,
    y: 36 * TILE + 8,
    facing: 1,
    walking: false,
    sailing: false,
    step: 0,
    path: [],
    pending: null
  };

  var isSleeping = false;

  var stateWeather = {
    type: "sunny", name: "晴朗", tag: "心情好，走得快", speed: 1.15,
    frozen: false, noSeaFish: false
  };

  function weatherSpeed() {
    return stateWeather && Number(stateWeather.speed) ? Number(stateWeather.speed) : 1;
  }

  var DOCK_BOAT = { x: 30 * TILE + 8, y: 39 * TILE + 6 };
  var lastDockWarn = 0;
  var interaction = null;

  var keys = { left: false, right: false, up: false, down: false };
  var state = {
    time: 0,
    night: false,
    panelOpen: false,
    creatorOpen: false,
    day: 1,
    near: null
  };

  var CHAR_KEY = "island-characters";
  var ACTIVE_KEY = "island-active-character";
  var characters = [];
  var activeId = null;
  var creatorDraft = null;
  var creatorBound = false;
  var ISLANDER_SPOTS = [[27, 22], [24, 26], [31, 27], [30, 24], [22, 23], [35, 25], [29, 30]];

  var MINX = 9, MAXX = 48, MINY = 6, MAXY = 40;

  /* ------------------------------ 小工具 ---------------------------------- */

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var rand = mulberry32(20260409);

  function hash(x, y, seed) {
    var n = Math.sin(x * 127.1 + y * 311.7 + (seed || 0) * 74.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function smooth(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf);
    var v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi, seed);
    var b = hash(xi + 1, yi, seed);
    var c = hash(xi, yi + 1, seed);
    var d = hash(xi + 1, yi + 1, seed);
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }

  function ri(seed, a, b) {
    return a + Math.floor(hash(seed, seed * 1.7, 3) * (b - a + 1));
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function px(n) { return Math.round(n); }

  function rect(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(px(x), px(y), Math.round(w), Math.round(h));
  }

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return T.DEEP;
    return terrain[y * COLS + x];
  }

  function setTile(x, y, type) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
    terrain[y * COLS + x] = type;
  }

  function tileCenter(x, y) {
    return { x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 };
  }

  function isWater(type) {
    return type === T.DEEP || type === T.SEA || type === T.SHALLOW;
  }

  // 玩家可以走陆地，也可以开船走海面
  function walkableTile(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
    var type = terrain[y * COLS + x];
    if (type === T.POND) return false;
    if (blocked[y * COLS + x]) return false;
    return true;
  }

  // 小动物、其他岛民只走陆地
  function walkableLandTile(x, y) {
    return walkableTile(x, y) && !isWater(tileAt(x, y));
  }

  function walkableWaterTile(x, y) {
    return walkableTile(x, y) && isWater(tileAt(x, y));
  }

  function waterAtPixel(x, y) {
    return isWater(tileAt(Math.floor(x / TILE), Math.floor((y + 4) / TILE)));
  }

  // 在岛上只能走陆地，出海后只能走海面；上下船必须到码头的船那里
  function canPlayerWalkTile(x, y) {
    if (!walkableTile(x, y)) return false;
    var water = isWater(tileAt(x, y));
    if (!player.sailing && stateWeather.frozen && water) return true;
    return player.sailing ? water : !water;
  }

  function nearDockBoat(radius) {
    return Math.hypot(player.x - DOCK_BOAT.x, player.y - DOCK_BOAT.y) < (radius || 46);
  }

  function boatClickAt(wx, wy) {
    return Math.hypot(wx - DOCK_BOAT.x, wy - DOCK_BOAT.y) < 26;
  }

  /* ------------------------------ 地图生成 -------------------------------- */

  function islandDist(tx, ty) {
    var nx = tx - COLS / 2 + 0.5;
    var ny = ty - ROWS / 2 + 0.5;
    var d = Math.sqrt((nx / 21.5) * (nx / 21.5) + (ny / 16.5) * (ny / 16.5));
    var n = smooth(tx * 0.17, ty * 0.17, 11) * 0.26 - 0.13;
    return d + n;
  }

  function linePath(x0, y0, x1, y1) {
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    var err = dx - dy;
    var tiles = [];
    for (;;) {
      tiles.push([x0, y0]);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
    return tiles;
  }

  function paintPath(points) {
    for (var i = 0; i < points.length - 1; i++) {
      var line = linePath(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
      line.forEach(function (p) {
        for (var ox = 0; ox <= 1; ox++) {
          var type = tileAt(p[0] + ox, p[1]);
          if (!isWater(type) && type !== T.POND) setTile(p[0] + ox, p[1], T.PATH);
        }
      });
    }
  }

  function generateWorld() {
    terrain.fill(T.DEEP);

    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var d = islandDist(x, y);
        if (d < 0.74) setTile(x, y, T.GRASS);
        else if (d < 0.88) setTile(x, y, T.GRASS2);
        else if (d < 0.985) setTile(x, y, T.SAND);
        else if (d < 1.09) setTile(x, y, T.SHALLOW);
        else if (d < 1.24) setTile(x, y, T.SEA);
      }
    }

    // 池塘
    for (var py = 0; py < ROWS; py++) {
      for (var pxx = 0; pxx < COLS; pxx++) {
        var dx = pxx - 36.5, dy = py - 28.5;
        if (dx * dx / 13 + dy * dy / 8 < 1) setTile(pxx, py, T.POND);
      }
    }

    // 码头（从沙滩伸进海里）
    for (var dy2 = 33; dy2 <= 41; dy2++) {
      for (var dx2 = 27; dx2 <= 29; dx2++) setTile(dx2, dy2, T.DOCK);
      if (dy2 <= 35) {
        setTile(26, dy2, T.DOCK);
        setTile(30, dy2, T.DOCK);
      }
    }

    // 小路
    paintPath([[28, 36], [28, 24], [27, 24]]);
    paintPath([[27, 24], [22, 24], [18, 24], [15, 24]]);
    paintPath([[24, 24], [24, 19], [24, 17], [20, 17], [18, 17], [18, 16]]);
    paintPath([[28, 24], [32, 24], [33, 24], [33, 19], [33, 17], [37, 17], [40, 17], [40, 15], [40, 14]]);
    paintPath([[33, 24], [36, 24], [39, 24]]);
    paintPath([[28, 35], [31, 35]]);
    paintPath([[23, 24], [23, 27], [21, 27]]);
    paintPath([[27, 24], [24, 24], [24, 20]]);

    // 地点
    buildings = [
      makeBuilding("sign", "岛上木牌", { x: 25, y: 34, w: 3, h: 2, door: [26, 36], draw: drawSign }),
      makeBuilding("house", "双人小屋", { x: 26, y: 19, w: 4, h: 4, door: [27, 23], draw: drawHouse }),
      makeBuilding("studio", "回忆照相馆", { x: 13, y: 20, w: 4, h: 3, door: [14, 23], draw: drawStudio }),
      makeBuilding("cinema", "海边电影院", { x: 17, y: 13, w: 5, h: 3, door: [18, 16], draw: drawCinema }),
      makeBuilding("lighthouse", "悄悄话灯塔", { x: 39, y: 9, w: 3, h: 5, door: [40, 14], draw: drawLighthouse }),
      makeBuilding("garden", "心愿花园", { x: 37, y: 20, w: 4, h: 3, door: [39, 23], draw: drawGarden }),
      makeBuilding("dock", "时光码头", { x: 30, y: 31, w: 3, h: 3, door: [31, 34], draw: drawBooth }),
      makeBuilding("blessing", "祝福墙", { x: 20, y: 25, w: 3, h: 2, door: [21, 27], draw: drawBlessingWall }),
      makeBuilding("shop", "岛上商店", { x: 23, y: 18, w: 3, h: 2, door: [24, 20], draw: drawShop }),
      makeBuilding("sleep", "梦乡小屋", { x: 32, y: 15, w: 4, h: 3, door: [33, 18], draw: drawSleepHouse })
    ];

    // 建筑 footprint 不可走
    buildings.forEach(function (b) {
      for (var yy = b.y; yy < b.y + b.h; yy++) {
        for (var xx = b.x; xx < b.x + b.w; xx++) {
          if (xx >= 0 && yy >= 0 && xx < COLS && yy < ROWS) blocked[yy * COLS + xx] = 1;
        }
      }
    });

    // 清掉门外的阻挡（正常门前是路）
    buildings.forEach(function (b) {
      blocked[b.door[1] * COLS + b.door[0]] = 0;
    });

    generateDecor();
    buildPets();
  }

  function makeBuilding(id, name, opt) {
    return {
      id: id,
      name: name,
      x: opt.x,
      y: opt.y,
      w: opt.w,
      h: opt.h,
      door: opt.door,
      draw: opt.draw,
      doorPx: { x: opt.door[0] * TILE + TILE / 2, y: opt.door[1] * TILE + TILE / 2 }
    };
  }

  function generateDecor() {
    decos = [];
    var buildingTiles = {};
    buildings.forEach(function (b) {
      for (var yy = b.y - 1; yy <= b.y + b.h; yy++) {
        for (var xx = b.x - 1; xx <= b.x + b.w; xx++) {
          buildingTiles[xx + "," + yy] = true;
          buildingTiles[b.door[0] + "," + b.door[1]] = true;
        }
      }
    });

    function hasBuildingNear(x, y) {
      return buildingTiles[x + "," + y];
    }

    for (var y = 3; y < ROWS - 3; y++) {
      for (var x = 3; x < COLS - 3; x++) {
        var type = tileAt(x, y);
        if (type !== T.GRASS && type !== T.GRASS2) continue;
        if (hasBuildingNear(x, y)) continue;
        var h = hash(x, y, 21);
        if (h > 0.965) {
          decos.push({ type: "tree", x: x * TILE + 8, y: y * TILE + 15, tx: x, ty: y });
          blocked[y * COLS + x] = 1;
        } else if (h > 0.945) {
          decos.push({ type: "bush", x: x * TILE + 8, y: y * TILE + 13 });
        } else if (h > 0.9) {
          decos.push({ type: "flower", x: x * TILE + 4 + Math.floor(hash(x, y, 5) * 8), y: y * TILE + 6 + Math.floor(hash(x, y, 6) * 8), color: h > 0.925 ? PAL.rose : PAL.gold });
        } else if (h > 0.888) {
          decos.push({ type: "rock", x: x * TILE + 8, y: y * TILE + 12, tx: x, ty: y });
          blocked[y * COLS + x] = 1;
        }
      }
    }

    // 路灯
    [[26, 27], [30, 21], [21, 22], [35, 19], [31, 32]].forEach(function (p) {
      decos.push({ type: "lamp", x: p[0] * TILE + 8, y: p[1] * TILE + 14, tx: p[0], ty: p[1] });
      lights.push({ x: p[0] * TILE + 8, y: p[1] * TILE - 4, r: 13 });
    });

    decos.sort(function (a, b) { return a.y - b.y; });
  }

  function buildPets() {
    var defs = (C.pets && C.pets.length) ? C.pets : [
      { id: "doudou", kind: "schnauzer", name: "豆豆", line: "汪。" },
      { id: "meimei", kind: "corgi", name: "妹妹", line: "汪。" },
      { id: "huahua", kind: "tusong", name: "花花", line: "汪。" }
    ];
    var spots = [[25, 23], [34, 32], [38, 23]];
    pets = defs.map(function (def, index) {
      var spot = spots[index] || [28, 30];
      return {
        id: def.id,
        kind: def.kind,
        name: def.name,
        title: def.title || "",
        personality: def.personality || "",
        desc: def.desc || "",
        line: def.line,
        x: spot[0] * TILE + 8,
        y: spot[1] * TILE + 8,
        moving: false,
        facing: 1,
        step: 0,
        timer: 1 + rand() * 2,
        speed: def.speed || 18,
        followChance: def.followChance == null ? 0.55 : def.followChance,
        followRange: def.followRange || 150,
        wanderRadius: def.wanderRadius == null ? 3 : def.wanderRadius,
        idleBase: def.idleBase == null ? 2 : def.idleBase
      };
    });
  }

  /* ------------------------------ 角色 ------------------------------------ */

  function loadCharacters() {
    var list = localGet(CHAR_KEY, []);
    if (!Array.isArray(list)) return [];
    return list.filter(function (profile) {
      return profile && typeof profile.id === "string" && typeof profile.name === "string" &&
        (profile.gender === "boy" || profile.gender === "girl") && typeof profile.lookId === "string";
    }).map(function (profile) {
      if (typeof profile.skin !== "string") profile.skin = "";
      return profile;
    });
  }

  function saveCharacters() { localSet(CHAR_KEY, characters); }

  function saveActive() {
    try {
      if (activeId) localStorage.setItem(ACTIVE_KEY, activeId);
      else localStorage.removeItem(ACTIVE_KEY);
    } catch (error) {}
  }

  function profileById(id) {
    for (var i = 0; i < characters.length; i++) if (characters[i].id === id) return characters[i];
    return null;
  }

  function activeProfile() {
    return activeId ? profileById(activeId) : null;
  }

  function firstLookId(gender) {
    var looks = (C.character && C.character.looks && C.character.looks[gender]) || [];
    return looks.length ? looks[0].id : "";
  }

  function paintAvatarCanvas(canvasEl, gender, lookId, skin) {
    var set = spriteSetFor(gender, lookId, skin);
    if (!set || !canvasEl) return;
    var g = canvasEl.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvasEl.width, canvasEl.height);
    var sprite = set[0];
    var scale = Math.max(1, Math.floor(Math.min(canvasEl.width / sprite.width, canvasEl.height / sprite.height)));
    var w = sprite.width * scale;
    var h = sprite.height * scale;
    g.drawImage(sprite, Math.floor((canvasEl.width - w) / 2), Math.floor((canvasEl.height - h) / 2), w, h);
  }

  function makeIslander(profile, x, y) {
    var spot = nearestWalkable(Math.floor(x / TILE), Math.floor((y + 4) / TILE), "land");
    if (!spot) spot = { x: 28, y: 36 };
    return {
      profile: profile,
      x: spot.x * TILE + 8,
      y: spot.y * TILE + 8,
      path: [],
      moving: false,
      facing: 1,
      step: 0,
      timer: 1 + rand() * 3,
      speed: 22
    };
  }

  function rebuildIslanders() {
    islanders.length = 0;
    if (!characters.length) return;
    var others = characters.filter(function (profile) { return profile.id !== activeId; });
    var used = [];
    others.forEach(function (profile, index) {
      var chosen = null;
      for (var k = 0; k < ISLANDER_SPOTS.length; k++) {
        var spot = ISLANDER_SPOTS[(index + k) % ISLANDER_SPOTS.length];
        var wx = spot[0] * TILE + 8;
        var wy = spot[1] * TILE + 8;
        var farFromPlayer = Math.hypot(wx - player.x, wy - player.y) > 72;
        var farFromOthers = used.every(function (u) { return Math.hypot(wx - u[0] * TILE, wy - u[1] * TILE) > 24; });
        if (farFromPlayer && farFromOthers) { chosen = spot; break; }
      }
      if (!chosen) chosen = ISLANDER_SPOTS[index % ISLANDER_SPOTS.length];
      used.push(chosen);
      islanders.push(makeIslander(profile, chosen[0] * TILE + 8, chosen[1] * TILE + 8));
    });
  }

  function setActiveProfile(id) {
    if (!profileById(id) || id === activeId) return;
    var idx = -1;
    for (var i = 0; i < islanders.length; i++) {
      if (islanders[i].profile.id === id) { idx = i; break; }
    }
    var nextPos = null;
    if (idx >= 0) {
      nextPos = { x: islanders[idx].x, y: islanders[idx].y };
      islanders.splice(idx, 1);
    }
    activeId = id;
    saveActive();
    playerData = null;
    if (nextPos) {
      player.x = nextPos.x;
      player.y = nextPos.y;
      player.path = [];
      player.pending = null;
    }
    rebuildIslanders();
    syncIsland();
    coinSpots = [];
    coinCharacterId = null;
    loadCoinSpots();
  }

  function updateIslanders(dt) {
    if (state.panelOpen || state.creatorOpen) return;
    islanders.forEach(function (isl) {
      if (!isl.moving) {
        isl.timer -= dt;
        if (isl.timer <= 0) {
          var tx = Math.round(isl.x / TILE) + Math.floor(rand() * 9) - 4;
          var ty = Math.round(isl.y / TILE) + Math.floor(rand() * 9) - 4;
          if (walkableLandTile(tx, ty)) {
            var path = findPath(Math.floor(isl.x / TILE), Math.floor(isl.y / TILE), tx, ty, "land");
            if (path.length) {
              isl.path = path;
              isl.moving = true;
            }
          }
          isl.timer = 2 + rand() * 4;
        }
        return;
      }
      var next = isl.path[0];
      var target = tileCenter(next.x, next.y);
      var dx = target.x - isl.x;
      var dy = target.y - isl.y;
      var dist = Math.hypot(dx, dy);
      if (dist < 2) {
        isl.path.shift();
        if (!isl.path.length) { isl.moving = false; isl.timer = 1.5 + rand() * 3; }
      } else {
        isl.x += (dx / dist) * isl.speed * dt;
        isl.y += (dy / dist) * isl.speed * dt;
        if (Math.abs(dx) > 0.5) isl.facing = dx > 0 ? 1 : -1;
        isl.step += dt;
      }
    });
  }

  function drawIslander(isl, ox, oy) {
    var set = spriteSetFor(isl.profile.gender, isl.profile.lookId, isl.profile.skin);
    if (!set) return;
    var frame = isl.moving ? Math.floor(isl.step * 7) % 2 : 0;
    var sprite = set[frame];
    var x = isl.x - ox;
    var y = isl.y - oy;
    ctx.fillStyle = "rgba(35,31,34,.22)";
    ctx.fillRect(Math.round(x) - 9, Math.round(y) + 11, 18, 3);
    drawSprite(sprite, x - sprite.width / 2, y - sprite.height + 4, isl.facing);
  }

  /* ------------------------------ 创建角色 -------------------------------- */

  var skinSourceImage = null;
  var skinCropMode = "center";

  function updateCreatorSkinPreview() {
    var box = byId("creator-skin-box");
    var face = byId("creator-skin-face");
    var body = byId("creator-skin-body");
    var state = byId("creator-skin-state");
    if (!box || !creatorDraft) return;
    if (!creatorDraft.skin) { box.hidden = true; return; }
    box.hidden = false;
    if (state) state.textContent = creatorDraft.useSkin ? "已生成照片皮肤，正在使用" : "已生成照片皮肤，点上面的「照片皮肤」启用";
    paintSkinFace(face, creatorDraft.skin);
    paintSkinBody(body, creatorDraft.gender, creatorDraft.lookId, creatorDraft.skin);
    var crops = byId("creator-skin-crops");
    if (crops) {
      Array.prototype.forEach.call(crops.querySelectorAll("[data-crop]"), function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-crop") === skinCropMode);
        button.disabled = !skinSourceImage;
      });
    }
  }

  function showCreator(editProfile) {
    var layer = byId("creator-layer");
    if (!layer) return;
    state.creatorOpen = true;
    creatorDraft = editProfile
      ? { id: editProfile.id, gender: editProfile.gender, name: editProfile.name, lookId: editProfile.lookId, skin: editProfile.skin || "", useSkin: !!editProfile.skin }
      : { id: null, gender: "boy", name: "", lookId: firstLookId("boy"), skin: "", useSkin: false };
    skinSourceImage = null;
    skinCropMode = "center";
    byId("creator-title").textContent = editProfile ? (C.character.editTitle || "改改你的样子") : (C.character.title || "先做一个你");
    byId("creator-sub").textContent = editProfile ? (C.character.editIntro || "") : (C.character.intro || "");
    byId("creator-name").value = creatorDraft.name;
    byId("creator-name").placeholder = C.character.namePlaceholder || "写上你的名字";
    byId("creator-error").textContent = "";
    var cancel = byId("creator-cancel");
    if (cancel) cancel.hidden = !(editProfile || characters.length > 0);
    var start = byId("creator-start");
    if (start) start.textContent = editProfile ? (C.character.save || "保存") : (C.character.start || "上岛");
    updateCreatorGender();
    renderCreatorLooks();
    updateCreatorSkinPreview();
    layer.hidden = false;
    setTimeout(function () {
      var nameInput = byId("creator-name");
      if (nameInput) nameInput.focus();
    }, 60);
  }

  function hideCreator() {
    state.creatorOpen = false;
    var layer = byId("creator-layer");
    if (layer) layer.hidden = true;
    if (!activeId && characters.length) {
      activeId = characters[0].id;
      saveActive();
      rebuildIslanders();
    }
  }

  function updateCreatorGender() {
    var buttons = document.querySelectorAll(".gender-btn");
    Array.prototype.forEach.call(buttons, function (button) {
      button.classList.toggle("is-active", button.getAttribute("data-gender") === creatorDraft.gender);
    });
  }

  function renderCreatorLooks() {
    var container = byId("creator-looks");
    if (!container || !creatorDraft) return;
    var looks = (C.character && C.character.looks && C.character.looks[creatorDraft.gender]) || [];
    if (!looks.some(function (look) { return look.id === creatorDraft.lookId; })) {
      creatorDraft.lookId = looks.length ? looks[0].id : "";
    }
    var looksHtml = looks.map(function (look) {
      var active = !creatorDraft.useSkin && look.id === creatorDraft.lookId;
      return '<button class="look-btn' + (active ? " is-active" : "") + '" type="button" data-look="' + esc(look.id) + '">' +
        '<canvas width="48" height="64" data-look-preview="' + esc(look.id) + '"></canvas>' +
        '<span class="look-name">' + esc(look.name) + "</span></button>";
    }).join("");
    if (creatorDraft.skin) {
      looksHtml += '<button class="look-btn' + (creatorDraft.useSkin ? " is-active" : "") + '" type="button" data-custom-skin="1">' +
        '<canvas width="48" height="64" data-skin-tile="1"></canvas>' +
        '<span class="look-name is-photo">照片皮肤</span></button>';
    }
    container.innerHTML = looksHtml;
    Array.prototype.forEach.call(container.querySelectorAll("[data-look-preview]"), function (canvasEl) {
      paintAvatarCanvas(canvasEl, creatorDraft.gender, canvasEl.getAttribute("data-look-preview"));
    });
    var skinTile = container.querySelector("[data-skin-tile]");
    if (skinTile && creatorDraft.skin) paintAvatarCanvas(skinTile, creatorDraft.gender, creatorDraft.lookId, creatorDraft.skin);
  }

  function submitCreator() {
    if (!creatorDraft) return;
    var nameEl = byId("creator-name");
    var errorEl = byId("creator-error");
    var name = String(nameEl.value || "").trim().slice(0, 12);
    if (!name) {
      errorEl.textContent = "先起个名字吧";
      nameEl.focus();
      return;
    }
    if (!creatorDraft.lookId) {
      errorEl.textContent = "挑一个形象吧";
      return;
    }
    var isEdit = !!creatorDraft.id;
    if (isEdit) {
      var profile = profileById(creatorDraft.id);
      if (!profile) return;
      profile.name = name;
      profile.gender = creatorDraft.gender;
      profile.lookId = creatorDraft.lookId;
      profile.skin = creatorDraft.useSkin ? creatorDraft.skin : "";
      saveCharacters();
    } else {
      var first = characters.length === 0;
      var created = {
        id: "c" + Date.now().toString(36) + Math.floor(rand() * 900 + 100),
        name: name,
        gender: creatorDraft.gender,
        lookId: creatorDraft.lookId,
        skin: creatorDraft.useSkin ? creatorDraft.skin : "",
        createdAt: Date.now()
      };
      characters.push(created);
      saveCharacters();
      activeId = created.id;
      saveActive();
      if (first) {
        player.x = 28 * TILE + 8;
        player.y = 36 * TILE + 8;
        player.path = [];
        player.pending = null;
        player.facing = 1;
        updateCamera(1);
      }
    }
    rebuildIslanders();
    state.creatorOpen = false;
    var layer = byId("creator-layer");
    if (layer) layer.hidden = true;
    showToast(isEdit ? "改好了" : "欢迎上岛，" + name);
    startPresenceSync();
    syncIsland();
    updateChatVisibility();
    loadCoinSpots();
    setTimeout(checkBlessingNotice, 900);
  }

  function bindCreator() {
    if (creatorBound) return;
    creatorBound = true;
    Array.prototype.forEach.call(document.querySelectorAll(".gender-btn"), function (button) {
      button.addEventListener("click", function () {
        if (!creatorDraft || creatorDraft.gender === button.getAttribute("data-gender")) return;
        creatorDraft.gender = button.getAttribute("data-gender");
        creatorDraft.lookId = firstLookId(creatorDraft.gender);
        updateCreatorGender();
        renderCreatorLooks();
        updateCreatorSkinPreview();
      });
    });
    var looksContainer = byId("creator-looks");
    if (looksContainer) {
      looksContainer.addEventListener("click", function (event) {
        var button = event.target.closest ? event.target.closest(".look-btn") : null;
        if (!button || !creatorDraft) return;
        if (button.hasAttribute("data-custom-skin")) {
          creatorDraft.useSkin = true;
          renderCreatorLooks();
          return;
        }
        creatorDraft.lookId = button.getAttribute("data-look");
        creatorDraft.useSkin = false;
        renderCreatorLooks();
      });
    }
    var skinUpload = byId("creator-skin-upload");
    var skinFile = byId("creator-skin-file");
    if (skinUpload && skinFile) {
      skinUpload.addEventListener("click", function () { skinFile.value = ""; skinFile.click(); });
      skinFile.addEventListener("change", function () {
        var file = skinFile.files && skinFile.files[0];
        if (!file) return;
        if (!/^image\//.test(file.type || "")) { showToast("要选一张图片", true); return; }
        var url = URL.createObjectURL(file);
        var image = new Image();
        image.onload = function () {
          URL.revokeObjectURL(url);
          skinSourceImage = image;
          skinCropMode = "center";
          var skin = generateSkinFromImage(image, skinCropMode);
          if (!skin) { showToast("这张照片没读出脸，换一张试试", true); return; }
          creatorDraft.skin = skin;
          creatorDraft.useSkin = true;
          updateCreatorSkinPreview();
          renderCreatorLooks();
        };
        image.onerror = function () {
          URL.revokeObjectURL(url);
          showToast("照片读不出来，换一张试试", true);
        };
        image.src = url;
      });
    }
    var skinCrops = byId("creator-skin-crops");
    if (skinCrops) {
      skinCrops.addEventListener("click", function (event) {
        var button = event.target.closest ? event.target.closest("[data-crop]") : null;
        if (!button || !creatorDraft || !skinSourceImage) return;
        skinCropMode = button.getAttribute("data-crop");
        var skin = generateSkinFromImage(skinSourceImage, skinCropMode);
        if (!skin) return;
        creatorDraft.skin = skin;
        creatorDraft.useSkin = true;
        updateCreatorSkinPreview();
        renderCreatorLooks();
      });
    }
    var skinRemove = byId("creator-skin-remove");
    if (skinRemove) {
      skinRemove.addEventListener("click", function () {
        if (!creatorDraft) return;
        creatorDraft.skin = "";
        creatorDraft.useSkin = false;
        skinSourceImage = null;
        updateCreatorSkinPreview();
        renderCreatorLooks();
      });
    }
    var start = byId("creator-start");
    if (start) start.addEventListener("click", submitCreator);
    var cancel = byId("creator-cancel");
    if (cancel) cancel.addEventListener("click", hideCreator);
    var nameInput = byId("creator-name");
    if (nameInput) {
      nameInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") { event.preventDefault(); submitCreator(); }
      });
    }
  }

  function initCharacters() {
    characters = loadCharacters();
    var saved = "";
    try { saved = localStorage.getItem(ACTIVE_KEY) || ""; } catch (error) {}
    if (characters.some(function (profile) { return profile.id === saved; })) activeId = saved;
    else activeId = characters.length ? characters[0].id : null;
    if (activeId) {
      saveActive();
      rebuildIslanders();
      startPresenceSync();
      updateChatVisibility();
      loadCoinSpots();
      setTimeout(checkBlessingNotice, 900);
    } else {
      stopPresenceSync();
      updateChatVisibility();
      showCreator(null);
    }
  }

  /* ------------------------------ 角色面板 -------------------------------- */

  function renderCharacters(body) {
    var current = activeProfile();
    var rows = characters.map(function (profile) {
      var isCurrent = profile.id === activeId;
      return '<div class="char-row' + (isCurrent ? " is-current" : "") + '">' +
        '<canvas class="char-preview" data-preview="' + esc(profile.id) + '" width="48" height="64"></canvas>' +
        '<div class="char-meta"><span class="char-name">' + esc(profile.name) + "</span>" +
        '<span class="char-gender">' + esc((C.character.genders && C.character.genders[profile.gender]) || "") + "</span></div>" +
        '<div class="char-actions">' +
          (isCurrent ? '<span class="char-current">正在走</span>' : '<button class="pixel-btn small" type="button" data-switch="' + esc(profile.id) + '">换 TA 走</button>') +
          '<button class="mini-btn danger" type="button" data-del-char="' + esc(profile.id) + '" aria-label="删掉">×</button>' +
        "</div></div>";
    }).join("");

    body.innerHTML = '<div class="chars-wrap">' +
      (current ? '<p class="chars-hint">现在在岛上走的是 <b>' + esc(current.name) + "</b></p>" : "") +
      '<div class="char-list">' + rows + "</div>" +
      '<div class="char-create-row"><button class="pixel-btn" type="button" id="char-add">＋ 新建一个角色</button>' +
      (current ? '<button class="pixel-btn" type="button" id="char-edit">改名字 / 换样子</button>' : "") +
      (current ? '<button class="pixel-btn" type="button" id="char-social">好友 / 私信</button>' : "") +
      (current ? '<button class="pixel-btn" type="button" id="char-profile">我的档案</button>' : "") +
      "</div>" +
      '<p class="chars-note">' + (remotes.length ? "岛上现在还有 " + remotes.length + " 个角色在线。" : "岛上暂时只有你，对方上岛后就能互相看见。") + " 不是当前角色的角色会自己在岛上散步。</p>" +
      '<div class="bag-section" id="bag-section"><p class="bag-empty">正在翻储物袋…</p></div></div>';

    Array.prototype.forEach.call(body.querySelectorAll("[data-preview]"), function (canvasEl) {
      var profile = profileById(canvasEl.getAttribute("data-preview"));
      if (profile) paintAvatarCanvas(canvasEl, profile.gender, profile.lookId, profile.skin);
    });

    var add = byId("char-add");
    if (add) add.addEventListener("click", function () { closePanel(); showCreator(null); });
    var socialBtn = byId("char-social");
    if (socialBtn) socialBtn.addEventListener("click", function () { openPanel("social"); });
    var profileBtn = byId("char-profile");
    if (profileBtn) profileBtn.addEventListener("click", function () { openProfile(null); });
    var edit = byId("char-edit");
    if (edit) edit.addEventListener("click", function () {
      var profile = activeProfile();
      if (!profile) return;
      closePanel();
      showCreator(profile);
    });
    Array.prototype.forEach.call(body.querySelectorAll("[data-switch]"), function (button) {
      button.addEventListener("click", function () {
        var profile = profileById(button.getAttribute("data-switch"));
        if (!profile) return;
        setActiveProfile(profile.id);
        closePanel();
        showToast("现在由 " + profile.name + " 在岛上走");
      });
    });
    loadBagSection(body);
    Array.prototype.forEach.call(body.querySelectorAll("[data-del-char]"), function (button) {
      button.addEventListener("click", async function () {
        var profile = profileById(button.getAttribute("data-del-char"));
        if (!profile) return;
        var ok = await askConfirm("删掉「" + profile.name + "」这个角色？");
        if (!ok) return;
        var remaining = characters.filter(function (item) { return item.id !== profile.id; });
        characters.length = 0;
        Array.prototype.push.apply(characters, remaining);
        saveCharacters();
        if (activeId === profile.id) {
          activeId = characters.length ? characters[0].id : null;
          saveActive();
          if (!activeId) {
            closePanel();
            rebuildIslanders();
            showCreator(null);
            return;
          }
        }
        rebuildIslanders();
        if (activeId) syncIsland();
        else {
          stopPresenceSync();
          leaveIsland();
        }
        renderCharacters(body);
      });
    });
  }

  /* ------------------------------ 另一个设备上的角色 ---------------------- */

  var remotes = [];
  var islandSession = null;
  var syncTimer = null;
  var syncBusy = false;
  var syncSince = 0;
  var syncFailures = 0;
  var emoteTarget = null;
  var emoteCooldownUntil = 0;
  var emoteBound = false;
  var seenEvents = {};

  var EMOTE_SEND = {
    wave: "你向 %s 挥了挥手",
    heart: "你给 %s 比了个心",
    flower: "你送了 %s 一朵花",
    hug: "你抱了抱 %s"
  };
  var EMOTE_RECV = {
    wave: "%s 对你挥了挥手",
    heart: "%s 给你比了个心",
    flower: "%s 送了你一朵花",
    hug: "%s 抱了抱你"
  };

  function getIslandSession() {
    if (islandSession) return islandSession;
    try {
      var saved = sessionStorage.getItem("island-session");
      if (!saved) {
        saved = "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
        sessionStorage.setItem("island-session", saved);
      }
      islandSession = saved;
    } catch (error) {
      islandSession = "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
    }
    return islandSession;
  }

  function makeRemote(entry) {
    return {
      session: entry.session,
      id: entry.id,
      name: entry.name,
      gender: entry.gender,
      lookId: entry.lookId,
      skin: entry.skin || "",
      x: Number(entry.x) || 0,
      y: Number(entry.y) || 0,
      targetX: Number(entry.x) || 0,
      targetY: Number(entry.y) || 0,
      facing: Number(entry.facing) < 0 ? -1 : 1,
      walking: !!entry.walking,
      sailing: !!entry.sailing,
      sleeping: !!entry.sleeping,
      step: 0
    };
  }

  function updateRemoteTarget(remote, entry) {
    remote.id = entry.id;
    remote.name = entry.name;
    remote.gender = entry.gender;
    remote.lookId = entry.lookId;
    remote.skin = entry.skin || "";
    remote.targetX = Number(entry.x) || remote.targetX;
    remote.targetY = Number(entry.y) || remote.targetY;
    remote.facing = Number(entry.facing) < 0 ? -1 : 1;
    remote.sailing = !!entry.sailing;
    remote.sleeping = !!entry.sleeping;
    remote.remoteWalking = !!entry.walking;
  }

  function applyRemotes(list) {
    var current = activeProfile ? activeProfile() : null;
    var bySession = {};
    remotes.forEach(function (remote) { bySession[remote.session] = remote; });
    var next = [];
    var seenIds = {};
    (list || []).forEach(function (entry) {
      if (!entry || !entry.session || entry.session === getIslandSession()) return;
      if (current && entry.id === current.id) return;
      if (seenIds[entry.id]) return;
      seenIds[entry.id] = true;
      var remote = bySession[entry.session];
      if (!remote) remote = makeRemote(entry);
      else updateRemoteTarget(remote, entry);
      next.push(remote);
    });
    remotes.length = 0;
    Array.prototype.push.apply(remotes, next);
    if (emoteTarget && !remotes.some(function (remote) { return remote.session === emoteTarget.session; })) {
      hideEmoteMenu();
    }
  }

  function updateRemotes(dt) {
    remotes.forEach(function (remote) {
      if (remote.sleeping) {
        remote.walking = false;
        return;
      }
      if (remote.lockedUntil && performance.now() < remote.lockedUntil) {
        remote.walking = false;
        return;
      }
      var dx = remote.targetX - remote.x;
      var dy = remote.targetY - remote.y;
      var distance = Math.hypot(dx, dy);
      if (distance > 1) {
        var k = Math.min(1, dt * 5);
        remote.x += dx * k;
        remote.y += dy * k;
        if (Math.abs(dx) > 0.6) remote.facing = dx > 0 ? 1 : -1;
        remote.walking = true;
        remote.step += dt;
      } else {
        remote.x = remote.targetX;
        remote.y = remote.targetY;
        remote.walking = false;
      }
    });
  }

  function drawSleepZ(x, y, t) {
    ctx.save();
    ctx.fillStyle = "rgba(255,249,240,.92)";
    ctx.font = "8px monospace";
    ctx.textAlign = "center";
    ctx.fillText("z", Math.round(x) + 9, Math.round(y) - 17 + Math.round(Math.sin(t * 2) * 2));
    ctx.font = "11px monospace";
    ctx.fillText("Z", Math.round(x) + 14, Math.round(y) - 24 + Math.round(Math.sin(t * 2 + 1) * 2));
    ctx.restore();
  }

  function drawRemote(remote, ox, oy) {
    var set = spriteSetFor(remote.gender, remote.lookId, remote.skin);
    if (!set) return;
    var frame = remote.walking ? Math.floor(remote.step * 7) % 2 : 0;
    var sprite = set[frame];
    var x = remote.x - ox;
    var y = remote.y - oy;
    if (remote.sailing) {
      drawBoat(x, y, state.time);
      drawSprite(sprite, x - sprite.width / 2, y - sprite.height + 9, remote.facing);
    } else {
      ctx.fillStyle = "rgba(35,31,34,.22)";
      ctx.fillRect(Math.round(x) - 9, Math.round(y) + 11, 18, 3);
      drawSprite(sprite, x - sprite.width / 2, y - sprite.height + 4, remote.facing);
    }
    if (remote.sleeping) drawSleepZ(x, y, state.time);
  }

  function remoteAt(wx, wy) {
    for (var i = 0; i < remotes.length; i++) {
      var remote = remotes[i];
      if (Math.hypot(wx - remote.x, wy - remote.y) < 20) return remote;
    }
    return null;
  }

  function presencePayload() {
    var profile = activeProfile ? activeProfile() : null;
    if (!profile) return null;
    return {
      session: getIslandSession(),
      id: profile.id,
      name: String(profile.name || "").slice(0, 12),
      gender: profile.gender,
      lookId: profile.lookId,
      skin: profile.skin || "",
      x: Math.round(player.x),
      y: Math.round(player.y),
      facing: player.facing,
      walking: player.walking ? 1 : 0,
      sailing: player.sailing ? 1 : 0,
      sleeping: isSleeping ? 1 : 0,
      since: syncSince,
      chatSince: chatSince
    };
  }

  async function syncIsland() {
    if (syncBusy) return;
    if (!(await apiCheck())) return;
    var payload = presencePayload();
    if (!payload) return;
    syncBusy = true;
    try {
      var response = await fetch("./api/island/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      var data = await response.json();
      if (!data || !data.ok) throw new Error("bad response");
      applyRemotes(data.characters || []);
      if (typeof data.cursor === "number") syncSince = data.cursor;
      (data.events || []).forEach(handleRemoteEvent);
      applyChatMessages(data.chat || []);
      if (typeof data.chatCursor === "number") chatSince = data.chatCursor;
      applyFriendRequests(data.requests || []);
      applyNotifications(data.notifications || {});
      applyWeather(data.weather);
      if (typeof data.sleepWakeAt === "number" && data.sleepWakeAt > 0 && data.sleepWakeAt !== lastSleepWakeAt) {
        var shouldWake = isSleeping;
        lastSleepWakeAt = data.sleepWakeAt;
        if (shouldWake) playWakeUp(data.weather);
      }
      syncFailures = 0;
    } catch (error) {
      syncFailures++;
      if (syncFailures === 3) showToast("和岛上的连接有点不稳…", true);
    }
    syncBusy = false;
  }

  function startPresenceSync() {
    getIslandSession();
    if (syncTimer) return;
    syncTimer = setInterval(syncIsland, 1500);
    setTimeout(syncIsland, 400);
  }

  function stopPresenceSync() {
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
    remotes.length = 0;
  }

  function leaveIsland() {
    if (!islandSession) return;
    try {
      var blob = new Blob([JSON.stringify({ session: islandSession })], { type: "application/json" });
      navigator.sendBeacon("./api/island/leave", blob);
    } catch (error) {}
  }

  var EMOTE_VERB = {
    wave: "挥了挥手",
    heart: "比了个心",
    flower: "送了一朵花",
    hug: "抱了抱"
  };

  function interactionPartner() {
    if (!interaction) return null;
    var list = remotes.filter(function (remote) { return remote.session === interaction.partnerSession; });
    return list.length ? list[0] : null;
  }

  async function addFriend(remote) {
    if (!remote) return;
    var profile = activeProfile();
    if (!profile) return;
    hideEmoteMenu();
    if (!(await apiCheck())) { showToast("本地预览不能加好友", true); return; }
    try {
      var response = await fetch("./api/island/friend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, to: remote.id })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) throw new Error("fail");
      spawnHearts(remote.x, remote.y - 18, 4);
      if (data.already) showToast("你们已经是好友了");
      else if (data.accepted) showToast("你同意了对方的好友申请，你们成为好友了");
      else showToast("好友申请已发送，等 " + remote.name + " 同意");
    } catch (error) {
      showToast("没加成好友，再试一次", true);
    }
  }

  async function sendGiftItem(remote, itemId) {
    if (!remote) return;
    var profile = activeProfile();
    if (!profile) return;
    hideEmoteMenu();
    if (!(await apiCheck())) { showToast("本地预览不能送礼", true); return; }
    try {
      var response = await fetch("./api/island/gift-item", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, to: remote.id, item: itemId || "" })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) {
        if (data && data.error === "not_friends") showToast("要先加好友，等对方同意之后才能送礼物");
        else if (data && data.error === "no_item") showToast("储物袋里没有这个礼物了");
        else showToast("礼物没送出去，再试一次", true);
        return;
      }
      playerData = data.player || playerData;
      var px = remote.x == null ? player.x : remote.x;
      var py = remote.y == null ? player.y : remote.y;
      spawnHearts(px, py - 18, 5);
      showToast("送给 " + remote.name + " 一个" + data.item.name + "（好感 +6）");
    } catch (error) {
      showToast("礼物没送出去，再试一次", true);
    }
  }

  async function sendGift(remote, amount) {
    if (!remote) return;
    var profile = activeProfile();
    if (!profile) return;
    var coins = Math.floor(Number(amount));
    if (!Number.isFinite(coins) || coins < 1) coins = 5;
    if (coins > 9999) coins = 9999;
    hideEmoteMenu();
    if (!(await apiCheck())) { showToast("本地预览不能送礼", true); return; }
    try {
      var response = await fetch("./api/island/gift", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, to: remote.id, amount: coins })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) {
        if (data && data.error === "not_friends") showToast("要先加好友，等对方同意之后才能送钱");
        else if (data && data.error === "no_coins") showToast("贝壳币不够，你现在有 " + Number(data.coins || 0) + " 枚");
        else showToast("钱没送出去，再试一次", true);
        return;
      }
      playerData = data.player || playerData;
      var px = remote.x == null ? player.x : remote.x;
      var py = remote.y == null ? player.y : remote.y;
      spawnHearts(px, py - 18, 5);
      showToast("转给 " + remote.name + " " + data.amount + " 枚贝壳币（好感 +6）");
    } catch (error) {
      showToast("钱没送出去，再试一次", true);
    }
  }

  var seenFriendRequests = {};

  function applyNotifications(notifications) {
    var badge = byId("hud-badge");
    if (!badge) return;
    var total = Math.max(0, Number(notifications && notifications.total) || 0);
    if (total > 0) {
      badge.hidden = false;
      badge.textContent = total > 9 ? "9+" : String(total);
    } else {
      badge.hidden = true;
    }
  }

  function applyFriendRequests(list) {
    (list || []).forEach(function (request) {
      if (!request || !request.id) return;
      var key = request.id + "@" + (request.at || 0);
      if (seenFriendRequests[key]) return;
      seenFriendRequests[key] = true;
      showToast(request.name + " 想加你为好友，打开「角色」→「好友 / 私信」处理");
    });
  }

  function handleRemoteEvent(event) {
    if (!event || !event.action) return;
    if (seenEvents[event.id]) return;
    seenEvents[event.id] = true;
    if (interaction) return;
    startInteraction(event);
  }

  function startInteraction(event) {
    var mySession = getIslandSession();
    var incoming = event.toSession === mySession;
    var partnerSession = incoming ? event.fromSession : event.toSession;
    var partnerName = incoming ? (event.fromName || "对方") : (event.toName || "对方");
    interaction = {
      id: event.id,
      action: event.action,
      start: performance.now(),
      duration: Math.max(1200, Number(event.duration) || 2800),
      partnerSession: partnerSession,
      partnerName: partnerName,
      incoming: incoming,
      heartTimer: 0
    };
    player.path = [];
    player.pending = null;
    player.walking = false;
    var partner = interactionPartner();
    if (partner) {
      partner.lockedUntil = performance.now() + interaction.duration;
      var dx = player.x - partner.x;
      if (Math.abs(dx) > 1) {
        partner.facing = dx >= 0 ? 1 : -1;
        player.facing = dx >= 0 ? -1 : 1;
      }
    }
    var banner = byId("emote-banner");
    var text = byId("emote-banner-text");
    if (text) {
      var verb = EMOTE_VERB[interaction.action] || "打了招呼";
      text.textContent = incoming ? (interaction.partnerName + " 对你" + verb) : ("你向 " + interaction.partnerName + verb);
    }
    if (banner) banner.hidden = false;
    var fill = byId("emote-banner-fill");
    if (fill) fill.style.width = "100%";
    spawnHearts(partner ? partner.x : player.x, (partner ? partner.y : player.y) - 20, 5);
    hideEmoteMenu();
  }

  function endInteraction() {
    interaction = null;
    var banner = byId("emote-banner");
    if (banner) banner.hidden = true;
  }

  function updateInteraction(dt) {
    if (!interaction) return;
    var elapsed = performance.now() - interaction.start;
    var fill = byId("emote-banner-fill");
    if (fill) fill.style.width = Math.max(0, Math.round((1 - elapsed / interaction.duration) * 100)) + "%";
    interaction.heartTimer += dt;
    if (interaction.heartTimer > 0.55) {
      interaction.heartTimer = 0;
      var partner = interactionPartner();
      spawnHearts(partner ? partner.x : player.x, (partner ? partner.y : player.y) - 20, 1);
    }
    if (elapsed >= interaction.duration) endInteraction();
  }

  function drawEffectSprite(sprite, x, y, scale) {
    if (!sprite) return;
    ctx.drawImage(sprite, Math.round(x), Math.round(y), sprite.width * scale, sprite.height * scale);
  }

  function drawInteraction(ox, oy, t) {
    if (!interaction) return;
    var partner = interactionPartner();
    var lx = player.x - ox;
    var ly = player.y - oy;
    var rx = partner ? partner.x - ox : lx;
    var ry = partner ? partner.y - oy : ly;
    var elapsed = performance.now() - interaction.start;
    var bob = Math.round(Math.sin(elapsed / 140) * 2);
    var action = interaction.action;

    if (action === "wave") {
      drawEffectSprite(sprites.hand, lx - 6, ly - 42 + bob, 2);
      if (partner) drawEffectSprite(sprites.hand, rx - 6, ry - 42 - bob, 2);
      ctx.fillStyle = "#C98D94";
      for (var i = 0; i < 3; i++) {
        var ax = lx + 10 + i * 3;
        var ay = ly - 40 - i * 3 + bob;
        ctx.fillRect(Math.round(ax), Math.round(ay), 2, 1);
        ctx.fillRect(Math.round(ax), Math.round(ay - 2), 1, 1);
      }
    } else if (action === "heart") {
      for (var k = 0; k < 3; k++) {
        var p = ((elapsed / 900) + k / 3) % 1;
        var midX = (lx + rx) / 2;
        drawEffectSprite(sprites.heart, midX - 14 + Math.sin(p * Math.PI * 2) * 12, Math.min(ly, ry) - 30 - p * 44, 2);
      }
      drawEffectSprite(sprites.heart, lx - 7, ly - 40 + bob, 2);
      if (partner) drawEffectSprite(sprites.heart, rx - 7, ry - 40 - bob, 2);
    } else if (action === "flower") {
      var sender = interaction.incoming ? { x: rx, y: ry } : { x: lx, y: ly };
      var receiver = interaction.incoming ? { x: lx, y: ly } : { x: rx, y: ry };
      var progress = Math.min(1, elapsed / interaction.duration);
      var fx = sender.x + (receiver.x - sender.x) * progress;
      var fy = sender.y + (receiver.y - sender.y) * progress - Math.sin(Math.PI * progress) * 26 - 30;
      drawEffectSprite(sprites.flower, fx - 7, fy, 2);
      drawEffectSprite(sprites.flower, lx - 7, ly - 40 + bob, 1);
      if (partner) drawEffectSprite(sprites.flower, rx - 7, ry - 40 - bob, 1);
    } else if (action === "hug") {
      var hugX = (lx + rx) / 2;
      var hugY = Math.min(ly, ry) - 34;
      drawEffectSprite(sprites.heart, hugX - 21, hugY - 10 + bob, 3);
      drawEffectSprite(sprites.heart, lx - 7, ly - 40 + bob, 2);
      if (partner) drawEffectSprite(sprites.heart, rx - 7, ry - 40 - bob, 2);
    }
  }

  function bindEmoteMenu() {
    if (emoteBound) return;
    emoteBound = true;
    var menu = byId("emote-menu");
    if (!menu) return;
    menu.addEventListener("click", function (event) {
      if (!emoteTarget) return;
      var socialButton = event.target.closest ? event.target.closest("[data-social]") : null;
      if (socialButton) {
        var action = socialButton.getAttribute("data-social");
        if (action === "friend") addFriend(emoteTarget);
        else if (action === "gift") sendGift(emoteTarget);
        else if (action === "giftitem") sendGiftItem(emoteTarget);
        return;
      }
      var button = event.target.closest ? event.target.closest("[data-emote]") : null;
      if (button) {
        sendEmote(button.getAttribute("data-emote"));
        return;
      }
      if (event.target && event.target.id === "emote-close") hideEmoteMenu();
    });
  }

  function openEmoteMenu(remote) {
    if (!remote) return;
    hidePondMenu();
    emoteTarget = remote;
    var menu = byId("emote-menu");
    var title = byId("emote-title");
    if (title) title.textContent = "对 " + remote.name;
    if (menu) menu.hidden = false;
  }

  function hideEmoteMenu() {
    var menu = byId("emote-menu");
    if (menu) menu.hidden = true;
    emoteTarget = null;
  }

  async function sendEmote(action) {
    if (!emoteTarget) return;
    if (Date.now() < emoteCooldownUntil) {
      showToast("慢一点，一个一个来");
      return;
    }
    var target = emoteTarget;
    var partner = remotes.filter(function (item) { return item.session === target.session; })[0];
    if (!partner) {
      hideEmoteMenu();
      showToast("对方好像不在岛上了", true);
      return;
    }
    if (Math.hypot(player.x - partner.x, player.y - partner.y) > 210) {
      hideEmoteMenu();
      showToast("走近一点再互动");
      return;
    }
    hideEmoteMenu();
    emoteCooldownUntil = Date.now() + 2200;
    try {
      var response = await fetch("./api/island/interact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session: getIslandSession(),
          toSession: target.session,
          action: action
        })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) {
        if (data && data.error === "not_friends") showToast("先加好友，等对方同意之后再互动");
        else showToast("没送到，对方可能不在岛上了", true);
        return;
      }
      if (data.event) handleRemoteEvent(data.event);
    } catch (error) {
      showToast("没送到，对方可能不在岛上了", true);
    }
  }

  /* ------------------------------ 像素精灵 -------------------------------- */

  var BOY_ROWS_A = [
    "....HHHH....",
    "...HHHHHH...",
    "...HSSSSH...",
    "...HSESEH...",
    "...HSSSSH...",
    "....SSSS....",
    "...CCCCCC...",
    "..CCCCCCCC..",
    "..CCCCCCCC..",
    "...CCCCCC...",
    "...DDDDDD...",
    "...DD..DD...",
    "...DD..DD...",
    "...PP..PP...",
    "...BB..BB...",
    "............"
  ];

  var BOY_ROWS_B = [
    "....HHHH....",
    "...HHHHHH...",
    "...HSSSSH...",
    "...HSESEH...",
    "...HSSSSH...",
    "....SSSS....",
    "...CCCCCC...",
    "..CCCCCCCC..",
    "..CCCCCCCC..",
    "...CCCCCC...",
    "...DDDDDD...",
    "...DD..DD...",
    "..DD....DD..",
    "..PP....PP..",
    "..BB....BB..",
    "............"
  ];

  var GIRL_ROWS_A = [
    "...HHHHHH...",
    "..HHHHHHHH..",
    "..HHSSSSHH..",
    "..HHSESEHH..",
    "..HHSSSSHH..",
    "...HSSSSH...",
    "....SSSS....",
    "..CCCCCCCC..",
    ".CCCCCCCCCC.",
    "..CCCCCCCC..",
    "..DDDDDDDD..",
    "...DD..DD...",
    "...DD..DD...",
    "...PP..PP...",
    "...BB..BB...",
    "............"
  ];

  var GIRL_ROWS_B = [
    "...HHHHHH...",
    "..HHHHHHHH..",
    "..HHSSSSHH..",
    "..HHSESEHH..",
    "..HHSSSSHH..",
    "...HSSSSH...",
    "....SSSS....",
    "..CCCCCCCC..",
    ".CCCCCCCCCC.",
    "..CCCCCCCC..",
    "..DDDDDDDD..",
    "...DD..DD...",
    "..DD....DD..",
    "..PP....PP..",
    "..BB....BB..",
    "............"
  ];

  var SCHNAUZER_A = [
    "............",
    ".HH......HH.",
    "HHHH....HHHH",
    "HSSHHHHHHSSH",
    "HSESSSSSSESH",
    "HSSSSSSSSSSH",
    ".HSSSSSSSSH.",
    "..HSSSSSSHH.",
    "...SSSSSS...",
    "..HHHHHHHH..",
    ".HH..HH..HH.",
    ".H....H...H."
  ];

  var SCHNAUZER_B = [
    "............",
    ".HH......HH.",
    "HHHH....HHHH",
    "HSSHHHHHHSSH",
    "HSESSSSSSESH",
    "HSSSSSSSSSSH",
    ".HSSSSSSSSH.",
    "..HSSSSSSHH.",
    "...SSSSSS...",
    "..HHHHHHHH..",
    "..HH..HH..H.",
    "..H....H...."
  ];

  var CORGI_A = [
    "............",
    ".HH......HH.",
    ".HHH....HHH.",
    "HSSHHHHHHSSH",
    "HSESSSSSSESH",
    "HSSSSSSSSSSH",
    ".HSSSSSSSSH.",
    "..HHHHHHHH..",
    "..HH....HH..",
    "..HH....HH..",
    "..H......H..",
    "............"
  ];

  var CORGI_B = [
    "............",
    ".HH......HH.",
    ".HHH....HHH.",
    "HSSHHHHHHSSH",
    "HSESSSSSSESH",
    "HSSSSSSSSSSH",
    ".HSSSSSSSSH.",
    "..HHHHHHHH..",
    "..HH....HH..",
    "..HH....HH..",
    ".HH......HH.",
    "............"
  ];

  var TUSONG_A = [
    "..HHHHHHHH..",
    ".HHSSSSSSHH.",
    ".HSSSSSSSSH.",
    ".HSSESSSESH.",
    ".HSSSSSSSSH.",
    ".HHSSSSSSHH.",
    "..HHHHHHHH..",
    "..HHHHHHHH..",
    ".HH..HH..HH.",
    ".H....H...H.",
    "............",
    "............"
  ];

  var TUSONG_B = [
    "..HHHHHHHH..",
    ".HHSSSSSSHH.",
    ".HSSSSSSSSH.",
    ".HSSESSSESH.",
    ".HSSSSSSSSH.",
    ".HHSSSSSSHH.",
    "..HHHHHHHH..",
    "..HHHHHHHH..",
    "..HH....HH..",
    "..HH....HH..",
    "...H....H...",
    "............"
  ];

  var sprites = {};

  function makeSprite(rows, palette) {
    var w = 0;
    rows.forEach(function (r) { w = Math.max(w, r.length); });
    var c = document.createElement("canvas");
    c.width = w;
    c.height = rows.length;
    var g = c.getContext("2d");
    for (var y = 0; y < rows.length; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        var ch = rows[y][x];
        if (ch === "." || ch === " ") continue;
        g.fillStyle = palette[ch] || "#000";
        g.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  function buildSprites() {
    var looks = (C.character && C.character.looks) || {};
    sprites.characters = {};
    ["boy", "girl"].forEach(function (gender) {
      (looks[gender] || []).forEach(function (look) {
        var palette = {
          H: look.hair,
          S: look.skin,
          E: PAL.ink2,
          C: look.cloth,
          D: look.clothDark,
          P: look.pants,
          B: look.boots
        };
        sprites.characters[look.id] = [
          makeSprite(gender === "boy" ? BOY_ROWS_A : GIRL_ROWS_A, palette),
          makeSprite(gender === "boy" ? BOY_ROWS_B : GIRL_ROWS_B, palette)
        ];
      });
    });

    var schnauzerPal = { H: "#8C8C8C", S: "#DDDDDD", E: PAL.ink2 };
    var corgiPal = { H: "#E3A35C", S: "#F6E7D2", E: PAL.ink2 };
    var tusongPal = { H: "#C99B72", S: "#F3E3C8", E: PAL.ink2 };
    sprites.pets = {
      schnauzer: [makeSprite(SCHNAUZER_A, schnauzerPal), makeSprite(SCHNAUZER_B, schnauzerPal)],
      corgi: [makeSprite(CORGI_A, corgiPal), makeSprite(CORGI_B, corgiPal)],
      tusong: [makeSprite(TUSONG_A, tusongPal), makeSprite(TUSONG_B, tusongPal)]
    };

    sprites.heart = makeSprite([
      ".XX.XX.",
      "XXXXXXX",
      "XXXXXXX",
      ".XXXXX.",
      "..XXX..",
      "...X..."
    ], { X: "#E87A8A" });
    sprites.flower = makeSprite([
      "..P.P..",
      ".PPPPP.",
      "PPGYPPP",
      "PPGYPPP",
      ".PPPPP.",
      "..P.P..",
      "...G..."
    ], { P: "#E8A0B0", G: "#6E8F5E", Y: "#FFD98A" });
    sprites.hand = makeSprite([
      "..SS...",
      ".SSSS..",
      "SSSSSS.",
      "SSSSSS.",
      "SSSSS..",
      ".SSS...",
      ".SS...."
    ], { S: "#F2C9A8" });
  }

  /* ------------------------------ 照片皮肤 -------------------------------- */

  var customSpriteCache = {};

  function hex12ToColor(code) {
    if (!/^[0-9a-fA-F]{3}$/.test(code)) return "#E8C6C9";
    return "#" + code.split("").map(function (ch) {
      return (parseInt(ch, 16) * 17).toString(16).padStart(2, "0");
    }).join("");
  }

  function parseCustomSkin(skin) {
    if (typeof skin !== "string" || !skin || skin.length > 512) return null;
    var parts = skin.split("|");
    if (parts.length !== 8 || parts[0] !== "v1") return null;
    for (var i = 1; i < 7; i++) {
      if (!/^[0-9a-fA-F]{6}$/.test(parts[i])) return null;
    }
    if (!/^[0-9a-fA-F]{144}$/.test(parts[7])) return null;
    var face = [];
    for (var p = 0; p < 48; p++) face.push(hex12ToColor(parts[7].substr(p * 3, 3)));
    return {
      hair: "#" + parts[1].toLowerCase(),
      skin: "#" + parts[2].toLowerCase(),
      cloth: "#" + parts[3].toLowerCase(),
      clothDark: "#" + parts[4].toLowerCase(),
      pants: "#" + parts[5].toLowerCase(),
      boots: "#" + parts[6].toLowerCase(),
      face: face
    };
  }

  function buildCustomSkinSprite(gender, frame, data) {
    var rows = gender === "girl"
      ? (frame ? GIRL_ROWS_B : GIRL_ROWS_A)
      : (frame ? BOY_ROWS_B : BOY_ROWS_A);
    var palette = {
      H: data.hair,
      S: data.skin,
      E: PAL.ink2,
      C: data.cloth,
      D: data.clothDark,
      P: data.pants,
      B: data.boots
    };
    var canvas = makeSprite(rows, palette);
    var g = canvas.getContext("2d");
    g.imageSmoothingEnabled = false;
    for (var fy = 0; fy < 6; fy++) {
      for (var fx = 0; fx < 8; fx++) {
        var tx = 2 + fx;
        var ty = 1 + fy;
        var row = rows[ty] || "";
        if (row.charAt(tx) === "." || row.charAt(tx) === "") continue;
        g.fillStyle = data.face[fy * 8 + fx];
        g.fillRect(tx, ty, 1, 1);
      }
    }
    return canvas;
  }

  function spriteSetFor(gender, lookId, skin) {
    var data = parseCustomSkin(skin);
    if (data) {
      var key = (gender === "girl" ? "girl" : "boy") + "|" + skin;
      if (!customSpriteCache[key]) {
        customSpriteCache[key] = [
          buildCustomSkinSprite(gender, 0, data),
          buildCustomSkinSprite(gender, 1, data)
        ];
      }
      return customSpriteCache[key];
    }
    var set = sprites.characters ? sprites.characters[lookId] : null;
    if (!set) {
      var keys = sprites.characters ? Object.keys(sprites.characters) : [];
      set = keys.length ? sprites.characters[keys[0]] : null;
    }
    return set;
  }

  function skinHexPart(r, g, b) {
    return [r, g, b].map(function (v) {
      v = Math.max(0, Math.min(255, Math.round(v)));
      return v.toString(16).padStart(2, "0");
    }).join("");
  }

  function shadeSkinColor(rgb, factor) {
    return {
      r: Math.round(rgb.r * factor),
      g: Math.round(rgb.g * factor),
      b: Math.round(rgb.b * factor)
    };
  }

  function generateSkinFromImage(img, cropMode) {
    var width = img.naturalWidth || img.width;
    var height = img.naturalHeight || img.height;
    if (!width || !height) return "";
    var side = Math.min(width, height) * 0.72;
    var cx;
    if (cropMode === "left") cx = width * 0.02;
    else if (cropMode === "right") cx = width - side - width * 0.02;
    else cx = (width - side) / 2;
    cx = Math.max(0, Math.min(width - side, cx));
    var cy = Math.max(0, height * 0.06);
    if (cy + side > height) cy = Math.max(0, height - side);

    var faceCanvas = document.createElement("canvas");
    faceCanvas.width = 8;
    faceCanvas.height = 6;
    var fg = faceCanvas.getContext("2d");
    fg.imageSmoothingEnabled = true;
    fg.drawImage(img, cx, cy, side, side * 0.75, 0, 0, 8, 6);
    var faceData = fg.getImageData(0, 0, 8, 6).data;
    var faceHex = "";
    for (var i = 0; i < faceData.length; i += 4) {
      faceHex += [faceData[i], faceData[i + 1], faceData[i + 2]].map(function (v) {
        return Math.floor(v / 16).toString(16);
      }).join("");
    }

    var work = document.createElement("canvas");
    work.width = 32;
    work.height = 24;
    var wg = work.getContext("2d");
    wg.imageSmoothingEnabled = true;
    wg.drawImage(img, 0, 0, 32, 24);
    var wd = wg.getImageData(0, 0, 32, 24).data;

    function avgRect(x0, y0, x1, y1) {
      var r = 0, g = 0, b = 0, count = 0;
      var sx = Math.floor(x0 * 32), ex = Math.max(sx + 1, Math.floor(x1 * 32));
      var sy = Math.floor(y0 * 24), ey = Math.max(sy + 1, Math.floor(y1 * 24));
      for (var yy = sy; yy < ey; yy++) {
        for (var xx = sx; xx < ex; xx++) {
          var idx = (yy * 32 + xx) * 4;
          r += wd[idx]; g += wd[idx + 1]; b += wd[idx + 2]; count++;
        }
      }
      if (!count) return { r: 240, g: 210, b: 180 };
      return { r: r / count, g: g / count, b: b / count };
    }

    var hair = avgRect(0.28, 0.01, 0.72, 0.14);
    var skin = avgRect(0.38, 0.32, 0.62, 0.52);
    var cloth = avgRect(0.20, 0.78, 0.80, 0.98);
    if (!cloth || (cloth.r + cloth.g + cloth.b < 90)) cloth = { r: 120, g: 130, b: 160 };
    if (Math.abs(cloth.r - skin.r) + Math.abs(cloth.g - skin.g) + Math.abs(cloth.b - skin.b) < 40) {
      cloth = { r: Math.max(50, cloth.r * 0.6), g: Math.max(60, cloth.g * 0.7), b: Math.min(220, cloth.b * 0.8 + 30) };
    }
    var clothDark = shadeSkinColor(cloth, 0.78);
    var pants = shadeSkinColor(cloth, 0.58);
    var boots = shadeSkinColor(cloth, 0.4);
    return "v1|" + skinHexPart(hair.r, hair.g, hair.b) + "|" + skinHexPart(skin.r, skin.g, skin.b) + "|" +
      skinHexPart(cloth.r, cloth.g, cloth.b) + "|" + skinHexPart(clothDark.r, clothDark.g, clothDark.b) + "|" +
      skinHexPart(pants.r, pants.g, pants.b) + "|" + skinHexPart(boots.r, boots.g, boots.b) + "|" + faceHex;
  }

  function paintSkinFace(canvasEl, skin) {
    var data = parseCustomSkin(skin);
    if (!data || !canvasEl) return;
    var g = canvasEl.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvasEl.width, canvasEl.height);
    var scale = Math.max(1, Math.floor(Math.min(canvasEl.width / 8, canvasEl.height / 6)));
    var ox = Math.floor((canvasEl.width - 8 * scale) / 2);
    var oy = Math.floor((canvasEl.height - 6 * scale) / 2);
    data.face.forEach(function (color, index) {
      g.fillStyle = color;
      g.fillRect(ox + (index % 8) * scale, oy + Math.floor(index / 8) * scale, scale, scale);
    });
  }

  function paintSkinBody(canvasEl, gender, lookId, skin) {
    var set = spriteSetFor(gender, lookId, skin);
    if (!set || !canvasEl) return;
    var g = canvasEl.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvasEl.width, canvasEl.height);
    var sprite = set[0];
    var scale = Math.max(1, Math.floor(Math.min(canvasEl.width / sprite.width, canvasEl.height / sprite.height)));
    var w = sprite.width * scale, h = sprite.height * scale;
    g.drawImage(sprite, Math.floor((canvasEl.width - w) / 2), Math.floor((canvasEl.height - h) / 2), w, h);
  }

  function avatarSprite(frame) {
    var profile = activeProfile ? activeProfile() : null;
    if (!profile) return null;
    var set = spriteSetFor(profile.gender, profile.lookId, profile.skin);
    return set ? set[frame % 2] : null;
  }

  function drawSprite(sprite, x, y, facing) {
    x = Math.round(x);
    y = Math.round(y);
    if (facing < 0) {
      ctx.save();
      ctx.translate(x + sprite.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(sprite, 0, y);
      ctx.restore();
    } else {
      ctx.drawImage(sprite, x, y);
    }
  }

  /* ------------------------------ 建筑绘制 -------------------------------- */

  var DIGITS = {
    "0": ["111", "101", "101", "101", "111"],
    "1": ["010", "110", "010", "010", "111"],
    "2": ["111", "001", "111", "100", "111"],
    "3": ["111", "001", "111", "001", "111"],
    "4": ["101", "101", "111", "001", "001"],
    "5": ["111", "100", "111", "001", "111"],
    "6": ["111", "100", "111", "101", "111"],
    "9": ["111", "101", "111", "001", "111"]
  };

  function drawPixelText(c, text, x, y, scale, color) {
    c.fillStyle = color;
    var cx = x;
    for (var i = 0; i < text.length; i++) {
      var glyph = DIGITS[text.charAt(i)];
      if (!glyph) { cx += scale * 4; continue; }
      for (var gy = 0; gy < glyph.length; gy++) {
        for (var gx = 0; gx < glyph[gy].length; gx++) {
          if (glyph[gy][gx] === "1") c.fillRect(cx + gx * scale, y + gy * scale, scale, scale);
        }
      }
      cx += scale * 4;
    }
  }

  function drawHouse(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    rect(c, x + 2, y + h - 14, w - 4, 12, "rgba(75,58,58,.18)");
    rect(c, x + 4, y + 22, w - 8, h - 8, PAL.cream);
    rect(c, x + 4, y + 22, w - 8, 4, PAL.pink);

    // 屋顶
    for (var i = 0; i < 7; i++) {
      rect(c, x + 2 + i * 2, y + 20 - i * 3, w - 4 - i * 4, 4, i % 2 === 0 ? PAL.rose : PAL.rose2);
    }
    rect(c, x + w - 20, y + 2, 8, 14, PAL.brown);
    rect(c, x + w - 18, y + 0, 4, 3, PAL.brown2);

    // 门窗
    rect(c, x + 20, y + 34, 14, 30, PAL.brown2);
    rect(c, x + 22, y + 36, 10, 28, PAL.brown);
    rect(c, x + 33, y + 38, 2, 2, PAL.gold);
    rect(c, x + 10, y + 34, 10, 10, PAL.glass);
    rect(c, x + 9, y + 33, 12, 2, PAL.ink);
    rect(c, x + 45, y + 34, 10, 10, PAL.glass);
    rect(c, x + 44, y + 33, 12, 2, PAL.ink);
    rect(c, x + 10, y + 45, 10, 3, PAL.pink);
    rect(c, x + 45, y + 45, 10, 3, PAL.pink);
    c.fillStyle = PAL.rose;
    for (var f = 0; f < 4; f++) c.fillRect(x + 11 + f * 2, y + 44, 2, 1);

    lights.push({ x: x + 15, y: y + 39, r: 13 });
    lights.push({ x: x + 50, y: y + 39, r: 13 });
    lights.push({ x: x + 27, y: y + 30, r: 10 });
  }

  function drawStudio(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    rect(c, x + 2, y + h - 12, w - 4, 10, "rgba(75,58,58,.18)");
    rect(c, x + 4, y + 16, w - 8, h - 12, PAL.paper);
    rect(c, x + 4, y + 16, w - 8, 3, PAL.pink);

    // 屋顶 + 相机招牌
    rect(c, x + 2, y + 8, w - 4, 8, PAL.rose);
    rect(c, x + 2, y + 8, w - 4, 2, PAL.rose2);
    rect(c, x + w / 2 - 14, y - 6, 28, 14, PAL.ink);
    rect(c, x + w / 2 - 10, y - 2, 6, 6, PAL.glass);
    rect(c, x + w / 2 - 1, y - 4, 8, 9, PAL.ink2);
    c.fillStyle = PAL.gold;
    c.fillRect(x + w / 2 + 9, y - 4, 3, 3);

    // 门 + 橱窗
    rect(c, x + 16, y + 30, 14, 26, PAL.brown2);
    rect(c, x + 18, y + 32, 10, 24, PAL.brown);
    rect(c, x + 33, y + 30, 18, 18, PAL.glass);
    rect(c, x + 32, y + 29, 20, 2, PAL.ink);
    rect(c, x + 35, y + 33, 6, 5, PAL.pink);
    rect(c, x + 43, y + 33, 6, 5, PAL.pink);
    rect(c, x + 4, y + 28, 8, 20, PAL.cream);
    rect(c, x + 5, y + 30, 6, 6, PAL.glass);
    rect(c, x + 5, y + 38, 6, 6, PAL.glass);

    lights.push({ x: x + w / 2, y: y + 4, r: 12 });
    lights.push({ x: x + 40, y: y + 39, r: 12 });
  }

  function drawCinema(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    rect(c, x + 2, y + h - 10, w - 4, 8, "rgba(75,58,58,.2)");
    rect(c, x + 4, y + 18, w - 8, h - 14, "#8C5C5C");
    rect(c, x + 4, y + 18, w - 8, 3, PAL.rose2);

    // 门脸
    rect(c, x + 6, y + 6, w - 12, 14, PAL.ink);
    for (var i = 0; i < 7; i++) {
      rect(c, x + 10 + i * 10, y + 9, 4, 4, i % 2 === 0 ? PAL.gold : PAL.rose);
    }
    rect(c, x + w / 2 - 16, y + 22, 32, 28, PAL.ink2);
    rect(c, x + w / 2 - 13, y + 25, 26, 25, "#C95F63");
    rect(c, x + w / 2 - 13, y + 25, 26, 2, PAL.gold);
    rect(c, x + w / 2 - 10, y + 30, 20, 18, "#A94B50");
    // 胶片盘
    rect(c, x + 12, y + 26, 14, 14, PAL.ink);
    rect(c, x + 15, y + 29, 8, 8, PAL.paper);
    rect(c, x + 18, y + 32, 2, 2, PAL.ink);
    rect(c, x + w - 28, y + 26, 14, 14, PAL.ink);
    rect(c, x + w - 25, y + 29, 8, 8, PAL.paper);
    rect(c, x + w - 22, y + 32, 2, 2, PAL.ink);

    lights.push({ x: x + w / 2, y: y + 14, r: 16 });
    lights.push({ x: x + w / 2, y: y + 40, r: 14 });
  }

  function drawLighthouse(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;
    var cx = x + w / 2;

    rect(c, x + 2, y + h - 14, w - 4, 12, "rgba(75,58,58,.18)");
    // 塔身
    for (var i = 0; i < 5; i++) {
      rect(c, cx - 10 + i, y + 20 + i * 11, 20 - i * 2, 12, i % 2 === 0 ? PAL.cream : PAL.rose);
    }
    // 基座石
    rect(c, cx - 12, y + h - 16, 24, 12, "#B9A78F");
    rect(c, cx - 12, y + h - 16, 24, 3, "#CDBBA1");
    // 灯室
    rect(c, cx - 12, y + 10, 24, 12, PAL.ink);
    rect(c, cx - 9, y + 12, 18, 8, PAL.glass);
    rect(c, cx - 10, y + 6, 20, 4, PAL.rose2);
    rect(c, cx - 2, y - 4, 4, 10, PAL.ink);
    rect(c, cx - 6, y + 4, 12, 3, PAL.rose2);
    // 门
    rect(c, cx - 5, y + h - 18, 10, 16, PAL.brown2);
    rect(c, cx - 4, y + h - 16, 8, 14, PAL.brown);
    // 光束位置
    lights.push({ x: cx, y: y + 16, r: 22, beam: true });
  }

  function drawBooth(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    rect(c, x + 2, y + h - 10, w - 4, 8, "rgba(75,58,58,.18)");
    rect(c, x + 4, y + 14, w - 8, h - 12, PAL.wood3);
    rect(c, x + 4, y + 14, w - 8, 3, PAL.wood2);
    rect(c, x + 2, y + 8, w - 4, 7, PAL.rose);
    rect(c, x + 2, y + 8, w - 4, 2, PAL.rose2);
    rect(c, x + 12, y + 22, 16, 10, PAL.ink);
    rect(c, x + 14, y + 24, 12, 6, PAL.gold);
    rect(c, x + 18, y + 26, 4, 2, PAL.ink2);
    rect(c, x + 34, y + 20, 6, 14, PAL.brown2);
    // 小旗
    rect(c, x + w - 10, y - 10, 2, 18, PAL.ink);
    rect(c, x + w - 8, y - 10, 10, 7, PAL.pink);

    lights.push({ x: x + 20, y: y + 26, r: 11 });
  }

  function drawGarden(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    // 左边：藤蔓拱门
    rect(c, x + 5, y + 22, 4, h - 24, PAL.rose2);
    rect(c, x + 23, y + 22, 4, h - 24, PAL.rose2);
    rect(c, x + 4, y + 15, 24, 7, PAL.green2);
    rect(c, x + 7, y + 11, 18, 6, PAL.green);
    for (var i = 0; i < 4; i++) rect(c, x + 7 + i * 5, y + 13 + (i % 2) * 2, 2, 2, PAL.pink);

    // 右边：挂星的大树
    var tx = x + 47;
    rect(c, tx - 3, y + 30, 6, 18, PAL.brown2);
    rect(c, tx - 2, y + 30, 4, 18, PAL.brown);
    rect(c, tx - 17, y + 20, 34, 15, PAL.green2);
    rect(c, tx - 13, y + 13, 26, 12, PAL.green);
    rect(c, tx - 8, y + 7, 16, 10, "#86A970");
    var stars = [[tx - 10, y + 17], [tx + 1, y + 12], [tx + 9, y + 20], [tx - 3, y + 25]];
    stars.forEach(function (p) {
      rect(c, p[0], p[1], 3, 3, PAL.gold);
      rect(c, p[0] + 1, p[1] - 2, 1, 2, PAL.gold);
      rect(c, p[0] + 1, p[1] + 3, 1, 2, PAL.gold);
      rect(c, p[0] - 2, p[1] + 1, 2, 1, PAL.gold);
      rect(c, p[0] + 3, p[1] + 1, 2, 1, PAL.gold);
      lights.push({ x: p[0] + 1, y: p[1] + 1, r: 8 });
    });

    // 长椅
    rect(c, x + 7, y + h - 14, 18, 3, PAL.wood);
    rect(c, x + 7, y + h - 11, 3, 7, PAL.wood2);
    rect(c, x + 22, y + h - 11, 3, 7, PAL.wood2);
    rect(c, x + 7, y + h - 19, 18, 3, PAL.wood3);
    rect(c, x + 8, y + h - 21, 2, 3, PAL.wood2);
    rect(c, x + 22, y + h - 21, 2, 3, PAL.wood2);
  }

  function drawSleepHouse(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    rect(c, x + 2, y + h - 12, w - 4, 10, "rgba(75,58,58,.18)");
    rect(c, x + 4, y + 18, w - 8, h - 12, PAL.cream);
    rect(c, x + 4, y + 18, w - 8, 3, PAL.pink);

    // 屋顶
    for (var i = 0; i < 6; i++) {
      rect(c, x + 2 + i * 3, y + 16 - i * 3, w - 4 - i * 6, 4, i % 2 === 0 ? PAL.rose2 : PAL.rose);
    }
    rect(c, x + w - 16, y + 2, 7, 13, PAL.brown2);
    rect(c, x + w - 14, y + 0, 3, 3, PAL.brown);

    // 门
    rect(c, x + 22, y + 32, 14, 27, PAL.brown2);
    rect(c, x + 24, y + 34, 10, 25, PAL.brown);
    rect(c, x + 34, y + 40, 2, 2, PAL.gold);

    // 月亮窗
    rect(c, x + 8, y + 30, 12, 12, PAL.ink2);
    rect(c, x + 10, y + 32, 8, 8, PAL.glass);
    rect(c, x + 11, y + 33, 3, 3, "#FFF3C4");
    rect(c, x + 16, y + 36, 2, 2, "#FFF3C4");

    // 招牌上的 Z
    rect(c, x + 35, y + 11, 14, 8, PAL.ink);
    c.fillStyle = PAL.gold;
    c.fillRect(x + 38, y + 13, 2, 2);
    c.fillRect(x + 42, y + 13, 2, 2);
    c.fillRect(x + 44, y + 12, 2, 2);

    lights.push({ x: x + 14, y: y + 36, r: 11 });
    lights.push({ x: x + 29, y: y + 31, r: 9 });
  }

  function drawShop(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    rect(c, x + 2, y + h - 10, w - 4, 8, "rgba(75,58,58,.18)");
    rect(c, x + 4, y + 14, w - 8, h - 12, PAL.paper);
    // 条纹雨棚
    for (var i = 0; i < 6; i++) rect(c, x + 4 + i * 7, y + 8, 6, 6, i % 2 === 0 ? PAL.rose : PAL.paper);
    rect(c, x + 3, y + 6, w - 6, 3, PAL.rose2);
    // 招牌
    rect(c, x + 9, y - 1, w - 18, 7, PAL.brown);
    rect(c, x + 11, y + 1, w - 22, 3, PAL.gold);
    // 门与橱窗
    rect(c, x + w / 2 - 6, y + 26, 12, 22, PAL.brown2);
    rect(c, x + w / 2 - 4, y + 28, 8, 20, PAL.brown);
    rect(c, x + 7, y + 26, 13, 12, PAL.glass);
    rect(c, x + 6, y + 25, 15, 2, PAL.ink);
    rect(c, x + w - 20, y + 26, 12, 18, PAL.cream);
    rect(c, x + w - 19, y + 28, 10, 5, PAL.pink);
    rect(c, x + w - 19, y + 35, 10, 5, PAL.gold);
    // 小金币标记
    rect(c, x + w / 2 - 3, y + 16, 6, 6, PAL.gold);
    rect(c, x + w / 2 - 1, y + 18, 2, 2, PAL.brown2);
  }

  function drawBlessingWall(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    rect(c, x + 2, y + h - 10, w - 4, 8, "rgba(75,58,58,.18)");
    // 石墙
    rect(c, x + 2, y + 10, w - 4, h - 16, "#CDBBA1");
    rect(c, x + 2, y + 10, w - 4, 2, "#E0CFB6");
    for (var i = 0; i < 4; i++) rect(c, x + 6 + i * 10, y + 16, 8, 1, "#B9A78F");
    rect(c, x + 2, y + 24, w - 4, 2, "#B9A78F");
    // 木顶
    rect(c, x + 1, y + 4, w - 2, 7, PAL.brown);
    rect(c, x + 1, y + 4, w - 2, 2, PAL.wood3);
    rect(c, x + 4, y + 1, 3, 4, PAL.brown2);
    rect(c, x + w - 7, y + 1, 3, 4, PAL.brown2);
    // 便签
    var notes = [
      [x + 7, y + 13, PAL.pink],
      [x + 19, y + 12, PAL.gold],
      [x + 31, y + 14, "#CFE6C4"],
      [x + 11, y + 20, PAL.paper],
      [x + 27, y + 20, "#CFE8F0"]
    ];
    notes.forEach(function (n) {
      rect(c, n[0], n[1], 7, 5, n[2]);
      rect(c, n[0] + 1, n[1] + 1, 5, 1, "rgba(75,58,58,.25)");
      rect(c, n[0] + 1, n[1] + 3, 4, 1, "rgba(75,58,58,.25)");
    });
    // 小爱心
    rect(c, x + w / 2 - 2, y + 8, 4, 3, PAL.rose);
  }

  function drawSign(c, b) {
    var x = b.x * TILE;
    var y = b.y * TILE;
    var w = b.w * TILE;
    var h = b.h * TILE;

    rect(c, x + 2, y + h - 8, w - 4, 6, "rgba(75,58,58,.16)");
    rect(c, x + 4, y + 6, 6, h - 6, PAL.wood2);
    rect(c, x + w - 10, y + 6, 6, h - 6, PAL.wood2);
    rect(c, x + 2, y + 2, w - 4, 16, PAL.wood);
    rect(c, x + 2, y + 2, w - 4, 2, PAL.wood3);
    drawPixelText(c, "600", x + 9, y + 5, 2, PAL.ink);
    // 信箱
    rect(c, x + w - 16, y + h - 12, 10, 8, PAL.rose2);
    rect(c, x + w - 16, y + h - 12, 10, 2, PAL.rose);
    rect(c, x + w - 13, y + h - 15, 2, 4, PAL.ink);
    lights.push({ x: x + w - 11, y: y + h - 12, r: 8 });
  }

  /* ------------------------------ 世界预渲染 ------------------------------ */

  function drawGroundTile(c, x, y, type) {
    var px0 = x * TILE;
    var py0 = y * TILE;
    var h = hash(x, y, 2);

    if (type === T.DEEP) {
      rect(c, px0, py0, TILE, TILE, PAL.deep);
      if (h > 0.82) {
        rect(c, px0 + 4, py0 + 6, 6, 1, PAL.deep2);
        rect(c, px0 + 10, py0 + 11, 4, 1, PAL.deep2);
      }
    } else if (type === T.SEA) {
      rect(c, px0, py0, TILE, TILE, PAL.sea);
      if (h > 0.7) rect(c, px0 + 3, py0 + 5, 7, 1, PAL.sea2);
      if (h > 0.9) rect(c, px0 + 9, py0 + 12, 4, 1, PAL.foam);
    } else if (type === T.SHALLOW) {
      rect(c, px0, py0, TILE, TILE, PAL.shallow);
      if (h > 0.62) rect(c, px0 + 4, py0 + 8, 6, 1, PAL.foam);
    } else if (type === T.SAND) {
      rect(c, px0, py0, TILE, TILE, h > 0.5 ? PAL.sand : PAL.sand3);
      if (h > 0.8) rect(c, px0 + 5, py0 + 6, 2, 1, PAL.sand2);
      if (h > 0.9) rect(c, px0 + 11, py0 + 12, 2, 1, PAL.sand2);
    } else if (type === T.GRASS || type === T.GRASS2) {
      rect(c, px0, py0, TILE, TILE, type === T.GRASS ? PAL.grass : PAL.grass2);
      if (h > 0.62) {
        rect(c, px0 + 4, py0 + 7, 2, 1, PAL.grassDark);
        rect(c, px0 + 11, py0 + 12, 2, 1, PAL.grassDark);
      }
      if (h > 0.88) rect(c, px0 + 7, py0 + 3, 1, 2, PAL.grass3);
    } else if (type === T.PATH) {
      rect(c, px0, py0, TILE, TILE, h > 0.5 ? PAL.path : PAL.sand3);
      if (h > 0.7) rect(c, px0 + 4, py0 + 5, 2, 1, PAL.path2);
      if (h > 0.85) rect(c, px0 + 10, py0 + 11, 2, 1, PAL.path2);
    } else if (type === T.POND) {
      rect(c, px0, py0, TILE, TILE, h > 0.5 ? PAL.pond : PAL.pond2);
      if (h > 0.6) rect(c, px0 + 4, py0 + 6, 5, 1, PAL.foam);
    } else if (type === T.DOCK) {
      rect(c, px0, py0, TILE, TILE, PAL.wood);
      rect(c, px0, py0 + 4, TILE, 1, PAL.wood2);
      rect(c, px0, py0 + 10, TILE, 1, PAL.wood2);
      rect(c, px0 + 7, py0 + 1, 1, 3, PAL.wood3);
      rect(c, px0 + 3, py0 + 7, 1, 3, PAL.wood3);
    }
  }

  function renderWorld() {
    worldCanvas.width = WORLD_W;
    worldCanvas.height = WORLD_H;
    worldCtx.imageSmoothingEnabled = false;

    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        drawGroundTile(worldCtx, x, y, terrain[y * COLS + x]);
      }
    }

    // 池塘边与海岸线描边
    for (var y2 = 0; y2 < ROWS; y2++) {
      for (var x2 = 0; x2 < COLS; x2++) {
        var type = terrain[y2 * COLS + x2];
        var below = tileAt(x2, y2 + 1);
        if (type === T.SAND && isWater(below)) rect(worldCtx, x2 * TILE, y2 * TILE + 12, TILE, 4, PAL.sand2);
        if (type === T.POND && tileAt(x2, y2 - 1) !== T.POND) rect(worldCtx, x2 * TILE, y2 * TILE, TILE, 2, PAL.foam);
      }
    }

    // 装饰 + 建筑按 y 排序
    var drawables = decos.slice();
    buildings.forEach(function (b) {
      drawables.push({ type: "building", y: (b.y + b.h) * TILE - 1, b: b });
    });
    drawables.sort(function (a, b) { return a.y - b.y; });

    drawables.forEach(function (d) {
      if (d.type === "building") {
        d.b.draw(worldCtx, d.b);
      } else if (d.type === "tree") {
        drawTree(worldCtx, d.x, d.y);
      } else if (d.type === "bush") {
        drawBush(worldCtx, d.x, d.y);
      } else if (d.type === "flower") {
        drawFlower(worldCtx, d.x, d.y, d.color);
      } else if (d.type === "rock") {
        drawRock(worldCtx, d.x, d.y);
      } else if (d.type === "lamp") {
        drawLamp(worldCtx, d.x, d.y);
      }
    });

    // 码头边的小船
    var bx = 30 * TILE + 8, by = 39 * TILE;
    rect(worldCtx, bx - 14, by + 2, 28, 8, PAL.brown);
    rect(worldCtx, bx - 10, by, 20, 4, PAL.brown2);
    rect(worldCtx, bx + 4, by - 8, 2, 10, PAL.wood2);
    rect(worldCtx, bx + 6, by - 8, 7, 5, PAL.paper);
  }

  function drawTree(c, x, y) {
    rect(c, x - 3, y - 8, 6, 10, PAL.brown2);
    rect(c, x - 2, y - 8, 4, 10, PAL.brown);
    rect(c, x - 11, y - 22, 22, 14, PAL.green2);
    rect(c, x - 8, y - 27, 16, 10, PAL.green);
    rect(c, x - 5, y - 30, 10, 6, "#8FB07A");
    rect(c, x - 6, y - 20, 4, 4, PAL.green2);
  }

  function drawBush(c, x, y) {
    rect(c, x - 8, y - 7, 16, 8, PAL.green2);
    rect(c, x - 6, y - 10, 12, 6, PAL.green);
    rect(c, x - 3, y - 12, 6, 4, "#8FB07A");
  }

  function drawFlower(c, x, y, color) {
    rect(c, x, y + 2, 1, 3, PAL.grassDark);
    rect(c, x - 1, y, 3, 2, color);
    rect(c, x, y - 1, 1, 1, PAL.gold);
  }

  function drawRock(c, x, y) {
    rect(c, x - 6, y - 4, 12, 7, "#B9A78F");
    rect(c, x - 4, y - 7, 8, 4, "#CDBBA1");
    rect(c, x - 6, y + 2, 12, 2, "#94836D");
  }

  function drawLamp(c, x, y) {
    rect(c, x - 1, y - 18, 2, 18, PAL.ink);
    rect(c, x - 4, y - 22, 8, 5, PAL.ink);
    rect(c, x - 3, y - 21, 6, 3, PAL.gold);
    rect(c, x - 2, y - 19, 4, 1, PAL.white);
  }

  /* ------------------------------ 相机 / 视图 ------------------------------ */

  function resize() {
    var w = window.innerWidth || 400;
    var h = window.innerHeight || 700;
    var pixel = w < 700 ? 2 : 3;
    view.pixel = pixel;
    view.w = Math.max(160, Math.round(w / pixel));
    view.h = Math.max(240, Math.round(h / pixel));
    canvas.width = view.w;
    canvas.height = view.h;
    ctx.imageSmoothingEnabled = false;
    clampCam();
  }

  function clampCam() {
    var maxX = WORLD_W - view.w;
    var maxY = WORLD_H - view.h;
    cam.x = maxX <= 0 ? (WORLD_W - view.w) / 2 : clamp(cam.x, 0, maxX);
    cam.y = maxY <= 0 ? (WORLD_H - view.h) / 2 : clamp(cam.y, 0, maxY);
  }

  function cameraOffset() {
    var ox = view.w >= WORLD_W ? -Math.floor((view.w - WORLD_W) / 2) : Math.round(cam.x);
    var oy = view.h >= WORLD_H ? -Math.floor((view.h - WORLD_H) / 2) : Math.round(cam.y);
    return { x: ox, y: oy };
  }

  function updateCamera(dt) {
    var tx = player.x - view.w / 2 + 8;
    var ty = player.y - view.h / 2 - 6;
    var k = Math.min(1, dt * 6);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    clampCam();
  }

  /* ------------------------------ 寻路 ------------------------------------ */

  function islandWalkFn(mode) {
    if (mode === "land") return walkableLandTile;
    if (mode === "water") return walkableWaterTile;
    if (mode === "player") return canPlayerWalkTile;
    return walkableTile;
  }

  function nearestWalkable(x, y, mode) {
    var canWalk = islandWalkFn(mode);
    if (canWalk(x, y)) return { x: x, y: y };
    for (var r = 1; r <= 5; r++) {
      for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          if (canWalk(x + dx, y + dy)) return { x: x + dx, y: y + dy };
        }
      }
    }
    return null;
  }

  function findPath(sx, sy, tx, ty, mode) {
    var canWalk = islandWalkFn(mode);
    var target = nearestWalkable(tx, ty, mode);
    if (!target || !canWalk(sx, sy)) return [];
    tx = target.x;
    ty = target.y;
    if (sx === tx && sy === ty) return [{ x: tx, y: ty }];

    var open = [{ x: sx, y: sy, g: 0, f: 0 }];
    var came = {};
    var gScore = {};
    var startKey = sx + "," + sy;
    var endKey = tx + "," + ty;
    gScore[startKey] = 0;

    var guard = 0;
    while (open.length && guard++ < 6000) {
      var best = 0;
      for (var i = 1; i < open.length; i++) if (open[i].f < open[best].f) best = i;
      var cur = open.splice(best, 1)[0];
      var curKey = cur.x + "," + cur.y;

      if (curKey === endKey) {
        var path = [];
        var k = endKey;
        while (k && k !== startKey) {
          var parts = k.split(",");
          path.push({ x: Number(parts[0]), y: Number(parts[1]) });
          k = came[k];
        }
        path.reverse();
        return path;
      }

      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < 4; d++) {
        var nx = cur.x + dirs[d][0], ny = cur.y + dirs[d][1];
        if (!canWalk(nx, ny)) continue;
        if (nx === sx && ny === sy) continue;
        var nk = nx + "," + ny;
        var type = terrain[ny * COLS + nx];
        var cost = mode === "all" && isWater(type) ? 3 : 1;
        var tentative = gScore[curKey] + cost;
        if (gScore[nk] !== undefined && tentative >= gScore[nk]) continue;
        gScore[nk] = tentative;
        came[nk] = curKey;
        var h = Math.abs(nx - tx) + Math.abs(ny - ty);
        open.push({ x: nx, y: ny, g: tentative, f: tentative + h });
      }
    }
    return [];
  }

  function moveTo(tx, ty, pendingId) {
    var sx = Math.floor(player.x / TILE);
    var sy = Math.floor(player.y / TILE);
    var path = findPath(sx, sy, tx, ty, "player");
    player.path = path;
    player.pending = pendingId || null;
    player.walking = path.length > 0;
  }

  function moveWithCollision(dx, dy) {
    var nx = player.x + dx;
    var ny = player.y + dy;
    var feetX = Math.floor(nx / TILE);
    var feetY = Math.floor((ny + 4) / TILE);
    if (canPlayerWalkTile(feetX, feetY)) player.x = nx;
    var feetX2 = Math.floor(player.x / TILE);
    var feetY2 = Math.floor((player.y + dy + 4) / TILE);
    if (canPlayerWalkTile(feetX2, feetY2)) player.y = ny;
  }

  /* ------------------------------ 交互提示 -------------------------------- */

  var hintEl = document.getElementById("hint");
  var hintText = document.getElementById("hint-text");
  var hintKeyEl = hintEl ? hintEl.querySelector(".hint-key") : null;

  function nearestBuilding() {
    var best = null;
    var bestD = 30;
    buildings.forEach(function (b) {
      var d = Math.hypot(player.x - b.doorPx.x, player.y - b.doorPx.y);
      if (d < bestD) { bestD = d; best = b; }
    });
    return best;
  }

  function updateHint() {
    if (state.panelOpen || state.creatorOpen || interaction || isSleeping || soloAction || soloMenuOpen) {
      hintEl.hidden = true;
      hideDockAction();
      return;
    }
    var b = nearestBuilding();
    state.near = b;
    if (b) {
      hintEl.hidden = false;
      if (hintKeyEl) hintKeyEl.hidden = false;
      hintText.textContent = "进入 " + b.name;
      hideDockAction();
      return;
    }
    hintEl.hidden = true;
    if (nearDockBoat() && !(stateWeather.frozen && !player.sailing) && !stateWeather.noSeaFish) {
      showDockAction();
      return;
    }
    hideDockAction();
    var pondDist = Math.hypot(player.x - (36.5 * TILE), player.y - (28.5 * TILE));
    if (pondDist < 74) {
      hintEl.hidden = false;
      if (hintKeyEl) hintKeyEl.hidden = true;
      hintText.textContent = "点湖面：钓鱼或喂鱼";
    }
  }

  function showDockAction() {
    var button = byId("dock-action");
    if (!button) return;
    button.hidden = false;
    button.textContent = player.sailing ? "上岛" : "出海";
  }

  function hideDockAction() {
    var button = byId("dock-action");
    if (button) button.hidden = true;
  }

  async function chooseDockAction() {
    if (state.panelOpen || state.creatorOpen || interaction) return;
    if (!nearDockBoat()) return;
    if (!player.sailing) {
      var goOut = await askConfirm("现在出海吗？", {
        title: "码头 · 出海",
        desc: "海上可以开船绕着小岛转。想回来的时候，开回码头这条船旁边再选上岛。",
        confirmText: "出海",
        cancelText: "先不了"
      });
      if (goOut) setSailing(true);
    } else {
      var goIn = await askConfirm("要上岛吗？", {
        title: "码头 · 上岛",
        desc: "上去以后可以在岛上走路；想再出海就回码头找这条船。",
        confirmText: "上岛",
        cancelText: "再漂会儿"
      });
      if (goIn) setSailing(false);
    }
  }

  function setSailing(value) {
    if (!!value === player.sailing) return;
    if (value && stateWeather.noSeaFish) {
      showToast("暴雨天不能出海");
      return;
    }
    if (value && stateWeather.frozen) {
      showToast("海面结冰了，不用坐船，直接走过去吧");
      return;
    }
    player.sailing = !!value;
    player.path = [];
    player.pending = null;
    player.walking = false;
    if (player.sailing) {
      player.x = 30 * TILE + 8;
      player.y = 40 * TILE + 8;
      player.facing = 1;
      ripples.push({ x: player.x, y: player.y + 6, t: 0 });
      spawnHearts(player.x, player.y - 12, 3);
      showToast("出海了，绕岛转转吧");
    } else {
      player.x = 28 * TILE + 8;
      player.y = 39 * TILE + 8;
      player.facing = -1;
      ripples.push({ x: player.x, y: player.y + 6, t: 0 });
      spawnHearts(player.x, player.y - 12, 3);
      showToast("回到岛上了");
    }
    updateCamera(1);
    updateHint();
    updateBoatActions();
    if (typeof syncIsland === "function") syncIsland();
  }

  function openBuilding(b) {
    if (!b || state.panelOpen) return;
    if (b.id === "studio" || b.id === "cinema") {
      openMediaGate(b);
      return;
    }
    openPanel(b.id);
  }

  /* ------------------------------ 贝壳 / 池塘 ------------------------------ */

  var SHELL_TILES = [[20, 35], [23, 36], [30, 36]];
  var COIN_POSITIONS = [[24, 32], [18, 30], [33, 26], [22, 21], [35, 18], [29, 31]];
  var coinSpots = [];
  var coinCharacterId = null;

  async function loadCoinSpots() {
    var profile = activeProfile();
    if (!profile) { coinSpots = []; coinCharacterId = null; return; }
    if (!(await apiCheck())) { coinSpots = []; return; }
    try {
      var data = await apiGet("/island/coins?character=" + encodeURIComponent(profile.id));
      if (coinCharacterId !== profile.id) {
        coinCharacterId = profile.id;
      }
      coinSpots = (data.spots || []).filter(function (spot) { return COIN_POSITIONS[spot]; });
    } catch (error) {
      coinSpots = [];
    }
  }

  function coinAt(wx, wy) {
    for (var i = 0; i < coinSpots.length; i++) {
      var pos = COIN_POSITIONS[coinSpots[i]];
      if (!pos) continue;
      var cx = pos[0] * TILE + 8;
      var cy = pos[1] * TILE + 10;
      if (Math.hypot(wx - cx, wy - cy) < 15) return coinSpots[i];
    }
    return null;
  }

  async function collectCoin(spot) {
    var profile = activeProfile();
    if (!profile) return;
    if (!(await apiCheck())) { showToast("本地预览不能捡贝壳币", true); return; }
    try {
      var response = await fetch("./api/island/coins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, spot: spot })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) {
        if (response.status === 429) {
          showToast("这枚刚被捡走了，过一会儿再来");
          loadCoinSpots();
        } else {
          showToast("没捡起来，再试一次", true);
        }
        return;
      }
      playerData = data.player || playerData;
      coinSpots = (data.spots || []).slice();
      var pos = COIN_POSITIONS[spot];
      if (pos) spawnHearts(pos[0] * TILE + 8, pos[1] * TILE - 4, 4);
      showToast("捡到 " + data.amount + " 枚贝壳币");
    } catch (error) {
      showToast("没捡起来，再试一次", true);
    }
  }

  function drawCoins(ox, oy, t) {
    coinSpots.forEach(function (spot) {
      var pos = COIN_POSITIONS[spot];
      if (!pos) return;
      var x = pos[0] * TILE + 8 - ox;
      var y = pos[1] * TILE + 11 - oy;
      if (x < -20 || y < -20 || x > view.w + 20 || y > view.h + 20) return;
      ctx.fillStyle = "rgba(255,217,138,.22)";
      ctx.fillRect(Math.round(x) - 6, Math.round(y) - 6, 12, 12);
      ctx.fillStyle = "rgba(35,31,34,.2)";
      ctx.fillRect(Math.round(x) - 4, Math.round(y) + 2, 9, 2);
      ctx.fillStyle = PAL.gold;
      ctx.fillRect(Math.round(x) - 4, Math.round(y) - 4, 8, 7);
      ctx.fillStyle = "#FFF3C4";
      ctx.fillRect(Math.round(x) - 3, Math.round(y) - 3, 3, 2);
      ctx.fillStyle = "#E8B95E";
      ctx.fillRect(Math.round(x) - 2, Math.round(y) + 1, 4, 1);
      ctx.fillStyle = "#FFF3C4";
      ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 2, 1);
      var twinkle = (Math.sin(t * 4 + spot * 1.7) + 1) / 2;
      if (twinkle > 0.55) {
        ctx.fillStyle = "rgba(255,243,196," + (0.5 + twinkle * 0.5) + ")";
        ctx.fillRect(Math.round(x) + 4, Math.round(y) - 6 + Math.round(twinkle * 2), 2, 2);
      }
    });
  }

  function initShells() {
    var collected = localGetShells();
    shells = SHELL_TILES.map(function (tilePos, index) {
      return {
        id: index,
        x: tilePos[0] * TILE + 8,
        y: tilePos[1] * TILE + 13,
        collected: collected.indexOf(index) >= 0
      };
    });
  }

  function localGetShells() {
    try {
      var raw = localStorage.getItem("island-shells");
      var value = raw ? JSON.parse(raw) : [];
      return Array.isArray(value) ? value : [];
    } catch (error) { return []; }
  }

  function saveShells() {
    try {
      localStorage.setItem("island-shells", JSON.stringify(shells.filter(function (s) { return s.collected; }).map(function (s) { return s.id; })));
    } catch (error) {}
  }

  function shellAt(wx, wy) {
    for (var i = 0; i < shells.length; i++) {
      var shell = shells[i];
      if (shell.collected) continue;
      if (Math.hypot(wx - shell.x, wy - shell.y) < 14) return shell;
    }
    return null;
  }

  function collectShell(shell) {
    if (!shell || shell.collected) return;
    shell.collected = true;
    saveShells();
    spawnHearts(shell.x, shell.y - 6, 4);
    var left = shells.filter(function (s) { return !s.collected; }).length;
    if (left > 0) {
      showToast("捡到一个贝壳 · 还差 " + left + " 个");
    } else {
      showToast("贝壳捡齐了");
      setTimeout(function () { openPanel("shell"); }, 500);
    }
  }

  function drawShells(ox, oy, t) {
    shells.forEach(function (shell) {
      if (shell.collected) return;
      var x = Math.round(shell.x - ox);
      var y = Math.round(shell.y - oy);
      if (x < -20 || y < -20 || x > view.w + 20 || y > view.h + 20) return;
      ctx.fillStyle = "rgba(35,31,34,.18)";
      ctx.fillRect(x - 4, y + 3, 9, 2);
      ctx.fillStyle = "#F3E3C8";
      ctx.fillRect(x - 4, y - 3, 8, 5);
      ctx.fillStyle = "#E8C6C9";
      ctx.fillRect(x - 3, y - 2, 3, 2);
      ctx.fillStyle = "#C98D94";
      ctx.fillRect(x + 1, y, 2, 1);
      ctx.fillStyle = "rgba(255,255,255,.8)";
      ctx.fillRect(x - 3, y - 3, 2, 1);
      var glint = (Math.sin(t * 3 + shell.id * 2) + 1) / 2;
      if (glint > 0.7) {
        ctx.fillStyle = "rgba(255,249,240," + (0.35 + glint * 0.4) + ")";
        ctx.fillRect(x + 5, y - 8 + Math.round(glint * 2), 2, 2);
      }
    });
  }

  function feedPond(wx, wy) {
    fishJumps.push({ x: wx, y: wy, t: 0 });
    ripples.push({ x: wx, y: wy, t: 0 });
    spawnHearts(wx, wy - 4, 2);
  }

  function updateExtras(dt) {
    for (var i = fishJumps.length - 1; i >= 0; i--) {
      fishJumps[i].t += dt;
      if (fishJumps[i].t > 1.15) fishJumps.splice(i, 1);
    }
    for (var j = ripples.length - 1; j >= 0; j--) {
      ripples[j].t += dt;
      if (ripples[j].t > 0.9) ripples.splice(j, 1);
    }
  }

  function drawExtras(ox, oy) {
    // 水花圈
    ripples.forEach(function (ripple) {
      var p = ripple.t / 0.9;
      var r = 3 + p * 11;
      var cx = ripple.x - ox;
      var cy = ripple.y - oy - 4;
      ctx.globalAlpha = Math.max(0, (1 - p) * 0.75);
      ctx.strokeStyle = "#DCF2EE";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    // 跳起来的鱼
    fishJumps.forEach(function (jump) {
      var p = jump.t / 1.15;
      var arc = Math.sin(Math.PI * Math.min(1, p));
      var x = jump.x - ox + (jump.id ? 0 : 0);
      var y = jump.y - oy - 4 - arc * 16;
      ctx.globalAlpha = Math.min(1, (1 - p) * 2.2);
      ctx.fillStyle = "#E8C6C9";
      ctx.fillRect(Math.round(x) - 4, Math.round(y) - 1, 8, 3);
      ctx.fillStyle = "#C98D94";
      ctx.fillRect(Math.round(x) + 4, Math.round(y) - 2, 2, 2);
      ctx.fillRect(Math.round(x) + 4, Math.round(y) + 1, 2, 2);
      ctx.fillStyle = PAL.ink;
      ctx.fillRect(Math.round(x) - 3, Math.round(y), 1, 1);
      ctx.globalAlpha = 1;
    });
  }

  /* ------------------------------ 面板 ------------------------------------ */

  var layer = document.getElementById("panel-layer");
  var panelTitle = document.getElementById("panel-title");
  var panelBody = document.getElementById("panel-body");
  var panelClose = document.getElementById("panel-close");

  var toastEl = document.getElementById("island-toast");
  var dialogLayer = document.getElementById("dialog-layer");
  var dialogTitle = document.getElementById("dialog-title");
  var dialogDesc = document.getElementById("dialog-desc");
  var dialogInput = document.getElementById("dialog-input");
  var dialogError = document.getElementById("dialog-error");
  var dialogOk = document.getElementById("dialog-ok");
  var dialogCancel = document.getElementById("dialog-cancel");
  var dialogResolve = null;
  var dialogMode = null;

  var viewer = document.getElementById("viewer");
  var viewerStage = document.getElementById("viewer-stage");
  var viewerCaption = document.getElementById("viewer-caption");
  var viewerItems = [];
  var viewerIndex = 0;
  var viewerKind = "photo";

  var media = { photos: [], videos: [] };
  var apiProbe = null;
  var panelToken = 0;
  var CODE_KEY = "600days-code";

  function byId(id) { return document.getElementById(id); }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function isoDate(date) {
    return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
  }

  function localGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) { return fallback; }
  }

  function localSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) {}
  }

  function showToast(text, isError) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastEl.classList.toggle("is-error", !!isError);
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function () { toastEl.hidden = true; }, isError ? 4000 : 2200);
  }

  /* ------------------------------ 暗号 / 确认 ------------------------------ */

  function getCode() {
    try { return localStorage.getItem(CODE_KEY) || ""; } catch (error) { return ""; }
  }
  function setCode(value) { try { localStorage.setItem(CODE_KEY, value); } catch (error) {} }
  function clearCode() { try { localStorage.removeItem(CODE_KEY); } catch (error) {} }

  function openDialog(opt) {
    return new Promise(function (resolve) {
      dialogMode = opt;
      dialogTitle.textContent = opt.title || "确认";
      dialogDesc.textContent = opt.desc || "";
      dialogError.textContent = "";
      if (opt.input) {
        dialogInput.hidden = false;
        dialogInput.value = "";
        dialogInput.type = opt.password === false ? "text" : "password";
      } else {
        dialogInput.hidden = true;
      }
      dialogOk.textContent = opt.confirmText || "确定";
      dialogCancel.textContent = opt.cancelText || "取消";
      dialogLayer.hidden = false;
      dialogResolve = resolve;
      setTimeout(function () {
        if (opt.input) dialogInput.focus();
        else dialogOk.focus();
      }, 40);
    });
  }

  function closeDialog(value) {
    if (!dialogLayer || dialogLayer.hidden) return;
    dialogLayer.hidden = true;
    dialogMode = null;
    var resolve = dialogResolve;
    dialogResolve = null;
    if (resolve) resolve(value);
  }

  function askConfirm(text, options) {
    options = options || {};
    return openDialog({
      title: options.title || "确认一下",
      desc: text,
      input: false,
      confirmText: options.confirmText || "确定",
      cancelText: options.cancelText || "取消"
    }).then(function (v) {
      return v === true;
    });
  }

  function asyncCode(reason) {
    return openDialog({
      title: "对个暗号",
      desc: reason || "暗号问宇航要。",
      input: true,
      confirmText: "确定"
    });
  }

  function ensureCode(reason) {
    var code = getCode();
    if (code) return Promise.resolve(code);
    return asyncCode(reason).then(function (value) {
      if (value) setCode(value);
      return value || null;
    });
  }

  function askAdminCode(reason) {
    return openDialog({
      title: "管理密码",
      desc: reason || "这个操作需要管理密码。",
      input: true,
      confirmText: "确定"
    }).then(function (value) {
      value = String(value || "").trim();
      if (!value) return "";
      setCode(value);
      return value;
    });
  }

  function bindDialog() {
    if (!dialogLayer) return;
    dialogOk.addEventListener("click", function () {
      if (dialogMode && dialogMode.input) {
        var value = dialogInput.value.trim();
        if (!value) { dialogError.textContent = "暗号不能为空"; return; }
        closeDialog(value);
      } else {
        closeDialog(true);
      }
    });
    dialogCancel.addEventListener("click", function () { closeDialog(null); });
    dialogLayer.addEventListener("click", function (event) {
      if (event.target === dialogLayer) closeDialog(null);
    });
    document.addEventListener("keydown", function (event) {
      if (dialogLayer.hidden) return;
      if (event.key === "Escape") closeDialog(null);
      if (event.key === "Enter") {
        if (dialogMode && dialogMode.input) {
          event.preventDefault();
          dialogOk.click();
        } else {
          event.preventDefault();
          closeDialog(true);
        }
      }
    });
  }

  /* ------------------------------ 接口 ------------------------------------ */

  function apiCheck() {
    if (!apiProbe) {
      apiProbe = fetch("./api/health", { cache: "no-store" })
        .then(function (response) { return response.ok; })
        .catch(function () { return false; });
    }
    return apiProbe;
  }

  function apiGet(path) {
    return fetch("./api" + path, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  function apiSend(path, method, body, auth) {
    var headers = { "Content-Type": "application/json" };
    if (auth) headers.Authorization = "Bearer " + getCode();
    return fetch("./api" + path, {
      method: method,
      headers: headers,
      body: body ? JSON.stringify(body) : undefined
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (data) {
        if (!response.ok) {
          var error = new Error((data && data.error) || ("HTTP " + response.status));
          error.status = response.status;
          throw error;
        }
        return data;
      });
    });
  }

  function refreshMedia() {
    return apiGet("/media").then(function (data) {
      media.photos = data.photos || [];
      media.videos = data.videos || [];
      return true;
    }).catch(function () {
      media.photos = [];
      media.videos = [];
      return false;
    });
  }

  /* ------------------------------ 上传 / 删除 ------------------------------ */

  function pickFiles(accept, multiple, callback) {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = !!multiple;
    input.style.display = "none";
    document.body.appendChild(input);
    input.addEventListener("change", function () {
      var files = Array.prototype.slice.call(input.files || []);
      input.remove();
      callback(files);
    });
    input.click();
  }

  function uploadFile(file, kind, onProgress, purpose) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", "./api/upload");
      xhr.setRequestHeader("Authorization", "Bearer " + getCode());
      xhr.setRequestHeader("X-Filename", encodeURIComponent(file.name));
      xhr.setRequestHeader("X-Kind", kind);
      if (purpose) xhr.setRequestHeader("X-Purpose", purpose);
      xhr.upload.onprogress = function (event) {
        if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total);
      };
      xhr.onload = function () {
        var data = null;
        try { data = JSON.parse(xhr.responseText || "{}"); } catch (error) {}
        if (xhr.status >= 200 && xhr.status < 300 && data && data.ok) resolve(data);
        else {
          var err = new Error("upload failed");
          err.status = xhr.status;
          reject(err);
        }
      };
      xhr.onerror = function () {
        var err = new Error("network");
        err.status = 0;
        reject(err);
      };
      xhr.send(file);
    });
  }

  async function uploadOne(file, kind, purpose) {
    var code = await ensureCode("添加照片/视频要输入管理密码。");
    if (!code) return null;
    try {
      var data = await uploadFile(file, kind, function (progress) {
        showToast("上传中 " + Math.round(progress * 100) + "%");
      }, purpose);
      return data.item || null;
    } catch (error) {
      if (error.status === 401) {
        clearCode();
        showToast("暗号不对，再输一次", true);
        var again = await asyncCode("暗号不对，再输一次。");
        if (again) { setCode(again); return uploadOne(file, kind, purpose); }
        return null;
      }
      showToast("上传失败" + (error.status === 413 ? "：文件太大" : ""), true);
      return null;
    }
  }

  async function chooseFiles(kind, purpose, done) {
    var code = await askAdminCode(kind === "video" ? "添加视频需要管理密码。" : "添加照片需要管理密码。");
    if (!code) return;
    var accept = kind === "video" ? "video/*" : "image/*";
    pickFiles(accept, true, async function (files) {
      if (!files.length) return;
      if (!(await apiCheck())) {
        showToast("本地预览不能上传：部署后或 node server/server.js --static 打开", true);
        return;
      }
      var added = [];
      for (var i = 0; i < files.length; i++) {
        var file = files[i];
        var limit = kind === "video" ? 200 * 1024 * 1024 : 20 * 1024 * 1024;
        if (file.size > limit) {
          showToast("文件太大：" + file.name, true);
          continue;
        }
        var item = await uploadOne(file, kind, purpose);
        if (item) added.push(item);
      }
      if (added.length) {
        showToast("好了，放上去了");
        if (done) done(added);
      }
    });
  }

  async function removeMedia(item) {
    if (!(await apiCheck())) {
      showToast("本地预览不能删除", true);
      return false;
    }
    var ok = await askConfirm("删除这个" + (item.type === "video" ? "视频" : "照片") + "？删了就找不回来。");
    if (!ok) return false;
    if (!(await askAdminCode("删除照片/视频需要管理密码。"))) return false;
    try {
      await apiSend("/media?id=" + encodeURIComponent(item.id), "DELETE", null, true);
      showToast("删掉了");
      return true;
    } catch (error) {
      if (error.status === 401) clearCode();
      showToast("删除失败，再试一次", true);
      return false;
    }
  }

  async function saveOrder(kind, displayItems) {
    if (!(await askAdminCode("调整照片/视频顺序需要管理密码。"))) return false;
    var ids = displayItems.slice().reverse().map(function (item) { return item.id; });
    try {
      var data = await apiSend("/media/order", "POST", { kind: kind, ids: ids }, true);
      media.photos = data.photos || media.photos;
      media.videos = data.videos || media.videos;
      showToast("顺序保存好了");
      return true;
    } catch (error) {
      showToast("顺序没保存上，再试一次", true);
      return false;
    }
  }

  /* ------------------------------ 看图 / 看视频 ---------------------------- */

  function bindViewer() {
    if (!viewer) return;
    byId("viewer-close").addEventListener("click", closeViewer);
    byId("viewer-prev").addEventListener("click", function () { viewerStep(-1); });
    byId("viewer-next").addEventListener("click", function () { viewerStep(1); });
    viewer.addEventListener("click", function (event) {
      if (event.target === viewer) closeViewer();
    });
    document.addEventListener("keydown", function (event) {
      if (viewer.hidden) return;
      if (event.key === "Escape") closeViewer();
      else if (event.key === "ArrowLeft") viewerStep(-1);
      else if (event.key === "ArrowRight") viewerStep(1);
    });
  }

  function openViewer(items, index, kind) {
    if (!viewer || !items.length) return;
    viewerItems = items.slice();
    viewerIndex = clamp(index, 0, viewerItems.length - 1);
    viewerKind = kind;
    viewer.hidden = false;
    paintViewer();
  }

  function paintViewer() {
    var item = viewerItems[viewerIndex];
    if (!item) return;
    viewerStage.innerHTML = "";
    if (viewerKind === "video") {
      var video = document.createElement("video");
      video.src = item.src;
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      viewerStage.appendChild(video);
    } else {
      var img = document.createElement("img");
      img.src = item.src;
      img.alt = item.caption || "";
      viewerStage.appendChild(img);
    }
    viewerCaption.textContent = item.caption || "";
    var single = viewerItems.length < 2;
    byId("viewer-prev").hidden = single;
    byId("viewer-next").hidden = single;
  }

  function viewerStep(dir) {
    if (!viewer || viewer.hidden || viewerItems.length < 2) return;
    var video = viewerStage.querySelector("video");
    if (video) { try { video.pause(); } catch (error) {} }
    viewerIndex = (viewerIndex + dir + viewerItems.length) % viewerItems.length;
    paintViewer();
  }

  function closeViewer() {
    if (!viewer || viewer.hidden) return;
    var video = viewerStage.querySelector("video");
    if (video) { try { video.pause(); } catch (error) {} }
    viewerStage.innerHTML = "";
    viewer.hidden = true;
  }

  /* ------------------------------ 首页木牌 -------------------------------- */

  function homeHtml(hero) {
    return '<div class="home-panel">' +
      '<p class="home-dates">2025.04.09 — 2026.11.30</p>' +
      '<p class="home-big">' + state.day + "</p>" +
      '<p class="home-unit">在 一 起 的 第 几 天</p>' +
      '<div class="home-rule"></div>' +
      '<p class="home-intro">' + esc(C.intro || "") + "</p>" +
      '<p class="home-note">' + esc(C.heroNote || "") + "</p>" +
      '<div class="home-photo-frame" id="home-photo">' +
        (hero ? '<img src="' + esc(hero) + '" alt="我们的照片">' : '<div class="home-photo-empty">还没有换首页照片</div>') +
      "</div>" +
      '<div class="home-photo-actions">' +
        '<button class="pixel-btn small" type="button" id="home-change">换一张</button>' +
        (hero ? '<button class="pixel-btn small" type="button" id="home-reset">恢复默认</button>' : "") +
      "</div>" +
      '<div class="home-members-row"><button class="pixel-btn small" type="button" id="home-members">上岛成员</button></div>' +
      "</div>";
  }

  async function renderHome(body) {
    var token = ++panelToken;
    var hero = "";
    var api = await apiCheck();
    if (api) {
      try {
        var data = await apiGet("/settings");
        hero = (data.settings && data.settings.heroPhoto) || "";
      } catch (error) {}
    }
    if (token !== panelToken || !state.panelOpen) return;
    body.innerHTML = homeHtml(hero);

    var change = byId("home-change");
    if (change) {
      change.addEventListener("click", function () {
        chooseFiles("photo", "hero", function (added) {
          if (!added.length) return;
          apiSend("/settings", "POST", { heroPhoto: added[0].src }, true)
            .then(function () { renderHome(body); showToast("首页照片换好了"); })
            .catch(function () { showToast("照片没保存上", true); });
        });
      });
    }
    var membersButton = byId("home-members");
    if (membersButton) {
      membersButton.addEventListener("click", function () { openPanel("members"); });
    }
    var reset = byId("home-reset");
    if (reset) {
      reset.addEventListener("click", async function () {
        if (!(await askConfirm("恢复成默认的占位图？"))) return;
        if (!(await askAdminCode("修改首页照片需要管理密码。"))) return;
        apiSend("/settings", "POST", { heroPhoto: "" }, true)
          .then(function () { renderHome(body); showToast("恢复默认了"); })
          .catch(function () { showToast("没保存上", true); });
      });
    }
  }

  /* ------------------------------ 悄悄话灯塔 ------------------------------ */

  function renderLetter(body) {
    var token = ++panelToken;
    var lines = C.letter || [];
    body.innerHTML = '<div class="letter-paper" id="letter-paper">' +
      lines.map(function () { return '<p class="letter-line"></p>'; }).join("") +
      '<p class="letter-sign">—— 胡宇航</p></div>' +
      '<p class="letter-hint">点一下信纸，跳过打字</p>';

    var nodes = panelBody.querySelectorAll(".letter-line");
    var index = 0;
    var pos = 0;
    var timer = null;
    var done = false;

    function finish() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      Array.prototype.forEach.call(nodes, function (node, i) {
        node.textContent = lines[i] || "";
        node.classList.remove("is-typing");
      });
    }

    function step() {
      if (done || token !== panelToken) return;
      if (index >= nodes.length) return;
      var node = nodes[index];
      var text = lines[index] || "";
      node.classList.add("is-typing");
      if (pos < text.length) {
        pos++;
        node.textContent = text.slice(0, pos);
        timer = setTimeout(step, 48 + Math.random() * 40);
      } else {
        node.classList.remove("is-typing");
        index++;
        pos = 0;
        timer = setTimeout(step, 240);
      }
    }

    var paper = byId("letter-paper");
    if (paper) paper.addEventListener("click", finish);
    timer = setTimeout(step, 420);
  }

  /* ------------------------------ 回忆照相馆 ------------------------------ */

  function emptyState(text) {
    return '<div class="empty-state"><div class="pixel-cube"></div><p>' + esc(text) + "</p></div>";
  }

  async function renderStudio(body) {
    var token = ++panelToken;
    body.innerHTML = '<p class="panel-note">正在把胶卷取出来…</p>';
    var api = await apiCheck();
    if (api) await refreshMedia();
    else { media.photos = []; }
    if (token !== panelToken || !state.panelOpen) return;

    var display = media.photos.slice().reverse();
    var html = '<div class="loc-toolbar"><span class="loc-count">' + display.length + ' 张照片</span>' +
      '<button class="pixel-btn small" type="button" id="studio-add">＋ 添加照片</button></div>';

    if (!display.length) {
      html += emptyState(api ? "还没有照片，先放一张吧" : "本地预览看不到照片，部署后就有了");
    } else {
      html += '<div class="photo-grid">' + display.map(function (item, index) {
        return '<div class="photo-cell" data-id="' + esc(item.id) + '">' +
          '<button class="photo-open" type="button" data-index="' + index + '" aria-label="查看照片">' +
          '<img src="' + esc(item.src) + '" alt="' + esc(item.caption || "照片") + '" loading="lazy">' +
          "</button>" +
          '<div class="cell-tools">' +
            '<button class="mini-btn" type="button" data-move="-1" data-id="' + esc(item.id) + '" aria-label="往前挪">◀</button>' +
            '<button class="mini-btn" type="button" data-move="1" data-id="' + esc(item.id) + '" aria-label="往后挪">▶</button>' +
            '<button class="mini-btn danger" type="button" data-remove="' + esc(item.id) + '" aria-label="删除">×</button>' +
          "</div></div>";
      }).join("") + "</div>";
    }
    body.innerHTML = html;

    var add = byId("studio-add");
    if (add) {
      add.addEventListener("click", function () {
        chooseFiles("photo", null, function () { renderStudio(body); });
      });
    }

    Array.prototype.forEach.call(body.querySelectorAll(".photo-open"), function (button) {
      button.addEventListener("click", function () {
        openViewer(display, Number(button.getAttribute("data-index")), "photo");
      });
    });

    Array.prototype.forEach.call(body.querySelectorAll("[data-move]"), function (button) {
      button.addEventListener("click", async function () {
        var id = button.getAttribute("data-id");
        var dir = Number(button.getAttribute("data-move"));
        var index = display.findIndex(function (item) { return item.id === id; });
        var next = index + dir;
        if (next < 0 || next >= display.length) return;
        var copy = display.slice();
        var tmp = copy[index];
        copy[index] = copy[next];
        copy[next] = tmp;
        if (await saveOrder("photo", copy)) {
          renderStudio(body);
        }
      });
    });

    Array.prototype.forEach.call(body.querySelectorAll("[data-remove]"), function (button) {
      button.addEventListener("click", async function () {
        var id = button.getAttribute("data-remove");
        var item = media.photos.filter(function (p) { return p.id === id; })[0];
        if (!item) return;
        if (await removeMedia(item)) renderStudio(body);
      });
    });
  }

  /* ------------------------------ 海边电影院 ------------------------------ */

  async function renderCinema(body) {
    var token = ++panelToken;
    body.innerHTML = '<p class="panel-note">正在装胶片…</p>';
    var api = await apiCheck();
    if (api) await refreshMedia();
    else { media.videos = []; }
    if (token !== panelToken || !state.panelOpen) return;

    var display = media.videos.slice().reverse();
    var html = '<div class="loc-toolbar"><span class="loc-count">' + display.length + ' 段视频</span>' +
      '<button class="pixel-btn small" type="button" id="cinema-add">＋ 添加视频</button></div>';

    if (!display.length) {
      html += emptyState(api ? "还没有视频，放一段吧" : "本地预览看不到视频，部署后就有了");
    } else {
      html += '<div class="video-grid">' + display.map(function (item, index) {
        return '<div class="video-cell">' +
          '<button class="video-tile" type="button" data-index="' + index + '" aria-label="播放视频">' +
          '<video src="' + esc(item.src) + '#t=0.1" muted playsinline preload="metadata"></video>' +
          '<span class="video-play">▶</span></button>' +
          '<div class="cell-tools">' +
            '<button class="mini-btn" type="button" data-move="-1" data-id="' + esc(item.id) + '" aria-label="往前挪">◀</button>' +
            '<button class="mini-btn" type="button" data-move="1" data-id="' + esc(item.id) + '" aria-label="往后挪">▶</button>' +
            '<button class="mini-btn danger" type="button" data-remove="' + esc(item.id) + '" aria-label="删除">×</button>' +
          "</div></div>";
      }).join("") + "</div>";
    }
    body.innerHTML = html;

    var add = byId("cinema-add");
    if (add) {
      add.addEventListener("click", function () {
        chooseFiles("video", null, function () { renderCinema(body); });
      });
    }

    Array.prototype.forEach.call(body.querySelectorAll(".video-tile"), function (button) {
      button.addEventListener("click", function () {
        openViewer(display, Number(button.getAttribute("data-index")), "video");
      });
    });

    Array.prototype.forEach.call(body.querySelectorAll("[data-move]"), function (button) {
      button.addEventListener("click", async function () {
        var id = button.getAttribute("data-id");
        var dir = Number(button.getAttribute("data-move"));
        var index = display.findIndex(function (item) { return item.id === id; });
        var next = index + dir;
        if (next < 0 || next >= display.length) return;
        var copy = display.slice();
        var tmp = copy[index];
        copy[index] = copy[next];
        copy[next] = tmp;
        if (await saveOrder("video", copy)) renderCinema(body);
      });
    });

    Array.prototype.forEach.call(body.querySelectorAll("[data-remove]"), function (button) {
      button.addEventListener("click", async function () {
        var id = button.getAttribute("data-remove");
        var item = media.videos.filter(function (v) { return v.id === id; })[0];
        if (!item) return;
        if (await removeMedia(item)) renderCinema(body);
      });
    });
  }

  /* ------------------------------ 时光码头 -------------------------------- */

  function renderDock(body) {
    var token = ++panelToken;
    var items = [];
    var api = false;
    var index = 0;

    function paint() {
      if (token !== panelToken || !state.panelOpen) return;
      if (!items.length) {
        body.innerHTML = '<div class="empty-state"><div class="pixel-cube"></div><p>还没有船票</p></div>';
        return;
      }
      var item = items[index];
      var date = String(item.date || "").replace(/-/g, ".");
      body.innerHTML =
        '<div class="ticket-wrap">' +
          '<div class="ticket-card" id="ticket-card">' +
            '<span class="ticket-stub">' + esc(date) + "</span>" +
            '<h3 class="ticket-title">' + esc(item.title || "") + "</h3>" +
            '<p class="ticket-text">' + esc(item.text || "") + "</p>" +
            '<div class="ticket-foot"><span>' + (index + 1) + " / " + items.length + "</span><span>点一下翻下一张</span></div>" +
          "</div>" +
          '<div class="ticket-nav">' +
            '<button class="pixel-btn small" type="button" id="ticket-prev">◀ 上一张</button>' +
            '<button class="pixel-btn small" type="button" id="ticket-next">下一张 ▶</button>' +
          "</div>" +
          '<div class="ticket-actions">' +
            (api ? '<button class="pixel-btn small" type="button" id="ticket-add">＋ 加一张船票</button>' : "") +
            (api ? '<button class="pixel-btn small danger" type="button" id="ticket-remove">撕掉这张</button>' : "") +
          "</div>" +
          '<div id="story-form-wrap"></div>' +
        "</div>";

      var card = byId("ticket-card");
      if (card) card.addEventListener("click", function () {
        if (items.length > 1) { index = (index + 1) % items.length; paint(); }
      });
      var prev = byId("ticket-prev");
      if (prev) prev.addEventListener("click", function () {
        if (items.length > 1) { index = (index - 1 + items.length) % items.length; paint(); }
      });
      var next = byId("ticket-next");
      if (next) next.addEventListener("click", function () {
        if (items.length > 1) { index = (index + 1) % items.length; paint(); }
      });
      var add = byId("ticket-add");
      if (add) add.addEventListener("click", showForm);
      var remove = byId("ticket-remove");
      if (remove) remove.addEventListener("click", async function () {
        if (!(await askConfirm("撕掉这张船票？"))) return;
        if (!(await ensureCode("撕船票要先对个暗号。"))) return;
        try {
          if (!(await askAdminCode("删除故事需要管理密码。"))) return;
          var data = await apiSend("/stories", "POST", { action: "remove", id: item.id }, true);
          items = data.items || [];
          if (items.length) index = Math.min(index, items.length - 1);
          showToast("撕掉了");
          paint();
        } catch (error) {
          if (error.status === 401) clearCode();
          showToast("没撕下来，再试一次", true);
        }
      });
    }

    function showForm() {
      var wrap = byId("story-form-wrap");
      if (!wrap) return;
      wrap.innerHTML = '<form class="story-form" id="story-form">' +
        '<input type="date" id="sf-date" aria-label="日期">' +
        '<input type="text" id="sf-title" maxlength="24" placeholder="标题" aria-label="标题">' +
        '<textarea id="sf-text" maxlength="140" placeholder="一句话" aria-label="故事内容"></textarea>' +
        '<button class="pixel-btn small" type="submit">钉上去</button></form>';
      wrap.querySelector("#story-form").addEventListener("submit", async function (event) {
        event.preventDefault();
        var date = wrap.querySelector("#sf-date").value;
        var title = wrap.querySelector("#sf-title").value.trim();
        var text = wrap.querySelector("#sf-text").value.trim();
        if (!date || !title) { showToast("日期和标题要填", true); return; }
        if (!(await ensureCode("放船票要先对个暗号。"))) return;
        try {
          if (!(await askAdminCode("添加故事需要管理密码。"))) return;
          var data = await apiSend("/stories", "POST", { action: "add", date: date, title: title, text: text }, true);
          items = data.items || [];
          index = items.length - 1;
          showToast("钉上去了");
          paint();
        } catch (error) {
          if (error.status === 401) clearCode();
          showToast("没钉上，再试一次", true);
        }
      });
    }

    apiCheck().then(function (ok) {
      api = ok;
      if (!ok) {
        items = (C.storySeed || []).slice().sort(function (a, b) {
          return String(a.date).localeCompare(String(b.date));
        });
        index = Math.max(0, items.length - 1);
        paint();
        return;
      }
      apiGet("/stories").then(function (data) {
        items = (data.items || []).sort(function (a, b) {
          return String(a.date).localeCompare(String(b.date));
        });
        index = Math.max(0, items.length - 1);
        paint();
      }).catch(function () {
        items = (C.storySeed || []).slice();
        index = Math.max(0, items.length - 1);
        paint();
      });
    });
  }

  /* ------------------------------ 双人小屋 -------------------------------- */

  async function renderHouse(body) {
    var token = ++panelToken;
    var api = await apiCheck();
    var storageKey = "600days-checkins";
    var now = new Date();
    var today = isoDate(now);
    var monthDate = new Date(now.getFullYear(), now.getMonth(), 1);
    var selected = today;
    var days = {};

    function loadLocalMonth(key) {
      var all = localGet(storageKey, {});
      days = {};
      Object.keys(all).forEach(function (date) {
        if (String(date).indexOf(key + "-") === 0) days[date] = all[date];
      });
    }

    function loadMonth() {
      var key = monthDate.getFullYear() + "-" + pad2(monthDate.getMonth() + 1);
      if (!api) { loadLocalMonth(key); render(); return; }
      apiGet("/checkin?month=" + key).then(function (data) {
        if (token !== panelToken || !state.panelOpen) return;
        days = {};
        (data.days || []).forEach(function (day) { days[day.date] = day; });
        render();
      }).catch(function () {
        if (token !== panelToken) return;
        loadLocalMonth(key);
        render();
      });
    }

    function monthLabel() {
      return monthDate.getFullYear() + " 年 " + (monthDate.getMonth() + 1) + " 月";
    }

    function dateLabel(iso) {
      var parts = iso.split("-");
      var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      var names = ["日", "一", "二", "三", "四", "五", "六"];
      return Number(parts[1]) + " 月 " + Number(parts[2]) + " 日 · 周" + names[date.getDay()];
    }

    function recordOf(date) { return days[date] || { date: date, host: null, partner: null }; }

    function render() {
      var first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
      var startOffset = (first.getDay() + 6) % 7;
      var start = new Date(first);
      start.setDate(1 - startOffset);
      var cells = [];

      for (var i = 0; i < 42; i++) {
        var date = new Date(start);
        date.setDate(start.getDate() + i);
        var iso = isoDate(date);
        var record = recordOf(iso);
        var hostMood = record.host && record.host.mood;
        var partnerMood = record.partner && record.partner.mood;
        var cls = "cal-cell";
        if (date.getMonth() !== monthDate.getMonth()) cls += " is-outside";
        if (iso === today) cls += " is-today";
        if (iso === selected) cls += " is-selected";
        cells.push('<button class="' + cls + '" type="button" data-date="' + iso + '">' +
          "<span>" + date.getDate() + "</span>" +
          '<span class="cal-dots">' +
            (hostMood ? '<i class="dot-host"></i>' : "") +
            (partnerMood ? '<i class="dot-partner"></i>' : "") +
          "</span></button>");
      }

      var record = recordOf(selected);
      body.innerHTML =
        '<div class="house-wrap">' +
          '<div class="cal-head">' +
            '<button class="pixel-btn small" type="button" id="cal-prev">◀</button>' +
            '<span class="cal-title">' + monthLabel() + "</span>" +
            '<button class="pixel-btn small" type="button" id="cal-next">▶</button>' +
          "</div>" +
          '<div class="cal-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>' +
          '<div class="cal-grid">' + cells.join("") + "</div>" +
          '<div class="mood-box">' +
            '<p class="mood-title">' + dateLabel(selected) + "</p>" +
            '<div class="mood-row host"><span class="mood-avatar">宇</span>' +
              '<input id="mood-host" type="text" maxlength="40" placeholder="今天的心情…" value="' + esc(record.host ? record.host.mood : "") + '"></div>' +
            '<div class="mood-row partner"><span class="mood-avatar">思</span>' +
              '<input id="mood-partner" type="text" maxlength="40" placeholder="今天的心情…" value="' + esc(record.partner ? record.partner.mood : "") + '"></div>' +
          "</div>" +
        "</div>";

      bind();
    }

    function bind() {
      byId("cal-prev").addEventListener("click", function () {
        monthDate = new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1);
        selected = isoDate(monthDate);
        loadMonth();
      });
      byId("cal-next").addEventListener("click", function () {
        monthDate = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1);
        selected = isoDate(monthDate);
        loadMonth();
      });
      Array.prototype.forEach.call(body.querySelectorAll(".cal-cell"), function (cell) {
        cell.addEventListener("click", function () {
          var iso = cell.getAttribute("data-date");
          var date = new Date(iso + "T00:00:00");
          if (date.getMonth() !== monthDate.getMonth() || date.getFullYear() !== monthDate.getFullYear()) {
            monthDate = new Date(date.getFullYear(), date.getMonth(), 1);
          }
          selected = iso;
          loadMonth();
        });
      });
      ["host", "partner"].forEach(function (who) {
        var input = byId("mood-" + who);
        if (!input) return;
        var last = input.value;
        input.addEventListener("focus", function () { last = input.value; });
        input.addEventListener("blur", function () {
          var value = input.value.trim();
          if (value === last) return;
          last = value;
          saveMood(who, value);
        });
        input.addEventListener("keydown", function (event) {
          if (event.key === "Enter") {
            event.preventDefault();
            input.blur();
          }
        });
      });
    }

    async function saveMood(who, mood) {
      if (api) {
        try {
          var data = await apiSend("/checkin", "POST", { date: selected, who: who, mood: mood }, false);
          days[selected] = data.day;
          render();
          showToast("记下了");
        } catch (error) {
          showToast("没记下来：" + (error && error.message ? error.message : error), true);
        }
        return;
      }
      var all = localGet(storageKey, {});
      var record = all[selected] || {};
      record[who] = { mood: mood, time: new Date().toISOString() };
      all[selected] = record;
      localSet(storageKey, all);
      days[selected] = record;
      render();
      showToast("记下了（本地预览）");
    }

    loadMonth();
  }

  /* ------------------------------ 心愿花园 -------------------------------- */

  async function renderGarden(body) {
    var token = ++panelToken;
    var api = await apiCheck();
    var storageKey = "600days-plans";
    var items = [];

    var HEART_STARS = [
      { x: 50, y: 92 }, { x: 24, y: 62 }, { x: 30, y: 30 },
      { x: 60, y: 18 }, { x: 90, y: 30 }, { x: 96, y: 62 }
    ];
    var HEART_PATH = "M60 104 C20 78 8 48 28 28 C46 10 60 24 60 34 C60 24 74 10 92 28 C112 48 100 78 60 104 Z";

    function seedItems() {
      return (C.planSeed || []).map(function (text, index) {
        return { id: "seed-" + index, text: text, done: false };
      });
    }

    function localLoad() {
      var saved = localGet(storageKey, null);
      return saved && saved.length ? saved : seedItems();
    }

    function load() {
      if (!api) { items = localLoad(); render(); return; }
      apiGet("/plans").then(function (data) {
        if (token !== panelToken || !state.panelOpen) return;
        items = data.items || [];
        render();
      }).catch(function () {
        items = localLoad();
        render();
      });
    }

    function persistLocal() { localSet(storageKey, items); }

    function doneCount() {
      return items.filter(function (item) { return item.done; }).length;
    }

    function render() {
      var done = doneCount();
      var lit = Math.min(done, 6);
      var stars = HEART_STARS.map(function (p, index) {
        return '<span class="heart-star' + (index < lit ? " is-lit" : "") +
          '" style="left:' + (p.x / 120 * 100).toFixed(2) + "%;top:" + (p.y / 120 * 100).toFixed(2) + '%">★</span>';
      }).join("");

      var list = items.map(function (item) {
        return '<li class="wish-item' + (item.done ? " is-done" : "") + '" data-id="' + esc(item.id) + '">' +
          '<button class="wish-star" type="button" data-id="' + esc(item.id) + '" aria-label="点亮">★</button>' +
          '<span class="wish-text">' + esc(item.text) + "</span>" +
          '<button class="wish-del" type="button" data-id="' + esc(item.id) + '" aria-label="移除">×</button>' +
          "</li>";
      }).join("");

      body.innerHTML =
        '<div class="garden-wrap">' +
          '<p class="wish-count">心愿点亮 <b>' + lit + "</b> / 6</p>" +
          '<div class="heart-box' + (done >= 6 ? " is-full" : "") + '">' +
            '<svg class="heart-outline" viewBox="0 0 120 120" preserveAspectRatio="none" aria-hidden="true"><path d="' + HEART_PATH + '"></path></svg>' +
            stars +
          "</div>" +
          '<ul class="wish-list">' + list + "</ul>" +
          '<form class="wish-add" id="wish-add"><input type="text" maxlength="80" placeholder="想一起做的事…" aria-label="新的心愿"><button class="pixel-btn small" type="submit">种一颗星</button></form>' +
        "</div>";

      bind();
    }

    function bind() {
      Array.prototype.forEach.call(body.querySelectorAll(".wish-star"), function (button) {
        button.addEventListener("click", function () { toggle(button.getAttribute("data-id")); });
      });
      Array.prototype.forEach.call(body.querySelectorAll(".wish-del"), function (button) {
        button.addEventListener("click", function () { remove(button.getAttribute("data-id")); });
      });
      var form = byId("wish-add");
      if (form) {
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          var input = form.querySelector("input");
          var text = input.value.trim();
          if (text) add(text);
        });
      }
    }

    function applyServer(data) {
      items = data.items || items;
      render();
    }

    async function toggle(id) {
      if (api) {
        try { applyServer(await apiSend("/plans", "POST", { action: "toggle", id: id }, false)); }
        catch (error) { showToast("没点亮：" + (error && error.message ? error.message : error), true); }
        return;
      }
      items = items.map(function (item) {
        if (item.id !== id) return item;
        return { id: item.id, text: item.text, done: !item.done };
      });
      persistLocal();
      render();
    }

    async function add(text) {
      if (api) {
        try {
          applyServer(await apiSend("/plans", "POST", { action: "add", text: text }, false));
          showToast("种下一颗星");
        } catch (error) {
          showToast("没种下去，再试一次", true);
        }
        return;
      }
      items = items.concat([{ id: "local-" + Date.now(), text: text, done: false }]);
      persistLocal();
      render();
      showToast("种下一颗星（本地预览）");
    }

    async function remove(id) {
      if (!(await askConfirm("把这颗心愿拿下来？"))) return;
      if (api) {
        try {
          applyServer(await apiSend("/plans", "POST", { action: "remove", id: id }, false));
          showToast("拿下来了");
        } catch (error) {
          showToast("没拿下来，再试一次", true);
        }
        return;
      }
      items = items.filter(function (item) { return item.id !== id; });
      persistLocal();
      render();
    }

    load();
  }

  /* ------------------------------ 岛上地图 -------------------------------- */

  function renderMap(body) {
    var miniW = 300;
    var miniH = Math.round(miniW * WORLD_H / WORLD_W);
    var list = buildings.map(function (b) {
      return '<button class="map-item" type="button" data-loc="' + esc(b.id) + '">' +
        '<span class="map-name">' + esc(b.name) + "</span>" +
        '<span class="map-sub">' + esc((C.locations && C.locations[b.id] && C.locations[b.id].sub) || "") + "</span></button>";
    }).join("");

    body.innerHTML = '<div class="map-wrap">' +
      '<canvas class="mini-map" id="mini-map" width="' + miniW + '" height="' + miniH + '"></canvas>' +
      '<p class="map-legend">点地图上的房子，或下面的名字</p>' +
      '<div class="map-list">' + list + "</div></div>";

    var mini = byId("mini-map");
    var mc = mini.getContext("2d");
    mc.imageSmoothingEnabled = false;
    mc.drawImage(worldCanvas, 0, 0, miniW, miniH);

    // 地点标记
    buildings.forEach(function (b) {
      var bx = Math.round((b.x + b.w / 2) * TILE / WORLD_W * miniW);
      var by = Math.round((b.y + b.h) * TILE / WORLD_H * miniH);
      mc.fillStyle = "rgba(75,58,58,.55)";
      mc.fillRect(bx - 3, by - 4, 6, 5);
      mc.fillStyle = "#FFD98A";
      mc.fillRect(bx - 2, by - 3, 4, 3);
    });

    // 玩家位置
    var px = Math.round(player.x / WORLD_W * miniW);
    var py = Math.round(player.y / WORLD_H * miniH);
    mc.fillStyle = "#FFF9F0";
    mc.fillRect(px - 3, py - 3, 6, 6);
    mc.fillStyle = "#C98D94";
    mc.fillRect(px - 2, py - 2, 4, 4);

    function go(b) {
      if (!b) return;
      if (player.sailing) {
        showToast("先开回码头，从船那里上岛");
        return;
      }
      closePanel();
      moveTo(b.door[0], b.door[1], b.id);
      showToast("走过去：" + b.name);
    }

    mini.addEventListener("click", function (event) {
      var rect = mini.getBoundingClientRect();
      var wx = (event.clientX - rect.left) / rect.width * WORLD_W;
      var wy = (event.clientY - rect.top) / rect.height * WORLD_H;
      var b = hitBuilding(wx, wy);
      if (b) go(b);
    });

    Array.prototype.forEach.call(body.querySelectorAll(".map-item"), function (button) {
      button.addEventListener("click", function () {
        var id = button.getAttribute("data-loc");
        var b = buildings.filter(function (item) { return item.id === id; })[0];
        go(b);
      });
    });
  }

  function renderShell(body) {
    var count = shells.filter(function (shell) { return shell.collected; }).length;
    body.innerHTML = '<p class="panel-note">' + esc(C.shellSecret || "") + "</p>" +
      '<p class="shell-count">贝壳 ' + count + " / 3</p>";
  }

  /* ------------------------------ 岛上商店 -------------------------------- */

  var shopTab = "buy";
  var shopBusy = false;

  function shopRow(item, mode, coins) {
    var can = mode === "buy" ? coins >= item.price : item.count > 0;
    return '<div class="shop-item"><span class="shop-dot" style="background:' + esc(item.color || "#E8C6C9") + '"></span>' +
      '<div class="shop-meta"><span class="shop-name">' + esc(item.name) + "</span>" +
      '<span class="shop-sub">' + (mode === "buy" ? (item.food ? "可以喂小狗" : "可以收藏") : "你有 " + item.count + " 个") + "</span></div>" +
      '<span class="shop-price">' + item.price + " 币</span>" +
      '<button class="pixel-btn small" type="button" data-shop="' + mode + '" data-item="' + esc(item.id) + '"' + (can ? "" : " disabled") + ">" +
      (mode === "buy" ? "买" : "卖") + "</button></div>";
  }

  async function renderShop(body) {
    var token = ++panelToken;
    body.innerHTML = '<p class="panel-note">正在打开店门…</p>';
    var profile = activeProfile();
    if (!profile) return;
    if (!(await apiCheck())) {
      body.innerHTML = '<p class="panel-note">本地预览时商店不开门，部署后就能买卖。</p>';
      return;
    }
    var data = null;
    try {
      data = await apiGet("/island/shop?character=" + encodeURIComponent(profile.id));
    } catch (error) {}
    if (token !== panelToken || !state.panelOpen) return;
    if (!data || !data.ok) {
      body.innerHTML = '<p class="panel-note">商店暂时关门了，等会儿再来。</p>';
      return;
    }
    var coins = data.coins;
    var list = shopTab === "buy" ? data.buy : data.sell;
    var rows = list.map(function (item) { return shopRow(item, shopTab, coins); }).join("");
    body.innerHTML = '<div class="shop-wrap">' +
      '<div class="shop-coins"><span class="members-count">岛上商店</span><span class="shop-coins-value">贝壳币 ' + coins + "</span></div>" +
      '<div class="shop-tabs"><button class="shop-tab' + (shopTab === "buy" ? " is-active" : "") + '" type="button" data-shop-tab="buy">买东西</button>' +
      '<button class="shop-tab' + (shopTab === "sell" ? " is-active" : "") + '" type="button" data-shop-tab="sell">卖东西</button></div>' +
      '<div class="shop-list">' + (rows || '<p class="shop-empty">' + (shopTab === "buy" ? "货架空了…" : "没有可以卖的东西。出海钓点鱼、捡点海星吧。") + "</p>") + "</div>" +
      '<p class="members-note">鱼、螃蟹、海带、海星、珍珠都可以卖；贝壳币可以在商店买吃的和花束，也可以点岛上的人「送钱」。</p></div>';

    Array.prototype.forEach.call(body.querySelectorAll("[data-shop-tab]"), function (button) {
      button.addEventListener("click", function () {
        shopTab = button.getAttribute("data-shop-tab");
        renderShop(body);
      });
    });
    Array.prototype.forEach.call(body.querySelectorAll("[data-shop]"), function (button) {
      button.addEventListener("click", async function () {
        if (shopBusy) return;
        shopBusy = true;
        try {
          var response = await fetch("./api/island/shop", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ character: profile.id, action: button.getAttribute("data-shop"), item: button.getAttribute("data-item") })
          });
          var result = await response.json().catch(function () { return null; });
          if (!response.ok || !result || !result.ok) {
            if (result && result.error === "no_coins") showToast("贝壳币不够");
            else showToast("没交易成，再试一次", true);
          } else {
            playerData = result.player || playerData;
            showToast(result.message + "，贝壳币 " + result.coins);
            shopBusy = false;
            renderShop(body);
            return;
          }
        } catch (error) {
          showToast("没交易成，再试一次", true);
        }
        shopBusy = false;
      });
    });
  }

  /* ------------------------------ 祝福墙 -------------------------------- */

  async function renderBlessings(body) {
    var token = ++panelToken;
    body.innerHTML = '<p class="panel-note">正在看墙上的话…</p>';
    var api = await apiCheck();
    var list = [];
    if (api) {
      try {
        var data = await apiGet("/island/blessings");
        list = data.blessings || [];
      } catch (error) {}
    }
    if (token !== panelToken || !state.panelOpen) return;

    var profile = activeProfile();
    var mine = profile ? list.filter(function (item) { return item.character === profile.id; })[0] : null;

    body.innerHTML = '<div class="bless-wall">' +
      '<p class="bless-intro">每个人都能在墙上留一句话，写上就会显示是谁写的；同一个人写新的会替换掉旧的。</p>' +
      (profile ? '<div class="bless-own">' +
        '<textarea id="bless-text" maxlength="120" placeholder="给岛上的人写一句祝福…">' + esc(mine ? mine.text : "") + "</textarea>" +
        '<div class="bless-own-row"><span class="bless-count">' + (mine ? "已经写过一句，再写会替换" : "每个角色一句") + "</span>" +
        '<button class="pixel-btn small" type="button" id="bless-save">' + (mine ? "改一句" : "贴上去") + "</button></div></div>" : "") +
      '<div class="bless-list">' +
        (list.length ? list.map(function (item) {
          return '<div class="bless-note"><canvas class="bless-avatar" data-bless-preview="' + esc(item.character) + '" width="32" height="44"></canvas>' +
            '<div class="bless-content"><p class="bless-author">' + esc(item.name) + " · " + esc(relativeTime(item.at)) + "</p>" +
            '<p class="bless-text">' + esc(item.text) + "</p></div></div>";
        }).join("") : '<p class="bless-empty">墙上还是空的，来写第一句吧。</p>') +
      "</div></div>";

    list.forEach(function (item) {
      var canvasEl = body.querySelector('[data-bless-preview="' + item.character + '"]');
      if (canvasEl) paintAvatarCanvas(canvasEl, item.gender, item.lookId, item.skin);
    });

    var save = byId("bless-save");
    if (save) {
      save.addEventListener("click", async function () {
        var textEl = byId("bless-text");
        var text = String(textEl.value || "").trim().slice(0, 120);
        if (!text) { showToast("先写一句吧"); return; }
        if (!(await apiCheck())) { showToast("本地预览不能写祝福", true); return; }
        try {
          var response = await fetch("./api/island/blessings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ character: profile.id, text: text })
          });
          var result = await response.json().catch(function () { return null; });
          if (!response.ok || !result || !result.ok) throw new Error("fail");
          if (result.reward) {
            playerData = result.player || playerData;
            hideBlessingNotice();
            showToast("祝福写好了，领到 " + result.reward + " 枚贝壳币");
          } else {
            showToast("写好了");
          }
          renderBlessings(body);
        } catch (error) {
          showToast("没写上去，再试一次", true);
        }
      });
    }
  }

  /* ------------------------------ 好友 / 私信 ------------------------------ */

  var socialPollTimer = null;

  function clearSocialPoll() {
    if (socialPollTimer) {
      clearInterval(socialPollTimer);
      socialPollTimer = null;
    }
  }

  function friendStatusClass(status) {
    if (status === "island") return "is-online";
    if (status === "sailing") return "is-sailing";
    return "is-offline";
  }

  function friendStatusText(status) {
    if (status === "island") return "在岛上";
    if (status === "sailing") return "出海";
    return "已下线";
  }

  async function renderSocial(body) {
    clearSocialPoll();
    var profile = activeProfile();
    if (!profile) return;
    body.innerHTML = '<p class="panel-note">正在翻好友列表…</p>';
    var friends = [];
    var requests = [];
    var outgoing = [];
    if (await apiCheck()) {
      try {
        var data = await apiGet("/island/social?character=" + encodeURIComponent(profile.id));
        friends = data.friends || [];
        requests = data.requests || [];
        outgoing = data.outgoing || [];
      } catch (error) {}
    }
    var requestRows = requests.map(function (request) {
      return '<div class="friend-row is-request">' +
        '<canvas class="friend-avatar" data-req-preview="' + esc(request.id) + '" width="38" height="52"></canvas>' +
        '<div class="friend-meta"><span class="friend-name">' + esc(request.name) + "</span>" +
        '<span class="friend-sub">想加你为好友</span></div>' +
        '<div class="request-actions"><button class="pixel-btn small" type="button" data-accept="' + esc(request.id) + '">同意</button>' +
        '<button class="pixel-btn small" type="button" data-decline="' + esc(request.id) + '">拒绝</button></div></div>';
    }).join("");
    var outgoingText = outgoing.length
      ? "等待对方同意：" + outgoing.map(function (item) { return esc(item.name); }).join("、")
      : "";
    var rows = friends.map(function (friend) {
      return '<div class="friend-row" data-friend="' + esc(friend.id) + '">' +
        '<canvas class="friend-avatar" data-friend-preview="' + esc(friend.id) + '" width="38" height="52"></canvas>' +
        '<div class="friend-meta"><span class="friend-name">' + esc(friend.name) + "</span>" +
        '<span class="friend-sub">' + (friend.lastMessage ? esc(friend.lastMessage) : "还没有私信，打个招呼吧") + "</span></div>" +
        '<span class="friend-status ' + friendStatusClass(friend.status) + '">' + friendStatusText(friend.status) + "</span>" +
        '<span class="friend-favor">好感 ' + Math.round(friend.favor) + "</span></div>";
    }).join("");

    body.innerHTML = '<div class="social-wrap">' +
      '<div class="members-head"><span class="members-count">好友 ' + friends.length + " 个" + (requests.length ? " · " + requests.length + " 个申请" : "") + "</span>" +
      '<button class="pixel-btn small" type="button" id="social-refresh">刷新</button></div>' +
      (requestRows ? '<p class="bag-title">好友申请</p><div class="friend-list">' + requestRows + "</div>" : "") +
      (outgoingText ? '<p class="members-note">' + outgoingText + "</p>" : "") +
      (rows ? '<p class="bag-title">我的好友</p><div class="friend-list">' + rows + "</div>" : '<p class="social-empty">还没有好友。<br>在岛上点对方的角色，选「加好友」，等对方同意后就会出现在这里。</p>') +
      '<p class="members-note">在岛上互动、送钱都会增加好感；成为好友后能私信。</p></div>';

    requests.forEach(function (request) {
      var canvasEl = body.querySelector('[data-req-preview="' + request.id + '"]');
      if (canvasEl) paintAvatarCanvas(canvasEl, request.gender, request.lookId, request.skin);
    });
    friends.forEach(function (friend) {
      var canvasEl = body.querySelector('[data-friend-preview="' + friend.id + '"]');
      if (canvasEl) paintAvatarCanvas(canvasEl, friend.gender, friend.lookId, friend.skin);
    });
    function respond(request, accept) {
      fetch("./api/island/friend/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, from: request.id, accept: accept })
      }).then(function (response) {
        return response.json().catch(function () { return null; });
      }).then(function (result) {
        if (!result || !result.ok) { showToast("没处理成，再试一次", true); return; }
        showToast(accept ? "你们成为好友了" : "已拒绝这次好友申请");
        renderSocial(body);
      }).catch(function () { showToast("没处理成，再试一次", true); });
    }
    Array.prototype.forEach.call(body.querySelectorAll("[data-accept]"), function (button) {
      button.addEventListener("click", function () {
        var request = requests.filter(function (item) { return item.id === button.getAttribute("data-accept"); })[0];
        if (request) respond(request, true);
      });
    });
    Array.prototype.forEach.call(body.querySelectorAll("[data-decline]"), function (button) {
      button.addEventListener("click", function () {
        var request = requests.filter(function (item) { return item.id === button.getAttribute("data-decline"); })[0];
        if (request) respond(request, false);
      });
    });
    Array.prototype.forEach.call(body.querySelectorAll("[data-friend]"), function (row) {
      row.addEventListener("click", function () {
        var friend = friends.filter(function (item) { return item.id === row.getAttribute("data-friend"); })[0];
        if (friend) renderDm(body, friend);
      });
    });
    var refresh = byId("social-refresh");
    if (refresh) refresh.addEventListener("click", function () { renderSocial(body); });
  }

  function paintDmMessages(container, messages, myId) {
    if (!container) return;
    if (!messages.length) {
      container.innerHTML = '<p class="dm-msg is-empty">还没有消息，先说点什么吧。</p>';
      return;
    }
    container.innerHTML = "";
    messages.forEach(function (message) {
      var bubble = document.createElement("div");
      bubble.className = "dm-msg " + (message.from === myId ? "is-mine" : "is-theirs");
      bubble.textContent = message.text;
      container.appendChild(bubble);
    });
    container.scrollTop = container.scrollHeight;
  }

  async function renderDm(body, friend) {
    clearSocialPoll();
    var profile = activeProfile();
    if (!profile || !friend) return;
    body.innerHTML = '<p class="panel-note">正在打开和 ' + esc(friend.name) + " 的私信…</p>";

    body.innerHTML = '<div class="dm-wrap">' +
      '<div class="dm-head"><button class="pixel-btn small" type="button" id="dm-back">◀ 好友</button>' +
      '<span class="dm-title">' + esc(friend.name) + " · 好感 " + Math.round(friend.favor) + "</span></div>" +
      '<div class="dm-log" id="dm-log"></div>' +
      '<form class="dm-form" id="dm-form"><input id="dm-input" type="text" maxlength="140" placeholder="给 " + esc(friend.name) + " 说点什么…" autocomplete="off">' +
      '<button class="pixel-btn small" type="submit">发送</button></form></div>';

    async function loadMessages() {
      if (!state.panelOpen) return;
      try {
        var data = await apiGet("/island/dm?character=" + encodeURIComponent(profile.id) + "&friend=" + encodeURIComponent(friend.id));
        var log = byId("dm-log");
        if (!log) return;
        paintDmMessages(log, data.messages || [], profile.id);
      } catch (error) {}
    }

    await loadMessages();
    var back = byId("dm-back");
    if (back) back.addEventListener("click", function () { renderSocial(body); });
    var form = byId("dm-form");
    if (form) {
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        var input = byId("dm-input");
        var text = String(input.value || "").trim().slice(0, 140);
        if (!text) return;
        input.value = "";
        try {
          var response = await fetch("./api/island/dm", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ character: profile.id, to: friend.id, text: text })
          });
          var result = await response.json().catch(function () { return null; });
          if (!response.ok || !result || !result.ok) throw new Error("fail");
          await loadMessages();
        } catch (error) {
          input.value = text;
          showToast("私信没发出去，再试一次", true);
        }
      });
    }
    socialPollTimer = setInterval(function () {
      if (!state.panelOpen) { clearSocialPoll(); return; }
      loadMessages();
    }, 2500);
  }

  /* ------------------------------ 上岛成员 -------------------------------- */

  function relativeTime(timestamp) {
    var diff = Date.now() - Number(timestamp || 0);
    if (!Number.isFinite(diff) || diff < 0) diff = 0;
    var minute = 60000;
    if (diff < minute) return "刚刚";
    if (diff < 60 * minute) return Math.floor(diff / minute) + " 分钟前";
    if (diff < 24 * 60 * minute) return Math.floor(diff / (60 * minute)) + " 小时前";
    return Math.floor(diff / (24 * 60 * minute)) + " 天前";
  }

  var MEMBER_STATUS = { island: "在岛上", sailing: "出海", offline: "已下线" };

  async function renderMembers(body) {
    var token = ++panelToken;
    body.innerHTML = '<p class="panel-note">正在数人头…</p>';
    var api = await apiCheck();
    var members = [];
    if (api) {
      try {
        var data = await apiGet("/island/members");
        members = data.members || [];
      } catch (error) {}
    }
    if (token !== panelToken || !state.panelOpen) return;

    if (!members.length) {
      var current = activeProfile();
      if (current) {
        members = [{ id: current.id, name: current.name, gender: current.gender, lookId: current.lookId, status: "island", lastSeen: Date.now() }];
      }
    }

    var rows = members.map(function (member) {
      var status = MEMBER_STATUS[member.status] ? member.status : "offline";
      var timeText = status === "offline"
        ? "上次在线 " + relativeTime(member.lastSeen)
        : (status === "sailing" ? "正在海上" : "正在岛上");
      return '<div class="member-row">' +
        '<canvas class="member-avatar" data-member-preview="' + esc(member.id) + '" width="40" height="54"></canvas>' +
        '<div class="member-meta"><span class="member-name">' + esc(member.name) + "</span>" +
        '<span class="member-time">' + esc(timeText) + "</span></div>" +
        '<span class="member-status status-' + status + '">' + MEMBER_STATUS[status] + "</span></div>";
    }).join("");

    body.innerHTML = '<div class="members-wrap">' +
      '<div class="members-head"><span class="members-count">上岛成员 ' + members.length + " 个</span>" +
      '<button class="pixel-btn small" type="button" id="members-refresh">刷新</button></div>' +
      '<div class="member-list">' + (rows || '<div class="members-empty">还没有人上岛</div>') + "</div>" +
      '<p class="members-note">状态来自服务器：在岛上 / 出海 / 已下线。对方超过 30 秒没动静会先算下线。</p></div>';

    Array.prototype.forEach.call(body.querySelectorAll("[data-member-preview]"), function (canvasEl) {
      var member = members.filter(function (item) { return item.id === canvasEl.getAttribute("data-member-preview"); })[0];
      if (member) paintAvatarCanvas(canvasEl, member.gender, member.lookId, member.skin);
    });
    var refresh = byId("members-refresh");
    if (refresh) refresh.addEventListener("click", function () { renderMembers(body); });
  }

  /* ------------------------------ 上岛公告 -------------------------------- */

  var blessingNoticeShown = false;
  var blessingNoticeLoading = false;

  function showBlessingNotice() {
    var layer = byId("notice-layer");
    if (!layer) return;
    var config = (C.blessingNotice) || {};
    var title = byId("notice-title");
    var text = byId("notice-text");
    var ok = byId("notice-ok");
    var later = byId("notice-later");
    if (title) title.textContent = config.subtitle || "新上岛的人，先去祝福墙";
    if (text) text.textContent = config.text || "先去祝福墙写一句祝福，写完可以领贝壳币。";
    if (ok) ok.textContent = config.ok || "这就去";
    if (later) later.textContent = config.later || "稍后再去";
    layer.hidden = false;
    blessingNoticeShown = true;
  }

  function hideBlessingNotice() {
    var layer = byId("notice-layer");
    if (layer) layer.hidden = true;
    blessingNoticeShown = false;
  }

  async function checkBlessingNotice() {
    if (blessingNoticeLoading) return;
    var profile = activeProfile();
    if (!profile || state.creatorOpen) return;
    blessingNoticeLoading = true;
    try {
      if (!(await apiCheck())) { blessingNoticeLoading = false; return; }
      var data = await apiGet("/island/blessings");
      var mine = (data.blessings || []).some(function (item) { return item.character === profile.id; });
      if (mine) hideBlessingNotice();
      else if (!blessingNoticeShown) showBlessingNotice();
    } catch (error) {}
    blessingNoticeLoading = false;
  }

  /* ------------------------------ 管理员天气 ------------------------------ */

  var weatherAdminOpen = false;

  function updateWeatherAdminVisibility() {
    var button = byId("btn-weather-admin");
    if (!button) return;
    button.hidden = isSleeping || soloAction || state.panelOpen || state.creatorOpen || interaction || wheelOpen || gateOpen || blessingNoticeShown || weatherAdminOpen;
  }

  function openWeatherAdmin() {
    var layer = byId("weather-layer");
    if (!layer) return;
    weatherAdminOpen = true;
    var error = byId("weather-error");
    var input = byId("weather-code");
    if (error) error.textContent = "";
    if (input) input.value = "";
    var grid = byId("weather-grid");
    if (grid) {
      Array.prototype.forEach.call(grid.querySelectorAll("[data-weather]"), function (button) {
        button.classList.toggle("is-active", button.getAttribute("data-weather") === stateWeather.type);
      });
    }
    layer.hidden = false;
    if (input) setTimeout(function () { input.focus(); }, 60);
  }

  function closeWeatherAdmin() {
    var layer = byId("weather-layer");
    if (layer) layer.hidden = true;
    weatherAdminOpen = false;
  }

  function weatherAdminError(text) {
    var error = byId("weather-error");
    if (error) error.textContent = text || "";
  }

  async function setAdminWeather(type) {
    var input = byId("weather-code");
    var code = input ? input.value.trim() : "";
    if (!code) { weatherAdminError("先输入管理密码"); return; }
    weatherAdminError("");
    try {
      var response = await fetch("./api/island/weather", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + code },
        body: JSON.stringify({ type: type })
      });
      var data = await response.json().catch(function () { return null; });
      if (response.status === 401) { weatherAdminError("管理密码不对"); return; }
      if (!response.ok || !data || !data.ok) { weatherAdminError("天气没切成，再试一次"); return; }
      closeWeatherAdmin();
      applyWeather(data.weather);
    } catch (error) {
      weatherAdminError("天气没切成，再试一次");
    }
  }

  /* ------------------------------ 天气 / 回码头 ---------------------------- */

  function updateWeatherChip() {
    var nameEl = byId("weather-name");
    var tagEl = byId("weather-tag");
    if (nameEl) nameEl.textContent = stateWeather.name || "晴朗";
    if (tagEl) tagEl.textContent = stateWeather.tag || "";
  }

  function applyWeather(weather) {
    if (!weather || !weather.type) return;
    var previous = stateWeather;
    var changed = !previous || previous.type !== weather.type;
    stateWeather = weather;
    updateWeatherChip();
    if (!changed) return;

    if (previous && previous.type !== weather.type && !isSleeping) {
      showToast("天气变了：" + (weather.name || weather.type));
    }
    if (weather.frozen && player.sailing) {
      player.sailing = false;
      player.path = [];
      player.pending = null;
      player.walking = false;
      showToast("海面结冰了，可以直接走过去");
      updateBoatActions();
    }
    if (!weather.frozen && previous && previous.frozen && !player.sailing && waterAtPixel(player.x, player.y)) {
      returnToDock(true);
      showToast("冰化了，回到码头上");
    }
    if (weather.noSeaFish) {
      if (player.sailing) {
        returnToDock(true);
        showToast("暴雨来了，被浪推回码头");
      }
      updateBoatActions();
      updatePondAction();
    }
    syncIsland();
  }

  function returnToDock(silent) {
    player.sailing = false;
    player.path = [];
    player.pending = null;
    player.walking = false;
    player.x = 28 * TILE + 8;
    player.y = 39 * TILE + 8;
    player.facing = -1;
    updateCamera(1);
    updateHint();
    updateBoatActions();
    if (!silent) {
      spawnHearts(player.x, player.y - 12, 3);
      showToast("回到码头了");
    }
    syncIsland();
  }

  function updateReturnDock() {
    var button = byId("btn-return-dock");
    if (!button) return;
    button.hidden = isSleeping || soloAction || state.panelOpen || state.creatorOpen || interaction || wheelOpen || blessingNoticeShown;
  }

  /* ------------------------------ 世界聊天 -------------------------------- */

  var chatMessages = [];
  var chatSince = 0;
  var chatSeen = {};
  var chatExpanded = false;
  var chatBound = false;

  function updateChatVisibility() {
    var box = byId("world-chat");
    if (!box) return;
    box.hidden = !activeProfile();
  }

  function appendChatMessage(message) {
    if (!message || !message.id || chatSeen[message.id]) return;
    chatSeen[message.id] = true;
    chatMessages.push(message);
    while (chatMessages.length > 60) chatMessages.shift();
    renderChatMessages();
    var latest = byId("chat-latest");
    if (latest) {
      latest.textContent = message.type === "chat" ? (message.name + "：" + message.text) : message.text;
    }
  }

  function applyChatMessages(list) {
    (list || []).forEach(appendChatMessage);
  }

  function renderChatMessages() {
    var log = byId("chat-log");
    if (!log) return;
    if (!chatMessages.length) {
      log.innerHTML = '<p class="chat-line is-system">还没有人说话。</p>';
      return;
    }
    log.innerHTML = "";
    chatMessages.slice(-40).forEach(function (message) {
      var line = document.createElement("p");
      line.className = "chat-line " + (message.type === "chat" ? "is-chat" : "is-system");
      if (message.type === "chat") {
        var name = document.createElement("b");
        name.textContent = message.name + "：";
        line.appendChild(name);
        line.appendChild(document.createTextNode(message.text));
      } else {
        line.textContent = message.text;
      }
      log.appendChild(line);
    });
    log.scrollTop = log.scrollHeight;
  }

  function setChatExpanded(expanded) {
    chatExpanded = !!expanded;
    var box = byId("world-chat");
    if (!box) return;
    box.classList.toggle("is-collapsed", !chatExpanded);
    if (chatExpanded) {
      renderChatMessages();
      var input = byId("chat-input");
      if (input) setTimeout(function () { input.focus(); }, 60);
    }
  }

  async function sendChatText(text) {
    var profile = activeProfile();
    if (!profile) { showToast("先创建一个角色再说话"); return false; }
    var value = String(text || "").trim().slice(0, 80);
    if (!value) return false;
    if (!(await apiCheck())) { showToast("本地预览不能发世界消息", true); return false; }
    try {
      var response = await fetch("./api/island/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, text: value })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) {
        if (response.status === 429) showToast("说慢一点，一句一句来");
        else showToast("没发出去，等会儿再试", true);
        return false;
      }
      if (data.message) appendChatMessage(data.message);
      return true;
    } catch (error) {
      showToast("没发出去，等会儿再试", true);
      return false;
    }
  }

  function initChat() {
    if (chatBound) return;
    chatBound = true;
    var toggle = byId("chat-toggle");
    if (toggle) toggle.addEventListener("click", function () { setChatExpanded(!chatExpanded); });
    var form = byId("chat-form");
    if (form) {
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        var input = byId("chat-input");
        if (!input) return;
        var text = input.value;
        input.value = "";
        var ok = await sendChatText(text);
        if (!ok && input) input.value = text;
      });
    }
    renderChatMessages();
  }

  /* ------------------------------ 宠物好感度 ------------------------------ */

  var selectedPetId = null;
  var playerData = null;
  var lastPetMessage = "";
  var lastPetId = null;
  var petActionBusy = false;
  var gathering = false;
  var gatheringKind = null;
  var fishingEffect = null;

  function petById(id) {
    for (var i = 0; i < pets.length; i++) if (pets[i].id === id) return pets[i];
    return null;
  }

  function paintPetPreview(canvasEl, pet) {
    var set = sprites.pets && sprites.pets[pet.kind];
    if (!set || !canvasEl) return;
    var g = canvasEl.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvasEl.width, canvasEl.height);
    var sprite = set[0];
    var scale = Math.max(1, Math.floor(Math.min(canvasEl.width / sprite.width, canvasEl.height / sprite.height)));
    g.drawImage(sprite, Math.floor((canvasEl.width - sprite.width * scale) / 2), Math.floor((canvasEl.height - sprite.height * scale) / 2), sprite.width * scale, sprite.height * scale);
  }

  function affectionHearts(value) {
    var filled = Math.max(0, Math.min(5, Math.round(value / 20)));
    var text = "";
    for (var i = 0; i < 5; i++) text += i < filled ? "♥" : "♡";
    return text;
  }

  async function loadPlayerData(force) {
    var profile = activeProfile();
    if (!profile) return null;
    if (playerData && playerData.character === profile.id && !force) return playerData;
    if (!(await apiCheck())) return null;
    try {
      var data = await apiGet("/island/player?character=" + encodeURIComponent(profile.id));
      playerData = data.player || null;
      return playerData;
    } catch (error) {
      return null;
    }
  }

  function renderPetPanelBody(body, pet, data) {
    var affection = data && data.pets && data.pets[pet.id] ? data.pets[pet.id].affection : 20;
    var bag = data ? data.bag || [] : [];
    var food = bag.filter(function (item) { return item.food > 0; }).reduce(function (sum, item) { return sum + item.count; }, 0);
    var note = lastPetMessage || pet.line || "汪。";
    body.innerHTML = '<div class="pet-panel">' +
      '<div class="pet-head"><canvas class="pet-preview" id="pet-preview" width="64" height="64"></canvas>' +
        '<div class="pet-head-text"><h3 class="pet-name">' + esc(pet.name) + "</h3>" +
        '<p class="pet-title">' + esc(pet.title || "") + "</p>" +
        '<p class="pet-personality">' + esc(pet.personality || "") + "</p></div></div>" +
      '<p class="pet-desc">' + esc(pet.desc || "") + "</p>" +
      '<div class="affection-row"><span class="affection-label">好感度</span>' +
        '<div class="affection-bar"><i style="width:' + Math.max(0, Math.min(100, affection)) + '%"></i></div>' +
        '<span class="affection-value">' + Math.round(affection) + " / 100</span></div>" +
      '<p class="affection-hearts">' + affectionHearts(affection) + "</p>" +
      '<div class="pet-actions">' +
        '<button class="pixel-btn small" type="button" data-pet-action="pet">摸摸</button>' +
        '<button class="pixel-btn small" type="button" data-pet-action="feed"' + (food > 0 ? "" : " disabled") + ">喂食</button>" +
        '<button class="pixel-btn small" type="button" data-pet-action="play">逗它玩</button>' +
      "</div>" +
      '<p class="pet-note" id="pet-note">' + esc(note) + "</p>" +
      '<p class="pet-bag-note">' + (food > 0 ? "储物袋里有 " + food + " 份吃的（鱼 / 螃蟹 / 海带）。" : "储物袋里没有吃的，先去海上钓鱼或捕猎。") + "</p>" +
      "</div>";
    paintPetPreview(byId("pet-preview"), pet);
    Array.prototype.forEach.call(body.querySelectorAll("[data-pet-action]"), function (button) {
      button.addEventListener("click", function () {
        petAction(button.getAttribute("data-pet-action"), pet, body);
      });
    });
  }

  async function renderPetPanel(body) {
    var pet = petById(selectedPetId) || pets[0];
    if (!pet) {
      body.innerHTML = '<div class="empty-state"><p>小狗跑丢了…</p></div>';
      return;
    }
    if (lastPetId !== pet.id) {
      lastPetId = pet.id;
      lastPetMessage = "";
    }
    body.innerHTML = '<p class="panel-note">小狗跑过来了…</p>';
    var data = await loadPlayerData(true);
    if (!state.panelOpen) return;
    renderPetPanelBody(body, pet, data);
  }

  async function petAction(action, pet, body) {
    if (petActionBusy) return;
    if (!(await apiCheck())) {
      showToast("本地预览不能互动：部署后或 node server/server.js --static 打开", true);
      return;
    }
    var profile = activeProfile();
    if (!profile) return;
    petActionBusy = true;
    try {
      var response = await fetch("./api/island/pet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, pet: pet.id, action: action })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) {
        if (data && data.error === "no_food") showToast("储物袋里没有吃的，先去海上钓鱼");
        else if (data && data.error === "cooldown") showToast("它还在回味刚才，等 " + Math.ceil(Number(data.wait || 0) / 1000) + " 秒再试");
        else showToast("小狗没理你，再试一次", true);
        petActionBusy = false;
        renderPetPanel(body);
        return;
      }
      playerData = data.player || playerData;
      lastPetMessage = (data.message || "") + (data.delta > 0 ? "（好感 +" + data.delta + "）" : data.delta < 0 ? "（好感 " + data.delta + "）" : "");
      spawnHearts(pet.x, pet.y - 8, data.delta > 0 ? 5 : 2);
      showToast(data.message || "汪。");
      petActionBusy = false;
      renderPetPanel(body);
    } catch (error) {
      petActionBusy = false;
      showToast("没连上服务器，再试一次", true);
    }
  }

  /* ------------------------------ 钓鱼 / 捕猎 ------------------------------ */

  var wheelOpen = false;
  var wheelTimer = null;
  var gatherCooldowns = { fish: 0, net: 0 };

  function updatePondAction() {
    var button = byId("btn-pond");
    if (!button) return;
    var pondCenterX = 36.5 * TILE;
    var pondCenterY = 28.5 * TILE;
    var nearPond = !player.sailing && Math.hypot(player.x - pondCenterX, player.y - pondCenterY) < 160;
    var show = nearPond && !stateWeather.noSeaFish && !isSleeping && !soloAction && !state.panelOpen && !state.creatorOpen && !interaction && !wheelOpen;
    button.hidden = !show;
    if (!show) return;
    var cool = Math.max(0, gatherCooldowns.pond - Date.now());
    button.disabled = gathering || cool > 0;
    button.textContent = cool > 0 ? "湖边 " + Math.ceil(cool / 1000) + "s" : "湖边钓鱼";
  }

  function updateBoatActions() {
    var bar = byId("boat-actions");
    if (!bar) return;
    var onSea = player.sailing || (stateWeather.frozen && waterAtPixel(player.x, player.y));
    var show = onSea && !stateWeather.noSeaFish && !isSleeping && !soloAction && !state.panelOpen && !state.creatorOpen && !interaction && !wheelOpen;
    bar.hidden = !show;
    if (!show) return;
    var fish = byId("btn-fish");
    var net = byId("btn-net");
    var now = Date.now();
    var fishCool = Math.max(0, gatherCooldowns.fish - now);
    var netCool = Math.max(0, gatherCooldowns.net - now);
    if (fish) {
      fish.disabled = gathering || fishCool > 0;
      fish.textContent = fishCool > 0 ? "钓鱼 " + Math.ceil(fishCool / 1000) + "s" : "钓鱼";
    }
    if (net) {
      net.disabled = gathering || netCool > 0;
      net.textContent = netCool > 0 ? "捕猎 " + Math.ceil(netCool / 1000) + "s" : "捕猎";
    }
  }

  function drawWheel(ctx2, segments, rotation) {
    var size = 320;
    var cx = size / 2;
    var cy = size / 2;
    var radius = size / 2 - 10;
    var total = segments.reduce(function (sum, item) { return sum + item.weight; }, 0) || 1;
    ctx2.clearRect(0, 0, size, size);
    ctx2.save();
    ctx2.translate(cx, cy);
    var acc = 0;
    segments.forEach(function (segment) {
      var start = -Math.PI / 2 + acc / total * Math.PI * 2 + rotation;
      var end = start + segment.weight / total * Math.PI * 2;
      ctx2.beginPath();
      ctx2.moveTo(0, 0);
      ctx2.arc(0, 0, radius, start, end);
      ctx2.closePath();
      ctx2.fillStyle = segment.color || "#E8C6C9";
      ctx2.fill();
      ctx2.strokeStyle = "#4B3A3A";
      ctx2.lineWidth = 2;
      ctx2.stroke();
      var mid = start + (segment.weight / total * Math.PI * 2) / 2;
      ctx2.save();
      ctx2.rotate(mid);
      ctx2.translate(radius * 0.66, 0);
      ctx2.rotate(-mid);
      ctx2.fillStyle = "#4B3A3A";
      ctx2.font = "bold 11px sans-serif";
      ctx2.textAlign = "center";
      ctx2.textBaseline = "middle";
      ctx2.fillText(segment.name, 0, 0);
      ctx2.restore();
      acc += segment.weight;
    });
    ctx2.beginPath();
    ctx2.arc(0, 0, 24, 0, Math.PI * 2);
    ctx2.fillStyle = "#FFF9F0";
    ctx2.fill();
    ctx2.lineWidth = 3;
    ctx2.strokeStyle = "#4B3A3A";
    ctx2.stroke();
    ctx2.fillStyle = "#C98D94";
    ctx2.font = "bold 13px sans-serif";
    ctx2.textAlign = "center";
    ctx2.textBaseline = "middle";
    ctx2.fillText("?", 0, 0);
    ctx2.restore();
  }

  function closeWheel() {
    if (wheelTimer) { clearTimeout(wheelTimer); wheelTimer = null; }
    wheelOpen = false;
    var layer = byId("wheel-layer");
    if (layer) layer.hidden = true;
    updateBoatActions();
  }

  function openWheel(kind, segments, item, cooldownMs) {
    var layer = byId("wheel-layer");
    var canvasEl = byId("wheel-canvas");
    var title = byId("wheel-title");
    var result = byId("wheel-result");
    var close = byId("wheel-close");
    if (!layer || !canvasEl) return;
    wheelOpen = true;
    layer.hidden = false;
    if (title) title.textContent = kind === "fish" ? "钓鱼转盘" : kind === "net" ? "捕猎转盘" : "湖边钓鱼转盘";
    if (result) result.textContent = "转一转…";
    if (close) close.hidden = true;
    gatherCooldowns[kind] = Date.now() + (Number(cooldownMs) || 6500);
    var ctx2 = canvasEl.getContext("2d");
    ctx2.imageSmoothingEnabled = false;
    var total = segments.reduce(function (sum, segment) { return sum + segment.weight; }, 0) || 1;
    var acc = 0;
    var targetIndex = segments.findIndex(function (segment) { return segment.id === (item ? item.id : "nothing"); });
    if (targetIndex < 0) targetIndex = 0;
    var targetMid = 0;
    for (var i = 0; i < segments.length; i++) {
      var span = segments[i].weight / total * Math.PI * 2;
      if (i === targetIndex) { targetMid = acc + span / 2; break; }
      acc += span;
    }
    var targetRotation = Math.PI * 2 * 5 - targetMid;
    var startTime = performance.now();
    function frame(now) {
      var p = Math.min(1, (now - startTime) / 2400);
      var ease = 1 - Math.pow(1 - p, 3);
      drawWheel(ctx2, segments, targetRotation * ease);
      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        var successLabel = kind === "fish" ? "钓到：" : kind === "net" ? "捕到：" : "湖里钓到：";
        var failLabel = kind === "fish" ? "这次什么都没钓到" : kind === "net" ? "这次什么都没捕到" : "这次湖里什么都没钓到";
        if (result) result.textContent = item ? (successLabel + item.name) : failLabel;
        if (close) close.hidden = false;
        if (item) {
          spawnHearts(player.x, player.y - 18, 3);
          showToast(successLabel + item.name + " ×1");
        } else {
          showToast(failLabel);
        }
        wheelTimer = setTimeout(closeWheel, 2200);
      }
    }
    requestAnimationFrame(frame);
  }

  async function gather(kind) {
    if (gathering || wheelOpen || state.panelOpen || state.creatorOpen || interaction) return;
    if (Date.now() < gatherCooldowns[kind]) return;
    if (stateWeather.noSeaFish) { showToast("暴雨天不能出海，也不能钓鱼捕猎"); return; }
    if (kind === "pond") {
      if (player.sailing) { showToast("在湖边钓鱼不用坐船"); return; }
      if (Math.hypot(player.x - 36.5 * TILE, player.y - 28.5 * TILE) > 260) { showToast("走到湖边再下竿"); return; }
    } else {
      var onSea = player.sailing || (stateWeather.frozen && waterAtPixel(player.x, player.y));
      if (!onSea) return;
      if (stateWeather.noSeaFish) { showToast("暴雨天不能出海钓鱼"); return; }
    }
    var profile = activeProfile();
    if (!profile) return;
    if (!(await apiCheck())) {
      showToast("本地预览不能钓鱼：部署后或 node server/server.js --static 打开", true);
      return;
    }
    gathering = true;
    updateBoatActions();
    showToast(kind === "fish" ? "甩竿了，等水面动…" : kind === "net" ? "下海捕猎…" : "在湖边下竿…");
    try {
      var response = await fetch("./api/island/gather", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, action: kind })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) {
        if (data && data.error === "storm") {
          showToast("暴雨天不能出海钓鱼");
        } else if (data && data.error === "cooldown") {
          gatherCooldowns[kind] = Date.now() + (Number(data.wait) || 3000);
          showToast("还没收线，等 " + Math.ceil(Number(data.wait || 0) / 1000) + " 秒再试");
        } else {
          showToast(kind === "fish" ? "这次什么都没钓到" : "这次什么都没捕到", true);
        }
      } else {
        playerData = data.player || playerData;
        openWheel(kind, data.segments || [], data.item, data.cooldownMs);
      }
    } catch (error) {
      showToast("网断了，再试一次", true);
    }
    gathering = false;
    updateBoatActions();
  }

  function drawFishingEffect(ox, oy, t) {
    if (!fishingEffect) return;
    var x = player.x - ox;
    var y = player.y - oy;
    var p = Math.min(1, (performance.now() - fishingEffect.start) / 1300);
    var tipX = x + 18;
    var tipY = y - 4 + Math.sin(p * Math.PI) * 2;
    ctx.strokeStyle = "rgba(255,249,240,.75)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(x - 3), Math.round(y - 24));
    ctx.lineTo(Math.round(tipX), Math.round(tipY));
    ctx.stroke();
    ctx.fillStyle = "#C98D94";
    ctx.fillRect(Math.round(tipX) - 1, Math.round(tipY), 2, 2);
    ctx.fillStyle = "#FFF9F0";
    ctx.fillRect(Math.round(tipX) - 2, Math.round(tipY) + 2, 4, 1);
    // 水花
    if (p > 0.5) {
      ctx.fillStyle = "rgba(220,242,238,.7)";
      ctx.fillRect(Math.round(tipX) - 4, Math.round(tipY) + 3, 3, 1);
      ctx.fillRect(Math.round(tipX) + 2, Math.round(tipY) + 4, 3, 1);
    }
  }

  function loadBagSection(body) {
    var section = byId("bag-section");
    var profile = activeProfile();
    if (!section || !profile) return;
    if (!apiCheck) {
      section.innerHTML = '<p class="bag-empty">储物袋在部署后可用。</p>';
      return;
    }
    apiCheck().then(function (ok) {
      if (!ok || !state.panelOpen || !byId("bag-section")) return;
      apiGet("/island/player?character=" + encodeURIComponent(profile.id)).then(function (data) {
        var sectionNow = byId("bag-section");
        if (!sectionNow || !state.panelOpen) return;
        var player = data.player;
        playerData = player;
        var bag = player.bag || [];
        var items = bag.map(function (item) {
          return '<div class="bag-item"><span class="bag-dot" style="background:' + esc(item.color || "#E8C6C9") + '"></span>' +
            '<span class="bag-name">' + esc(item.name) + "</span>" +
            '<span class="bag-count">×' + item.count + "</span></div>";
        }).join("");
        var petLine = pets.map(function (pet) {
          var affection = player.pets && player.pets[pet.id] ? player.pets[pet.id].affection : 20;
          return esc(pet.name) + " " + Math.round(affection);
        }).join(" · ");
        sectionNow.innerHTML = '<p class="bag-coins">贝壳币 ' + (player.coins || 0) + "</p>" +
          '<p class="bag-title">储物袋</p>' +
          (items ? '<div class="bag-grid">' + items + "</div>" : '<p class="bag-empty">还是空的。出海后右下角可以钓鱼或捕猎，得到的东西会放进这里。</p>') +
          '<p class="pet-affection-line">小狗好感：' + petLine + "</p>";
      }).catch(function () {
        var sectionNow = byId("bag-section");
        if (sectionNow) sectionNow.innerHTML = '<p class="bag-empty">储物袋暂时打不开，等会儿再试。</p>';
      });
    });
  }

  /* ------------------------------ 角色大档案 ------------------------------ */

  var selectedProfileId = null;
  var selectedProfileRemote = null;

  function openProfile(remote) {
    selectedProfileRemote = remote || null;
    var self = activeProfile();
    selectedProfileId = remote ? remote.id : (self ? self.id : null);
    if (!selectedProfileId) return;
    openPanel("profile");
  }

  function profileStatusClass(status) {
    if (status === "island") return "is-online";
    if (status === "sailing") return "is-sailing";
    return "is-offline";
  }

  function profileStatusText(status) {
    if (status === "island") return "在岛上";
    if (status === "sailing") return "出海";
    return "已下线";
  }

  var profileDmTimer = null;

  function clearProfileDmPoll() {
    if (profileDmTimer) {
      clearInterval(profileDmTimer);
      profileDmTimer = null;
    }
  }

  async function renderProfile(body) {
    clearProfileDmPoll();
    var self = activeProfile();
    var targetId = selectedProfileId || (self ? self.id : null);
    if (!self || !targetId) return;
    body.innerHTML = '<p class="panel-note">正在翻档案…</p>';
    var data = null;
    var selfPlayer = null;
    if (await apiCheck()) {
      try {
        data = await apiGet("/island/profile?character=" + encodeURIComponent(targetId) + "&viewer=" + encodeURIComponent(self.id));
      } catch (error) {}
      try {
        var own = await apiGet("/island/player?character=" + encodeURIComponent(self.id));
        selfPlayer = own.player || null;
      } catch (error) {}
    }
    if (!state.panelOpen || selectedProfileId !== targetId) return;
    if (!data || !data.ok) {
      body.innerHTML = '<p class="panel-note">这份档案暂时打不开。</p>';
      return;
    }

    var member = data.member;
    var player = data.player || { pets: {}, bag: [], coins: 0 };
    var friends = data.friends || [];
    var relation = data.relation;
    var isSelf = targetId === self.id;
    var remote = isSelf ? null : selectedProfileRemote;
    var online = member.status !== "offline";
    var friend = relation ? !!relation.friends : false;

    var petRows = pets.map(function (pet) {
      var affection = player.pets && player.pets[pet.id] ? player.pets[pet.id].affection : 0;
      return '<div class="profile-pet-row"><span class="profile-pet-name">' + esc(pet.name) + "</span>" +
        '<span class="profile-pet-hearts">' + affectionHearts(affection) + "</span>" +
        '<span class="profile-pet-value">' + Math.round(affection) + " / 100</span></div>";
    }).join("");

    var friendRows = friends.length ? friends.map(function (item) {
      return '<div class="profile-friend-row"><span class="profile-friend-name">' + esc(item.name) + "</span>" +
        '<span class="profile-status ' + friendStatusClass(item.status) + '">' + friendStatusText(item.status) + "</span>" +
        '<span class="profile-friend-favor">好感 ' + Math.round(item.favor) + "</span></div>";
    }).join("") : '<p class="profile-empty">还没有好友。</p>';

    var bagGrid = (player.bag || []).length ? '<div class="profile-bag">' + player.bag.map(function (item) {
      return '<div class="bag-item"><span class="bag-dot" style="background:' + esc(item.color || "#E8C6C9") + '"></span>' +
        '<span class="bag-name">' + esc(item.name) + "</span><span class=\"bag-count\">×" + item.count + "</span></div>";
    }).join("") + "</div>" : '<p class="profile-empty">储物袋是空的。</p>';

    var myBag = (selfPlayer && selfPlayer.bag) ? selfPlayer.bag : [];
    var giftChoices = myBag.filter(function (item) { return item.count > 0; });
    var giftPicker = '<div class="profile-gift-picker" id="profile-gift-picker" hidden>' +
      (giftChoices.length ? giftChoices.map(function (item) {
        return '<button class="pixel-btn small" type="button" data-gift-id="' + esc(item.id) + '">' + esc(item.name) + " ×" + item.count + "</button>";
      }).join("") : '<p class="profile-empty">储物袋里没有能送的东西。</p>') + "</div>";

    var actions = "";
    if (!isSelf) {
      if (friend) {
        actions = '<div class="profile-actions">' +
          '<button class="pixel-btn small" type="button" data-profile-action="wave">招手</button>' +
          '<button class="pixel-btn small" type="button" data-profile-action="heart">比心</button>' +
          '<button class="pixel-btn small" type="button" data-profile-action="flower">送花</button>' +
          '<button class="pixel-btn small" type="button" data-profile-action="hug">抱抱</button>' +
          '<span class="profile-money-wrap">' +
            '<input class="profile-money-input" id="profile-money-amount" type="number" min="1" max="9999" value="5" inputmode="numeric" aria-label="送钱数量">' +
            '<button class="pixel-btn small" type="button" data-profile-action="money">送钱</button>' +
          "</span>" +
          '<button class="pixel-btn small" type="button" data-profile-action="giftitem">送礼物</button>' +
          "</div>" + giftPicker +
          (!online ? '<p class="profile-empty">TA 现在不在岛上，互动要等上线。</p>' : "");
      } else {
        actions = '<p class="profile-empty">成为好友后才能互动、送钱、送礼物和私信。</p>' +
          '<div class="profile-actions"><button class="pixel-btn small" type="button" data-profile-action="friend">加好友</button></div>';
      }
    }
    var relationLine = isSelf
      ? "这是你自己的档案。"
      : relation
        ? (friend ? "你们是好友 · 好感 " + Math.round(relation.favor) : "还不是好友 · 互动需要对方同意好友申请")
        : "";

    var dmSection = (!isSelf && friend)
      ? '<div class="profile-section"><p class="profile-section-title">私信</p>' +
        '<div class="dm-log profile-dm-log" id="profile-dm-log"></div>' +
        '<form class="dm-form" id="profile-dm-form"><input id="profile-dm-input" type="text" maxlength="140" placeholder="给 ' + esc(member.name) + ' 说点什么…" autocomplete="off">' +
        '<button class="pixel-btn small" type="submit">发送</button></form></div>'
      : "";

    body.innerHTML = '<div class="profile-wrap">' +
      '<div class="profile-head"><canvas class="profile-avatar" id="profile-avatar" width="54" height="72"></canvas>' +
        '<div class="profile-head-text"><h3 class="profile-name">' + esc(member.name) + "</h3>" +
        '<span class="profile-status ' + profileStatusClass(member.status) + '">' + profileStatusText(member.status) + "</span>" +
        '<p class="profile-coins">贝壳币 ' + Math.round(player.coins || 0) + "</p></div></div>" +
      actions +
      (relationLine ? '<p class="profile-relation">' + esc(relationLine) + "</p>" : "") +
      '<div class="profile-section"><p class="profile-section-title">和每只小狗的关系</p>' + petRows + "</div>" +
      '<div class="profile-section"><p class="profile-section-title">好友（' + friends.length + "）</p>" + friendRows + "</div>" +
      dmSection +
      '<div class="profile-section"><p class="profile-section-title">钱和储物袋</p>' +
      '<p class="profile-coins">贝壳币 ' + Math.round(player.coins || 0) + "</p>" + bagGrid + "</div>" +
      "</div>";

    paintAvatarCanvas(byId("profile-avatar"), member.gender, member.lookId, member.skin);

    var target = remote || { id: member.id, name: member.name };

    Array.prototype.forEach.call(body.querySelectorAll("[data-profile-action]"), function (button) {
      button.addEventListener("click", function () {
        var action = button.getAttribute("data-profile-action");
        if (action === "friend") {
          addFriend(target);
          setTimeout(function () { if (state.panelOpen) renderProfile(body); }, 1400);
          return;
        }
        if (action === "money") {
          var input = byId("profile-money-amount");
          var amount = Math.floor(Number(input && input.value));
          if (!Number.isFinite(amount) || amount < 1) { showToast("送钱数量至少 1 枚"); return; }
          if (amount > 9999) { showToast("一次最多送 9999 枚"); return; }
          sendGift(target, amount);
          setTimeout(function () { if (state.panelOpen) renderProfile(body); }, 1400);
          return;
        }
        if (action === "giftitem") {
          var picker = byId("profile-gift-picker");
          if (picker) picker.hidden = !picker.hidden;
          return;
        }
        if (!remote) { showToast("对方不在岛上"); return; }
        if (!friend) { showToast("先加好友，等对方同意之后再互动"); return; }
        emoteTarget = remote;
        closePanel();
        sendEmote(action);
      });
    });

    Array.prototype.forEach.call(body.querySelectorAll("[data-gift-id]"), function (button) {
      button.addEventListener("click", function () {
        sendGiftItem(target, button.getAttribute("data-gift-id"));
        setTimeout(function () { if (state.panelOpen) renderProfile(body); }, 1400);
      });
    });

    if (!isSelf && friend) {
      async function loadProfileDm() {
        if (!state.panelOpen) return;
        try {
          var dm = await apiGet("/island/dm?character=" + encodeURIComponent(self.id) + "&friend=" + encodeURIComponent(member.id));
          var log = byId("profile-dm-log");
          if (log) paintDmMessages(log, dm.messages || [], self.id);
        } catch (error) {}
      }
      await loadProfileDm();
      var dmForm = byId("profile-dm-form");
      if (dmForm) {
        dmForm.addEventListener("submit", async function (event) {
          event.preventDefault();
          var dmInput = byId("profile-dm-input");
          var text = String(dmInput.value || "").trim().slice(0, 140);
          if (!text) return;
          dmInput.value = "";
          try {
            var response = await fetch("./api/island/dm", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ character: self.id, to: member.id, text: text })
            });
            var result = await response.json().catch(function () { return null; });
            if (!response.ok || !result || !result.ok) throw new Error("fail");
            await loadProfileDm();
          } catch (error) {
            dmInput.value = text;
            showToast("私信没发出去，再试一次", true);
          }
        });
      }
      profileDmTimer = setInterval(function () {
        if (!state.panelOpen || selectedProfileId !== targetId) { clearProfileDmPoll(); return; }
        loadProfileDm();
      }, 2500);
    }
  }

  /* ------------------------------ 梦乡小屋 -------------------------------- */

  function updateSleepUi() {
    var bar = byId("sleep-bar");
    if (bar) bar.hidden = !isSleeping;
    if (isSleeping) hintEl.hidden = true;
  }

  function setSleeping(value, silent) {
    value = !!value;
    if (value === isSleeping) return;
    isSleeping = value;
    player.path = [];
    player.pending = null;
    player.walking = false;
    if (isSleeping) {
      player.sailing = false;
      closePanel();
      hideEmoteMenu();
      hidePondMenu();
      updateSleepUi();
      if (!silent) showToast("你睡着了…");
    } else {
      updateSleepUi();
      if (!silent) showToast("醒了");
    }
    syncIsland();
  }

  var wakingUp = false;
  var lastSleepWakeAt = 0;

  function playWakeUp(weather) {
    if (wakingUp) return;
    wakingUp = true;
    var overlay = byId("wake-fade");
    var text = byId("wake-fade-text");
    if (!overlay) {
      setSleeping(false, true);
      wakingUp = false;
      return;
    }
    if (text) text.textContent = "夜深了，大家都睡着了…";
    overlay.hidden = false;
    void overlay.offsetWidth;
    overlay.classList.add("is-black");
    setTimeout(function () {
      setSleeping(false, true);
      if (text) text.textContent = "天亮了 · 现在是 " + ((weather && weather.name) || "新天气");
    }, 900);
    setTimeout(function () { overlay.classList.remove("is-black"); }, 1900);
    setTimeout(function () {
      overlay.hidden = true;
      overlay.classList.remove("is-black");
      wakingUp = false;
    }, 2700);
  }

  async function renderSleep(body) {
    body.innerHTML = '<div class="sleep-panel">' +
      '<div class="sleep-bed"></div>' +
      '<p class="sleep-panel-text">' +
      (isSleeping
        ? "你已经睡着了。岛上所有在线的人都睡着时，天气会被一起跳过去。"
        : "床上铺着晒过太阳的被子。躺下之后不能走动，想醒的时候点下面的按钮。") +
      "</p>" +
      '<div class="sleep-panel-actions">' +
      (isSleeping
        ? '<button class="pixel-btn" type="button" id="sleep-wake">起床</button>'
        : '<button class="pixel-btn" type="button" id="sleep-go">躺下睡觉</button>') +
      "</div>" +
      '<p class="profile-empty">如果岛上所有在线的人都睡着了，会一起跳过当前的天气，直接进入下一个天气。</p>' +
      "</div>";
    var go = byId("sleep-go");
    if (go) go.addEventListener("click", function () { setSleeping(true); });
    var wake = byId("sleep-wake");
    if (wake) wake.addEventListener("click", function () { setSleeping(false); });
  }

  /* ------------------------------ 个人动作 -------------------------------- */

  var SOLO_ACTIONS = [
    { id: "spin", name: "转个圈", caption: "裙摆转成了一朵花", theme: "#F2D3D8", duration: 2600 },
    { id: "flip", name: "后空翻", caption: "稳稳落地，假装很简单", theme: "#CFE8F0", duration: 2800 },
    { id: "dance", name: "跳一支舞", caption: "今天的风刚好当伴奏", theme: "#E8DDF2", duration: 3000 },
    { id: "jump", name: "蹦蹦跳跳", caption: "把开心写在脚尖上", theme: "#EAF2D2", duration: 2400 },
    { id: "sit", name: "坐一会儿", caption: "什么都不做也很舒服", theme: "#F2E6D2", duration: 2600 },
    { id: "peace", name: "比个耶", caption: "这一格留给你", theme: "#F8E2A8", duration: 2200 },
    { id: "kiss", name: "飞吻", caption: "啵，接住", theme: "#F2D6E0", duration: 2400 },
    { id: "pose", name: "摆个造型", caption: "咔嚓，这张最好看", theme: "#D6ECF0", duration: 2500 }
  ];

  var soloAction = null;
  var soloMenuOpen = false;
  var soloPhotoTimer = null;

  function soloActionById(id) {
    for (var i = 0; i < SOLO_ACTIONS.length; i++) if (SOLO_ACTIONS[i].id === id) return SOLO_ACTIONS[i];
    return null;
  }

  function closeSoloMenu() {
    soloMenuOpen = false;
    var menu = byId("solo-menu");
    if (menu) menu.hidden = true;
  }

  function openSoloMenu() {
    if (state.panelOpen || state.creatorOpen || interaction || wheelOpen || gateOpen || weatherAdminOpen || isSleeping || soloAction) return;
    hidePondMenu();
    hideEmoteMenu();
    soloMenuOpen = true;
    var grid = byId("solo-grid");
    if (grid) {
      grid.innerHTML = SOLO_ACTIONS.map(function (action) {
        return '<button class="solo-btn" type="button" data-solo="' + action.id + '">' + esc(action.name) + "</button>";
      }).join("");
    }
    var menu = byId("solo-menu");
    if (menu) menu.hidden = false;
  }

  function soloPose() {
    if (!soloAction) return null;
    var p = Math.min(1, (performance.now() - soloAction.start) / soloAction.duration);
    var pose = { rotate: 0, scaleX: 1, scaleY: 1, offsetY: 0 };
    if (soloAction.id === "spin") {
      pose.rotate = p * Math.PI * 4;
    } else if (soloAction.id === "flip") {
      pose.scaleY = Math.cos(p * Math.PI * 2);
      pose.offsetY = -Math.sin(p * Math.PI) * 20;
    } else if (soloAction.id === "dance") {
      pose.rotate = Math.sin(p * Math.PI * 8) * 0.13;
      pose.offsetY = -Math.abs(Math.sin(p * Math.PI * 8)) * 2;
    } else if (soloAction.id === "jump") {
      pose.offsetY = -Math.abs(Math.sin(p * Math.PI * 3)) * 20;
    } else if (soloAction.id === "sit") {
      pose.scaleY = 0.74;
      pose.offsetY = 8;
    } else {
      pose.offsetY = -Math.abs(Math.sin(p * Math.PI * 2)) * 2;
    }
    return pose;
  }

  function soloActionLabel(action, p) {
    var left = Math.max(0, Math.ceil((1 - p) * action.duration / 1000));
    return action.name + " · " + left + "s";
  }

  function paintSoloPhoto(action) {
    var canvas = byId("action-photo-canvas");
    var profile = activeProfile();
    if (!canvas || !profile) return;
    var ctx2 = canvas.getContext("2d");
    ctx2.imageSmoothingEnabled = false;
    ctx2.clearRect(0, 0, canvas.width, canvas.height);

    ctx2.fillStyle = action.theme || "#F2D3D8";
    ctx2.fillRect(0, 0, canvas.width, canvas.height);
    ctx2.fillStyle = "rgba(255,255,255,.55)";
    for (var i = 0; i < 8; i++) {
      ctx2.fillRect(12 + i * 18, 16 + (i % 3) * 9, 10, 2);
    }
    ctx2.fillStyle = "rgba(75,58,58,.12)";
    ctx2.fillRect(0, 154, canvas.width, 20);
    ctx2.fillStyle = "#FFFDF6";
    ctx2.fillRect(10, 10, canvas.width - 20, 164);
    ctx2.strokeStyle = "rgba(75,58,58,.38)";
    ctx2.lineWidth = 2;
    ctx2.strokeRect(10, 10, canvas.width - 20, 164);

    var set = spriteSetFor(profile.gender, profile.lookId, profile.skin);
    var sprite = set ? set[0] : null;
    if (sprite) {
      ctx2.save();
      ctx2.translate(canvas.width / 2, 138);
      if (action.id === "spin") ctx2.rotate(0.22);
      else if (action.id === "flip") { ctx2.scale(1, -0.55); ctx2.translate(0, -20); }
      else if (action.id === "dance") ctx2.rotate(-0.1);
      else if (action.id === "jump") ctx2.translate(0, -15);
      else if (action.id === "sit") { ctx2.scale(1, 0.8); ctx2.translate(0, 6); }
      var scale = 4;
      ctx2.drawImage(sprite, -sprite.width * scale / 2, -sprite.height * scale, sprite.width * scale, sprite.height * scale);
      ctx2.restore();
      ctx2.fillStyle = "rgba(35,31,34,.16)";
      ctx2.fillRect(canvas.width / 2 - 32, 140, 64, 5);
    }

    function star(x, y, size, color) {
      ctx2.fillStyle = color;
      ctx2.fillRect(x, y, size, size);
      ctx2.fillRect(x - size, y, size, size);
      ctx2.fillRect(x + size, y, size, size);
      ctx2.fillRect(x, y - size, size, size);
      ctx2.fillRect(x, y + size, size, size);
    }
    function heart(x, y, color) {
      ctx2.fillStyle = color;
      ctx2.fillRect(x, y, 4, 4);
      ctx2.fillRect(x + 3, y, 4, 4);
      ctx2.fillRect(x, y + 3, 10, 4);
      ctx2.fillRect(x + 2, y + 6, 6, 3);
      ctx2.fillRect(x + 4, y + 9, 2, 2);
    }
    if (action.id === "kiss") {
      heart(30, 52, "#D95D70");
      heart(118, 42, "#E87A8A");
      heart(102, 88, "#D95D70");
    } else if (action.id === "dance") {
      ctx2.fillStyle = "#6B5B80";
      ctx2.font = "18px monospace";
      ctx2.fillText("♪", 34, 54);
      ctx2.fillText("♪", 112, 82);
      ctx2.fillText("♫", 118, 44);
    } else if (action.id === "peace" || action.id === "jump") {
      star(36, 45, 3, "#FFF3C4");
      star(118, 58, 2, "#FFF3C4");
      star(94, 30, 2, "#FFFFFF");
    } else if (action.id === "spin") {
      ctx2.strokeStyle = "rgba(75,58,58,.35)";
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.arc(canvas.width / 2, 100, 42, 0.4, 5.2);
      ctx2.stroke();
    } else if (action.id === "flip") {
      ctx2.fillStyle = "rgba(75,58,58,.28)";
      ctx2.fillRect(36, 68, 18, 2);
      ctx2.fillRect(112, 72, 16, 2);
    } else if (action.id === "pose") {
      ctx2.fillStyle = "rgba(255,255,255,.75)";
      ctx2.fillRect(116, 22, 22, 16);
      ctx2.fillStyle = "rgba(75,58,58,.4)";
      ctx2.fillRect(122, 27, 10, 6);
    } else if (action.id === "sit") {
      ctx2.fillStyle = "rgba(75,58,58,.16)";
      ctx2.fillRect(48, 138, 64, 5);
    }

    ctx2.fillStyle = "rgba(75,58,58,.5)";
    ctx2.font = "9px monospace";
    ctx2.fillText("600 DAYS · " + action.name, 16, 168);
  }

  function showSoloPhoto(action) {
    if (!action) return;
    var card = byId("action-photo");
    var title = byId("action-photo-title");
    var caption = byId("action-photo-caption");
    paintSoloPhoto(action);
    if (title) title.textContent = action.name;
    if (caption) caption.textContent = action.caption || "";
    if (card) {
      card.hidden = false;
      void card.offsetWidth;
      card.classList.add("is-show");
    }
    if (soloPhotoTimer) clearTimeout(soloPhotoTimer);
    soloPhotoTimer = setTimeout(function () {
      if (card) card.classList.remove("is-show");
      setTimeout(function () { if (card) card.hidden = true; }, 300);
    }, 2200);
  }

  function startSoloAction(id) {
    var action = soloActionById(id);
    if (!action || soloAction || isSleeping) return;
    closeSoloMenu();
    closePanel();
    soloAction = { id: action.id, action: action, start: performance.now(), duration: action.duration, photoShown: false };
    player.path = [];
    player.pending = null;
    player.walking = false;
    var banner = byId("solo-banner");
    var text = byId("solo-banner-text");
    if (text) text.textContent = action.name;
    if (banner) banner.hidden = false;
    setTimeout(function () { if (soloAction) showSoloPhoto(action); }, 260);
  }

  function finishSoloAction() {
    soloAction = null;
    var banner = byId("solo-banner");
    if (banner) banner.hidden = true;
    var card = byId("action-photo");
    if (card) card.classList.remove("is-show");
    setTimeout(function () { if (card) card.hidden = true; }, 300);
  }

  function updateSoloAction() {
    if (!soloAction) return;
    var elapsed = performance.now() - soloAction.start;
    var p = Math.min(1, elapsed / soloAction.duration);
    var text = byId("solo-banner-text");
    if (text) text.textContent = soloActionLabel(soloAction.action, p);
    if (elapsed >= soloAction.duration) finishSoloAction();
  }

  function drawSoloEffects(x, y) {
    if (!soloAction) return;
    var p = Math.min(1, (performance.now() - soloAction.start) / soloAction.duration);
    var id = soloAction.id;
    if (id === "kiss") {
      ctx.save();
      ctx.globalAlpha = 0.9;
      var heart = sprites.heart;
      if (heart) {
        for (var i = 0; i < 3; i++) {
          var hx = x - 24 + i * 20 + Math.sin(p * 8 + i) * 6;
          var hy = y - 26 - p * 26 - i * 7;
          ctx.drawImage(heart, Math.round(hx), Math.round(hy), 7, 6);
        }
      }
      ctx.restore();
    } else if (id === "dance") {
      ctx.save();
      ctx.fillStyle = "rgba(107,91,128,.85)";
      ctx.font = "10px monospace";
      ctx.fillText("♪", Math.round(x) + 13, Math.round(y) - 24 - p * 14);
      ctx.fillText("♫", Math.round(x) - 22, Math.round(y) - 10 - p * 10);
      ctx.restore();
    } else if (id === "peace" || id === "jump" || id === "spin" || id === "flip") {
      ctx.save();
      ctx.fillStyle = "rgba(255,243,196,.9)";
      for (var s = 0; s < 4; s++) {
        var ang = p * Math.PI * 2 + s * Math.PI / 2;
        var sx = x + Math.cos(ang) * 22;
        var sy = y - 22 + Math.sin(ang) * 12;
        ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }
      ctx.restore();
    } else if (id === "pose") {
      ctx.save();
      ctx.fillStyle = "rgba(255,249,240,.9)";
      ctx.fillRect(0, 0, view.w, view.h);
      ctx.restore();
    }
  }

  /* ------------------------------ 面板外壳 -------------------------------- */

  function helpHtml() {
    var items = C.help || [];
    return '<ul class="help-list">' + items.map(function (text) {
      return "<li>" + esc(text) + "</li>";
    }).join("") + "</ul>";
  }

  function openPanel(id) {
    if (!layer) return;
    clearSocialPoll();
    clearProfileDmPoll();
    hideEmoteMenu();
    hidePondMenu();
    closeSoloMenu();
    state.panelOpen = true;
    panelToken++;
    var loc = (C.locations && C.locations[id]) || { name: id, sub: "" };
    panelTitle.textContent = loc.name + (loc.sub ? " · " + loc.sub : "");
    layer.hidden = false;
    hintEl.hidden = true;
    panelBody.innerHTML = '<p class="panel-note">正在打开…</p>';
    panelClose.focus();

    if (id === "pet") {
      var pet = petById(selectedPetId) || pets[0];
      panelTitle.textContent = pet ? (pet.name + " · " + (pet.title || "小狗")) : "小狗";
      return renderPetPanel(panelBody);
    }
    if (id === "characters") {
      panelTitle.textContent = "角色";
      return renderCharacters(panelBody);
    }
    if (id === "help") {
      panelTitle.textContent = "怎么玩";
      panelBody.innerHTML = helpHtml();
      return;
    }
    if (id === "egg") {
      panelTitle.textContent = "只给你看的一段话";
      panelBody.innerHTML = '<div class="egg-panel"><p class="panel-note">' + esc(C.egg || "") + "</p></div>";
      return;
    }
    if (id === "profile") {
      panelTitle.textContent = selectedProfileId === (activeProfile() && activeProfile().id) ? "我的档案" : "角色档案";
      return renderProfile(panelBody);
    }
    if (id === "social") {
      panelTitle.textContent = "好友 / 私信";
      return renderSocial(panelBody);
    }
    if (id === "sleep") {
      panelTitle.textContent = "梦乡小屋";
      return renderSleep(panelBody);
    }
    if (id === "shop") {
      panelTitle.textContent = "岛上商店";
      return renderShop(panelBody);
    }
    if (id === "blessing") {
      panelTitle.textContent = "祝福墙";
      return renderBlessings(panelBody);
    }
    if (id === "members") {
      panelTitle.textContent = "上岛成员";
      return renderMembers(panelBody);
    }
    if (id === "map") {
      panelTitle.textContent = "岛上地图";
      return renderMap(panelBody);
    }
    if (id === "shell") {
      panelTitle.textContent = "沙滩上的贝壳";
      return renderShell(panelBody);
    }

    if (id === "sign") return renderHome(panelBody);
    if (id === "lighthouse") return renderLetter(panelBody);
    if (id === "studio") return renderStudio(panelBody);
    if (id === "cinema") return renderCinema(panelBody);
    if (id === "dock") return renderDock(panelBody);
    if (id === "house") return renderHouse(panelBody);
    if (id === "garden") return renderGarden(panelBody);

    panelBody.innerHTML = '<p class="panel-sub">' + esc(loc.sub || "") + "</p>" +
      '<div class="panel-placeholder"><div class="pixel-cube"></div><p>这里还在搬东西进来 · ' + esc(loc.name) + "</p></div>";
  }

  function closePanel() {
    if (!layer || layer.hidden) return;
    clearProfileDmPoll();
    clearSocialPoll();
    state.panelOpen = false;
    panelToken++;
    layer.hidden = true;
    panelBody.innerHTML = "";
    player.path = [];
    player.pending = null;
    updateHint();
  }

  function bindPanel() {
    if (panelClose) panelClose.addEventListener("click", closePanel);
    if (layer) {
      layer.addEventListener("click", function (event) {
        if (event.target === layer) closePanel();
      });
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && state.panelOpen) closePanel();
    });
  }

  /* ------------------------------ 日期 / HUD ------------------------------ */

  function daysSinceStart() {
    var parts = String(C.startDate || "2025-04-09").split("-");
    var start = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var now = new Date();
    var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.floor((today - start) / 86400000);
    return diff > 0 ? diff : 0;
  }

  var hudDay = document.getElementById("hud-day");
  var hudLogo = document.getElementById("hud-logo");
  var btnTime = document.getElementById("btn-time");
  var btnHelp = document.getElementById("btn-help");

  function updateHud() {
    state.day = daysSinceStart();
    if (hudDay) hudDay.textContent = "第 " + state.day + " 天";
  }

  function initEgg() {
    var clicks = 0;
    var timer = null;
    if (!hudLogo) return;
    hudLogo.addEventListener("click", function () {
      clicks++;
      clearTimeout(timer);
      timer = setTimeout(function () { clicks = 0; }, 1600);
      if (clicks >= 5) {
        clicks = 0;
        clearTimeout(timer);
        openPanel("egg");
      }
    });
  }

  /* ------------------------------ 日夜切换 -------------------------------- */

  function setNight(value) {
    state.night = !!value;
    if (btnTime) btnTime.textContent = state.night ? "白天" : "夜晚";
    try { localStorage.setItem("island-night", state.night ? "1" : "0"); } catch (error) {}
  }

  function initTime() {
    var stored = null;
    try { stored = localStorage.getItem("island-night"); } catch (error) {}
    var hour = new Date().getHours();
    setNight(stored === "1" || (stored === null && (hour >= 19 || hour < 7)));
    if (btnTime) {
      btnTime.addEventListener("click", function () {
        setNight(!state.night);
        if (btnTime) btnTime.textContent = state.night ? "白天" : "夜晚";
        btnTime.textContent = state.night ? "白天" : "夜晚";
      });
    }
    if (btnHelp) btnHelp.addEventListener("click", function () { openPanel("help"); });
  }

  /* ------------------------------ 夜间绘制 -------------------------------- */

  var fireflies = [];
  var stars = [];

  function initParticles() {
    fireflies = [];
    stars = [];
    for (var i = 0; i < 26; i++) {
      stars.push({
        x: Math.floor(rand() * 480),
        y: Math.floor(rand() * 270),
        p: rand() * Math.PI * 2
      });
    }
    for (var j = 0; j < 16; j++) {
      fireflies.push({
        x: 12 * TILE + rand() * 30 * TILE,
        y: 8 * TILE + rand() * 24 * TILE,
        p: rand() * Math.PI * 2,
        s: 0.4 + rand() * 0.7
      });
    }
  }

  function drawNight(ox, oy, t) {
    ctx.fillStyle = "rgba(35,31,58,0.55)";
    ctx.fillRect(0, 0, view.w, view.h);

    // 星星
    ctx.fillStyle = "#FFF6D8";
    stars.forEach(function (s) {
      var sx = (s.x + ox * 0.25) % view.w;
      var sy = (s.y + oy * 0.15) % view.h;
      var a = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.6 + s.p));
      ctx.globalAlpha = a;
      ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
    });
    ctx.globalAlpha = 1;

    // 建筑与路灯灯光
    lights.forEach(function (l) {
      var lx = l.x - ox;
      var ly = l.y - oy;
      if (lx < -40 || ly < -40 || lx > view.w + 40 || ly > view.h + 40) return;
      var flicker = 0.85 + 0.15 * Math.sin(t * 3 + l.x);
      var r = l.r;
      ctx.globalAlpha = 0.1 * flicker;
      ctx.fillStyle = "#FFD98A";
      ctx.beginPath();
      ctx.arc(lx, ly, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.16 * flicker;
      ctx.beginPath();
      ctx.arc(lx, ly, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.34 * flicker;
      ctx.fillStyle = "#FFE9AE";
      ctx.beginPath();
      ctx.arc(lx, ly, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#FFF3C4";
      ctx.fillRect(Math.round(lx) - 1, Math.round(ly) - 1, 2, 2);
    });

    // 灯塔光束
    buildings.forEach(function (b) {
      if (b.id !== "lighthouse") return;
      var lx = b.x * TILE + b.w * TILE / 2 - ox;
      var ly = b.y * TILE + 16 - oy;
      var angle = t * 0.5;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(angle);
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = "#FFE9AE";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(150, -20);
      ctx.lineTo(150, 20);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(90, -14);
      ctx.lineTo(90, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    });

    // 萤火虫
    fireflies.forEach(function (f) {
      var x = f.x + Math.sin(t * 0.7 + f.p) * 14 - ox;
      var y = f.y + Math.cos(t * 0.9 + f.p * 1.3) * 10 - oy;
      if (x < 0 || y < 0 || x > view.w || y > view.h) return;
      var a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.4 + f.p));
      ctx.globalAlpha = a;
      ctx.fillStyle = "#FFF3C4";
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      ctx.globalAlpha = a * 0.35;
      ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1);
      ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 3);
      ctx.globalAlpha = 1;
    });
  }

  /* ------------------------------ 更新 ------------------------------------ */

  function updatePlayer(dt) {
    if (state.panelOpen || interaction || wheelOpen || gateOpen || weatherAdminOpen || isSleeping || soloAction || soloMenuOpen) return;

    var dx = 0, dy = 0;
    if (keys.left) dx -= 1;
    if (keys.right) dx += 1;
    if (keys.up) dy -= 1;
    if (keys.down) dy += 1;

    if (dx !== 0 || dy !== 0) {
      player.path = [];
      player.pending = null;
      var len = Math.hypot(dx, dy) || 1;
      var speed = (player.sailing ? 58 : 52) * weatherSpeed();
      moveWithCollision((dx / len) * speed * dt, (dy / len) * speed * dt);
      player.walking = true;
      player.step += dt;
      if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
      return;
    }

    if (player.path.length) {
      var next = player.path[0];
      var target = tileCenter(next.x, next.y);
      var vx = target.x - player.x;
      var vy = target.y - player.y;
      var dist = Math.hypot(vx, vy);
      var speed2 = (player.sailing ? 56 : 50) * weatherSpeed();
      if (dist < 2.5) {
        player.x = target.x;
        player.y = target.y;
        player.path.shift();
        if (!player.path.length) {
          player.walking = false;
          if (player.pending) {
            var b = buildings.filter(function (bb) { return bb.id === player.pending; })[0];
            player.pending = null;
            openBuilding(b);
          }
        }
      } else {
        player.x += (vx / dist) * speed2 * dt;
        player.y += (vy / dist) * speed2 * dt;
        if (Math.abs(vx) > 0.5) player.facing = vx > 0 ? 1 : -1;
        player.walking = true;
        player.step += dt;
      }
    } else {
      player.walking = false;
    }
  }

  function updatePets(dt) {
    if (state.panelOpen) return;
    pets.forEach(function (pet) {
      if (!pet.moving) {
        pet.timer -= dt;
        if (pet.timer <= 0) {
          var px = Math.floor(player.x / TILE);
          var py = Math.floor(player.y / TILE);
          var followRange = pet.followRange || 150;
          var nearPlayer = !waterAtPixel(player.x, player.y) && Math.hypot(pet.x - player.x, pet.y - player.y) < followRange;
          var following = nearPlayer && rand() < (pet.followChance == null ? 0.55 : pet.followChance);
          var wander = pet.wanderRadius == null ? 3 : pet.wanderRadius;
          var tx = following ? px + (rand() < 0.5 ? -1 : 1) : Math.round(pet.x / TILE) + Math.floor(rand() * (wander * 2 + 1)) - wander;
          var ty = following ? py + 1 : Math.round(pet.y / TILE) + Math.floor(rand() * (wander * 2 + 1)) - wander;
          if (walkableLandTile(tx, ty)) {
            var path = findPath(Math.floor(pet.x / TILE), Math.floor(pet.y / TILE), tx, ty, "land");
            if (path.length) {
              pet.path = path;
              pet.moving = true;
            }
          }
          pet.timer = (pet.idleBase == null ? 2 : pet.idleBase) + rand() * 2.5;
        }
        return;
      }
      var next = pet.path[0];
      var target = tileCenter(next.x, next.y);
      var dx = target.x - pet.x;
      var dy = target.y - pet.y;
      var dist = Math.hypot(dx, dy);
      if (dist < 2) {
        pet.path.shift();
        if (!pet.path.length) { pet.moving = false; pet.timer = 1.5 + rand() * 3; }
      } else {
        pet.x += (dx / dist) * pet.speed * dt;
        pet.y += (dy / dist) * pet.speed * dt;
        if (Math.abs(dx) > 0.5) pet.facing = dx > 0 ? 1 : -1;
        pet.step += dt;
      }
    });
  }

  function updateCameraOnly(dt) {
    updateCamera(dt);
  }

  /* ------------------------------ 绘制 ------------------------------------ */

  function drawBoat(x, y, t) {
    var by = Math.round(y + 7 + Math.sin(t * 2.4) * 1.5);
    ctx.fillStyle = "rgba(220,242,238,.55)";
    ctx.fillRect(Math.round(x) - 22, by + 9, 7, 1);
    ctx.fillRect(Math.round(x) + 15, by + 9, 7, 1);
    ctx.fillRect(Math.round(x) - 28, by + 7, 5, 1);
    ctx.fillRect(Math.round(x) + 23, by + 7, 5, 1);
    // 船身
    ctx.fillStyle = PAL.brown2;
    ctx.fillRect(Math.round(x) - 15, by, 30, 4);
    ctx.fillStyle = PAL.wood;
    ctx.fillRect(Math.round(x) - 12, by - 3, 24, 3);
    ctx.fillStyle = PAL.wood3;
    ctx.fillRect(Math.round(x) - 9, by - 4, 18, 1);
    ctx.fillStyle = PAL.brown;
    ctx.fillRect(Math.round(x) - 15, by + 4, 30, 2);
    ctx.fillStyle = PAL.ink2;
    ctx.fillRect(Math.round(x) - 16, by + 1, 2, 3);
    ctx.fillRect(Math.round(x) + 14, by + 1, 2, 3);
    // 桅杆和帆
    ctx.fillStyle = PAL.wood2;
    ctx.fillRect(Math.round(x) - 1, by - 24, 2, 21);
    for (var i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 === 0 ? PAL.paper : "#F2E4D4";
      ctx.fillRect(Math.round(x) + 1, by - 23 + i * 2, 10 - i, 2);
    }
    ctx.fillStyle = PAL.rose;
    ctx.fillRect(Math.round(x) + 1, by - 27, 7, 3);
    ctx.fillStyle = PAL.gold;
    ctx.fillRect(Math.round(x) + 6, by - 27, 2, 3);
  }

  function drawWeatherGround(ox, oy, t) {
    if (!stateWeather.frozen) return;
    var x0 = Math.floor(Math.max(0, ox) / TILE);
    var y0 = Math.floor(Math.max(0, oy) / TILE);
    var x1 = Math.ceil(Math.min(WORLD_W, ox + view.w) / TILE);
    var y1 = Math.ceil(Math.min(WORLD_H, oy + view.h) / TILE);
    for (var y = y0; y < y1; y++) {
      for (var x = x0; x < x1; x++) {
        var type = terrain[y * COLS + x];
        if (!isWater(type)) continue;
        var px0 = x * TILE - ox;
        var py0 = y * TILE - oy;
        ctx.fillStyle = "rgba(225,244,255,.42)";
        ctx.fillRect(px0, py0, TILE, TILE);
        if ((x * 3 + y * 5) % 4 === 0) {
          ctx.fillStyle = "rgba(160,200,220,.55)";
          ctx.fillRect(px0 + 3, py0 + 4, 6, 1);
          ctx.fillRect(px0 + 9, py0 + 4, 1, 4);
        }
        if ((x + y) % 7 === 0) {
          ctx.fillStyle = "rgba(255,255,255,.5)";
          ctx.fillRect(px0 + 5, py0 + 11, 2, 1);
        }
      }
    }
  }

  function drawWeatherOverlay(ox, oy, t) {
    var type = stateWeather.type;
    if (type === "sunny") {
      ctx.fillStyle = "rgba(255,224,150,.06)";
      ctx.fillRect(0, 0, view.w, view.h);
    } else if (type === "cloudy") {
      ctx.fillStyle = "rgba(90,105,125,.09)";
      ctx.fillRect(0, 0, view.w, view.h);
    } else if (type === "rain" || type === "storm") {
      ctx.fillStyle = type === "storm" ? "rgba(40,50,80,.28)" : "rgba(70,90,115,.14)";
      ctx.fillRect(0, 0, view.w, view.h);
      ctx.fillStyle = "rgba(200,225,240,.5)";
      var count = type === "storm" ? 46 : 26;
      for (var i = 0; i < count; i++) {
        var rx = (i * 57 + t * 46) % (view.w + 20) - 10;
        var ry = (i * 83 + t * (type === "storm" ? 260 : 170)) % (view.h + 20) - 10;
        ctx.fillRect(Math.round(rx), Math.round(ry), 1, type === "storm" ? 7 : 5);
      }
      if (type === "storm") {
        var flash = Math.max(0, Math.sin(t * 1.7) - 0.975) / 0.025;
        if (flash > 0) {
          ctx.fillStyle = "rgba(230,240,255," + (flash * 0.22) + ")";
          ctx.fillRect(0, 0, view.w, view.h);
        }
      }
    } else if (type === "snow") {
      ctx.fillStyle = "rgba(215,235,255,.08)";
      ctx.fillRect(0, 0, view.w, view.h);
      ctx.fillStyle = "rgba(255,255,255,.85)";
      for (var j = 0; j < 34; j++) {
        var sx = (j * 47 + Math.sin(t * 0.8 + j) * 16 + t * 9) % view.w;
        var sy = (j * 61 + t * 22) % view.h;
        ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }
    } else if (type === "hot") {
      ctx.fillStyle = "rgba(255,160,90,.08)";
      ctx.fillRect(0, 0, view.w, view.h);
      // 热浪用短小的波纹，不画整屏横线，避免看起来像五根 bug 线
      ctx.fillStyle = "rgba(255,225,170,.09)";
      for (var k = 0; k < 14; k++) {
        var hx = (k * 47 + Math.sin(t * 1.1 + k) * 24 + t * 6) % (view.w + 20) - 10;
        var hy = view.h - 8 - (k % 5) * 13 + Math.sin(t * 2.1 + k * 1.3) * 2;
        ctx.fillRect(Math.round(hx), Math.round(hy), 10 + (k % 3) * 4, 1);
      }
    }
  }

  function drawDockPrompt(ox, oy, t) {
    var x = Math.round(DOCK_BOAT.x - ox);
    var y = Math.round(DOCK_BOAT.y - oy) - 34 + Math.round(Math.sin(t * 4) * 2);
    ctx.fillStyle = PAL.ink;
    ctx.fillRect(x - 1, y + 6, 2, 5);
    ctx.fillStyle = PAL.gold;
    ctx.fillRect(x - 2, y, 4, 3);
    ctx.fillRect(x - 3, y + 3, 6, 2);
    ctx.fillStyle = PAL.rose;
    ctx.fillRect(x - 1, y + 1, 2, 2);
  }

  function drawPlayer(ox, oy) {
    var x = player.x - ox;
    var y = player.y - oy;
    var frame = player.walking ? Math.floor(player.step * 7) % 2 : 0;
    var bob = player.walking ? 0 : Math.round(Math.sin(state.time * 2) * 0.5);
    var sprite = avatarSprite(frame);
    if (!sprite) return;
    var sailing = player.sailing;
    var pose = soloPose();

    if (sailing) {
      drawBoat(x, y, state.time);
      drawSprite(sprite, x - sprite.width / 2, y - sprite.height + 9 + bob, player.facing);
    } else {
      ctx.fillStyle = "rgba(35,31,34,.22)";
      ctx.fillRect(Math.round(x) - 9, Math.round(y) + 11, 18, 3);
      if (pose) {
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y) + pose.offsetY);
        if (pose.rotate) ctx.rotate(pose.rotate);
        ctx.scale(pose.scaleX || 1, pose.scaleY || 1);
        ctx.imageSmoothingEnabled = false;
        drawSprite(sprite, -sprite.width / 2, -sprite.height + 4 + bob, player.facing);
        ctx.restore();
        drawSoloEffects(x, y);
      } else {
        drawSprite(sprite, x - sprite.width / 2, y - sprite.height + 4 + bob, player.facing);
      }
    }
    if (isSleeping) drawSleepZ(x, y, state.time);
  }

  function drawPet(pet, ox, oy) {
    var frame = pet.moving ? Math.floor(pet.step * 6) % 2 : 0;
    var set = sprites.pets[pet.kind] || sprites.pets.schnauzer;
    var sprite = set[frame];
    var x = pet.x - ox;
    var y = pet.y - oy;
    ctx.fillStyle = "rgba(35,31,34,.18)";
    ctx.fillRect(Math.round(x) - 7, Math.round(y) + 4, 14, 2);
    drawSprite(sprite, x - sprite.width / 2, y - sprite.height + 3, pet.facing);
    // 不同小狗的尾巴
    var tail = pet.kind === "corgi" ? "#F6E7D2" : (pet.kind === "schnauzer" ? "#8C8C8C" : "#C99B72");
    ctx.fillStyle = tail;
    var tx = pet.facing > 0 ? Math.round(x) - sprite.width / 2 - 3 : Math.round(x) + sprite.width / 2;
    ctx.fillRect(tx, Math.round(y) - 5, 3, 3);
  }

  function petAt(wx, wy) {
    for (var i = 0; i < pets.length; i++) {
      var pet = pets[i];
      if (Math.hypot(wx - pet.x, wy - pet.y) < 17) return pet;
    }
    return null;
  }

  var pondClickPos = { x: 0, y: 0 };

  function openPondMenu(wx, wy) {
    pondClickPos.x = wx;
    pondClickPos.y = wy;
    hideEmoteMenu();
    var menu = byId("pond-menu");
    if (menu) menu.hidden = false;
  }

  function hidePondMenu() {
    var menu = byId("pond-menu");
    if (menu) menu.hidden = true;
  }

  function petInteract(pet) {
    if (!pet) return;
    selectedPetId = pet.id;
    lastPetMessage = "";
    openPanel("pet");
  }

  /* ------------------------------ 名字标签 -------------------------------- */

  function updateNameLabels(off) {
    var stage = document.getElementById("island-stage");
    if (!stage) return;
    if (state.panelOpen || state.creatorOpen) {
      Object.keys(labels).forEach(function (key) { labels[key].hidden = true; });
      return;
    }
    var entries = [];
    var profile = activeProfile ? activeProfile() : null;
    if (profile) entries.push({ key: "self", name: profile.name, x: player.x, y: player.y, offY: 22, pet: false, self: true });
    islanders.forEach(function (isl) {
      entries.push({ key: "npc-" + isl.profile.id, name: isl.profile.name, x: isl.x, y: isl.y, offY: 18, pet: false });
    });
    remotes.forEach(function (remote) {
      entries.push({ key: "remote-" + remote.session, name: remote.name, x: remote.x, y: remote.y, offY: 22, pet: false, remote: true });
    });
    pets.forEach(function (pet) {
      entries.push({ key: "pet-" + pet.id, name: pet.name, x: pet.x, y: pet.y, offY: 13, pet: true });
    });
    coinSpots.forEach(function (spot) {
      var pos = COIN_POSITIONS[spot];
      if (!pos) return;
      var coinX = pos[0] * TILE + 8;
      var coinY = pos[1] * TILE + 8;
      if (Math.hypot(player.x - coinX, player.y - coinY) > 150) return;
      entries.push({ key: "coin-" + spot, name: "贝壳币", x: coinX, y: coinY, offY: 12, pet: false, coin: true });
    });

    var seen = {};
    entries.forEach(function (entry) {
      seen[entry.key] = true;
      var el = labels[entry.key];
      if (!el) {
        el = document.createElement("span");
        el.className = "island-name" + (entry.pet ? " is-pet" : "") + (entry.self ? " is-self" : "") + (entry.remote ? " is-remote" : "") + (entry.coin ? " is-coin" : "");
        stage.appendChild(el);
        labels[entry.key] = el;
      }
      el.textContent = entry.name;
      var sx = (entry.x - off.x) / view.w;
      var sy = (entry.y - entry.offY - off.y) / view.h;
      if (sx < -0.12 || sx > 1.12 || sy < -0.12 || sy > 1.12) { el.hidden = true; return; }
      el.hidden = false;
      el.style.left = (sx * 100).toFixed(2) + "%";
      el.style.top = (sy * 100).toFixed(2) + "%";
    });
    Object.keys(labels).forEach(function (key) {
      if (!seen[key]) {
        labels[key].remove();
        delete labels[key];
      }
    });
  }

  function draw(now) {
    var t = now / 1000;
    state.time = t;
    var off = cameraOffset();
    var ox = off.x, oy = off.y;

    // 海背景（视野大于世界时）
    ctx.fillStyle = PAL.deep;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.drawImage(worldCanvas, ox, oy, view.w, view.h, 0, 0, view.w, view.h);

    // 动态水波
    var x0 = Math.floor(Math.max(0, ox) / TILE);
    var y0 = Math.floor(Math.max(0, oy) / TILE);
    var x1 = Math.ceil(Math.min(WORLD_W, ox + view.w) / TILE);
    var y1 = Math.ceil(Math.min(WORLD_H, oy + view.h) / TILE);
    var phase = Math.floor(t * 2);
    for (var y = y0; y < y1; y++) {
      for (var x = x0; x < x1; x++) {
        var type = terrain[y * COLS + x];
        if (type === T.SEA || type === T.SHALLOW || type === T.DEEP) {
          var seed = x * 3 + y * 5 + phase;
          if (seed % 19 === 0) {
            ctx.fillStyle = "rgba(220,242,238,.55)";
            ctx.fillRect(x * TILE + ((seed * 3) % 10), y * TILE + ((seed * 7) % 10), 3, 1);
          }
        }
      }
    }

    // 冰面
    drawWeatherGround(ox, oy, t);

    // 贝壳 / 水花 / 跳鱼
    drawShells(ox, oy, t);
    drawCoins(ox, oy, t);
    drawExtras(ox, oy);
    if (nearDockBoat() && !state.panelOpen && !state.creatorOpen) drawDockPrompt(ox, oy, t);

    // 实体按 y 排序
    var drawables = [];
    pets.forEach(function (pet) { drawables.push({ y: pet.y, draw: function () { drawPet(pet, ox, oy); } }); });
    islanders.forEach(function (isl) { drawables.push({ y: isl.y, draw: function () { drawIslander(isl, ox, oy); } }); });
    remotes.forEach(function (remote) { drawables.push({ y: remote.y, draw: function () { drawRemote(remote, ox, oy); } }); });
    drawables.push({ y: player.y, draw: function () { drawPlayer(ox, oy); } });
    drawables.sort(function (a, b) { return a.y - b.y; });
    drawables.forEach(function (d) { d.draw(); });

    // 粒子
    drawParticles(ox, oy, t);

    // 夜晚
    if (state.night) drawNight(ox, oy, t);

    // 互动动画
    if (interaction) drawInteraction(ox, oy, t);

    // 钓鱼 / 捕猎
    if (fishingEffect) drawFishingEffect(ox, oy, t);

    // 天气覆盖层
    drawWeatherOverlay(ox, oy, t);

    // 名字标签
    updateNameLabels(off);
  }

  function spawnHearts(x, y, count) {
    for (var i = 0; i < count; i++) {
      particles.push({
        x: x + (rand() - 0.5) * 8,
        y: y,
        vx: (rand() - 0.5) * 8,
        vy: -14 - rand() * 8,
        life: 1.2,
        max: 1.2
      });
    }
  }

  function drawParticles(ox, oy, t) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = PAL.rose;
      var sx = Math.round(p.x - ox);
      var sy = Math.round(p.y - oy);
      ctx.fillRect(sx - 1, sy, 2, 1);
      ctx.fillRect(sx, sy - 1, 1, 2);
      ctx.globalAlpha = 1;
    }
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 18 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  /* ------------------------------ 输入 ------------------------------------ */

  function screenToWorld(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    var ax = ((clientX - r.left) / r.width) * view.w;
    var ay = ((clientY - r.top) / r.height) * view.h;
    var off = cameraOffset();
    return { x: ax + off.x, y: ay + off.y };
  }

  function teleportWithCtrl(wx, wy) {
    if (player.sailing) {
      showToast("先开回码头上岛，再瞬移");
      return;
    }
    var tx = Math.floor(wx / TILE);
    var ty = Math.floor(wy / TILE);
    if (isWater(tileAt(tx, ty))) {
      showToast("海上不能瞬移");
      return;
    }
    var spot = nearestWalkable(tx, ty, "land");
    if (!spot) {
      showToast("这里瞬移不过去");
      return;
    }
    player.x = spot.x * TILE + 8;
    player.y = spot.y * TILE + 8;
    player.path = [];
    player.pending = null;
    player.walking = false;
    spawnHearts(player.x, player.y - 12, 3);
    updateCamera(1);
    updateHint();
    showToast("瞬移到这里");
  }

  function hitBuilding(wx, wy) {
    for (var i = 0; i < buildings.length; i++) {
      var b = buildings[i];
      if (wx >= b.x * TILE && wx <= (b.x + b.w) * TILE && wy >= b.y * TILE && wy <= (b.y + b.h) * TILE) return b;
    }
    return null;
  }

  /* ------------------------------ 照片馆 / 电影院门票 ---------------------- */

  var gateBuilding = null;
  var gateOpen = false;

  function gateConfig() {
    return (C.mediaGate || { price: 52, text: "", codeBtn: "用管理密码进", coinsBtn: "花 52 贝壳币观看一次", cancel: "先不进去" });
  }

  function mediaPlaceName(building) {
    var config = C.locations && C.locations[building.id];
    return (config && config.name) || building.name || "这里";
  }

  async function openMediaGate(building) {
    if (!building) return;
    gateBuilding = building;
    gateOpen = true;
    var config = gateConfig();
    var layer = byId("gate-layer");
    if (!layer) return;
    var kicker = byId("gate-kicker");
    var title = byId("gate-title");
    var text = byId("gate-text");
    var codeBtn = byId("gate-code-btn");
    var coinsBtn = byId("gate-coins-btn");
    var cancel = byId("gate-cancel");
    var row = byId("gate-code-row");
    var input = byId("gate-code-input");
    var error = byId("gate-error");
    if (kicker) kicker.textContent = mediaPlaceName(building);
    if (title) title.textContent = "要进去看看吗？";
    if (text) text.textContent = config.text || "用管理密码直接进，或者花 52 枚贝壳币进去观看一次。";
    if (codeBtn) codeBtn.textContent = config.codeBtn || "用管理密码进";
    if (coinsBtn) coinsBtn.textContent = (config.coinsBtn || "花 52 贝壳币观看一次").replace("52", String(config.price || 52));
    if (cancel) cancel.textContent = config.cancel || "先不进去";
    if (row) row.hidden = true;
    if (input) { input.value = ""; input.type = "password"; }
    if (error) error.textContent = "";
    layer.hidden = false;
    if (!playerData) await loadPlayerData();
    updateMediaGateCoins();
  }

  function updateMediaGateCoins() {
    var el = byId("gate-coins");
    if (!el) return;
    var config = gateConfig();
    var coins = playerData ? Number(playerData.coins || 0) : null;
    el.textContent = coins == null
      ? "门票 " + (config.price || 52) + " 枚贝壳币"
      : "你现在有 " + coins + " 枚贝壳币，门票 " + (config.price || 52) + " 枚";
  }

  function closeMediaGate() {
    var layer = byId("gate-layer");
    if (layer) layer.hidden = true;
    gateOpen = false;
    gateBuilding = null;
  }

  function gateError(text) {
    var error = byId("gate-error");
    if (error) error.textContent = text || "";
  }

  async function mediaGateRequest(mode, code) {
    var profile = activeProfile();
    var building = gateBuilding;
    if (!profile || !building) return;
    var config = gateConfig();
    if (!(await apiCheck())) { gateError("本地预览不能进入，部署后再试"); return; }
    gateError("");
    try {
      var response = await fetch("./api/island/media-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ character: profile.id, place: building.id, mode: mode, code: code || "" })
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data || !data.ok) {
        if (data && data.error === "bad_code") gateError("管理密码不对");
        else if (data && data.error === "no_coins") gateError("贝壳币不够，还差 " + Math.max(0, (data.price || config.price) - Number(data.coins || 0)) + " 枚");
        else if (data && data.error === "join first") gateError("先上岛再进去");
        else gateError("门没打开，再试一次");
        return;
      }
      if (data.player) playerData = data.player;
      else if (data.coins != null && playerData) playerData.coins = data.coins;
      if (mode === "code") setCode(code);
      var target = gateBuilding;
      closeMediaGate();
      if (target) {
        spawnHearts(target.doorPx.x, target.doorPx.y - 8, 4);
        openPanel(target.id);
      }
    } catch (error) {
      gateError("门没打开，再试一次");
    }
  }

  function interact(b) {
    if (!b) return;
    var d = Math.hypot(player.x - b.doorPx.x, player.y - b.doorPx.y);
    if (d < 34) {
      if (b.id === "studio" || b.id === "cinema") {
        openMediaGate(b);
        return;
      }
      spawnHearts(b.doorPx.x, b.doorPx.y - 8, 4);
      openPanel(b.id);
    } else {
      moveTo(b.door[0], b.door[1], b.id);
    }
  }

  function onCanvasTap(event) {
    if (state.panelOpen || state.creatorOpen || interaction || wheelOpen || gateOpen || weatherAdminOpen || isSleeping) return;
    if (soloAction) return;
    if (soloMenuOpen) { closeSoloMenu(); return; }
    event.preventDefault();
    var wx = 0, wy = 0;
    if (event.touches && event.touches[0]) {
      var p = screenToWorld(event.touches[0].clientX, event.touches[0].clientY);
      wx = p.x; wy = p.y;
    } else {
      var q = screenToWorld(event.clientX, event.clientY);
      wx = q.x; wy = q.y;
    }

    if (boatClickAt(wx, wy)) {
      chooseDockAction();
      return;
    }

    hidePondMenu();

    var coinSpot = coinAt(wx, wy);
    if (coinSpot !== null) {
      collectCoin(coinSpot);
      return;
    }

    if (!player.sailing && Math.hypot(wx - player.x, wy - player.y) < 18) {
      openSoloMenu();
      return;
    }

    var remote = remoteAt(wx, wy);
    if (remote) {
      openProfile(remote);
      return;
    }
    var emoteMenu = byId("emote-menu");
    if (emoteMenu && !emoteMenu.hidden) hideEmoteMenu();

    if (event.ctrlKey || ctrlDown) {
      teleportWithCtrl(wx, wy);
      return;
    }

    var pet = petAt(wx, wy);
    if (pet) {
      petInteract(pet);
      return;
    }

    var shell = shellAt(wx, wy);
    if (shell) {
      collectShell(shell);
      return;
    }

    var tx = Math.floor(wx / TILE);
    var ty = Math.floor(wy / TILE);
    if (tileAt(tx, ty) === T.POND) {
      if (player.sailing) {
        showToast("先开回码头上岛，再去湖边");
        return;
      }
      openPondMenu(wx, wy);
      return;
    }

    var b = hitBuilding(wx, wy);
    if (b) {
      interact(b);
      return;
    }

    if (canPlayerWalkTile(tx, ty)) {
      moveTo(tx, ty, null);
      return;
    }
    if (!player.sailing && isWater(tileAt(tx, ty))) {
      var now = Date.now();
      if (now - lastDockWarn > 2500) {
        lastDockWarn = now;
        showToast("出海要去码头的船那里");
      }
      return;
    }
    if (player.sailing && !isWater(tileAt(tx, ty))) {
      var now2 = Date.now();
      if (now2 - lastDockWarn > 2500) {
        lastDockWarn = now2;
        showToast("要上岛得开回码头的船那里");
      }
    }
  }

  function initInput() {
    canvas.addEventListener("click", onCanvasTap);
    canvas.addEventListener("touchstart", function (event) {
      if (event.touches.length === 1) onCanvasTap(event);
    }, { passive: false });

    window.addEventListener("keydown", function (event) {
      var key = event.key;
      if (key === "Control") ctrlDown = true;
      if (state.panelOpen || state.creatorOpen || interaction || wheelOpen || gateOpen || weatherAdminOpen || isSleeping || soloAction || soloMenuOpen) return;
      if (key === "ArrowLeft" || key === "a" || key === "A") { keys.left = true; event.preventDefault(); }
      else if (key === "ArrowRight" || key === "d" || key === "D") { keys.right = true; event.preventDefault(); }
      else if (key === "ArrowUp" || key === "w" || key === "W") { keys.up = true; event.preventDefault(); }
      else if (key === "ArrowDown" || key === "s" || key === "S") { keys.down = true; event.preventDefault(); }
      else if (key === "e" || key === "E" || key === "Enter" || key === " ") {
        if (nearDockBoat()) { chooseDockAction(); event.preventDefault(); return; }
        var b = nearestBuilding();
        if (b) { interact(b); event.preventDefault(); }
      }
    });

    window.addEventListener("keyup", function (event) {
      var key = event.key;
      if (key === "Control") ctrlDown = false;
      if (key === "ArrowLeft" || key === "a" || key === "A") keys.left = false;
      else if (key === "ArrowRight" || key === "d" || key === "D") keys.right = false;
      else if (key === "ArrowUp" || key === "w" || key === "W") keys.up = false;
      else if (key === "ArrowDown" || key === "s" || key === "S") keys.down = false;
    });

    window.addEventListener("blur", function () {
      keys.left = keys.right = keys.up = keys.down = false;
      ctrlDown = false;
    });
    canvas.addEventListener("contextmenu", function (event) { event.preventDefault(); });
  }

  /* ------------------------------ 主循环 ---------------------------------- */

  var lastTime = 0;
  var ctrlDown = false;

  function loop(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
    lastTime = now;

    updateInteraction(dt);
    updateBoatActions();
    updatePondAction();
    updateReturnDock();
    updateWeatherAdminVisibility();
    if (!state.panelOpen && !state.creatorOpen) {
      updatePlayer(dt);
      updateSoloAction();
      updatePets(dt);
      updateIslanders(dt);
      updateRemotes(dt);
      updateParticles(dt);
      updateExtras(dt);
      updateHint();
    }
    updateCameraOnly(dt);
    draw(now);
    requestAnimationFrame(loop);
  }

  /* ------------------------------ 启动 ------------------------------------ */

  function boot() {
    generateWorld();
    buildSprites();
    renderWorld();
    initParticles();
    initShells();
    bindCreator();
    initCharacters();
    updateHud();
    initTime();
    initEgg();
    bindPanel();
    bindDialog();
    bindViewer();
    var mapBtn = byId("btn-map");
    if (mapBtn) mapBtn.addEventListener("click", function () { openPanel("map"); });
    var charBtn = byId("btn-character");
    if (charBtn) charBtn.addEventListener("click", function () { openPanel("characters"); });
    bindEmoteMenu();
    initChat();
    updateChatVisibility();
    var gateLayer = byId("gate-layer");
    if (gateLayer) gateLayer.addEventListener("click", function (event) {
      if (event.target === gateLayer) closeMediaGate();
    });
    var gateCodeBtn = byId("gate-code-btn");
    if (gateCodeBtn) gateCodeBtn.addEventListener("click", function () {
      var row = byId("gate-code-row");
      if (!row) return;
      row.hidden = !row.hidden;
      if (!row.hidden) {
        var input = byId("gate-code-input");
        if (input) { input.value = ""; input.focus(); }
      }
    });
    var gateCodeGo = byId("gate-code-go");
    if (gateCodeGo) gateCodeGo.addEventListener("click", function () {
      var input = byId("gate-code-input");
      var value = input ? input.value.trim() : "";
      if (!value) { gateError("先输入管理密码"); return; }
      mediaGateRequest("code", value);
    });
    var gateInput = byId("gate-code-input");
    if (gateInput) gateInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        var value = gateInput.value.trim();
        if (!value) { gateError("先输入管理密码"); return; }
        mediaGateRequest("code", value);
      }
    });
    var gateCoinsBtn = byId("gate-coins-btn");
    if (gateCoinsBtn) gateCoinsBtn.addEventListener("click", function () { mediaGateRequest("coins"); });
    var gateCancel = byId("gate-cancel");
    if (gateCancel) gateCancel.addEventListener("click", closeMediaGate);

    var noticeOk = byId("notice-ok");
    if (noticeOk) noticeOk.addEventListener("click", hideBlessingNotice);
    var noticeLater = byId("notice-later");
    if (noticeLater) noticeLater.addEventListener("click", hideBlessingNotice);
    var dockButton = byId("dock-action");
    if (dockButton) dockButton.addEventListener("click", chooseDockAction);
    var fishButton = byId("btn-fish");
    if (fishButton) fishButton.addEventListener("click", function () { gather("fish"); });
    var netButton = byId("btn-net");
    if (netButton) netButton.addEventListener("click", function () { gather("net"); });
    var wheelClose = byId("wheel-close");
    if (wheelClose) wheelClose.addEventListener("click", closeWheel);
    var wakeButton = byId("btn-wake");
    if (wakeButton) wakeButton.addEventListener("click", function () { setSleeping(false); });
    var soloGrid = byId("solo-grid");
    if (soloGrid) soloGrid.addEventListener("click", function (event) {
      var button = event.target.closest ? event.target.closest("[data-solo]") : null;
      if (button) startSoloAction(button.getAttribute("data-solo"));
    });
    var soloClose = byId("solo-close");
    if (soloClose) soloClose.addEventListener("click", closeSoloMenu);
    var returnButton = byId("btn-return-dock");
    if (returnButton) returnButton.addEventListener("click", function () { returnToDock(false); });
    var weatherAdminButton = byId("btn-weather-admin");
    if (weatherAdminButton) weatherAdminButton.addEventListener("click", openWeatherAdmin);
    var weatherLayer = byId("weather-layer");
    if (weatherLayer) weatherLayer.addEventListener("click", function (event) {
      if (event.target === weatherLayer) closeWeatherAdmin();
    });
    var weatherClose = byId("weather-close");
    if (weatherClose) weatherClose.addEventListener("click", closeWeatherAdmin);
    var weatherGrid = byId("weather-grid");
    if (weatherGrid) {
      Array.prototype.forEach.call(weatherGrid.querySelectorAll("[data-weather]"), function (button) {
        button.addEventListener("click", function () { setAdminWeather(button.getAttribute("data-weather")); });
      });
    }
    var pondButton = byId("btn-pond");
    if (pondButton) pondButton.addEventListener("click", function () { gather("pond"); });
    var pondFish = byId("pond-fish");
    if (pondFish) pondFish.addEventListener("click", function () { hidePondMenu(); gather("pond"); });
    var pondFeed = byId("pond-feed");
    if (pondFeed) pondFeed.addEventListener("click", function () { hidePondMenu(); feedPond(pondClickPos.x, pondClickPos.y); });
    var pondClose = byId("pond-close");
    if (pondClose) pondClose.addEventListener("click", hidePondMenu);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) syncIsland();
    });
    window.addEventListener("pagehide", leaveIsland);
    window.addEventListener("beforeunload", leaveIsland);
    initInput();
    resize();
    updateCamera(1);
    requestAnimationFrame(loop);

    window.addEventListener("resize", function () { resize(); });
    setInterval(function () { if (activeProfile()) loadCoinSpots(); }, 60000);

    // 调试用（不影响页面）
    window.__ISLAND_DEBUG = { player: player, state: state, buildings: buildings, cam: cam, view: view, openPanel: openPanel, apiSend: apiSend, apiCheck: apiCheck, shells: shells, feedPond: feedPond, collectShell: collectShell, fishJumps: fishJumps, characters: characters, getActiveProfile: activeProfile, setActiveProfile: setActiveProfile, showCreator: showCreator, islanders: islanders, pets: pets, waterAtPixel: waterAtPixel, remotes: remotes, gather: gather, getPlayerData: loadPlayerData, collectCoin: collectCoin, loadCoinSpots: loadCoinSpots, sendChat: sendChatText, applyWeather: applyWeather, openWeatherAdmin: openWeatherAdmin, setSleeping: setSleeping, playWakeUp: playWakeUp, generateSkinFromImage: generateSkinFromImage, openSoloMenu: openSoloMenu, startSoloAction: startSoloAction, openMediaGate: openMediaGate, returnToDock: returnToDock, checkBlessingNotice: checkBlessingNotice, openPanel: openPanel, teleportWithCtrl: teleportWithCtrl, petById: petById, openPanel: openPanel, selectedPet: function () { return selectedPetId; }, openPet: function (id) { selectedPetId = id; openPanel("pet"); }, syncIsland: syncIsland, startPresenceSync: startPresenceSync, getIslandSession: getIslandSession, sendEmote: sendEmote, openEmoteMenu: openEmoteMenu };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
