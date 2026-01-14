const enableToggle = document.getElementById('enableToggle');
const timeoutInput = document.getElementById('timeoutInput');
const statusEl = document.getElementById('status');
const tabListEl = document.getElementById('tabList');
const logListEl = document.getElementById('logList');
const tabCountEl = document.getElementById('tabCount');
const atRiskCountEl = document.getElementById('atRiskCount');
const nextAlarmEl = document.getElementById('nextAlarm');
const refreshBtn = document.getElementById('refreshBtn');
const forceCheckBtn = document.getElementById('forceCheckBtn');
const debugToggle = document.getElementById('debugToggle');
const debugSection = document.querySelector('.debug-section');

// Load collapsed state (default to collapsed)
const debugCollapsed = localStorage.getItem('debugCollapsed') !== 'false';
if (debugCollapsed) {
  debugSection.classList.add('collapsed');
}

// Toggle debug panel
debugToggle.addEventListener('click', (e) => {
  if (e.target.tagName === 'BUTTON') return; // Don't toggle when clicking buttons
  debugSection.classList.toggle('collapsed');
  localStorage.setItem('debugCollapsed', debugSection.classList.contains('collapsed'));
});

let currentTimeout = 1440;

// Load current settings
chrome.runtime.sendMessage({ type: 'getStatus' }, (response) => {
  if (chrome.runtime.lastError) {
    console.error('Error getting status:', chrome.runtime.lastError);
    statusEl.textContent = 'Error: ' + chrome.runtime.lastError.message;
    return;
  }
  enableToggle.checked = response.enabled;
  const hours = Math.round(response.timeoutMinutes / 60);
  timeoutInput.value = hours;
  currentTimeout = response.timeoutMinutes;
  updateStatus(response.enabled, response.timeoutMinutes);
});

// Load debug info
loadDebugInfo();

// Toggle handler
enableToggle.addEventListener('change', () => {
  const enabled = enableToggle.checked;
  chrome.runtime.sendMessage({ type: 'setEnabled', enabled }, (response) => {
    if (chrome.runtime.lastError) {
      console.error('Error setting enabled:', chrome.runtime.lastError);
      return;
    }
  });
  updateStatus(enabled, parseInt(timeoutInput.value));
  setTimeout(loadDebugInfo, 500);
});

// Timeout input handler with debounce
let debounceTimer;
timeoutInput.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    let hours = parseInt(timeoutInput.value);
    if (isNaN(hours) || hours < 1) hours = 1;
    if (hours > 168) hours = 168; // Max 1 week
    timeoutInput.value = hours;
    const minutes = hours * 60;
    currentTimeout = minutes;
    chrome.runtime.sendMessage({ type: 'setTimeoutMinutes', timeoutMinutes: minutes });
    updateStatus(enableToggle.checked, minutes);
    setTimeout(loadDebugInfo, 500);
  }, 500);
});

// Debug buttons
refreshBtn.addEventListener('click', loadDebugInfo);
forceCheckBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'forceCheck' }, () => {
    setTimeout(loadDebugInfo, 1000);
  });
});

function loadDebugInfo() {
  chrome.runtime.sendMessage({ type: 'getDebugInfo' }, (response) => {
    if (chrome.runtime.lastError) {
      console.error('Error getting debug info:', chrome.runtime.lastError);
      logListEl.innerHTML = `<div class="log-entry error">Error: ${chrome.runtime.lastError.message}</div>`;
      return;
    }
    
    if (response.error) {
      logListEl.innerHTML = `<div class="log-entry error">Error: ${response.error}</div>`;
      return;
    }
    
    currentTimeout = response.settings.timeoutMinutes;
    
    // Update stats
    tabCountEl.textContent = response.trackedTabCount;
    nextAlarmEl.textContent = response.nextAlarm || 'not set';
    const atRiskTabs = response.tabs.filter(t => 
      !t.protection && t.inactiveMinutes !== null && t.inactiveMinutes > currentTimeout * 0.5
    );
    atRiskCountEl.textContent = atRiskTabs.length;
    
    // Update tab list
    if (response.tabs.length === 0) {
      tabListEl.innerHTML = '<div class="tab-item">No tabs found</div>';
    } else {
      tabListEl.innerHTML = response.tabs.map(tab => {
        let statusClass = '';
        let statusText = '';
        
        if (tab.protection) {
          statusClass = 'protected';
          statusText = `🛡️ ${tab.protection}`;
        } else if (tab.inactiveMinutes !== null) {
          const pct = tab.inactiveMinutes / currentTimeout;
          if (pct > 0.9) {
            statusClass = 'closing-soon';
            statusText = `⚠️ closing soon`;
          } else if (pct > 0.5) {
            statusClass = 'at-risk';
            statusText = `⏳ at risk`;
          }
        }
        
        return `
          <div class="tab-item">
            <div class="tab-title">${escapeHtml(tab.title)}</div>
            <div class="tab-meta">
              <span>ID: ${tab.id}</span>
              <span>Last: ${tab.lastActive}</span>
              <span>Inactive: ${tab.inactiveMinutes !== null ? tab.inactiveMinutes + 'min' : '?'}</span>
              ${statusText ? `<span class="${statusClass}">${statusText}</span>` : ''}
            </div>
          </div>
        `;
      }).join('');
    }
    
    // Update logs
    if (response.logs.length === 0) {
      logListEl.innerHTML = '<div class="log-entry">No logs yet</div>';
    } else {
      logListEl.innerHTML = response.logs.map(log => {
        const time = new Date(log.timestamp).toLocaleTimeString();
        return `<div class="log-entry ${log.level}"><span class="time">[${time}]</span> ${escapeHtml(log.message)}</div>`;
      }).join('');
      logListEl.scrollTop = logListEl.scrollHeight;
    }
  });
}

function updateStatus(enabled, minutes) {
  if (enabled) {
    statusEl.className = 'status active';
    statusEl.textContent = `Active: closing tabs after ${formatTime(minutes)}`;
  } else {
    statusEl.className = 'status';
    statusEl.textContent = 'Disabled';
  }
}

function formatTime(minutes) {
  if (minutes < 60) {
    return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (remainingMinutes === 0) {
    return `${hours} hour${hours !== 1 ? 's' : ''}`;
  }
  return `${hours}h ${remainingMinutes}m`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Auto-refresh every 30 seconds when popup is open
setInterval(loadDebugInfo, 30000);
