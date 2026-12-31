const desktop = document.getElementById("desktop");
const controlCenter = document.getElementById("controlCenter");
const notificationCenter = document.getElementById("notificationCenter");
const launchpad = document.getElementById("launchpad");
const contextMenu = document.getElementById("desktopContextMenu");

const storage = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }
};

const sessionStorageSafe = {
  volatileKey: "",
  get(key, fallback = "") {
    try { return sessionStorage.getItem(key) || (key === "nexus.apiKey" ? this.volatileKey : "") || fallback; }
    catch { return (key === "nexus.apiKey" ? this.volatileKey : "") || fallback; }
  },
  set(key, value) {
    if (key === "nexus.apiKey") this.volatileKey = value;
    try {
      sessionStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    if (key === "nexus.apiKey") this.volatileKey = "";
    try { sessionStorage.removeItem(key); }
    catch { return false; }
    return true;
  }
};

const fsDefault = {
  id: "root", name: "Macintosh HD", type: "folder",
  children: [
    { id:"documents", name:"Documents", type:"folder", children:[
      {id:"project",name:"Projects",type:"folder",children:[
        {id:"readme",name:"README.md",type:"file",content:"# NEXUS OS"}
      ]}
    ]},
    { id:"downloads", name:"Downloads", type:"folder", children:[
      {id:"welcome",name:"Welcome.txt",type:"file",content:"Welcome to NEXUS OS."}
    ]}
  ]
};
let fileSystem = storage.get("nexus.files", fsDefault);
let currentFolderId = "root";
let notes = storage.get("nexus.notes", [
  {id:"welcome-note", title:"Welcome", body:"This is your private NEXUS notebook.", updated:Date.now()}
]);
let assistantMessages = storage.get("nexus.assistant", [
  {role:"assistant", content:"Live AI is unavailable until a provider is configured. I am running in demo mode."}
]);

function setOpen(panel, open) {
  if (!panel) return;
  panel.classList.toggle("open", open);
  panel.setAttribute("aria-hidden", String(!open));
}

function closeFloatingPanels(except) {
  [controlCenter, notificationCenter, launchpad].forEach(panel => {
    if (panel !== except) setOpen(panel, false);
  });
  if (except !== contextMenu) setOpen(contextMenu, false);
}

let topZ = 30;
const windows = new Map();

function focusWindow(win) {
  topZ += 1;
  win.style.zIndex = topZ;
  document.querySelectorAll(".nexus-window.focused").forEach(item => item.classList.remove("focused"));
  win.classList.add("focused");
  windows.forEach((item, name) => {
    const dockItem = document.querySelector(`.dock-app[data-app="${CSS.escape(name)}"]`);
    if (dockItem) dockItem.classList.toggle("running", item === win);
  });
}

function findNode(id, node = fileSystem) {
  if (node.id === id) return node;
  for (const child of node.children || []) {
    const found = findNode(id, child);
    if (found) return found;
  }
  return null;
}

function createWindow(title) {
  const existing = windows.get(title);
  if (existing && !existing.classList.contains("minimized")) {
    existing.classList.remove("minimized");
    setOpen(existing, true);
    focusWindow(existing);
    return existing;
  }

  const win = document.createElement("section");
  win.className = "nexus-window";
  win.setAttribute("aria-label", `${title} window`);
  win.innerHTML = `
    <div class="window-toolbar">
      <div class="traffic-lights">
        <button class="traffic close" aria-label="Close"></button>
        <button class="traffic minimize" aria-label="Minimize"></button>
        <button class="traffic maximize" aria-label="Maximize"></button>
      </div>
      <span class="app-toolbar-content">${title}</span>
    </div>
    <div class="nexus-window-body"></div>
    <span class="window-resize" aria-hidden="true"></span>`;
  desktop.appendChild(win);

  const offset = 24 * (windows.size % 5);
  win.style.left = `calc(50% - 380px + ${offset}px)`;
  win.style.top = `calc(54% - 250px + ${offset}px)`;
  windows.set(title, win);
  focusWindow(win);

  win.querySelector(".window-toolbar").addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    startDrag(event, win);
  });
  win.querySelector(".window-resize").addEventListener("pointerdown", event => startResize(event, win));
  win.querySelector(".close").addEventListener("click", () => {
    win.remove();
    windows.delete(title);
  });
  win.querySelector(".minimize").addEventListener("click", () => win.classList.add("minimized"));
  win.querySelector(".maximize").addEventListener("click", () => win.classList.toggle("maximized"));
  win.addEventListener("pointerdown", () => focusWindow(win));
  return win;
}

function constrainWindow(win) {
  const rect = win.getBoundingRect?.() || win.getBoundingClientRect();
  let left = parseFloat(win.style.left) || rect.left;
  let top = parseFloat(win.style.top) || rect.top;
  if (rect.width > desktop.clientWidth - 16) left = 8;
  if (rect.height > desktop.clientHeight - 118) top = 40;
  left = Math.max(0, Math.min(left, desktop.clientWidth - Math.min(rect.width, desktop.clientWidth)));
  top = Math.max(32, Math.min(top, desktop.clientHeight - 80));
  win.style.left = `${left}px`;
  win.style.top = `${top}px`;
}

function startDrag(event, win) {
  if (win.classList.contains("maximized")) return;
  focusWindow(win);
  const rect = win.getBoundingClientRect();
  const dx = event.clientX - rect.left;
  const dy = event.clientY - rect.top;
  win.classList.add("dragging");
  win.setPointerCapture(event.pointerId);

  const move = moveEvent => {
    win.style.left = `${moveEvent.clientX - dx}px`;
    win.style.top = `${moveEvent.clientY - dy}px`;
  };
  const stop = () => {
    win.classList.remove("dragging");
    win.removeEventListener("pointermove", move);
    win.removeEventListener("pointerup", stop);
    constrainWindow(win);
  };
  win.addEventListener("pointermove", move);
  win.addEventListener("pointerup", stop);
}

