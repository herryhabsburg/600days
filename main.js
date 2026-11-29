/* ==========================================================================
   600 天纪念站 · 全站脚本
   所有文案都在各页 HTML 里；这里只负责日期计算、动效和媒体上传/清单。
   页面：首页 / 我们的故事 / 照片墙 / 视频角 / 未来清单 / 想对你说
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------- 配置（一般只改这里） ------------------------- */
  // 可改：在一起的起始日，格式 YYYY-MM-DD（改这里，天数会自动重算）
  var START_DATE = "2025-04-09";
  // 可改：估算「一起吃过多少顿饭」时每天算几顿
  var MEALS_PER_DAY = 2;
  // 可改：天数计数器从 0 滚到目标值的时长（毫秒）
  var COUNT_DURATION = 1800;
  // 照片墙默认补满多少格占位图（上传照片多了就不再显示占位图）
  var GALLERY_SLOTS = 12;
  // 单张照片 / 单个视频的大小上限（MB），服务器还有一道 200MB 的硬限制
  var MAX_PHOTO_MB = 20;
  var MAX_VIDEO_MB = 200;
  // 未来清单的初始条目（部署后也可以直接在网页上添加）
  var PLAN_SEED = [
    "一起去看一次海",
    "一起看一次日出",
    "一起学会做一道菜",
    "一起去一座没去过的城市",
    "一起坐一次很久的火车",
    "一起拍一组正式的照片",
    "一起养一盆植物，看着它长大",
    "一起在冬天吃一次火锅",
    "一起做一本只属于我们的相册",
    "一起过完下一个 600 天"
  ];
  /* ---------------------------------------------------------------------- */

  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia && window.matchMedia("(pointer: fine)").matches;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  /* ------------------------------- 日期计算 -------------------------------- */

  function parseISODate(value) {
    var parts = String(value || "").split("-");
    if (parts.length !== 3) return null;
    var year = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    if (!year || !month || !day) return null;
    return Date.UTC(year, month - 1, day);
  }

  function daysSinceStart(startISO, now) {
    var start = parseISODate(startISO);
    if (start === null) return 0;
    var todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.floor((todayUTC - start) / 86400000);
    return diff > 0 ? diff : 0;
  }

  var totalDays = daysSinceStart(START_DATE, new Date());

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = String(value);
  }

  /* -------------------------------- 状态 ---------------------------------- */

  var state = {
    api: false,
    photos: [],
    videos: [],
    plansApi: false,
    plans: []
  };

  /* ------------------------------- 小工具 --------------------------------- */

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(message, type) {
    var el = $("#site-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.id = "site-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.toggle("is-error", type === "error");
    el.classList.add("is-show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      el.classList.remove("is-show");
    }, type === "error" ? 4200 : 2400);
  }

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

  /* -------------------------------- 导航 ---------------------------------- */

  function initNav() {
    var nav = $(".site-nav");
    if (!nav) return;

    var toggle = $(".nav-toggle");
    var menu = $(".nav-menu");

    function closeMenu() {
      if (!menu) return;
      menu.classList.remove("is-open");
      if (toggle) toggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("nav-open");
    }

    if (toggle && menu) {
      toggle.addEventListener("click", function () {
        var open = menu.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(open));
        document.body.classList.toggle("nav-open", open);
      });
      $$(".nav-link", menu).forEach(function (link) {
        link.addEventListener("click", closeMenu);
      });
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") closeMenu();
      });
    }

    function onScroll() {
      nav.classList.toggle("is-scrolled", window.scrollY > 8);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ------------------------------ 滚动淡入 -------------------------------- */

  function initReveal() {
    var items = $$(".reveal");
    if (!items.length) return;

    if (!("IntersectionObserver" in window) || reduceMotion) {
      items.forEach(function (item) { item.classList.add("is-visible"); });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });

    items.forEach(function (item) { observer.observe(item); });
  }

  /* ------------------------------ 数字 / 计数器 ---------------------------- */

  function initNumbers() {
    setText("hero-day", totalDays);
    setText("stat-days", totalDays);
    setText("stat-hours", totalDays * 24);
    setText("stat-meals", totalDays * MEALS_PER_DAY);
  }

  function initCounter() {
    var section = document.getElementById("counter");
    var numberEl = document.getElementById("day-count");
    if (!section || !numberEl) return;

    var started = false;

    function start() {
      if (started) return;
      started = true;

      if (reduceMotion || COUNT_DURATION <= 0) {
        numberEl.textContent = String(totalDays);
        return;
      }

      var startTime = null;
      function step(timestamp) {
        if (startTime === null) startTime = timestamp;
        var progress = Math.min((timestamp - startTime) / COUNT_DURATION, 1);
        var eased = 1 - Math.pow(1 - progress, 3);
        numberEl.textContent = String(Math.round(totalDays * eased));
        if (progress < 1) {
          window.requestAnimationFrame(step);
        } else {
          numberEl.textContent = String(totalDays);
        }
      }
      window.requestAnimationFrame(step);
    }

    numberEl.textContent = "0";

    if (!("IntersectionObserver" in window) || reduceMotion) {
      start();
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          start();
          observer.disconnect();
        }
      });
    }, { threshold: 0.35 });

    observer.observe(section);
  }

  /* ------------------------------ 首页动效 -------------------------------- */

  function initHomeFx() {
    var hero = $(".hero");

    if (hero && finePointer && !reduceMotion) {
      hero.addEventListener("pointermove", function (event) {
        var rect = hero.getBoundingClientRect();
        var px = (event.clientX - rect.left) / rect.width - 0.5;
        var py = (event.clientY - rect.top) / rect.height - 0.5;
        hero.style.setProperty("--px", px.toFixed(3));
        hero.style.setProperty("--py", py.toFixed(3));
      });
    }

    if (!finePointer || reduceMotion) return;

    $$(".nav-card").forEach(function (card) {
      card.addEventListener("pointermove", function (event) {
        var rect = card.getBoundingClientRect();
        var rotateX = ((event.clientY - rect.top) / rect.height - 0.5) * -7;
        var rotateY = ((event.clientX - rect.left) / rect.width - 0.5) * 9;
        card.style.transform =
          "perspective(700px) rotateX(" + rotateX.toFixed(2) + "deg) rotateY(" +
          rotateY.toFixed(2) + "deg) translateY(-2px)";
      });
      card.addEventListener("pointerleave", function () {
        card.style.transform = "";
      });
    });
  }

  /* ---------------------------- 时间轴滚动效果 ----------------------------- */

  function initStory() {
    var section = document.getElementById("timeline");
    var fill = $(".timeline-fill");
    if (!section || !fill) return;

    var items = $$(".timeline-item");
    var ticking = false;

    function update() {
      ticking = false;
      var rect = section.getBoundingClientRect();
      var vh = window.innerHeight || 800;
      var seen = Math.min(Math.max(vh * 0.55 - rect.top, 0), rect.height);
      fill.style.height = (rect.height > 0 ? (seen / rect.height) * 100 : 0) + "%";

      if (reduceMotion) return;
      items.forEach(function (item) {
        var img = $("img", item);
        if (!img) return;
        var itemRect = item.getBoundingClientRect();
        var progress = (itemRect.top + itemRect.height / 2 - vh / 2) / vh;
        var offset = Math.max(-14, Math.min(14, progress * -18));
        img.style.setProperty("--parallax", offset.toFixed(1) + "px");
      });
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
  }

  /* --------------------------- 上传 / 暗号 / API --------------------------- */

  function getCode() {
    try { return localStorage.getItem("600days-code") || ""; } catch (e) { return ""; }
  }

  function setCode(value) {
    try { localStorage.setItem("600days-code", value); } catch (e) {}
  }

  function clearCode() {
    try { localStorage.removeItem("600days-code"); } catch (e) {}
  }

  function askCode(reason) {
    return new Promise(function (resolve) {
      var wrap = document.createElement("div");
      wrap.className = "modal";
      wrap.innerHTML =
        '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="unlock-title">' +
          '<h2 class="modal-title" id="unlock-title">先对个暗号</h2>' +
          '<p class="modal-desc">' + esc(reason || "输入暗号才能添加照片和视频。暗号问宇航要。") + "</p>" +
          '<input class="modal-input" type="password" autocomplete="current-password" placeholder="暗号" aria-label="暗号">' +
          '<p class="modal-error" aria-live="polite"></p>' +
          '<div class="modal-actions">' +
            '<button type="button" class="btn btn--ghost" data-cancel>取消</button>' +
            '<button type="button" class="btn" data-ok>确定</button>' +
          "</div>" +
        "</div>";
      document.body.appendChild(wrap);
      window.requestAnimationFrame(function () { wrap.classList.add("is-open"); });

      var input = $(".modal-input", wrap);
      var error = $(".modal-error", wrap);
      var done = function (value) {
        wrap.classList.remove("is-open");
        setTimeout(function () { wrap.remove(); }, 260);
        resolve(value);
      };

      function submit() {
        var value = input.value.trim();
        if (!value) {
          error.textContent = "暗号不能为空";
          return;
        }
        done(value);
      }

      $("[data-ok]", wrap).addEventListener("click", submit);
      $("[data-cancel]", wrap).addEventListener("click", function () { done(null); });
      wrap.addEventListener("click", function (event) {
        if (event.target === wrap) done(null);
      });
      input.addEventListener("keydown", function (event) {
        if (event.key === "Enter") { event.preventDefault(); submit(); }
      });
      wrap.addEventListener("keydown", function (event) {
        if (event.key === "Escape") done(null);
      });
      setTimeout(function () { input.focus(); }, 60);
    });
  }

  async function ensureCode(reason) {
    var code = getCode();
    if (code) return code;
    code = await askCode(reason);
    if (code) setCode(code);
    return code;
  }

  function apiUrl(path) { return "./api" + path; }

  async function apiGet(path) {
    var response = await fetch(apiUrl(path), { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }

  function uploadFile(file, kind, onProgress) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", apiUrl("/upload"));
      xhr.setRequestHeader("Authorization", "Bearer " + getCode());
      xhr.setRequestHeader("X-Filename", encodeURIComponent(file.name));
      xhr.setRequestHeader("X-Kind", kind);
      xhr.upload.onprogress = function (event) {
        if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total);
      };
      xhr.onload = function () {
        var data = {};
        try { data = JSON.parse(xhr.responseText || "{}"); } catch (e) {}
        if (xhr.status >= 200 && xhr.status < 300 && data.ok) {
          resolve(data);
        } else {
          var error = new Error(data.error || "HTTP " + xhr.status);
          error.status = xhr.status;
          reject(error);
        }
      };
      xhr.onerror = function () {
        var error = new Error("network");
        error.status = 0;
        reject(error);
      };
      xhr.send(file);
    });
  }

  async function uploadFiles(files, kind, done) {
    if (!files || !files.length) return;
    if (!state.api) {
      toast("本地预览不能上传：先运行 node server/server.js --static，或部署到服务器后再试", "error");
      return;
    }
    if (!(await ensureCode())) return;

    var list = Array.prototype.slice.call(files);
    var success = 0;

    for (var i = 0; i < list.length; i++) {
      var file = list[i];
      var limit = (kind === "video" ? MAX_VIDEO_MB : MAX_PHOTO_MB) * 1024 * 1024;
      if (file.size > limit) {
        toast("文件太大（上限 " + (kind === "video" ? MAX_VIDEO_MB : MAX_PHOTO_MB) + "MB）：" + file.name, "error");
        continue;
      }
      try {
        toast("上传中 " + (i + 1) + "/" + list.length + " · 0%");
        await uploadFile(file, kind, function (progress) {
          toast("上传中 " + (i + 1) + "/" + list.length + " · " + Math.round(progress * 100) + "%");
        });
        success++;
      } catch (error) {
        if (error.status === 401) {
          clearCode();
          toast("暗号不对，再输一次", "error");
          if (!(await ensureCode())) return;
          i--;
          continue;
        }
        toast("上传失败：" + file.name + (error.status === 413 ? "（文件太大）" : ""), "error");
      }
    }

    if (success) {
      toast("已添加 " + success + " 个" + (kind === "video" ? "视频" : "照片"));
      if (done) done();
    }
  }

  async function deleteMedia(item) {
    if (!item || !item.uploaded) return false;
    var label = item.type === "video" ? "视频" : "照片";
    if (!window.confirm("删除这个" + label + "？")) return false;
    if (!(await ensureCode("删除也需要暗号。"))) return false;

    try {
      var response = await fetch(apiUrl("/media?id=" + encodeURIComponent(item.id)), {
        method: "DELETE",
        headers: { Authorization: "Bearer " + getCode() }
      });
      if (response.status === 401) {
        clearCode();
        toast("暗号不对", "error");
        return false;
      }
      if (!response.ok) throw new Error("HTTP " + response.status);
      toast("已删除");
      return true;
    } catch (error) {
      toast("删除失败，稍后再试", "error");
      return false;
    }
  }

  /* ------------------------------ 照片放大层 ------------------------------- */

  var lightbox = null;

  function ensureLightbox() {
    if (lightbox) return lightbox;

    var el = document.createElement("div");
    el.className = "lightbox";
    el.id = "photo-lightbox";
    el.hidden = true;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "查看大图");
    el.innerHTML =
      '<button class="lb-btn lb-close" type="button" aria-label="关闭">×</button>' +
      '<button class="lb-btn lb-prev" type="button" aria-label="上一张">←</button>' +
      '<button class="lb-btn lb-next" type="button" aria-label="下一张">→</button>' +
      '<div class="lb-stage"></div>' +
      '<p class="lb-caption"></p>' +
      '<button class="lb-delete" type="button" hidden>删除这一张</button>';
    document.body.appendChild(el);

    var api = {
      el: el,
      stage: $(".lb-stage", el),
      caption: $(".lb-caption", el),
      closeBtn: $(".lb-close", el),
      prevBtn: $(".lb-prev", el),
      nextBtn: $(".lb-next", el),
      deleteBtn: $(".lb-delete", el),
      items: [],
      index: 0,
      kind: "photo",
      onDelete: null
    };

    api.closeBtn.addEventListener("click", closeLightbox);
    api.prevBtn.addEventListener("click", function () { stepLightbox(-1); });
    api.nextBtn.addEventListener("click", function () { stepLightbox(1); });
    api.deleteBtn.addEventListener("click", async function () {
      var item = api.items[api.index];
      if (!item || !api.onDelete) return;
      var removed = await api.onDelete(item);
      if (removed) {
        api.items.splice(api.index, 1);
        if (!api.items.length) { closeLightbox(); return; }
        if (api.index >= api.items.length) api.index = 0;
        renderLightbox();
      }
    });
    el.addEventListener("click", function (event) {
      if (event.target === el) closeLightbox();
    });
    document.addEventListener("keydown", function (event) {
      if (el.hidden) return;
      if (event.key === "Escape") closeLightbox();
      else if (event.key === "ArrowLeft") stepLightbox(-1);
      else if (event.key === "ArrowRight") stepLightbox(1);
    });

    lightbox = api;
    return api;
  }

  function renderLightbox() {
    var api = lightbox;
    if (!api) return;
    var item = api.items[api.index];
    if (!item) return;

    api.stage.innerHTML = "";

    if (api.kind === "video") {
      var video = document.createElement("video");
      video.className = "lb-video";
      video.src = item.src;
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      api.stage.appendChild(video);
    } else {
      var img = document.createElement("img");
      img.className = "lb-img";
      img.src = item.src;
      img.alt = item.caption || "";
      api.stage.appendChild(img);
    }

    api.caption.textContent = item.caption || "";
    var single = api.items.length < 2;
    api.prevBtn.hidden = single;
    api.nextBtn.hidden = single;
    api.deleteBtn.hidden = !item.uploaded;
  }

  function openLightbox(items, index, kind, onDelete) {
    var api = ensureLightbox();
    api.items = items.slice();
    api.index = Math.max(0, Math.min(index, api.items.length - 1));
    api.kind = kind || "photo";
    api.onDelete = onDelete || null;
    renderLightbox();
    api.el.hidden = false;
    document.body.classList.add("lb-open");
    window.requestAnimationFrame(function () { api.el.classList.add("is-open"); });
    api.closeBtn.focus();
  }

  function closeLightbox() {
    var api = lightbox;
    if (!api || api.el.hidden) return;
    var video = $("video", api.stage);
    if (video) { try { video.pause(); } catch (e) {} }
    api.el.classList.remove("is-open");
    document.body.classList.remove("lb-open");
    setTimeout(function () {
      api.el.hidden = true;
      api.stage.innerHTML = "";
    }, 220);
  }

  function stepLightbox(direction) {
    var api = lightbox;
    if (!api || api.items.length < 2) return;
    api.index = (api.index + direction + api.items.length) % api.items.length;
    renderLightbox();
  }

  /* -------------------------------- 照片墙 -------------------------------- */

  var PLACEHOLDERS = [];
  for (var n = 1; n <= 12; n++) {
    var nn = (n < 10 ? "0" : "") + n;
    PLACEHOLDERS.push({
      file: "photo-" + nn + ".jpg",
      webp: "./images/photo-" + nn + ".webp",
      jpg: "./images/photo-" + nn + ".jpg"
    });
  }

  function currentPhotos() {
    return state.photos.slice().reverse();
  }

  function photoTile(item, isNew) {
    return '<button class="gallery-tile' + (isNew ? " is-new" : "") +
      '" type="button" data-id="' + esc(item.id) +
      '" aria-label="查看照片：' + esc(item.caption || "照片") + '">' +
      '<img src="' + esc(item.src) + '" alt="' + esc(item.caption || "") +
      '" loading="lazy" decoding="async"></button>';
  }

  function placeholderTile(placeholder) {
    return '<button class="gallery-tile is-placeholder" type="button" data-placeholder="' +
      esc(placeholder.file) + '" aria-label="添加照片（可以替换 ' + esc(placeholder.file) + '）">' +
      '<picture><source type="image/webp" srcset="' + placeholder.webp + '">' +
      '<img src="' + placeholder.jpg + '" alt="替换：' + esc(placeholder.file) +
      '" width="1000" height="750" loading="lazy" decoding="async"></picture></button>';
  }

  function initGallery() {
    var grid = document.getElementById("gallery-grid");
    if (!grid) return;

    var countEl = document.getElementById("gallery-count");
    var uploadBtn = $("[data-action='upload-photo']");

    function render() {
      var photos = currentPhotos();
      var placeholderCount = Math.max(0, GALLERY_SLOTS - photos.length);
      var html = photos.map(function (item) { return photoTile(item, true); }).join("");
      html += PLACEHOLDERS.slice(0, placeholderCount).map(placeholderTile).join("");
      grid.innerHTML = html;

      if (countEl) {
        countEl.textContent = photos.length
          ? "已添加 " + photos.length + " 张 · 空位 " + placeholderCount + " 个"
          : "还没有上传照片，下面是可以替换的占位图";
      }
    }

    function refresh() {
      apiGet("/media").then(function (data) {
        if (data && data.ok) {
          state.api = true;
          state.photos = data.photos || [];
          state.videos = data.videos || [];
        }
        render();
      }).catch(function () {
        state.api = false;
        render();
      });
    }

    if (uploadBtn) {
      uploadBtn.addEventListener("click", function () {
        pickFiles("image/*", true, function (files) {
          uploadFiles(files, "photo", refresh);
        });
      });
    }

    grid.addEventListener("click", function (event) {
      var tile = event.target.closest(".gallery-tile");
      if (!tile) return;

      if (tile.classList.contains("is-placeholder")) {
        pickFiles("image/*", true, function (files) {
          uploadFiles(files, "photo", refresh);
        });
        return;
      }

      var id = tile.getAttribute("data-id");
      var items = currentPhotos();
      var index = items.findIndex(function (item) { return item.id === id; });
      if (index < 0) return;
      openLightbox(items, index, "photo", async function (item) {
        var removed = await deleteMedia(item);
        if (removed) {
          state.photos = state.photos.filter(function (photo) { return photo.id !== item.id; });
          render();
        }
        return removed;
      });
    });

    refresh();
  }

  /* -------------------------------- 视频角 -------------------------------- */

  function initVideos() {
    var grid = document.getElementById("video-grid");
    if (!grid) return;

    var countEl = document.getElementById("video-count");
    var uploadBtn = $("[data-action='upload-video']");

    function videoCard(item) {
      return '<button class="video-card" type="button" data-id="' + esc(item.id) +
        '" aria-label="播放视频：' + esc(item.caption || "视频") + '">' +
        '<video src="' + esc(item.src) + '#t=0.1" muted playsinline preload="metadata"></video>' +
        '<span class="video-play" aria-hidden="true">▶</span>' +
        '<span class="video-name">' + esc(item.caption || "视频") + "</span></button>";
    }

    function emptyTile() {
      return '<button class="video-empty" type="button" data-action="empty-upload">' +
        '<span class="video-empty-icon" aria-hidden="true">▶</span>' +
        '<span class="video-empty-title">还没有视频</span>' +
        '<span class="video-empty-sub">点这里添加第一段</span></button>';
    }

    function render() {
      var videos = state.videos;
      grid.innerHTML = videos.length ? videos.map(videoCard).join("") : emptyTile();
      if (countEl) countEl.textContent = videos.length ? "共 " + videos.length + " 段视频" : "还没有视频";
    }

    function refresh() {
      apiGet("/media").then(function (data) {
        if (data && data.ok) {
          state.api = true;
          state.photos = data.photos || [];
          state.videos = data.videos || [];
        }
        render();
      }).catch(function () {
        state.api = false;
        render();
      });
    }

    function chooseVideos() {
      pickFiles("video/*", true, function (files) {
        uploadFiles(files, "video", refresh);
      });
    }

    if (uploadBtn) uploadBtn.addEventListener("click", chooseVideos);

    grid.addEventListener("click", function (event) {
      if (event.target.closest("[data-action='empty-upload']")) {
        chooseVideos();
        return;
      }
      var card = event.target.closest(".video-card");
      if (!card) return;
      var id = card.getAttribute("data-id");
      var items = state.videos;
      var index = items.findIndex(function (item) { return item.id === id; });
      if (index < 0) return;
      openLightbox(items, index, "video", async function (item) {
        var removed = await deleteMedia(item);
        if (removed) {
          state.videos = state.videos.filter(function (video) { return video.id !== item.id; });
          render();
        }
        return removed;
      });
    });

    refresh();
  }

  /* ------------------------------- 未来清单 -------------------------------- */

  function initFuture() {
    var list = document.getElementById("plan-list");
    if (!list) return;

    var fill = $(".progress-fill");
    var countEl = document.getElementById("plan-progress-count");
    var form = $(".plan-add");
    var input = $(".plan-input");

    function seedPlans() {
      return PLAN_SEED.map(function (text, index) {
        return { id: "seed-" + index, text: text, done: false };
      });
    }

    function loadLocalPlans() {
      try {
        var raw = localStorage.getItem("600days-plans");
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return seedPlans();
    }

    function saveLocalPlans(items) {
      try { localStorage.setItem("600days-plans", JSON.stringify(items)); } catch (e) {}
    }

    function render() {
      var items = state.plans;
      var done = items.filter(function (item) { return item.done; }).length;
      var total = items.length;

      if (fill) fill.style.width = (total ? (done / total) * 100 : 0) + "%";
      if (countEl) countEl.textContent = done + " / " + total;

      list.innerHTML = items.map(function (item) {
        return '<li class="plan-item' + (item.done ? " is-done" : "") + '" data-id="' + esc(item.id) + '">' +
          '<button class="plan-check" type="button" aria-label="' +
          (item.done ? "标记为未完成" : "标记为完成") + '" aria-pressed="' + item.done + '"><span>✓</span></button>' +
          '<span class="plan-text">' + esc(item.text) + "</span>" +
          '<button class="plan-del" type="button" aria-label="删除这一条">×</button>' +
          "</li>";
      }).join("");
    }

    async function write(action, payload) {
      if (state.plansApi) {
        try {
          var response = await fetch(apiUrl("/plans"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(Object.assign({ action: action }, payload))
          });
          if (!response.ok) throw new Error("HTTP " + response.status);
          var data = await response.json();
          if (data && data.ok && Array.isArray(data.items)) return data.items;
          throw new Error("bad response");
        } catch (error) {
          toast("保存失败，先记在本地", "error");
        }
      }

      var items = state.plans.slice();

      if (action === "add") {
        items.push({ id: "local-" + Date.now(), text: payload.text, done: false });
      } else if (action === "toggle") {
        items = items.map(function (item) {
          if (item.id !== payload.id) return item;
          var copy = Object.assign({}, item);
          copy.done = !copy.done;
          return copy;
        });
      } else if (action === "remove") {
        items = items.filter(function (item) { return item.id !== payload.id; });
      }

      saveLocalPlans(items);
      return items;
    }

    list.addEventListener("click", async function (event) {
      var itemEl = event.target.closest(".plan-item");
      if (!itemEl) return;
      var id = itemEl.getAttribute("data-id");

      if (event.target.closest(".plan-check")) {
        state.plans = await write("toggle", { id: id });
        render();
        return;
      }
      if (event.target.closest(".plan-del")) {
        if (!window.confirm("删除这一条？")) return;
        state.plans = await write("remove", { id: id });
        render();
      }
    });

    if (form) {
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        var text = input ? input.value.trim() : "";
        if (!text) return;
        state.plans = await write("add", { text: text });
        if (input) input.value = "";
        render();
        toast("加进清单了");
      });
    }

    apiGet("/plans").then(function (data) {
      if (data && data.ok && Array.isArray(data.items)) {
        state.plansApi = true;
        state.plans = data.items;
      } else {
        state.plans = loadLocalPlans();
      }
      render();
    }).catch(function () {
      state.plansApi = false;
      state.plans = loadLocalPlans();
      render();
    });
  }

  /* ------------------------------- 想对你说 -------------------------------- */

  function initLetter() {
    var lines = $$(".letter-lines .type-line");
    var card = $(".letter");
    if (!lines.length || !card || reduceMotion) return;

    var texts = lines.map(function (line) { return line.textContent; });
    var timer = null;
    var cancelled = false;

    lines.forEach(function (line) { line.textContent = ""; });

    function finish() {
      cancelled = true;
      clearTimeout(timer);
      lines.forEach(function (line, index) {
        line.textContent = texts[index];
        line.classList.remove("is-active");
      });
    }

    card.addEventListener("click", finish);

    var index = 0;

    function nextLine() {
      if (cancelled || index >= lines.length) return;
      var line = lines[index];
      var text = texts[index];
      var position = 0;
      line.classList.add("is-active");

      function step() {
        if (cancelled) return;
        if (position < text.length) {
          position++;
          line.textContent = text.slice(0, position);
          timer = setTimeout(step, 46 + Math.random() * 42);
        } else {
          line.classList.remove("is-active");
          index++;
          timer = setTimeout(nextLine, 240);
        }
      }
      step();
    }

    if ("IntersectionObserver" in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          observer.disconnect();
          nextLine();
        });
      }, { threshold: 0.3 });
      observer.observe(card);
    } else {
      nextLine();
    }
  }

  /* --------------------------------- 彩蛋 ---------------------------------- */

  function initEgg() {
    var title = document.getElementById("hero-title");
    var egg = document.getElementById("egg");
    if (!title || !egg) return;

    var clicks = 0;
    var timer = null;

    function show() {
      egg.classList.add("is-open");
      egg.setAttribute("aria-hidden", "false");
    }

    function hide() {
      egg.classList.remove("is-open");
      egg.setAttribute("aria-hidden", "true");
    }

    title.addEventListener("click", function () {
      clicks++;
      clearTimeout(timer);
      timer = setTimeout(function () { clicks = 0; }, 1600);
      if (clicks >= 5) {
        clicks = 0;
        clearTimeout(timer);
        show();
      }
    });

    var closeBtn = $(".egg-close", egg);
    if (closeBtn) closeBtn.addEventListener("click", hide);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") hide();
    });
  }

  /* ------------------------------ 图片加载失败兜底 -------------------------- */

  function initImageFallback() {
    document.addEventListener("error", function (event) {
      var target = event.target;
      if (!target || target.tagName !== "IMG") return;
      var media = target.closest(".media");
      if (media) media.classList.add("is-missing");
      else target.classList.add("is-broken");
    }, true);
  }

  /* --------------------------------- 启动 ---------------------------------- */

  function init() {
    initNav();
    initReveal();
    initNumbers();
    initCounter();
    initHomeFx();
    initStory();
    initGallery();
    initVideos();
    initFuture();
    initLetter();
    initEgg();
    initImageFallback();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
