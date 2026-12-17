import "./styles";
import { enhance } from "./enhance";

if (import.meta.env.MODE === "app-welcome") await import("./appFonts");
enhance();
