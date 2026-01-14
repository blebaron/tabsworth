# Copilot Instructions for Tabsworth

## Project Overview

Tabsworth is a browser extension (Manifest V3) that automatically closes inactive tabs after a configurable timeout period. It's designed for tab hoarders who need a quiet butler to tidy up behind them.

## Browser Compatibility

- ✅ Microsoft Edge
- ✅ Google Chrome  
- ✅ Chromium-based browsers (Brave, Opera, Vivaldi, Arc, etc.)
- ❌ Safari (requires different extension format and Xcode wrapper)

## Tech Stack

- **Platform**: Microsoft Edge Extension (Chromium-based)
- **Manifest Version**: 3
- **Languages**: Vanilla JavaScript, HTML, CSS
- **No build tools**: Direct source files, no bundling or transpilation

## Key Architecture Decisions

### Service Worker Persistence
Manifest V3 service workers can be terminated at any time. To handle this:
- Tab activity timestamps are stored in `chrome.storage.local`, not in-memory variables
- The alarm is re-created on every check and interaction via `ensureAlarm()`
- Never rely on in-memory state persisting between events

### Storage Schema
```javascript
{
  enabled: boolean,           // Whether auto-close is active
  timeoutMinutes: number,     // Timeout in minutes (UI shows hours)
  tabLastActive: {            // Map of tab ID to last active timestamp
    [tabId: number]: number   // Unix timestamp in milliseconds
  }
}
```

### Protected Tabs
These tabs are never auto-closed:
- Active tab (currently focused)
- Pinned tabs
- Tabs playing audio (`tab.audible === true`)

## File Structure

- `manifest.json` - Extension configuration and permissions
- `background.js` - Service worker handling tab tracking and auto-close logic
- `popup.html` - Extension popup UI
- `popup.js` - Popup interaction logic
- `icons/` - PNG icons (16, 48, 128px)

## Common Tasks

### Regenerating Icons
Icons are generated via Python script using raw PNG creation. See the icon generation code in the chat history or create new icons ensuring they are valid PNGs at 16x16, 48x48, and 128x128 pixels.

### Testing Changes
1. Make code changes
2. Go to `edge://extensions/` (or `chrome://extensions/` for Chrome)
3. Click the refresh button on the extension card
4. Open popup to verify functionality
5. Check service worker console via "Inspect views: service worker" for logs

### Debug Panel
The popup includes a collapsible debug panel (hidden by default) showing:
- Tracked tabs and their inactive duration
- Protection status for each tab
- Recent activity logs
- Next scheduled alarm time
- "Force Check" button for manual testing

## API Reference

### Key Chrome APIs Used
- `chrome.tabs` - Query, monitor, and close tabs
- `chrome.storage.local` - Persist settings and tab activity
- `chrome.alarms` - Schedule periodic checks (1 minute interval)
- `chrome.runtime.onMessage` - Communication between popup and service worker

### Message Types (popup ↔ background)
- `getStatus` - Get enabled state and timeout setting
- `setEnabled` - Toggle auto-close on/off
- `setTimeoutMinutes` - Update timeout value
- `getDebugInfo` - Get full debug state for debug panel
- `forceCheck` - Trigger immediate inactive tab check

## Gotchas

1. **Async alarm listeners**: `chrome.alarms.onAlarm` listeners cannot be async. Call async functions without await.
2. **UI shows hours, storage uses minutes**: The popup converts between hours (user-friendly) and minutes (internal storage).
3. **Minimum alarm period**: Chrome enforces minimum 1 minute for `periodInMinutes`.