function startResize(event, win) {
  if (win.classList.contains("maximized")) return;
  event.stopPropagation();
  focusWindow(win);
  const rect = win.getBoundingClientRect();
  const sx = event.clientX;
  const sy = event.clientY;
  const sw = rect.width;
  const sh = rect.height;
  win.setPointerCapture(event.pointerId);

  const move = moveEvent => {
    win.style.width = `${Math.max(360, sw + moveEvent.clientX - sx)}px`;
    win.style.height = `${Math.max(220, sh + moveEvent.clientY - sy)}px`;
  };
  const stop = () => {
    win.removeEventListener("pointermove", move);
    win.removeEventListener("pointerup", stop);
  };
  win.addEventListener("pointermove", move);
  win.addEventListener("pointerup", stop);
}

function renderFileApp(win) {
  const folder = findNode(currentFolderId) || fileSystem;
  let selectedNodeId = null;
  win.querySelector(".nexus-window-body").innerHTML = `
    <div class="file-app">
      <aside class="file-sidebar">
        <strong style="display:block;font-size:9px;color:#8a8d94;margin:6px 8px">Favorites</strong>
        <button data-folder="root" class="${folder.id==="root"?"active":""}">Macintosh HD</button>
        <button data-folder="documents" class="${folder.id==="documents"?"active":""}">Documents</button>
        <button data-folder="downloads" class="${folder.id==="downloads"?"active":""}">Downloads</button>
        ${folder.id !== "root" ? `<button data-folder="${folder.id}" class="active">${folder.name}</button>` : ""}
      </aside>
      <main class="file-main">
        <div class="file-actions">
          <input id="fileSearch" type="search" placeholder="Search ${folder.name}" aria-label="Search files">
          <button data-file-action="new-folder">New Folder</button>
          <button data-file-action="new-file">New File</button>
          <button data-file-action="rename">Rename</button>
          <button data-file-action="delete">Delete</button>
        </div>
        <div class="file-grid" id="fileGrid"></div>
      </main>
    </div>`;

  function renderGrid(query="") {
    const grid = win.querySelector("#fileGrid");
    const children = (folder.children || []).filter(item => item.name.toLowerCase().includes(query.toLowerCase()));
    grid.innerHTML = children.map(item => `
      <button class="file-item" data-node="${item.id}">
        ${item.type==="folder"
          ? '<span class="folder-icon"><span class="folder-tab"></span><span class="folder-face"></span></span>'
          : '<span class="file-glyph">TXT</span>'}
        <span>${item.name}</span>
      </button>`).join("") || `<span style="color:#89909a;font-size:11px">Folder is empty</span>`;
  }
  renderGrid();

  win.querySelectorAll("[data-folder]").forEach(button => button.addEventListener("click", () => {
    currentFolderId = button.dataset.folder;
    renderFileApp(win);
  }));
  win.querySelector("#fileSearch").addEventListener("input", event => renderGrid(event.target.value));
  win.querySelectorAll(".file-item").forEach(button => button.addEventListener("click", () => {
    const node = findNode(button.dataset.node);
    if (!node) return;
    selectedNodeId = node.id;
    if (node.type === "folder") {
      currentFolderId = node.id;
      renderFileApp(win);
    } else {
      openNotes(node.name, node.content || "");
    }
  }));
  win.querySelectorAll("[data-file-action]").forEach(button => button.addEventListener("click", () => fileAction(button.dataset.fileAction, win, selectedNodeId)));
}

function fileAction(action, win, selectedNodeId) {
  const parent = findNode(currentFolderId) || fileSystem;
  if (action === "new-folder") {
    const name = prompt("Folder name", "Untitled Folder");
    if (!name) return;
    parent.children.push({id:`folder-${Date.now()}`,name:name.trim(),type:"folder",children:[]});
  }
  if (action === "new-file") {
    const name = prompt("File name", "Untitled.txt");
    if (!name) return;
    parent.children.push({id:`file-${Date.now()}`,name:name.trim(),type:"file",content:""});
  }
  if (action === "rename" || action === "delete") {
    if (!selectedNodeId) {
      alert("Select a file or folder first.");
      return;
    }
    const node = findNode(selectedNodeId);
    if (!node) return;
    if (action === "rename") {
      const name = prompt("Rename", node.name);
      if (name?.trim()) node.name = name.trim();
    } else {
      parent.children = parent.children.filter(child => child.id !== node.id);
    }
  }
  storage.set("nexus.files", fileSystem);
  renderFileApp(win);
}

