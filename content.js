let ModuleInstance = null;
let previousInput = "";
let lastEditableElem = null;

// Load Vakya WASM
const loadVakyaWasm = async () => {
  try {
    const module = await import(chrome.runtime.getURL("Vakya.js"));
    const wasmBinary = await fetch(chrome.runtime.getURL("Vakya.wasm")).then(r => r.arrayBuffer());
    ModuleInstance = await module.default({ wasmBinary });
    console.log("Vakya WASM loaded successfully.");
  } catch (err) {
    console.error("Error loading Vakya WASM:", err);
  }
};

loadVakyaWasm();

// Process input
const processInputWithVakya = (input) => {
  if (!ModuleInstance) {
    console.warn("Vakya WASM is not loaded yet.");
    return "Loading Vakya...";
  }

  const inputWithNewline = input + "\n";
  const inputPtr = ModuleInstance._malloc(inputWithNewline.length + 1);
  ModuleInstance.stringToUTF8(inputWithNewline, inputPtr, inputWithNewline.length + 1);

  let resultStr;
  try {
    resultStr = ModuleInstance.ccall(
      "generate_vakya_prompt",
      "string",
      ["number"],
      [inputPtr]
    );
  } catch (e) {
    resultStr = e.message || "Unknown error occurred";
  }

  ModuleInstance._free(inputPtr);
  return resultStr;
};

// ⚙️ Position Vakya button near input
const positionButtonNearElement = (elem, button) => {
  const rect = elem.getBoundingClientRect();
  button.style.position = "absolute";
  button.style.left = `${rect.right + 10 + window.scrollX}px`;
  button.style.top = `${rect.top + window.scrollY}px`;
};

// ⚙️ Create Vakya button
const createVakyaButton = () => {
  if (document.getElementById("vakya-btn")) return;

  const btn = document.createElement("div");
  btn.id = "vakya-btn";
  btn.innerText = "Vakya";
  btn.style = `
    background: #007bff;
    color: white;
    padding: 6px 10px;
    border-radius: 4px;
    font-weight: bold;
    font-family: sans-serif;
    cursor: pointer;
    z-index: 9999;
    position: absolute;
  `;
  btn.onclick = handleVakyaClick;
  document.body.appendChild(btn);

  if (lastEditableElem) positionButtonNearElement(lastEditableElem, btn);
};

const removeVakyaButton = () => {
  const btn = document.getElementById("vakya-btn");
  if (btn) btn.remove();
};

const removeUndoButton = () => {
  const undo = document.getElementById("vakya-undo");
  if (undo) undo.remove();
};

// ⚙️ Show Undo at same place
const showUndoButton = (inputElem) => {
  removeUndoButton();
  removeVakyaButton();

  const undo = document.createElement("div");
  undo.id = "vakya-undo";
  undo.innerText = "Undo";
  undo.style = `
    background: #28a745;
    color: white;
    padding: 6px 10px;
    border-radius: 4px;
    font-weight: bold;
    font-family: sans-serif;
    cursor: pointer;
    z-index: 9999;
    position: absolute;
  `;
  undo.onclick = () => {
    if ("value" in inputElem) inputElem.value = previousInput;
    else inputElem.innerText = previousInput;
    removeUndoButton();
    createVakyaButton(); // Bring back Vakya after undo
  };

  document.body.appendChild(undo);
  positionButtonNearElement(inputElem, undo);

  // Optional auto-remove after 10 sec
  setTimeout(() => {
    removeUndoButton();
    createVakyaButton(); // Reappear after timeout
  }, 10000);
};

// Show temporary error message
const showError = (msg) => {
  const div = document.createElement("div");
  div.innerText = msg;
  div.className = "vakya-error";
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 3000);
};

// On Vakya click
const handleVakyaClick = () => {
  const active = lastEditableElem;
  if (!active) {
    showError("Click inside a text box to use Vakya.");
    return;
  }

  const inputText = active.value || active.innerText || "";
  previousInput = inputText;

  const resultStr = processInputWithVakya(inputText);

  if (resultStr.startsWith("Exception[")) {
    showError("Vakya Error: " + resultStr.split(":").slice(1).join(":").trim());
  } else if (resultStr === "Loading Vakya...") {
    showError(resultStr);
  } else {
    if (active.tagName === "TEXTAREA" || active.tagName === "INPUT") {
      active.value = resultStr;
    } else if (active.isContentEditable) {
      active.innerText = resultStr;
    } else {
      showError("Cannot replace content in this element.");
      return;
    }
    showUndoButton(active);
  }
};

// ⚙️ Track input and update Vakya button
document.addEventListener("input", () => {
  const active = document.activeElement;
  if (
    active &&
    (active.tagName === "TEXTAREA" || active.tagName === "INPUT" || active.isContentEditable)
  ) {
    lastEditableElem = active;
    const text = active.value || active.innerText || "";
    if (text.includes("@do")) {
      createVakyaButton();
    } else {
      removeVakyaButton();
    }
  }
});

// ⚙️ Reposition Vakya on scroll or resize
window.addEventListener("scroll", () => {
  const btn = document.getElementById("vakya-btn");
  if (btn && lastEditableElem) positionButtonNearElement(lastEditableElem, btn);
  const undo = document.getElementById("vakya-undo");
  if (undo && lastEditableElem) positionButtonNearElement(lastEditableElem, undo);
});

window.addEventListener("resize", () => {
  const btn = document.getElementById("vakya-btn");
  if (btn && lastEditableElem) positionButtonNearElement(lastEditableElem, btn);
  const undo = document.getElementById("vakya-undo");
  if (undo && lastEditableElem) positionButtonNearElement(lastEditableElem, undo);
});
