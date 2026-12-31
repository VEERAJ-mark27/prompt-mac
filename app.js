const desktop = document.getElementById("desktop");
const controlCenter = document.getElementById("controlCenter");
const notificationCenter = document.getElementById("notificationCenter");
const finderWindow = document.getElementById("finderWindow");
const launchpad = document.getElementById("launchpad");

function setOpen(panel, open) {
  panel.classList.toggle("open", open);
  panel.setAttribute("aria-hidden", String(!open));
}

function closeFloatingPanels(except) {
  [controlCenter, notificationCenter, launchpad].forEach(panel => {
    if (panel !== except) setOpen(panel, false);
  });
}

function openFinder(title = "Documents") {
  closeFloatingPanels();
  document.getElementById("finderTitle").textContent = title;
  document.getElementById("menuApp").textContent = "Finder";
  setOpen(finderWindow, true);
}

function openApp(name) {
  if (name === "Launchpad") {
    closeFloatingPanels(launchpad);
    setOpen(launchpad, !launchpad.classList.contains("open"));
    if (launchpad.classList.contains("open")) setTimeout(() => document.getElementById("launchpadSearch").focus(), 100);
    return;
  }
  if (name === "Finder" || name === "Documents" || name === "Downloads") {
    openFinder(name);
    return;
  }
  closeFloatingPanels();
  setOpen(finderWindow, true);
  document.getElementById("finderTitle").textContent = name;
  document.getElementById("menuApp").textContent = name;
  document.querySelector(".finder-content").innerHTML = `
    <div style="height:100%;display:grid;place-items:center;text-align:center;color:#777d87">
      <div><div style="font-size:44px;margin-bottom:12px">${name === "Trash" ? "♲" : "◉"}</div>
      <strong style="display:block;color:#3d4148;font-size:14px">${name}</strong>
      <span style="font-size:11px">Ready</span></div>
    </div>`;
}

const apps = ["Safari","Messages","Mail","Photos","FaceTime","Calendar","Notes","System Settings","Finder","Music","Maps","News"];
function renderLaunchpad(filter = "") {
  const colors = ["#57a8ed","#74cd80","#78a4dc","#e9c868","#63b87b","#e64f50","#e4ba57","#8090a5","#64a9e8","#d65d88","#63bba4","#b274ca"];
  document.getElementById("launchpadGrid").innerHTML = apps
    .filter(app => app.toLowerCase().includes(filter.toLowerCase()))
    .map((app, index) => `
      <button class="launchpad-app" data-app="${app}">
        <span class="app-icon" style="background:${colors[index % colors.length]};color:white;font-size:18px">${app[0]}</span>
        <span>${app}</span>
      </button>`).join("");
}

function updateClock() {
  const now = new Date();
  document.getElementById("clockTime").textContent = now.toLocaleTimeString([], { hour:"numeric", minute:"2-digit" });
  document.getElementById("clockDate").textContent = now.toLocaleDateString([], { weekday:"short", month:"short", day:"numeric" });
  document.getElementById("ncDate").textContent = now.toLocaleDateString([], { weekday:"long", month:"long", day:"numeric" });
  document.getElementById("dockDay").textContent = now.getDate();
}

renderLaunchpad();
updateClock();
setInterval(updateClock, 1000);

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

document.getElementById("appleMenu").addEventListener("click", () => {
  closeFloatingPanels();
  setOpen(finderWindow, false);
});

document.getElementById("finderClose").addEventListener("click", () => setOpen(finderWindow, false));

document.addEventListener("click", event => {
  const appButton = event.target.closest("[data-app]");
  if (appButton) openApp(appButton.dataset.app);

  const setting = event.target.closest("[data-setting]");
  if (setting) {
    setting.classList.toggle("active");
    const small = setting.querySelector("small");
    if (small) small.textContent = setting.classList.contains("active") ? "On" : "Off";
  }
});

document.getElementById("launchpadSearch").addEventListener("input", event => renderLaunchpad(event.target.value));
document.getElementById("brightness").addEventListener("input", event => {
  desktop.style.filter = `brightness(${0.72 + event.target.value * 0.0034})`;
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeFloatingPanels();
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    closeFloatingPanels(launchpad);
    setOpen(launchpad, true);
  }
});