function openNotes(title = "", body = "") {
  const win = createWindow("Notes");
  const bodyEl = win.querySelector(".nexus-window-body");
  if (title) {
    const existing = notes.find(note => note.title === title);
    if (existing) {
      existing.body = body;
      existing.updated = Date.now();
    } else {
      notes.unshift({id:`note-${Date.now()}`,title,body,updated:Date.now()});
    }
    storage.set("nexus.notes", notes);
  }
  let selectedId = notes[0]?.id;

  function renderNotes(query="") {
    const filtered = notes.filter(note =>
      note.title.toLowerCase().includes(query.toLowerCase()) ||
      note.body.toLowerCase().includes(query.toLowerCase())
    );
    bodyEl.innerHTML = `
      <div class="notes-app-view">
        <aside class="notes-list">
          <input class="notes-search" type="search" placeholder="Search Notes" aria-label="Search notes">
          <div class="notes-actions">
            <button class="app-button" data-note-action="new">New</button>
            <button class="app-button" data-note-action="delete">Delete</button>
          </div>
          <div id="noteRows"></div>
        </aside>
        <section class="notes-editor">
          <input id="noteTitle" aria-label="Note title" placeholder="Title">
          <textarea id="noteBody" aria-label="Note body" placeholder="Start writing..."></textarea>
        </section>
      </div>`;
    const rows = bodyEl.querySelector("#noteRows");
    rows.innerHTML = filtered.map(note => `
      <button class="note-row ${note.id===selectedId?"active":""}" data-note-id="${note.id}">
        <strong>${escapeHTML(note.title || "Untitled")}</strong>
        <small>${escapeHTML(note.body || "No text")}</small>
      </button>`).join("") || `<small style="color:#89909a">No notes found</small>`;
    const selected = notes.find(note => note.id === selectedId) || filtered[0];
    if (selected) {
      selectedId = selected.id;
      bodyEl.querySelector("#noteTitle").value = selected.title;
      bodyEl.querySelector("#noteBody").value = selected.body;
    }

    bodyEl.querySelector(".notes-search").addEventListener("input", event => renderNotes(event.target.value));
    bodyEl.querySelectorAll(".note-row").forEach(row => row.addEventListener("click", () => {
      selectedId = row.dataset.noteId;
      renderNotes(bodyEl.querySelector(".notes-search").value);
    }));
    bodyEl.querySelector('[data-note-action="new"]').addEventListener("click", () => {
      const note = {id:`note-${Date.now()}`,title:"Untitled",body:"",updated:Date.now()};
      notes.unshift(note);
      selectedId = note.id;
      storage.set("nexus.notes", notes);
      renderNotes();
    });
    bodyEl.querySelector('[data-note-action="delete"]').addEventListener("click", () => {
      notes = notes.filter(note => note.id !== selectedId);
      selectedId = notes[0]?.id;
      storage.set("nexus.notes", notes);
      renderNotes();
    });
    const titleInput = bodyEl.querySelector("#noteTitle");
    const bodyInput = bodyEl.querySelector("#noteBody");
    const save = () => {
      const note = notes.find(item => item.id === selectedId);
      if (!note) return;
      note.title = titleInput.value;
      note.body = bodyInput.value;
      note.updated = Date.now();
      storage.set("nexus.notes", notes);
    };
    titleInput.addEventListener("input", save);
    bodyInput.addEventListener("input", save);
  }
  renderNotes();
  return win;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
}

function openTerminal() {
  const win = createWindow("Terminal");
  const body = win.querySelector(".nexus-window-body");
  let history = [];
  body.innerHTML = `
    <div class="terminal-view">
      <div class="terminal-output" id="terminalOutput">NEXUS safe terminal\nType "help" for commands.\n</div>
      <div class="terminal-line"><span>guest@nexus ~ %</span><input id="terminalInput" autocomplete="off" aria-label="Terminal command"></div>
    </div>`;
  const input = body.querySelector("#terminalInput");
  input.focus();
  input.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    const command = input.value.trim();
    history.push(command);
    input.value = "";
    const output = body.querySelector("#terminalOutput");
    if (!command) return;
    if (command === "clear") {
      output.textContent = "";
      return;
    }
    const [name, ...args] = command.split(/\s+/);
    let result = "";
    switch (name) {
      case "help": result = "Available commands: help, clear, date, time, ls, whoami, echo, neofetch"; break;
      case "date": result = new Date().toDateString(); break;
      case "time": result = new Date().toLocaleTimeString(); break;
      case "ls": result = ["Documents/", "Downloads/"].join("\n"); break;
      case "whoami": result = "guest"; break;
      case "echo": result = args.join(" "); break;
      case "neofetch":
        result = "NEXUS OS 1.0\\nBrowser-based desktop\\nShell: nexus-sh\\nTheme: macOS";
        break;
      default: result = `command not found: ${name}`;
    }
    output.textContent += `guest@nexus ~ % ${command}\n${result}\n`;
    body.querySelector(".terminal-view").scrollTop = body.querySelector(".terminal-view").scrollHeight;
  });
}

