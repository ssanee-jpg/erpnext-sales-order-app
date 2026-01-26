// config.js - ERPNext Sales Order App Configuration
// Copy this file and customize for your ERPNext installation

module.exports = {
  // Your ERPNext site URL (without trailing slash)
  erpUrl: process.env.ERP_URL || "https://your-erpnext-site.com",
  
  // Your company name as it appears in ERPNext
  companyName: process.env.COMPANY_NAME || "Your Company",
  
  // App settings
  app: {
    name: "ERPNext Sales Order",
    version: "1.0.0",
    autoSync: true,
    syncIntervalMinutes: 10
  },
  
  // Window settings
  window: {
    width: 1200,
    height: 800,
    minWidth: 1000,
    minHeight: 600
  }
};

/*
USAGE:

Option 1: Edit this file directly
  - Change erpUrl to your ERPNext URL
  - Change companyName to your company name

Option 2: Use environment variables
  - Set ERP_URL environment variable
  - Set COMPANY_NAME environment variable
  
Example (Windows):
  set ERP_URL=https://mysite.erpnext.com
  set COMPANY_NAME=My Company Name
  npm start

Example (Linux/Mac):
  export ERP_URL=https://mysite.erpnext.com
  export COMPANY_NAME="My Company Name"
  npm start

Option 3: Create .env file (if using dotenv)
  ERP_URL=https://mysite.erpnext.com
  COMPANY_NAME=My Company Name
*/
