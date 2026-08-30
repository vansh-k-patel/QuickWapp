// ============================================================
// QuickWapp Content Script
// ------------------------------------------------------------
// This file is injected into web.whatsapp.com by Chrome.
// It builds a floating button + panel with 3 tabs:
//   1. Quick Replies   -> save & insert message templates
//   2. Reminders       -> set follow-up reminders per contact
//   3. Notes           -> private notes per contact
//
// All data is stored locally on this computer using
// chrome.storage.local — nothing is sent to any server.
// ============================================================

(function () {
  "use strict";

  // ---------------------------------------------------------
  // STORAGE HELPERS
  // Wrap chrome.storage.local in Promises so we can use
  // async/await instead of callbacks (easier to read).
  // ---------------------------------------------------------
  function storageGet(keys) {
    return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
  }
  function storageSet(obj) {
    return new Promise((resolve) => chrome.storage.local.set(obj, resolve));
  }

  // ---------------------------------------------------------
  // DEFAULT DATA
  // Shown the first time someone installs the extension, so
  // the panel is never empty. These examples are written for
  // a travel agent — QuickWapp's first real test customer.
  // ---------------------------------------------------------
  const DEFAULT_TEMPLATES = [
    {
      id: "t1",
      title: "Price Enquiry",
      text: "Hi {{name}}, thank you for your interest! Could you share your travel dates and number of travellers so I can send you the best price?"
    },
    {
      id: "t2",
      title: "Booking Confirmed",
      text: "Hi {{name}}, your booking is confirmed for {{date}}. We will share the full itinerary shortly. Thank you!"
    },
    {
      id: "t3",
      title: "Payment Reminder",
      text: "Hi {{name}}, just a quick reminder that your advance payment is pending. Please let us know if you need any help completing it."
    }
  ];

  // ---------------------------------------------------------
  // WHATSAPP DOM SELECTORS
  // WhatsApp Web changes its code occasionally. Every selector
  // QuickWapp depends on lives HERE, in one place, so fixing a
  // broken selector later only means editing this one list.
  // ---------------------------------------------------------
  const SELECTORS = {
    messageBox: [
      'div[contenteditable="true"][data-tab="10"]',
      'footer div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"][aria-label="Type a message"]',
      'footer div[contenteditable="true"]'
    ],
    chatHeader: ["header"],
    headerTitle: ['span[dir="auto"][title]', "span[dir='auto']"]
  };

  function findFirst(selectors, root) {
    root = root || document;
    for (let i = 0; i < selectors.length; i++) {
      const el = root.querySelector(selectors[i]);
      if (el) return el;
    }
    return null;
  }

  function getMessageBox() {
    return findFirst(SELECTORS.messageBox);
  }

  function getActiveContactName() {
    const selectors = [
      'header span[title]',
      'header h1 span',
      'header div[role="button"] span[dir="auto"]',
      'header span[dir="auto"]',
      '[data-testid="conversation-info-header"] span[title]'
    ];

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent.trim()) {
        return el.textContent.trim();
      }
    }

    return null;
  }

  // Inserts text into WhatsApp's message box at the cursor position.
  // execCommand('insertText') is used (instead of setting .innerText)
  // because WhatsApp Web is built in React and only reacts properly
  // to text inserted this way.
  function insertTextIntoChatBox(text) {
    const box = getMessageBox();
    if (!box) {
      showToast("Open a chat and click the message box first");
      return false;
    }
    box.focus();
    document.execCommand("insertText", false, text);
    showToast("Template inserted");
    return true;
  }

  function fillVariables(text, contactName) {
    const today = new Date();
    const dateStr = today.toLocaleDateString("en-IN");
    return text
      .replace(/{{\s*name\s*}}/gi, contactName || "there")
      .replace(/{{\s*date\s*}}/gi, dateStr);
  }

  // ---------------------------------------------------------
  // TOAST (small temporary message at bottom of screen)
  // ---------------------------------------------------------
  function showToast(msg) {
    let toast = document.getElementById("qw-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "qw-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("qw-toast-show");
    clearTimeout(window.__qwToastTimer);
    window.__qwToastTimer = setTimeout(() => {
      toast.classList.remove("qw-toast-show");
    }, 2000);
  }

  // ---------------------------------------------------------
  // STATE
  // ---------------------------------------------------------
  let currentTab = "templates"; // 'templates' | 'reminders' | 'notes'
  let activeContactName = null;
  let panelOpen = false;

  // ---------------------------------------------------------
  // BUILD: Launcher button + Panel skeleton
  // ---------------------------------------------------------
  function buildUI() {
    const root = document.createElement("div");
    root.id = "quickwapp-root";
    root.innerHTML = `
      <button id="qw-launcher" title="Open QuickWapp">
        <span>Q</span>
      </button>

      <div id="qw-panel" class="qw-hidden">
        <div class="qw-panel-header">
          <span class="qw-logo">QuickWapp</span>
          <button id="qw-close">&times;</button>
        </div>

        <div class="qw-tabs">
          <button class="qw-tab-btn qw-active" data-tab="templates">Replies</button>
          <button class="qw-tab-btn" data-tab="reminders">Reminders</button>
          <button class="qw-tab-btn" data-tab="notes">Notes</button>
        </div>

        <div id="qw-tab-content" class="qw-tab-content"></div>
      </div>
    `;
    document.body.appendChild(root);

    // Launcher toggles panel open/closed
    document.getElementById("qw-launcher").addEventListener("click", () => {
      panelOpen = !panelOpen;
      document.getElementById("qw-panel").classList.toggle("qw-hidden", !panelOpen);
      if (panelOpen) renderCurrentTab();
    });

    document.getElementById("qw-close").addEventListener("click", () => {
      panelOpen = false;
      document.getElementById("qw-panel").classList.add("qw-hidden");
    });

    // Tab switching
    document.querySelectorAll(".qw-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".qw-tab-btn").forEach((b) => b.classList.remove("qw-active"));
        btn.classList.add("qw-active");
        currentTab = btn.dataset.tab;
        renderCurrentTab();
      });
    });
  }

  function renderCurrentTab() {
    if (currentTab === "templates") renderTemplatesTab();
    if (currentTab === "reminders") renderRemindersTab();
    if (currentTab === "notes") renderNotesTab();
  }

  // ===========================================================
  // TAB 1 — QUICK REPLY TEMPLATES
  // ===========================================================
  async function renderTemplatesTab(filter) {
    filter = (filter || "").toLowerCase();
    const data = await storageGet(["templates"]);
    const templates = data.templates || [];
    const filtered = templates.filter(
      (t) =>
        t.title.toLowerCase().includes(filter) ||
        t.text.toLowerCase().includes(filter)
    );

    const container = document.getElementById("qw-tab-content");
    container.innerHTML = `
      <input id="qw-search" class="qw-input" placeholder="Search templates..." value="${escapeHtml(filter)}" />

      <div id="qw-template-list" class="qw-list">
        ${filtered
          .map(
            (t) => `
          <div class="qw-card" data-id="${t.id}">
            <div class="qw-card-top">
              <span class="qw-card-title">${escapeHtml(t.title)}</span>
              <button class="qw-card-delete" data-id="${t.id}" title="Delete">&times;</button>
            </div>
            <div class="qw-card-text">${escapeHtml(t.text)}</div>
            <button class="qw-btn-use" data-id="${t.id}">Use this reply</button>
          </div>
        `
          )
          .join("")}
        ${filtered.length === 0 ? '<p class="qw-empty">No templates found.</p>' : ""}
      </div>

      <button id="qw-add-template-btn" class="qw-btn-primary">+ Add New Template</button>

      <div id="qw-add-form" class="qw-hidden">
        <input id="qw-new-title" class="qw-input" placeholder="Template name (e.g. Price List)" />
        <textarea id="qw-new-text" class="qw-textarea" placeholder="Message text. Use {{name}} and {{date}} as placeholders."></textarea>
        <div class="qw-form-actions">
          <button id="qw-save-template" class="qw-btn-primary">Save</button>
          <button id="qw-cancel-template" class="qw-btn-secondary">Cancel</button>
        </div>
      </div>
    `;

    // Search
    document.getElementById("qw-search").addEventListener("input", (e) => {
      renderTemplatesTab(e.target.value);
    });

    // Use template -> insert into chat box
    container.querySelectorAll(".qw-btn-use").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = templates.find((x) => x.id === btn.dataset.id);
        if (t) insertTextIntoChatBox(fillVariables(t.text, activeContactName));
      });
    });

    // Delete template
    container.querySelectorAll(".qw-card-delete").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const updated = templates.filter((x) => x.id !== btn.dataset.id);
        await storageSet({ templates: updated });
        renderTemplatesTab(filter);
      });
    });

    // Show add-template form
    document.getElementById("qw-add-template-btn").addEventListener("click", () => {
      document.getElementById("qw-add-form").classList.remove("qw-hidden");
    });
    document.getElementById("qw-cancel-template").addEventListener("click", () => {
      document.getElementById("qw-add-form").classList.add("qw-hidden");
    });

    // Save new template
    document.getElementById("qw-save-template").addEventListener("click", async () => {
      const title = document.getElementById("qw-new-title").value.trim();
      const text = document.getElementById("qw-new-text").value.trim();
      if (!title || !text) {
        showToast("Please fill in both fields");
        return;
      }
      const newTemplate = { id: "t" + Date.now(), title, text };
      const updated = [...templates, newTemplate];
      await storageSet({ templates: updated });
      renderTemplatesTab();
    });
  }

  // ===========================================================
  // TAB 2 — FOLLOW-UP REMINDERS
  // ===========================================================
  async function renderRemindersTab() {
    const data = await storageGet(["reminders"]);
    const reminders = (data.reminders || []).filter((r) => !r.fired);
    reminders.sort((a, b) => a.time - b.time);

    const container = document.getElementById("qw-tab-content");
    container.innerHTML = `
      <div class="qw-current-contact">
        Setting reminder for:
        <strong>${activeContactName ? escapeHtml(activeContactName) : "No chat open"}</strong>
      </div>

      <textarea id="qw-reminder-note" class="qw-textarea" placeholder="What to follow up about (optional)"></textarea>

      <div class="qw-quick-buttons">
        <button class="qw-pill" data-offset="3600000">1 Hour</button>
        <button class="qw-pill" data-offset="10800000">3 Hours</button>
        <button class="qw-pill" data-offset="tomorrow">Tomorrow 10AM</button>
      </div>

      <div class="qw-custom-time">
        <input type="datetime-local" id="qw-custom-datetime" class="qw-input" />
        <button id="qw-set-custom" class="qw-btn-primary">Set Custom Reminder</button>
      </div>

      <h4 class="qw-section-title">Upcoming Reminders</h4>
      <div class="qw-list">
        ${reminders
          .map(
            (r) => `
          <div class="qw-card">
            <div class="qw-card-top">
              <span class="qw-card-title">${escapeHtml(r.contact)}</span>
              <button class="qw-card-delete" data-id="${r.id}" title="Cancel">&times;</button>
            </div>
            <div class="qw-card-text">${escapeHtml(r.text || "Follow up")}</div>
            <div class="qw-card-time">${new Date(r.time).toLocaleString("en-IN")}</div>
          </div>
        `
          )
          .join("")}
        ${reminders.length === 0 ? '<p class="qw-empty">No reminders set yet.</p>' : ""}
      </div>
    `;

    container.querySelectorAll(".qw-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const offset = btn.dataset.offset;
        let when;
        if (offset === "tomorrow") {
          const d = new Date();
          d.setDate(d.getDate() + 1);
          d.setHours(10, 0, 0, 0);
          when = d.getTime();
        } else {
          when = Date.now() + parseInt(offset, 10);
        }
        createReminder(when);
      });
    });

    document.getElementById("qw-set-custom").addEventListener("click", () => {
      const val = document.getElementById("qw-custom-datetime").value;
      if (!val) {
        showToast("Pick a date and time first");
        return;
      }
      createReminder(new Date(val).getTime());
    });

    container.querySelectorAll(".qw-card-delete").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const updated = (await storageGet(["reminders"])).reminders.filter(
          (r) => r.id !== btn.dataset.id
        );
        await storageSet({ reminders: updated });
        chrome.runtime.sendMessage({ type: "CANCEL_REMINDER", id: btn.dataset.id });
        renderRemindersTab();
      });
    });
  }

  async function createReminder(whenMs) {
    if (!activeContactName) {
      showToast("Open a chat first to set a reminder");
      return;
    }
    const noteText = document.getElementById("qw-reminder-note")
      ? document.getElementById("qw-reminder-note").value.trim()
      : "";

    const reminder = {
      id: "r" + Date.now(),
      contact: activeContactName,
      text: noteText || "Follow up with " + activeContactName,
      time: whenMs,
      fired: false
    };

    const data = await storageGet(["reminders"]);
    const reminders = data.reminders || [];
    reminders.push(reminder);
    await storageSet({ reminders });

    // Ask background.js to schedule the actual alarm
    chrome.runtime.sendMessage({ type: "SET_REMINDER", reminder });

    showToast("Reminder set for " + new Date(whenMs).toLocaleString("en-IN"));
    renderRemindersTab();
  }

  // ===========================================================
  // TAB 3 — CONTACT NOTES
  // ===========================================================
  async function renderNotesTab() {
    const data = await storageGet(["notesByContact"]);
    const notesByContact = data.notesByContact || {};

    const container = document.getElementById("qw-tab-content");

    if (!activeContactName) {
      container.innerHTML = `<p class="qw-empty">Open a WhatsApp chat to add notes for that contact.</p>`;
      return;
    }

    const existingNote = notesByContact[activeContactName] || "";

    container.innerHTML = `
      <div class="qw-current-contact">
        Notes for: <strong>${escapeHtml(activeContactName)}</strong>
      </div>
      <textarea id="qw-notes-textarea" class="qw-textarea qw-notes-textarea" placeholder="Type anything about this customer — what they want, what they owe, preferences, etc.">${escapeHtml(existingNote)}</textarea>
      <div id="qw-notes-saved" class="qw-saved-indicator"></div>
    `;

    const textarea = document.getElementById("qw-notes-textarea");
    let saveTimer = null;
    textarea.addEventListener("input", () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        const data2 = await storageGet(["notesByContact"]);
        const updated = data2.notesByContact || {};
        updated[activeContactName] = textarea.value;
        await storageSet({ notesByContact: updated });
        const indicator = document.getElementById("qw-notes-saved");
        if (indicator) {
          indicator.textContent = "Saved";
          setTimeout(() => {
            if (indicator) indicator.textContent = "";
          }, 1200);
        }
      }, 500); // debounce: save 0.5s after typing stops
    });
  }

  // ---------------------------------------------------------
  // UTILITY: basic HTML escaping so user text never breaks the UI
  // ---------------------------------------------------------
  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str || "";
    return div.innerHTML;
  }

  // ---------------------------------------------------------
  // INIT
  // ---------------------------------------------------------
  async function init() {
    const data = await storageGet(["templates"]);
    if (!data.templates) {
      await storageSet({ templates: DEFAULT_TEMPLATES });
    }

    buildUI();

    // Poll for active chat changes every 1.5s.
    // WhatsApp Web is a single-page app, so the URL doesn't
    // change when you open a different chat — polling the
    // header is the simplest reliable way to detect this.
    setInterval(() => {
      const name = getActiveContactName();
      if (name !== activeContactName) {
        activeContactName = name;
        if (panelOpen && (currentTab === "reminders" || currentTab === "notes")) {
          renderCurrentTab();
        }
      }
    }, 1500);
  }

  // WhatsApp Web takes a few seconds to load. Wait until the
  // main app container exists before injecting our UI.
  function waitForWhatsAppLoad() {
    const check = setInterval(() => {
      if (document.querySelector("#app") || document.querySelector('div[role="textbox"]')) {
        clearInterval(check);
        init();
      }
    }, 1000);
  }

  waitForWhatsAppLoad();
})();
