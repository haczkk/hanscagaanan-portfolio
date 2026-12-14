/**
 * Windows 11 Style BSIT Portfolio Script
 * ============================================================================
 * Vanilla JS (ES6+) — Theme switcher, live PHT taskbar clock, Spotify-style
 * music player, animated window manager, titlebar dragging, Start Menu search,
 * project filtering & modal, clipboard email copy, and form validation.
 *
 * TABLE OF CONTENTS
 *   0. Configuration & shared state
 *   1. Theme switcher
 *   2. Taskbar clock
 *   3. Music player
 *   4. Window manager (open / minimize / close / focus / taskbar sync)
 *   5. Window dragging & responsive reset
 *   6. Start menu & app search
 *   7. Project filters
 *   8. Project details modal
 *   9. Copy email & contact form validation
 *  10. Helpers (toast)
 * ============================================================================
 */

"use strict";

/* ==========================================================================
   0. CONFIGURATION & SHARED STATE
   ========================================================================== */

/** Viewport width (px) at or below which windows stack instead of floating. */
const MOBILE_BREAKPOINT = 1024;

/** Animation / timer durations (ms) — keep in sync with style.css section 8. */
const TIMING = {
  windowOpen: 230,
  windowMinimize: 180,
  windowClose: 160,
  modalClose: 160,
  toast: 3000,
  clockTick: 1000,
};

/** localStorage key used to remember the chosen theme. */
const THEME_STORAGE_KEY = "win11-theme";

/** Time zone shown in the taskbar clock. */
const CLOCK_TIME_ZONE = "Asia/Manila";

/** Vertical space (px) reserved for the taskbar when dragging windows. */
const DRAG_BOTTOM_MARGIN = 92;

/** Public contact address used by the contact form. */
const CONTACT_EMAIL = "cagaanan.hans@gmail.com";

/** IDs of every application window, in Start Menu "Open All" order. */
const WINDOW_IDS = [
  "window-profile",
  "window-skills",
  "window-projects",
  "window-achievements",
  "window-contact",
];

/** Playlist for the desktop music widget. */
const MUSIC_PLAYLIST = [
  {
    title: "Ivy",
    artist: "Frank Ocean — Blonde",
    cover: "assets/cover-1.jpg",
    audio: "assets/audio/track-1.mp3",
  },
  {
    title: "Nights",
    artist: "Frank Ocean — Blonde",
    cover: "assets/cover-2.jpg",
    audio: "assets/audio/track-2.mp3",
  },
  {
    title: "Pink + White",
    artist: "Frank Ocean — Blonde",
    cover: "assets/cover-3.jpg",
    audio: "assets/audio/track-3.mp3",
  },
];

/** Default music volume (0 – 1). */
const MUSIC_VOLUME = 0.4;

/** Contact form validation rules. */
const FORM_RULES = {
  minNameLength: 2,
  minMessageLength: 10,
  emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
};

/** Highest z-index handed out so far; the focused window always gets +1. */
let topZIndex = 40;

/**
 * Initializes every feature once the DOM is ready.
 */
document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  initClocks();
  initMusicPlayer();
  initWindowManager();
  initSkipLink();
  initWindowDragging();
  initResponsiveWindowReset();
  initStartMenu();
  initProjectFilters();
  initProjectModal();
  initCopyEmail();
  initContactForm();

  const yearEl = document.getElementById("copyright-year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
});

/**
 * @returns {boolean} True when the user prefers reduced motion.
 */
const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * @returns {boolean} True when the stacked (tablet / mobile) layout is active.
 */
const isMobileLayout = () => window.innerWidth <= MOBILE_BREAKPOINT;

/**
 * Restarts a CSS animation by forcing a reflow between class changes.
 * @param {HTMLElement} el
 */
function forceReflow(el) {
  void el.offsetWidth;
}

/* ==========================================================================
   1. DARK / LIGHT THEME SWITCHER (with localStorage persistence)
   ========================================================================== */

/**
 * Wires up the tray and Start Menu theme buttons and restores the saved theme.
 */
