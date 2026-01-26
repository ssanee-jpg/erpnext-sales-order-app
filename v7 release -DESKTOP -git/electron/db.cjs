// db.cjs - IndexedDB Manager for Local Caching
// Handles items, customers, prices with background sync

const DB_NAME = "ERPNextLocalDB";
const DB_VERSION = 1;

class LocalDatabase {
  constructor() {
    this.db = null;
    this.syncInterval = null;
    this.isSyncing = false;
    this.lastSyncTime = null;
  }

  // Initialize database
  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        console.log("✅ Local database initialized");
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;

        // Items store
        if (!db.objectStoreNames.contains("items")) {
          const itemStore = db.createObjectStore("items", { keyPath: "name" });
          itemStore.createIndex("item_name", "item_name", { unique: false });
          itemStore.createIndex("item_name_lower", "item_name_lower", { unique: false });
          itemStore.createIndex("modified", "modified", { unique: false });
        }

        // Customers store
        if (!db.objectStoreNames.contains("customers")) {
          const custStore = db.createObjectStore("customers", { keyPath: "name" });
          custStore.createIndex("customer_name", "customer_name", { unique: false });
          custStore.createIndex("customer_name_lower", "customer_name_lower", { unique: false });
          custStore.createIndex("modified", "modified", { unique: false });
        }

        // Item Prices store
        if (!db.objectStoreNames.contains("item_prices")) {
          const priceStore = db.createObjectStore("item_prices", { keyPath: "name" });
          priceStore.createIndex("item_code", "item_code", { unique: false });
          priceStore.createIndex("modified", "modified", { unique: false });
        }

        // Sync metadata store
        if (!db.objectStoreNames.contains("sync_meta")) {
          db.createObjectStore("sync_meta", { keyPath: "key" });
        }

        console.log("📦 Database stores created");
      };
    });
  }

  // Get transaction
  getTransaction(storeName, mode = "readonly") {
    return this.db.transaction([storeName], mode).objectStore(storeName);
  }

  // Save items to local DB
  async saveItems(items) {
    const tx = this.db.transaction(["items"], "readwrite");
    const store = tx.objectStore("items");

    for (const item of items) {
      // Add lowercase version for case-insensitive search
      item.item_name_lower = (item.item_name || "").toLowerCase();
      await store.put(item);
    }

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // Save customers to local DB
  async saveCustomers(customers) {
    const tx = this.db.transaction(["customers"], "readwrite");
    const store = tx.objectStore("customers");

    for (const customer of customers) {
      // Add lowercase version for case-insensitive search
      customer.customer_name_lower = (customer.customer_name || "").toLowerCase();
      customer.address_lower = (customer.address || "").toLowerCase();
      await store.put(customer);
    }

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // Save item prices to local DB
  async saveItemPrices(prices) {
    const tx = this.db.transaction(["item_prices"], "readwrite");
    const store = tx.objectStore("item_prices");

    for (const price of prices) {
      await store.put(price);
    }

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // Smart search items (fuzzy matching)
  async searchItems(query) {
    if (!query || query.trim() === "") return [];

    // Split query into tokens and lowercase
    const tokens = query.toLowerCase().trim().split(/\s+/);

    const store = this.getTransaction("items");
    const allItems = [];

    return new Promise((resolve, reject) => {
      const request = store.openCursor();

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          allItems.push(cursor.value);
          cursor.continue();
        } else {
          // Filter items where ALL tokens match
          const filtered = allItems.filter((item) => {
            const searchText = item.item_name_lower;
            return tokens.every((token) => searchText.includes(token));
          });

          // Score by relevance (exact match position)
          const scored = filtered.map((item) => {
            let score = 0;
            const searchText = item.item_name_lower;
            
            // Bonus for exact match at start
            if (searchText.startsWith(tokens[0])) score += 100;
            
            // Bonus for each token found
            tokens.forEach((token) => {
              const index = searchText.indexOf(token);
              score += (100 - index); // Earlier matches score higher
            });

            return { item, score };
          });

          // Sort by score and return top 20
          scored.sort((a, b) => b.score - a.score);
          resolve(scored.slice(0, 20).map((s) => s.item));
        }
      };

      request.onerror = () => reject(request.error);
    });
  }

  // Smart search customers (name + address)
  async searchCustomers(query) {
    if (!query || query.trim() === "") return [];

    const tokens = query.toLowerCase().trim().split(/\s+/);

    const store = this.getTransaction("customers");
    const allCustomers = [];

    return new Promise((resolve, reject) => {
      const request = store.openCursor();

      request.onsuccess = (event) => {
        const cursor = event.target.result;
        if (cursor) {
          allCustomers.push(cursor.value);
          cursor.continue();
        } else {
          // Filter customers where tokens match name OR address
          const filtered = allCustomers.filter((customer) => {
            const nameText = customer.customer_name_lower || "";
            const addressText = customer.address_lower || "";
            const combinedText = nameText + " " + addressText;

            return tokens.every((token) => combinedText.includes(token));
          });

          // Score by relevance
          const scored = filtered.map((customer) => {
            let score = 0;
            const nameText = customer.customer_name_lower || "";
            
            // Strong bonus for name match
            if (nameText.includes(tokens[0])) score += 200;
            
            tokens.forEach((token) => {
              if (nameText.includes(token)) score += 50;
            });

            return { customer, score };
          });

          scored.sort((a, b) => b.score - a.score);
          resolve(scored.slice(0, 20).map((s) => s.customer));
        }
      };

      request.onerror = () => reject(request.error);
    });
  }

  // Get item by code
  async getItem(itemCode) {
    const store = this.getTransaction("items");
    return new Promise((resolve, reject) => {
      const request = store.get(itemCode);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // Get customer by name
  async getCustomer(customerName) {
    const store = this.getTransaction("customers");
    return new Promise((resolve, reject) => {
      const request = store.get(customerName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // Get item prices for an item
  async getItemPrices(itemCode) {
    const store = this.getTransaction("item_prices");
    const index = store.index("item_code");
    
    return new Promise((resolve, reject) => {
      const request = index.getAll(itemCode);
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  // Save sync metadata
  async setSyncMeta(key, value) {
    const tx = this.db.transaction(["sync_meta"], "readwrite");
    const store = tx.objectStore("sync_meta");
    
    await store.put({ key, value, timestamp: new Date().toISOString() });
    
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // Get sync metadata
  async getSyncMeta(key) {
    const store = this.getTransaction("sync_meta");
    
    return new Promise((resolve, reject) => {
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result?.value || null);
      request.onerror = () => reject(request.error);
    });
  }

  // Get all items count
  async getItemsCount() {
    const store = this.getTransaction("items");
    return new Promise((resolve, reject) => {
      const request = store.count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // Get all customers count
  async getCustomersCount() {
    const store = this.getTransaction("customers");
    return new Promise((resolve, reject) => {
      const request = store.count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  // Clear all data (for fresh sync)
  async clearAll() {
    const tx = this.db.transaction(["items", "customers", "item_prices"], "readwrite");
    
    await tx.objectStore("items").clear();
    await tx.objectStore("customers").clear();
    await tx.objectStore("item_prices").clear();
    
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => {
        console.log("🗑️ Local database cleared");
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }
}

// Export singleton instance
if (typeof window !== "undefined") {
  window.localDB = new LocalDatabase();
}

module.exports = LocalDatabase;
