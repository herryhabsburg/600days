/* ==========================================================================
   600 天纪念网站 · 交互
   所有文案都在 index.html，这里只负责日期计算、数字动画和几个轻交互。
   ========================================================================== */
(function () {
  "use strict";

  /* --------------------------- 配置（一般只改这里） --------------------------- */
  // 可改：在一起的起始日，格式 YYYY-MM-DD（改这里，天数会自动重算）
  var START_DATE = "2025-04-09";
  // 可改：估算「一起吃过多少顿饭」时每天算几顿
  var MEALS_PER_DAY = 2;
  // 可改：天数计数器从 0 滚到目标值的时长（毫秒）
  var COUNT_DURATION = 1800;
  /* -------------------------------------------------------------------------- */

  var reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  // 用本地日期算差，避免时区不同导致差一天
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

  function setStat(name, value) {
    var el = document.querySelector('[data-stat="' + name + '"]');
    if (el) el.textContent = String(value);
  }

  /* ------------------------------ 数字初始化 ------------------------------- */

  function initNumbers() {
    // 首屏大标题里的天数：进站立即更新
    setText("hero-day", totalDays);

    // 小数字清单
    setStat("days", totalDays);
    setStat("hours", totalDays * 24);
    setStat("meals", totalDays * MEALS_PER_DAY);
  }

  // 天数计数器：滚动到可见时从 0 滚到目标值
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

    // 先把 HTML 里给无 JS 用户看的目标值换成 0，避免出现「跳变」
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

  /* ------------------------------ 滚动淡入 -------------------------------- */

  function initReveal() {
    var items = document.querySelectorAll(".reveal");
    if (!items.length) return;

    if (!("IntersectionObserver" in window) || reduceMotion) {
      Array.prototype.forEach.call(items, function (item) {
        item.classList.add("is-visible");
      });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });

    Array.prototype.forEach.call(items, function (item) {
      observer.observe(item);
    });
  }

  /* ------------------------------ 照片放大层 ------------------------------- */

  function initLightbox() {
    var lightbox = document.getElementById("lightbox");
    if (!lightbox) return;

    var imageEl = document.getElementById("lb-img");
    var captionEl = document.getElementById("lb-caption");
    var closeBtn = lightbox.querySelector(".lb-close");
    var prevBtn = lightbox.querySelector(".lb-prev");
    var nextBtn = lightbox.querySelector(".lb-next");
    var triggers = Array.prototype.slice.call(document.querySelectorAll(".gallery-item"));
    if (!imageEl || !triggers.length) return;

    var current = -1;
    var lastFocus = null;
    var hideTimer = null;

    function render(index) {
      current = (index + triggers.length) % triggers.length;
      var source = triggers[current].querySelector("img");
      if (!source) return;
      imageEl.src = source.currentSrc || source.src;
      imageEl.alt = source.alt || "";
      if (captionEl) captionEl.textContent = source.alt || "";
    }

    function open(index) {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      lastFocus = document.activeElement;
      render(index);
      lightbox.hidden = false;
      document.body.classList.add("no-scroll");
      window.requestAnimationFrame(function () {
        lightbox.classList.add("is-open");
      });
      if (closeBtn) closeBtn.focus();
    }

    function close() {
      if (lightbox.hidden) return;
      lightbox.classList.remove("is-open");
      document.body.classList.remove("no-scroll");
      hideTimer = setTimeout(function () {
        lightbox.hidden = true;
        hideTimer = null;
      }, 220);
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    }

    triggers.forEach(function (trigger, index) {
      trigger.addEventListener("click", function () {
        open(index);
      });
    });

    if (closeBtn) closeBtn.addEventListener("click", close);
    if (prevBtn) prevBtn.addEventListener("click", function () { render(current - 1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { render(current + 1); });

    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) close();
    });

    document.addEventListener("keydown", function (event) {
      if (lightbox.hidden) return;
      if (event.key === "Escape") {
        close();
      } else if (event.key === "ArrowLeft") {
        render(current - 1);
      } else if (event.key === "ArrowRight") {
        render(current + 1);
      }
    });
  }

  /* -------------------------------- 彩蛋 ---------------------------------- */

  function initEasterEgg() {
    var title = document.getElementById("hero-title");
    var egg = document.getElementById("egg");
    if (!title || !egg) return;

    var clicks = 0;
    var resetTimer = null;

    function show() {
      egg.classList.add("is-open");
      egg.setAttribute("aria-hidden", "false");
    }

    function hide() {
      egg.classList.remove("is-open");
      egg.setAttribute("aria-hidden", "true");
    }

    title.addEventListener("click", function () {
      clicks += 1;
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(function () {
        clicks = 0;
        resetTimer = null;
      }, 1600);

      if (clicks >= 5) {
        clicks = 0;
        if (resetTimer) {
          clearTimeout(resetTimer);
          resetTimer = null;
        }
        show();
      }
    });

    var closeBtn = egg.querySelector(".egg-close");
    if (closeBtn) closeBtn.addEventListener("click", hide);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") hide();
    });
  }

  /* ------------------------- 图片缺失时的占位回退 -------------------------- */

  function initImageFallback() {
    var wrappers = document.querySelectorAll(".media");
    Array.prototype.forEach.call(wrappers, function (wrapper) {
      var img = wrapper.querySelector("img");
      if (!img) return;

      function markMissing() {
        wrapper.classList.add("is-missing");
      }

      img.addEventListener("error", markMissing);
      if (img.complete && img.naturalWidth === 0) markMissing();
    });
  }

  /* -------------------------------- 启动 ---------------------------------- */

  initNumbers();
  initCounter();
  initReveal();
  initLightbox();
  initEasterEgg();
  initImageFallback();
})();