function initThemeToggle() {
  const htmlEl = document.documentElement;

  // Storage can be unavailable (private mode, blocked cookies) — fail quietly.
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved) htmlEl.setAttribute("data-theme", saved);
  } catch {
    /* Ignore: the default theme from the HTML is used. */
  }

  function toggleTheme() {
    const next =
      htmlEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
    htmlEl.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* Ignore: the theme still switches for this visit. */
    }
    showToast(`${next === "dark" ? "Dark" : "Light"} mode enabled`);
  }

  const trayToggle = document.getElementById("theme-toggle");
  const startToggle = document.getElementById("start-theme-btn");
  if (trayToggle) trayToggle.addEventListener("click", toggleTheme);
  if (startToggle) startToggle.addEventListener("click", toggleTheme);
}

/* ==========================================================================
   2. LIVE SYSTEM TRAY CLOCK & DATE (Philippine Standard Time)
   ========================================================================== */

/**
 * Starts the taskbar clock and refreshes it every second.
 */
function initClocks() {
  const trayTime = document.getElementById("tray-time");
  const trayDate = document.getElementById("tray-date");
  if (!trayTime || !trayDate) return;

  function updateClocks() {
    const now = new Date();
    const phDate = new Date(
      now.toLocaleString("en-US", { timeZone: CLOCK_TIME_ZONE }),
    );

    trayTime.textContent = phDate.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    trayDate.textContent = phDate.toLocaleDateString("en-US");
  }

  updateClocks();
  setInterval(updateClocks, TIMING.clockTick);
}

/* ==========================================================================
   3. SPOTIFY-STYLE MINI MUSIC PLAYER WIDGET
   ========================================================================== */

/**
 * Sets up playback controls, track switching and cover-art fallback.
 */
function initMusicPlayer() {
  const coverEl = document.getElementById("music-cover");
  const fallbackEl = document.getElementById("music-cover-fallback");
  const titleEl = document.getElementById("music-title");
  const artistEl = document.getElementById("music-artist");
  const playBtn = document.getElementById("music-play");
  const prevBtn = document.getElementById("music-prev");
  const nextBtn = document.getElementById("music-next");
  const eqBars = document.getElementById("eq-bars");

  if (!playBtn) return;

  const audioPlayer = new Audio();
  audioPlayer.volume = MUSIC_VOLUME;

  let currentIndex = 0;
  let isPlaying = false;

  // Show an icon placeholder if the cover image fails to load.
  coverEl.addEventListener("error", () => {
    coverEl.hidden = true;
    fallbackEl.hidden = false;
  });

  /**
   * Loads a track's text, cover and audio; resumes playback if already playing.
   * @param {number} index - Position in MUSIC_PLAYLIST
   */
  function loadTrack(index) {
    const track = MUSIC_PLAYLIST[index];
    titleEl.textContent = track.title;
    artistEl.textContent = track.artist;

    if (track.cover) {
      coverEl.hidden = false;
      fallbackEl.hidden = true;
      coverEl.src = track.cover;
    } else {
      coverEl.hidden = true;
      fallbackEl.hidden = false;
    }

    audioPlayer.pause();
    if (track.audio) {
      audioPlayer.src = track.audio;
      if (isPlaying) audioPlayer.play().catch(() => {});
    } else {
      audioPlayer.removeAttribute("src");
    }
  }

  /**
   * Moves to the next (+1) or previous (-1) track, wrapping around.
   * @param {number} step
   */
  function changeTrack(step) {
    const total = MUSIC_PLAYLIST.length;
    currentIndex = (currentIndex + step + total) % total;
    loadTrack(currentIndex);
  }

  /**
   * Syncs the play button, equalizer bars and accessible label with state.
   */
  function updatePlayUI() {
    playBtn.classList.toggle("is-playing", isPlaying);
    eqBars.classList.toggle("is-playing", isPlaying);
    playBtn.setAttribute(
      "aria-label",
      isPlaying ? "Pause music" : "Play music",
    );
  }

  playBtn.addEventListener("click", () => {
    isPlaying = !isPlaying;
    updatePlayUI();

    if (MUSIC_PLAYLIST[currentIndex].audio) {
      if (isPlaying) {
        audioPlayer.play().catch(() => {});
      } else {
        audioPlayer.pause();
      }
    }
  });

  prevBtn.addEventListener("click", () => changeTrack(-1));
  nextBtn.addEventListener("click", () => changeTrack(1));
  audioPlayer.addEventListener("ended", () => changeTrack(1));

  loadTrack(currentIndex);
  updatePlayUI();
}

