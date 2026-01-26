console.log("🔥 ELECTRON MAIN.CJS LOADED (ERPNext V16) 🔥");

const { app, BrowserWindow, ipcMain, session, shell, globalShortcut, BrowserView } = require("electron");
const path = require("path");
const https = require("https");
const http = require("http");
const fs = require("fs");

// Enable logging
const LOG_FILE = path.join(app.getPath('userData'), 'app.log');

function log(message) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}`;
  console.log(logMessage);
  try {
    fs.appendFileSync(LOG_FILE, logMessage + '\n');
  } catch (err) {
    console.error('Failed to write to log file:', err);
  }
}

log('========== APPLICATION STARTING (ERPNext V16) ==========');
log(`App Version: ${app.getVersion()}`);
log(`Electron Version: ${process.versions.electron}`);
log(`Chrome Version: ${process.versions.chrome}`);
log(`Node Version: ${process.versions.node}`);
log(`Platform: ${process.platform}`);
log(`User Data Path: ${app.getPath('userData')}`);
log(`Log File: ${LOG_FILE}`);

// ⚠️ IMPORTANT: UPDATE THESE VALUES FOR YOUR ERPNEXT INSTALLATION ⚠️
// Replace the URL below with your actual ERPNext site URL
let config = {};
try {
  config = require(path.join(__dirname, "..", "config.js"));
} catch (err) {
  log(`Config load skipped: ${err.message}`);
}

let ERP_BASE = process.env.ERP_URL || config.erpUrl || "";
let COMPANY = process.env.COMPANY_NAME || config.companyName || "Default Company";
let API_KEY = "";
let API_SECRET = "";

function logApiError(context, url, options, response, payload, error) {
  const headers = { ...(options?.headers || {}) };
  if (headers.Authorization) {
    headers.Authorization = "token ***:***";
  }
  console.error("API ERROR:", {
    context,
    url,
    method: options?.method || "GET",
    headers,
    payload: options?.body || null,
    status: response?.status,
    statusText: response?.statusText,
    response: payload,
    error: error?.message || String(error)
  });
}

log("📡 Connecting to:" + ERP_BASE);
log("🏢 Company:" + COMPANY);
log("📌 ERPNext Version: V16");

let mainWindow = null;
let syncInterval = null;
const itemRateCache = new Map();
const ITEM_RATE_CACHE_TTL_MS = 2 * 60 * 1000;
const erpWindows = new Set();
const appHomeUrl = "http://localhost:5173";
const appHomeFile = path.join(__dirname, "../dist/index.html");
let erpView = null;
let erpPopupWindow = null;
let lastErpViewBounds = null;

/* ---------------- WINDOW ---------------- */

function createWindow() {
  try {
    log('Creating main window...');
    
    const win = new BrowserWindow({
      width: 1200,
      height: 800,
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        webSecurity: false // Disable CSP for local files in production
      }
    });

    mainWindow = win;
    mainWindow.webContents.setZoomFactor(1);
    mainWindow.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
    
    // Check if running in development or production
    const isDev = !app.isPackaged;
    log(`Running in ${isDev ? 'DEVELOPMENT' : 'PRODUCTION'} mode`);
    
    if (isDev) {
      log(`Loading Vite dev server: ${appHomeUrl}`);
      win.loadURL(appHomeUrl).catch(err => {
        log(`ERROR loading Vite: ${err.message}`);
        log('Make sure Vite dev server is running with: npm run dev');
      });
      win.webContents.openDevTools();
    } else {
      log(`Loading production file: ${appHomeFile}`);
      
      // Check if file exists
      if (!fs.existsSync(appHomeFile)) {
        log(`FATAL: index.html not found at ${appHomeFile}`);
        const distPath = path.join(__dirname, "../dist");
        if (fs.existsSync(distPath)) {
          const files = fs.readdirSync(distPath);
          log(`Files in dist folder: ${files.join(', ')}`);
        } else {
          log(`FATAL: dist folder does not exist at ${distPath}`);
        }
        
        // Show error page
        showErrorPage(win, 'Application files not found', 
          `index.html missing at: ${appHomeFile}\n\nThe application was not built properly. Please rebuild with: npm run build`);
        return;
      }
      
      win.loadFile(appHomeFile).catch(err => {
        log(`ERROR loading index.html: ${err.message}`);
        showErrorPage(win, 'Failed to load application', err.message);
      });
    }

    // Monitor loading
    win.webContents.on('did-start-loading', () => {
      log('Page loading started...');
    });

    win.webContents.on('did-finish-load', () => {
      log('Page loaded successfully!');
    });

    win.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
      log(`ERROR: Page load failed - Code: ${errorCode}, Description: ${errorDescription}`);
    });

    // Catch crashes
    win.webContents.on('crashed', (event, killed) => {
      log(`FATAL: Renderer crashed! Killed: ${killed}`);
    });

    // Log renderer console messages - LOG ALL LEVELS
    win.webContents.on('console-message', (event, level, message, line, sourceId) => {
      const levels = ['VERBOSE', 'INFO', 'WARNING', 'ERROR'];
      log(`[RENDERER ${levels[level]}] ${message} (${sourceId}:${line})`);
    });

    win.on("closed", () => {
      log('Window closed');
      mainWindow = null;
    });
    
    log('Window created successfully');
    
  } catch (err) {
    log(`FATAL ERROR in createWindow: ${err.message}`);
    log(`Stack: ${err.stack}`);
  }
}

function showErrorPage(win, title, details) {
  const errorHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Error</title>
      <style>
        body {
          font-family: 'Segoe UI', Arial, sans-serif;
          display: flex;
          justify-content: center;
          align-items: center;
          height: 100vh;
          margin: 0;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        }
        .error-box {
          background: white;
          padding: 40px;
          border-radius: 12px;
          box-shadow: 0 8px 32px rgba(0,0,0,0.3);
          max-width: 600px;
          text-align: center;
        }
        h1 {
          color: #e53e3e;
          margin-bottom: 20px;
          font-size: 28px;
        }
        .details {
          background: #f7f7f7;
          padding: 20px;
          border-radius: 8px;
          margin: 20px 0;
          text-align: left;
          font-family: monospace;
          font-size: 12px;
          white-space: pre-wrap;
          word-break: break-all;
        }
        .log-info {
          background: #e6f3ff;
          padding: 15px;
          border-radius: 8px;
          margin: 20px 0;
          font-size: 13px;
        }
        .btn {
          background: #4682B4;
          color: white;
          border: none;
          padding: 12px 24px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 14px;
          margin: 5px;
          font-weight: 600;
        }
        .btn:hover {
          background: #87CEEB;
        }
        .btn-secondary {
          background: #718096;
        }
        .btn-secondary:hover {
          background: #a0aec0;
        }
      </style>
    </head>
    <body>
      <div class="error-box">
        <h1>⚠️ ${title}</h1>
        <div class="details">${details}</div>
        <div class="log-info">
          <strong>Log File Location:</strong><br>
          ${LOG_FILE}
        </div>
        <button class="btn" onclick="openLog()">📂 Open Log Folder</button>
        <button class="btn btn-secondary" onclick="restart()">🔄 Restart App</button>
      </div>
      <script>
        const { ipcRenderer } = require('electron');
        function openLog() {
          ipcRenderer.send('open-log-folder');
        }
        function restart() {
          ipcRenderer.send('restart-app');
        }
      </script>
    </body>
    </html>
  `;
  
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorHtml)}`);
}

// Handle error page actions
ipcMain.on('open-log-folder', () => {
  shell.openPath(app.getPath('userData'));
});

ipcMain.on('restart-app', () => {
  app.relaunch();
  app.exit(0);
});

// Global error handlers
process.on('uncaughtException', (error) => {
  log(`UNCAUGHT EXCEPTION: ${error.message}`);
  log(`Stack: ${error.stack}`);
});

process.on('unhandledRejection', (reason, promise) => {
  log(`UNHANDLED REJECTION: ${reason}`);
});

/* ---------------- LOGIN (V16 Compatible) ---------------- */

ipcMain.handle("erp:login", async (_, { apiKey, apiSecret }) => {
  if (!apiKey || !apiSecret) {
    throw new Error("API Key and API Secret are required");
  }

  API_KEY = String(apiKey).trim();
  API_SECRET = String(apiSecret).trim();

  const authUrl = `${ERP_BASE}/api/method/frappe.auth.get_logged_user`;
  const res = await fetchWithToken(authUrl);
  const data = await res.json();

  if (!res.ok) {
    logApiError("login", authUrl, {}, res, data, new Error("Auth failed"));
    throw new Error(data?.message || `Auth failed (HTTP ${res.status})`);
  }

  await refreshCompanyFromDefaults();

  console.log("✅ Token auth validated");

  return { success: true };
});

async function refreshCompanyFromDefaults() {
  try {
    const url = `${ERP_BASE}/api/method/frappe.client.get_value`;
    const options = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doctype: "Global Defaults",
        fieldname: "default_company"
      })
    };
    const res = await fetchWithSession(url, options);
    const data = await res.json();
    const nextCompany = data?.message?.default_company || data?.data?.default_company;
    if (nextCompany) {
      COMPANY = nextCompany;
      log(`🏢 Default Company set from Global Defaults: ${COMPANY}`);
      return;
    }
  } catch (err) {
    logApiError("getDefaultCompany", url, options, null, null, err);
    log(`Default company lookup failed: ${err.message}`);
  }

  try {
    const url = `${ERP_BASE}/api/resource/Company?fields=${encodeURIComponent(JSON.stringify(["name"]))}&limit=1`;
    const res = await fetchWithSession(url);
    const data = await res.json();
    const firstCompany = data?.data?.[0]?.name;
    if (firstCompany) {
      COMPANY = firstCompany;
      log(`🏢 Default Company fallback set: ${COMPANY}`);
    }
  } catch (err) {
    logApiError("getCompanyFallback", url, {}, null, null, err);
    log(`Company fallback lookup failed: ${err.message}`);
  }
}

ipcMain.handle("erp:getBaseUrl", async () => {
  return ERP_BASE;
});

ipcMain.handle("erp:getCompany", async () => {
  return COMPANY;
});

ipcMain.handle("erp:setBaseUrl", async (_, url) => {
  try {
    const trimmed = String(url || "").trim();
    if (!trimmed) {
      return { success: false, error: "Site URL is required" };
    }
    const normalized = trimmed.replace(/\/$/, "");
    new URL(normalized);
    ERP_BASE = normalized;
    API_KEY = "";
    API_SECRET = "";
    return { success: true };
  } catch (err) {
    return { success: false, error: "Invalid URL" };
  }
});

ipcMain.handle("erp:openExternal", async (_, url) => {
  try {
    await shell.openExternal(url);
    return { success: true };
  } catch (err) {
    console.error("OPEN EXTERNAL FAILED:", err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle("erp:openInApp", async (_, url) => {
  try {
    const win = new BrowserWindow({
      width: 1200,
      height: 800,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    erpWindows.add(win);
    win.on("closed", () => erpWindows.delete(win));
    await win.loadURL(url);
    return { success: true };
  } catch (err) {
    console.error("OPEN IN APP FAILED:", err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle("erp:openInMain", async (_, url) => {
  try {
    if (!mainWindow) return { success: false, error: "Main window not ready" };
    await mainWindow.loadURL(url);
    return { success: true };
  } catch (err) {
    console.error("OPEN IN MAIN FAILED:", err);
    return { success: false, error: err.message };
  }
});

function ensureErpView() {
  if (!mainWindow) return null;
  if (!erpView) {
    erpView = new BrowserView({
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        webSecurity: false,
        allowRunningInsecureContent: true
      }
    });
    mainWindow.setBrowserView(erpView);
    if (lastErpViewBounds) {
      erpView.setBounds(lastErpViewBounds);
    } else {
      const { width, height } = mainWindow.getBounds();
      erpView.setBounds({ x: 0, y: 0, width, height });
    }
    erpView.setAutoResize({ width: true, height: true });
    erpView.webContents.on("did-fail-load", (event, errorCode, errorDescription, validatedURL) => {
      console.error("ERP VIEW LOAD FAILED:", errorCode, errorDescription, validatedURL);
    });
  }
  return erpView;
}

ipcMain.handle("erp:setViewBounds", async (_, bounds) => {
  try {
    lastErpViewBounds = bounds;
    if (erpView) {
      erpView.setBounds(bounds);
    }
    return { success: true };
  } catch (err) {
    console.error("SET VIEW BOUNDS FAILED:", err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle("erp:openErpInView", async (_, url) => {
  try {
    if (!mainWindow) return { success: false, error: "Main window not ready" };
    if (erpPopupWindow && !erpPopupWindow.isDestroyed()) {
      await erpPopupWindow.loadURL(url);
      erpPopupWindow.focus();
      return { success: true };
    }

    erpPopupWindow = new BrowserWindow({
      parent: mainWindow,
      width: 1200,
      height: 800,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        webSecurity: false,
        allowRunningInsecureContent: true
      }
    });
    erpPopupWindow.webContents.setZoomFactor(1);
    erpPopupWindow.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});

    erpPopupWindow.on("closed", () => {
      erpPopupWindow = null;
    });

    await erpPopupWindow.loadURL(url);
    return { success: true };
  } catch (err) {
    console.error("OPEN ERP VIEW FAILED:", err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle("erp:closeErpView", async () => {
  try {
    if (erpPopupWindow && !erpPopupWindow.isDestroyed()) {
      erpPopupWindow.close();
      erpPopupWindow = null;
      return { success: true };
    }
    if (mainWindow && erpView) {
      mainWindow.setBrowserView(null);
      erpView.webContents.destroy();
      erpView = null;
    }
    return { success: true };
  } catch (err) {
    console.error("CLOSE ERP VIEW FAILED:", err);
    return { success: false, error: err.message };
  }
});

async function openAppHome() {
  if (!mainWindow) return false;
  if (app.isPackaged) {
    await mainWindow.loadFile(appHomeFile);
  } else {
    await mainWindow.loadURL(appHomeUrl);
  }
  return true;
}

ipcMain.handle("erp:openAppHome", async () => {
  try {
    const ok = await openAppHome();
    if (!ok) return { success: false, error: "Main window not ready" };
    return { success: true };
  } catch (err) {
    console.error("OPEN APP HOME FAILED:", err);
    return { success: false, error: err.message };
  }
});

/* ---------------- FULL DATABASE SYNC (V16 Compatible) ---------------- */

ipcMain.handle("erp:fullSync", async (_) => {
  try {
    log('🔄 Starting FULL DATABASE SYNC (V16)...');
    const syncData = {};
    
    // 1. Sync Customers (ALL) - V16 compatible
    log('📥 Syncing customers...');
    const customerRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Customer` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "customer_name",
        "customer_type",
        "customer_group",
        "territory",
        "mobile_no",
        "email_id",
        "primary_address",
        "customer_primary_contact",
        "disabled"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([["disabled", "=", 0]]))}` +
      `&limit_page_length=0` // No limit - get ALL
    );
    const customerData = await customerRes.json();
    syncData.customers = customerData.data || [];
    log(`✅ Synced ${syncData.customers.length} customers`);
    
    // 2. Sync Items (ALL) - V16 compatible
    log('📥 Syncing items...');
    const itemRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Item` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "item_code",
        "item_name",
        "item_group",
        "stock_uom",
        "description",
        "image",
        "valuation_rate",
        "standard_rate",
        "has_variants",
        "disabled"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["disabled", "=", 0],
        ["has_variants", "=", 0]
      ]))}` +
      `&limit_page_length=0` // No limit - get ALL
    );
    const itemData = await itemRes.json();
    syncData.items = itemData.data || [];
    log(`✅ Synced ${syncData.items.length} items`);
    
    // 3. Sync Price Lists - V16 compatible
    log('📥 Syncing price lists...');
    const priceListRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Price List` +
      `?fields=${encodeURIComponent(JSON.stringify(["name", "price_list_name", "currency", "enabled"]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([["enabled", "=", 1]]))}` +
      `&limit_page_length=0`
    );
    const priceListData = await priceListRes.json();
    syncData.priceLists = priceListData.data || [];
    log(`✅ Synced ${syncData.priceLists.length} price lists`);
    
    // 4. Sync Item Prices - V16 compatible
    log('📥 Syncing item prices...');
    const itemPriceRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Item Price` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "item_code",
        "price_list",
        "price_list_rate",
        "valid_from",
        "valid_upto"
      ]))}` +
      `&limit_page_length=0` // Get ALL prices
    );
    const itemPriceData = await itemPriceRes.json();
    syncData.itemPrices = itemPriceData.data || [];
    log(`✅ Synced ${syncData.itemPrices.length} item prices`);
    
    // 5. Sync Taxes and Charges Templates - V16 compatible
    log('📥 Syncing taxes...');
    const taxRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Sales Taxes and Charges Template` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "title",
        "company",
        "is_default",
        "disabled"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([["disabled", "=", 0]]))}` +
      `&limit_page_length=0`
    );
    const taxData = await taxRes.json();
    syncData.taxes = taxData.data || [];
    
    // Get tax details for each template
    for (const tax of syncData.taxes) {
      const taxDetailRes = await fetchWithSession(
        `${ERP_BASE}/api/resource/Sales Taxes and Charges Template/${tax.name}`
      );
      const taxDetailData = await taxDetailRes.json();
      tax.taxes = taxDetailData.data.taxes || [];
    }
    log(`✅ Synced ${syncData.taxes.length} tax templates`);
    
    // 6. Sync Terms and Conditions - V16 compatible
    log('📥 Syncing terms and conditions...');
    const termsRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Terms and Conditions` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "title",
        "terms",
        "disabled"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([["disabled", "=", 0]]))}` +
      `&limit_page_length=0`
    );
    const termsData = await termsRes.json();
    syncData.termsConditions = termsData.data || [];
    log(`✅ Synced ${syncData.termsConditions.length} terms and conditions`);
    
    // 7. Sync Warehouses - V16 compatible
    log('📥 Syncing warehouses...');
    const warehouseRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Warehouse` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "warehouse_name",
        "disabled"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([["disabled", "=", 0]]))}` +
      `&limit_page_length=0`
    );
    const warehouseData = await warehouseRes.json();
    syncData.warehouses = warehouseData.data || [];
    log(`✅ Synced ${syncData.warehouses.length} warehouses`);
    
    // 8. Get Stock Levels - V16 compatible
    log('📥 Syncing stock levels...');
    const stockRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Bin` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "item_code",
        "warehouse",
        "actual_qty",
        "reserved_qty",
        "projected_qty"
      ]))}` +
      `&limit_page_length=0`
    );
    const stockData = await stockRes.json();
    syncData.stock = stockData.data || [];
    log(`✅ Synced ${syncData.stock.length} stock entries`);
    
    // Add sync metadata
    syncData.metadata = {
      syncTime: new Date().toISOString(),
      company: COMPANY,
      erpBase: ERP_BASE,
      erpVersion: 'V16'
    };
    
    const totalRecords = 
      syncData.customers.length +
      syncData.items.length +
      syncData.itemPrices.length +
      syncData.priceLists.length +
      syncData.taxes.length +
      syncData.termsConditions.length +
      syncData.warehouses.length +
      syncData.stock.length;
    
    log(`🎉 FULL SYNC COMPLETE (V16)! Total records: ${totalRecords}`);
    log(`   - Customers: ${syncData.customers.length}`);
    log(`   - Items: ${syncData.items.length}`);
    log(`   - Item Prices: ${syncData.itemPrices.length}`);
    log(`   - Price Lists: ${syncData.priceLists.length}`);
    log(`   - Taxes: ${syncData.taxes.length}`);
    log(`   - Terms: ${syncData.termsConditions.length}`);
    log(`   - Warehouses: ${syncData.warehouses.length}`);
    log(`   - Stock: ${syncData.stock.length}`);
    
    return syncData;
    
  } catch (error) {
    log(`❌ FULL SYNC FAILED: ${error.message}`);
    log(`Stack: ${error.stack}`);
    throw new Error(`Full sync failed: ${error.message}`);
  }
});

