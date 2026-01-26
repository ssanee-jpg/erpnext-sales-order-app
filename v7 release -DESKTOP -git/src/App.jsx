import React, { useEffect, useMemo, useRef, useState } from "react";

const APP_VERSION = "v3.2-final-fixed";
const SEARCH_DEBOUNCE_MS = 150;
const MAX_DROPDOWN_ITEMS = 50;

const QUICK_LINK_SECTIONS = [
  {
    title: "Masters",
    links: [
      { label: "Supplier", type: "doctype", path: "supplier" },
      { label: "Customer", type: "doctype", path: "customer" }
    ]
  },
  {
    title: "Sales",
    links: [
      { label: "Sales Order", type: "doctype", path: "sales-order" },
      { label: "Sales Invoice", type: "doctype", path: "sales-invoice" }
    ]
  },
  {
    title: "Purchase",
    links: [
      { label: "Purchase Order", type: "doctype", path: "purchase-order" },
      { label: "Purchase Invoice", type: "doctype", path: "purchase-invoice" }
    ]
  },
  {
    title: "Payments",
    links: [{ label: "Payments", type: "doctype", path: "payment-entry" }]
  },
  {
    title: "Customer Reports",
    links: [
      { label: "Customer Ledger", type: "report", name: "Customer Ledger" },
      { label: "Customer Ledger Summary", type: "report", name: "Customer Ledger Summary" },
      { label: "Receivable", type: "report", name: "Accounts Receivable" },
      { label: "Payment Reconciliation", type: "page", path: "payment-reconciliation" }
    ]
  },
  {
    title: "Supplier Reports",
    links: [
      { label: "Supplier Ledger", type: "report", name: "Supplier Ledger" },
      { label: "Supplier Ledger Summary", type: "report", name: "Supplier Ledger Summary" },
      { label: "Payable", type: "report", name: "Accounts Payable" }
    ]
  },
  {
    title: "Bank",
    links: [
      { label: "Bank Statement", type: "report", name: "Bank Statement" },
      { label: "Bank Reconciliation Tool", type: "page", path: "bank-reconciliation-tool" },
      { label: "Bank Clearance", type: "report", name: "Bank Clearance Summary" },
      { label: "Bank Ledger", type: "report", name: "Bank Ledger" }
    ]
  }
];

function createRow() {
  return {
    item: "",
    item_code: "",
    qty: null,
    rate: 0,
    gst_percent: 0,
    rate_with_gst: 0,
    filteredItems: [],
    activeIndex: 0,
    showDropdown: false
  };
}

function getSalesHistoryKey(itemCode, customer) {
  return `${customer || ""}::${itemCode}`;
}

function getItemRateKey(itemCode, priceList, customer) {
  return `${itemCode || ""}::${priceList || ""}::${customer || ""}`;
}

function calculateMatchScore(searchTerm, targetText) {
  if (!searchTerm || !targetText) return 0;

  const search = searchTerm.toLowerCase().trim();
  const target = targetText.toLowerCase();

  if (target === search) return 1000;
  if (target.startsWith(search)) return 900;
  if (target.includes(` ${search} `) || target.includes(` ${search}`) || target.startsWith(`${search} `)) return 800;
  if (target.includes(search)) return 700;

  const searchWords = search.split(/\s+/);
  const targetWords = target.split(/\s+/);

  let score = 0;
  searchWords.forEach((searchWord) => {
    targetWords.forEach((targetWord) => {
      if (targetWord === searchWord) score += 100;
      else if (targetWord.startsWith(searchWord)) score += 80;
      else if (targetWord.includes(searchWord)) score += 60;
    });
  });

  return score;
}

