import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import { InstallPage } from "./pages/InstallPage";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <InstallPage />
    </React.StrictMode>,
  );
}