/* ---------------- SESSION FETCH (V16 Compatible) ---------------- */

async function fetchWithToken(url, options = {}) {
  if (!API_KEY || !API_SECRET) {
    throw new Error("Missing API credentials");
  }

  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const isHttps = urlObj.protocol === 'https:';
    const httpModule = isHttps ? https : http;

    const postData = options.body || null;

    const requestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: options.method || 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'ERPNext-Sales-Order-App/2.0-V16',
        'Authorization': `token ${API_KEY}:${API_SECRET}`,
        ...(options.headers || {})
      }
    };

    if (postData) {
      requestOptions.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = httpModule.request(requestOptions, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        if (res.statusCode >= 400) {
          logApiError(
            "fetch",
            url,
            { method: requestOptions.method, headers: requestOptions.headers, body: postData },
            { status: res.statusCode, statusText: res.statusMessage },
            data,
            new Error(`HTTP ${res.statusCode}`)
          );
        }
        const response = {
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          statusText: res.statusMessage,
          headers: new Map(Object.entries(res.headers)),
          json: async () => JSON.parse(data),
          text: async () => data
        };
        resolve(response);
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    if (postData) {
      req.write(postData);
    }

    req.end();
  });
}

const fetchWithSession = fetchWithToken;

async function getGSTRate(itemCode, itemData = null) {
  let item = itemData;
  try {
    console.log(`🔍 getGSTRate for: ${itemCode}`);
    
    if (!item) {
      const itemRes = await fetchWithSession(
        `${ERP_BASE}/api/method/frappe.client.get`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            doctype: "Item",
            name: itemCode
          })
        }
      );
      const itemJson = await itemRes.json();
      item = itemJson.message || itemJson.data;
    }

    if (!item) {
      console.log("❌ Item not found");
      return 0;
    }

    const computeGstFromTaxes = (taxes) => {
      let sgst = 0, cgst = 0, igst = 0, outputSum = 0, otherSum = 0;

      taxes.forEach(t => {
        const rate = parseFloat(t.tax_rate) || 0;
        const taxType = (t.tax_type || "").toLowerCase();

        if (taxType.includes("rcm")) {
          return;
        }
        
        if (taxType.includes("igst")) {
          igst = rate;
        }
        else if (taxType.includes("sgst")) {
          sgst = rate;
        }
        else if (taxType.includes("cgst")) {
          cgst = rate;
        }
        else if (taxType.includes("output")) {
          outputSum += rate;
        }
        else {
          otherSum += rate;
        }
      });

      if (igst > 0 || sgst + cgst > 0) {
        const result = igst > 0 ? igst : (sgst + cgst);
        return result;
      }
      if (outputSum > 0) {
        return outputSum;
      }
      if (otherSum > 0) {
        return otherSum;
      }
      return 0;
    };

    // Check Item.taxes first
    if (item.taxes && item.taxes.length > 0) {
      const computed = computeGstFromTaxes(item.taxes);
      if (computed > 0) {
        return computed;
      }

      // If item.taxes rows reference a template, resolve it
      const rowTemplate = item.taxes.find(t => t.item_tax_template)?.item_tax_template;
      if (rowTemplate) {
        try {
          const taxTemplateRes = await fetchWithSession(
            `${ERP_BASE}/api/resource/Item Tax Template/${encodeURIComponent(rowTemplate)}`
          );
          const taxTemplateData = await taxTemplateRes.json();
          const taxTemplate = taxTemplateData.data;
          if (taxTemplate && taxTemplate.taxes && taxTemplate.taxes.length > 0) {
            const computedFromTemplate = computeGstFromTaxes(taxTemplate.taxes);
            if (computedFromTemplate > 0) {
              return computedFromTemplate;
            }
          }
        } catch (e) {
          console.log("❌ Item.taxes template lookup failed:", e.message);
        }
      }
      
      // Fallback to first tax rate
      const fallbackRate = parseFloat(item.taxes[0].tax_rate) || 0;
      if (fallbackRate > 0) {
        return fallbackRate;
      }
    }

    // Check Item Tax Template
    if (item.item_tax_template) {

      const taxTemplateRes = await fetchWithSession(
        `${ERP_BASE}/api/resource/Item Tax Template/${encodeURIComponent(item.item_tax_template)}`
      );
      const taxTemplateData = await taxTemplateRes.json();
      const taxTemplate = taxTemplateData.data;

      if (taxTemplate && taxTemplate.taxes && taxTemplate.taxes.length > 0) {
        const computed = computeGstFromTaxes(taxTemplate.taxes);
        if (computed > 0) {
          return computed;
        }
        
        // Fallback to first tax rate
        const fallbackRate = parseFloat(taxTemplate.taxes[0].tax_rate) || 0;
      if (fallbackRate > 0) {
        return fallbackRate;
      }
    }
    }

    // Check GST rate directly on Item (custom field)
    if (item.gst_rate) {
      const directRate = parseFloat(item.gst_rate) || 0;
      if (directRate > 0) {
        return directRate;
      }
    }

    // Check HSN/SAC master if item has an HSN code
    const hsnCode =
      item.gst_hsn_code ||
      item.hsn_code ||
      item.hsn_sac_code ||
      item.gst_hsn_code;
    if (hsnCode) {
      try {
        const extractHsnRate = (row) =>
          parseFloat(row?.tax_rate) ||
          parseFloat(row?.gst_tax_rate) ||
          parseFloat(row?.gst_rate) ||
          parseFloat(row?.rate) ||
          0;

        const hsnDoctypes = ["GST HSN Code", "HSN Code"];

        for (const doctype of hsnDoctypes) {
          // Try exact name first
          let hsnData = null;
          try {
            const hsnRes = await fetchWithSession(
              `${ERP_BASE}/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(hsnCode)}`
            );
            hsnData = (await hsnRes.json()).data;
          } catch (e) {
            hsnData = null;
          }

          // If not found by name, search by fields
          if (!hsnData) {
            const hsnFields = [
              "name",
              "hsn_code",
              "gst_hsn_code",
              "hsn_sac_code",
              "tax_rate",
              "gst_tax_rate",
              "gst_rate",
              "rate"
            ];
            const listRes = await fetchWithSession(
              `${ERP_BASE}/api/resource/${encodeURIComponent(doctype)}` +
              `?fields=${encodeURIComponent(JSON.stringify(hsnFields))}` +
              `&filters=${encodeURIComponent(JSON.stringify([["name", "=", hsnCode]]))}` +
              `&limit_page_length=1`
            );
            const listData = await listRes.json();
            hsnData = listData.message?.[0] || listData.data?.[0] || null;

            if (!hsnData) {
              const listRes2 = await fetchWithSession(
                `${ERP_BASE}/api/resource/${encodeURIComponent(doctype)}` +
                `?fields=${encodeURIComponent(JSON.stringify(hsnFields))}` +
                `&filters=${encodeURIComponent(JSON.stringify([["hsn_code", "=", hsnCode]]))}` +
                `&limit_page_length=1`
              );
              const listData2 = await listRes2.json();
              hsnData = listData2.message?.[0] || listData2.data?.[0] || null;
            }

            if (!hsnData) {
              const listRes3 = await fetchWithSession(
                `${ERP_BASE}/api/resource/${encodeURIComponent(doctype)}` +
                `?fields=${encodeURIComponent(JSON.stringify(hsnFields))}` +
                `&filters=${encodeURIComponent(JSON.stringify([["gst_hsn_code", "=", hsnCode]]))}` +
                `&limit_page_length=1`
              );
              const listData3 = await listRes3.json();
              hsnData = listData3.message?.[0] || listData3.data?.[0] || null;
            }

            if (!hsnData) {
              const listRes4 = await fetchWithSession(
                `${ERP_BASE}/api/resource/${encodeURIComponent(doctype)}` +
                `?fields=${encodeURIComponent(JSON.stringify(hsnFields))}` +
                `&filters=${encodeURIComponent(JSON.stringify([["hsn_sac_code", "=", hsnCode]]))}` +
                `&limit_page_length=1`
              );
              const listData4 = await listRes4.json();
              hsnData = listData4.message?.[0] || listData4.data?.[0] || null;
            }
          }

          if (hsnData) {
            // If HSN has taxes child table pointing to template, resolve it
            if (Array.isArray(hsnData.taxes) && hsnData.taxes.length > 0) {
              const hsnTemplate = hsnData.taxes.find(t => t.item_tax_template)?.item_tax_template;
              if (hsnTemplate) {
                try {
                  const taxTemplateRes = await fetchWithSession(
                    `${ERP_BASE}/api/resource/Item Tax Template/${encodeURIComponent(hsnTemplate)}`
                  );
                  const taxTemplateData = await taxTemplateRes.json();
                  const taxTemplate = taxTemplateData.data;
                  if (taxTemplate && taxTemplate.taxes && taxTemplate.taxes.length > 0) {
                    const computedFromTemplate = computeGstFromTaxes(taxTemplate.taxes);
                    if (computedFromTemplate > 0) {
                      return computedFromTemplate;
                    }
                  }
                } catch (e) {
                  console.log("❌ HSN template lookup failed:", e.message);
                }
              }
            }

            const hsnRate = extractHsnRate(hsnData);
            if (hsnRate > 0) {
              return hsnRate;
            }
          }
        }
      } catch (e) {
        console.log("❌ HSN lookup failed:", e.message);
      }
    }
    
    // If still nothing, try Item Group defaults/tax template
    if (item.item_group) {
      try {
        const groupRes = await fetchWithSession(
          `${ERP_BASE}/api/method/frappe.client.get`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              doctype: "Item Group",
              name: item.item_group
            })
          }
        );
        const groupJson = await groupRes.json();
        const group = groupJson.message || groupJson.data;
        if (group) {
          const groupTemplate =
            group.item_tax_template ||
            (group.item_group_defaults || []).find(d => d.company === COMPANY)?.item_tax_template;
          if (groupTemplate) {
            const taxTemplateRes = await fetchWithSession(
              `${ERP_BASE}/api/resource/Item Tax Template/${encodeURIComponent(groupTemplate)}`
            );
            const taxTemplateData = await taxTemplateRes.json();
            const taxTemplate = taxTemplateData.data;
            if (taxTemplate && taxTemplate.taxes && taxTemplate.taxes.length > 0) {
              const computed = computeGstFromTaxes(taxTemplate.taxes);
              if (computed > 0) {
                return computed;
              }
            }
          }
        }
      } catch (e) {
        console.log("❌ Item Group GST lookup failed:", e.message);
      }
    }

    console.log("❌ No GST found for item");
  } catch (e) {
    console.log("❌ GST lookup failed:", e.message);
  }

  return 0;
}
/* ---------------- DATABASE SYNC (V16 Compatible) ---------------- */