function openSettings() {
  const win = createWindow("System Settings");
  const body = win.querySelector(".nexus-window-body");
  const prefs = storage.get("nexus.settings", {wallpaper:"sunset",theme:"light"});
  const aiProvider = storage.get("nexus.aiProvider", "openai");
  const modelOptions = AI_MODELS[aiProvider] || AI_MODELS.openai;
  const aiModel = getAIModel(aiProvider);
  const hasSavedApiKey = Boolean(sessionStorageSafe.get("nexus.apiKey"));
  const providerLabel = aiProvider === "gemini" ? "Gemini API key" : "OpenAI API key";
  const voiceOutput = storage.get("nexus.voiceOutput", true);
  body.innerHTML = `
    <div class="settings-view">
      <aside class="settings-sidebar">
        <button class="active">Wallpaper</button>
        <button>Appearance</button>
        <button>Desktop & Dock</button>
      </aside>
      <main class="settings-content">
        <div class="setting-card">
          <strong style="font-size:12px">Wallpaper</strong>
          <div class="wallpaper-options" style="margin-top:10px">
            <button class="wallpaper-sunset ${prefs.wallpaper==="sunset"?"active":""}" data-wallpaper="sunset" aria-label="Sunset wallpaper"></button>
            <button class="wallpaper-blue ${prefs.wallpaper==="blue"?"active":""}" data-wallpaper="blue" aria-label="Blue wallpaper"></button>
            <button class="wallpaper-aurora ${prefs.wallpaper==="aurora"?"active":""}" data-wallpaper="aurora" aria-label="Aurora wallpaper"></button>
            <button class="wallpaper-mono ${prefs.wallpaper==="mono"?"active":""}" data-wallpaper="mono" aria-label="Monochrome wallpaper"></button>
          </div>
        </div>
        <div class="setting-card">
          <strong style="font-size:12px">Appearance</strong>
          <select id="themeSelect" class="settings-input" style="margin-left:12px">
            <option value="light" ${prefs.theme==="light"?"selected":""}>Light</option>
            <option value="dark" ${prefs.theme==="dark"?"selected":""}>Dark</option>
          </select>
        </div>
        <div class="setting-card">
          <strong style="font-size:12px">AI Provider</strong>
          <div style="display:flex;gap:8px;margin-top:8px">
            <select id="aiProvider" class="settings-input">
              <option value="openai" ${aiProvider==="openai"?"selected":""}>OpenAI Responses API</option>
              <option value="gemini" ${aiProvider==="gemini"?"selected":""}>Gemini API</option>
            </select>
            <select id="aiModel" class="settings-input" aria-label="AI model">
              ${modelOptions.map(model => `<option value="${model}" ${aiModel===model?"selected":""}>${model}</option>`).join("")}
            </select>
          </div>
           <div class="api-key-row">
             <input id="aiApiKey" class="settings-input" type="password" autocomplete="off"
               placeholder="${hasSavedApiKey ? `${providerLabel} saved for this tab` : `Enter ${providerLabel}`}"
               aria-label="${providerLabel}">
             <button class="app-button" id="toggleApiKey" type="button">Show</button>
             <button class="app-button" id="saveApiKey" type="button">Save</button>
             <button class="app-button" id="clearApiKey" type="button">Clear</button>
           </div>
           <small class="api-key-warning">Enter your provider key here, then press Save or Test Connection. It stays masked and is held for this tab session only. A server proxy is safer.</small>
          <input id="aiEndpoint" class="settings-input" type="text" style="width:100%;margin-top:8px"
            placeholder="/api/chat"
            value="${escapeHTML(storage.get("nexus.aiEndpoint","/api/chat"))}">
          <button class="app-button" id="testAIConnection" style="margin-top:9px">Test Connection</button>
          <span class="connection-pill" id="settingsConnection" style="margin-left:8px">${hasSavedApiKey ? "Key saved — test connection" : "No key saved"}</span>
        </div>
        <div class="setting-card">
          <strong style="font-size:12px">Voice</strong>
          <label style="display:flex;align-items:center;gap:8px;margin-top:9px;font-size:11px">
            <input id="voiceOutputToggle" type="checkbox" ${voiceOutput?"checked":""}> Speak assistant responses
          </label>
        </div>
        <div class="setting-card">
          <button class="app-button" id="resetSettings">Reset All Settings</button>
        </div>
      </main>
    </div>`;
  body.querySelectorAll("[data-wallpaper]").forEach(button => button.addEventListener("click", () => {
    body.querySelectorAll("[data-wallpaper]").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    applyWallpaper(button.dataset.wallpaper);
  }));
  body.querySelector("#themeSelect").addEventListener("change", event => applyTheme(event.target.value));
  body.querySelector("#aiEndpoint").addEventListener("change", event => {
    storage.set("nexus.aiEndpoint", event.target.value.trim());
  });
  body.querySelector("#aiProvider").addEventListener("change", event => {
    const provider = event.target.value;
    storage.set("nexus.aiProvider", provider);
    const modelInput = body.querySelector("#aiModel");
    const models = AI_MODELS[provider] || AI_MODELS.openai;
    modelInput.replaceChildren(...models.map(model => new Option(model, model)));
    modelInput.value = models[0];
    storage.set("nexus.aiModel", modelInput.value);
  });
  body.querySelector("#aiModel").addEventListener("change", event => {
    storage.set("nexus.aiModel", event.target.value.trim() || "gpt-4.1-mini");
  });
  body.querySelector("#toggleApiKey").addEventListener("click", event => {
    const input = body.querySelector("#aiApiKey");
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    event.target.textContent = showing ? "Show" : "Hide";
  });
  body.querySelector("#saveApiKey").addEventListener("click", () => {
    const input = body.querySelector("#aiApiKey");
    const key = input.value.trim();
    if (!key) {
      setIslandState("error", "Enter a provider API key");
      return;
    }
    const persisted = sessionStorageSafe.set("nexus.apiKey", key);
    const status = body.querySelector("#settingsConnection");
    status.textContent = persisted ? "Saved for this tab — test connection" : "Saved in memory — test connection";
    status.className = "connection-pill";
    setIslandState("success", persisted ? "API key saved for this tab" : "API key held until page closes");
  });
  body.querySelector("#clearApiKey").addEventListener("click", () => {
    sessionStorageSafe.remove("nexus.apiKey");
    const input = body.querySelector("#aiApiKey");
    input.value = "";
    input.type = "password";
    input.placeholder = "Enter provider API key";
    const status = body.querySelector("#settingsConnection");
    status.textContent = "Key cleared";
    status.className = "connection-pill offline";
    setIslandState("success", "API key cleared");
  });
  body.querySelector("#voiceOutputToggle").addEventListener("change", event => {
    storage.set("nexus.voiceOutput", event.target.checked);
  });
  body.querySelector("#testAIConnection").addEventListener("click", async event => {
    const status = body.querySelector("#settingsConnection");
    status.textContent = "Testing";
    status.className = "connection-pill";
    event.target.disabled = true;
    try {
      const typedKey = body.querySelector("#aiApiKey").value.trim();
      if (typedKey) sessionStorageSafe.set("nexus.apiKey", typedKey);
      const provider = body.querySelector("#aiProvider").value;
      const model = body.querySelector("#aiModel").value;
      const key = sessionStorageSafe.get("nexus.apiKey");
      if (!key) throw new Error("Enter and save a provider API key first.");
      await requestAI([{role:"user",content:"Reply with exactly: NEXUS connection successful"}], model, {timeoutMs:30000});
      status.textContent = "Connected";
      status.className = "connection-pill online";
      status.title = `${provider === "gemini" ? "Gemini" : "OpenAI"} connected using ${model}.`;
      status.setAttribute("aria-label", status.title);
      setIslandState("success", "AI connected");
    } catch (error) {
      const message = error.name === "AbortError" ? "Connection test timed out." : error.message || "Provider unavailable.";
      status.textContent = message.length > 42 ? `${message.slice(0,39)}...` : message;
      status.className = "connection-pill offline";
      status.title = message;
      status.setAttribute("aria-label", message);
      setIslandState("error", "AI unavailable");
    } finally {
      event.target.disabled = false;
    }
  });
  body.querySelector("#resetSettings").addEventListener("click", () => {
    localStorage.removeItem("nexus.settings");
    localStorage.removeItem("nexus.aiEndpoint");
    localStorage.removeItem("nexus.aiModel");
    localStorage.removeItem("nexus.aiProvider");
    localStorage.removeItem("nexus.voiceOutput");
    sessionStorageSafe.remove("nexus.apiKey");
    applyWallpaper("sunset");
    applyTheme("light");
    body.querySelector("#aiEndpoint").value = "";
  });
}

