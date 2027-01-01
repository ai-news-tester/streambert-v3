import React from "react";
import { createRoot } from "react-dom/client";
import PopoutApp from "./PopoutApp";
import "./../styles/global.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PopoutApp />
  </React.StrictMode>,
);