/* ==========================================================================
   4. ANIMATED WINDOW MANAGER (desktop opens cleanly with no popups on load)
   ========================================================================== */

/**
 * Opens (or focuses) an application window.
 * On tablet / mobile the window is already visible, so the page scrolls to it.
 * @param {string} windowId - ID of the section window to open or focus
 */
function openAppWindow(windowId) {
  const win = document.getElementById(windowId);
  if (!win) return;

  if (isMobileLayout()) {
    win.scrollIntoView({ behavior: "smooth", block: "start" });
    win.classList.remove("mobile-pulse");
    forceReflow(win);
    win.classList.add("mobile-pulse");
    return;
  }

  clearTimeout(win._animTimer);

  const wasHidden =
    !win.classList.contains("is-open") ||
    win.classList.contains("is-minimized") ||
    win.classList.contains("is-minimizing") ||
    win.classList.contains("is-closing");

  win.classList.remove("is-minimized", "is-minimizing", "is-closing");
  win.classList.add("is-open");

  if (wasHidden && !prefersReducedMotion()) {
    win.classList.remove("is-opening");
    forceReflow(win);
    win.classList.add("is-opening");
    win._animTimer = setTimeout(() => {
      win.classList.remove("is-opening");
    }, TIMING.windowOpen);
  }

  focusWindow(win);
}

/**
 * Minimizes an open window into the taskbar.
 * @param {HTMLElement} win
 */
function minimizeAppWindow(win) {
  clearTimeout(win._animTimer);
  win.classList.remove("is-opening", "is-closing", "is-focused");

  if (prefersReducedMotion()) {
    win.classList.add("is-minimized");
    syncTaskbar();
    return;
  }

  win.classList.add("is-minimizing");
  syncTaskbar();

  win._animTimer = setTimeout(() => {
    win.classList.remove("is-minimizing");
    win.classList.add("is-minimized");
    syncTaskbar();
  }, TIMING.windowMinimize);
}

/**
 * Closes an open window with a Fluent fade/scale animation.
 * @param {HTMLElement} win
 */
function closeAppWindow(win) {
  clearTimeout(win._animTimer);
  win.classList.remove("is-opening", "is-minimizing", "is-focused");

  if (prefersReducedMotion()) {
    win.classList.remove("is-open");
    syncTaskbar();
    return;
  }

  win.classList.add("is-closing");

  win._animTimer = setTimeout(() => {
    win.classList.remove("is-open", "is-closing");
    syncTaskbar();
  }, TIMING.windowClose);
}

/**
 * Brings the selected window to the top stacking layer.
 * @param {HTMLElement} win
 */
function focusWindow(win) {
  document
    .querySelectorAll(".win11-window")
    .forEach((w) => w.classList.remove("is-focused"));
  topZIndex += 1;
  win.style.zIndex = topZIndex;
  win.classList.add("is-focused");
  syncTaskbar();
}

/**
 * Updates taskbar open/active indicator pills to match current window states.
 */
function syncTaskbar() {
  document.querySelectorAll(".tb-app").forEach((btn) => {
    const targetWin = document.getElementById(btn.dataset.open);
    if (!targetWin) return;

    const isOpen =
      targetWin.classList.contains("is-open") &&
      !targetWin.classList.contains("is-closing");
    const isFocused =
      targetWin.classList.contains("is-focused") &&
      !targetWin.classList.contains("is-minimized") &&
      !targetWin.classList.contains("is-minimizing");

    btn.classList.toggle("is-open", isOpen);
    btn.classList.toggle("active", isFocused);
  });
}

/**
 * Hooks up every [data-open] trigger, window focus-on-click and close buttons.
 */
