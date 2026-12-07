// Ruscha lug'at bo'limlar bo'yicha. Bir xil kalit bir necha faylda bo'lsa, keyingisi ustun.
import core from "./core.js";
import workspace from "./workspace.js";
import analysis from "./analysis.js";
import field from "./field.js";
import catalog from "./catalog.js";
import landing from "./landing.js";
import server from "./server.js";

export default { ...core, ...landing, ...catalog, ...field, ...analysis, ...workspace, ...server };
