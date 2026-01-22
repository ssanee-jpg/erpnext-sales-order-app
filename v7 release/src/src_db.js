// src/db.js - Local Database using IndexedDB (Dexie)
import Dexie from 'dexie';

console.log('[DB] Initializing IndexedDB...');

const db = new Dexie('ERPNextSalesOrder');

db.version(1).stores({
  customers: 'name, customer_name, gstin, territory, address, modified',
  items: 'name, item_name, item_group, modified',
  prices: 'name, item_code, price_list, price_list_rate, modified'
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
      await db.items.bulkPut(items);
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
      await db.customers.bulkPut(customers);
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
      await db.prices.bulkPut(prices);
      console.log(`[DB] ✅ Saved ${prices.length} prices to IndexedDB`);
    }
  } catch (error) {
    console.error('[DB] ❌ Error saving prices:', error);
  }
});

// Handle last sync time requests
window.addEventListener('sync:get-last-time', () => {
  console.log('[DB] Received sync:get-last-time request');
  const lastSync = localStorage.getItem('lastSyncTime');
  console.log('[DB] Last sync time:', lastSync);
  if (window.sendLastSyncTime) {
    window.sendLastSyncTime(lastSync);
  }
});

// Save sync time on completion
window.addEventListener('sync:complete', (e) => {
  console.log('[DB] Received sync:complete event');
  const now = new Date().toISOString();
  localStorage.setItem('lastSyncTime', now);
  console.log('[DB] Saved last sync time:', now);
});

console.log('[DB] Event listeners registered');

export default db;