function intelligentCustomerSearch(customers, query) {
  if (!query || query.trim() === "") return [];

  return customers
    .map((customer) => ({
      customer,
      score:
        calculateMatchScore(query, customer.customer_name || "") * 3 +
        calculateMatchScore(query, customer.address || "") * 1.5 +
        calculateMatchScore(query, customer.gstin || "")
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_DROPDOWN_ITEMS)
    .map((item) => item.customer);
}

function intelligentItemSearch(items, query) {
  if (!query || query.trim() === "") return [];

  return items
    .map((item) => ({
      item,
      score:
        calculateMatchScore(query, item.item_name || "") * 3 +
        calculateMatchScore(query, item.name || "") * 2
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_DROPDOWN_ITEMS)
    .map((item) => item.item);
}

function truncate(text, length) {
  if (!text) return "";
  return text.length > length ? text.substring(0, length) + "..." : text;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatMoney(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function formatPercent(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(1) : "0.0";
}

export default function App() {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [siteUrl, setSiteUrl] = useState("");

  const [showStockModal, setShowStockModal] = useState(false);
  const [showPriceHistoryModal, setShowPriceHistoryModal] = useState(false);
  const [showPurchaseHistoryModal, setShowPurchaseHistoryModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [showOutstandingModal, setShowOutstandingModal] = useState(false);

  const [showStockDropdown, setShowStockDropdown] = useState(false);
  const [stockDropdownIndex, setStockDropdownIndex] = useState(0);
  const [showPriceDropdown, setShowPriceDropdown] = useState(false);
  const [priceDropdownIndex, setPriceDropdownIndex] = useState(0);
  const [showPurchaseDropdown, setShowPurchaseDropdown] = useState(false);
  const [purchaseDropdownIndex, setPurchaseDropdownIndex] = useState(0);

  const [showSyncDialog, setShowSyncDialog] = useState(false);
  const [syncStatus, setSyncStatus] = useState("");
  const [syncProgress, setSyncProgress] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const [stockData, setStockData] = useState({
    loading: false,
    searchQuery: "",
    warehouseFilter: "",
    items: []
  });

  const [priceHistoryData, setPriceHistoryData] = useState({
    loading: false,
    searchQuery: "",
    sales: []
  });

  const [purchaseHistoryData, setPurchaseHistoryData] = useState({
    loading: false,
    searchQuery: "",
    purchases: []
  });

  const [customerLedger, setCustomerLedger] = useState({
    loading: false,
    loaded: false,
    entries: [],
    fromDate: new Date(new Date().setMonth(new Date().getMonth() - 1)).toISOString().split("T")[0],
    toDate: new Date().toISOString().split("T")[0]
  });

  const [outstandingBalance, setOutstandingBalance] = useState({
    loading: false,
    loaded: false,
    invoices: []
  });

  const customerInputRef = useRef(null);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState([]);
  const [customerIndex, setCustomerIndex] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerPriceList, setCustomerPriceList] = useState("");

  const [rows, setRows] = useState([createRow()]);
  const [selectedRowIndex, setSelectedRowIndex] = useState(0);
  const [showQueryPanel, setShowQueryPanel] = useState(true);
  const [queriedItem, setQueriedItem] = useState(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [companyName, setCompanyName] = useState("");

  const rowsRef = useRef(rows);
  const selectedCustomerRef = useRef(selectedCustomer);
  const customerPriceListRef = useRef(customerPriceList);
  const salesHistoryCacheRef = useRef(new Map());
  const itemRateCacheRef = useRef(new Map());
  const itemSearchTimersRef = useRef({});
  const customerSearchTimerRef = useRef(null);
  const showStockModalRef = useRef(showStockModal);
  const showPriceHistoryModalRef = useRef(showPriceHistoryModal);
  const showPurchaseHistoryModalRef = useRef(showPurchaseHistoryModal);
  const showLedgerModalRef = useRef(showLedgerModal);
  const showOutstandingModalRef = useRef(showOutstandingModal);
  const erpViewBoundsRef = useRef({ x: 0, y: 0, width: 0, height: 0 });

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    selectedCustomerRef.current = selectedCustomer;
  }, [selectedCustomer]);

  useEffect(() => {
    customerPriceListRef.current = customerPriceList;
  }, [customerPriceList]);

  useEffect(() => {
    showStockModalRef.current = showStockModal;
  }, [showStockModal]);

  useEffect(() => {
    showPriceHistoryModalRef.current = showPriceHistoryModal;
  }, [showPriceHistoryModal]);

  useEffect(() => {
    showPurchaseHistoryModalRef.current = showPurchaseHistoryModal;
  }, [showPurchaseHistoryModal]);

  useEffect(() => {
    showLedgerModalRef.current = showLedgerModal;
  }, [showLedgerModal]);

  useEffect(() => {
    showOutstandingModalRef.current = showOutstandingModal;
  }, [showOutstandingModal]);

  function setRowFields(index, patch) {
    setRows((prev) => {
      if (!prev[index]) return prev;
      const next = prev.slice();
      next[index] = { ...next[index], ...patch };
      return next;
    });
  }

  function scrollDropdownIntoView(dropdownClass) {
    requestAnimationFrame(() => {
      const dropdown = document.querySelector("." + dropdownClass);
      const activeItem = dropdown?.querySelector(".active");
      if (activeItem && dropdown) {
        const itemRect = activeItem.getBoundingClientRect();
        const dropdownRect = dropdown.getBoundingClientRect();

        if (itemRect.top < dropdownRect.top) {
          activeItem.scrollIntoView({ block: "start", behavior: "smooth" });
        } else if (itemRect.bottom > dropdownRect.bottom) {
          activeItem.scrollIntoView({ block: "end", behavior: "smooth" });
        }
      }
    });
  }

  function scrollItemDropdownIntoView(rowIndex) {
    requestAnimationFrame(() => {
      const row = rowsRef.current[rowIndex];
      if (row && row.showDropdown) {
        const dropdown = document.querySelector('.item-dropdown[data-row="' + rowIndex + '"]');
        if (dropdown) {
          const activeItem = dropdown.querySelector(".active");
          if (activeItem) {
            const itemRect = activeItem.getBoundingClientRect();
            const dropdownRect = dropdown.getBoundingClientRect();

            if (itemRect.top < dropdownRect.top) {
              activeItem.scrollIntoView({ block: "start", behavior: "smooth" });
            } else if (itemRect.bottom > dropdownRect.bottom) {
              activeItem.scrollIntoView({ block: "end", behavior: "smooth" });
            }
          }
        }
      }
    });
  }

  async function doLogin() {
    try {
      const siteResult = await window.erp.setBaseUrl(siteUrl);
      if (!siteResult?.success) {
        setMsg(siteResult?.error || "❌ Invalid Site URL");
        return;
      }

      await window.erp.login(user, pass);
      setLoggedIn(true);
      if (rememberMe) {
        localStorage.setItem("rememberMe", "true");
        localStorage.setItem("savedUser", user);
        localStorage.setItem("savedPass", pass);
        localStorage.setItem("savedSite", siteUrl);
      } else {
        localStorage.removeItem("rememberMe");
        localStorage.removeItem("savedUser");
        localStorage.removeItem("savedPass");
        localStorage.removeItem("savedSite");
      }
      setBaseUrl(siteUrl.replace(/\/$/, ""));
      setTimeout(async () => {
        await initializeDatabase();
        customerInputRef.current?.focus();
      }, 100);
    } catch (error) {
      setMsg("❌ Login Failed");
    }
  }

  async function initializeDatabase() {
    try {
    await window.localDB.init();
    const itemCount = await window.localDB.getItemsCount();
    const custCount = await window.localDB.getCustomersCount();
    const priceCount = await window.localDB.getPricesCount();
    
    if (itemCount === 0 || custCount === 0 || priceCount === 0) {
        setShowSyncDialog(true);
        setSyncStatus("Initializing...");
        setIsSyncing(true);
        await window.erp.syncDatabase();
      } else {
        await window.erp.startBackgroundSync();
      }
    } catch (error) {
      console.error("Init failed:", error);
    }
  }

  async function manualSync() {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncStatus("Refreshing...");
    try {
      await window.erp.manualSync();
    } catch (error) {
      setSyncStatus("Failed");
      setTimeout(() => {
        setSyncStatus("");
        setIsSyncing(false);
      }, 2000);
    }
  }

  async function resetLocalCache() {
    if (isSyncing) return;
    const confirmed = window.confirm(
      "Reset local cache? This clears IndexedDB and re-syncs all master data."
    );
    if (!confirmed) return;

    setShowSyncDialog(true);
    setSyncStatus("Resetting cache...");
    setIsSyncing(true);
    try {
      const ok = await window.localDB.clearAll();
      if (!ok) throw new Error("Failed to clear IndexedDB");
      await window.localDB.init();
      clearAll();
      await window.erp.syncDatabase();
    } catch (error) {
      console.error("Reset cache failed:", error);
      alert("Reset failed: " + (error?.message || "Unknown error"));
      setSyncStatus("Failed");
      setTimeout(() => {
        setSyncStatus("");
        setShowSyncDialog(false);
        setIsSyncing(false);
      }, 2000);
    }
  }

  function handleCustomerSearch(nextValue) {
    if (customerSearchTimerRef.current) clearTimeout(customerSearchTimerRef.current);

    const query = (typeof nextValue === "string" ? nextValue : customerQuery).trim();
    if (!query) {
      setCustomerResults([]);
      return;
    }

    customerSearchTimerRef.current = setTimeout(async () => {
      try {
        const allCustomers = await window.localDB.searchCustomers(query);
        setCustomerResults(intelligentCustomerSearch(allCustomers || [], query));
        setCustomerIndex(0);
      } catch (error) {
        setCustomerResults([]);
      }
    }, SEARCH_DEBOUNCE_MS);
  }

  function custDown() {
    if (customerIndex < customerResults.length - 1) {
      setCustomerIndex((prev) => prev + 1);
      scrollDropdownIntoView("dropdown");
    }
  }

  function custUp() {
    if (customerIndex > 0) {
      setCustomerIndex((prev) => prev - 1);
      scrollDropdownIntoView("dropdown");
    }
  }

  async function selectCustomer(overrideIndex) {
    const index = typeof overrideIndex === "number" ? overrideIndex : customerIndex;
    const cust = customerResults[index];
    if (!cust) return;

    setCustomerQuery(cust.customer_name);
    setSelectedCustomer(cust);
    setCustomerResults([]);

  try {
      setSelectedCustomer(cust);
      setCustomerPriceList(cust.default_selling_price_list || "Standard Selling");

      setCustomerLedger((prev) => ({ ...prev, loaded: false }));
      setOutstandingBalance((prev) => ({ ...prev, loaded: false }));
      await Promise.all([loadCustomerLedger(), loadOutstandingBalance()]);

      setTimeout(() => focusItem(0), 100);
    } catch (error) {
      console.error(error);
    }
  }

  function clearCustomerSearch() {
    setCustomerQuery("");
    setCustomerResults([]);
    setSelectedCustomer(null);
    setCustomerPriceList("");
  }

  function openErpLink(link) {
    if (!baseUrl) return;
    const cleanBase = baseUrl.replace(/\/$/, "");
    let path = link.path || "";
    if (link.type === "report") {
      path = `query-report/${encodeURIComponent(link.name)}`;
    }
    const url = `${cleanBase}/app/${path}`;
    window.erp.openErpInView(url);
  }

  function closeErpView() {
    if (window?.erp?.closeErpView) {
      window.erp.closeErpView();
    }
  }

  function updateErpViewBounds() {
    const topBar = document.querySelector(".top-bar");
    const leftPanel = document.querySelector(".left-panel");
    const topRect = topBar?.getBoundingClientRect();
    const leftRect = leftPanel?.getBoundingClientRect();

    const x = Math.round(leftRect?.right || 0);
    const y = Math.round(topRect?.bottom || 0);
    const width = Math.max(0, Math.round(window.innerWidth - x));
    const height = Math.max(0, Math.round(window.innerHeight - y));

    const nextBounds = { x, y, width, height };
    const prev = erpViewBoundsRef.current;
    if (
      prev.x !== nextBounds.x ||
      prev.y !== nextBounds.y ||
      prev.width !== nextBounds.width ||
      prev.height !== nextBounds.height
    ) {
      erpViewBoundsRef.current = nextBounds;
      if (window?.erp?.setViewBounds) {
        window.erp.setViewBounds(nextBounds);
      }
    }
  }

  function handleItemSearch(index, nextValue) {
    const row = rowsRef.current[index];
    if (!row) return;

    if (itemSearchTimersRef.current[index]) {
      clearTimeout(itemSearchTimersRef.current[index]);
    }

    const query = (typeof nextValue === "string" ? nextValue : row.item || "").trim();
    if (!query) {
      setRowFields(index, { filteredItems: [], showDropdown: false });
      return;
    }

    itemSearchTimersRef.current[index] = setTimeout(async () => {
      try {
        const allItems = await window.localDB.searchItems(query);
        const filteredItems = intelligentItemSearch(allItems || [], query);
        setRowFields(index, {
          filteredItems,
          activeIndex: 0,
          showDropdown: filteredItems.length > 0
        });
      } catch (error) {
        setRowFields(index, { filteredItems: [], showDropdown: false });
      }
    }, SEARCH_DEBOUNCE_MS);
  }

  function clearItemSearch(index) {
    setRowFields(index, { item: "", filteredItems: [], showDropdown: false, activeIndex: 0 });
  }

  function moveDown(index) {
    const row = rowsRef.current[index];
    if (!row) return;
    if (row.activeIndex < row.filteredItems.length - 1) {
      setRowFields(index, { activeIndex: row.activeIndex + 1 });
      scrollItemDropdownIntoView(index);
    }
  }

  function moveUp(index) {
    const row = rowsRef.current[index];
    if (!row) return;
    if (row.activeIndex > 0) {
      setRowFields(index, { activeIndex: row.activeIndex - 1 });
      scrollItemDropdownIntoView(index);
    }
  }

  function onItemEnter(index) {
    const row = rowsRef.current[index];
    if (!row || !row.showDropdown || !row.filteredItems.length) return;
    selectItem(index);
  }

  async function selectItem(index, overrideItemIndex) {
    const row = rowsRef.current[index];
    if (!row || !row.filteredItems?.length) return;

    const activeIndex = typeof overrideItemIndex === "number" ? overrideItemIndex : row.activeIndex;
    const it = row.filteredItems[activeIndex];
    if (!it || !it.name) return;

    const priceList = customerPriceListRef.current;
    const customerName = selectedCustomerRef.current?.name;
    const rateCacheKey = getItemRateKey(it.name, priceList, customerName);
    const cachedRate = itemRateCacheRef.current.get(rateCacheKey);

    setRowFields(index, {
      item: it.item_name,
      item_code: it.name,
      filteredItems: [],
      showDropdown: false
    });
    focusQty(index);

    try {
      const resolved = await window.localDB.getResolvedPrice(it.name, priceList, customerName);
      if (resolved && !cachedRate) {
        const localRate = Number(resolved.rate) || 0;
        if (localRate > 0) {
          setRowFields(index, {
            rate: localRate,
            rate_with_gst: +(localRate * (1 + (row.gst_percent || 0) / 100)).toFixed(2)
          });
        }
      }
    } catch (error) {
      console.error("Local price lookup failed:", error);
    }

    if (cachedRate) {
      setRowFields(index, {
        rate: cachedRate.rate,
        gst_percent: cachedRate.gst_percent,
        rate_with_gst: cachedRate.rate_with_gst
      });
    }

    setQueriedItem((prev) => ({
      ...(prev || {}),
      item_name: it.item_name,
      item_code: it.name,
      loadingBasic: true,
      loadingHistory: true
    }));

    console.log("\n===========================================");
    console.log("🎯 SELECTING ITEM:", it.name);
    console.log("===========================================");

    try {
      const params = {
        item_code: it.name,
        price_list: priceList,
        customer: customerName
      };

      console.log("📞 Calling getItemRate with:", params);

      const price = await window.erp.getItemRate(params);

      console.log("\n📦 API RESPONSE:");
      console.log("  price_list_rate:", price.price_list_rate);
      console.log("  gst_rate:", price.gst_rate);
      console.log("  item_tax_rate:", price.item_tax_rate);
      console.log("  item_tax_rate type:", typeof price.item_tax_rate);
      console.log("  Full response:", JSON.stringify(price, null, 2));

      const historyKey = getSalesHistoryKey(params.item_code, params.customer);
      const cachedHistory = salesHistoryCacheRef.current.get(historyKey);
      let lastSellingRate = 0;
      if (cachedHistory && cachedHistory.length > 0) {
        lastSellingRate = Number(cachedHistory[0].rate) || 0;
      }

      loadItemDetailsProgressively(index, it.name, cachedHistory, cachedRate?.rate);

      let gstPercent = 0;

      console.log("\n🔍 EXTRACTING GST...");

      if (price.item_tax_rate) {
        console.log("  ✓ item_tax_rate exists");
        console.log("  Value:", price.item_tax_rate);

        try {
          let taxMap;
          if (typeof price.item_tax_rate === "string") {
            console.log("  → Parsing as JSON string");
            taxMap = JSON.parse(price.item_tax_rate);
          } else {
            console.log("  → Already an object");
            taxMap = price.item_tax_rate;
          }

          console.log("  → Parsed tax map:", taxMap);

          if (taxMap && typeof taxMap === "object") {
            let cgst = 0,
              sgst = 0,
              igst = 0;

            for (const [key, value] of Object.entries(taxMap)) {
              console.log(`    • Processing: ${key} = ${value}`);
              const rate = parseFloat(value) || 0;
              const lowerKey = key.toLowerCase();

              if (lowerKey.includes("rcm")) {
                console.log(`      → Skipped (RCM)`);
                continue;
              }

              if (rate <= 0) {
                console.log(`      → Skipped (zero rate)`);
                continue;
              }

              if (lowerKey.includes("igst")) {
                igst = rate;
                console.log(`      → Set IGST = ${rate}%`);
              } else if (lowerKey.includes("cgst")) {
                cgst = rate;
                console.log(`      → Set CGST = ${rate}%`);
              } else if (lowerKey.includes("sgst")) {
                sgst = rate;
                console.log(`      → Set SGST = ${rate}%`);
              }
            }

            if (igst > 0) {
              gstPercent = igst;
              console.log(`  ✅ Using IGST: ${gstPercent}%`);
            } else if (cgst + sgst > 0) {
              gstPercent = cgst + sgst;
              console.log(`  ✅ Using CGST+SGST: ${cgst}% + ${sgst}% = ${gstPercent}%`);
            } else {
              console.log(`  ⚠️  No valid GST found in tax map`);
            }
          } else {
            console.log(`  ⚠️  Tax map is not an object`);
          }
        } catch (e) {
          console.error("  ❌ Error parsing item_tax_rate:", e);
        }
      } else {
        console.log("  ⚠️  item_tax_rate is null/undefined");
      }

      if (!gstPercent && price.gst_rate) {
        gstPercent = Number(price.gst_rate) || 0;
        console.log(`  ✅ Using price.gst_rate: ${gstPercent}%`);
      }

      console.log("\n📊 FINAL GST RATE:", gstPercent, "%");

      let baseRate = lastSellingRate > 0 ? lastSellingRate : Number(price.price_list_rate) || 0;
      const baseRateRounded = +baseRate.toFixed(2);
      console.log("💰 Base Rate:", baseRate);

      const currentRow = rowsRef.current[index];
      const nextRateWithGst = +(baseRateRounded * (1 + gstPercent / 100)).toFixed(2);
      if (
        !currentRow ||
        currentRow.rate !== baseRateRounded ||
        currentRow.gst_percent !== gstPercent ||
        currentRow.rate_with_gst !== nextRateWithGst
      ) {
        setRowFields(index, {
          gst_percent: gstPercent,
          rate: baseRateRounded,
          rate_with_gst: nextRateWithGst
        });
      }

      itemRateCacheRef.current.set(rateCacheKey, {
        rate: baseRateRounded,
        gst_percent: gstPercent,
        rate_with_gst: nextRateWithGst
      });

      console.log("\n✅ ROW VALUES SET:");
      console.log("  row.gst_percent =", gstPercent);
      console.log("  row.rate =", baseRateRounded);
      console.log("  row.rate_with_gst =", +(baseRateRounded * (1 + gstPercent / 100)).toFixed(2));
      console.log("===========================================\n");
    } catch (error) {
      console.error("❌ ERROR:", error);
    }
  }

  async function loadItemDetailsProgressively(rowIndex, itemCode, existingSalesHistory, baseRateUsed) {
    try {
      const customer = selectedCustomerRef.current?.name || null;
      const localStock = await window.localDB.getStockSummary(itemCode);
      if (localStock) {
        setQueriedItem((prev) => ({
          ...(prev || {}),
          item_code: itemCode,
          stock: localStock.stock,
          stock_uom: localStock.stock_uom,
          warehouse: localStock.warehouse
        }));
      }
      const basicInfo = await window.erp.getItemBasicInfo({ item_code: itemCode });

      const gstRate = Number(basicInfo?.gst_rate) || 0;
      const purchasePrice = Number(basicInfo?.purchase_price) || 0;
      const purchasePriceWithGst = purchasePrice * (1 + gstRate / 100);

      setQueriedItem((prev) => ({
        ...(prev || {}),
        ...basicInfo,
        gst_rate: gstRate,
        purchase_price: purchasePrice,
        purchase_price_with_gst: purchasePriceWithGst,
        loadingBasic: false,
        loadingHistory: true
      }));

      console.log(
        `✓ Side Panel - Item ${itemCode}: Purchase=${purchasePrice}, GST=${gstRate}%, With GST=${purchasePriceWithGst}`
      );

      const row = rowsRef.current[rowIndex];
      if (row && row.item_code === itemCode && row.gst_percent === 0 && gstRate > 0) {
        const gstRounded = +gstRate.toFixed(2);
        setRowFields(rowIndex, {
          gst_percent: gstRounded,
          rate_with_gst: +(row.rate * (1 + gstRounded / 100)).toFixed(2)
        });
      }

      const historyKey = getSalesHistoryKey(itemCode, customer);
      const localHistory = await window.localDB.getSalesHistory(itemCode, customer);
      if (localHistory && localHistory.length) {
        salesHistoryCacheRef.current.set(historyKey, localHistory);
        setQueriedItem((prev) => ({
          ...(prev || {}),
          sales_history: localHistory,
          loadingHistory: false
        }));
        if (customer) {
          fetchOtherSalesHistory(itemCode, customer);
        }
        return;
      }

      if (existingSalesHistory) {
        salesHistoryCacheRef.current.set(historyKey, existingSalesHistory);
        setQueriedItem((prev) => ({
          ...(prev || {}),
          sales_history: existingSalesHistory,
          loadingHistory: false
        }));
        await window.localDB.upsertSalesHistory(itemCode, customer, existingSalesHistory);
      } else {
        window.erp
          .getItemSalesHistory({ item_code: itemCode, customer: customer })
          .then(async (salesHistory) => {
            const history = salesHistory?.sales_history || [];
            salesHistoryCacheRef.current.set(historyKey, history);
            await window.localDB.upsertSalesHistory(itemCode, customer, history);

            const lastSellingRate = Number(history[0]?.rate) || 0;
            const rowToUpdate = rowsRef.current[rowIndex];
            if (
              lastSellingRate > 0 &&
              rowToUpdate &&
              rowToUpdate.item_code === itemCode &&
              typeof baseRateUsed === "number" &&
              rowToUpdate.rate === baseRateUsed
            ) {
              const lastSellingRateRounded = +lastSellingRate.toFixed(2);
              setRowFields(rowIndex, {
                rate: lastSellingRateRounded,
                rate_with_gst: +(lastSellingRateRounded * (1 + rowToUpdate.gst_percent / 100)).toFixed(2)
              });
            }

            setQueriedItem((prev) => ({
              ...(prev || {}),
              sales_history: history,
              loadingHistory: false
            }));
          })
          .catch((error) => {
            console.error("Load sales history error:", error);
            setQueriedItem((prev) => {
              if (!prev) return prev;
              return { ...prev, loadingHistory: false };
            });
          });
      }

      if (customer) {
        fetchOtherSalesHistory(itemCode, customer);
      }
    } catch (error) {
      console.error("Load item details error:", error);
      setQueriedItem((prev) => {
        if (!prev) return prev;
        return { ...prev, loadingBasic: false, loadingHistory: false };
      });
    }
  }

  async function fetchOtherSalesHistory(itemCode, currentCustomer) {
    const allKey = getSalesHistoryKey(itemCode, null);
    const cachedAll = salesHistoryCacheRef.current.get(allKey);
    if (cachedAll) {
      const otherSales = cachedAll.filter((sale) => sale.customer !== currentCustomer).slice(0, 5);
      setQueriedItem((prev) => ({
        ...(prev || {}),
        other_sales_history: otherSales
      }));
      return;
    }

    try {
      const localAll = await window.localDB.getSalesHistory(itemCode, null);
      if (localAll && localAll.length) {
        salesHistoryCacheRef.current.set(allKey, localAll);
        const otherSales = localAll.filter((sale) => sale.customer !== currentCustomer).slice(0, 5);
        setQueriedItem((prev) => ({
          ...(prev || {}),
          other_sales_history: otherSales
        }));
        return;
      }
    } catch (error) {
      console.error("Local other sales lookup failed:", error);
    }

    window.erp
      .getItemSalesHistory({ item_code: itemCode, customer: null })
      .then(async (salesHistory) => {
        const history = salesHistory?.sales_history || [];
        salesHistoryCacheRef.current.set(allKey, history);
        await window.localDB.upsertSalesHistory(itemCode, null, history);
        const otherSales = history.filter((sale) => sale.customer !== currentCustomer).slice(0, 5);
        setQueriedItem((prev) => ({
          ...(prev || {}),
          other_sales_history: otherSales
        }));
      })
      .catch((error) => {
        console.error("Load other sales history error:", error);
      });
  }

  function recalculateGST(index, nextRate) {
    const row = rowsRef.current[index];
    if (!row) return;
    const rate = typeof nextRate === "number" ? nextRate : row.rate;
    setRowFields(index, {
      rate,
      rate_with_gst: +(rate * (1 + row.gst_percent / 100)).toFixed(2)
    });
  }

  function removeRow(index) {
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.slice();
      next.splice(index, 1);
      return next;
    });
    setSelectedRowIndex((prev) => {
      const nextIndex = prev >= rowsRef.current.length - 1 ? rowsRef.current.length - 2 : prev;
      return Math.max(nextIndex, 0);
    });
  }

  function focusItem(index) {
    requestAnimationFrame(() => document.querySelectorAll(".item-input")[index]?.focus());
  }

  function focusQty(index) {
    requestAnimationFrame(() =>
      document.querySelectorAll("tbody input[type='number']")[index * 2]?.focus()
    );
  }

  function focusNextRow(index) {
    if (index === rowsRef.current.length - 1) {
      setRows((prev) => [...prev, createRow()]);
    }
    setSelectedRowIndex(index + 1);
    focusItem(index + 1);
  }

  function handleRowClick(index) {
    setSelectedRowIndex(index);
    const row = rowsRef.current[index];
    if (row && row.item_code && showQueryPanel) {
      loadItemDetailsProgressively(index, row.item_code, null, row.rate);
    }
  }

  function toggleQueryPanel() {
    setShowQueryPanel((prev) => {
      const next = !prev;
      if (!next) setQueriedItem(null);
      return next;
    });
  }

  function clearAll() {
    clearCustomerSearch();
    setRows([createRow()]);
    setQueriedItem(null);
    setSelectedRowIndex(0);
    setTimeout(() => customerInputRef.current?.focus(), 0);
  }

  async function saveOrder() {
    if (!selectedCustomer) {
      alert("⚠️ Select customer");
      return;
    }

    const items = rows
      .filter((r) => r.item_code && r.qty > 0)
      .map((r) => ({ item_code: r.item_code, qty: r.qty, rate: r.rate }));

    if (items.length === 0) {
      alert("⚠️ Add items");
      return;
    }

    try {
      const saved = await window.erp.saveSalesOrder({
        customer: selectedCustomer.name,
        selling_price_list: customerPriceList,
        items
      });

      alert(`✅ Saved!\n${saved.name}\nTotal: ₹${saved.grand_total}`);
      clearAll();
    } catch (error) {
      alert("❌ Failed: " + error.message);
    }
  }

  function openLedger() {
    if (!selectedCustomer) return;
    setShowLedgerModal(true);
  }

  function openOutstanding() {
    if (!selectedCustomer) return;
    setShowOutstandingModal(true);
  }

  function printStock() {
    const printWindow = window.open("", "_blank");
    const table = document.getElementById("stock-print-table");
    const companySuffix = companyName ? ` - ${companyName}` : "";
    const companyLine = companyName ? `<p>Company: ${companyName}</p>` : "";

    printWindow.document.write(`
      <html>
        <head>
          <title>Stock Report${companySuffix}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h2 { text-align: center; margin-bottom: 20px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #2563eb; color: white; }
            .text-right { text-align: right; }
            @media print { button { display: none; } }
          </style>
        </head>
        <body>
          <h2>Stock Report${companySuffix}</h2>
          ${companyLine}
          ${table.outerHTML}
        </body>
      </html>
    `);

    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  }

  function printLedger() {
    const printWindow = window.open("", "_blank");
    const table = document.getElementById("ledger-print-table");
    const companySuffix = companyName ? ` - ${companyName}` : "";
    const companyTitle = companyName || "Company";
    const customerTitle = selectedCustomer?.customer_name || "";

    printWindow.document.write(`
      <html>
        <head>
          <title>Customer Ledger - ${selectedCustomer?.customer_name}${companySuffix}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h2 { text-align: center; margin-bottom: 6px; }
            .letterhead { text-align: center; margin-bottom: 16px; }
            .letterhead .company { font-size: 22px; font-weight: bold; }
            .letterhead .customer { font-size: 12px; color: #475569; margin-top: 4px; }
            .letterhead .meta { font-size: 12px; margin-top: 4px; color: #475569; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #ddd; padding: 8px; }
            th { background-color: #2563eb; color: white; }
            .text-right { text-align: right; }
            .debit { color: #dc2626; }
            .credit { color: #10b981; }
            tfoot { background-color: #f8fafc; font-weight: bold; }
            @media print { button { display: none; } }
          </style>
        </head>
        <body>
          <div class="letterhead">
            <div class="company">${companyTitle}</div>
            <div class="customer">${customerTitle}</div>
            <div class="meta">Customer Ledger</div>
            <div class="meta">Period: ${formatDate(customerLedger.fromDate)} to ${formatDate(
              customerLedger.toDate
            )}</div>
          </div>
          ${table.outerHTML}
        </body>
      </html>
    `);

    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  }

  function printOutstanding() {
    const printWindow = window.open("", "_blank");
    const table = document.getElementById("outstanding-print-table");
    const companySuffix = companyName ? ` - ${companyName}` : "";
    const companyTitle = companyName || "Company";
    const customerTitle = selectedCustomer?.customer_name || "";

    printWindow.document.write(`
      <html>
        <head>
          <title>Outstanding Receivables - ${selectedCustomer?.customer_name}${companySuffix}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h2 { text-align: center; margin-bottom: 6px; }
            .letterhead { text-align: center; margin-bottom: 16px; }
            .letterhead .company { font-size: 22px; font-weight: bold; }
            .letterhead .customer { font-size: 12px; color: #475569; margin-top: 4px; }
            .letterhead .meta { font-size: 12px; margin-top: 4px; color: #475569; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #ddd; padding: 8px; }
            th { background-color: #2563eb; color: white; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            tfoot { background-color: #f8fafc; font-weight: bold; }
            @media print { button { display: none; } }
          </style>
        </head>
        <body>
          <div class="letterhead">
            <div class="company">${companyTitle}</div>
            <div class="customer">${customerTitle}</div>
            <div class="meta">Outstanding Receivables</div>
            <div class="meta">As of: ${formatDate(new Date().toISOString())}</div>
          </div>
          ${table.outerHTML}
        </body>
      </html>
    `);

    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  }

  function handleStockSearchInput() {
    setShowStockDropdown(true);
    setStockDropdownIndex(0);
  }

  function moveStockDropdownDown() {
    if (stockDropdownIndex < filteredStockItems.length - 1) {
      setStockDropdownIndex((prev) => prev + 1);
    }
  }

  function moveStockDropdownUp() {
    if (stockDropdownIndex > 0) {
      setStockDropdownIndex((prev) => prev - 1);
    }
  }

  function selectStockDropdownItem(overrideIndex) {
    const index = typeof overrideIndex === "number" ? overrideIndex : stockDropdownIndex;
    if (filteredStockItems.length > 0) {
      setStockData((prev) => ({ ...prev, searchQuery: filteredStockItems[index] }));
      setShowStockDropdown(false);
    }
  }

  function clearStockSearch() {
    setStockData((prev) => ({ ...prev, searchQuery: "" }));
    setShowStockDropdown(false);
  }

  function handlePriceSearchInput() {
    setShowPriceDropdown(true);
    setPriceDropdownIndex(0);
  }

  function movePriceDropdownDown() {
    if (priceDropdownIndex < filteredPriceItems.length - 1) {
      setPriceDropdownIndex((prev) => prev + 1);
    }
  }

  function movePriceDropdownUp() {
    if (priceDropdownIndex > 0) {
      setPriceDropdownIndex((prev) => prev - 1);
    }
  }

  function selectPriceDropdownItem(overrideIndex) {
    const index = typeof overrideIndex === "number" ? overrideIndex : priceDropdownIndex;
    if (filteredPriceItems.length > 0) {
      setPriceHistoryData((prev) => ({ ...prev, searchQuery: filteredPriceItems[index] }));
      setShowPriceDropdown(false);
    }
  }

  function clearPriceSearch() {
    setPriceHistoryData((prev) => ({ ...prev, searchQuery: "" }));
    setShowPriceDropdown(false);
  }

  function handlePurchaseSearchInput() {
    setShowPurchaseDropdown(true);
    setPurchaseDropdownIndex(0);
  }

  function movePurchaseDropdownDown() {
    if (purchaseDropdownIndex < filteredPurchaseItems.length - 1) {
      setPurchaseDropdownIndex((prev) => prev + 1);
    }
  }

  function movePurchaseDropdownUp() {
    if (purchaseDropdownIndex > 0) {
      setPurchaseDropdownIndex((prev) => prev - 1);
    }
  }

  function selectPurchaseDropdownItem(overrideIndex) {
    const index = typeof overrideIndex === "number" ? overrideIndex : purchaseDropdownIndex;
    if (filteredPurchaseItems.length > 0) {
      setPurchaseHistoryData((prev) => ({
        ...prev,
        searchQuery: filteredPurchaseItems[index]
      }));
      setShowPurchaseDropdown(false);
    }
  }

  function clearPurchaseSearch() {
    setPurchaseHistoryData((prev) => ({ ...prev, searchQuery: "" }));
    setShowPurchaseDropdown(false);
  }

  async function loadCustomerLedger() {
    if (!selectedCustomerRef.current) return;
    setCustomerLedger((prev) => ({ ...prev, loading: true }));
    try {
      const data = await window.erp.getCustomerLedger(
        selectedCustomerRef.current.name,
        customerLedger.fromDate,
        customerLedger.toDate
      );
      setCustomerLedger((prev) => ({ ...prev, entries: data, loaded: true }));
    } catch (error) {
      alert("Failed to load ledger");
    } finally {
      setCustomerLedger((prev) => ({ ...prev, loading: false }));
    }
  }

  async function loadOutstandingBalance() {
    if (!selectedCustomerRef.current) return;
    setOutstandingBalance((prev) => ({ ...prev, loading: true }));
    try {
      const data = await window.erp.getOutstandingBalance(selectedCustomerRef.current.name);
      setOutstandingBalance((prev) => ({ ...prev, invoices: data, loaded: true }));
    } catch (error) {
      alert("Failed to load outstanding");
    } finally {
      setOutstandingBalance((prev) => ({ ...prev, loading: false }));
    }
  }

  async function loadStockData() {
    setStockData((prev) => ({ ...prev, loading: true }));
    try {
      const localStock = await window.localDB.getAllStockSnapshot();
      if (localStock && localStock.length) {
        const mapped = localStock.map((row) => ({
          item_code: row.item_code,
          item_name: row.item_name || row.item_code,
          warehouse: row.warehouse,
          qty: Number(row.actual_qty) || 0,
          uom: row.uom || "Nos"
        }));
        setStockData((prev) => ({ ...prev, items: mapped }));
      }
    } catch (error) {
      console.error("Local stock lookup failed:", error);
    }
    try {
      const data = await window.erp.getAllStock();
      setStockData((prev) => ({ ...prev, items: data }));
      if (data && data.length) {
        await window.localDB.upsertStock(
          data.map((row) => ({
            item_code: row.item_code,
            item_name: row.item_name,
            warehouse: row.warehouse,
            actual_qty: row.qty,
            uom: row.uom,
            modified: new Date().toISOString()
          }))
        );
      }
    } catch (error) {
      alert("Failed to load stock");
    } finally {
      setStockData((prev) => ({ ...prev, loading: false }));
    }
  }

  async function loadPriceHistory() {
    setPriceHistoryData((prev) => ({ ...prev, loading: true }));
    try {
      const local = await window.localDB.getPriceHistory();
      if (local && local.length) {
        setPriceHistoryData((prev) => ({ ...prev, sales: local }));
      }
    } catch (error) {
      console.error("Local price history lookup failed:", error);
    }
    try {
      const data = await window.erp.getPriceHistory();
      setPriceHistoryData((prev) => ({ ...prev, sales: data }));
      await window.localDB.upsertPriceHistory(data || []);
    } catch (error) {
      alert("Failed to load prices");
    } finally {
      setPriceHistoryData((prev) => ({ ...prev, loading: false }));
    }
  }

  async function loadPurchaseHistory() {
    setPurchaseHistoryData((prev) => ({ ...prev, loading: true }));
    try {
      const local = await window.localDB.getPurchaseHistory();
      if (local && local.length) {
        setPurchaseHistoryData((prev) => ({ ...prev, purchases: local }));
      }
    } catch (error) {
      console.error("Local purchase history lookup failed:", error);
    }
    try {
      const data = await window.erp.getPurchaseHistory();
      setPurchaseHistoryData((prev) => ({ ...prev, purchases: data }));
      await window.localDB.upsertPurchaseHistory(data || []);
    } catch (error) {
      alert("Failed to load purchases");
    } finally {
      setPurchaseHistoryData((prev) => ({ ...prev, loading: false }));
    }
  }

  const showCustomerDropdown = customerQuery && !selectedCustomer && customerResults.length > 0;

  const validItemsCount = useMemo(
    () => rows.filter((r) => r.item_code && r.qty > 0).length,
    [rows]
  );

  const itemsTotal = useMemo(
    () => rows.reduce((sum, r) => sum + (r.qty || 0) * (r.rate_with_gst || 0), 0),
    [rows]
  );

  const stockClass = useMemo(() => {
    if (!queriedItem) return "";
    const stock = queriedItem.stock || 0;
    if (stock > 50) return "high";
    if (stock > 10) return "medium";
    return "low";
  }, [queriedItem]);

  const avgSalePrice = useMemo(() => {
    if (!queriedItem?.sales_history?.length) return 0;
    return (
      queriedItem.sales_history.reduce((sum, sale) => sum + sale.rate, 0) /
      queriedItem.sales_history.length
    );
  }, [queriedItem]);

  const lowestSalePrice = useMemo(() => {
    if (!queriedItem?.sales_history?.length) return 0;
    return Math.min(...queriedItem.sales_history.map((s) => s.rate));
  }, [queriedItem]);

  const highestSalePrice = useMemo(() => {
    if (!queriedItem?.sales_history?.length) return 0;
    return Math.max(...queriedItem.sales_history.map((s) => s.rate));
  }, [queriedItem]);

  const marginPercent = useMemo(() => {
    if (!queriedItem || !avgSalePrice) return 0;
    const purchase = queriedItem.purchase_price || 0;
    if (purchase === 0) return 0;
    return ((avgSalePrice - purchase) / purchase) * 100;
  }, [queriedItem, avgSalePrice]);

  const marginClass = useMemo(() => {
    const margin = marginPercent;
    if (margin > 30) return "high";
    if (margin > 15) return "medium";
    return "low";
  }, [marginPercent]);

  const uniqueWarehouses = useMemo(
    () => [...new Set(stockData.items.map((i) => i.warehouse))].sort(),
    [stockData.items]
  );

  const uniqueStockItems = useMemo(
    () => [...new Set(stockData.items.map((i) => i.item_code))].sort(),
    [stockData.items]
  );

  const filteredStockItems = useMemo(() => {
    if (!stockData.searchQuery) return uniqueStockItems;
    const query = stockData.searchQuery.toLowerCase();
    return uniqueStockItems
      .filter((item) => item.toLowerCase().includes(query))
      .slice(0, 100);
  }, [stockData.searchQuery, uniqueStockItems]);

  const filteredStockData = useMemo(() => {
    let filtered = stockData.items;
    if (stockData.warehouseFilter) {
      filtered = filtered.filter((item) => item.warehouse === stockData.warehouseFilter);
    }
    if (stockData.searchQuery) {
      const query = stockData.searchQuery.toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.item_code.toLowerCase().includes(query) ||
          item.item_name.toLowerCase().includes(query)
      );
    }
    return filtered;
  }, [stockData.items, stockData.searchQuery, stockData.warehouseFilter]);

  function getStockClass(qty) {
    if (qty > 50) return "high";
    if (qty > 10) return "medium";
    return "low";
  }

  const uniquePriceHistoryItems = useMemo(
    () => [...new Set(priceHistoryData.sales.map((s) => s.item_code))].sort(),
    [priceHistoryData.sales]
  );

  const filteredPriceItems = useMemo(() => {
    if (!priceHistoryData.searchQuery) return uniquePriceHistoryItems;
    const query = priceHistoryData.searchQuery.toLowerCase();
    return uniquePriceHistoryItems
      .filter((item) => item.toLowerCase().includes(query))
      .slice(0, 100);
  }, [priceHistoryData.searchQuery, uniquePriceHistoryItems]);

  const filteredPriceHistory = useMemo(() => {
    let filtered = priceHistoryData.sales;
    if (priceHistoryData.searchQuery) {
      const query = priceHistoryData.searchQuery.toLowerCase();
      filtered = filtered.filter(
        (sale) =>
          sale.item_code.toLowerCase().includes(query) ||
          sale.item_name.toLowerCase().includes(query) ||
          sale.customer.toLowerCase().includes(query)
      );
    }
    return filtered;
  }, [priceHistoryData.sales, priceHistoryData.searchQuery]);

  const uniquePurchaseHistoryItems = useMemo(
    () => [...new Set(purchaseHistoryData.purchases.map((p) => p.item_code))].sort(),
    [purchaseHistoryData.purchases]
  );

  const filteredPurchaseItems = useMemo(() => {
    if (!purchaseHistoryData.searchQuery) return uniquePurchaseHistoryItems;
    const query = purchaseHistoryData.searchQuery.toLowerCase();
    return uniquePurchaseHistoryItems
      .filter((item) => item.toLowerCase().includes(query))
      .slice(0, 100);
  }, [purchaseHistoryData.searchQuery, uniquePurchaseHistoryItems]);

  const filteredPurchaseHistory = useMemo(() => {
    let filtered = purchaseHistoryData.purchases;
    if (purchaseHistoryData.searchQuery) {
      const query = purchaseHistoryData.searchQuery.toLowerCase();
      filtered = filtered.filter(
        (purchase) =>
          purchase.item_code.toLowerCase().includes(query) ||
          purchase.item_name.toLowerCase().includes(query) ||
          purchase.supplier.toLowerCase().includes(query)
      );
    }
    return filtered;
  }, [purchaseHistoryData.purchases, purchaseHistoryData.searchQuery]);

  const ledgerTotalDebit = useMemo(
    () => customerLedger.entries.reduce((sum, entry) => sum + entry.debit, 0),
    [customerLedger.entries]
  );

  const ledgerTotalCredit = useMemo(
    () => customerLedger.entries.reduce((sum, entry) => sum + entry.credit, 0),
    [customerLedger.entries]
  );

  const ledgerBalance = useMemo(() => ledgerTotalDebit - ledgerTotalCredit, [ledgerTotalDebit, ledgerTotalCredit]);

  const outstandingTotals = useMemo(
    () =>
      outstandingBalance.invoices.reduce(
        (totals, inv) => ({
          invoiced: totals.invoiced + inv.invoiced_amount,
          paid: totals.paid + inv.paid_amount,
          outstanding: totals.outstanding + inv.outstanding_amount
        }),
        { invoiced: 0, paid: 0, outstanding: 0 }
      ),
    [outstandingBalance.invoices]
  );

  useEffect(() => {
    const clickHandler = (e) => {
      if (!e.target.closest(".search-with-dropdown")) {
        setShowStockDropdown(false);
        setShowPriceDropdown(false);
        setShowPurchaseDropdown(false);
      }
    };
    document.addEventListener("click", clickHandler);
    return () => {
      document.removeEventListener("click", clickHandler);
    };
  }, []);

  useEffect(() => {
    if (showLedgerModal && !customerLedger.loaded) loadCustomerLedger();
  }, [showLedgerModal, customerLedger.loaded]);

  useEffect(() => {
    if (showOutstandingModal && !outstandingBalance.loaded) loadOutstandingBalance();
  }, [showOutstandingModal, outstandingBalance.loaded]);

  useEffect(() => {
    if (showStockModal && stockData.items.length === 0) loadStockData();
  }, [showStockModal, stockData.items.length]);

  useEffect(() => {
    if (showPriceHistoryModal && priceHistoryData.sales.length === 0) loadPriceHistory();
  }, [showPriceHistoryModal, priceHistoryData.sales.length]);

  useEffect(() => {
    if (showPurchaseHistoryModal && purchaseHistoryData.purchases.length === 0) loadPurchaseHistory();
  }, [showPurchaseHistoryModal, purchaseHistoryData.purchases.length]);

  useEffect(() => {
    window.erp
      .getBaseUrl()
      .then((url) => {
        setBaseUrl(url);
      })
      .catch(() => {
        setBaseUrl("");
      });

    window.erp
      .getCompany()
      .then((company) => {
        setCompanyName(company || "");
      })
      .catch(() => {
        setCompanyName("");
      });

    try {
      const saved = localStorage.getItem("rememberMe") === "true";
      if (saved) {
        setRememberMe(true);
        setUser(localStorage.getItem("savedUser") || "");
        setPass(localStorage.getItem("savedPass") || "");
        setSiteUrl(localStorage.getItem("savedSite") || "");
      }
    } catch (e) {
      // Ignore storage errors in restricted environments
    }

    updateErpViewBounds();
    window.addEventListener("resize", updateErpViewBounds);

    window.erp.onSyncProgress((data) => {
      setIsSyncing(true);
      setSyncStatus(data.message || "Syncing...");
      if (data.count) setSyncProgress(Math.min(90, data.count / 50));
    });

    window.erp.onSyncComplete(() => {
      setSyncStatus("✅ Complete");
      setSyncProgress(100);
      setIsSyncing(false);
      setTimeout(() => {
        setSyncStatus("");
        setShowSyncDialog(false);
        setSyncProgress(0);
      }, 2000);
    });

    const keyHandler = (e) => {
      if (e.key === "Escape") {
        if (
          showStockModalRef.current ||
          showPriceHistoryModalRef.current ||
          showPurchaseHistoryModalRef.current ||
          showLedgerModalRef.current ||
          showOutstandingModalRef.current
        ) {
          setShowStockModal(false);
          setShowPriceHistoryModal(false);
          setShowPurchaseHistoryModal(false);
          setShowLedgerModal(false);
          setShowOutstandingModal(false);
          return;
        }
        clearAll();
      }
      if (e.ctrlKey && e.key === "s") {
        e.preventDefault();
        saveOrder();
      }
      if (e.ctrlKey && e.key === "r") {
        e.preventDefault();
        manualSync();
      }
      if (e.ctrlKey && e.key === "1") {
        e.preventDefault();
        setShowStockModal(true);
      }
      if (e.ctrlKey && e.key === "2") {
        e.preventDefault();
        setShowPriceHistoryModal(true);
      }
      if (e.ctrlKey && e.key === "3") {
        e.preventDefault();
        setShowPurchaseHistoryModal(true);
      }
    };
    window.addEventListener("keydown", keyHandler);

    return () => {
      window.erp.stopBackgroundSync();
      window.removeEventListener("resize", updateErpViewBounds);
      window.removeEventListener("keydown", keyHandler);
    };
  }, []);

  return (
    <>
      {!loggedIn ? (
        <div className="login-screen">
          <div className="login-box">
            <div className="login-header">
              <div className="logo">📊</div>
              <h2>ERPNext Sales Order</h2>
            </div>
            <div className="login-form">
              <input
                value={siteUrl}
                placeholder="https://your-erpnext-site.com"
                onChange={(e) => setSiteUrl(e.target.value)}
                onKeyUp={(e) => e.key === "Enter" && doLogin()}
              />
              <input
                value={user}
                placeholder="API Key"
                onChange={(e) => setUser(e.target.value)}
                onKeyUp={(e) => e.key === "Enter" && doLogin()}
              />
              <input
                value={pass}
                type="password"
                placeholder="API Secret"
                onChange={(e) => setPass(e.target.value)}
                onKeyUp={(e) => e.key === "Enter" && doLogin()}
              />
              <label className="remember-row">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me</span>
              </label>
              <button onClick={doLogin} className="btn-login">
                Sign In →
              </button>
              {msg && <p className="error-msg">{msg}</p>}
            </div>
          </div>
        </div>
      ) : (
        <div className="app-fullscreen">
          {showSyncDialog && (
            <div className="sync-overlay">
              <div className="sync-dialog">
                <div className="sync-icon">📦</div>
                <h2>Setting Up Database</h2>
                <p>{syncStatus}</p>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${syncProgress}%` }} />
                </div>
              </div>
            </div>
          )}

          <header className="top-bar">
            <div className="brand">
              <span className="brand-icon">📊</span>
              <h1>Sales Order</h1>
            </div>
            <div className="header-actions">
              <div className="status-badge">● ONLINE</div>
              {isSyncing && !showSyncDialog && <span className="sync-badge">{syncStatus}</span>}
              {!isSyncing && (
                <button onClick={manualSync} className="btn-icon" title="Refresh (Ctrl+R)">
                  🔄
                </button>
              )}
              <button onClick={resetLocalCache} className="btn-icon" title="Reset local cache">
                DB
              </button>
              <button onClick={toggleQueryPanel} className="btn-toggle">
                {showQueryPanel ? "◀" : "▶"}
              </button>
            </div>
          </header>

          <div className="main-content">
            <aside className="left-panel">
              <div className="card quick-links">
                <div className="section-header">
                  <h3>Quick Links</h3>
                  <button
                    className="btn-sm quick-link-btn"
                    onClick={closeErpView}
                    title="Back to Sales Order (Ctrl+Shift+B)"
                  >
                    ⟵ Back
                  </button>
                </div>
                <div className="quick-links-grid">
                  {QUICK_LINK_SECTIONS.map((section) => (
                    <div key={section.title} className="quick-links-group">
                      <div className="quick-links-title">{section.title}</div>
                      <div className="quick-links-buttons">
                        {section.links.map((link) => (
                          <button
                            key={link.label}
                            className="btn-sm quick-link-btn"
                            onClick={() => openErpLink(link)}
                          >
                            {link.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </aside>

            <div className="order-section">
              <section className="card customer-section">
                <div className="section-header">
                  <label>Customer</label>
                  {selectedCustomer && <span className="badge-sm success">✓</span>}
                </div>
                <div className="search-box">
                  <input
                    ref={customerInputRef}
                    value={customerQuery}
                    placeholder="Search customer..."
                    onChange={(e) => {
                      setCustomerQuery(e.target.value);
                      handleCustomerSearch(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        custDown();
                      }
                      if (e.key === "ArrowUp") {
                        e.preventDefault();
                        custUp();
                      }
                      if (e.key === "Enter") {
                        e.preventDefault();
                        selectCustomer();
                      }
                      if (e.key === "Escape") clearCustomerSearch();
                    }}
                    className="search-input"
                  />
                  {customerQuery && !selectedCustomer && (
                    <span className="clear-btn" onClick={clearCustomerSearch}>
                      ✕
                    </span>
                  )}
                </div>

                {showCustomerDropdown && (
                  <ul className="dropdown">
                    {customerResults.map((c, i) => (
                      <li
                        key={c.name}
                        className={i === customerIndex ? "active" : ""}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setCustomerIndex(i);
                          selectCustomer(i);
                        }}
                        onMouseEnter={() => setCustomerIndex(i)}
                      >
                        <div className="cust-name">{c.customer_name}</div>
                        {c.address && <div className="cust-meta">📍 {truncate(c.address, 40)}</div>}
                        {c.gstin && <div className="cust-meta">{c.gstin}</div>}
                      </li>
                    ))}
                  </ul>
                )}

              {selectedCustomer && (
                <div className="customer-info">
                  <span className="info-label">GSTIN:</span>
                  <span className="info-value">{selectedCustomer.gstin || "N/A"}</span>
                  <span className="info-label">Price:</span>
                  <span className="info-value">{customerPriceList}</span>
                </div>
              )}
            </section>

              <section className="card items-section">
                <div className="section-header">
                  <h3>Items</h3>
                  <div className="header-btns">
                    <button onClick={() => setShowStockModal(true)} className="btn-sm" title="Ctrl+1">
                      📦 Stock
                    </button>
                    <button onClick={() => setShowPriceHistoryModal(true)} className="btn-sm" title="Ctrl+2">
                      💰 Prices
                    </button>
                    <button
                      onClick={() => setShowPurchaseHistoryModal(true)}
                      className="btn-sm"
                      title="Ctrl+3"
                    >
                      📊 Purchase
                    </button>
                  </div>
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th style={{ width: "35%" }}>Item</th>
                        <th style={{ width: "10%" }}>Qty</th>
                        <th style={{ width: "13%" }}>Rate</th>
                        <th style={{ width: "8%" }}>GST%</th>
                        <th style={{ width: "14%" }}>+GST</th>
                        <th style={{ width: "15%" }}>Amt</th>
                        <th style={{ width: "5%" }} />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, index) => (
                        <tr
                          key={index}
                          data-row-index={index}
                          className={`${selectedRowIndex === index ? "active" : ""} ${
                            row.item_code ? "filled" : ""
                          }`.trim()}
                          onClick={() => handleRowClick(index)}
                        >
                          <td className="item-cell">
                            <input
                              className="item-input"
                              value={row.item}
                              placeholder="Search..."
                              onChange={(e) => {
                                setRowFields(index, { item: e.target.value });
                                handleItemSearch(index, e.target.value);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "ArrowDown") {
                                  e.preventDefault();
                                  moveDown(index);
                                }
                                if (e.key === "ArrowUp") {
                                  e.preventDefault();
                                  moveUp(index);
                                }
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  onItemEnter(index);
                                }
                                if (e.key === "Escape") clearItemSearch(index);
                              }}
                              onFocus={() => handleRowClick(index)}
                            />
                            {row.showDropdown && row.filteredItems.length > 0 && (
                              <ul className="dropdown item-dropdown" data-row={index}>
                                {row.filteredItems.map((it, i) => (
                                  <li
                                    key={it.name}
                                    className={i === row.activeIndex ? "active" : ""}
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      setRowFields(index, { activeIndex: i });
                                      selectItem(index, i);
                                    }}
                                    onMouseEnter={() => setRowFields(index, { activeIndex: i })}
                                  >
                                    {it.item_name}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              value={row.qty ?? ""}
                              onChange={(e) => {
                                const value = e.target.value;
                                setRowFields(index, { qty: value === "" ? null : Number(value) });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  focusNextRow(index);
                                }
                              }}
                              onFocus={() => handleRowClick(index)}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={row.rate ?? ""}
                              onChange={(e) => {
                                const value = e.target.value;
                                const rate = value === "" ? 0 : Number(value);
                                recalculateGST(index, rate);
                              }}
                              onFocus={() => handleRowClick(index)}
                            />
                          </td>
                          <td className="text-center">
                            <span className="badge-sm">{formatPercent(row.gst_percent)}%</span>
                          </td>
                          <td className="text-right">₹{formatMoney(row.rate_with_gst)}</td>
                          <td className="text-right strong">
                            ₹{formatMoney((row.qty || 0) * (row.rate_with_gst || 0))}
                          </td>
                          <td className="text-center">
                            {rows.length > 1 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeRow(index);
                                }}
                                className="btn-xs"
                                title="Remove"
                              >
                                ✕
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <footer className="card total-bar">
                <div className="totals">
                  <div className="total-item">
                    <span className="label">Items</span>
                    <span className="value">{validItemsCount}</span>
                  </div>
                  <div className="total-item grand">
                    <span className="label">Total</span>
                    <span className="value">₹{itemsTotal.toFixed(2)}</span>
                  </div>
                </div>
                <div className="actions">
                  <button onClick={saveOrder} className="btn-primary">
                    💾 Save
                  </button>
                  <button onClick={clearAll} className="btn-secondary">
                    🔄 Clear
                  </button>
                </div>
              </footer>
            </div>

            {showQueryPanel && (
              <div className="query-panel">
                {!queriedItem ? (
                  <div className="empty-panel">
                    <div className="empty-icon">📋</div>
                    <p>Select item for details</p>
                  </div>
                ) : (
                  <div className="query-content">
                    <div className="query-header">
                      <h3>{queriedItem.item_name}</h3>
                      <button onClick={toggleQueryPanel} className="btn-close">
                        ✕
                      </button>
                    </div>

                    <div className="query-body">
                      {queriedItem.loadingBasic && <div className="loading">⏳ Loading...</div>}

                      {!queriedItem.loadingBasic && queriedItem.stock !== undefined && (
                        <>
                          <div className="detail-box">
                            <h4>📦 Stock</h4>
                            <div className="detail-row">
                              <span>Code:</span>
                              <span>{queriedItem.item_code}</span>
                            </div>
                            <div className="detail-row">
                              <span>Stock:</span>
                              <span className={`stock ${stockClass}`}>
                                {queriedItem.stock?.toFixed(2)} {queriedItem.stock_uom}
                              </span>
                            </div>
                            <div className="detail-row">
                              <span>Warehouse:</span>
                              <span>{queriedItem.warehouse}</span>
                            </div>
                          </div>

                          <div className="detail-box">
                            <h4>💰 Purchase</h4>
                            <div className="detail-row">
                              <span>Ex GST:</span>
                              <span className="price">₹{queriedItem.purchase_price?.toFixed(2)}</span>
                            </div>
                            <div className="detail-row">
                              <span>Inc GST:</span>
                              <span className="price">
                                ₹{queriedItem.purchase_price_with_gst?.toFixed(2)}
                              </span>
                            </div>
                            <div className="detail-row">
                              <span>GST:</span>
                              <span>{queriedItem.gst_rate?.toFixed(1)}%</span>
                            </div>
                          </div>
                        </>
                      )}

                      {queriedItem.loadingHistory && <div className="loading">⏳ Loading sales...</div>}

                      {!queriedItem.loadingHistory && queriedItem.sales_history !== undefined && (
                        <div className="detail-box">
                          <h4>📊 Last 5 Sales</h4>
                          {queriedItem.sales_history && queriedItem.sales_history.length ? (
                            <>
                              {queriedItem.sales_history.map((sale, idx) => (
                                <div key={idx} className="sale-row">
                                  <span>{formatDate(sale.date)}</span>
                                  <span>Qty: {sale.qty}</span>
                                  <span className="price">₹{sale.rate.toFixed(2)}</span>
                                </div>
                              ))}
                              <div className="detail-box">
                                <div className="detail-row">
                                  <span>Avg:</span>
                                  <span>₹{avgSalePrice.toFixed(2)}</span>
                                </div>
                                <div className="detail-row">
                                  <span>Margin:</span>
                                  <span className={marginClass}>{marginPercent.toFixed(1)}%</span>
                                </div>
                              </div>
                            </>
                          ) : (
                            <div className="no-data">No sales history</div>
                          )}
                          <div className="detail-box">
                            <h4>👥 Other Customers</h4>
                            {queriedItem.other_sales_history && queriedItem.other_sales_history.length ? (
                              <>
                                {queriedItem.other_sales_history.map((sale, idx) => (
                                  <div key={idx} className="sale-row">
                                    <span>{formatDate(sale.date)}</span>
                                    <span>{truncate(sale.customer, 18)}</span>
                                    <span className="price">₹{sale.rate.toFixed(2)}</span>
                                  </div>
                                ))}
                              </>
                            ) : (
                              <div className="no-data">No other sales</div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {selectedCustomer && (
            <div className="customer-info-panel">
              <div className="panel-header">{selectedCustomer.customer_name}</div>
              <div className="panel-actions">
                <button onClick={openLedger} className="btn-panel">
                  📒 Ledger
                </button>
                <button onClick={openOutstanding} className="btn-panel">
                  💰 Outstanding
                </button>
              </div>
            </div>
          )}

          {showStockModal && (
            <div className="modal-overlay" onClick={() => setShowStockModal(false)}>
              <div className="modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>📦 Stock</h2>
                  <div className="modal-header-actions">
                    <button onClick={printStock} className="btn-print">
                      🖨️ Print
                    </button>
                    <button onClick={() => setShowStockModal(false)} className="btn-close">
                      ✕
                    </button>
                  </div>
                </div>
                <div className="modal-body">
                  {stockData.loading ? (
                    <div className="loading">Loading...</div>
                  ) : (
                    <>
                      <div className="modal-filters">
                        <div className="search-with-dropdown">
                          <input
                            value={stockData.searchQuery}
                            onChange={(e) =>
                              setStockData((prev) => ({ ...prev, searchQuery: e.target.value }))
                            }
                            onInput={handleStockSearchInput}
                            onFocus={() => setShowStockDropdown(true)}
                            onKeyDown={(e) => {
                              if (e.key === "ArrowDown") {
                                e.preventDefault();
                                moveStockDropdownDown();
                              }
                              if (e.key === "ArrowUp") {
                                e.preventDefault();
                                moveStockDropdownUp();
                              }
                              if (e.key === "Enter") {
                                e.preventDefault();
                                selectStockDropdownItem();
                              }
                            }}
                            placeholder="Search or select item..."
                            className="filter-input"
                          />
                          {stockData.searchQuery && (
                            <button onClick={clearStockSearch} className="clear-search-btn">
                              ✕
                            </button>
                          )}
                          {showStockDropdown && filteredStockItems.length > 0 && (
                            <div className="search-dropdown">
                              {filteredStockItems.map((item, idx) => (
                                <div
                                  key={item}
                                  className={`dropdown-item ${
                                    idx === stockDropdownIndex ? "active" : ""
                                  }`}
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setStockDropdownIndex(idx);
                                    selectStockDropdownItem(idx);
                                  }}
                                  onMouseEnter={() => setStockDropdownIndex(idx)}
                                >
                                  {item}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <select
                          value={stockData.warehouseFilter}
                          onChange={(e) =>
                            setStockData((prev) => ({ ...prev, warehouseFilter: e.target.value }))
                          }
                          className="filter-select"
                        >
                          <option value="">All Warehouses</option>
                          {uniqueWarehouses.map((wh) => (
                            <option key={wh} value={wh}>
                              {wh}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="modal-table" id="stock-print-table">
                        <table>
                          <thead>
                            <tr>
                              <th>Item</th>
                              <th>Warehouse</th>
                              <th>Stock</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredStockData.map((item) => (
                              <tr key={item.item_code + item.warehouse}>
                                <td>{item.item_name}</td>
                                <td>{item.warehouse}</td>
                                <td className={`text-right ${getStockClass(item.qty)}`}>
                                  {item.qty.toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {showPriceHistoryModal && (
            <div className="modal-overlay" onClick={() => setShowPriceHistoryModal(false)}>
              <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>💰 Price History</h2>
                  <button onClick={() => setShowPriceHistoryModal(false)} className="btn-close">
                    ✕
                  </button>
                </div>
                <div className="modal-body">
                  {priceHistoryData.loading ? (
                    <div className="loading">Loading...</div>
                  ) : (
                    <>
                      <div className="modal-filters">
                        <div className="search-with-dropdown">
                          <input
                            value={priceHistoryData.searchQuery}
                            onChange={(e) =>
                              setPriceHistoryData((prev) => ({
                                ...prev,
                                searchQuery: e.target.value
                              }))
                            }
                            onInput={handlePriceSearchInput}
                            onFocus={() => setShowPriceDropdown(true)}
                            onKeyDown={(e) => {
                              if (e.key === "ArrowDown") {
                                e.preventDefault();
                                movePriceDropdownDown();
                              }
                              if (e.key === "ArrowUp") {
                                e.preventDefault();
                                movePriceDropdownUp();
                              }
                              if (e.key === "Enter") {
                                e.preventDefault();
                                selectPriceDropdownItem();
                              }
                            }}
                            placeholder="Search or select item..."
                            className="filter-input"
                          />
                          {priceHistoryData.searchQuery && (
                            <button onClick={clearPriceSearch} className="clear-search-btn">
                              ✕
                            </button>
                          )}
                          {showPriceDropdown && filteredPriceItems.length > 0 && (
                            <div className="search-dropdown">
                              {filteredPriceItems.map((item, idx) => (
                                <div
                                  key={item}
                                  className={`dropdown-item ${
                                    idx === priceDropdownIndex ? "active" : ""
                                  }`}
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setPriceDropdownIndex(idx);
                                    selectPriceDropdownItem(idx);
                                  }}
                                  onMouseEnter={() => setPriceDropdownIndex(idx)}
                                >
                                  {item}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="modal-table">
                        <table>
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Item</th>
                              <th>Customer</th>
                              <th>Qty</th>
                              <th>Rate</th>
                              <th>+GST</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredPriceHistory.map((sale, idx) => (
                              <tr key={idx}>
                                <td>{formatDate(sale.date)}</td>
                                <td>{truncate(sale.item_name, 30)}</td>
                                <td>{truncate(sale.customer, 25)}</td>
                                <td>{sale.qty}</td>
                                <td>₹{sale.rate.toFixed(2)}</td>
                                <td>₹{sale.rate_with_gst.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {showPurchaseHistoryModal && (
            <div className="modal-overlay" onClick={() => setShowPurchaseHistoryModal(false)}>
              <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>📊 Purchase History</h2>
                  <button onClick={() => setShowPurchaseHistoryModal(false)} className="btn-close">
                    ✕
                  </button>
                </div>
                <div className="modal-body">
                  {purchaseHistoryData.loading ? (
                    <div className="loading">Loading...</div>
                  ) : (
                    <>
                      <div className="modal-filters">
                        <div className="search-with-dropdown">
                          <input
                            value={purchaseHistoryData.searchQuery}
                            onChange={(e) =>
                              setPurchaseHistoryData((prev) => ({
                                ...prev,
                                searchQuery: e.target.value
                              }))
                            }
                            onInput={handlePurchaseSearchInput}
                            onFocus={() => setShowPurchaseDropdown(true)}
                            onKeyDown={(e) => {
                              if (e.key === "ArrowDown") {
                                e.preventDefault();
                                movePurchaseDropdownDown();
                              }
                              if (e.key === "ArrowUp") {
                                e.preventDefault();
                                movePurchaseDropdownUp();
                              }
                              if (e.key === "Enter") {
                                e.preventDefault();
                                selectPurchaseDropdownItem();
                              }
                            }}
                            placeholder="Search or select item..."
                            className="filter-input"
                          />
                          {purchaseHistoryData.searchQuery && (
                            <button onClick={clearPurchaseSearch} className="clear-search-btn">
                              ✕
                            </button>
                          )}
                          {showPurchaseDropdown && filteredPurchaseItems.length > 0 && (
                            <div className="search-dropdown">
                              {filteredPurchaseItems.map((item, idx) => (
                                <div
                                  key={item}
                                  className={`dropdown-item ${
                                    idx === purchaseDropdownIndex ? "active" : ""
                                  }`}
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setPurchaseDropdownIndex(idx);
                                    selectPurchaseDropdownItem(idx);
                                  }}
                                  onMouseEnter={() => setPurchaseDropdownIndex(idx)}
                                >
                                  {item}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="modal-table">
                        <table>
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Item</th>
                              <th>Supplier</th>
                              <th>Qty</th>
                              <th>Rate</th>
                              <th>+GST</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredPurchaseHistory.map((purchase, idx) => (
                              <tr key={idx}>
                                <td>{formatDate(purchase.date)}</td>
                                <td>{truncate(purchase.item_name, 30)}</td>
                                <td>{truncate(purchase.supplier, 25)}</td>
                                <td>{purchase.qty}</td>
                                <td>₹{purchase.rate.toFixed(2)}</td>
                                <td>₹{purchase.rate_with_gst.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {showLedgerModal && (
            <div className="modal-overlay" onClick={() => setShowLedgerModal(false)}>
              <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>
                    📒 Ledger - {selectedCustomer?.customer_name}
                    {companyName ? ` - ${companyName}` : ""}
                  </h2>
                  <div className="modal-header-actions">
                    <button onClick={printLedger} className="btn-print">
                      🖨️ Print
                    </button>
                    <button onClick={() => setShowLedgerModal(false)} className="btn-close">
                      ✕
                    </button>
                  </div>
                </div>
                <div className="modal-body">
                  {customerLedger.loading ? (
                    <div className="loading">Loading...</div>
                  ) : (
                    <>
                      <div className="modal-filters">
                        <input
                          type="date"
                          value={customerLedger.fromDate}
                          onChange={(e) =>
                            setCustomerLedger((prev) => ({ ...prev, fromDate: e.target.value }))
                          }
                          className="filter-input"
                        />
                        <input
                          type="date"
                          value={customerLedger.toDate}
                          onChange={(e) =>
                            setCustomerLedger((prev) => ({ ...prev, toDate: e.target.value }))
                          }
                          className="filter-input"
                        />
                        <button onClick={loadCustomerLedger} className="btn-sm">
                          🔄 Refresh
                        </button>
                      </div>
                      <div className="modal-table" id="ledger-print-table">
                        <table>
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Voucher</th>
                              <th>Type</th>
                              <th>Debit</th>
                              <th>Credit</th>
                              <th>Balance</th>
                            </tr>
                          </thead>
                          <tbody>
                            {customerLedger.entries.map((entry, idx) => (
                              <tr key={idx}>
                                <td>{formatDate(entry.posting_date)}</td>
                                <td>{entry.voucher_no}</td>
                                <td>{entry.voucher_type}</td>
                                <td className="text-right debit">
                                  {entry.debit > 0 ? "₹" + entry.debit.toFixed(2) : "-"}
                                </td>
                                <td className="text-right credit">
                                  {entry.credit > 0 ? "₹" + entry.credit.toFixed(2) : "-"}
                                </td>
                                <td
                                  className={`text-right strong ${
                                    entry.balance >= 0 ? "debit" : "credit"
                                  }`}
                                >
                                  ₹{Math.abs(entry.balance).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr>
                              <td colSpan={3}>
                                <strong>Balance:</strong>
                              </td>
                              <td className="text-right">
                                <strong>₹{ledgerTotalDebit.toFixed(2)}</strong>
                              </td>
                              <td className="text-right">
                                <strong>₹{ledgerTotalCredit.toFixed(2)}</strong>
                              </td>
                              <td
                                className={`text-right strong ${
                                  ledgerBalance >= 0 ? "debit" : "credit"
                                }`}
                              >
                                <strong>₹{Math.abs(ledgerBalance).toFixed(2)}</strong>
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {showOutstandingModal && (
            <div className="modal-overlay" onClick={() => setShowOutstandingModal(false)}>
              <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>
                    💰 Outstanding - {selectedCustomer?.customer_name}
                    {companyName ? ` - ${companyName}` : ""}
                  </h2>
                  <div className="modal-header-actions">
                    <button onClick={printOutstanding} className="btn-print">
                      🖨️ Print
                    </button>
                    <button onClick={() => setShowOutstandingModal(false)} className="btn-close">
                      ✕
                    </button>
                  </div>
                </div>
                <div className="modal-body">
                  {outstandingBalance.loading ? (
                    <div className="loading">Loading...</div>
                  ) : (
                    <div className="modal-table" id="outstanding-print-table">
                      <table>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Invoice</th>
                            <th>Due Date</th>
                            <th>Invoiced</th>
                            <th>Paid</th>
                            <th>Outstanding</th>
                            <th>Age</th>
                          </tr>
                        </thead>
                        <tbody>
                          {outstandingBalance.invoices.map((inv, idx) => (
                            <tr key={idx}>
                              <td>{formatDate(inv.posting_date)}</td>
                              <td>{inv.voucher_no}</td>
                              <td>{formatDate(inv.due_date)}</td>
                              <td className="text-right">₹{inv.invoiced_amount.toFixed(2)}</td>
                              <td className="text-right">₹{inv.paid_amount.toFixed(2)}</td>
                              <td className="text-right strong">
                                ₹{inv.outstanding_amount.toFixed(2)}
                              </td>
                              <td className="text-center">{inv.age_days}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td colSpan={3}>
                              <strong>Total:</strong>
                            </td>
                            <td className="text-right">
                              <strong>₹{outstandingTotals.invoiced.toFixed(2)}</strong>
                            </td>
                            <td className="text-right">
                              <strong>₹{outstandingTotals.paid.toFixed(2)}</strong>
                            </td>
                            <td className="text-right strong">
                              <strong>₹{outstandingTotals.outstanding.toFixed(2)}</strong>
                            </td>
                            <td />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
