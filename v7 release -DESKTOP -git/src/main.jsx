import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./src_db.js";
import "./App.css";

console.log("main.jsx loaded - creating React app...");

const root = createRoot(document.getElementById("app"));
root.render(<App />);

console.log("React app mounted successfully");
