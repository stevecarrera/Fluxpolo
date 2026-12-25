import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { capturePrerendered } from "./lib/prerenderedData";

// Service worker is automatically registered by VitePWA plugin

// Read a prerendered guide page before React replaces it, so the first render matches it.
capturePrerendered();

createRoot(document.getElementById("root")!).render(<App />);
