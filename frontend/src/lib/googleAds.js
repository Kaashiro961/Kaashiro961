const SEND_TO = {
  PURCHASE: "AW-18652306872/o44hCIvo-tIdELi7jr5F",
  SIGNUP: "AW-18652306872/JIgOCLDp-tIdELi7jr5F",
};

export function reportConversion(category, details = {}) {
  if (typeof window.gtag !== "function" || !SEND_TO[category]) return;
  window.gtag("event", "conversion", { send_to: SEND_TO[category], ...details });
}

window.reportConversion = reportConversion;
