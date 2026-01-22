<template>
  <Login v-if="!loggedIn" @success="loggedIn = true" />
  <SalesOrder v-else />
</template>

<script setup>
import { ref } from "vue";
import Login from "./components/Login.vue";
import SalesOrder from "./components/SalesOrder.vue";

const loggedIn = ref(false);
</script>
<template>
  <h1 style="padding:40px">✅ ELECTRON WORKING</h1>
</template>