function initWindowManager() {
  document.querySelectorAll("[data-open]").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const targetId = trigger.dataset.open;
      const win = document.getElementById(targetId);
      if (!win) return;

      // Clicking the taskbar icon of the focused window minimizes it.
      const isFocusedTaskbarApp =
        trigger.classList.contains("tb-app") &&
        win.classList.contains("is-open") &&
        win.classList.contains("is-focused") &&
        !win.classList.contains("is-minimized") &&
        !win.classList.contains("is-minimizing") &&
        !isMobileLayout();

      if (isFocusedTaskbarApp) {
        minimizeAppWindow(win);
      } else {
        openAppWindow(targetId);
      }

      document.getElementById("start-menu").hidden = true;
      document
        .getElementById("start-btn")
        .setAttribute("aria-expanded", "false");
    });
  });

  document.querySelectorAll(".windows-layer .win11-window").forEach((win) => {
    win.addEventListener("mousedown", () => focusWindow(win));

    const minBtn = win.querySelector(".btn-minimize");
    if (minBtn) {
      minBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        minimizeAppWindow(win);
      });
    }

    const closeBtn = win.querySelector(".btn-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        closeAppWindow(win);
      });
    }
  });

  syncTaskbar();
}

/**
 * "Skip to main content": brings the front-most open window into focus.
 * If every window is closed or minimized, it opens About first.
 */
function initSkipLink() {
  const link = document.querySelector(".skip-link");
  if (!link) return;

  link.addEventListener("click", (e) => {
    e.preventDefault();

    const visible = [
      ...document.querySelectorAll(".windows-layer .win11-window.is-open"),
    ].filter(
      (w) =>
        !w.classList.contains("is-minimized") &&
        !w.classList.contains("is-closing"),
    );
    visible.sort(
      (a, b) => (Number(b.style.zIndex) || 0) - (Number(a.style.zIndex) || 0),
    );

    const target = visible[0] || document.getElementById("window-profile");
    if (!target) return;

    openAppWindow(target.id);
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
}

/* ==========================================================================
   5. SMOOTH DESKTOP TITLEBAR DRAGGING (bounded inside the desktop stage)
   ========================================================================== */

/**
 * Lets desktop users drag each window by its title bar.
 */
function initWindowDragging() {
  document.querySelectorAll(".windows-layer .win11-window").forEach((win) => {
    const titlebar = win.querySelector(".win-titlebar");
    if (!titlebar) return;

    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    titlebar.addEventListener("mousedown", (e) => {
      if (e.target.closest(".win-ctrl")) return;
      if (isMobileLayout()) return;

      isDragging = true;
      focusWindow(win);

      const rect = win.getBoundingClientRect();
      win.style.inset = "auto";
      win.style.margin = "0";
      win.style.left = `${rect.left}px`;
      win.style.top = `${rect.top}px`;

      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
    });

    document.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      const maxX = Math.max(0, window.innerWidth - win.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - DRAG_BOTTOM_MARGIN);

      const nextX = Math.max(0, Math.min(e.clientX - offsetX, maxX));
      const nextY = Math.max(0, Math.min(e.clientY - offsetY, maxY));

      win.style.left = `${nextX}px`;
      win.style.top = `${nextY}px`;
    });

    document.addEventListener("mouseup", () => {
      isDragging = false;
    });
  });
}

/**
 * Clears dragged positions when the browser is resized into the stacked layout.
 */
function initResponsiveWindowReset() {
  window.addEventListener("resize", () => {
    if (!isMobileLayout()) return;

    document.querySelectorAll(".windows-layer .win11-window").forEach((win) => {
      win.style.inset = "";
      win.style.margin = "";
      win.style.left = "";
      win.style.top = "";
    });
  });
}

/* ==========================================================================
   6. START MENU & LIVE APP SEARCH
   ========================================================================== */

/**
 * Sets up the Start Menu toggle, app search filter and "Open All" button.
 */