function applyWallpaper(name) {
  const wallpapers = {
    sunset:"radial-gradient(ellipse at 12% 82%,rgba(255,187,118,.96) 0 7%,transparent 25%),radial-gradient(ellipse at 49% 68%,rgba(124,145,220,.82) 0 12%,transparent 31%),radial-gradient(ellipse at 78% 30%,rgba(193,111,211,.82) 0 10%,transparent 29%),linear-gradient(145deg,#172552,#5a679d,#d28cb1,#f0a86e)",
    blue:"linear-gradient(145deg,#081426 0%,#315d9e 48%,#89bce5 100%)",
    aurora:"linear-gradient(145deg,#19202d 0%,#2f8e86 55%,#d1b478 100%)",
    mono:"linear-gradient(145deg,#171717 0%,#777777 55%,#d9d9d9 100%)"
  };
  desktop.style.background = wallpapers[name] || wallpapers.sunset;
  const prefs = storage.get("nexus.settings", {wallpaper:"sunset",theme:"light"});
  prefs.wallpaper = name;
  storage.set("nexus.settings", prefs);
}

function applyTheme(theme) {
  desktop.classList.toggle("theme-dark", theme === "dark");
  const prefs = storage.get("nexus.settings", {wallpaper:"sunset",theme:"light"});
  prefs.theme = theme;
  storage.set("nexus.settings", prefs);
}

const AI_MODELS = Object.freeze({
  openai:["gpt-4.1-mini","gpt-4.1","gpt-4o-mini"],
  gemini:["gemini-2.5-flash","gemini-2.5-pro","gemini-2.0-flash"]
});

function getAIModel(provider = storage.get("nexus.aiProvider", "openai")) {
  const models = AI_MODELS[provider] || AI_MODELS.openai;
  const savedModel = storage.get("nexus.aiModel", "");
  if (models.includes(savedModel)) return savedModel;
  const defaultModel = models[0];
  storage.set("nexus.aiModel", defaultModel);
  return defaultModel;
}

async function requestGemini(messages, model, options = {}) {
  const apiKey = sessionStorageSafe.get("nexus.apiKey");
  if (!apiKey) return null;
  const controller = options.controller || new AbortController();
  const timeout = options.timeoutMs ? setTimeout(() => controller.abort(), options.timeoutMs) : null;
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          "x-goog-api-key":apiKey
        },
        body:JSON.stringify({
          contents: messages.map(message => ({
            role: message.role === "assistant" ? "model" : "user",
            parts: [{text:message.content}]
          }))
        }),
        signal:controller.signal
      }
    );
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || `Gemini returned HTTP ${response.status}`);
    return data.candidates?.[0]?.content?.parts?.map(part => part.text).filter(Boolean).join("\n")
      || "No response was returned.";
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

async function requestAI(messages, model, options = {}) {
  const provider = storage.get("nexus.aiProvider", "openai");
  return provider === "gemini"
    ? requestGemini(messages, model, options)
    : requestOpenAI(messages, model, options);
}

async function requestOpenAI(messages, model, options = {}) {
  const apiKey = sessionStorageSafe.get("nexus.apiKey");
  if (!apiKey) return null;
  const controller = options.controller || new AbortController();
  const timeout = options.timeoutMs ? setTimeout(() => controller.abort(), options.timeoutMs) : null;
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method:"POST",
      headers:{
        "Authorization":`Bearer ${apiKey}`,
        "Content-Type":"application/json"
      },
      body:JSON.stringify({
        model,
        input: messages.map(message => ({
          role: message.role === "assistant" ? "assistant" : "user",
          content: [{type:"input_text", text:message.content}]
        }))
      }),
      signal:controller.signal
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error?.message || `Provider returned ${response.status}`);
    }
    return data.output_text || data.output?.map(item =>
      item.content?.map(part => part.text).join("")
    ).filter(Boolean).join("\n") || "No response was returned.";
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

const island = document.getElementById("dynamicIsland");
const islandStatus = document.getElementById("islandStatus");
const islandMic = document.getElementById("islandMic");
let recognition = null;
let listening = false;

function setIslandState(state, text) {
  island.classList.remove("listening","processing","speaking","error");
  if (["listening","processing","speaking","error"].includes(state)) island.classList.add(state);
  if (text) islandStatus.textContent = text;
  islandMic?.classList.toggle("listening", state === "listening");
  if (state === "success") islandStatus.textContent = text || "JARVIS ready";
}

function toggleIsland(forceOpen) {
  const open = typeof forceOpen === "boolean" ? forceOpen : !island.classList.contains("expanded");
  island.classList.toggle("expanded", open);
  island.setAttribute("aria-expanded", String(open));
  island.setAttribute("aria-label", open ? "Collapse JARVIS" : "Expand JARVIS");
  if (!open) setIslandState("success", "JARVIS ready");
}

island.addEventListener("click", event => {
  if (event.target.closest("button")) return;
  toggleIsland();
});
island.addEventListener("keydown", event => {
  if ((event.key === "Enter" || event.key === " ") && event.target === island) {
    event.preventDefault();
    toggleIsland();
  }
});
document.getElementById("islandClose").addEventListener("click", event => {
  event.stopPropagation();
  stopVoiceInput();
  toggleIsland(false);
});

