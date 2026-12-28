/// <reference types="vite/client" />

interface Window {
  /* Set by the Design System's tool.js when WoodBlock frames this page. */
  woodblock?: { visit: (path: string) => void };
}
