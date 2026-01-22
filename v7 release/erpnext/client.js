const axios = require("axios");

let api = null;

function initClient({ baseUrl, apiKey, apiSecret }) {
  api = axios.create({
    baseURL: baseUrl,
    headers: {
      Authorization: `token ${apiKey}:${apiSecret}`,
      "Content-Type": "application/json"
    },
    timeout: 15000
  });
}

function ensureLogin() {
  if (!api) throw new Error("Not logged in");
}

async function get(url, params = {}) {
  ensureLogin();
  return api.get(url, { params });
}

async function post(url, data) {
  ensureLogin();
  return api.post(url, data);
}

module.exports = { initClient, get, post };