function speakText(text) {
  if (!("speechSynthesis" in window) || !storage.get("nexus.voiceOutput", true)) {
    setIslandState("error", "Voice output unavailable");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  utterance.pitch = 1;
  utterance.onstart = () => setIslandState("speaking", "Speaking...");
  utterance.onend = () => setIslandState("success", "JARVIS ready");
  utterance.onerror = () => setIslandState("error", "Voice output stopped");
  window.speechSynthesis.speak(utterance);
}

function stopVoiceInput() {
  listening = false;
  if (recognition) {
    try { recognition.stop(); } catch {}
  }
  islandMic?.classList.remove("listening");
  if (!island.classList.contains("speaking")) setIslandState("success", "JARVIS ready");
}

function startVoiceInput(onResult) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    setIslandState("error", "Speech recognition unavailable");
    alert("Voice input is unavailable in this browser. Use the text chat or a browser with Web Speech API support.");
    return;
  }
  if (listening) {
    stopVoiceInput();
    return;
  }
  try {
    recognition = new SpeechRecognition();
    recognition.lang = storage.get("nexus.voiceLanguage", "en-US");
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      listening = true;
      toggleIsland(true);
      setIslandState("listening", "Listening...");
    };
    recognition.onresult = event => {
      let transcript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setIslandState("listening", transcript || "Listening...");
      if (event.results[event.results.length - 1].isFinal) {
        listening = false;
        setIslandState("processing", "Processing...");
        onResult(transcript.trim());
      }
    };
    recognition.onerror = event => {
      listening = false;
      setIslandState("error", event.error === "not-allowed" ? "Microphone permission denied" : `Voice error: ${event.error}`);
    };
    recognition.onend = () => {
      if (listening) listening = false;
      islandMic?.classList.remove("listening");
    };
    recognition.start();
  } catch (error) {
    setIslandState("error", "Could not start microphone");
  }
}

islandMic.addEventListener("click", event => {
  event.stopPropagation();
  startVoiceInput(text => {
    openAssistant();
    setTimeout(() => {
      const win = windows.get("NEXUS AI");
      if (!win) return;
      const input = win.querySelector("#assistantInput");
      const form = win.querySelector("#assistantForm");
      if (input && form) {
        input.value = text;
        form.requestSubmit();
      }
    }, 80);
  });
});

async function checkAIConnection(status) {
  if (!status) return;
  const endpoint = storage.get("nexus.aiEndpoint", "/api/chat");
  status.className = "connection-pill";
  status.textContent = "Checking";
  try {
    const apiKey = sessionStorageSafe.get("nexus.apiKey");
    if (apiKey) {
      const provider = storage.get("nexus.aiProvider","openai");
      const model = getAIModel(provider);
      await requestAI([{role:"user",content:"NEXUS connection test"}], model, {timeoutMs:30000});
      status.className = "connection-pill online";
      status.textContent = "Session key connected";
      return;
    }
    const isStaticHost = !["localhost","127.0.0.1","::1"].includes(window.location.hostname);
    if (isStaticHost || !endpoint) {
      status.className = "connection-pill offline";
      status.textContent = "Demo mode";
      status.title = "Save a provider API key or run the local secure server.";
      return;
    }
    const response = await fetch(endpoint, {
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({messages:[{role:"user",content:"NEXUS connection test"}],model:getAIModel(),provider:storage.get("nexus.aiProvider","openai")})
    });
    if (response.status === 503) throw new Error("No server API key");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    status.className = "connection-pill online";
    status.textContent = "AI connected";
  } catch (error) {
    status.className = "connection-pill offline";
    const message = error.name === "AbortError" ? "Connection test timed out." : error.message || "No provider connection.";
    status.textContent = message.length > 36 ? `${message.slice(0,33)}...` : message;
    status.title = error.message || "No server provider is available.";
  }
}

