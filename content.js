chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "extractPrivacyText") {
    let privacyText = "";
    const candidates = document.querySelectorAll("section, div, article, p");

    candidates.forEach(el => {
      const text = el.innerText.toLowerCase();
      if (text.includes("privacy") || text.includes("data") || text.includes("information")) {
        privacyText += el.innerText + " ";
      }
    });

    const summary = privacyText.trim().slice(0, 30000);
    sendResponse({ summary });
  }
});