<template>
  <div>
    <h2>Sales Order Terminal</h2>
    <p>Customer + Item UI comes next</p>
  </div>
</template>

<script setup>
import { getItemQuery } from "./itemQuery";

// test call (optional)
async function test() {
  const data = await getItemQuery("ITEM-0001");
  console.log("Item Query:", data);
}

// test(); // uncomment ONLY to test in console
</script>