const nexusTools = {
  open_app: ({name}) => {
    if (!name) throw new Error("Application name is required.");
    openApp(name);
    return `Opened ${name}.`;
  },
  open_settings: () => {
    openSettings();
    return "Opened System Settings.";
  },
  open_notes: () => {
    openNotes();
    return "Opened Notes.";
  },
  open_terminal: () => {
    openTerminal();
    return "Opened Terminal.";
  },
  open_finder: () => {
    const win = createWindow("Finder");
    renderFileApp(win);
    return "Opened Finder.";
  },
  calculate: ({expression}) => {
    if (!/^[0-9+\-*/().\s]+$/.test(expression || "")) throw new Error("Only basic numeric calculations are allowed.");
    const result = Function(`"use strict"; return (${expression})`)();
    if (!Number.isFinite(result)) throw new Error("The calculation did not produce a finite result.");
    return `${expression} = ${result}`;
  },
  time: () => new Date().toLocaleString(),
  open_website: ({url}) => {
    if (!/^https?:\/\//i.test(url || "")) throw new Error("Only an explicit http or https URL is allowed.");
    if (!confirm(`Open ${url} in a new browser tab?`)) return "The request was cancelled.";
    window.open(url, "_blank", "noopener,noreferrer");
    return `Opened ${url}.`;
  }
};

function executeToolRequest(text) {
  const lower = text.toLowerCase();
  if (/\b(open|show)\b.*\b(settings|preferences)\b/.test(lower)) return nexusTools.open_settings();
  if (/\b(open|show)\b.*\b(notes)\b/.test(lower)) return nexusTools.open_notes();
  if (/\b(open|show)\b.*\b(terminal|shell)\b/.test(lower)) return nexusTools.open_terminal();
  if (/\b(open|show)\b.*\b(finder|files)\b/.test(lower)) return nexusTools.open_finder();
  if (/\b(open|launch)\b.*\b(safari|messages|mail|photos|calendar)\b/.test(lower)) {
    const name = ["Safari","Messages","Mail","Photos","Calendar"].find(app => lower.includes(app.toLowerCase()));
    return nexusTools.open_app({name});
  }
  if (/^(what is|calculate|compute)\b/i.test(text)) {
    const expression = text.replace(/^(what is|calculate|compute)\s*/i,"").replace(/[=?]/g,"").trim();
    return nexusTools.calculate({expression});
  }
  if (/\b(time|date)\b.*(now|today|current)\b|\bwhat time\b|\bwhat date\b/.test(lower)) return nexusTools.time();
  const urlMatch = text.match(/https?:\/\/[^\s]+/i);
  if (/\b(open|visit)\b/.test(lower) && urlMatch) return nexusTools.open_website({url:urlMatch[0]});
  return null;
}

function openAssistant() {
  const win = createWindow("NEXUS AI");
  const body = win.querySelector(".nexus-window-body");
  body.innerHTML = `
    <div class="assistant-view">
      <div class="assistant-toolbar">
        <button class="quick-action" data-quick="What time is it?">Time</button>
        <button class="quick-action" data-quick="Open Settings">Settings</button>
        <button class="quick-action" data-quick="Open Notes">Notes</button>
        <button class="quick-action" data-quick="Open Terminal">Terminal</button>
        <button class="quick-action" id="voiceInputButton">Mic</button>
        <button class="quick-action" id="voiceOutputButton">Speak</button>
        <span class="connection-pill" id="connectionStatus">Checking</span>
      </div>
      <div class="assistant-messages" id="assistantMessages"></div>
      <form class="assistant-composer" id="assistantForm">
        <button class="app-button" type="button" id="newConversation">New</button>
        <input class="assistant-input" id="assistantInput" placeholder="Ask NEXUS..." autocomplete="off" aria-label="Message NEXUS">
        <button class="app-button" type="submit">Send</button>
      </form>
    </div>`;
  const messagesEl = body.querySelector("#assistantMessages");
  function render() {
    messagesEl.innerHTML = assistantMessages.map(message => `
      <div class="assistant-message ${message.role}">
        ${escapeHTML(message.content)}
      </div>`).join("");
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }
  render();
  body.querySelector("#newConversation").addEventListener("click", () => {
    const providerName = storage.get("nexus.aiProvider","openai") === "gemini" ? "Gemini" : "OpenAI";
    const hasKey = Boolean(sessionStorageSafe.get("nexus.apiKey"));
    assistantMessages = [{role:"assistant", content:hasKey
      ? `${providerName} is configured for this session.`
      : "Live AI is unavailable until a provider is configured. I am running in demo mode."}];
    storage.set("nexus.assistant", assistantMessages);
    render();
  });
  body.querySelectorAll("[data-quick]").forEach(button => button.addEventListener("click", () => {
    body.querySelector("#assistantInput").value = button.dataset.quick;
    body.querySelector("#assistantForm").requestSubmit();
  }));
  body.querySelector("#voiceInputButton").addEventListener("click", () => startVoiceInput(text => {
    body.querySelector("#assistantInput").value = text;
    body.querySelector("#assistantForm").requestSubmit();
  }));
  body.querySelector("#voiceOutputButton").addEventListener("click", () => {
    const last = [...assistantMessages].reverse().find(message => message.role === "assistant");
    speakText(last?.content || "No assistant response is available.");
  });
  checkAIConnection(body.querySelector("#connectionStatus"));
  let isSending = false;
  body.querySelector("#assistantForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (isSending) return;
    const input = body.querySelector("#assistantInput");
    const text = input.value.trim();
    if (!text) return;
    isSending = true;
    const sendButton = body.querySelector("#assistantForm button[type='submit']");
    sendButton.disabled = true;
    sendButton.textContent = "Sending";
    input.value = "";
    assistantMessages.push({role:"user", content:text});
    render();

    let toolResult = null;
    try { toolResult = executeToolRequest(text); }
    catch (error) { toolResult = `Action was not executed: ${error.message}`; }
    if (toolResult) {
      assistantMessages.push({role:"assistant", content:toolResult});
      storage.set("nexus.assistant", assistantMessages);
      setIslandState("success", toolResult);
      render();
      isSending = false;
      sendButton.disabled = false;
      sendButton.textContent = "Send";
      return;
    }

    setIslandState("processing", "Thinking...");
    const endpoint = storage.get("nexus.aiEndpoint", "/api/chat");
    let reply;
    const sessionKey = sessionStorageSafe.get("nexus.apiKey");
    if (sessionKey) {
      try {
        const provider = storage.get("nexus.aiProvider", "openai");
        const model = getAIModel(provider);
        reply = await requestAI(assistantMessages, model, {timeoutMs:30000});
      } catch (error) {
        reply = error.name === "AbortError"
          ? "Live AI request timed out. Please try again."
          : `Live AI request failed: ${error.message}`;
        setIslandState("error", "AI request failed");
      }
    } else {
      const isStaticHost = !["localhost","127.0.0.1","::1"].includes(window.location.hostname);
      try {
        if (isStaticHost) {
          reply = "Demo mode: save a provider API key in System Settings. GitHub Pages cannot securely run /api/chat.";
          setIslandState("success", "Demo mode");
        } else {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 30000);
          const provider = storage.get("nexus.aiProvider","openai");
          const model = getAIModel(provider);
          const response = await fetch(endpoint, {
            method:"POST",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({messages:assistantMessages, model, provider}),
            signal:controller.signal
          });
          clearTimeout(timeout);
          if (!response.ok) throw new Error(`Provider returned ${response.status}`);
          const data = await response.json();
          reply = data.reply || data.message || "The provider returned no message.";
        }
      } catch (error) {
        reply = error.name === "AbortError"
          ? "Live AI request timed out. Please try again."
          : `Live AI request failed: ${error.message}`;
        setIslandState("error", "AI request failed");
      }
    }
    assistantMessages.push({role:"assistant", content:reply});
    storage.set("nexus.assistant", assistantMessages);
    setIslandState(reply.startsWith("Live AI") ? "error" : "success", "JARVIS ready");
    if (storage.get("nexus.voiceOutput", true)) speakText(reply);
    render();
    isSending = false;
    sendButton.disabled = false;
    sendButton.textContent = "Send";
  });
  body.querySelector("#assistantInput").focus();
}

