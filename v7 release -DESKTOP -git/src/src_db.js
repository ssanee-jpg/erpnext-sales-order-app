// src/db.js - Local Database using IndexedDB (Dexie)
import Dexie from 'dexie';

console.log('[DB] Initializing IndexedDB...');

const db = new Dexie('ERPNextSalesOrder');

db.version(1).stores({
  customers: 'name, customer_name, gstin, territory, address, modified',
  items: 'name, item_name, item_group, modified',
  prices: 'name, item_code, price_list, price_list_rate, modified'
});

db.version(2).stores({
  customers: 'name, customer_name, gstin, territory, address, modified',
  items: 'name, item_name, item_group, modified',
  prices: 'name, item_code, price_list, customer, price_list_rate, modified',
  price_lists: 'name, selling, currency, enabled, modified',
  pricing_rules: 'name, item_code, customer, price_list, modified',
  stock: 'item_code, warehouse, modified',
  meta: 'key'
});

db.version(3).stores({
  customers: 'name, customer_name, gstin, territory, address, modified',
  items: 'name, item_name, item_group, modified',
  prices: 'name, item_code, price_list, customer, price_list_rate, modified',
  price_lists: 'name, selling, currency, enabled, modified',
  pricing_rules: 'name, item_code, customer, price_list, modified',
  stock: 'item_code, warehouse, modified',
  sales_history: '++id, item_code, customer, date',
  meta: 'key'
});

db.version(4).stores({
  customers: 'name, customer_name, gstin, territory, address, modified',
  items: 'name, item_name, item_group, modified',
  prices: 'name, item_code, price_list, customer, price_list_rate, modified',
  price_lists: 'name, selling, currency, enabled, modified',
  pricing_rules: 'name, item_code, customer, price_list, modified',
  stock: 'item_code, warehouse, modified',
  sales_history: '++id, item_code, customer, date',
  price_history: '++id, item_code, date',
  purchase_history: '++id, item_code, date',
  meta: 'key'
});

console.log('[DB] Database schema created');