function initStartMenu() {
  const startBtn = document.getElementById("start-btn");
  const startMenu = document.getElementById("start-menu");
  const searchInput = document.getElementById("start-search-input");
  const startApps = document.querySelectorAll(".start-app");
  const openAllBtn = document.getElementById("open-all-btn");

  /**
   * Shows or hides the Start Menu.
   * @param {boolean|null} forceOpen - true/false to force, null to toggle
   */
  function toggleStart(forceOpen = null) {
    const shouldOpen = forceOpen !== null ? forceOpen : startMenu.hidden;
    startMenu.hidden = !shouldOpen;
    startBtn.setAttribute("aria-expanded", String(shouldOpen));
    if (shouldOpen) {
      searchInput.value = "";
      startApps.forEach((a) => a.classList.remove("is-hidden"));
      searchInput.focus();
    }
  }

  startBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleStart();
  });

  searchInput.addEventListener("input", () => {
    const query = searchInput.value.trim().toLowerCase();
    startApps.forEach((app) => {
      const keywords = (app.dataset.keywords || app.textContent).toLowerCase();
      app.classList.toggle("is-hidden", !keywords.includes(query));
    });
  });

  // Opens every window in a cascade (desktop only), then closes the menu.
  openAllBtn.addEventListener("click", () => {
    WINDOW_IDS.forEach((id, idx) => {
      const win = document.getElementById(id);
      if (win && !isMobileLayout()) {
        win.style.inset = "auto";
        win.style.margin = "0";
        win.style.left = `${130 + idx * 28}px`;
        win.style.top = `${36 + idx * 24}px`;
      }
      openAppWindow(id);
    });
    toggleStart(false);
  });

  // Click outside the menu closes it.
  document.addEventListener("click", (e) => {
    if (
      !startMenu.hidden &&
      !startMenu.contains(e.target) &&
      !startBtn.contains(e.target)
    ) {
      toggleStart(false);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !startMenu.hidden) toggleStart(false);
  });
}

/* ==========================================================================
   7. PROJECTS EXPLORER CATEGORY FILTERING
   ========================================================================== */

/**
 * Filters project cards by the selected category tab.
 */
function initProjectFilters() {
  const tabs = document.querySelectorAll(".filter-tab");
  const items = document.querySelectorAll(".project-item");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");

      const filter = tab.dataset.filter;
      items.forEach((item) => {
        const categories = (item.dataset.category || "").split(" ");
        const show = filter === "all" || categories.includes(filter);
        item.classList.toggle("is-hidden", !show);
      });
    });
  });
}

/* ==========================================================================
   8. PROJECT PROPERTIES MODAL (animated open & close across all devices)
   ========================================================================== */

/**
 * Fills and shows the project modal from a card's data-* attributes.
 */
function initProjectModal() {
  const modal = document.getElementById("project-modal");
  const closeBtn = document.getElementById("modal-close");
  const highlightsList = document.getElementById("modal-highlights");
  const link1 = document.getElementById("modal-link");
  const link2 = document.getElementById("modal-link-2");

  if (!modal) return;

  /** Element that opened the modal, so focus can return to it on close. */
  let lastFocusedEl = null;

  /**
   * Rebuilds the optional highlights bullet list.
   * @param {string} [raw] - Pipe-separated highlight text from data-highlights
   */
  function renderHighlights(raw) {
    highlightsList.innerHTML = "";
    const highlights = raw ? raw.split("|").filter(Boolean) : [];

    highlights.forEach((point) => {
      const li = document.createElement("li");
      li.textContent = point;
      highlightsList.appendChild(li);
    });
    highlightsList.hidden = highlights.length === 0;
  }

  /**
   * Opens the modal populated with the clicked project's details.
   * @param {HTMLElement} btn - The project trigger button
   */
  function openModal(btn) {
    lastFocusedEl = btn;
    clearTimeout(modal._closeTimer);
    modal.classList.remove("is-closing");

    document.getElementById("modal-title").textContent = btn.dataset.title;
    document.getElementById("modal-cat").textContent = btn.dataset.category;
    document.getElementById("modal-role").textContent = btn.dataset.role;
    document.getElementById("modal-tech").textContent = btn.dataset.tech;
    document.getElementById("modal-desc").textContent = btn.dataset.description;

    renderHighlights(btn.dataset.highlights);

    link1.href = btn.dataset.link;
    link1.textContent = btn.dataset.linkLabel || "View Repository";

    if (btn.dataset.link2) {
      link2.href = btn.dataset.link2;
      link2.textContent = btn.dataset.link2Label || "View Live / Repo";
      link2.hidden = false;
    } else {
      link2.hidden = true;
    }

    // Toggle `hidden` to restart the open animation.
    modal.hidden = true;
    forceReflow(modal);
    modal.hidden = false;
    closeBtn.focus();
  }

  /**
   * Closes the modal, with a short fade unless reduced motion is preferred.
   */
  function closeModal() {
    if (modal.hidden || modal.classList.contains("is-closing")) return;

    if (prefersReducedMotion()) {
      modal.hidden = true;
      restoreFocus();
      return;
    }

    modal.classList.add("is-closing");
    modal._closeTimer = setTimeout(() => {
      modal.classList.remove("is-closing");
      modal.hidden = true;
      restoreFocus();
    }, TIMING.modalClose);
  }

  /**
   * Returns keyboard focus to the project card that opened the modal.
   */
  function restoreFocus() {
    if (lastFocusedEl) lastFocusedEl.focus();
  }

  /**
   * Keeps Tab / Shift+Tab cycling inside the open modal (focus trap).
   * @param {KeyboardEvent} e
   */
  function trapFocus(e) {
    if (e.key !== "Tab" || modal.hidden) return;

    const focusable = [closeBtn, link1, link2].filter((el) => !el.hidden);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  document.querySelectorAll(".open-detail-btn").forEach((btn) => {
    btn.addEventListener("click", () => openModal(btn));
  });

  closeBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
  });
  document.addEventListener("keydown", trapFocus);
}

