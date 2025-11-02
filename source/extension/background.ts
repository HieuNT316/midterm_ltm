import type { Server } from '~types';

interface StorageData {
  isConnected: boolean;
  currentServer: Server | null;
}

interface TrafficStats {
  upload: number;
  download: number;
}

let trafficStats: TrafficStats = { upload: 0, download: 0 };
let isTrackingEnabled = false;

chrome.runtime.onInstalled.addListener(() => {
  console.log('MistVPN Extension Installed');

  chrome.storage.local.set({
    isConnected: false,
    currentServer: null,
    trafficStats: { upload: 0, download: 0 },
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CONNECT_PROXY') {
    handleConnect(message.server)
      .then(() => sendResponse({ success: true }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === 'DISCONNECT_PROXY') {
    handleDisconnect()
      .then(() => sendResponse({ success: true }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === 'GET_CONNECTION_STATE') {
    getConnectionState()
      .then((state) => sendResponse({ success: true, state }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

async function handleConnect(server: Server): Promise<void> {
  const config = {
    mode: 'fixed_servers',
    rules: {
      singleProxy: {
        scheme: 'socks5',
        host: server.host,
        port: server.port,
      },
    },
  };

  return new Promise((resolve, reject) => {
    chrome.proxy.settings.set(
      {
        value: config,
        scope: 'regular',
      },
      () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          trafficStats = { upload: 0, download: 0 };
          isTrackingEnabled = true;

          chrome.storage.local.set({
            isConnected: true,
            currentServer: server,
            trafficStats: { upload: 0, download: 0 },
          });
          resolve();
        }
      }
    );
  });
}

async function handleDisconnect(): Promise<void> {
  const config = {
    mode: 'direct',
  };

  return new Promise((resolve, reject) => {
    chrome.proxy.settings.set(
      {
        value: config,
        scope: 'regular',
      },
      () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          isTrackingEnabled = false;

          chrome.storage.local.set({
            isConnected: false,
            currentServer: null,
          });
          resolve();
        }
      }
    );
  });
}

async function getConnectionState(): Promise<StorageData> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['isConnected', 'currentServer'], (data) => {
      resolve({
        isConnected: data.isConnected || false,
        currentServer: data.currentServer || null,
      });
    });
  });
}

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (isTrackingEnabled && details.requestBody) {
      let uploadSize = 0;

      if (details.requestBody.raw) {
        uploadSize = details.requestBody.raw.reduce((sum, part) => {
          return sum + (part.bytes?.byteLength || 0);
        }, 0);
      } else if (details.requestBody.formData) {
        const formDataStr = JSON.stringify(details.requestBody.formData);
        uploadSize = new Blob([formDataStr]).size;
      }

      trafficStats.upload += uploadSize;
    }
  },
  { urls: ['<all_urls>'] },
  ['requestBody']
);

chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (isTrackingEnabled) {
      const contentLength = details.responseHeaders?.find(
        (h) => h.name.toLowerCase() === 'content-length'
      );

      if (contentLength && contentLength.value) {
        const downloadSize = parseInt(contentLength.value, 10);
        trafficStats.download += downloadSize;
      } else {
        trafficStats.download += 1024;
      }
    }
  },
  { urls: ['<all_urls>'] },
  ['responseHeaders']
);

setInterval(() => {
  if (isTrackingEnabled) {
    chrome.storage.local.set({ trafficStats });
  }
}, 1000);

chrome.alarms.create('keepAlive', { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'keepAlive') {
    console.log('MistVPN Background Worker Active');
  }
});

export {};
