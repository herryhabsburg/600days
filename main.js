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
  // 故事页初始内容（首次打开或没有服务器时显示；之后可以在网页上增删）
  var STORY_SEED = [
    { date: "2025-04-09", title: "在一起", text: "从这天起，日历上的数字开始有了别的意义。" },
    { date: "2025-05-20", title: "第一个 520", text: "第一次把喜欢说得很小声，还是被你听见了。" },
    { date: "2025-08-16", title: "第一次旅行", text: "去了一个不算远的地方，回来的时候觉得心里满了一点。" },
    { date: "2025-12-31", title: "一起跨年", text: "倒数结束，身边还是你。" },
    { date: "2026-04-09", title: "一周年", text: "一年很快，快到我还没来得及习惯。" },
    { date: "2026-11-30", title: "第 600 天", text: "今天之后，还有下一个 600 天。" }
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

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function todayISO(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  async function probeApi() {
    try {
      var response = await fetch(apiUrl("/health"), { cache: "no-store" });
      state.api = response.ok;
    } catch (error) {
      state.api = false;
    }
    return state.api;
  }

  // 上传不可用时给更准确的原因：本地文件 vs 线上服务没起来
  function uploadHelpText() {
    if (window.location.protocol === "file:") {
      return "现在打开的是本地文件，不能上传。双击「启动本地预览.bat」打开，或部署到服务器后再用";
    }
    return "上传服务没连上（/api/health 失败）。在服务器上运行 sudo bash deploy/install-api.sh，并确认 600days-api 服务在跑";
  }

  async function apiGet(path) {
    var response = await fetch(apiUrl(path), { cache: "no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }

  function uploadFile(file, kind, onProgress, purpose) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", apiUrl("/upload"));
      xhr.setRequestHeader("Authorization", "Bearer " + getCode());
      xhr.setRequestHeader("X-Filename", encodeURIComponent(file.name));
      xhr.setRequestHeader("X-Kind", kind);
      if (purpose) xhr.setRequestHeader("X-Purpose", purpose);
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
    if (!state.api) await probeApi();
    if (!state.api) {
      toast(uploadHelpText(), "error");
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
    return '<div class="gallery-cell" data-media-id="' + esc(item.id) + '" data-kind="photo">' +
      '<button class="gallery-tile' + (isNew ? " is-new" : "") +
      '" type="button" data-id="' + esc(item.id) +
      '" aria-label="查看照片：' + esc(item.caption || "照片") + '">' +
      '<img src="' + esc(item.src) + '" alt="' + esc(item.caption || "") +
      '" loading="lazy" decoding="async"></button>' +
      '<button class="tile-move" type="button" aria-label="拖动调整顺序"></button>' +
      '<button class="tile-del" type="button" data-del-id="' + esc(item.id) +
      '" aria-label="删除这张照片">×</button>' +
      '</div>';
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
        countEl.textContent = photos.length ? photos.length + " 张照片" : "还没有照片";
      }
    }

    state.renderGallery = render;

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

    grid.addEventListener("click", async function (event) {
      var deleteBtn = event.target.closest("[data-del-id]");
      if (deleteBtn) {
        var deleteId = deleteBtn.getAttribute("data-del-id");
        var deleteItem = state.photos.find(function (item) { return item.id === deleteId; });
        if (!deleteItem) return;
        var removed = await deleteMedia(deleteItem);
        if (removed) {
          state.photos = state.photos.filter(function (item) { return item.id !== deleteId; });
          render();
        }
        return;
      }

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
      return '<div class="video-cell" data-media-id="' + esc(item.id) + '" data-kind="video">' +
        '<button class="video-card" type="button" data-id="' + esc(item.id) +
        '" aria-label="播放视频：' + esc(item.caption || "视频") + '">' +
        '<video src="' + esc(item.src) + '#t=0.1" muted playsinline preload="metadata"></video>' +
        '<span class="video-play" aria-hidden="true">▶</span>' +
        '<span class="video-name">' + esc(item.caption || "视频") + "</span></button>" +
        '<button class="tile-move" type="button" aria-label="拖动调整顺序"></button>' +
        '<button class="tile-del" type="button" data-del-id="' + esc(item.id) +
        '" aria-label="删除这段视频">×</button>' +
        '</div>';
    }

    function emptyTile() {
      return '<button class="video-empty" type="button" data-action="empty-upload">' +
        '<span class="video-empty-icon" aria-hidden="true">▶</span>' +
        '<span class="video-empty-title">还没有视频</span></button>';
    }

    function render() {
      var videos = state.videos;
      grid.innerHTML = videos.length ? videos.map(videoCard).join("") : emptyTile();
      if (countEl) countEl.textContent = videos.length ? videos.length + " 段视频" : "";
    }

    state.renderVideos = render;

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

    grid.addEventListener("click", async function (event) {
      if (event.target.closest("[data-action='empty-upload']")) {
        chooseVideos();
        return;
      }

      var deleteBtn = event.target.closest("[data-del-id]");
      if (deleteBtn) {
        var deleteId = deleteBtn.getAttribute("data-del-id");
        var deleteItem = state.videos.find(function (item) { return item.id === deleteId; });
        if (!deleteItem) return;
        var removed = await deleteMedia(deleteItem);
        if (removed) {
          state.videos = state.videos.filter(function (item) { return item.id !== deleteId; });
          render();
        }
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


  /* ---------------------------- 首页照片更换 ------------------------------ */

  function initHeroPhoto() {
    var figure = document.getElementById("hero-photo");
    if (!figure) return;

    var custom = document.getElementById("hero-photo-custom");
    var fallback = document.getElementById("hero-photo-default");
    var changeBtn = $("[data-action='change-hero']", figure);
    var resetBtn = $("[data-action='reset-hero']", figure);
    if (!custom || !fallback) return;

    function apply(src) {
      if (src) {
        custom.src = src;
        custom.hidden = false;
        fallback.hidden = true;
        if (resetBtn) resetBtn.hidden = false;
      } else {
        custom.hidden = true;
        custom.removeAttribute("src");
        fallback.hidden = false;
        if (resetBtn) resetBtn.hidden = true;
      }
    }

    function load() {
      fetch("./api/settings", { cache: "no-store" })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (data) {
          if (data && data.ok && data.settings && data.settings.heroPhoto) {
            apply(data.settings.heroPhoto);
          }
        })
        .catch(function () {});
    }

    async function save(src) {
      if (!(await ensureCode("更换首页照片要先输暗号。"))) return;
      try {
        var response = await fetch("./api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + getCode() },
          body: JSON.stringify({ heroPhoto: src })
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        var data = await response.json();
        if (!data.ok) throw new Error("bad response");
        apply(data.settings.heroPhoto || "");
        toast(src ? "首页照片换好了" : "已恢复默认");
      } catch (error) {
        toast("保存失败，稍后再试", "error");
      }
    }

    if (changeBtn) {
      changeBtn.addEventListener("click", function () {
        if (!state.api) probeApi().then(function (ok) {
          if (!ok) toast(uploadHelpText(), "error");
          else pickAndUpload();
        });
        else pickAndUpload();
      });
    }

    function pickAndUpload() {
      pickFiles("image/*", false, async function (files) {
        var file = files[0];
        if (!file) return;
        if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
          toast("照片太大（上限 " + MAX_PHOTO_MB + "MB）", "error");
          return;
        }
        if (!(await ensureCode("更换首页照片要先输暗号。"))) return;
        try {
          toast("上传中 · 0%");
          var result = await uploadFile(file, "photo", function (progress) {
            toast("上传中 · " + Math.round(progress * 100) + "%");
          }, "hero");
          await save(result.item.src);
        } catch (error) {
          toast("上传失败，稍后再试", "error");
        }
      });
    }

    if (resetBtn) resetBtn.addEventListener("click", function () { save(""); });
    load();
  }

  /* ------------------------------- 我们的故事 ------------------------------ */

  function initStories() {
    var list = document.getElementById("story-list");
    if (!list) return;

    var form = $(".story-add");
    var dateInput = $(".story-date");
    var titleInput = $(".story-title-input");
    var textInput = $(".story-textarea");
    var storageKey = "600days-stories";
    var apiMode = false;

    function seed() {
      return STORY_SEED.map(function (item, index) {
        return { id: "seed-" + index, date: item.date, title: item.title, text: item.text };
      });
    }

    function sortItems(items) {
      return items.slice().sort(function (a, b) {
        return String(a.date || "").localeCompare(String(b.date || ""));
      });
    }

    function render(items) {
      list.innerHTML = sortItems(items || []).map(function (item) {
        var dateText = String(item.date || "").replace(/-/g, ".");
        return '<li class="timeline-item reveal is-visible">' +
          '<button class="story-del" type="button" data-id="' + esc(item.id) + '" aria-label="删除这条故事">×</button>' +
          '<p class="timeline-date">' + esc(dateText) + "</p>" +
          '<h2 class="timeline-title">' + esc(item.title || "") + "</h2>" +
          '<p class="timeline-text">' + esc(item.text || "") + "</p>" +
          "</li>";
      }).join("");
    }

    function localLoad() {
      try {
        var raw = localStorage.getItem(storageKey);
        return raw ? JSON.parse(raw) : [];
      } catch (error) { return []; }
    }

    function localSave(items) {
      try { localStorage.setItem(storageKey, JSON.stringify(items)); } catch (error) {}
    }

    function load() {
      fetch("./api/stories", { cache: "no-store" })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (data) {
          if (!data || !data.ok || !Array.isArray(data.items)) throw new Error("no api");
          apiMode = true;
          state.api = true;
          render(data.items);
        })
        .catch(function () {
          var items = localLoad();
          render(items.length ? items : seed());
        });
    }

    async function add(payload) {
      if (apiMode) {
        var response = await fetch("./api/stories", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + getCode() },
          body: JSON.stringify({ action: "add", date: payload.date, title: payload.title, text: payload.text })
        });
        var data = await response.json();
        if (!response.ok || !data.ok) throw new Error("save failed");
        render(data.items);
        return;
      }
      var items = localLoad();
      if (!items.length) items = seed();
      items.push({ id: "local-" + Date.now(), date: payload.date, title: payload.title, text: payload.text });
      localSave(items);
      render(items);
    }

    async function remove(id) {
      if (apiMode) {
        var response = await fetch("./api/stories", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + getCode() },
          body: JSON.stringify({ action: "remove", id: id })
        });
        var data = await response.json();
        if (!response.ok || !data.ok) throw new Error("remove failed");
        render(data.items);
        return;
      }
      var items = localLoad();
      if (!items.length) items = seed();
      localSave(items.filter(function (item) { return item.id !== id; }));
      render(localLoad());
    }

    list.addEventListener("click", async function (event) {
      var button = event.target.closest(".story-del");
      if (!button) return;
      if (!window.confirm("删除这条故事？")) return;
      if (apiMode && !(await ensureCode("删除故事要先输暗号。"))) return;
      try {
        await remove(button.getAttribute("data-id"));
        toast("删掉了");
      } catch (error) {
        toast("删除失败，稍后再试", "error");
      }
    });

    if (form) {
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        var date = dateInput ? dateInput.value : "";
        var title = titleInput ? titleInput.value.trim() : "";
        var text = textInput ? textInput.value.trim() : "";
        if (!date || !title) {
          toast("日期和标题要填一下", "error");
          return;
        }
        if (apiMode && !(await ensureCode("添加故事要先输暗号。"))) return;
        try {
          await add({ date: date, title: title, text: text });
          form.reset();
          toast("加进故事了");
        } catch (error) {
          toast("添加失败，稍后再试", "error");
        }
      });
    }

    load();
  }

  /* ------------------------------- 我们的日常 ------------------------------ */

  function initDaily() {
    var root = document.getElementById("daily");
    if (!root) return;

    var titleEl = document.getElementById("calendar-title");
    var gridEl = document.getElementById("calendar-grid");
    var dayTitleEl = document.getElementById("day-title");
    var moodInputs = {
      host: document.querySelector('.mood-input[data-who="host"]'),
      partner: document.querySelector('.mood-input[data-who="partner"]')
    };

    var today = todayISO();
    var now = new Date();
    var monthDate = new Date(now.getFullYear(), now.getMonth(), 1);
    var selected = today;
    var days = {};
    var apiMode = false;
    var storageKey = "600days-checkins";
    var weekdayNames = ["日", "一", "二", "三", "四", "五", "六"];

    function localLoadAll() {
      try {
        var raw = localStorage.getItem(storageKey);
        return raw ? JSON.parse(raw) : {};
      } catch (error) { return {}; }
    }

    function localSaveAll(all) {
      try { localStorage.setItem(storageKey, JSON.stringify(all)); } catch (error) {}
    }

    function monthKey(date) {
      return date.getFullYear() + "-" + pad2(date.getMonth() + 1);
    }

    function monthLabel(date) {
      return date.getFullYear() + " 年 " + (date.getMonth() + 1) + " 月";
    }

    function dateLabel(iso) {
      var parts = iso.split("-");
      var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return Number(parts[1]) + " 月 " + Number(parts[2]) + " 日 · 周" + weekdayNames[date.getDay()];
    }

    function dayRecord(date) {
      return days[date] || { date: date, host: null, partner: null };
    }

    function loadMonth() {
      var key = monthKey(monthDate);
      fetch("./api/checkin?month=" + key, { cache: "no-store" })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (data) {
          if (!data || !data.ok || !Array.isArray(data.days)) throw new Error("no api");
          apiMode = true;
          days = {};
          data.days.forEach(function (day) { days[day.date] = day; });
          renderCalendar();
          renderDay();
        })
        .catch(function () {
          apiMode = false;
          days = {};
          var all = localLoadAll();
          Object.keys(all).forEach(function (date) {
            if (date.indexOf(key + "-") !== 0) return;
            days[date] = {
              date: date,
              host: all[date].host ? { mood: all[date].host.mood || "", time: all[date].host.time || "" } : null,
              partner: all[date].partner ? { mood: all[date].partner.mood || "", time: all[date].partner.time || "" } : null
            };
          });
          renderCalendar();
          renderDay();
        });
    }

    function renderCalendar() {
      if (!gridEl) return;
      if (titleEl) titleEl.textContent = monthLabel(monthDate);

      var first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
      var startOffset = (first.getDay() + 6) % 7;
      var start = new Date(first);
      start.setDate(1 - startOffset);
      var cells = [];

      for (var i = 0; i < 42; i++) {
        var date = new Date(start);
        date.setDate(start.getDate() + i);
        var iso = todayISO(date);
        var inMonth = date.getMonth() === monthDate.getMonth();
        var record = dayRecord(iso);
        var hostMood = record.host && record.host.mood;
        var partnerMood = record.partner && record.partner.mood;
        var cls = "calendar-cell";
        if (!inMonth) cls += " is-outside";
        if (iso === today) cls += " is-today";
        if (iso === selected) cls += " is-selected";
        if (hostMood || partnerMood) cls += " has-mood";
        cells.push(
          '<button class="' + cls + '" type="button" data-date="' + iso + '">' +
            '<span class="calendar-day">' + date.getDate() + "</span>" +
            '<span class="calendar-dots">' +
              (hostMood ? '<i class="dot host"></i>' : "") +
              (partnerMood ? '<i class="dot partner"></i>' : "") +
            "</span></button>"
        );
      }
      gridEl.innerHTML = cells.join("");
    }

    function renderDay() {
      if (dayTitleEl) dayTitleEl.textContent = dateLabel(selected);
      var record = dayRecord(selected);
      var hostMood = record.host ? record.host.mood || "" : "";
      var partnerMood = record.partner ? record.partner.mood || "" : "";
      if (moodInputs.host && document.activeElement !== moodInputs.host) moodInputs.host.value = hostMood;
      if (moodInputs.partner && document.activeElement !== moodInputs.partner) moodInputs.partner.value = partnerMood;
    }

    async function saveMood(who, mood) {
      if (apiMode) {
        try {
          var response = await fetch("./api/checkin", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date: selected, who: who, mood: mood })
          });
          var data = await response.json();
          if (!response.ok || !data.ok) throw new Error("failed");
          days[selected] = data.day;
          renderCalendar();
          toast("记下了");
        } catch (error) {
          toast("没保存上，再试一次", "error");
        }
        return;
      }
      var all = localLoadAll();
      var record = all[selected] || {};
      record[who] = { mood: mood, time: new Date().toISOString() };
      all[selected] = record;
      localSaveAll(all);
      days[selected] = {
        date: selected,
        host: record.host ? { mood: record.host.mood || "", time: record.host.time || "" } : null,
        partner: record.partner ? { mood: record.partner.mood || "", time: record.partner.time || "" } : null
      };
      renderCalendar();
      toast(window.location.protocol === "file:" ? "记下了（本地预览，只存在这台电脑）" : "没连上服务器，先记在这台设备");
    }

    if (gridEl) {
      gridEl.addEventListener("click", function (event) {
        var cell = event.target.closest(".calendar-cell");
        if (!cell) return;
        var iso = cell.getAttribute("data-date");
        var date = new Date(iso + "T00:00:00");
        if (date.getMonth() !== monthDate.getMonth() || date.getFullYear() !== monthDate.getFullYear()) {
          monthDate = new Date(date.getFullYear(), date.getMonth(), 1);
          selected = iso;
          loadMonth();
          return;
        }
        selected = iso;
        renderCalendar();
        renderDay();
      });
    }

    $$(".cal-nav").forEach(function (button) {
      button.addEventListener("click", function () {
        var direction = button.getAttribute("data-cal");
        monthDate = new Date(monthDate.getFullYear(), monthDate.getMonth() + (direction === "prev" ? -1 : 1), 1);
        selected = todayISO(monthDate);
        loadMonth();
      });
    });

    Object.keys(moodInputs).forEach(function (who) {
      var input = moodInputs[who];
      if (!input) return;
      var last = "";
      input.addEventListener("focus", function () {
        var record = dayRecord(selected);
        last = record[who] ? record[who].mood || "" : "";
      });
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

    loadMonth();
  }


  /* ------------------------------ 媒体拖动排序 ------------------------------ */

  var mediaDrag = null;

  function onMediaDragMove(event) {
    if (!mediaDrag) return;
    event.preventDefault();
    var under = document.elementFromPoint(event.clientX, event.clientY);
    var target = under ? under.closest(".gallery-cell, .video-cell") : null;
    if (!target || target === mediaDrag.cell || target.parentNode !== mediaDrag.container) return;
    if (!target.hasAttribute("data-media-id")) return;

    var rect = target.getBoundingClientRect();
    var isBefore = (event.clientX - rect.left) + (event.clientY - rect.top) <
      rect.width / 2 + rect.height / 2;
    if (isBefore) {
      mediaDrag.container.insertBefore(mediaDrag.cell, target);
    } else {
      mediaDrag.container.insertBefore(mediaDrag.cell, target.nextSibling);
    }
    mediaDrag.moved = true;
  }

  async function onMediaDragEnd() {
    if (!mediaDrag) return;
    var drag = mediaDrag;
    mediaDrag = null;

    document.removeEventListener("pointermove", onMediaDragMove);
    document.removeEventListener("pointerup", onMediaDragEnd);
    document.removeEventListener("pointercancel", onMediaDragEnd);
    drag.cell.classList.remove("is-dragging");
    drag.cell.style.pointerEvents = "";
    document.body.classList.remove("media-dragging");

    if (!drag.moved) return;

    var wrappers = Array.prototype.filter.call(drag.container.children, function (node) {
      return node.nodeType === 1 && node.hasAttribute("data-media-id");
    });
    var displayIds = wrappers.map(function (node) { return node.getAttribute("data-media-id"); });
    var storageIds = displayIds.slice().reverse();
    var kind = drag.kind;

    if (!(await ensureCode("调整顺序要先输暗号。"))) {
      if (kind === "photo" && state.renderGallery) state.renderGallery();
      if (kind === "video" && state.renderVideos) state.renderVideos();
      return;
    }

    try {
      var response = await fetch("./api/media/order", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + getCode() },
        body: JSON.stringify({ kind: kind, ids: storageIds })
      });
      var data = await response.json();
      if (!response.ok || !data.ok) throw new Error("failed");
      state.photos = data.photos || state.photos;
      state.videos = data.videos || state.videos;
      if (kind === "photo" && state.renderGallery) state.renderGallery();
      if (kind === "video" && state.renderVideos) state.renderVideos();
      toast("顺序已保存");
    } catch (error) {
      toast("顺序没保存上，请刷新重试", "error");
      window.location.reload();
    }
  }

  function initMediaDragOrder() {
    document.addEventListener("pointerdown", function (event) {
      var handle = event.target.closest(".tile-move");
      if (!handle) return;
      var cell = handle.closest(".gallery-cell, .video-cell");
      if (!cell || !cell.hasAttribute("data-media-id")) return;

      event.preventDefault();
      mediaDrag = {
        cell: cell,
        container: cell.parentNode,
        kind: cell.getAttribute("data-kind") || "photo",
        moved: false
      };
      cell.classList.add("is-dragging");
      cell.style.pointerEvents = "none";
      document.body.classList.add("media-dragging");

      document.addEventListener("pointermove", onMediaDragMove, { passive: false });
      document.addEventListener("pointerup", onMediaDragEnd);
      document.addEventListener("pointercancel", onMediaDragEnd);

      try { handle.setPointerCapture(event.pointerId); } catch (error) {}
    });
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
    initHeroPhoto();
    initStories();
    initDaily();
    initMediaDragOrder();
    initImageFallback();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
