import "@a2ui/lit";
import type { A2uiSurface } from "@a2ui/lit";
import { injectBasicCatalogStyles } from "@a2ui/web_core/catalogs/basic/v1";
import { createTripHost } from "./host.js";
import { createTripMessages } from "./wire.js";

injectBasicCatalogStyles();
const host = createTripHost(createTripMessages());
const element = document.querySelector<A2uiSurface>("a2ui-surface");
if (!element) throw new Error("旅行界面容器不存在");
element.surface = host.surface;
window.addEventListener("pagehide", () => host.dispose(), { once: true });
