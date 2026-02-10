const supportedLanguages = ["en", "ta"];

const clausePatterns = [
  { pattern: /data may be shared/i, label: "Data Sharing", label_ta: "தரவு பகிர்வு", definition: "Your data may be shared with third parties.", definition_ta: "உங்கள் தரவு மூன்றாம் தரப்பினருடன் பகிரப்படலாம்.", risk: 4 },
  { pattern: /collect.*usage/i, label: "Usage Collection", label_ta: "பயன்பாட்டு சேகரிப்பு", definition: "Your usage behavior may be collected.", definition_ta: "உங்கள் பயன்பாட்டு பழக்கங்கள் சேகரிக்கப்படலாம்.", risk: 1 },
  { pattern: /third[- ]party/i, label: "Third-Party Access", label_ta: "மூன்றாம் தரப்பினரின் அணுகல்", definition: "Third parties may access your data.", definition_ta: "மூன்றாம் தரப்பினருக்கு உங்கள் தரவிற்கான அணுகல் இருக்கலாம்.", risk: 3 },
  { pattern: /store.*location/i, label: "Location Storage", label_ta: "இருப்பிட சேமிப்பு", definition: "Your location may be stored.", definition_ta: "உங்கள் இருப்பிடம் சேமிக்கப்படலாம்.", risk: 3 },
  { pattern: /track.*activity/i, label: "Activity Tracking", label_ta: "செயல்பாட்டு கண்காணிப்பு", definition: "Your actions may be tracked.", definition_ta: "உங்கள் செயல்பாடுகள் கண்காணிக்கப்படலாம்.", risk: 2 },
  { pattern: /personal.*information/i, label: "Personal Info", label_ta: "தனிப்பட்ட தகவல்", definition: "Personal information may be collected.", definition_ta: "தனிப்பட்ட தகவல்கள் சேகரிக்கப்படலாம்.", risk: 2 },
  { pattern: /advertising/i, label: "Advertising", label_ta: "விளம்பரம்", definition: "Your data may be used for ads.", definition_ta: "உங்கள் தரவு விளம்பர நோக்கத்திற்கு பயன்படுத்தப்படலாம்.", risk: 1 }
];

function stripEmojis(text) {
  return text.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, "")
             .replace(/[\uD800-\uDFFF]/g, "")
             .replace(/[^\u0000-\u007F]+/g, "");
}

function chunkText(text, maxLength = 500) {
  const chunks = [];
  let current = "";

  text.split(". ").forEach(sentence => {
    if ((current + sentence).length < maxLength) {
      current += sentence + ". ";
    } else {
      chunks.push(current.trim());
      current = sentence + ". ";
    }
  });

  if (current) chunks.push(current.trim());
  return chunks;
}

async function translateText(text, targetLang) {
  if (!text || typeof text !== "string") return "";
  if (!supportedLanguages.includes(targetLang)) return text;
  if (targetLang === "en") return text;

  const encodedText = encodeURIComponent(text);
  const url = `http://localhost:3000/api/v1/en/${targetLang}/${encodedText}`;

  try {
    const response = await fetch(url);
    const data = await response.json();
    return data.translation && data.translation.trim() !== "" ? data.translation : text;
  } catch (err) {
    console.error("Lingva translation error:", err);
    return text;
  }
}

function analyzeSummary(text) {
  const detected = [];
  let score = 0;

  clausePatterns.forEach(({ pattern, label, risk }) => {
    if (pattern.test(text)) {
      detected.push(label);
      score += risk;
    }
  });

  return { detected, score };
}

function generateAlert(score, detected) {
  let alert = "✅ Low risk.";
  if (score >= 5) alert = "⚠ High privacy risk detected!";
  else if (score >= 3) alert = "⚠ Moderate risk. Review recommended.";

  if (detected.includes("Location Storage")) {
    alert += " 📍 Location data is involved.";
  }
  if (detected.includes("Advertising")) {
    alert += " 🛍 Targeted ads may be shown.";
  }

  return alert;
}

function generateThreePointSummary(text) {
  const points = [];

  if (/collect.*(data|information)/i.test(text)) {
    points.push("Data Collection: Personal data like browsing and purchase history is collected.");
  }
  if (/share|third[- ]party/i.test(text)) {
    points.push("Data Sharing: Information may be shared with affiliates or third parties.");
  }
  if (/consent|governed by.*law/i.test(text)) {
    points.push("Consent & Jurisdiction: Use implies agreement to platform’s privacy terms and local laws.");
  }

  return points.length ? points : ["No major privacy clauses detected."];
}