ipcMain.handle("erp:syncDatabase", async () => {
  return await performFullSync();
});

ipcMain.handle("erp:startBackgroundSync", async () => {
  if (syncInterval) clearInterval(syncInterval);
  
  syncInterval = setInterval(async () => {
    console.log("🔄 Running background sync (V16)...");
    mainWindow.webContents.send("sync:progress", { 
      stage: "background", 
      message: "🔄 Syncing..." 
    });
    await performIncrementalSync();
  }, 10 * 60 * 1000); // 10 minutes
  
  return { success: true };
});

ipcMain.handle("erp:stopBackgroundSync", async () => {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
  return { success: true };
});

ipcMain.handle("erp:manualSync", async () => {
  mainWindow.webContents.send("sync:progress", { 
    stage: "manual", 
    message: "🔄 Refreshing data..." 
  });
  return await performIncrementalSync();
});

ipcMain.on("sync:last-time-response", (event, time) => {
  // Handled in getLastSyncTime promise
});

async function performFullSync() {
  try {
    console.log("📦 Starting full database sync (V16)...");
    console.log("📡 ERP URL:", ERP_BASE);
    
    // Fetch all items using frappe.client.get_list method (V16 compatible)
    mainWindow.webContents.send("sync:progress", { 
      stage: "items", 
      message: "Syncing items..." 
    });

    let allItems = [];
    let start = 0;
    const pageSize = 500;
    
    while (true) {
      const url =
        `${ERP_BASE}/api/resource/Item` +
        `?fields=${encodeURIComponent(JSON.stringify(["name", "item_name", "item_group", "modified"]))}` +
        `&filters=${encodeURIComponent(JSON.stringify([["disabled", "=", 0]]))}` +
        `&limit_start=${start}` +
        `&limit_page_length=${pageSize}`;
      
      console.log(`🔍 Fetching items (start: ${start})...`);
      
      const res = await fetchWithSession(url);
      
      if (!res.ok) {
        console.error(`❌ HTTP Error: ${res.status} ${res.statusText}`);
        const text = await res.text();
        console.error("Response:", text);
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      
      const data = await res.json();
      console.log(`📦 Received response:`, { 
        hasMessage: !!data.message, 
        count: data.message?.length || 0
      });
      
      const items = data.data || data.message || [];
      
      if (items.length === 0) {
        console.log("✓ No more items to fetch");
        break;
      }
      
      allItems = allItems.concat(items);
      start += pageSize;
      
      console.log(`📊 Progress: ${allItems.length} items fetched so far`);
      
      mainWindow.webContents.send("sync:progress", { 
        stage: "items", 
        count: allItems.length,
        message: `Synced ${allItems.length} items...` 
      });
    }

    console.log(`✅ Fetched ${allItems.length} items total`);
    mainWindow.webContents.send("sync:save-items", allItems);
    // Store in local memory for fast search
    localData.items = allItems;

    // Fetch all customers (V16 compatible)
    mainWindow.webContents.send("sync:progress", { 
      stage: "customers", 
      message: "Syncing customers..." 
    });

    let allCustomers = [];
    start = 0;
    
    while (true) {
      const url =
        `${ERP_BASE}/api/resource/Customer` +
        `?fields=${encodeURIComponent(JSON.stringify([
          "name",
          "customer_name",
          "gstin",
          "territory",
          "customer_group",
          "modified"
        ]))}` +
        `&filters=${encodeURIComponent(JSON.stringify([]))}` +
        `&limit_start=${start}` +
        `&limit_page_length=${pageSize}`;
      
      console.log(`🔍 Fetching customers (start: ${start})...`);
      
      const res = await fetchWithSession(url);
      
      if (!res.ok) {
        console.error(`❌ HTTP Error: ${res.status} ${res.statusText}`);
        const text = await res.text();
        console.error("Response:", text);
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      
      const data = await res.json();
      console.log(`📦 Received customers:`, { 
        hasMessage: !!data.message, 
        count: data.message?.length || 0
      });
      
      const customers = data.data || data.message || [];
      
      if (customers.length === 0) {
        console.log("✓ No more customers to fetch");
        break;
      }
      
      allCustomers = allCustomers.concat(customers);
      start += pageSize;
      
      console.log(`📊 Progress: ${allCustomers.length} customers fetched so far`);
      
      mainWindow.webContents.send("sync:progress", { 
        stage: "customers", 
        count: allCustomers.length,
        message: `Synced ${allCustomers.length} customers...` 
      });
    }

    console.log(`✅ Fetched ${allCustomers.length} customers total`);

    // Fetch addresses for customers (V16 compatible)
    mainWindow.webContents.send("sync:progress", { 
      stage: "addresses", 
      message: "Syncing addresses..." 
    });

    const addressRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Address` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "address_line1",
        "address_line2",
        "city",
        "state",
        "pincode",
        "country",
        "link_name"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["link_doctype", "=", "Customer"]
      ]))}` +
      `&limit_page_length=10000`
    );
    
    const addressData = await addressRes.json();
    const addresses = addressData.data || [];
    
    console.log(`✅ Fetched ${addresses.length} addresses`);
    
    // Map addresses to customers
    const addressMap = {};
    addresses.forEach(addr => {
      if (addr.link_name) {
        const parts = [
          addr.address_line1,
          addr.address_line2,
          addr.city,
          addr.state,
          addr.pincode
        ].filter(p => p);
        addressMap[addr.link_name] = parts.join(", ");
      }
    });
    
    // Add addresses to customers
    allCustomers.forEach(cust => {
      cust.address = addressMap[cust.name] || "";
    });

    mainWindow.webContents.send("sync:save-customers", allCustomers);
    // Store in local memory for fast search
    localData.customers = allCustomers;

    // Fetch item prices (V16 compatible)
    mainWindow.webContents.send("sync:progress", { 
      stage: "prices", 
      message: "Syncing prices..." 
    });

    let allPrices = [];
    start = 0;
    
    while (true) {
      const res = await fetchWithSession(
        `${ERP_BASE}/api/resource/Item Price` +
        `?fields=${encodeURIComponent(JSON.stringify([
          "name",
          "item_code",
          "price_list",
          "customer",
          "price_list_rate",
          "buying",
          "selling",
          "modified"
        ]))}` +
        `&limit_start=${start}` +
        `&limit_page_length=${pageSize}`
      );
      if (!res.ok) {
        const text = await res.text();
        console.error(`❌ HTTP Error: ${res.status} ${res.statusText}`);
        console.error("Response:", text);
        if (res.status === 403) {
          console.warn("Skipping Item Price sync due to permission error.");
          allPrices = [];
          break;
        }
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      
      const data = await res.json();
      const prices = data.data || [];
      
      if (prices.length === 0) break;
      
      allPrices = allPrices.concat(prices);
      start += pageSize;
      
      mainWindow.webContents.send("sync:progress", { 
        stage: "prices", 
        count: allPrices.length,
        message: `Synced ${allPrices.length} prices...` 
      });
    }

    console.log(`✅ Fetched ${allPrices.length} prices`);
    if (allPrices.length) {
      mainWindow.webContents.send("sync:save-prices", allPrices);
      // Store in local memory for fast search
      localData.prices = allPrices;
    }

    // Fetch price lists (V16 compatible)
    mainWindow.webContents.send("sync:progress", {
      stage: "price_lists",
      message: "Syncing price lists..."
    });

    const priceListsRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Price List` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "selling",
        "currency",
        "enabled",
        "modified"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([["enabled", "=", 1]]))}` +
      `&limit_page_length=2000`
    );

    const priceListsData = await priceListsRes.json();
    const allPriceLists = priceListsData.data || [];
    mainWindow.webContents.send("sync:save-price-lists", allPriceLists);

    // Fetch pricing rules (V16 compatible)
    mainWindow.webContents.send("sync:progress", {
      stage: "pricing_rules",
      message: "Syncing pricing rules..."
    });

    const pricingRulesRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Pricing Rule` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "title",
        "apply_on",
        "customer",
        "item_code",
        "price_list",
        "rate",
        "discount_percentage",
        "min_qty",
        "modified"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([["disabled", "=", 0]]))}` +
      `&limit_page_length=2000`
    );

    const pricingRulesData = await pricingRulesRes.json();
    const allPricingRules = pricingRulesData.data || [];
    mainWindow.webContents.send("sync:save-pricing-rules", allPricingRules);

    // Optional stock snapshot (V16 compatible)
    mainWindow.webContents.send("sync:progress", {
      stage: "stock",
      message: "Syncing stock..."
    });

    const stockRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Bin` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "item_code",
        "warehouse",
        "actual_qty",
        "modified"
      ]))}` +
      `&limit_page_length=5000`
    );

    const stockData = await stockRes.json();
    const allStock = stockData.data || [];
    mainWindow.webContents.send("sync:save-stock", allStock);

    const syncTime = new Date().toISOString();
    mainWindow.webContents.send("sync:set-last-time", syncTime);
    mainWindow.webContents.send("sync:complete", { 
      success: true,
      items: allItems.length,
      customers: allCustomers.length,
      prices: allPrices.length,
      priceLists: allPriceLists.length,
      pricingRules: allPricingRules.length,
      stock: allStock.length
    });

    console.log("✅ Full sync completed (V16)");

    return {
      success: true,
      items: allItems.length,
      customers: allCustomers.length,
      prices: allPrices.length,
      priceLists: allPriceLists.length,
      pricingRules: allPricingRules.length,
      stock: allStock.length
    };

  } catch (error) {
    console.error("❌ Sync failed:", error);
    mainWindow.webContents.send("sync:error", { error: error.message });
    throw error;
  }
}