const localDB = {
  init: async () => {
    console.log('[DB] LocalDB.init() called');
    try {
      await db.open();
      console.log('[DB] Database opened successfully');
      return { success: true };
    } catch (error) {
      console.error('[DB] Failed to open database:', error);
      return { success: false, error: error.message };
    }
  },
  
  getItemsCount: async () => {
    try {
      const count = await db.items.count();
      console.log('[DB] Items count:', count);
      return count;
    } catch (error) {
      console.error('[DB] Error counting items:', error);
      return 0;
    }
  },
  
  getCustomersCount: async () => {
    try {
      const count = await db.customers.count();
      console.log('[DB] Customers count:', count);
      return count;
    } catch (error) {
      console.error('[DB] Error counting customers:', error);
      return 0;
    }
  },
  getPricesCount: async () => {
    try {
      const count = await db.prices.count();
      console.log('[DB] Prices count:', count);
      return count;
    } catch (error) {
      console.error('[DB] Error counting prices:', error);
      return 0;
    }
  },
  getMeta: async (key) => {
    try {
      const entry = await db.meta.get(key);
      return entry ? entry.value : null;
    } catch (error) {
      console.error('[DB] Error reading meta:', error);
      return null;
    }
  },
  setMeta: async (key, value) => {
    try {
      await db.meta.put({ key, value });
      return true;
    } catch (error) {
      console.error('[DB] Error writing meta:', error);
      return false;
    }
  },
  
  searchCustomers: async (query) => {
    if (!query || query.trim() === '') {
      console.log('[DB] Empty search query for customers');
      return [];
    }
    
    try {
      const q = query.toLowerCase();
      const results = await db.customers
        .filter(c => 
          c.customer_name?.toLowerCase().includes(q) ||
          c.gstin?.toLowerCase().includes(q) ||
          c.address?.toLowerCase().includes(q) ||
          c.name?.toLowerCase().includes(q)
        )
        .limit(50)
        .toArray();
      
      console.log(`[DB] Found ${results.length} customers matching "${query}"`);
      return results;
    } catch (error) {
      console.error('[DB] Error searching customers:', error);
      return [];
    }
  },
  
  searchItems: async (query) => {
    if (!query || query.trim() === '') {
      console.log('[DB] Empty search query for items');
      return [];
    }
    
    try {
      const q = query.toLowerCase();
      const results = await db.items
        .filter(i => 
          i.item_name?.toLowerCase().includes(q) ||
          i.name?.toLowerCase().includes(q) ||
          i.item_group?.toLowerCase().includes(q)
        )
        .limit(50)
        .toArray();
      
      console.log(`[DB] Found ${results.length} items matching "${query}"`);
      return results;
    } catch (error) {
      console.error('[DB] Error searching items:', error);
      return [];
    }
  },
  upsertItems: async (items) => {
    try {
      if (items && items.length > 0) {
        await db.items.bulkPut(items);
      }
    } catch (error) {
      console.error('[DB] Error upserting items:', error);
    }
  },
  upsertCustomers: async (customers) => {
    try {
      if (customers && customers.length > 0) {
        await db.customers.bulkPut(customers);
      }
    } catch (error) {
      console.error('[DB] Error upserting customers:', error);
    }
  },
  upsertPrices: async (prices) => {
    try {
      if (prices && prices.length > 0) {
        await db.prices.bulkPut(prices);
      }
    } catch (error) {
      console.error('[DB] Error upserting prices:', error);
    }
  },
  upsertPriceLists: async (lists) => {
    try {
      if (lists && lists.length > 0) {
        await db.price_lists.bulkPut(lists);
      }
    } catch (error) {
      console.error('[DB] Error upserting price lists:', error);
    }
  },
  upsertPricingRules: async (rules) => {
    try {
      if (rules && rules.length > 0) {
        await db.pricing_rules.bulkPut(rules);
      }
    } catch (error) {
      console.error('[DB] Error upserting pricing rules:', error);
    }
  },
  upsertStock: async (stock) => {
    try {
      if (stock && stock.length > 0) {
        await db.stock.bulkPut(stock);
      }
    } catch (error) {
      console.error('[DB] Error upserting stock:', error);
    }
  },
  getItemPrice: async (itemCode, priceList) => {
    if (!itemCode) return null;
    try {
      let collection = db.prices.where("item_code").equals(itemCode);
      if (priceList) {
        collection = collection.and(p => p.price_list === priceList);
      }
      const price = await collection.first();
      return price || null;
    } catch (error) {
      console.error('[DB] Error fetching item price:', error);
      return null;
    }
  },
  getResolvedPrice: async (itemCode, priceList, customer) => {
    if (!itemCode) return null;
    try {
      if (customer) {
        const customerPrice = await db.prices
          .where({ item_code: itemCode, customer: customer })
          .first();
        if (customerPrice && Number(customerPrice.price_list_rate) > 0) {
          return { rate: Number(customerPrice.price_list_rate), source: "customer" };
        }

        const customerRule = await db.pricing_rules
          .where({ item_code: itemCode, customer: customer })
          .first();
        if (customerRule && Number(customerRule.rate) > 0) {
          return { rate: Number(customerRule.rate), source: "rule" };
        }
      }

      const listPrice = await db.prices
        .where({ item_code: itemCode, price_list: priceList || "" })
        .first();
      if (listPrice && Number(listPrice.price_list_rate) > 0) {
        return { rate: Number(listPrice.price_list_rate), source: "price_list" };
      }

      return null;
    } catch (error) {
      console.error('[DB] Error resolving price:', error);
      return null;
    }
  },
  getSalesHistory: async (itemCode, customer) => {
    if (!itemCode) return [];
    try {
      let collection = db.sales_history.where("item_code").equals(itemCode);
      if (customer !== undefined && customer !== null) {
        collection = collection.and(s => s.customer === customer);
      }
      const rows = await collection.sortBy("date");
      return rows.slice(-5).reverse();
    } catch (error) {
      console.error('[DB] Error reading sales history:', error);
      return [];
    }
  },
  upsertSalesHistory: async (itemCode, customer, sales) => {
    if (!itemCode || !Array.isArray(sales)) return;
    try {
      const existing = await db.sales_history
        .where("item_code").equals(itemCode)
        .and(s => s.customer === customer)
        .toArray();
      if (existing.length) {
        const ids = existing.map(r => r.id);
        await db.sales_history.bulkDelete(ids);
      }
      const rows = sales.map(sale => ({
        item_code: itemCode,
        customer: customer,
        date: sale.date,
        qty: sale.qty,
        rate: sale.rate
      }));
      if (rows.length) {
        await db.sales_history.bulkPut(rows);
      }
    } catch (error) {
      console.error('[DB] Error upserting sales history:', error);
    }
  },
  getPriceHistory: async () => {
    try {
      const rows = await db.price_history.toArray();
      return rows;
    } catch (error) {
      console.error('[DB] Error reading price history:', error);
      return [];
    }
  },
  upsertPriceHistory: async (sales) => {
    if (!Array.isArray(sales)) return;
    try {
      await db.price_history.clear();
      if (sales.length) {
        const rows = sales.map(sale => ({
          item_code: sale.item_code,
          item_name: sale.item_name,
          customer: sale.customer,
          date: sale.date,
          qty: sale.qty,
          rate: sale.rate,
          rate_with_gst: sale.rate_with_gst
        }));
        await db.price_history.bulkPut(rows);
      }
    } catch (error) {
      console.error('[DB] Error upserting price history:', error);
    }
  },
  getPurchaseHistory: async () => {
    try {
      const rows = await db.purchase_history.toArray();
      return rows;
    } catch (error) {
      console.error('[DB] Error reading purchase history:', error);
      return [];
    }
  },
  upsertPurchaseHistory: async (purchases) => {
    if (!Array.isArray(purchases)) return;
    try {
      await db.purchase_history.clear();
      if (purchases.length) {
        const rows = purchases.map(purchase => ({
          item_code: purchase.item_code,
          item_name: purchase.item_name,
          supplier: purchase.supplier,
          date: purchase.date,
          qty: purchase.qty,
          rate: purchase.rate,
          rate_with_gst: purchase.rate_with_gst
        }));
        await db.purchase_history.bulkPut(rows);
      }
    } catch (error) {
      console.error('[DB] Error upserting purchase history:', error);
    }
  },
  getAllStockSnapshot: async () => {
    try {
      const rows = await db.stock.toArray();
      return rows;
    } catch (error) {
      console.error('[DB] Error reading stock snapshot:', error);
      return [];
    }
  },
  getStockSummary: async (itemCode) => {
    if (!itemCode) return null;
    try {
      const rows = await db.stock.where("item_code").equals(itemCode).toArray();
      if (!rows.length) return null;
      const total = rows.reduce((sum, row) => sum + (Number(row.actual_qty) || 0), 0);
      const top = rows.sort((a, b) => (b.actual_qty || 0) - (a.actual_qty || 0))[0];
      return {
        stock: total,
        warehouse: top?.warehouse || "",
        stock_uom: top?.uom || "Nos"
      };
    } catch (error) {
      console.error('[DB] Error reading stock summary:', error);
      return null;
    }
  },
  clearAll: async () => {
    try {
      await Promise.all(db.tables.map(table => table.clear()));
      console.log('[DB] Cleared all IndexedDB tables');
      return true;
    } catch (error) {
      console.error('[DB] Error clearing IndexedDB:', error);
      return false;
    }
  }
};