async function generateClauseDefinitions(detectedLabels, targetLang) {
  const definitions = [];

  clausePatterns.forEach(({ label, label_ta, definition, definition_ta }) => {
    if (detectedLabels.includes(label)) {
      const line = targetLang === "ta"
        ? `🔸 ${label_ta}: ${definition_ta}`
        : `🔸 ${label}: ${definition}`;
      definitions.push(line);
    }
  });

  return definitions;
}

document.addEventListener("DOMContentLoaded", () => {
  const inputTextArea = document.getElementById("inputText");
  const languageSelect = document.getElementById("languageSelect");
  const translateBtn = document.getElementById("translateBtn");

  const outputDiv = document.getElementById("output");
  const clausesDiv = document.getElementById("clauses");
  const scoreDiv = document.getElementById("score");
  const alertDiv = document.getElementById("alert");
  const summaryDiv = document.getElementById("summary");
  const clauseDefDiv = document.getElementById("clauseDefinitions");
  const loadingDiv = document.getElementById("loading");

  // Load saved avoided clauses and bind change events
  chrome.storage.local.get(['avoidedClauses'], (result) => {
    const saved = result.avoidedClauses || [];
    const checkboxes = document.querySelectorAll('#avoidOptions input[type="checkbox"]');
    checkboxes.forEach(cb => {
      cb.checked = saved.includes(cb.value);
      cb.addEventListener('change', () => {
        const updated = Array.from(checkboxes)
          .filter(c => c.checked)
          .map(c => c.value);
        chrome.storage.local.set({ avoidedClauses: updated });
      });
    });
  });

  translateBtn.addEventListener("click", async () => {
    const inputText = inputTextArea.value.trim();
    const targetLang = languageSelect.value;

    if (!inputText) {
      outputDiv.textContent = "Please enter a summary.";
      return;
    }

    loadingDiv.style.display = "block";

    const { detected, score } = analyzeSummary(inputText);

    // Load avoided clauses from storage and alert if matched
    chrome.storage.local.get(['avoidedClauses'], (result) => {
      const avoided = result.avoidedClauses || [];
      const matched = detected.filter(label => avoided.includes(label));
      if (matched.length > 0) {
        alert(`⚠️ You selected to avoid the following clause(s), but they were detected:\n\n• ${matched.join("\n• ")}`);
      }
    });

    const alert = generateAlert(score, detected);
    const summaryPoints = generateThreePointSummary(inputText);
    const clauseDefinitions = await generateClauseDefinitions(detected, targetLang);

    const chunks = chunkText(inputText);
    const translatedChunks = await Promise.all(
      chunks.map(c => translateText(stripEmojis(c), targetLang))
    );
    outputDiv.textContent = translatedChunks.join(" ");

    try {
      const translatedPoints = await Promise.all(
        summaryPoints.map(p => translateText(stripEmojis(p), targetLang))
      );
      summaryDiv.innerHTML = translatedPoints.map(p => `<li>🔹 ${p}</li>`).join("");
    } catch (err) {
      console.error("Bullet translation failed:", err);
      summaryDiv.innerHTML = summaryPoints.map(p => `<li>🔹 ${p}</li>`).join("");
    }

    clausesDiv.textContent = detected.length ? detected.join(", ") : "No sensitive clauses detected.";
    scoreDiv.textContent = `Risk Score: ${score}`;
    alertDiv.textContent = alert;
    clauseDefDiv.innerHTML = clauseDefinitions.map(d => `<li>${d}</li>`).join("");

    loadingDiv.style.display = "none";
  });

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    chrome.tabs.sendMessage(tabs[0].id, { action: "extractPrivacyText" }, (response) => {
      if (response && response.summary) {
        inputTextArea.value = response.summary;

        function showPrivacyAlert(message) {
  const alertBox = document.createElement('div');
  alertBox.innerText = message;
  alertBox.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #f44336;
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    z-index: 9999;
    font-family: sans-serif;
    box-shadow: 0 2px 6px rgba(0,0,0,0.3);
    max-width: 300px;
    line-height: 1.4;
  `;
  document.body.appendChild(alertBox);
  setTimeout(() => alertBox.remove(), 6000); // auto-dismiss after 6 sec
}


        // ✅ NEW: Auto-alert if avoided clauses are detected in extracted summary
        const { detected } = analyzeSummary(response.summary);
        chrome.storage.local.get(['avoidedClauses'], (result) => {
          const avoided = result.avoidedClauses || [];
          const matched = detected.filter(label => avoided.includes(label));
          if (matched.length > 0) {
            alert(`⚠️ You selected to avoid the following clause(s), but they were detected in the auto-extracted summary:\n\n• ${matched.join("\n• ")}`);
          }
        });
      }
    });
  });
});