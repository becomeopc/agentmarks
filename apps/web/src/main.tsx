import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import { HomePage } from "./pages/HomePage";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <HomePage />
    </React.StrictMode>,
  );
}
