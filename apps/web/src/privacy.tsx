import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import { PrivacyPage } from "./pages/PrivacyPage";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <PrivacyPage />
    </React.StrictMode>,
  );
}