async function performIncrementalSync() {
  try {
    // Get last sync time
    const lastSync = await getLastSyncTime();
    
    if (!lastSync) {
      console.log("No last sync time, performing full sync");
      return await performFullSync();
    }

    console.log(`🔄 Incremental sync (V16) since ${lastSync}`);

    // Fetch modified items (V16 compatible)
    const itemsRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Item` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "item_name",
        "item_group",
        "modified"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["modified", ">", lastSync],
        ["disabled", "=", 0]
      ]))}` +
      `&limit_page_length=1000`
    );
    
    const itemsData = await itemsRes.json();
    const modifiedItems = itemsData.data || [];

    if (modifiedItems.length > 0) {
      console.log(`📝 ${modifiedItems.length} items modified`);
      mainWindow.webContents.send("sync:save-items", modifiedItems);
      // Update local memory
      modifiedItems.forEach(item => {
        const index = localData.items.findIndex(i => i.name === item.name);
        if (index >= 0) {
          localData.items[index] = item;
        } else {
          localData.items.push(item);
        }
      });
    }

    // Fetch modified customers (V16 compatible)
    const custRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Customer` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "customer_name",
        "gstin",
        "territory",
        "customer_group",
        "modified"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["modified", ">", lastSync]
      ]))}` +
      `&limit_page_length=1000`
    );
    
    const custData = await custRes.json();
    const modifiedCustomers = custData.data || [];

    if (modifiedCustomers.length > 0) {
      console.log(`📝 ${modifiedCustomers.length} customers modified`);
      
      // Fetch addresses for modified customers
      if (modifiedCustomers.length > 0) {
        const custNames = modifiedCustomers.map(c => c.name);
        const addressRes = await fetchWithSession(
          `${ERP_BASE}/api/resource/Address` +
          `?fields=${encodeURIComponent(JSON.stringify([
            "name",
            "address_line1",
            "address_line2",
            "city",
            "state",
            "pincode",
            "link_name"
          ]))}` +
          `&filters=${encodeURIComponent(JSON.stringify([
            ["link_doctype", "=", "Customer"],
            ["link_name", "in", custNames]
          ]))}` +
          `&limit_page_length=1000`
        );
        
        const addressData = await addressRes.json();
        const addresses = addressData.data || [];
        
        const addressMap = {};
        addresses.forEach(addr => {
          if (addr.link_name) {
            const parts = [
              addr.address_line1,
              addr.address_line2,
              addr.city,
              addr.state,
              addr.pincode
            ].filter(p => p);
            addressMap[addr.link_name] = parts.join(", ");
          }
        });
        
        modifiedCustomers.forEach(cust => {
          cust.address = addressMap[cust.name] || "";
        });
      }
      
      mainWindow.webContents.send("sync:save-customers", modifiedCustomers);
      // Update local memory
      modifiedCustomers.forEach(customer => {
        const index = localData.customers.findIndex(c => c.name === customer.name);
        if (index >= 0) {
          localData.customers[index] = customer;
        } else {
          localData.customers.push(customer);
        }
      });
    }

    // Fetch modified prices (V16 compatible)
    const pricesRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Item Price` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "item_code",
        "price_list",
        "customer",
        "price_list_rate",
        "buying",
        "selling",
        "modified"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["modified", ">", lastSync]
      ]))}` +
      `&limit_page_length=1000`
    );
    let modifiedPrices = [];
    if (!pricesRes.ok) {
      const text = await pricesRes.text();
      console.error(`❌ HTTP Error: ${pricesRes.status} ${pricesRes.statusText}`);
      console.error("Response:", text);
      if (pricesRes.status === 403) {
        console.warn("Skipping Item Price incremental sync due to permission error.");
      } else {
        throw new Error(`HTTP ${pricesRes.status}: ${pricesRes.statusText}`);
      }
    } else {
      const pricesData = await pricesRes.json();
      modifiedPrices = pricesData.data || [];
    }

    if (modifiedPrices.length > 0) {
      console.log(`📝 ${modifiedPrices.length} prices modified`);
      mainWindow.webContents.send("sync:save-prices", modifiedPrices);
      // Update local memory
      modifiedPrices.forEach(price => {
        const index = localData.prices.findIndex(p => p.name === price.name);
        if (index >= 0) {
          localData.prices[index] = price;
        } else {
          localData.prices.push(price);
        }
      });
    }

    // Fetch modified price lists
    const priceListsRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Price List` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "selling",
        "currency",
        "enabled",
        "modified"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["modified", ">", lastSync]
      ]))}` +
      `&limit_page_length=1000`
    );

    const priceListsData = await priceListsRes.json();
    const modifiedPriceLists = priceListsData.data || [];
    if (modifiedPriceLists.length > 0) {
      console.log(`📝 ${modifiedPriceLists.length} price lists modified`);
      mainWindow.webContents.send("sync:save-price-lists", modifiedPriceLists);
    }

    // Fetch modified pricing rules
    const pricingRulesRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Pricing Rule` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "title",
        "apply_on",
        "customer",
        "item_code",
        "price_list",
        "rate",
        "discount_percentage",
        "min_qty",
        "modified"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["modified", ">", lastSync]
      ]))}` +
      `&limit_page_length=1000`
    );

    const pricingRulesData = await pricingRulesRes.json();
    const modifiedPricingRules = pricingRulesData.data || [];
    if (modifiedPricingRules.length > 0) {
      console.log(`📝 ${modifiedPricingRules.length} pricing rules modified`);
      mainWindow.webContents.send("sync:save-pricing-rules", modifiedPricingRules);
    }

    // Optional stock snapshot incremental
    const stockRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Bin` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "item_code",
        "warehouse",
        "actual_qty",
        "modified"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["modified", ">", lastSync]
      ]))}` +
      `&limit_page_length=2000`
    );

    const stockData = await stockRes.json();
    const modifiedStock = stockData.data || [];
    if (modifiedStock.length > 0) {
      console.log(`📝 ${modifiedStock.length} stock rows modified`);
      mainWindow.webContents.send("sync:save-stock", modifiedStock);
    }

    const syncTime = new Date().toISOString();
    mainWindow.webContents.send("sync:set-last-time", syncTime);
    mainWindow.webContents.send("sync:complete", { 
      success: true,
      incremental: true,
      itemsUpdated: modifiedItems.length,
      customersUpdated: modifiedCustomers.length,
      pricesUpdated: modifiedPrices.length,
      priceListsUpdated: modifiedPriceLists.length,
      pricingRulesUpdated: modifiedPricingRules.length,
      stockUpdated: modifiedStock.length
    });

    console.log("✅ Incremental sync completed (V16)");

    return { 
      success: true, 
      itemsUpdated: modifiedItems.length,
      customersUpdated: modifiedCustomers.length,
      pricesUpdated: modifiedPrices.length,
      priceListsUpdated: modifiedPriceLists.length,
      pricingRulesUpdated: modifiedPricingRules.length,
      stockUpdated: modifiedStock.length
    };

  } catch (error) {
    console.error("❌ Incremental sync failed:", error);
    return { success: false, error: error.message };
  }
}

