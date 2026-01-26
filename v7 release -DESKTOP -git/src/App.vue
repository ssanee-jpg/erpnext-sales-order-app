<template>
  <!-- LOGIN -->
  <div v-if="!loggedIn" class="login-screen">
    <div class="login-box">
      <div class="login-header">
        <div class="logo">📊</div>
        <h2>ERPNext Sales Order</h2>
      </div>
      <div class="login-form">
        <input v-model="siteUrl" placeholder="https://your-erpnext-site.com" @keyup.enter="doLogin" />
        <input v-model="user" placeholder="Username" @keyup.enter="doLogin" />
        <input v-model="pass" type="password" placeholder="Password" @keyup.enter="doLogin" />
        <label class="remember-row">
          <input type="checkbox" v-model="rememberMe" />
          <span>Remember me</span>
        </label>
        <button @click="doLogin" class="btn-login">Sign In →</button>
        <p v-if="msg" class="error-msg">{{ msg }}</p>
      </div>
    </div>
  </div>

  <!-- SALES ORDER -->
  <div v-else class="app-fullscreen">
    <!-- Sync Dialog -->
    <div v-if="showSyncDialog" class="sync-overlay">
      <div class="sync-dialog">
        <div class="sync-icon">📦</div>
        <h2>Setting Up Database</h2>
        <p>{{ syncStatus }}</p>
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: syncProgress + '%' }"></div>
        </div>
      </div>
    </div>

    <header class="top-bar">
      <div class="brand">
        <span class="brand-icon">📊</span>
        <h1>Sales Order</h1>
      </div>
        <div class="header-actions">
          <div class="status-badge">● ONLINE</div>
          <span v-if="isSyncing && !showSyncDialog" class="sync-badge">{{ syncStatus }}</span>
        <button v-if="!isSyncing" @click="manualSync" class="btn-icon" title="Refresh (Ctrl+R)">🔄</button>
        <button @click="toggleQueryPanel" class="btn-toggle">{{ showQueryPanel ? '◀' : '▶' }}</button>
      </div>
    </header>

    <div class="main-content">
      <!-- LEFT: QUICK LINKS -->
      <aside class="left-panel">
        <div class="card quick-links">
          <div class="section-header">
            <h3>Quick Links</h3>
            <button
              class="btn-sm quick-link-btn"
              @click="closeErpView"
              title="Back to Sales Order (Ctrl+Shift+B)"
            >
              ⟵ Back
            </button>
          </div>
          <div class="quick-links-grid">
            <div v-for="section in quickLinkSections" :key="section.title" class="quick-links-group">
              <div class="quick-links-title">{{ section.title }}</div>
              <div class="quick-links-buttons">
                <button
                  v-for="link in section.links"
                  :key="link.label"
                  class="btn-sm quick-link-btn"
                  @click="openErpLink(link)"
                >
                  {{ link.label }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <!-- LEFT: ORDER ENTRY -->
      <div class="order-section">
        <!-- CUSTOMER -->
        <section class="card customer-section">
          <div class="section-header">
            <label>Customer</label>
            <span v-if="selectedCustomer" class="badge-sm success">✓</span>
          </div>
          <div class="search-box">
            <input
              ref="customerInput"
              v-model="customerQuery"
              placeholder="Search customer..."
              @input="handleCustomerSearch"
              @keydown.down.prevent="custDown"
              @keydown.up.prevent="custUp"
              @keydown.enter.prevent="selectCustomer"
              @keydown.esc="clearCustomerSearch"
              class="search-input"
            />
            <span v-if="customerQuery && !selectedCustomer" class="clear-btn" @click="clearCustomerSearch">✕</span>
          </div>

          <ul v-if="showCustomerDropdown" class="dropdown">
            <li
              v-for="(c, i) in customerResults"
              :key="c.name"
              :class="{ active: i === customerIndex }"
              @mousedown.prevent="customerIndex = i; selectCustomer();"
              @mouseenter="customerIndex = i"
            >
              <div class="cust-name">{{ c.customer_name }}</div>
              <div v-if="c.address" class="cust-meta">📍 {{ truncate(c.address, 40) }}</div>
              <div v-if="c.gstin" class="cust-meta">{{ c.gstin }}</div>
            </li>
          </ul>

          <div v-if="selectedCustomer" class="customer-info">
            <span class="info-label">GSTIN:</span>
            <span class="info-value">{{ selectedCustomer.gstin || "N/A" }}</span>
            <span class="info-label">Price:</span>
            <span class="info-value">{{ customerPriceList }}</span>
          </div>
        </section>

        <!-- ITEMS -->
        <section class="card items-section">
          <div class="section-header">
            <h3>Items</h3>
            <div class="header-btns">
              <button @click="showStockModal = true" class="btn-sm" title="Ctrl+1">📦 Stock</button>
              <button @click="showPriceHistoryModal = true" class="btn-sm" title="Ctrl+2">💰 Prices</button>
              <button @click="showPurchaseHistoryModal = true" class="btn-sm" title="Ctrl+3">📊 Purchase</button>
            </div>
          </div>
          
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width: 35%;">Item</th>
                  <th style="width: 10%;">Qty</th>
                  <th style="width: 13%;">Rate</th>
                  <th style="width: 8%;">GST%</th>
                  <th style="width: 14%;">+GST</th>
                  <th style="width: 15%;">Amt</th>
                  <th style="width: 5%;"></th>
                </tr>
              </thead>
              <tbody>
                <tr 
                  v-for="(row, index) in rows" 
                  :key="index"
                  :data-row-index="index"
                  :class="{ 'active': selectedRowIndex === index, 'filled': row.item_code }"
                  @click="handleRowClick(index)"
                >
                  <td class="item-cell">
                    <input
                      class="item-input"
                      v-model="row.item"
                      placeholder="Search..."
                      @input="handleItemSearch(index)"
                      @keydown.down.prevent="moveDown(index)"
                      @keydown.up.prevent="moveUp(index)"
                      @keydown.enter.prevent="onItemEnter(index)"
                      @keydown.esc="clearItemSearch(index)"
                      @focus="handleRowClick(index)"
                    />
                    <ul v-if="row.showDropdown && row.filteredItems.length" class="dropdown item-dropdown" :data-row="index">
                      <li
                        v-for="(it, i) in row.filteredItems"
                        :key="it.name"
                        :class="{ active: i === row.activeIndex }"
                        @mousedown.prevent="row.activeIndex = i; selectItem(index);"
                        @mouseenter="row.activeIndex = i"
                      >
                        {{ it.item_name }}
                      </li>
                    </ul>
                  </td>
                  <td><input type="number" v-model.number="row.qty" @keydown.enter.prevent="focusNextRow(index)" @focus="handleRowClick(index)" min="0" /></td>
                  <td><input type="number" step="0.01" v-model.number="row.rate" @input="recalculateGST(index)" @focus="handleRowClick(index)" min="0" /></td>
                  <td class="text-center"><span class="badge-sm">{{ formatPercent(row.gst_percent) }}%</span></td>
                  <td class="text-right">₹{{ formatMoney(row.rate_with_gst) }}</td>
                  <td class="text-right strong">₹{{ formatMoney((row.qty || 0) * (row.rate_with_gst || 0)) }}</td>
                  <td class="text-center">
                    <button v-if="rows.length > 1" @click.stop="removeRow(index)" class="btn-xs" title="Remove">✕</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- FOOTER -->
        <footer class="card total-bar">
          <div class="totals">
            <div class="total-item">
              <span class="label">Items</span>
              <span class="value">{{ validItemsCount }}</span>
            </div>
            <div class="total-item grand">
              <span class="label">Total</span>
              <span class="value">₹{{ itemsTotal.toFixed(2) }}</span>
            </div>
          </div>
          <div class="actions">
            <button @click="saveOrder" class="btn-primary">💾 Save</button>
            <button @click="clearAll" class="btn-secondary">🔄 Clear</button>
          </div>
        </footer>
      </div>

      <!-- RIGHT: QUERY PANEL -->
      <div v-if="showQueryPanel" class="query-panel">
        <div v-if="!queriedItem" class="empty-panel">
          <div class="empty-icon">📋</div>
          <p>Select item for details</p>
        </div>

        <div v-else class="query-content">
          <div class="query-header">
            <h3>{{ queriedItem.item_name }}</h3>
            <button @click="toggleQueryPanel" class="btn-close">✕</button>
          </div>

          <div class="query-body">
            <div v-if="queriedItem.loadingBasic" class="loading">⏳ Loading...</div>

            <template v-else-if="queriedItem.stock !== undefined">
              <div class="detail-box">
                <h4>📦 Stock</h4>
                <div class="detail-row">
                  <span>Code:</span>
                  <span>{{ queriedItem.item_code }}</span>
                </div>
                <div class="detail-row">
                  <span>Stock:</span>
                  <span class="stock" :class="stockClass">{{ queriedItem.stock?.toFixed(2) }} {{ queriedItem.stock_uom }}</span>
                </div>
                <div class="detail-row">
                  <span>Warehouse:</span>
                  <span>{{ queriedItem.warehouse }}</span>
                </div>
              </div>

              <div class="detail-box">
                <h4>💰 Purchase</h4>
                <div class="detail-row">
                  <span>Ex GST:</span>
                  <span class="price">₹{{ queriedItem.purchase_price?.toFixed(2) }}</span>
                </div>
                <div class="detail-row">
                  <span>Inc GST:</span>
                  <span class="price">₹{{ queriedItem.purchase_price_with_gst?.toFixed(2) }}</span>
                </div>
                <div class="detail-row">
                  <span>GST:</span>
                  <span>{{ queriedItem.gst_rate?.toFixed(1) }}%</span>
                </div>
              </div>
            </template>

            <div v-if="queriedItem.loadingHistory" class="loading">⏳ Loading sales...</div>

            <template v-else-if="queriedItem.sales_history !== undefined">
              <div class="detail-box">
                <h4>📊 Last 5 Sales</h4>
                <div v-if="queriedItem.sales_history && queriedItem.sales_history.length">
                  <div v-for="(sale, idx) in queriedItem.sales_history" :key="idx" class="sale-row">
                    <span>{{ formatDate(sale.date) }}</span>
                    <span>Qty: {{ sale.qty }}</span>
                    <span class="price">₹{{ sale.rate.toFixed(2) }}</span>
                  </div>
                  <div class="detail-box">
                    <div class="detail-row">
                      <span>Avg:</span>
                      <span>₹{{ avgSalePrice.toFixed(2) }}</span>
                    </div>
                    <div class="detail-row">
                      <span>Margin:</span>
                      <span :class="marginClass">{{ marginPercent.toFixed(1) }}%</span>
                    </div>
                  </div>
                </div>
                <div v-else class="no-data">No sales history</div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>

    <!-- CUSTOMER INFO PANEL -->
    <div v-if="selectedCustomer" class="customer-info-panel">
      <div class="panel-header">{{ selectedCustomer.customer_name }}</div>
      <div class="panel-actions">
        <button @click="openLedger" class="btn-panel">📒 Ledger</button>
        <button @click="openOutstanding" class="btn-panel">💰 Outstanding</button>
      </div>
    </div>

    <!-- STOCK MODAL -->
    <div v-if="showStockModal" class="modal-overlay" @click="showStockModal = false">
      <div class="modal" @click.stop>
        <div class="modal-header">
          <h2>📦 Stock</h2>
          <div class="modal-header-actions">
            <button @click="printStock" class="btn-print">🖨️ Print</button>
            <button @click="showStockModal = false" class="btn-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div v-if="stockData.loading" class="loading">Loading...</div>
          <div v-else>
            <div class="modal-filters">
              <div class="search-with-dropdown">
                <input 
                  v-model="stockData.searchQuery" 
                  @input="handleStockSearchInput"
                  @focus="showStockDropdown = true"
                  @keydown.down.prevent="moveStockDropdownDown"
                  @keydown.up.prevent="moveStockDropdownUp"
                  @keydown.enter.prevent="selectStockDropdownItem"
                  placeholder="Search or select item..." 
                  class="filter-input" 
                />
                <button v-if="stockData.searchQuery" @click="clearStockSearch" class="clear-search-btn">✕</button>
                <div v-if="showStockDropdown && filteredStockItems.length" class="search-dropdown">
                  <div 
                    v-for="(item, idx) in filteredStockItems" 
                    :key="item"
                    :class="{ active: idx === stockDropdownIndex }"
                    @mousedown.prevent="stockDropdownIndex = idx; selectStockDropdownItem();"
                    @mouseenter="stockDropdownIndex = idx"
                    class="dropdown-item"
                  >
                    {{ item }}
                  </div>
                </div>
              </div>
              <select v-model="stockData.warehouseFilter" class="filter-select">
                <option value="">All Warehouses</option>
                <option v-for="wh in uniqueWarehouses" :key="wh" :value="wh">{{ wh }}</option>
              </select>
            </div>
            <div class="modal-table" id="stock-print-table">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Warehouse</th>
                    <th>Stock</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in filteredStockData" :key="item.item_code + item.warehouse">
                    <td>{{ item.item_name }}</td>
                    <td>{{ item.warehouse }}</td>
                    <td class="text-right" :class="getStockClass(item.qty)">{{ item.qty.toFixed(2) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- PRICE HISTORY MODAL -->
    <div v-if="showPriceHistoryModal" class="modal-overlay" @click="showPriceHistoryModal = false">
      <div class="modal modal-lg" @click.stop>
        <div class="modal-header">
          <h2>💰 Price History</h2>
          <button @click="showPriceHistoryModal = false" class="btn-close">✕</button>
        </div>
        <div class="modal-body">
          <div v-if="priceHistoryData.loading" class="loading">Loading...</div>
          <div v-else>
            <div class="modal-filters">
              <div class="search-with-dropdown">
                <input 
                  v-model="priceHistoryData.searchQuery" 
                  @input="handlePriceSearchInput"
                  @focus="showPriceDropdown = true"
                  @keydown.down.prevent="movePriceDropdownDown"
                  @keydown.up.prevent="movePriceDropdownUp"
                  @keydown.enter.prevent="selectPriceDropdownItem"
                  placeholder="Search or select item..." 
                  class="filter-input" 
                />
                <button v-if="priceHistoryData.searchQuery" @click="clearPriceSearch" class="clear-search-btn">✕</button>
                <div v-if="showPriceDropdown && filteredPriceItems.length" class="search-dropdown">
                  <div 
                    v-for="(item, idx) in filteredPriceItems" 
                    :key="item"
                    :class="{ active: idx === priceDropdownIndex }"
                    @mousedown.prevent="priceDropdownIndex = idx; selectPriceDropdownItem();"
                    @mouseenter="priceDropdownIndex = idx"
                    class="dropdown-item"
                  >
                    {{ item }}
                  </div>
                </div>
              </div>
            </div>
            <div class="modal-table">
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
                  <tr v-for="(sale, idx) in filteredPriceHistory" :key="idx">
                    <td>{{ formatDate(sale.date) }}</td>
                    <td>{{ truncate(sale.item_name, 30) }}</td>
                    <td>{{ truncate(sale.customer, 25) }}</td>
                    <td>{{ sale.qty }}</td>
                    <td>₹{{ sale.rate.toFixed(2) }}</td>
                    <td>₹{{ sale.rate_with_gst.toFixed(2) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- PURCHASE HISTORY MODAL -->
    <div v-if="showPurchaseHistoryModal" class="modal-overlay" @click="showPurchaseHistoryModal = false">
      <div class="modal modal-lg" @click.stop>
        <div class="modal-header">
          <h2>📊 Purchase History</h2>
          <button @click="showPurchaseHistoryModal = false" class="btn-close">✕</button>
        </div>
        <div class="modal-body">
          <div v-if="purchaseHistoryData.loading" class="loading">Loading...</div>
          <div v-else>
            <div class="modal-filters">
              <div class="search-with-dropdown">
                <input 
                  v-model="purchaseHistoryData.searchQuery" 
                  @input="handlePurchaseSearchInput"
                  @focus="showPurchaseDropdown = true"
                  @keydown.down.prevent="movePurchaseDropdownDown"
                  @keydown.up.prevent="movePurchaseDropdownUp"
                  @keydown.enter.prevent="selectPurchaseDropdownItem"
                  placeholder="Search or select item..." 
                  class="filter-input" 
                />
                <button v-if="purchaseHistoryData.searchQuery" @click="clearPurchaseSearch" class="clear-search-btn">✕</button>
                <div v-if="showPurchaseDropdown && filteredPurchaseItems.length" class="search-dropdown">
                  <div 
                    v-for="(item, idx) in filteredPurchaseItems" 
                    :key="item"
                    :class="{ active: idx === purchaseDropdownIndex }"
                    @mousedown.prevent="purchaseDropdownIndex = idx; selectPurchaseDropdownItem();"
                    @mouseenter="purchaseDropdownIndex = idx"
                    class="dropdown-item"
                  >
                    {{ item }}
                  </div>
                </div>
              </div>
            </div>
            <div class="modal-table">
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
                  <tr v-for="(purchase, idx) in filteredPurchaseHistory" :key="idx">
                    <td>{{ formatDate(purchase.date) }}</td>
                    <td>{{ truncate(purchase.item_name, 30) }}</td>
                    <td>{{ truncate(purchase.supplier, 25) }}</td>
                    <td>{{ purchase.qty }}</td>
                    <td>₹{{ purchase.rate.toFixed(2) }}</td>
                    <td>₹{{ purchase.rate_with_gst.toFixed(2) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- LEDGER MODAL -->
    <div v-if="showLedgerModal" class="modal-overlay" @click="showLedgerModal = false">
      <div class="modal modal-lg" @click.stop>
        <div class="modal-header">
          <h2>📒 Ledger - {{ selectedCustomer?.customer_name }}</h2>
          <div class="modal-header-actions">
            <button @click="printLedger" class="btn-print">🖨️ Print</button>
            <button @click="showLedgerModal = false" class="btn-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div v-if="customerLedger.loading" class="loading">Loading...</div>
          <div v-else>
            <div class="modal-filters">
              <input type="date" v-model="customerLedger.fromDate" class="filter-input" />
              <input type="date" v-model="customerLedger.toDate" class="filter-input" />
              <button @click="loadCustomerLedger" class="btn-sm">🔄 Refresh</button>
            </div>
            <div class="modal-table" id="ledger-print-table">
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
                  <tr v-for="(entry, idx) in customerLedger.entries" :key="idx">
                    <td>{{ formatDate(entry.posting_date) }}</td>
                    <td>{{ entry.voucher_no }}</td>
                    <td>{{ entry.voucher_type }}</td>
                    <td class="text-right debit">{{ entry.debit > 0 ? '₹' + entry.debit.toFixed(2) : '-' }}</td>
                    <td class="text-right credit">{{ entry.credit > 0 ? '₹' + entry.credit.toFixed(2) : '-' }}</td>
                    <td class="text-right strong" :class="entry.balance >= 0 ? 'debit' : 'credit'">
                      ₹{{ Math.abs(entry.balance).toFixed(2) }}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="3"><strong>Balance:</strong></td>
                    <td class="text-right"><strong>₹{{ ledgerTotalDebit.toFixed(2) }}</strong></td>
                    <td class="text-right"><strong>₹{{ ledgerTotalCredit.toFixed(2) }}</strong></td>
                    <td class="text-right strong" :class="ledgerBalance >= 0 ? 'debit' : 'credit'">
                      <strong>₹{{ Math.abs(ledgerBalance).toFixed(2) }}</strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- OUTSTANDING MODAL -->
    <div v-if="showOutstandingModal" class="modal-overlay" @click="showOutstandingModal = false">
      <div class="modal modal-lg" @click.stop>
        <div class="modal-header">
          <h2>💰 Outstanding - {{ selectedCustomer?.customer_name }}</h2>
          <div class="modal-header-actions">
            <button @click="printOutstanding" class="btn-print">🖨️ Print</button>
            <button @click="showOutstandingModal = false" class="btn-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div v-if="outstandingBalance.loading" class="loading">Loading...</div>
          <div v-else>
            <div class="modal-table" id="outstanding-print-table">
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
                  <tr v-for="(inv, idx) in outstandingBalance.invoices" :key="idx">
                    <td>{{ formatDate(inv.posting_date) }}</td>
                    <td>{{ inv.voucher_no }}</td>
                    <td>{{ formatDate(inv.due_date) }}</td>
                    <td class="text-right">₹{{ inv.invoiced_amount.toFixed(2) }}</td>
                    <td class="text-right">₹{{ inv.paid_amount.toFixed(2) }}</td>
                    <td class="text-right strong">₹{{ inv.outstanding_amount.toFixed(2) }}</td>
                    <td class="text-center">{{ inv.age_days }}</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="3"><strong>Total:</strong></td>
                    <td class="text-right"><strong>₹{{ outstandingTotals.invoiced.toFixed(2) }}</strong></td>
                    <td class="text-right"><strong>₹{{ outstandingTotals.paid.toFixed(2) }}</strong></td>
                    <td class="text-right strong"><strong>₹{{ outstandingTotals.outstanding.toFixed(2) }}</strong></td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from "vue";

const APP_VERSION = "v3.2-final-fixed";
const SEARCH_DEBOUNCE_MS = 150;
const MAX_DROPDOWN_ITEMS = 50;

const user = ref("");
const pass = ref("");
const msg = ref("");
const loggedIn = ref(false);
const rememberMe = ref(false);
const siteUrl = ref("");

const showStockModal = ref(false);
const showPriceHistoryModal = ref(false);
const showPurchaseHistoryModal = ref(false);
const showLedgerModal = ref(false);
const showOutstandingModal = ref(false);

const showStockDropdown = ref(false);
const stockDropdownIndex = ref(0);
const showPriceDropdown = ref(false);
const priceDropdownIndex = ref(0);
const showPurchaseDropdown = ref(false);
const purchaseDropdownIndex = ref(0);

const salesHistoryCache = new Map();

function getSalesHistoryKey(itemCode, customer) {
  return `${customer || ""}::${itemCode}`;
}

const showSyncDialog = ref(false);
const syncStatus = ref("");
const syncProgress = ref(0);
const isSyncing = ref(false);

const stockData = ref({
  loading: false,
  searchQuery: "",
  warehouseFilter: "",
  items: []
});

const priceHistoryData = ref({
  loading: false,
  searchQuery: "",
  sales: []
});

const purchaseHistoryData = ref({
  loading: false,
  searchQuery: "",
  purchases: []
});

const customerLedger = ref({
  loading: false,
  loaded: false,
  entries: [],
  fromDate: new Date(new Date().setMonth(new Date().getMonth() - 1)).toISOString().split('T')[0],
  toDate: new Date().toISOString().split('T')[0]
});

const outstandingBalance = ref({
  loading: false,
  loaded: false,
  invoices: []
});

// Intelligent search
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
  searchWords.forEach(searchWord => {
    targetWords.forEach(targetWord => {
      if (targetWord === searchWord) score += 100;
      else if (targetWord.startsWith(searchWord)) score += 80;
      else if (targetWord.includes(searchWord)) score += 60;
    });
  });
  
  return score;
}

function intelligentCustomerSearch(customers, query) {
  if (!query || query.trim() === '') return [];
  
  return customers.map(customer => ({
    customer,
    score: calculateMatchScore(query, customer.customer_name || '') * 3 +
           calculateMatchScore(query, customer.address || '') * 1.5 +
           calculateMatchScore(query, customer.gstin || '')
  }))
  .filter(item => item.score > 0)
  .sort((a, b) => b.score - a.score)
  .slice(0, MAX_DROPDOWN_ITEMS)
  .map(item => item.customer);
}

function intelligentItemSearch(items, query) {
  if (!query || query.trim() === '') return [];
  
  return items.map(item => ({
    item,
    score: calculateMatchScore(query, item.item_name || '') * 3 +
           calculateMatchScore(query, item.name || '') * 2
  }))
  .filter(item => item.score > 0)
  .sort((a, b) => b.score - a.score)
  .slice(0, MAX_DROPDOWN_ITEMS)
  .map(item => item.item);
}

function truncate(text, length) {
  if (!text) return '';
  return text.length > length ? text.substring(0, length) + '...' : text;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatMoney(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function formatPercent(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(1) : "0.0";
}

async function doLogin() {
  try {
    const siteResult = await window.erp.setBaseUrl(siteUrl.value);
    if (!siteResult?.success) {
      msg.value = siteResult?.error || "❌ Invalid Site URL";
      return;
    }

    await window.erp.login(user.value, pass.value);
    loggedIn.value = true;
    if (rememberMe.value) {
      localStorage.setItem("rememberMe", "true");
      localStorage.setItem("savedUser", user.value);
      localStorage.setItem("savedPass", pass.value);
      localStorage.setItem("savedSite", siteUrl.value);
    } else {
      localStorage.removeItem("rememberMe");
      localStorage.removeItem("savedUser");
      localStorage.removeItem("savedPass");
      localStorage.removeItem("savedSite");
    }
    baseUrl.value = siteUrl.value.replace(/\/$/, "");
    setTimeout(async () => {
      await initializeDatabase();
      customerInput.value?.focus();
    }, 100);
  } catch (error) {
    msg.value = "❌ Login Failed";
  }
}

async function initializeDatabase() {
  try {
    await window.localDB.init();
    const itemCount = await window.localDB.getItemsCount();
    const custCount = await window.localDB.getCustomersCount();
    
    if (itemCount === 0 || custCount === 0) {
      showSyncDialog.value = true;
      syncStatus.value = "Initializing...";
      isSyncing.value = true;
      await window.erp.syncDatabase();
    } else {
      await window.erp.startBackgroundSync();
    }
  } catch (error) {
    console.error("Init failed:", error);
  }
}

async function manualSync() {
  if (isSyncing.value) return;
  isSyncing.value = true;
  syncStatus.value = "Refreshing...";
  try {
    await window.erp.manualSync();
  } catch (error) {
    syncStatus.value = "Failed";
    setTimeout(() => {
      syncStatus.value = "";
      isSyncing.value = false;
    }, 2000);
  }
}

const customerInput = ref(null);
const customerQuery = ref("");
const customerResults = ref([]);
const customerIndex = ref(0);
const selectedCustomer = ref(null);
const customerPriceList = ref("");

const showCustomerDropdown = computed(() => 
  customerQuery.value && !selectedCustomer.value && customerResults.value.length > 0
);

let customerSearchTimer = null;

async function handleCustomerSearch() {
  clearTimeout(customerSearchTimer);
  
  if (!customerQuery.value || customerQuery.value.trim() === '') {
    customerResults.value = [];
    return;
  }
  
  customerSearchTimer = setTimeout(async () => {
    try {
      const allCustomers = await window.localDB.searchCustomers(customerQuery.value);
      customerResults.value = intelligentCustomerSearch(allCustomers || [], customerQuery.value);
      customerIndex.value = 0;
    } catch (error) {
      customerResults.value = [];
    }
  }, SEARCH_DEBOUNCE_MS);
}

function custDown() {
  if (customerIndex.value < customerResults.value.length - 1) {
    customerIndex.value++;
    scrollDropdownIntoView('dropdown');
  }
}

function custUp() {
  if (customerIndex.value > 0) {
    customerIndex.value--;
    scrollDropdownIntoView('dropdown');
  }
}

function scrollDropdownIntoView(dropdownClass) {
  nextTick(() => {
    const dropdown = document.querySelector('.' + dropdownClass);
    const activeItem = dropdown?.querySelector('.active');
    if (activeItem && dropdown) {
      const itemRect = activeItem.getBoundingClientRect();
      const dropdownRect = dropdown.getBoundingClientRect();
      
      if (itemRect.top < dropdownRect.top) {
        activeItem.scrollIntoView({ block: 'start', behavior: 'smooth' });
      } else if (itemRect.bottom > dropdownRect.bottom) {
        activeItem.scrollIntoView({ block: 'end', behavior: 'smooth' });
      }
    }
  });
}

async function selectCustomer() {
  const cust = customerResults.value[customerIndex.value];
  if (!cust) return;

  customerQuery.value = cust.customer_name;
  selectedCustomer.value = cust;
  customerResults.value = [];

  try {
    const fullCustomer = await window.erp.getCustomer(cust.name);
    selectedCustomer.value = { ...cust, ...fullCustomer };
    customerPriceList.value = await window.erp.getCustomerPriceList(cust.name);
    
    // Refresh ledger and outstanding when customer is selected
    customerLedger.value.loaded = false;
    outstandingBalance.value.loaded = false;
    await Promise.all([loadCustomerLedger(), loadOutstandingBalance()]);
    
    setTimeout(() => focusItem(0), 100);
  } catch (error) {
    console.error(error);
  }
}

function clearCustomerSearch() {
  customerQuery.value = "";
  customerResults.value = [];
  selectedCustomer.value = null;
  customerPriceList.value = "";
}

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

function openErpLink(link) {
  if (!baseUrl.value) return;
  const cleanBase = baseUrl.value.replace(/\/$/, "");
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
  const prev = erpViewBounds.value;
  if (
    prev.x !== nextBounds.x ||
    prev.y !== nextBounds.y ||
    prev.width !== nextBounds.width ||
    prev.height !== nextBounds.height
  ) {
    erpViewBounds.value = nextBounds;
    if (window?.erp?.setViewBounds) {
      window.erp.setViewBounds(nextBounds);
    }
  }
}

const rows = ref([createRow()]);
const itemSearchTimers = {};
const selectedRowIndex = ref(0);
const showQueryPanel = ref(true);
const queriedItem = ref(null);
const baseUrl = ref("");
const erpViewBounds = ref({ x: 0, y: 0, width: 0, height: 0 });

const quickLinkSections = [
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
    links: [
      { label: "Payments", type: "doctype", path: "payment-entry" }
    ]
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

async function handleItemSearch(index) {
  const row = rows.value[index];
  
  if (itemSearchTimers[index]) clearTimeout(itemSearchTimers[index]);
  
  const query = row.item?.trim();
  
  if (!query) {
    row.filteredItems = [];
    row.showDropdown = false;
    return;
  }
  
  itemSearchTimers[index] = setTimeout(async () => {
    try {
      const allItems = await window.localDB.searchItems(query);
      row.filteredItems = intelligentItemSearch(allItems || [], query);
      row.activeIndex = 0;
      row.showDropdown = row.filteredItems.length > 0;
    } catch (error) {
      row.filteredItems = [];
      row.showDropdown = false;
    }
  }, SEARCH_DEBOUNCE_MS);
}

function moveDown(index) {
  const r = rows.value[index];
  if (r.activeIndex < r.filteredItems.length - 1) {
    r.activeIndex++;
    scrollItemDropdownIntoView(index);
  }
}

function moveUp(index) {
  const r = rows.value[index];
  if (r.activeIndex > 0) {
    r.activeIndex--;
    scrollItemDropdownIntoView(index);
  }
}

function scrollItemDropdownIntoView(rowIndex) {
  nextTick(() => {
    const row = rows.value[rowIndex];
    if (row && row.showDropdown) {
      const dropdown = document.querySelector('.item-dropdown[data-row="' + rowIndex + '"]');
      if (dropdown) {
        const activeItem = dropdown.querySelector('.active');
        if (activeItem) {
          const itemRect = activeItem.getBoundingClientRect();
          const dropdownRect = dropdown.getBoundingClientRect();
          
          if (itemRect.top < dropdownRect.top) {
            activeItem.scrollIntoView({ block: 'start', behavior: 'smooth' });
          } else if (itemRect.bottom > dropdownRect.bottom) {
            activeItem.scrollIntoView({ block: 'end', behavior: 'smooth' });
          }
        }
      }
    }
  });
}

function onItemEnter(index) {
  const row = rows.value[index];
  if (!row.showDropdown || !row.filteredItems.length) return;
  selectItem(index);
}

async function selectItem(index) {
  const row = rows.value[index];
  if (!row || !row.filteredItems?.length) return;

  const it = row.filteredItems[row.activeIndex];
  if (!it || !it.name) return;

  row.item = it.item_name;
  row.item_code = it.name;
  row.filteredItems = [];
  row.showDropdown = false;
  focusQty(index);

  console.log("\n===========================================");
  console.log("🎯 SELECTING ITEM:", it.name);
  console.log("===========================================");

  try {
    const params = {
      item_code: it.name,
      price_list: customerPriceList.value,
      customer: selectedCustomer.value?.name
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
    const cachedHistory = salesHistoryCache.get(historyKey);
    let lastSellingRate = 0;
    if (cachedHistory && cachedHistory.length > 0) {
      lastSellingRate = Number(cachedHistory[0].rate) || 0;
    }

    // Extract GST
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
          let cgst = 0, sgst = 0, igst = 0;
          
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
    
    // Get base rate (prefer last selling rate, fallback to price list)
    let baseRate = lastSellingRate > 0 ? lastSellingRate : Number(price.price_list_rate) || 0;
    const baseRateRounded = +baseRate.toFixed(2);
    console.log("💰 Base Rate:", baseRate);
    
    // Set row values
    row.gst_percent = gstPercent;
    row.rate = baseRateRounded;
    row.rate_with_gst = +(baseRateRounded * (1 + row.gst_percent / 100)).toFixed(2);
    
    console.log("\n✅ ROW VALUES SET:");
    console.log("  row.gst_percent =", row.gst_percent);
    console.log("  row.rate =", row.rate);
    console.log("  row.rate_with_gst =", row.rate_with_gst);
    console.log("===========================================\n");

    loadItemDetailsProgressively(row, row.item_code, cachedHistory, baseRateRounded);
  } catch (error) {
    console.error("❌ ERROR:", error);
  }
}

async function loadItemDetailsProgressively(row, itemCode, existingSalesHistory, baseRateUsed) {
  try {
    const customer = selectedCustomer.value?.name || null;
    const basicInfo = await window.erp.getItemBasicInfo({ item_code: itemCode });
    
    // ✅ FIXED: Don't force default - use actual GST rate from item
    const gstRate = Number(basicInfo?.gst_rate) || 0; // 0 if not found, not 18
    const purchasePrice = Number(basicInfo?.purchase_price) || 0;
    
    // Calculate purchase price with GST (will be same if GST is 0)
    const purchasePriceWithGst = purchasePrice * (1 + gstRate / 100);
    
    queriedItem.value = { 
      ...queriedItem.value, 
      ...basicInfo, 
      gst_rate: gstRate,
      purchase_price: purchasePrice,
      purchase_price_with_gst: purchasePriceWithGst,
      loadingBasic: false, 
      loadingHistory: true 
    };
    
    console.log(`✓ Side Panel - Item ${itemCode}: Purchase=${purchasePrice}, GST=${gstRate}%, With GST=${purchasePriceWithGst}`);

    if (row && row.item_code === itemCode && row.gst_percent === 0 && gstRate > 0) {
      row.gst_percent = +gstRate.toFixed(2);
      row.rate_with_gst = +(row.rate * (1 + row.gst_percent / 100)).toFixed(2);
    }
    
    const historyKey = getSalesHistoryKey(itemCode, customer);
    if (existingSalesHistory) {
      salesHistoryCache.set(historyKey, existingSalesHistory);
      queriedItem.value = {
        ...queriedItem.value,
        sales_history: existingSalesHistory,
        loadingHistory: false
      };
    } else {
      const salesHistory = await window.erp.getItemSalesHistory({ item_code: itemCode, customer: customer });
      const history = salesHistory?.sales_history || [];
      salesHistoryCache.set(historyKey, history);

      const lastSellingRate = Number(history[0]?.rate) || 0;
      if (
        lastSellingRate > 0 &&
        row &&
        row.item_code === itemCode &&
        typeof baseRateUsed === "number" &&
        row.rate === baseRateUsed
      ) {
        const lastSellingRateRounded = +lastSellingRate.toFixed(2);
        row.rate = lastSellingRateRounded;
        row.rate_with_gst = +(lastSellingRateRounded * (1 + row.gst_percent / 100)).toFixed(2);
      }

      queriedItem.value = {
        ...queriedItem.value,
        sales_history: history,
        loadingHistory: false
      };
    }
  } catch (error) {
    console.error("Load item details error:", error);
    if (queriedItem.value) {
      queriedItem.value.loadingBasic = false;
      queriedItem.value.loadingHistory = false;
    }
  }
}

function recalculateGST(index) {
  const row = rows.value[index];
  row.rate_with_gst = +(row.rate * (1 + row.gst_percent / 100)).toFixed(2);
}

function removeRow(index) {
  if (rows.value.length > 1) {
    rows.value.splice(index, 1);
    if (selectedRowIndex.value >= rows.value.length) selectedRowIndex.value = rows.value.length - 1;
  }
}

function focusItem(index) {
  requestAnimationFrame(() => document.querySelectorAll(".item-input")[index]?.focus());
}

function focusQty(index) {
  requestAnimationFrame(() => document.querySelectorAll("tbody input[type='number']")[index * 2]?.focus());
}

function focusNextRow(index) {
  if (index === rows.value.length - 1) rows.value.push(createRow());
  selectedRowIndex.value = index + 1;
  focusItem(index + 1);
}

function handleRowClick(index) {
  selectedRowIndex.value = index;
  const row = rows.value[index];
  if (row && row.item_code && showQueryPanel.value) {
    loadItemDetailsProgressively(row, row.item_code, null, row.rate);
  }
}

const validItemsCount = computed(() => rows.value.filter(r => r.item_code && r.qty > 0).length);
const itemsTotal = computed(() => rows.value.reduce((s, r) => s + (r.qty || 0) * (r.rate_with_gst || 0), 0));

function toggleQueryPanel() {
  showQueryPanel.value = !showQueryPanel.value;
  if (!showQueryPanel.value) queriedItem.value = null;
}

const stockClass = computed(() => {
  if (!queriedItem.value) return '';
  const stock = queriedItem.value.stock || 0;
  if (stock > 50) return 'high';
  if (stock > 10) return 'medium';
  return 'low';
});

const avgSalePrice = computed(() => {
  if (!queriedItem.value?.sales_history?.length) return 0;
  return queriedItem.value.sales_history.reduce((s, sale) => s + sale.rate, 0) / queriedItem.value.sales_history.length;
});

const lowestSalePrice = computed(() => {
  if (!queriedItem.value?.sales_history?.length) return 0;
  return Math.min(...queriedItem.value.sales_history.map(s => s.rate));
});

const highestSalePrice = computed(() => {
  if (!queriedItem.value?.sales_history?.length) return 0;
  return Math.max(...queriedItem.value.sales_history.map(s => s.rate));
});

const marginPercent = computed(() => {
  if (!queriedItem.value || !avgSalePrice.value) return 0;
  const purchase = queriedItem.value.purchase_price || 0;
  if (purchase === 0) return 0;
  return ((avgSalePrice.value - purchase) / purchase) * 100;
});

const marginClass = computed(() => {
  const margin = marginPercent.value;
  if (margin > 30) return 'high';
  if (margin > 15) return 'medium';
  return 'low';
});

function clearAll() {
  clearCustomerSearch();
  rows.value = [createRow()];
  queriedItem.value = null;
  selectedRowIndex.value = 0;
  setTimeout(() => customerInput.value?.focus(), 0);
}

async function saveOrder() {
  if (!selectedCustomer.value) {
    alert("⚠️ Select customer");
    return;
  }

  const items = rows.value.filter(r => r.item_code && r.qty > 0).map(r => ({ 
    item_code: r.item_code, qty: r.qty, rate: r.rate
  }));

  if (items.length === 0) {
    alert("⚠️ Add items");
    return;
  }

  try {
    const saved = await window.erp.saveSalesOrder({
      customer: selectedCustomer.value.name,
      selling_price_list: customerPriceList.value,
      items
    });

    alert(`✅ Saved!\n${saved.name}\nTotal: ₹${saved.grand_total}`);
    clearAll();
  } catch (error) {
    alert("❌ Failed: " + error.message);
  }
}

function openLedger() {
  if (!selectedCustomer.value) return;
  showLedgerModal.value = true;
}

function openOutstanding() {
  if (!selectedCustomer.value) return;
  showOutstandingModal.value = true;
}

// Print functions
function printStock() {
  const printWindow = window.open('', '_blank');
  const table = document.getElementById('stock-print-table');
  
  printWindow.document.write(`
    <html>
      <head>
        <title>Stock Report</title>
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
        <h2>Stock Report</h2>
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
  const printWindow = window.open('', '_blank');
  const table = document.getElementById('ledger-print-table');
  
  printWindow.document.write(`
    <html>
      <head>
        <title>Customer Ledger - ${selectedCustomer.value?.customer_name}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          h2 { text-align: center; margin-bottom: 20px; }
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
        <h2>Customer Ledger - ${selectedCustomer.value?.customer_name}</h2>
        <p>Period: ${formatDate(customerLedger.value.fromDate)} to ${formatDate(customerLedger.value.toDate)}</p>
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
  const printWindow = window.open('', '_blank');
  const table = document.getElementById('outstanding-print-table');
  
  printWindow.document.write(`
    <html>
      <head>
        <title>Outstanding Receivables - ${selectedCustomer.value?.customer_name}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          h2 { text-align: center; margin-bottom: 20px; }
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
        <h2>Outstanding Receivables - ${selectedCustomer.value?.customer_name}</h2>
        <p>As of: ${formatDate(new Date().toISOString())}</p>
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

// Dropdown handlers for modals
function handleStockSearchInput() {
  showStockDropdown.value = true;
  stockDropdownIndex.value = 0;
}

function moveStockDropdownDown() {
  if (stockDropdownIndex.value < filteredStockItems.value.length - 1) {
    stockDropdownIndex.value++;
  }
}

function moveStockDropdownUp() {
  if (stockDropdownIndex.value > 0) {
    stockDropdownIndex.value--;
  }
}

function selectStockDropdownItem() {
  if (filteredStockItems.value.length > 0) {
    stockData.value.searchQuery = filteredStockItems.value[stockDropdownIndex.value];
    showStockDropdown.value = false;
  }
}

function clearStockSearch() {
  stockData.value.searchQuery = "";
  showStockDropdown.value = false;
}

function handlePriceSearchInput() {
  showPriceDropdown.value = true;
  priceDropdownIndex.value = 0;
}

function movePriceDropdownDown() {
  if (priceDropdownIndex.value < filteredPriceItems.value.length - 1) {
    priceDropdownIndex.value++;
  }
}

function movePriceDropdownUp() {
  if (priceDropdownIndex.value > 0) {
    priceDropdownIndex.value--;
  }
}

function selectPriceDropdownItem() {
  if (filteredPriceItems.value.length > 0) {
    priceHistoryData.value.searchQuery = filteredPriceItems.value[priceDropdownIndex.value];
    showPriceDropdown.value = false;
  }
}

function clearPriceSearch() {
  priceHistoryData.value.searchQuery = "";
  showPriceDropdown.value = false;
}

function handlePurchaseSearchInput() {
  showPurchaseDropdown.value = true;
  purchaseDropdownIndex.value = 0;
}

function movePurchaseDropdownDown() {
  if (purchaseDropdownIndex.value < filteredPurchaseItems.value.length - 1) {
    purchaseDropdownIndex.value++;
  }
}

function movePurchaseDropdownUp() {
  if (purchaseDropdownIndex.value > 0) {
    purchaseDropdownIndex.value--;
  }
}

function selectPurchaseDropdownItem() {
  if (filteredPurchaseItems.value.length > 0) {
    purchaseHistoryData.value.searchQuery = filteredPurchaseItems.value[purchaseDropdownIndex.value];
    showPurchaseDropdown.value = false;
  }
}

function clearPurchaseSearch() {
  purchaseHistoryData.value.searchQuery = "";
  showPurchaseDropdown.value = false;
}

// Close dropdowns on click outside
onMounted(() => {
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-with-dropdown')) {
      showStockDropdown.value = false;
      showPriceDropdown.value = false;
      showPurchaseDropdown.value = false;
    }
  });
});

watch(showLedgerModal, async (show) => {
  if (show && !customerLedger.value.loaded) await loadCustomerLedger();
});

watch(showOutstandingModal, async (show) => {
  if (show && !outstandingBalance.value.loaded) await loadOutstandingBalance();
});

watch(showStockModal, async (show) => {
  if (show && stockData.value.items.length === 0) await loadStockData();
});

watch(showPriceHistoryModal, async (show) => {
  if (show && priceHistoryData.value.sales.length === 0) await loadPriceHistory();
});

watch(showPurchaseHistoryModal, async (show) => {
  if (show && purchaseHistoryData.value.purchases.length === 0) await loadPurchaseHistory();
});

async function loadCustomerLedger() {
  if (!selectedCustomer.value) return;
  customerLedger.value.loading = true;
  try {
    const data = await window.erp.getCustomerLedger(
      selectedCustomer.value.name,
      customerLedger.value.fromDate,
      customerLedger.value.toDate
    );
    customerLedger.value.entries = data;
    customerLedger.value.loaded = true;
  } catch (error) {
    alert("Failed to load ledger");
  } finally {
    customerLedger.value.loading = false;
  }
}

async function loadOutstandingBalance() {
  if (!selectedCustomer.value) return;
  outstandingBalance.value.loading = true;
  try {
    const data = await window.erp.getOutstandingBalance(selectedCustomer.value.name);
    outstandingBalance.value.invoices = data;
    outstandingBalance.value.loaded = true;
  } catch (error) {
    alert("Failed to load outstanding");
  } finally {
    outstandingBalance.value.loading = false;
  }
}

async function loadStockData() {
  stockData.value.loading = true;
  try {
    const data = await window.erp.getAllStock();
    stockData.value.items = data;
  } catch (error) {
    alert("Failed to load stock");
  } finally {
    stockData.value.loading = false;
  }
}

async function loadPriceHistory() {
  priceHistoryData.value.loading = true;
  try {
    const data = await window.erp.getPriceHistory();
    priceHistoryData.value.sales = data;
  } catch (error) {
    alert("Failed to load prices");
  } finally {
    priceHistoryData.value.loading = false;
  }
}

async function loadPurchaseHistory() {
  purchaseHistoryData.value.loading = true;
  try {
    const data = await window.erp.getPurchaseHistory();
    purchaseHistoryData.value.purchases = data;
  } catch (error) {
    alert("Failed to load purchases");
  } finally {
    purchaseHistoryData.value.loading = false;
  }
}

const uniqueWarehouses = computed(() => {
  return [...new Set(stockData.value.items.map(i => i.warehouse))].sort();
});

const uniqueStockItems = computed(() => {
  return [...new Set(stockData.value.items.map(i => i.item_code))].sort();
});

const filteredStockItems = computed(() => {
  if (!stockData.value.searchQuery) return uniqueStockItems.value;
  
  const query = stockData.value.searchQuery.toLowerCase();
  return uniqueStockItems.value.filter(item => 
    item.toLowerCase().includes(query)
  ).slice(0, 100);
});

const filteredStockData = computed(() => {
  let filtered = stockData.value.items;
  
  if (stockData.value.warehouseFilter) {
    filtered = filtered.filter(item => item.warehouse === stockData.value.warehouseFilter);
  }
  
  if (stockData.value.searchQuery) {
    const query = stockData.value.searchQuery.toLowerCase();
    filtered = filtered.filter(item => 
      item.item_code.toLowerCase().includes(query) ||
      item.item_name.toLowerCase().includes(query)
    );
  }
  
  return filtered;
});

function getStockClass(qty) {
  if (qty > 50) return 'high';
  if (qty > 10) return 'medium';
  return 'low';
}

const uniquePriceHistoryItems = computed(() => {
  return [...new Set(priceHistoryData.value.sales.map(s => s.item_code))].sort();
});

const filteredPriceItems = computed(() => {
  if (!priceHistoryData.value.searchQuery) return uniquePriceHistoryItems.value;
  
  const query = priceHistoryData.value.searchQuery.toLowerCase();
  return uniquePriceHistoryItems.value.filter(item => 
    item.toLowerCase().includes(query)
  ).slice(0, 100);
});

const filteredPriceHistory = computed(() => {
  let filtered = priceHistoryData.value.sales;
  
  if (priceHistoryData.value.searchQuery) {
    const query = priceHistoryData.value.searchQuery.toLowerCase();
    filtered = filtered.filter(sale => 
      sale.item_code.toLowerCase().includes(query) ||
      sale.item_name.toLowerCase().includes(query) ||
      sale.customer.toLowerCase().includes(query)
    );
  }
  
  return filtered;
});

const uniquePurchaseHistoryItems = computed(() => {
  return [...new Set(purchaseHistoryData.value.purchases.map(p => p.item_code))].sort();
});

const filteredPurchaseItems = computed(() => {
  if (!purchaseHistoryData.value.searchQuery) return uniquePurchaseHistoryItems.value;
  
  const query = purchaseHistoryData.value.searchQuery.toLowerCase();
  return uniquePurchaseHistoryItems.value.filter(item => 
    item.toLowerCase().includes(query)
  ).slice(0, 100);
});

const filteredPurchaseHistory = computed(() => {
  let filtered = purchaseHistoryData.value.purchases;
  
  if (purchaseHistoryData.value.searchQuery) {
    const query = purchaseHistoryData.value.searchQuery.toLowerCase();
    filtered = filtered.filter(purchase => 
      purchase.item_code.toLowerCase().includes(query) ||
      purchase.item_name.toLowerCase().includes(query) ||
      purchase.supplier.toLowerCase().includes(query)
    );
  }
  
  return filtered;
});

const ledgerTotalDebit = computed(() => {
  return customerLedger.value.entries.reduce((sum, entry) => sum + entry.debit, 0);
});

const ledgerTotalCredit = computed(() => {
  return customerLedger.value.entries.reduce((sum, entry) => sum + entry.credit, 0);
});

const ledgerBalance = computed(() => {
  return ledgerTotalDebit.value - ledgerTotalCredit.value;
});

const outstandingTotals = computed(() => {
  return outstandingBalance.value.invoices.reduce((totals, inv) => ({
    invoiced: totals.invoiced + inv.invoiced_amount,
    paid: totals.paid + inv.paid_amount,
    outstanding: totals.outstanding + inv.outstanding_amount
  }), { invoiced: 0, paid: 0, outstanding: 0 });
});

onMounted(() => {
  window.erp.getBaseUrl().then((url) => {
    baseUrl.value = url;
  }).catch(() => {
    baseUrl.value = "";
  });

  try {
    const saved = localStorage.getItem("rememberMe") === "true";
    if (saved) {
      rememberMe.value = true;
      user.value = localStorage.getItem("savedUser") || "";
      pass.value = localStorage.getItem("savedPass") || "";
      siteUrl.value = localStorage.getItem("savedSite") || "";
    }
  } catch (e) {
    // Ignore storage errors in restricted environments
  }

  updateErpViewBounds();
  window.addEventListener("resize", updateErpViewBounds);

  window.erp.onSyncProgress((data) => {
    isSyncing.value = true;
    syncStatus.value = data.message || "Syncing...";
    if (data.count) syncProgress.value = Math.min(90, (data.count / 50));
  });
  
  window.erp.onSyncComplete(async (data) => {
    syncStatus.value = "✅ Complete";
    syncProgress.value = 100;
    isSyncing.value = false;
    setTimeout(() => {
      syncStatus.value = "";
      showSyncDialog.value = false;
      syncProgress.value = 0;
    }, 2000);
  });

  window.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (showStockModal.value || showPriceHistoryModal.value || showPurchaseHistoryModal.value || 
          showLedgerModal.value || showOutstandingModal.value) {
        showStockModal.value = false;
        showPriceHistoryModal.value = false;
        showPurchaseHistoryModal.value = false;
        showLedgerModal.value = false;
        showOutstandingModal.value = false;
        return;
      }
      clearAll();
    }
    if (e.ctrlKey && e.key === "s") { e.preventDefault(); saveOrder(); }
    if (e.ctrlKey && e.key === "r") { e.preventDefault(); manualSync(); }
    if (e.ctrlKey && e.key === "1") { e.preventDefault(); showStockModal.value = true; }
    if (e.ctrlKey && e.key === "2") { e.preventDefault(); showPriceHistoryModal.value = true; }
    if (e.ctrlKey && e.key === "3") { e.preventDefault(); showPurchaseHistoryModal.value = true; }
  });
});

onBeforeUnmount(() => {
  window.erp.stopBackgroundSync();
  window.removeEventListener("resize", updateErpViewBounds);
});
</script>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Roboto, 'Open Sans', sans-serif;
  font-size: 15px;
  line-height: 1.6;
  color: #1e293b;
  background: #f1f5f9;
  overflow: hidden;
  font-weight: 400;
  letter-spacing: 0.3px;
}

/* LOGIN */
.login-screen {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 16px;
}

.login-box {
  background: white;
  border-radius: 8px;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
  width: 100%;
  max-width: 380px;
  overflow: hidden;
}

.login-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  padding: 24px;
  text-align: center;
}

.logo { font-size: 40px; margin-bottom: 8px; }
.login-header h2 { font-size: 20px; font-weight: 700; }

.login-form { padding: 24px; }
.login-form input {
  width: 100%;
  padding: 10px 12px;
  font-size: 14px;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  margin-bottom: 12px;
}

.login-form input:focus {
  outline: none;
  border-color: #667eea;
  box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
}

.remember-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #475569;
  margin: 2px 0 12px;
  cursor: pointer;
  user-select: none;
}

.remember-row input {
  width: 16px;
  height: 16px;
  margin: 0;
}

.btn-login {
  width: 100%;
  padding: 10px;
  background: #667eea;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-weight: 600;
  font-size: 14px;
}

.btn-login:hover { background: #5568d3; }
.error-msg {
  margin-top: 12px;
  padding: 8px;
  background: #fee2e2;
  color: #dc2626;
  border-radius: 4px;
  font-size: 13px;
}

/* APP */
.app-fullscreen {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f1f5f9;
}

/* TOP BAR */
.top-bar {
  background: white;
  border-bottom: 1px solid #e2e8f0;
  padding: 10px 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.brand-icon { font-size: 26px; }
.brand h1 { font-size: 18px; font-weight: 700; color: #1e293b; }

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  background: #d1fae5;
  color: #065f46;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
}

.sync-badge {
  padding: 5px 10px;
  background: #dbeafe;
  color: #1e40af;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
}

.btn-icon {
  padding: 7px;
  background: transparent;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
}

.btn-icon:hover { background: #f8fafc; }

.btn-toggle {
  padding: 6px 12px;
  background: #2563eb;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
}

.btn-toggle:hover { background: #1d4ed8; }

/* MAIN */
.main-content {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.left-panel {
  width: 240px;
  padding: 12px 0 12px 12px;
  overflow-y: auto;
}

.left-panel .card {
  height: 100%;
}

.order-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 12px;
  overflow-y: auto;
  gap: 12px;
}

.quick-links {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.quick-links-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.quick-links-group {
  border: 1px dashed #e2e8f0;
  border-radius: 6px;
  background: #f8fafc;
  padding: 8px;
}

.quick-links-title {
  font-size: 11px;
  font-weight: 700;
  color: #475569;
  text-transform: uppercase;
  margin-bottom: 6px;
}

.quick-links-buttons {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.quick-link-btn {
  width: 100%;
  text-align: left;
  padding: 6px 8px;
}

/* CARD */
.card {
  background: white;
  border-radius: 6px;
  box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
  border: 1px solid #e2e8f0;
}

/* CUSTOMER */
.customer-section {
  padding: 14px;
  position: relative;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.section-header label {
  font-size: 12px;
  font-weight: 700;
  color: #475569;
  text-transform: uppercase;
}

.section-header h3 {
  font-size: 13px;
  font-weight: 700;
  color: #1e293b;
  text-transform: uppercase;
}

.badge-sm {
  padding: 3px 8px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 700;
}

.badge-sm.success { background: #10b981; color: white; }

.search-box {
  position: relative;
  display: flex;
  align-items: center;
}

.search-input {
  width: 100%;
  padding: 10px 32px 10px 12px;
  font-size: 14px;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
}

.search-input:focus {
  outline: none;
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
}

.clear-btn {
  position: absolute;
  right: 10px;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #e2e8f0;
  color: #64748b;
  border-radius: 50%;
  font-size: 12px;
  cursor: pointer;
}

.clear-btn:hover { background: #cbd5e1; }

/* DROPDOWN */
.dropdown {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  background: white;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  max-height: 300px;
  overflow-y: auto;
  z-index: 1000;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
  list-style: none;
}

.dropdown li {
  padding: 10px 12px;
  cursor: pointer;
  border-bottom: 1px solid #f1f5f9;
  font-size: 13px;
}

.dropdown li:hover,
.dropdown li.active {
  background: #dbeafe;
}

.cust-name {
  font-weight: 600;
  color: #1e293b;
  margin-bottom: 3px;
}

.cust-meta {
  font-size: 11px;
  color: #64748b;
  margin-top: 2px;
}

.customer-info {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid #e2e8f0;
  display: grid;
  grid-template-columns: auto 1fr auto 1fr;
  gap: 6px 10px;
  font-size: 12px;
}

.info-label {
  font-weight: 600;
  color: #64748b;
}

.info-value {
  color: #1e293b;
}

/* ITEMS */
.items-section {
  flex: 1;
  padding: 14px;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.header-btns {
  display: flex;
  gap: 6px;
}

.btn-sm {
  padding: 6px 10px;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
}

.btn-sm:hover {
  background: #2563eb;
  color: white;
  border-color: #2563eb;
}

.table-wrap {
  flex: 1;
  overflow: auto;
  margin-top: 10px;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

thead {
  position: sticky;
  top: 0;
  background: #f8fafc;
  z-index: 1;
}

th {
  padding: 8px 10px;
  text-align: left;
  font-weight: 700;
  color: #475569;
  border-bottom: 2px solid #e2e8f0;
  font-size: 11px;
  text-transform: uppercase;
}

tbody tr {
  border-bottom: 1px solid #f1f5f9;
}

tbody tr:hover { background: #f8fafc; }
tbody tr.active { background: #dbeafe; }
tbody tr.filled { background: #f0fdf4; }

td { padding: 6px 10px; }

.item-cell { position: relative; }

.item-input {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 3px;
  font-size: 13px;
}

.item-input:focus {
  outline: none;
  border-color: #2563eb;
  background: white;
}

.item-drop {
  z-index: 1001;
}

tbody input[type="number"] {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 3px;
  font-size: 13px;
  text-align: right;
}

tbody input[type="number"]:focus {
  outline: none;
  border-color: #2563eb;
  background: white;
}

.text-center { text-align: center; }
.text-right { text-align: right; }
.strong { font-weight: 700; }

.btn-xs {
  padding: 3px 8px;
  background: transparent;
  border: 1px solid #e2e8f0;
  border-radius: 3px;
  cursor: pointer;
  color: #dc2626;
  font-weight: 700;
  font-size: 12px;
}

.btn-xs:hover {
  background: #dc2626;
  color: white;
  border-color: #dc2626;
}

/* TOTAL BAR */
.total-bar {
  padding: 12px 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.totals {
  display: flex;
  gap: 24px;
}

.total-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.total-item .label {
  font-size: 11px;
  color: #64748b;
  text-transform: uppercase;
  font-weight: 600;
}

.total-item .value {
  font-size: 18px;
  font-weight: 700;
  color: #1e293b;
}

.total-item.grand .value {
  font-size: 22px;
  color: #2563eb;
}

.actions {
  display: flex;
  gap: 8px;
}

.btn-primary,
.btn-secondary {
  padding: 10px 18px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
}

.btn-primary {
  background: #2563eb;
  color: white;
}

.btn-primary:hover {
  background: #1d4ed8;
}

.btn-secondary {
  background: #e2e8f0;
  color: #475569;
}

.btn-secondary:hover {
  background: #cbd5e1;
}

/* QUERY PANEL */
.query-panel {
  width: 320px;
  background: white;
  border-left: 1px solid #e2e8f0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.empty-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  color: #94a3b8;
  text-align: center;
}

.empty-icon {
  font-size: 48px;
  margin-bottom: 10px;
  opacity: 0.5;
}

.query-content {
  padding: 14px;
}

.query-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  padding-bottom: 10px;
  border-bottom: 2px solid #e2e8f0;
}

.query-header h3 {
  font-size: 14px;
  font-weight: 700;
  color: #1e293b;
  flex: 1;
}

.btn-close {
  width: 26px;
  height: 26px;
  background: transparent;
  border: 1px solid #e2e8f0;
  border-radius: 3px;
  cursor: pointer;
  font-size: 16px;
  color: #64748b;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-close:hover {
  background: #f1f5f9;
}

.loading {
  padding: 18px;
  text-align: center;
  color: #2563eb;
  font-size: 13px;
}

.detail-box {
  margin-bottom: 14px;
  padding: 12px;
  background: #f8fafc;
  border-radius: 4px;
}

.detail-box h4 {
  font-size: 12px;
  font-weight: 700;
  color: #475569;
  margin-bottom: 8px;
  text-transform: uppercase;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  padding: 5px 0;
  font-size: 12px;
}

.detail-row span:first-child {
  color: #64748b;
  font-weight: 500;
}

.detail-row span:last-child {
  font-weight: 600;
  color: #1e293b;
}

.stock {
  padding: 3px 8px;
  border-radius: 3px;
  font-weight: 700;
}

.stock.high { background: #d1fae5; color: #065f46; }
.stock.medium { background: #fef3c7; color: #92400e; }
.stock.low { background: #fee2e2; color: #991b1b; }

.price { color: #2563eb; font-weight: 700; }

.sale-row {
  display: flex;
  justify-content: space-between;
  padding: 5px 0;
  font-size: 12px;
  border-bottom: 1px solid #e2e8f0;
}

.high { color: #10b981; }
.medium { color: #f59e0b; }
.low { color: #dc2626; }

.no-data {
  padding: 14px;
  text-align: center;
  color: #94a3b8;
  font-style: italic;
  font-size: 12px;
}

/* CUSTOMER INFO PANEL */
.customer-info-panel {
  position: fixed;
  right: 16px;
  bottom: 16px;
  width: 300px;
  background: white;
  border-radius: 6px;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  border: 2px solid #2563eb;
  z-index: 999;
}

.panel-header {
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  padding: 10px 14px;
  color: white;
  font-weight: 700;
  font-size: 13px;
}

.panel-actions {
  padding: 12px;
  display: flex;
  gap: 8px;
}

.btn-panel {
  flex: 1;
  padding: 10px;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  cursor: pointer;
  font-weight: 600;
  font-size: 12px;
  color: #475569;
}

.btn-panel:hover {
  background: #2563eb;
  color: white;
  border-color: #2563eb;
}

/* MODALS */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
}

.modal {
  background: white;
  border-radius: 6px;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
  width: 90%;
  max-width: 950px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
}

.modal.modal-lg {
  max-width: 1300px;
}

.modal-header {
  padding: 14px 18px;
  border-bottom: 1px solid #e2e8f0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  color: white;
}

.modal-header h2 {
  font-size: 16px;
  font-weight: 700;
}

.modal-header-actions {
  display: flex;
  gap: 8px;
}

.btn-print {
  padding: 6px 12px;
  background: rgba(255,255,255,0.2);
  color: white;
  border: 1px solid rgba(255,255,255,0.3);
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
}

.btn-print:hover {
  background: rgba(255,255,255,0.3);
}

.modal-header .btn-close {
  background: rgba(255,255,255,0.2);
  color: white;
  border: none;
}

.modal-header .btn-close:hover {
  background: rgba(255,255,255,0.3);
}

.modal-body {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 14px;
}

.modal-filters {
  margin-bottom: 12px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.search-with-dropdown {
  position: relative;
  flex: 1;
  min-width: 250px;
}

.filter-input,
.filter-select {
  padding: 8px 12px;
  font-size: 13px;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
}

.filter-input {
  width: 100%;
  padding-right: 35px;
}

.clear-search-btn {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  background: transparent;
  border: none;
  color: #94a3b8;
  font-size: 16px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 3px;
}

.clear-search-btn:hover {
  background: #f1f5f9;
  color: #64748b;
}

.search-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  background: white;
  border: 1px solid #e2e8f0;
  border-top: none;
  border-radius: 0 0 4px 4px;
  max-height: 250px;
  overflow-y: auto;
  z-index: 1000;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
}

.dropdown-item {
  padding: 8px 12px;
  cursor: pointer;
  font-size: 12px;
  border-bottom: 1px solid #f1f5f9;
}

.dropdown-item:hover,
.dropdown-item.active {
  background: #dbeafe;
}

.modal-table {
  flex: 1;
  overflow: auto;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
}

.modal-table table {
  font-size: 12px;
}

.modal-table th {
  background: #f8fafc;
  padding: 8px 10px;
  position: sticky;
  top: 0;
}

.modal-table td {
  padding: 8px 10px;
}

.modal-table .debit { color: #dc2626; }
.modal-table .credit { color: #10b981; }

.modal-table tfoot {
  background: #f8fafc;
  border-top: 2px solid #2563eb;
}

/* SYNC */
.sync-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
}

.sync-dialog {
  background: white;
  padding: 32px;
  border-radius: 8px;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
  text-align: center;
  min-width: 400px;
}

.sync-icon {
  font-size: 52px;
  margin-bottom: 16px;
}

.sync-dialog h2 {
  font-size: 22px;
  color: #1e293b;
  margin-bottom: 10px;
}

.progress-bar {
  width: 100%;
  height: 8px;
  background: #e2e8f0;
  border-radius: 4px;
  overflow: hidden;
  margin: 18px 0;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%);
  transition: width 0.3s ease;
}

/* SCROLLBAR */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track {
  background: #f1f5f9;
}

::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 4px;
}

::-webkit-scrollbar-thumb:hover {
  background: #94a3b8;
}

/* PRINT STYLES */
@media print {
  body { background: white; }
  .modal-header, .modal-filters { display: none !important; }
  button { display: none !important; }
  table { font-size: 11px; }
  th, td { padding: 6px; }
}
</style>