/* ==========================================================================
   9. COPY EMAIL TO CLIPBOARD & CONTACT FORM VALIDATION
   ========================================================================== */

/**
 * Copies the displayed email address to the clipboard and shows a toast.
 */
function initCopyEmail() {
  const copyBtn = document.getElementById("copy-email-btn");
  const emailDisplay = document.getElementById("email-display");
  if (!copyBtn || !emailDisplay) return;

  copyBtn.addEventListener("click", async () => {
    const email = emailDisplay.textContent.trim();
    try {
      await navigator.clipboard.writeText(email);
      showToast("Email copied to clipboard!");
    } catch {
      showToast("Could not copy automatically.");
    }
  });
}

/**
 * Validates the contact form and opens the visitor's email app on success.
 */
function initContactForm() {
  const form = document.getElementById("contact-form");
  if (!form) return;

  const nameIn = document.getElementById("c-name");
  const emailIn = document.getElementById("c-email");
  const msgIn = document.getElementById("c-msg");

  /**
   * Shows (or clears) a field's error text and flags the input for screen readers.
   * @param {HTMLInputElement|HTMLTextAreaElement} input
   * @param {string} errorId - ID of the element that displays the message
   * @param {string} message - Error text, or "" to clear
   */
  function setFieldError(input, errorId, message) {
    document.getElementById(errorId).textContent = message;
    input.setAttribute("aria-invalid", String(message !== ""));
  }

  /**
   * Runs every validation rule.
   * @returns {boolean} True when all fields are valid
   */
  function validateForm() {
    const nameError =
      nameIn.value.trim().length < FORM_RULES.minNameLength
        ? "Please enter your name."
        : "";
    const emailError = !FORM_RULES.emailPattern.test(emailIn.value.trim())
      ? "Please enter a valid email."
      : "";
    const msgError =
      msgIn.value.trim().length < FORM_RULES.minMessageLength
        ? `Please enter at least ${FORM_RULES.minMessageLength} characters.`
        : "";

    setFieldError(nameIn, "err-name", nameError);
    setFieldError(emailIn, "err-email", emailError);
    setFieldError(msgIn, "err-msg", msgError);

    return !nameError && !emailError && !msgError;
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    const senderName = nameIn.value.trim();
    const senderEmail = emailIn.value.trim();
    const messageBody = msgIn.value.trim();

    const subject = encodeURIComponent(`Portfolio Message from ${senderName}`);
    const body = encodeURIComponent(
      `From: ${senderName} (${senderEmail})\n\n${messageBody}`,
    );

    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
    showToast("Opening email app to message Hans...");
    form.reset();
  });
}

/* ==========================================================================
   10. HELPERS
   ========================================================================== */

/**
 * Displays a temporary notification toast above the taskbar.
 * @param {string} msg - Message to display
 */
function showToast(msg) {
  const toast = document.getElementById("win-toast");
  if (!toast) return;

  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toast.classList.remove("show"), TIMING.toast);
}
