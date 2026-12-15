import "./style.css";
import "./home.css";
import "./scenes.css";
import "./sprouts.css";
import "./leafDemos.css";
import "./intro.css";
import "./product.css";
import "./library.css";
import "./report.css";
import "./releases.css";
import "./navigation.css";
import { enhance } from "./enhance";

if (import.meta.env.DEV) {
  const { mountDev } = await import("./dev");
  mountDev();
}
enhance();

if (import.meta.env.DEV && location.hash) {
  const target = document.getElementById(location.hash.slice(1));
  if (!target?.matches('input[name="feature"]')) target?.scrollIntoView();
}
