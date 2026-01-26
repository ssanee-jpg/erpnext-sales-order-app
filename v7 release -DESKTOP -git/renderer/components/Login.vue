<template>
  <div style="max-width:400px;margin:50px auto">
    <h3>ERPNext Login</h3>

    <input v-model="baseUrl" placeholder="https://your-erpnext-site.com" /><br /><br />
    <input v-model="apiKey" placeholder="17b81f78947d440" /><br /><br />
    <input v-model="apiSecret" placeholder="ee847c563e65972" /><br /><br />

    <button @click="login">Login</button>
    <p style="color:red">{{ error }}</p>
  </div>
</template>

<script setup>
import { ref } from "vue";

const emit = defineEmits(["success"]);

const baseUrl = ref("https://your-erpnext-site.com");
const apiKey = ref("");
const apiSecret = ref("");
const error = ref("");

async function login() {
  try {
    error.value = "";
    await window.erp.login({
      baseUrl: baseUrl.value,
      apiKey: apiKey.value,
      apiSecret: apiSecret.value
    });
    emit("success");
  } catch (e) {
    error.value = "Login failed";
  }
}
</script>