function getLastSyncTime() {
  return new Promise((resolve) => {
    mainWindow.webContents.send("sync:get-last-time");
    
    const timeout = setTimeout(() => {
      resolve(null);
    }, 5000);
    
    ipcMain.once("sync:last-time-response", (_, time) => {
      clearTimeout(timeout);
      resolve(time);
    });
  });
}

/* ---------------- CUSTOMERS (V16 Compatible) ---------------- */

ipcMain.handle("erp:searchCustomers", async (_, text) => {
  // Local DB search - just return signal
  return { useLocalDB: true };
});

ipcMain.handle("erp:getCustomer", async (_, name) => {
  const res = await fetchWithSession(
    `${ERP_BASE}/api/resource/Customer/${encodeURIComponent(name)}`
  );

  const data = await res.json();
  return data.data;
});

/* ---------------- ITEMS (V16 Compatible) ---------------- */

ipcMain.handle("erp:searchItems", async (_, text) => {
  // Local DB search - just return signal
  return { useLocalDB: true };
});

/* ---------------- PRICE LIST (V16 Compatible) ---------------- */

ipcMain.handle("erp:getCustomerPriceList", async (_, customer) => {
  const custRes = await fetchWithSession(
    `${ERP_BASE}/api/resource/Customer/${encodeURIComponent(customer)}`
  );
  const cust = (await custRes.json()).data;

  if (cust?.default_selling_price_list) {
    return cust.default_selling_price_list;
  }

  if (cust?.customer_group) {
    const grpRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Customer Group/${encodeURIComponent(
        cust.customer_group
      )}`
    );
    const grp = (await grpRes.json()).data;

    if (grp?.default_price_list) {
      return grp.default_price_list;
    }
  }

  if (cust?.territory) {
    const terRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Territory/${encodeURIComponent(
        cust.territory
      )}`
    );
    const ter = (await terRes.json()).data;

    if (ter?.default_price_list) {
      return ter.default_price_list;
    }
  }

  const compRes = await fetchWithSession(
    `${ERP_BASE}/api/resource/Company/${encodeURIComponent(COMPANY)}`
  );
  const comp = (await compRes.json()).data;

  return comp?.default_selling_price_list || "Standard Selling";
});

/* ---------------- ITEM RATE (GST AWARE - V16 Compatible) ---------------- */

/* ---------------- ITEM RATE (GST AWARE - V16 Compatible) ---------------- */

ipcMain.handle(
  "erp:getItemRate",
  async (_, { item_code, price_list, customer }) => {
    try {
      const cacheKey = `${item_code}::${price_list || ""}::${customer || ""}`;
      const cached = itemRateCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
      }

      console.log(`\n🔍 Getting rate for item: ${item_code}`);
      
      // STEP 1: Get item details from get_item_details API
      const res = await fetchWithSession(
        `${ERP_BASE}/api/method/erpnext.stock.get_item_details.get_item_details`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            args: {
              item_code,
              qty: 1,
              price_list,
              customer,
              company: COMPANY,
              doctype: "Sales Order",
              currency: "INR",
              price_list_currency: "INR",
              conversion_rate: 1,
              is_pos: 0,
              ignore_pricing_rule: 0,
              apply_discount_on: "Grand Total",
              calculate_taxes_and_totals: 1
            }
          })
        }
      );

      const text = await res.text();
      log(`get_item_details HTTP ${res.status} ${res.statusText}`);
      log(`get_item_details RAW: ${text.slice(0, 2000)}`);
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`get_item_details returned non-JSON. Status=${res.status}`);
      }
      console.log("📦 API Response:", JSON.stringify(data, null, 2));

      let msg = data.message;
      if (typeof msg === "string") {
        try {
          msg = JSON.parse(msg);
        } catch (e) {
          console.log("Message is string, not parsing");
        }
      }

      const itemDetails = msg && msg.item_details ? msg.item_details : msg;
      const actualData = Array.isArray(itemDetails) ? itemDetails[0] : itemDetails;

      let priceListRate = actualData?.price_list_rate || 0;
      let itemTaxRate = actualData?.item_tax_rate || null;
      const valuationRate = actualData?.valuation_rate || 0;

      console.log("💰 Price List Rate:", priceListRate);
      console.log("📋 Item Tax Rate (raw):", itemTaxRate);
      console.log("💵 Valuation Rate:", valuationRate);

      const computeGstFromTaxRows = (taxRows) => {
        if (!Array.isArray(taxRows) || taxRows.length === 0) return 0;

        let cgst = 0, sgst = 0, igst = 0, outputSum = 0, otherSum = 0;
        for (const tax of taxRows) {
          const rate = parseFloat(tax.rate ?? tax.tax_rate ?? tax.tax) || 0;
          const label = String(
            tax.account_head ?? tax.description ?? tax.tax_type ?? tax.charge_type ?? ""
          ).toLowerCase();

          if (label.includes("rcm")) continue;
          if (rate <= 0) continue;

          if (label.includes("igst")) {
            igst = rate;
          } else if (label.includes("sgst")) {
            sgst = rate;
          } else if (label.includes("cgst")) {
            cgst = rate;
          } else if (label.includes("output")) {
            outputSum += rate;
          } else {
            otherSum += rate;
          }
        }

        if (igst > 0) return igst;
        if (sgst + cgst > 0) return sgst + cgst;
        if (outputSum > 0) return outputSum;
        if (otherSum > 0) return otherSum;
        return 0;
      };

      // STEP 2: Extract GST rate from item_tax_rate
      let gstRate = 0;

      if (itemTaxRate) {
        try {
          const taxMap = typeof itemTaxRate === "string"
            ? JSON.parse(itemTaxRate)
            : itemTaxRate;

          console.log("🔍 Tax Map:", taxMap);

          if (taxMap && typeof taxMap === "object") {
            let cgst = 0, sgst = 0, igst = 0, outputSum = 0, otherSum = 0;

            for (const [key, value] of Object.entries(taxMap)) {
              const rate = parseFloat(value) || 0;
              const lowerKey = String(key).toLowerCase();
              
              console.log(`  Tax: ${key} = ${rate}%`);

              // Skip RCM taxes
              if (lowerKey.includes("rcm")) {
                console.log(`  ⏭️  Skipping RCM tax: ${key}`);
                continue;
              }

              // Only process positive rates
              if (rate <= 0) continue;

              // Extract IGST (Interstate)
              if (lowerKey.includes("igst")) {
                igst = rate;
                console.log(`  ✓ IGST: ${rate}%`);
              }
              // Extract SGST (Intrastate)
              else if (lowerKey.includes("sgst")) {
                sgst = rate;
                console.log(`  ✓ SGST: ${rate}%`);
              }
              // Extract CGST (Intrastate)
              else if (lowerKey.includes("cgst")) {
                cgst = rate;
                console.log(`  ✓ CGST: ${rate}%`);
              }
              // Output Tax (fallback)
              else if (lowerKey.includes("output")) {
                outputSum += rate;
                console.log(`  ✓ Output Tax: ${rate}%`);
              }
              // Other taxes (last resort)
              else {
                otherSum += rate;
                console.log(`  ⚠️  Other Tax: ${rate}%`);
              }
            }

            // Calculate total GST (IGST takes precedence over CGST+SGST)
            if (igst > 0) {
              gstRate = igst;
              console.log(`✅ Using IGST: ${gstRate}%`);
            } else if (sgst + cgst > 0) {
              gstRate = sgst + cgst;
              console.log(`✅ Using CGST+SGST: ${cgst}% + ${sgst}% = ${gstRate}%`);
            } else if (outputSum > 0) {
              gstRate = outputSum;
              console.log(`✅ Using Output Tax Sum: ${gstRate}%`);
            } else if (otherSum > 0) {
              gstRate = otherSum;
              console.log(`⚠️  Using Other Tax Sum: ${gstRate}%`);
            }
          }
        } catch (e) {
          console.error("❌ Tax parsing error:", e);
        }
      }

      // STEP 3: If still no GST, try get_item_details tax rows
      if (!gstRate) {
        const taxRows =
          msg?.taxes ||
          msg?.taxes_and_charges ||
          actualData?.taxes ||
          [];
        const gstFromTaxes = computeGstFromTaxRows(taxRows);
        if (gstFromTaxes > 0) {
          gstRate = gstFromTaxes;
        }
      }

      // STEP 4: If still no GST, try Item Tax Template directly
      if (!gstRate) {
        let templateName = msg?.item_tax_template || actualData?.item_tax_template;
        if (!templateName) {
          try {
            const itemRes = await fetchWithSession(
              `${ERP_BASE}/api/method/frappe.client.get`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  doctype: "Item",
                  name: item_code
                })
              }
            );
            const itemJson = await itemRes.json();
            const item = itemJson.message || itemJson.data;
            templateName = item?.item_tax_template || null;
          } catch (e) {
            console.log("❌ Item fetch for template failed:", e.message);
          }
        }

        if (templateName) {
          try {
            const taxTemplateRes = await fetchWithSession(
              `${ERP_BASE}/api/resource/Item Tax Template/${encodeURIComponent(templateName)}`
            );
            const taxTemplateData = await taxTemplateRes.json();
            const taxTemplate = taxTemplateData.data;
            const gstFromTemplate = computeGstFromTaxRows(taxTemplate?.taxes || []);
            if (gstFromTemplate > 0) {
              gstRate = gstFromTemplate;
            }
          } catch (e) {
            console.log("❌ Item Tax Template lookup failed:", e.message);
          }
        }
      }

      // STEP 5: If still no GST, try to get from Item master
      if (!gstRate) {
        console.log("⚠️  No GST from item_tax_rate, checking Item master...");
        try {
          gstRate = await getGSTRate(item_code);
          console.log(`📝 GST from Item master: ${gstRate}%`);
        } catch (e) {
          console.log("❌ GST lookup from Item failed:", e.message);
        }
      }

      // STEP 6: Fallback to Item Price if no price_list_rate
      if (!priceListRate || Number(priceListRate) === 0) {
        console.log("⚠️  No price_list_rate, checking Item Price...");
        
        if (price_list) {
          try {
            const priceRes = await fetchWithSession(
              `${ERP_BASE}/api/resource/Item Price` +
              `?fields=${encodeURIComponent(JSON.stringify([
                "item_code",
                "price_list",
                "price_list_rate"
              ]))}` +
              `&filters=${encodeURIComponent(JSON.stringify([
                ["item_code", "=", item_code],
                ["price_list", "=", price_list]
              ]))}` +
              `&limit_page_length=1`
            );
            const priceData = await priceRes.json();
            const priceRow = priceData.data?.[0];
            if (priceRow?.price_list_rate) {
              priceListRate = priceRow.price_list_rate;
              console.log(`💰 Price from Item Price: ${priceListRate}`);
            }
          } catch (e) {
            console.log("❌ Item Price lookup failed:", e.message);
          }
        }

        // Try any selling price as last resort
        if (!priceListRate || Number(priceListRate) === 0) {
          try {
            const priceRes = await fetchWithSession(
              `${ERP_BASE}/api/resource/Item Price` +
              `?fields=${encodeURIComponent(JSON.stringify([
                "item_code",
                "price_list",
                "price_list_rate",
                "selling"
              ]))}` +
              `&filters=${encodeURIComponent(JSON.stringify([
                ["item_code", "=", item_code],
                ["selling", "=", 1]
              ]))}` +
              `&order_by=modified desc` +
              `&limit_page_length=1`
            );
            const priceData = await priceRes.json();
            const priceRow = priceData.data?.[0];
            if (priceRow?.price_list_rate) {
              priceListRate = priceRow.price_list_rate;
              console.log(`💰 Fallback selling price: ${priceListRate}`);
            }
          } catch (e) {
            console.log("❌ Fallback selling price lookup failed:", e.message);
          }
        }
      }

      const result = {
        price_list_rate: priceListRate || 0,
        item_tax_rate: itemTaxRate,
        valuation_rate: valuationRate,
        gst_rate: gstRate
      };

      itemRateCache.set(cacheKey, {
        value: result,
        expiresAt: Date.now() + ITEM_RATE_CACHE_TTL_MS
      });

      console.log("✅ FINAL RESULT:", result);
      console.log(`   Price: ${result.price_list_rate}`);
      console.log(`   GST: ${result.gst_rate}%`);
      console.log(`   Price + GST: ${(result.price_list_rate * (1 + result.gst_rate / 100)).toFixed(2)}\n`);

      return result;

    } catch (err) {
      console.error("❌ GET ITEM RATE FAILED:", err);
      return {
        price_list_rate: 0,
        item_tax_rate: null,
        valuation_rate: 0,
        gst_rate: 0
      };
    }
  }
);

