const client = require("./client");

async function saveSalesOrder(payload) {
  const res = await client.post("/api/resource/Sales Order", payload);
  return res.data.data;
}

module.exports = { saveSalesOrder };