function openGenericApp(name) {
  const win = createWindow(name);
  win.querySelector(".nexus-window-body").innerHTML = `
    <div style="height:100%;display:grid;place-items:center;text-align:center;color:#777d87;background:#fff">
      <div>
        <div style="font-size:44px;margin-bottom:12px">${name === "Trash" ? "♲" : "◉"}</div>
        <strong style="display:block;color:#3d4148;font-size:14px">${escapeHTML(name)}</strong>
        <span style="font-size:11px">Ready</span>
      </div>
    </div>`;
}

function openApp(name) {
  closeFloatingPanels();
  if (name === "Launchpad") {
    setOpen(launchpad, !launchpad.classList.contains("open"));
    if (launchpad.classList.contains("open")) setTimeout(() => document.getElementById("launchpadSearch").focus(), 100);
    return;
  }
  if (name === "Finder" || name === "Documents" || name === "Downloads") {
    currentFolderId = name === "Downloads" ? "downloads" : name === "Documents" ? "documents" : "root";
    const win = createWindow("Finder");
    renderFileApp(win);
    return;
  }
  if (name === "Notes") return openNotes();
  if (name === "Terminal") return openTerminal();
  if (name === "System Settings") return openSettings();
  if (name === "NEXUS AI") return openAssistant();
  openGenericApp(name);
}

const apps = ["Safari","Messages","Mail","Photos","FaceTime","Calendar","Notes","NEXUS AI","Terminal","System Settings","Finder","Music","Maps","News"];
function renderLaunchpad(filter = "") {
  const colors = ["#57a8ed","#74cd80","#78a4dc","#e9c868","#63b87b","#e64f50","#e4ba57","#8090a5","#64a9e8","#d65d88","#63bba4","#b274ca"];
  document.getElementById("launchpadGrid").innerHTML = apps
    .filter(app => app.toLowerCase().includes(filter.toLowerCase()))
    .map((app, index) => `
      <button class="launchpad-app" data-app="${app}">
        <span class="app-icon" style="background:${colors[index % colors.length]};color:white;font-size:18px">${escapeHTML(app[0])}</span>
        <span>${escapeHTML(app)}</span>
      </button>`).join("");
}

function updateClock() {
  const now = new Date();
  document.getElementById("clockTime").textContent = now.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"});
  document.getElementById("clockDate").textContent = now.toLocaleDateString([], {weekday:"short", month:"short", day:"numeric"});
  document.getElementById("ncDate").textContent = now.toLocaleDateString([], {weekday:"long", month:"long", day:"numeric"});
  document.getElementById("dockDay").textContent = now.getDate();
}

renderLaunchpad();
updateClock();
setInterval(updateClock, 1000);

getAIModel(storage.get("nexus.aiProvider", "openai"));
const savedPrefs = storage.get("nexus.settings", {wallpaper:"sunset",theme:"light"});
applyWallpaper(savedPrefs.wallpaper);
applyTheme(savedPrefs.theme);

document.getElementById("controlCenterButton").addEventListener("click", () => {
  const open = !controlCenter.classList.contains("open");
  closeFloatingPanels(controlCenter);
  setOpen(controlCenter, open);
});
document.getElementById("menuClock").addEventListener("click", () => {
  const open = !notificationCenter.classList.contains("open");
  closeFloatingPanels(notificationCenter);
  setOpen(notificationCenter, open);
});
document.getElementById("appleMenu").addEventListener("click", () => closeFloatingPanels());
document.getElementById("launchpadSearch").addEventListener("input", event => renderLaunchpad(event.target.value));

document.addEventListener("click", event => {
  const appButton = event.target.closest("[data-app]");
  if (appButton) openApp(appButton.dataset.app);

  const setting = event.target.closest("[data-setting]");
  if (setting) {
    setting.classList.toggle("active");
    const small = setting.querySelector("small");
    if (small) small.textContent = setting.classList.contains("active") ? "On" : "Off";
  }

  const contextAction = event.target.closest("[data-context]");
  if (contextAction) {
    const action = contextAction.dataset.context;
    closeFloatingPanels();
    if (action === "new-folder") {
      const name = prompt("Folder name", "Untitled Folder");
      if (name) {
        fileSystem.children.push({id:`folder-${Date.now()}`,name:name.trim(),type:"folder",children:[]});
        storage.set("nexus.files", fileSystem);
      }
    } else if (action === "new-file") {
      const name = prompt("File name", "Untitled.txt");
      if (name) {
        fileSystem.children.push({id:`file-${Date.now()}`,name:name.trim(),type:"file",content:""});
        storage.set("nexus.files", fileSystem);
      }
    } else if (action === "change-wallpaper") {
      openSettings();
    } else if (action === "show-windows") {
      windows.forEach(win => win.classList.remove("minimized"));
    }
  }

  if (!event.target.closest("#desktopContextMenu")) setOpen(contextMenu, false);
});

desktop.addEventListener("contextmenu", event => {
  event.preventDefault();
  closeFloatingPanels(contextMenu);
  contextMenu.style.left = `${Math.min(event.clientX, desktop.clientWidth - 200)}px`;
  contextMenu.style.top = `${Math.min(event.clientY, desktop.clientHeight - 150)}px`;
  setOpen(contextMenu, true);
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeFloatingPanels();
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    closeFloatingPanels(launchpad);
    setOpen(launchpad, true);
  }
});

document.getElementById("brightness").addEventListener("input", event => {
  desktop.style.filter = `brightness(${0.72 + event.target.value * 0.0034})`;
});
