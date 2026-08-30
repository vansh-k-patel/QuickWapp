// ============================================================
// QuickWapp Background Service Worker
// ------------------------------------------------------------
// This file runs quietly in the background (no visible window).
// Its only job is:
//   1. Listen for new reminders sent from content.js
//   2. Create a Chrome Alarm that fires at the right time
//   3. When the alarm fires, show a browser notification
//   4. When the notification is clicked, jump back to WhatsApp Web
// ============================================================

// Listen for messages coming from content.js
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "SET_REMINDER") {
    const reminder = message.reminder;
    // chrome.alarms.create schedules a one-time alarm at an exact time
    chrome.alarms.create(reminder.id, { when: reminder.time });
    sendResponse({ success: true });
  }

  if (message.type === "CANCEL_REMINDER") {
    chrome.alarms.clear(message.id);
    sendResponse({ success: true });
  }

  // Returning true keeps the message channel open for async sendResponse
  return true;
});

// This runs automatically whenever a scheduled alarm's time arrives
chrome.alarms.onAlarm.addListener(async (alarm) => {
  const data = await chrome.storage.local.get("reminders");
  const reminders = data.reminders || [];
  const reminder = reminders.find((r) => r.id === alarm.name);

  if (!reminder) return; // reminder may have been deleted by the user

  chrome.notifications.create(reminder.id, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: "QuickWapp Follow-Up: " + reminder.contact,
    message: reminder.text || "Time to follow up on this conversation",
    priority: 2
  });

  // Mark this reminder as fired so it disappears from the upcoming list
  const updated = reminders.map((r) =>
    r.id === reminder.id ? { ...r, fired: true } : r
  );
  chrome.storage.local.set({ reminders: updated });
});

// When the user clicks the notification, bring the WhatsApp Web tab to front
chrome.notifications.onClicked.addListener(async (notificationId) => {
  const tabs = await chrome.tabs.query({ url: "https://web.whatsapp.com/*" });
  if (tabs.length > 0) {
    chrome.tabs.update(tabs[0].id, { active: true });
    chrome.windows.update(tabs[0].windowId, { focused: true });
  }
  chrome.notifications.clear(notificationId);
});
