const client = require("./client");

async function searchCustomers(text) {
  const res = await client.get("/api/resource/Customer", {
    fields: JSON.stringify(["name", "customer_name"]),
    filters: JSON.stringify([
      ["Customer", "customer_name", "like", `%${text}%`]
    ]),
    limit_page_length: 20
  });
  return res.data.data;
}

async function searchItems(text) {
  const res = await client.get("/api/resource/Item", {
    fields: JSON.stringify(["name", "item_name"]),
    filters: JSON.stringify([
      ["Item", "item_name", "like", `%${text}%`],
      ["Item", "disabled", "=", 0]
    ]),
    limit_page_length: 20
  });
  return res.data.data;
}

module.exports = { searchCustomers, searchItems };
