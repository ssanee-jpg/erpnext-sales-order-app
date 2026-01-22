const { contextBridge, ipcRenderer } = require("electron");

console.log("🔧 PRELOAD.CJS LOADED");

contextBridge.exposeInMainWorld("erp", {
  login: async (username, password) => {
    console.log("🔌 IPC: login called");
    const result = await ipcRenderer.invoke("erp:login", { username, password });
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

contextBridge.exposeInMainWorld("localDB", {
  init: () => ipcRenderer.invoke("localdb-init"),
  getItemsCount: () => ipcRenderer.invoke("localdb-get-items-count"),
  getCustomersCount: () => ipcRenderer.invoke("localdb-get-customers-count"),
  searchCustomers: (query) => ipcRenderer.invoke("search-customers", query),
  searchItems: (query) => ipcRenderer.invoke("search-items", query)
});

console.log("✅ PRELOAD.CJS: All APIs exposed");
