const DEFAULT_TIMEOUT_HOURS = 24;
const CHECK_INTERVAL_MINUTES = 1;

let logs = [];

function log(message, level = 'info') {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message
  };
  logs.push(entry);
  if (logs.length > 100) logs.shift();
  console[level === 'error' ? 'error' : 'log'](`[TabAutoClose] ${message}`);
}

// Persist tab activity to storage (service worker can die at any time)
async function getTabLastActive() {
  const data = await chrome.storage.local.get(['tabLastActive']);
  return data.tabLastActive || {};
}

async function setTabLastActive(tabLastActive) {
  await chrome.storage.local.set({ tabLastActive });
}

async function updateTabActivity(tabId) {
  const tabLastActive = await getTabLastActive();
  tabLastActive[tabId] = Date.now();
  await setTabLastActive(tabLastActive);
}

async function removeTabActivity(tabId) {
  const tabLastActive = await getTabLastActive();
  delete tabLastActive[tabId];
  await setTabLastActive(tabLastActive);
}

// Ensure alarm is always registered when service worker wakes up
async function ensureAlarm() {
  const alarm = await chrome.alarms.get('checkInactiveTabs');
  if (!alarm) {
    await chrome.alarms.create('checkInactiveTabs', { 
      delayInMinutes: 1,
      periodInMinutes: CHECK_INTERVAL_MINUTES 
    });
    log('Alarm created/restored');
  } else {
    log(`Alarm exists, next fire: ${new Date(alarm.scheduledTime).toLocaleTimeString()}`);
  }
}

// Initialize on install
chrome.runtime.onInstalled.addListener(async () => {
  log('Extension installed/updated');
  try {
    const data = await chrome.storage.local.get(['enabled', 'timeoutMinutes']);
    if (data.enabled === undefined) {
      await chrome.storage.local.set({ 
        enabled: false, 
        timeoutMinutes: DEFAULT_TIMEOUT_HOURS * 60 
      });
      log('Initialized default settings');
    }
    await initializeTabTracking();
  } catch (e) {
    log(`Error in onInstalled: ${e.message}`, 'error');
  }
});

chrome.runtime.onStartup.addListener(async () => {
  log('Browser started');
  try {
    await initializeTabTracking();
  } catch (e) {
    log(`Error in onStartup: ${e.message}`, 'error');
  }
});

async function initializeTabTracking() {
  try {
    const tabs = await chrome.tabs.query({});
    const now = Date.now();
    const tabLastActive = await getTabLastActive();
    
    // Only set time for tabs we're not already tracking
    tabs.forEach(tab => {
      if (!tabLastActive[tab.id]) {
        tabLastActive[tab.id] = now;
      }
    });
    
    // Clean up tabs that no longer exist
    const tabIds = new Set(tabs.map(t => t.id));
    for (const id of Object.keys(tabLastActive)) {
      if (!tabIds.has(parseInt(id))) {
        delete tabLastActive[id];
      }
    }
    
    await setTabLastActive(tabLastActive);
    log(`Tracking ${Object.keys(tabLastActive).length} tabs`);
    
    await ensureAlarm();
  } catch (e) {
    log(`Error initializing tab tracking: ${e.message}`, 'error');
  }
}

// Track tab activation
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  await updateTabActivity(activeInfo.tabId);
  log(`Tab ${activeInfo.tabId} activated`);
});

// Track tab updates
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' || changeInfo.audible !== undefined) {
    await updateTabActivity(tabId);
    log(`Tab ${tabId} updated: ${changeInfo.status || 'audible changed'}`);
  }
});

// Track new tabs
chrome.tabs.onCreated.addListener(async (tab) => {
  await updateTabActivity(tab.id);
  log(`Tab ${tab.id} created`);
});

// Clean up closed tabs
chrome.tabs.onRemoved.addListener(async (tabId) => {
  await removeTabActivity(tabId);
  log(`Tab ${tabId} removed from tracking`);
});

