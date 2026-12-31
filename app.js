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
          <strong style="font-size:12px">AI Provider Endpoint</strong>
          <input id="aiEndpoint" class="settings-input" type="url" style="width:100%;margin-top:8px"
            placeholder="https://your-secure-provider.example/api/chat"
            value="${escapeHTML(storage.get("nexus.aiEndpoint",""))}">
          <small style="display:block;margin-top:7px;color:#777d87">Optional. Keep API keys on the server; this setting stores only the endpoint URL.</small>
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
  body.querySelector("#resetSettings").addEventListener("click", () => {
    localStorage.removeItem("nexus.settings");
    localStorage.removeItem("nexus.aiEndpoint");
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

function openAssistant() {
  const win = createWindow("NEXUS AI");
  const body = win.querySelector(".nexus-window-body");
  body.innerHTML = `
    <div class="assistant-view">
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
    assistantMessages = [{role:"assistant", content:"Live AI is unavailable until a provider is configured. I am running in demo mode."}];
    storage.set("nexus.assistant", assistantMessages);
    render();
  });
  body.querySelector("#assistantForm").addEventListener("submit", async event => {
    event.preventDefault();
    const input = body.querySelector("#assistantInput");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    assistantMessages.push({role:"user", content:text});
    render();

    const endpoint = storage.get("nexus.aiEndpoint", "");
    let reply;
    if (endpoint) {
      try {
        const response = await fetch(endpoint, {
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({messages:assistantMessages})
        });
        if (!response.ok) throw new Error(`Provider returned ${response.status}`);
        const data = await response.json();
        reply = data.reply || data.message || "The provider returned no message.";
      } catch (error) {
        reply = `Live AI request failed: ${error.message}`;
      }
    } else {
      await new Promise(resolve => setTimeout(resolve, 450));
      reply = "Demo mode: live AI is unavailable because no provider endpoint is configured. Your conversation is saved locally.";
    }
    assistantMessages.push({role:"assistant", content:reply});
    storage.set("nexus.assistant", assistantMessages);
    render();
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
