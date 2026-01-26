const { contextBridge, ipcRenderer } = require("electron");

console.log("🔧 PRELOAD.CJS LOADED");

contextBridge.exposeInMainWorld("erp", {
  login: async (apiKey, apiSecret) => {
    console.log("🔌 IPC: login called");
    const result = await ipcRenderer.invoke("erp:login", { apiKey, apiSecret });
    console.log("🔌 IPC: login returned:", result);
    return result;
  },

  getItemRate: async (params) => {
    console.log("🔌 IPC: getItemRate called with:", params);
    const result = await ipcRenderer.invoke("erp:getItemRate", params);
    console.log("🔌 IPC: getItemRate returned:", JSON.stringify(result, null, 2));
    return result;
  },

  getItemBasicInfo: async (params) => {
    console.log("🔌 IPC: getItemBasicInfo called with:", params);
    const result = await ipcRenderer.invoke("erp:getItemBasicInfo", params);
    console.log("🔌 IPC: getItemBasicInfo returned:", result);
    return result;
  },

  getItemSalesHistory: async (params) => {
    console.log("🔌 IPC: getItemSalesHistory called with:", params);
    const result = await ipcRenderer.invoke("erp:getItemSalesHistory", params);
    console.log("🔌 IPC: getItemSalesHistory returned:", result);
    return result;
  },

  getCustomer: (name) => ipcRenderer.invoke("erp:getCustomer", name),
  getCustomerPriceList: (customer) => ipcRenderer.invoke("erp:getCustomerPriceList", customer),
  getBaseUrl: () => ipcRenderer.invoke("erp:getBaseUrl"),
  getCompany: () => ipcRenderer.invoke("erp:getCompany"),
  setBaseUrl: (url) => ipcRenderer.invoke("erp:setBaseUrl", url),
  openExternal: (url) => ipcRenderer.invoke("erp:openExternal", url),
  openInApp: (url) => ipcRenderer.invoke("erp:openInApp", url),
  openInMain: (url) => ipcRenderer.invoke("erp:openInMain", url),
  openAppHome: () => ipcRenderer.invoke("erp:openAppHome"),
  openErpInView: (url) => ipcRenderer.invoke("erp:openErpInView", url),
  closeErpView: () => ipcRenderer.invoke("erp:closeErpView"),
  setViewBounds: (bounds) => ipcRenderer.invoke("erp:setViewBounds", bounds),
  saveSalesOrder: (order) => ipcRenderer.invoke("erp:saveSalesOrder", order),
  syncDatabase: () => ipcRenderer.invoke("erp:syncDatabase"),
  startBackgroundSync: () => ipcRenderer.invoke("erp:startBackgroundSync"),
  stopBackgroundSync: () => ipcRenderer.invoke("erp:stopBackgroundSync"),
  manualSync: () => ipcRenderer.invoke("erp:manualSync"),
  
  getAllStock: () => ipcRenderer.invoke("erp:getAllStock"),
  getPriceHistory: () => ipcRenderer.invoke("erp:getPriceHistory"),
  getPurchaseHistory: () => ipcRenderer.invoke("erp:getPurchaseHistory"),
  getCustomerLedger: (customerName, fromDate, toDate) => 
    ipcRenderer.invoke("erp:getCustomerLedger", customerName, fromDate, toDate),
  getOutstandingBalance: (customerName) => 
    ipcRenderer.invoke("erp:getOutstandingBalance", customerName),

  onSyncProgress: (callback) => {
    ipcRenderer.on("sync:progress", (_, data) => callback(data));
  },
  onSyncComplete: (callback) => {
    ipcRenderer.on("sync:complete", (_, data) => callback(data));
  }
});

contextBridge.exposeInMainWorld("sendLastSyncTime", (time) => {
  ipcRenderer.send("sync:last-time-response", time);
});

const forwardSyncEvent = (channel, eventName) => {
  ipcRenderer.on(channel, (_, payload) => {
    window.dispatchEvent(new CustomEvent(eventName, { detail: payload }));
  });
};

forwardSyncEvent("sync:save-items", "sync:save-items");
forwardSyncEvent("sync:save-customers", "sync:save-customers");
forwardSyncEvent("sync:save-prices", "sync:save-prices");
forwardSyncEvent("sync:save-price-lists", "sync:save-price-lists");
forwardSyncEvent("sync:save-pricing-rules", "sync:save-pricing-rules");
forwardSyncEvent("sync:save-stock", "sync:save-stock");
forwardSyncEvent("sync:set-last-time", "sync:set-last-time");
forwardSyncEvent("sync:get-last-time", "sync:get-last-time");

console.log("✅ PRELOAD.CJS: All APIs exposed");
