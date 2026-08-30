# QuickWapp — Working Prototype

This is a real, working Chrome Extension you can install on your own
laptop today and test on your own WhatsApp Web. It is a prototype —
built to prove the idea works, not a finished product.

## What This Prototype Does

It builds exactly the 3 MVP features from our locked plan:

1. **Quick Reply Templates** — save messages, insert them with one click
2. **Follow-Up Reminders** — set a reminder on any chat, get a browser notification when it's due
3. **Contact Notes** — private notes attached to each WhatsApp contact

All data stays on your own computer (chrome.storage.local). Nothing is
sent to any server. Nobody else can see your templates, reminders, or notes.

---

## How To Install It (5 Minutes)

1. Open Chrome and go to: `chrome://extensions`
2. Turn on **Developer mode** (toggle switch, top-right corner)
3. Click **Load unpacked**
4. Select the `quickwapp-extension` folder (the one this README is in)
5. You should see "QuickWapp" appear in your extensions list with a green icon

That's it. It's installed.

---

## How To Test It

1. Go to `https://web.whatsapp.com` and scan the QR code if needed
2. Open any chat (or message yourself)
3. Look at the **bottom-right corner** of the page — you'll see a small
   green circle button with a **Q** on it
4. Click it. A panel opens with 3 tabs: Replies, Reminders, Notes

### Test Quick Replies
- Click inside the WhatsApp message box first (so it knows where to type)
- Open the QuickWapp panel → Replies tab
- Click "Use this reply" on any of the 3 sample templates
- Watch the message appear in the WhatsApp text box automatically
- Try adding your own template with "+ Add New Template"

### Test Reminders
- Open any chat
- Open QuickWapp panel → Reminders tab
- You'll see "Setting reminder for: [contact name]" at the top
- Click "1 Hour" (or set a custom time just 1-2 minutes away for a fast test)
- Wait — a real Chrome notification will pop up when the time arrives
- Click the notification — it brings you back to the WhatsApp Web tab

### Test Notes
- Open any chat
- Open QuickWapp panel → Notes tab
- Type something — it saves automatically half a second after you stop typing
- Switch to a different chat, then come back — your note is still there

---

## Known Limitations (Be Aware Of These)

This is a prototype, not a production-ready product. A few honest limitations:

- **WhatsApp DOM changes:** WhatsApp updates their website code regularly.
  If a feature suddenly stops working, it likely means WhatsApp changed
  something and the selectors in `content.js` (look for the `SELECTORS`
  section near the top) need a small update.

- **Contact name detection:** The extension reads the contact's name from
  the chat header. This is "best effort" — in rare cases (group chats,
  unusual names) it might not detect correctly.

- **Reminders need Chrome running:** The notification only fires if Chrome
  is open (doesn't need to be the active tab, just running) at the time
  the reminder is due.

- **Clicking a notification** brings you back to the WhatsApp Web tab in
  general — it cannot jump to that exact specific chat automatically yet.

- **Not on the Chrome Web Store yet:** This only works because you loaded
  it manually as an "unpacked extension." It's not published or reviewed
  by Google yet — that's a later step, after more testing and polish.

---

## File-by-File Guide (For When You Start Learning to Code)

```
quickwapp-extension/
├── manifest.json     → The extension's ID card. Tells Chrome what
│                        permissions it needs and which files to run.
├── background.js     → Runs quietly in the background. Handles
│                        reminder alarms and notifications.
├── content.js        → The main file. Builds the panel UI and all
│                        3 features. This is where most future
│                        features will be added.
├── content.css       → All the visual styling for the panel.
├── popup.html         → The small window that appears when you click
│                        the extension icon in Chrome's toolbar.
└── icons/             → The Q logo in 3 sizes (16px, 48px, 128px).
```

When you're ready to learn JavaScript and React, `content.js` is the
best file to study — every section is commented to explain what it does
and why.

---

## What's Next (Not In This Prototype Yet)

Per our locked roadmap, these come later, only after the 3 MVP features
are tested with real paying users:

- Pipeline View (Kanban board)
- Chat Labels and Tags
- Daily Follow-Up Digest
- Due Amount Badge (minor feature only)

Do not add these yet. Get this prototype in front of your 2 travel agent
contacts first. Real feedback decides what gets built next — not guessing.

---

## If Something Breaks

1. Go to `chrome://extensions`
2. Find QuickWapp → click the refresh/reload icon
3. Refresh your WhatsApp Web tab
4. If it still doesn't work, open Chrome DevTools (F12) on the WhatsApp
   Web tab, click the "Console" tab, and look for red error messages —
   copy them and bring them back for help fixing it