// Only attach if not already provided by preload (contextBridge creates read-only props).
if (typeof window !== 'undefined') {
  const desc = Object.getOwnPropertyDescriptor(window, 'localDB');
  if (!desc || desc.writable) {
    window.localDB = localDB;
  }
}

console.log('[DB] window.localDB exposed:', typeof window.localDB);

// Listen for sync events from main process
window.addEventListener('sync:save-items', async (e) => {
  console.log('[DB] Received sync:save-items event');
  try {
    const items = e.detail;
    if (items && items.length > 0) {
      await localDB.upsertItems(items);
      console.log(`[DB] ✅ Saved ${items.length} items to IndexedDB`);
    }
  } catch (error) {
    console.error('[DB] ❌ Error saving items:', error);
  }
});

window.addEventListener('sync:save-customers', async (e) => {
  console.log('[DB] Received sync:save-customers event');
  try {
    const customers = e.detail;
    if (customers && customers.length > 0) {
      await localDB.upsertCustomers(customers);
      console.log(`[DB] ✅ Saved ${customers.length} customers to IndexedDB`);
    }
  } catch (error) {
    console.error('[DB] ❌ Error saving customers:', error);
  }
});

window.addEventListener('sync:save-prices', async (e) => {
  console.log('[DB] Received sync:save-prices event');
  try {
    const prices = e.detail;
    if (prices && prices.length > 0) {
      await localDB.upsertPrices(prices);
      console.log(`[DB] ✅ Saved ${prices.length} prices to IndexedDB`);
    }
  } catch (error) {
    console.error('[DB] ❌ Error saving prices:', error);
  }
});

