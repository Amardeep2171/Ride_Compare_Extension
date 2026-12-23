// ─── RideCompare India — background.js (Service Worker) ─────────────────────

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PRICE_DATA') {
    // Store price data scraped from platform websites
    chrome.storage.local.set({
      [`price_${message.platform}`]: {
        price: message.price,
        timestamp: Date.now()
      }
    });
    sendResponse({ status: 'saved' });
  }

  if (message.type === 'GET_ALL_PRICES') {
    chrome.storage.local.get(
      ['price_uber', 'price_ola', 'price_rapido'],
      (data) => sendResponse(data)
    );
    return true; // keep channel open for async
  }
});

// When extension icon clicked — inject content scripts into open tabs
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content_uber.js']
    });
  } catch (e) {
    // Tab might not be a ride app page — that's fine
  }
});

console.log('RideCompare India background worker started ✅');