/* ---------------- STOCK QUANTITY (V16 Compatible) ---------------- */

ipcMain.handle("erp:getStockQty", async (_, item_code) => {
  try {
    // V16 uses the same stock quantity API
    const res = await fetchWithSession(
      `${ERP_BASE}/api/method/erpnext.stock.utils.get_latest_stock_qty`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_code: item_code
        })
      }
    );

    const data = await res.json();
    console.log("STOCK QTY RESPONSE (V16):", data);
    
    return data.message || 0;
  } catch (err) {
    console.error("GET STOCK QTY FAILED:", err);
    return 0;
  }
});

/* ---------------- LAST PURCHASE RATE (V16 Compatible) ---------------- */

ipcMain.handle("erp:getLastPurchaseRate", async (_, item_code) => {
  try {
    const res = await fetchWithSession(
      `${ERP_BASE}/api/resource/Purchase Invoice Item` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "item_code",
        "rate",
        "creation"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["item_code", "=", item_code]
      ]))}` +
      `&order_by=creation desc` +
      `&limit=1`
    );

    const data = await res.json();
    console.log("LAST PURCHASE RATE (V16):", data);
    
    if (data.data && data.data.length > 0) {
      return data.data[0].rate;
    }
    
    return 0;
  } catch (err) {
    console.error("GET LAST PURCHASE RATE FAILED:", err);
    return 0;
  }
});

/* ---------------- SAVE SALES ORDER (DRAFT - V16 Compatible) ---------------- */

ipcMain.handle("erp:saveSalesOrder", async (_, order) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const transactionDate = order.transaction_date || today;
    const deliveryDate = order.delivery_date || today;

    const url = `${ERP_BASE}/api/resource/Sales Order`;
    const options = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doctype: "Sales Order",
        customer: order.customer,
        selling_price_list: order.selling_price_list,
        company: COMPANY,
        transaction_date: transactionDate,
        delivery_date: deliveryDate,
        docstatus: 0,
        items: order.items.map(it => ({
          item_code: it.item_code,
          qty: it.qty,
          rate: it.rate,
          delivery_date: deliveryDate
        }))
      })
    };

    const res = await fetchWithSession(url, options);

    const data = await res.json();
    const serverMessages = (() => {
      try {
        const raw = data?._server_messages;
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed?.map(msg => JSON.parse(msg)?.message || msg).join(" | ");
      } catch (err) {
        return null;
      }
    })();

    if (!res.ok) {
      logApiError("saveSalesOrder", url, options, res, data, new Error("Save failed"));
      throw new Error(
        serverMessages ||
        data?.exc ||
        data?.message ||
        `Save failed (HTTP ${res.status})`
      );
    }

    if (data?.exc) {
      throw new Error(data.exc);
    }

    const payload = data?.data || data?.message;
    if (!payload?.name) {
      throw new Error("Save failed: missing response data");
    }

    return {
      name: payload.name,
      net_total: payload.net_total,
      total_taxes_and_charges: payload.total_taxes_and_charges,
      grand_total: payload.grand_total,
      status: "Draft"
    };

  } catch (err) {
    console.error("SAVE SALES ORDER FAILED:", err);
    throw err;
  }
});

/* ---------------- ITEM DETAILS - PART 1: BASIC INFO (FAST - V16 Compatible) ---------------- */

ipcMain.handle("erp:getItemBasicInfo", async (_, { item_code }) => {
  try {
    console.log(`⚡ Fetching BASIC info for item (V16): ${item_code}`);
    
    // Fetch item details
    const itemRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Item/${encodeURIComponent(item_code)}`
    );
    const itemData = await itemRes.json();
    const item = itemData.data;

    // Fetch stock (bins)
    const binRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Bin` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "item_code",
        "warehouse",
        "actual_qty"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["item_code", "=", item_code]
      ]))}` +
      `&limit_page_length=1000`
    );
    const binData = await binRes.json();
    const bins = binData.data || [];
    
    const totalStock = bins.reduce((sum, bin) => sum + (parseFloat(bin.actual_qty) || 0), 0);
    
    const warehouseWithStock = bins.find(b => b.actual_qty > 0);
    const warehouse = warehouseWithStock ? warehouseWithStock.warehouse : (bins[0]?.warehouse || 'Default');

    // Fetch prices
    const priceRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Item Price` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "item_code",
        "price_list",
        "price_list_rate",
        "buying",
        "selling"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["item_code", "=", item_code]
      ]))}` +
      `&limit_page_length=100`
    );
    const priceData = await priceRes.json();
    const prices = priceData.data || [];
    
      const buyingPrices = prices.filter(p => p.buying);
      const purchasePriceFromItem = parseFloat(item.last_purchase_rate) || 0;
      const purchasePriceFromBuying = buyingPrices
        .map(p => parseFloat(p.price_list_rate) || 0)
        .find(rate => rate > 0) || 0;
      let purchasePrice = purchasePriceFromItem
        || purchasePriceFromBuying
        || (parseFloat(item.valuation_rate) || 0);

      if (!purchasePrice) {
        try {
          const lastPurchaseRes = await fetchWithSession(
            `${ERP_BASE}/api/resource/Purchase Invoice Item` +
            `?fields=${encodeURIComponent(JSON.stringify([
              "item_code",
              "rate",
              "creation"
            ]))}` +
            `&filters=${encodeURIComponent(JSON.stringify([
              ["item_code", "=", item_code]
            ]))}` +
            `&order_by=creation desc` +
            `&limit=1`
          );
          const lastPurchaseData = await lastPurchaseRes.json();
          if (lastPurchaseData.data && lastPurchaseData.data.length > 0) {
            purchasePrice = parseFloat(lastPurchaseData.data[0].rate) || 0;
          }
        } catch (e) {
          console.log("LAST PURCHASE RATE lookup failed:", e.message);
        }
      }

      const gstRate = await getGSTRate(item_code, item);

    const purchasePriceExGST = purchasePrice;
    const purchasePriceIncGST = purchasePriceExGST * (1 + gstRate / 100);

    console.log(`✅ BASIC info loaded (V16) for: ${item_code}`);

    return {
      item_code: item.name,
      item_name: item.item_name,
      stock: totalStock,
      stock_uom: item.stock_uom || 'Nos',
      warehouse: warehouse,
      purchase_price: purchasePriceExGST,
      purchase_price_with_gst: purchasePriceIncGST,
      gst_rate: gstRate,
      valuation_rate: item.valuation_rate || 0
    };

  } catch (err) {
    console.error("GET ITEM BASIC INFO FAILED:", err);
    throw new Error(`Failed to fetch basic item info: ${err.message}`);
  }
});

/* ---------------- ITEM DETAILS - PART 2: SALES HISTORY (SLOWER - V16 Compatible) ---------------- */

