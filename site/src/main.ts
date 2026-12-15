import "./style.css";
import "./home.css";
import "./scenes.css";
import "./sprouts.css";
import "./intro.css";
import "./product.css";
import "./library.css";
import "./report.css";
import { enhance } from "./enhance";

if (import.meta.env.DEV) {
  const { mountDev } = await import("./dev");
  mountDev();
}
enhance();

if (import.meta.env.DEV && location.hash) {
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
