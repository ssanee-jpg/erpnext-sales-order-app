const client = require("./client");

async function login({ baseUrl, apiKey, apiSecret }) {
  client.initClient({ baseUrl, apiKey, apiSecret });

  // Lightweight permission test
  await client.get("/api/resource/User", {
    limit_page_length: 1
  });

  return true;
}

module.exports = { login };