window.addEventListener('sync:save-price-lists', async (e) => {
  console.log('[DB] Received sync:save-price-lists event');
  try {
    const lists = e.detail;
    if (lists && lists.length > 0) {
      await localDB.upsertPriceLists(lists);
      console.log(`[DB] ✅ Saved ${lists.length} price lists to IndexedDB`);
    }
  } catch (error) {
    console.error('[DB] ❌ Error saving price lists:', error);
  }
});

window.addEventListener('sync:save-pricing-rules', async (e) => {
  console.log('[DB] Received sync:save-pricing-rules event');
  try {
    const rules = e.detail;
    if (rules && rules.length > 0) {
      await localDB.upsertPricingRules(rules);
      console.log(`[DB] ✅ Saved ${rules.length} pricing rules to IndexedDB`);
    }
  } catch (error) {
    console.error('[DB] ❌ Error saving pricing rules:', error);
  }
});

window.addEventListener('sync:save-stock', async (e) => {
  console.log('[DB] Received sync:save-stock event');
  try {
    const stock = e.detail;
    if (stock && stock.length > 0) {
      await localDB.upsertStock(stock);
      console.log(`[DB] ✅ Saved ${stock.length} stock rows to IndexedDB`);
    }
  } catch (error) {
    console.error('[DB] ❌ Error saving stock:', error);
  }
});

window.addEventListener('sync:set-last-time', async (e) => {
  const time = e.detail;
  console.log('[DB] Received sync:set-last-time event:', time);
  if (time) {
    await localDB.setMeta('last_sync_time', time);
  }
});

// Handle last sync time requests
window.addEventListener('sync:get-last-time', () => {
  console.log('[DB] Received sync:get-last-time request');
  localDB.getMeta('last_sync_time').then((lastSync) => {
    console.log('[DB] Last sync time:', lastSync);
    if (window.sendLastSyncTime) {
      window.sendLastSyncTime(lastSync);
    }
  });
});

// Save sync time on completion
window.addEventListener('sync:complete', (e) => {
  console.log('[DB] Received sync:complete event');
  const now = new Date().toISOString();
  localDB.setMeta('last_sync_time', now).then(() => {
    console.log('[DB] Saved last sync time:', now);
  });
});

console.log('[DB] Event listeners registered');

export default db;