// Check inactive tabs
async function checkInactiveTabs() {
  log('Running inactive tab check...');
  
  // Ensure alarm exists every time we run
  await ensureAlarm();
  
  try {
    const data = await chrome.storage.local.get(['enabled', 'timeoutMinutes']);
    log(`Settings: enabled=${data.enabled}, timeout=${data.timeoutMinutes}min`);
    
    if (!data.enabled) {
      log('Auto-close is disabled, skipping check');
      return;
    }
    
    const timeoutMs = (data.timeoutMinutes || DEFAULT_TIMEOUT_HOURS * 60) * 60 * 1000;
    const now = Date.now();
    
    const tabs = await chrome.tabs.query({});
    const tabLastActive = await getTabLastActive();
    
    log(`Checking ${tabs.length} tabs against timeout of ${Math.round(timeoutMs/60000)}min`);
    
    let closedCount = 0;
    let skippedProtected = 0;
    let notYetExpired = 0;
    
    for (const tab of tabs) {
      const protection = getTabProtection(tab);
      if (protection) {
        skippedProtected++;
        continue;
      }
      
      const lastActive = tabLastActive[tab.id];
      if (!lastActive) {
        log(`Tab ${tab.id} has no lastActive time, setting to now`);
        await updateTabActivity(tab.id);
        continue;
      }
      
      const inactiveMs = now - lastActive;
      
      if (inactiveMs > timeoutMs) {
        try {
          log(`CLOSING tab ${tab.id} (${tab.title?.substring(0, 30)}...) - inactive for ${Math.round(inactiveMs / 60000)}min`);
          await chrome.tabs.remove(tab.id);
          await removeTabActivity(tab.id);
          closedCount++;
        } catch (e) {
          log(`Error closing tab ${tab.id}: ${e.message}`, 'error');
        }
      } else {
        notYetExpired++;
      }
    }
    
    log(`Check complete: closed=${closedCount}, protected=${skippedProtected}, notExpired=${notYetExpired}`);
  } catch (e) {
    log(`Error in checkInactiveTabs: ${e.message}`, 'error');
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  log(`Alarm received: ${alarm.name}`);
  if (alarm.name !== 'checkInactiveTabs') return;
  checkInactiveTabs();
});

function getTabProtection(tab) {
  if (tab.active) return 'active';
  if (tab.pinned) return 'pinned';
  if (tab.audible) return 'audible';
  return null;
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'getStatus') {
    chrome.storage.local.get(['enabled', 'timeoutMinutes']).then(data => {
      sendResponse({
        enabled: data.enabled || false,
        timeoutMinutes: data.timeoutMinutes || DEFAULT_TIMEOUT_HOURS * 60
      });
    });
    return true;
  }
  
  if (message.type === 'setEnabled') {
    log(`Setting enabled to ${message.enabled}`);
    chrome.storage.local.set({ enabled: message.enabled }).then(() => {
      // Ensure alarm is running when enabled
      if (message.enabled) ensureAlarm();
    });
    sendResponse({ success: true });
    return true;
  }
  
  if (message.type === 'setTimeoutMinutes') {
    log(`Setting timeout to ${message.timeoutMinutes} minutes`);
    chrome.storage.local.set({ timeoutMinutes: message.timeoutMinutes });
    sendResponse({ success: true });
    return true;
  }
  
  if (message.type === 'getDebugInfo') {
    (async () => {
      try {
        // Ensure alarm on any interaction
        await ensureAlarm();
        
        const tabs = await chrome.tabs.query({});
        const data = await chrome.storage.local.get(['enabled', 'timeoutMinutes']);
        const tabLastActive = await getTabLastActive();
        const now = Date.now();
        const alarm = await chrome.alarms.get('checkInactiveTabs');
        
        const tabInfo = tabs.map(tab => {
          const lastActive = tabLastActive[tab.id];
          const inactiveMs = lastActive ? now - lastActive : null;
          return {
            id: tab.id,
            title: tab.title?.substring(0, 40) || 'Untitled',
            url: tab.url?.substring(0, 50) || '',
            lastActive: lastActive ? new Date(lastActive).toLocaleTimeString() : 'unknown',
            inactiveMinutes: inactiveMs ? Math.round(inactiveMs / 60000) : null,
            protection: getTabProtection(tab)
          };
        });
        
        sendResponse({
          tabs: tabInfo,
          settings: {
            enabled: data.enabled || false,
            timeoutMinutes: data.timeoutMinutes || DEFAULT_TIMEOUT_HOURS * 60
          },
          logs: logs.slice(-20),
          trackedTabCount: Object.keys(tabLastActive).length,
          nextAlarm: alarm ? new Date(alarm.scheduledTime).toLocaleTimeString() : 'not set'
        });
      } catch (e) {
        log(`Error getting debug info: ${e.message}`, 'error');
        sendResponse({ error: e.message });
      }
    })();
    return true;
  }
  
  if (message.type === 'forceCheck') {
    log('Manual check triggered');
    checkInactiveTabs();
    sendResponse({ success: true });
    return true;
  }
});