ipcMain.handle("erp:getItemSalesHistory", async (_, { item_code, customer }) => {
  try {
    console.log(`📊 Fetching SALES HISTORY (V16) for item: ${item_code}, customer: ${customer}`);
    
    let salesHistory = [];
    
    if (customer) {
      try {
        // Try Sales Orders first
        const salesOrdersRes = await fetchWithSession(
          `${ERP_BASE}/api/resource/Sales Order` +
          `?fields=${encodeURIComponent(JSON.stringify([
            "name",
            "transaction_date",
            "customer"
          ]))}` +
          `&filters=${encodeURIComponent(JSON.stringify([
            ["customer", "=", customer],
            ["docstatus", "in", [0, 1]]
          ]))}` +
          `&order_by=transaction_date desc` +
          `&limit_page_length=50`
        );
        const salesOrdersData = await salesOrdersRes.json();
        const salesOrders = salesOrdersData.data || [];
        
        console.log(`Found ${salesOrders.length} Sales Orders for customer: ${customer}`);

        for (const so of salesOrders.slice(0, 20)) {
          if (salesHistory.length >= 5) break;
          
          try {
            const soDetailRes = await fetchWithSession(
              `${ERP_BASE}/api/resource/Sales Order/${encodeURIComponent(so.name)}`
            );
            const soDetailData = await soDetailRes.json();
            const soDetail = soDetailData.data;
            
            if (soDetail && soDetail.items) {
              const itemInOrder = soDetail.items.find(it => it.item_code === item_code);
              if (itemInOrder) {
                salesHistory.push({
                  date: soDetail.transaction_date,
                  customer: soDetail.customer,
                  qty: itemInOrder.qty,
                  rate: itemInOrder.rate
                });
                console.log(`Found sale: ${itemInOrder.rate} on ${soDetail.transaction_date}`);
              }
            }
          } catch (e) {
            console.error("Failed to fetch SO details:", so.name, e);
          }
        }
        
        console.log(`Found ${salesHistory.length} sales from Sales Orders`);
        
      } catch (e) {
        console.error("Sales Order query failed:", e);
      }

      // If no results, try Sales Invoices
      if (salesHistory.length === 0) {
        try {
          const salesInvoicesRes = await fetchWithSession(
            `${ERP_BASE}/api/resource/Sales Invoice` +
            `?fields=${encodeURIComponent(JSON.stringify([
              "name",
              "posting_date",
              "customer"
            ]))}` +
            `&filters=${encodeURIComponent(JSON.stringify([
              ["customer", "=", customer],
              ["docstatus", "=", 1]
            ]))}` +
            `&order_by=posting_date desc` +
            `&limit_page_length=50`
          );
          const salesInvoicesData = await salesInvoicesRes.json();
          const salesInvoices = salesInvoicesData.data || [];
          
          console.log(`Found ${salesInvoices.length} Sales Invoices for customer: ${customer}`);

          for (const si of salesInvoices.slice(0, 20)) {
            if (salesHistory.length >= 5) break;
            
            try {
              const siDetailRes = await fetchWithSession(
                `${ERP_BASE}/api/resource/Sales Invoice/${encodeURIComponent(si.name)}`
              );
              const siDetailData = await siDetailRes.json();
              const siDetail = siDetailData.data;
              
              if (siDetail && siDetail.items) {
                const itemInInvoice = siDetail.items.find(it => it.item_code === item_code);
                if (itemInInvoice) {
                  salesHistory.push({
                    date: siDetail.posting_date,
                    customer: siDetail.customer,
                    qty: itemInInvoice.qty,
                    rate: itemInInvoice.rate
                  });
                  console.log(`Found invoice sale: ${itemInInvoice.rate} on ${siDetail.posting_date}`);
                }
              }
            } catch (e) {
              console.error("Failed to fetch SI details:", si.name, e);
            }
          }
          
          console.log(`Found ${salesHistory.length} sales from Sales Invoices`);
          
        } catch (e) {
          console.error("Sales Invoice query failed:", e);
        }
      }
    }
    
    if (!customer) {
      try {
        const salesOrdersRes = await fetchWithSession(
          `${ERP_BASE}/api/resource/Sales Order` +
          `?fields=${encodeURIComponent(JSON.stringify([
            "name",
            "transaction_date",
            "customer"
          ]))}` +
          `&filters=${encodeURIComponent(JSON.stringify([
            ["docstatus", "in", [0, 1]]
          ]))}` +
          `&order_by=transaction_date desc` +
          `&limit_page_length=50`
        );
        const salesOrdersData = await salesOrdersRes.json();
        const salesOrders = salesOrdersData.data || [];
        
        console.log(`Found ${salesOrders.length} Sales Orders (all customers)`);

        for (const so of salesOrders.slice(0, 20)) {
          if (salesHistory.length >= 5) break;
          
          try {
            const soDetailRes = await fetchWithSession(
              `${ERP_BASE}/api/resource/Sales Order/${encodeURIComponent(so.name)}`
            );
            const soDetailData = await soDetailRes.json();
            const soDetail = soDetailData.data;
            
            if (soDetail && soDetail.items) {
              const itemInOrder = soDetail.items.find(it => it.item_code === item_code);
              if (itemInOrder) {
                salesHistory.push({
                  date: soDetail.transaction_date,
                  customer: soDetail.customer,
                  qty: itemInOrder.qty,
                  rate: itemInOrder.rate
                });
                console.log(`Found sale: ${itemInOrder.rate} on ${soDetail.transaction_date}`);
              }
            }
          } catch (e) {
            console.error("Failed to fetch SO details:", so.name, e);
          }
        }
        
        console.log(`Found ${salesHistory.length} sales from Sales Orders`);
        
      } catch (e) {
        console.error("Sales Order query failed:", e);
      }

      if (salesHistory.length < 5) {
        try {
          const salesInvoicesRes = await fetchWithSession(
            `${ERP_BASE}/api/resource/Sales Invoice` +
            `?fields=${encodeURIComponent(JSON.stringify([
              "name",
              "posting_date",
              "customer"
            ]))}` +
            `&filters=${encodeURIComponent(JSON.stringify([
              ["docstatus", "=", 1]
            ]))}` +
            `&order_by=posting_date desc` +
            `&limit_page_length=50`
          );
          const salesInvoicesData = await salesInvoicesRes.json();
          const salesInvoices = salesInvoicesData.data || [];
          
          console.log(`Found ${salesInvoices.length} Sales Invoices (all customers)`);

          for (const si of salesInvoices.slice(0, 20)) {
            if (salesHistory.length >= 5) break;
            
            try {
              const siDetailRes = await fetchWithSession(
                `${ERP_BASE}/api/resource/Sales Invoice/${encodeURIComponent(si.name)}`
              );
              const siDetailData = await siDetailRes.json();
              const siDetail = siDetailData.data;
              
              if (siDetail && siDetail.items) {
                const itemInInvoice = siDetail.items.find(it => it.item_code === item_code);
                if (itemInInvoice) {
                  salesHistory.push({
                    date: siDetail.posting_date,
                    customer: siDetail.customer,
                    qty: itemInInvoice.qty,
                    rate: itemInInvoice.rate
                  });
                  console.log(`Found invoice sale: ${itemInInvoice.rate} on ${siDetail.posting_date}`);
                }
              }
            } catch (e) {
              console.error("Failed to fetch SI details:", si.name, e);
            }
          }
          
          console.log(`Found ${salesHistory.length} sales from Sales Invoices`);
          
        } catch (e) {
          console.error("Sales Invoice query failed:", e);
        }
      }
    }

    console.log(`✅ SALES HISTORY loaded (V16): ${salesHistory.length} records`);

    return {
      sales_history: salesHistory
    };

  } catch (err) {
    console.error("GET ITEM SALES HISTORY FAILED:", err);
    throw new Error(`Failed to fetch sales history: ${err.message}`);
  }
});

/* ---------------- ALL STOCK DATA (V16 Compatible) ---------------- */

