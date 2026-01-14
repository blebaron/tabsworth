![Tabsworth](docs/tabsworth.png)

# Tabsworth

*Very good, sir. I've tidied up your inactive tabs.*

Tabsworth is your distinguished browser tab butler. While you're off exploring the internet, opening tab after tab with reckless abandon, Tabsworth quietly keeps watch. Tabs that have been neglected too long? Tidied away. No judgment, no fuss—just a cleaner browser when you need it.

Perfect for the chronically tab-afflicted.

## Browser Compatibility

- ✅ **Microsoft Edge**
- ✅ **Google Chrome**
- ✅ **Chromium-based browsers** (Brave, Opera, Vivaldi, Arc, etc.)
- ❌ **Safari** (requires different extension format)

## Features

- **Configurable timeout** - Set how long a tab can be inactive before it's closed (default: 24 hours)
- **Easy toggle** - Turn the feature on/off with a single click
- **Smart protection** - The following tabs are never closed:
  - Pinned tabs
  - Tabs playing audio/video
  - The currently active tab
- **Persistent settings** - Your preferences and tab activity data are saved across browser restarts

## Installation

### Edge
1. Open Edge and navigate to `edge://extensions/`
2. Enable **Developer mode** (toggle in the bottom-left corner)
3. Click **Load unpacked**
4. Select this project folder

### Chrome / Chromium-based browsers
1. Navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in the top-right corner)
3. Click **Load unpacked**
4. Select this project folder

## Usage

1. Click the extension icon in your toolbar
2. Toggle the switch to enable/disable auto-closing
3. Enter the number of hours a tab can be inactive (1-168 hours / 1 week max)

## Debug Panel

The extension includes a built-in debug panel to help monitor its behavior:

- **Tabs Tracked** - Number of tabs currently being monitored
- **At Risk** - Tabs that have exceeded 50% of the timeout threshold
- **Next Check** - When the next automatic check will run
- **Open Tabs** - List of all tabs with their:
  - Last active time
  - Inactive duration
  - Protection status (🛡️ pinned/active/audible)
  - Risk indicators (⏳ at risk, ⚠️ closing soon)
- **Recent Logs** - Activity log for troubleshooting
- **Force Check** - Manually trigger an immediate inactive tab check

## Project Structure

```
tabs/
├── manifest.json      # Extension configuration (Manifest V3)
├── background.js      # Service worker that tracks and closes inactive tabs
├── popup.html         # Extension popup UI with debug panel
├── popup.js           # Popup interaction logic
└── icons/             # Extension icons
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## How It Works

The extension uses a background service worker that:

1. Persists tab activity timestamps to storage (survives service worker restarts)
2. Tracks when each tab was last active (focused or navigated)
3. Runs a check every minute via Chrome Alarms API
4. Closes tabs that have been inactive longer than the configured timeout
5. Skips protected tabs (pinned, playing audio, or currently active)

## Permissions

- `tabs` - Required to monitor and close tabs
- `storage` - Required to save settings and tab activity data
- `alarms` - Required for periodic inactive tab checks

## License

MIT