ipcMain.handle("erp:getAllStock", async () => {
  try {
    console.log("📦 Fetching all stock data (V16)...");
    
    // Fetch all items with stock
    const itemsRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Bin` +
      `?fields=${encodeURIComponent(JSON.stringify(["item_code", "warehouse", "actual_qty"]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([["actual_qty", ">", 0]]))}` +
      `&limit_page_length=5000`
    );
    
    if (!itemsRes.ok) {
      console.error(`❌ HTTP Error: ${itemsRes.status} ${itemsRes.statusText}`);
      const text = await itemsRes.text();
      console.error("Response:", text);
      throw new Error(`HTTP ${itemsRes.status}: ${itemsRes.statusText}`);
    }
    
    const itemsData = await itemsRes.json();
    const bins = itemsData.data || itemsData.message || [];
    
    // Get unique item codes
    const itemCodes = [...new Set(bins.map(b => b.item_code))];
    const itemDetails = {};
    
    // Fetch item details in batches
    for (let i = 0; i < itemCodes.length; i += 100) {
      const batch = itemCodes.slice(i, i + 100);
      
      const itemRes = await fetchWithSession(
        `${ERP_BASE}/api/resource/Item` +
        `?fields=${encodeURIComponent(JSON.stringify(["name", "item_name", "stock_uom"]))}` +
        `&filters=${encodeURIComponent(JSON.stringify([["name", "in", batch]]))}` +
        `&limit_page_length=100`
      );
      
      const itemData = await itemRes.json();
      const items = itemData.data || itemData.message || [];
      
      items.forEach(item => {
        itemDetails[item.name] = {
          item_name: item.item_name,
          stock_uom: item.stock_uom || 'Nos'
        };
      });
    }
    
    // Format results
    const stockData = bins.map(bin => ({
      item_code: bin.item_code,
      item_name: itemDetails[bin.item_code]?.item_name || bin.item_code,
      warehouse: bin.warehouse,
      qty: parseFloat(bin.actual_qty) || 0,
      uom: itemDetails[bin.item_code]?.stock_uom || 'Nos'
    }));
    
    console.log(`✅ Loaded ${stockData.length} stock records (V16)`);
    return stockData;
    
  } catch (error) {
    console.error("GET ALL STOCK FAILED:", error);
    throw new Error(`Failed to fetch stock data: ${error.message}`);
  }
});

/* ---------------- PRICE HISTORY (ALL SALES - V16 Compatible) ---------------- */

ipcMain.handle("erp:getPriceHistory", async () => {
  try {
    console.log("💰 Fetching price history (V16)...");
    
    // Fetch recent sales orders
    const soRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Sales Order` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "transaction_date",
        "customer"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["docstatus", "=", 1]
      ]))}` +
      `&order_by=transaction_date desc` +
      `&limit_page_length=500`
    );
    
    const soData = await soRes.json();
    const salesOrders = soData.data || [];
    
    const salesHistory = [];
    
    // Fetch details for each sales order
    for (const so of salesOrders) {
      try {
        const soDetailRes = await fetchWithSession(
          `${ERP_BASE}/api/resource/Sales Order/${encodeURIComponent(so.name)}`
        );
        const soDetail = (await soDetailRes.json()).data;
        
        if (soDetail && soDetail.items) {
          soDetail.items.forEach(item => {
            // Calculate GST from item_tax_rate if available
            let gstPercent = 0;
            if (item.item_tax_rate) {
              try {
                const taxMap = JSON.parse(item.item_tax_rate);
                let cgst = 0, sgst = 0, igst = 0;
                
                for (const [key, value] of Object.entries(taxMap)) {
                  const rate = parseFloat(value) || 0;
                  if (rate > 0 && key.toLowerCase().includes('output')) {
                    if (key.toLowerCase().includes('cgst') && !key.toLowerCase().includes('rcm')) {
                      cgst = rate;
                    } else if (key.toLowerCase().includes('sgst') && !key.toLowerCase().includes('rcm')) {
                      sgst = rate;
                    } else if (key.toLowerCase().includes('igst') && !key.toLowerCase().includes('rcm')) {
                      igst = rate;
                    }
                  }
                }
                
                gstPercent = igst > 0 ? igst : (cgst + sgst);
              } catch (e) {
                gstPercent = 18;
              }
            } else {
              gstPercent = 18; // Default GST
            }
            
            const baseRate = item.rate || 0;
            const rateWithGst = baseRate * (1 + gstPercent / 100);
            
            salesHistory.push({
              date: soDetail.transaction_date,
              item_code: item.item_code,
              item_name: item.item_name,
              customer: soDetail.customer,
              qty: item.qty,
              rate: baseRate,
              gst_percent: gstPercent,
              rate_with_gst: rateWithGst
            });
          });
        }
      } catch (e) {
        console.error("Failed to fetch SO details:", so.name, e);
      }
    }
    
    console.log(`✅ Loaded ${salesHistory.length} sales records (V16)`);
    return salesHistory;
    
  } catch (error) {
    console.error("GET PRICE HISTORY FAILED:", error);
    throw new Error(`Failed to fetch price history: ${error.message}`);
  }
});

/* ---------------- PURCHASE HISTORY (V16 Compatible) ---------------- */

ipcMain.handle("erp:getPurchaseHistory", async () => {
  try {
    console.log("📊 Fetching purchase history (V16)...");
    
    // Fetch recent purchase invoices
    const piRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Purchase Invoice` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "posting_date",
        "supplier"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["docstatus", "=", 1]
      ]))}` +
      `&order_by=posting_date desc` +
      `&limit_page_length=500`
    );
    
    const piData = await piRes.json();
    const purchaseInvoices = piData.data || [];
    
    const purchaseHistory = [];
    
    // Fetch details for each purchase invoice
    for (const pi of purchaseInvoices) {
      try {
        const piDetailRes = await fetchWithSession(
          `${ERP_BASE}/api/resource/Purchase Invoice/${encodeURIComponent(pi.name)}`
        );
        const piDetail = (await piDetailRes.json()).data;
        
        if (piDetail && piDetail.items) {
          piDetail.items.forEach(item => {
            // Calculate GST from item_tax_rate if available
            let gstPercent = 0;
            if (item.item_tax_rate) {
              try {
                const taxMap = JSON.parse(item.item_tax_rate);
                let cgst = 0, sgst = 0, igst = 0;
                
                for (const [key, value] of Object.entries(taxMap)) {
                  const rate = parseFloat(value) || 0;
                  if (rate > 0 && (key.toLowerCase().includes('input') || key.toLowerCase().includes('output'))) {
                    if (key.toLowerCase().includes('cgst') && !key.toLowerCase().includes('rcm')) {
                      cgst = rate;
                    } else if (key.toLowerCase().includes('sgst') && !key.toLowerCase().includes('rcm')) {
                      sgst = rate;
                    } else if (key.toLowerCase().includes('igst') && !key.toLowerCase().includes('rcm')) {
                      igst = rate;
                    }
                  }
                }
                
                gstPercent = igst > 0 ? igst : (cgst + sgst);
              } catch (e) {
                gstPercent = 18;
              }
            } else {
              gstPercent = 18; // Default GST
            }
            
            const baseRate = item.rate || 0;
            const rateWithGst = baseRate * (1 + gstPercent / 100);
            
            purchaseHistory.push({
              date: piDetail.posting_date,
              item_code: item.item_code,
              item_name: item.item_name,
              supplier: piDetail.supplier,
              qty: item.qty,
              rate: baseRate,
              gst_percent: gstPercent,
              rate_with_gst: rateWithGst
            });
          });
        }
      } catch (e) {
        console.error("Failed to fetch PI details:", pi.name, e);
      }
    }
    
    console.log(`✅ Loaded ${purchaseHistory.length} purchase records (V16)`);
    return purchaseHistory;
    
  } catch (error) {
    console.error("GET PURCHASE HISTORY FAILED:", error);
    throw new Error(`Failed to fetch purchase history: ${error.message}`);
  }
});

/* ---------------- CUSTOMER LEDGER (V16 Compatible) ---------------- */

ipcMain.handle("erp:getCustomerLedger", async (_, customerName, fromDate, toDate) => {
  try {
    console.log(`📒 Fetching ledger (V16) for customer: ${customerName} from ${fromDate} to ${toDate}`);
    
    // First, get opening balance (before fromDate)
    let openingBalance = 0;
    
    const openingGLRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/GL Entry` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "debit",
        "credit"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["party", "=", customerName],
        ["party_type", "=", "Customer"],
        ["posting_date", "<", fromDate]
      ]))}` +
      `&limit_page_length=10000`
    );
    
    const openingGL = await openingGLRes.json();
    const openingEntries = openingGL.data || [];
    openingBalance = openingEntries.reduce((sum, entry) => sum + entry.debit - entry.credit, 0);
    
    console.log(`💰 Opening Balance: ${openingBalance.toFixed(2)}`);
    
    // Fetch GL entries in date range
    const glRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/GL Entry` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "posting_date",
        "voucher_type",
        "voucher_no",
        "debit",
        "credit",
        "remarks"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["party", "=", customerName],
        ["party_type", "=", "Customer"],
        ["posting_date", ">=", fromDate],
        ["posting_date", "<=", toDate]
      ]))}` +
      `&order_by=posting_date asc, voucher_no asc` +
      `&limit_page_length=5000`
    );
    
    const glData = await glRes.json();
    const glEntries = glData.data || [];
    
    console.log(`📝 Found ${glEntries.length} GL entries in date range`);
    
    // Group GL entries by voucher_no
    const voucherMap = new Map();
    
    glEntries.forEach(entry => {
      const key = entry.voucher_no;
      
      if (!voucherMap.has(key)) {
        voucherMap.set(key, {
          posting_date: entry.posting_date,
          voucher_type: entry.voucher_type,
          voucher_no: entry.voucher_no,
          debit: 0,
          credit: 0,
          remarks: entry.remarks || ''
        });
      }
      
      const voucher = voucherMap.get(key);
      voucher.debit += entry.debit;
      voucher.credit += entry.credit;
      if (entry.remarks && !voucher.remarks) {
        voucher.remarks = entry.remarks;
      }
    });
    
    // Convert map to array
    const ledgerEntries = [];
    
    // Add opening balance entry if non-zero
    if (Math.abs(openingBalance) > 0.01) {
      ledgerEntries.push({
        posting_date: fromDate,
        voucher_type: "Opening Balance",
        voucher_no: "-",
        debit: openingBalance > 0 ? openingBalance : 0,
        credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        remarks: "Balance brought forward"
      });
    }
    
    // Add all vouchers from the map
    voucherMap.forEach(voucher => {
      ledgerEntries.push({
        posting_date: voucher.posting_date,
        voucher_type: voucher.voucher_type,
        voucher_no: voucher.voucher_no,
        debit: voucher.debit,
        credit: voucher.credit,
        remarks: voucher.remarks || 'No Remarks'
      });
    });
    
    // Sort by date
    ledgerEntries.sort((a, b) => {
      if (a.voucher_type === "Opening Balance") return -1;
      if (b.voucher_type === "Opening Balance") return 1;
      return new Date(a.posting_date) - new Date(b.posting_date);
    });
    
    // Calculate running balance
    let balance = 0;
    const finalEntries = ledgerEntries.map(entry => {
      balance += (entry.debit - entry.credit);
      return {
        ...entry,
        balance: balance
      };
    });
    
    console.log(`✅ ${finalEntries.length} entries (from ${glEntries.length} GL entries) | Closing: ₹${balance.toFixed(2)}`);
    return finalEntries;
    
  } catch (error) {
    console.error("GET CUSTOMER LEDGER FAILED:", error);
    throw new Error(`Failed to fetch customer ledger: ${error.message}`);
  }
});

/* ---------------- OUTSTANDING BALANCE (V16 Compatible) ---------------- */

ipcMain.handle("erp:getOutstandingBalance", async (_, customerName) => {
  try {
    console.log(`💰 Fetching outstanding invoices (V16) for: ${customerName}`);
    
    // Fetch only outstanding Sales Invoices
    const siRes = await fetchWithSession(
      `${ERP_BASE}/api/resource/Sales Invoice` +
      `?fields=${encodeURIComponent(JSON.stringify([
        "name",
        "posting_date",
        "due_date",
        "grand_total",
        "outstanding_amount"
      ]))}` +
      `&filters=${encodeURIComponent(JSON.stringify([
        ["customer", "=", customerName],
        ["docstatus", "=", 1],
        ["outstanding_amount", ">", 0]
      ]))}` +
      `&order_by=posting_date desc` +
      `&limit_page_length=200`
    );
    
    const siData = await siRes.json();
    const invoices = siData.data || [];
    
    console.log(`📝 Found ${invoices.length} outstanding invoices`);
    
    const today = new Date();
    const invoiceDetails = [];
    
    for (const invoice of invoices) {
      // Calculate age in days
      const postingDate = new Date(invoice.posting_date);
      const ageDays = Math.floor((today - postingDate) / (1000 * 60 * 60 * 24));
      
      const invoicedAmount = invoice.grand_total;
      const outstandingAmount = invoice.outstanding_amount;
      const paidAmount = invoicedAmount - outstandingAmount;
      
      // Calculate aging buckets
      let age_0_30 = 0;
      let age_31_60 = 0;
      let age_61_90 = 0;
      let age_91_120 = 0;
      let age_121_above = 0;
      
      if (ageDays <= 30) {
        age_0_30 = outstandingAmount;
      } else if (ageDays <= 60) {
        age_31_60 = outstandingAmount;
      } else if (ageDays <= 90) {
        age_61_90 = outstandingAmount;
      } else if (ageDays <= 120) {
        age_91_120 = outstandingAmount;
      } else {
        age_121_above = outstandingAmount;
      }
      
      invoiceDetails.push({
        posting_date: invoice.posting_date,
        voucher_no: invoice.name,
        due_date: invoice.due_date,
        invoiced_amount: invoicedAmount,
        paid_amount: paidAmount,
        outstanding_amount: outstandingAmount,
        age_days: ageDays,
        age_0_30: age_0_30,
        age_31_60: age_31_60,
        age_61_90: age_61_90,
        age_91_120: age_91_120,
        age_121_above: age_121_above
      });
    }
    
    const totalOutstanding = invoiceDetails.reduce((sum, inv) => sum + inv.outstanding_amount, 0);
    console.log(`✅ ${invoiceDetails.length} invoices | Total Outstanding: ₹${totalOutstanding.toFixed(2)}`);
    return invoiceDetails;
    
  } catch (error) {
    console.error("GET OUTSTANDING BALANCE FAILED:", error);
    throw new Error(`Failed to fetch outstanding balance: ${error.message}`);
  }
});

/* ---------------- LOCAL DATABASE IPC HANDLERS (V16) ---------------- */

// In-memory storage for synced data
let localData = {
  items: [],
  customers: [],
  prices: []
};

// Initialize local database
ipcMain.handle('localdb-init', async () => {
  log('📂 LocalDB: Initializing...');
  return { success: true };
});

// Get items count
ipcMain.handle('localdb-get-items-count', async () => {
  const count = localData.items.length;
  log(`📊 LocalDB: Items count = ${count}`);
  return count;
});

// Get customers count
ipcMain.handle('localdb-get-customers-count', async () => {
  const count = localData.customers.length;
  log(`📊 LocalDB: Customers count = ${count}`);
  return count;
});

// Search customers
ipcMain.handle('search-customers', async (_, query) => {
  if (!query || query.trim() === '') {
    log('🔍 LocalDB: Empty customer search query');
    return [];
  }
  
  const q = query.toLowerCase();
  const results = localData.customers.filter(c => 
    c.customer_name?.toLowerCase().includes(q) ||
    c.name?.toLowerCase().includes(q) ||
    c.gstin?.toLowerCase().includes(q) ||
    c.address?.toLowerCase().includes(q)
  ).slice(0, 50);
  
  log(`🔍 LocalDB: Found ${results.length} customers matching "${query}"`);
  return results;
});

// Search items
ipcMain.handle('search-items', async (_, query) => {
  if (!query || query.trim() === '') {
    log('🔍 LocalDB: Empty item search query');
    return [];
  }
  
  const q = query.toLowerCase();
  const results = localData.items.filter(i => 
    i.item_name?.toLowerCase().includes(q) ||
    i.name?.toLowerCase().includes(q) ||
    i.item_group?.toLowerCase().includes(q)
  ).slice(0, 50);
  
  log(`🔍 LocalDB: Found ${results.length} items matching "${query}"`);
  return results;
});

/* ---------------- APP ---------------- */

app.whenReady().then(() => {
  log('App is ready! (ERPNext V16)');
  createWindow();
  const shortcutRegistered = globalShortcut.register("Ctrl+Shift+B", () => {
    if (erpPopupWindow && !erpPopupWindow.isDestroyed()) {
      erpPopupWindow.close();
      erpPopupWindow = null;
      return;
    }
    if (erpView) {
      mainWindow.setBrowserView(null);
      erpView.webContents.destroy();
      erpView = null;
      return;
    }
    openAppHome().catch(err => {
      console.error("OPEN APP HOME FAILED:", err);
    });
  });
  if (!shortcutRegistered) {
    log("⚠️  Global shortcut Ctrl+Shift+B not registered");
  }
}).catch(err => {
  log(`FATAL: App initialization failed: ${err.message}`);
  log(`Stack: ${err.stack}`);
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  log('All windows closed');
  if (process.platform !== "darwin") {
    log('Quitting app...');
    app.quit();
  }
});

app.on('activate', () => {
  log('App activated');
  if (mainWindow === null) {
    createWindow();
  }
});

log("✅ IPC SETUP FINISHED (ERPNext V16)");
