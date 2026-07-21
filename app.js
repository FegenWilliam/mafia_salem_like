/* ============================================================
   Deception Game Data — single-file app logic
   Persistence: localStorage (survives until the browser data is
   cleared). Export/Import moves it between browsers as JSON.
   ============================================================ */

(function () {
  "use strict";

  const STORAGE_KEY = "deception-game-data:v1";
  const ROW_COUNT = 15;

  /* ---------- state ---------- */
  let state = {
    roles: [],      // { id, name, desc }
    sheet: [],      // ROW_COUNT x { roleId, notes }
    templates: [],  // { id, name, roleIds:[ROW_COUNT], createdAt }
  };

  /* ---------- helpers ---------- */
  const $ = (sel) => document.querySelector(sel);
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function emptyRow() {
    return { roleId: "", notes: "" };
  }

  function normalize(data) {
    const s = {
      roles: Array.isArray(data.roles) ? data.roles : [],
      sheet: Array.isArray(data.sheet) ? data.sheet : [],
      templates: Array.isArray(data.templates) ? data.templates : [],
    };
    // Ensure exactly ROW_COUNT rows.
    s.sheet = s.sheet.slice(0, ROW_COUNT).map((r) => ({
      roleId: r && r.roleId ? String(r.roleId) : "",
      notes: r && r.notes ? String(r.notes) : "",
    }));
    while (s.sheet.length < ROW_COUNT) s.sheet.push(emptyRow());
    return s;
  }

  /* ---------- persistence ---------- */
  let saveTimer = null;
  function save() {
    setStatus("saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        setStatus("saved");
      } catch (e) {
        setStatus("error");
        console.error("Save failed", e);
      }
    }, 250);
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      state = raw ? normalize(JSON.parse(raw)) : normalize({});
    } catch (e) {
      console.error("Load failed, starting fresh", e);
      state = normalize({});
    }
  }

  function setStatus(kind) {
    const el = $("#save-status");
    if (!el) return;
    if (kind === "saving") {
      el.textContent = "Saving…";
      el.className = "save-status saving";
    } else if (kind === "error") {
      el.textContent = "Save error";
      el.className = "save-status";
      el.style.color = "var(--danger)";
    } else {
      el.textContent = "Saved";
      el.className = "save-status";
      el.style.color = "";
    }
  }

  /* ---------- tabs ---------- */
  function initTabs() {
    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const name = tab.dataset.tab;
        document.querySelectorAll(".tab").forEach((t) =>
          t.classList.toggle("is-active", t === tab)
        );
        document.querySelectorAll(".panel").forEach((p) =>
          p.classList.toggle("is-active", p.id === "tab-" + name)
        );
      });
    });
  }

  /* ---------- role <select> options ---------- */
  function roleOptionsHtml(selectedId) {
    let html = '<option value="">— none —</option>';
    state.roles.forEach((r) => {
      const sel = r.id === selectedId ? " selected" : "";
      html += `<option value="${r.id}"${sel}>${escapeHtml(r.name || "(unnamed)")}</option>`;
    });
    // If a role was deleted but still referenced, show a placeholder.
    if (selectedId && !state.roles.some((r) => r.id === selectedId)) {
      html += `<option value="${selectedId}" selected>(missing role)</option>`;
    }
    return html;
  }

  function refreshAllRoleSelects() {
    document.querySelectorAll(".role-select").forEach((sel) => {
      const idx = Number(sel.dataset.row);
      sel.innerHTML = roleOptionsHtml(state.sheet[idx].roleId);
    });
  }

  /* ---------- Game Sheet ---------- */
  function renderSheet() {
    const body = $("#sheet-body");
    body.innerHTML = "";
    state.sheet.forEach((row, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="col-num">${i + 1}</td>
        <td class="col-role">
          <select class="role-select" data-row="${i}">${roleOptionsHtml(row.roleId)}</select>
        </td>
        <td class="col-notes">
          <textarea class="note-input" data-row="${i}" rows="1"
            placeholder="Notes…">${escapeHtml(row.notes)}</textarea>
        </td>`;
      body.appendChild(tr);
    });

    body.querySelectorAll(".role-select").forEach((sel) => {
      sel.addEventListener("change", () => {
        state.sheet[Number(sel.dataset.row)].roleId = sel.value;
        save();
      });
    });
    body.querySelectorAll(".note-input").forEach((ta) => {
      autoGrow(ta);
      ta.addEventListener("input", () => {
        state.sheet[Number(ta.dataset.row)].notes = ta.value;
        autoGrow(ta);
        save();
      });
    });
  }

  function autoGrow(ta) {
    ta.style.height = "auto";
    ta.style.height = ta.scrollHeight + "px";
  }

  /* ---------- Role List ---------- */
  function renderRoles() {
    const list = $("#roles-list");
    list.innerHTML = "";
    $("#roles-empty").hidden = state.roles.length > 0;

    state.roles.forEach((role) => {
      const card = document.createElement("div");
      card.className = "role-card";
      card.innerHTML = `
        <div class="role-card-head">
          <input type="text" class="role-name" placeholder="Role name"
            value="${escapeHtml(role.name)}">
          <button class="btn btn-danger btn-sm role-del">Delete</button>
        </div>
        <textarea class="role-desc" placeholder="How this role works…">${escapeHtml(role.desc)}</textarea>`;

      card.querySelector(".role-name").addEventListener("input", (e) => {
        role.name = e.target.value;
        refreshAllRoleSelects();
        refreshTemplateLoader();
        save();
      });
      card.querySelector(".role-desc").addEventListener("input", (e) => {
        role.desc = e.target.value;
        save();
      });
      card.querySelector(".role-del").addEventListener("click", () => {
        if (!confirm(`Delete role "${role.name || "(unnamed)"}"?`)) return;
        state.roles = state.roles.filter((r) => r.id !== role.id);
        renderRoles();
        refreshAllRoleSelects();
        save();
      });

      list.appendChild(card);
    });
  }

  function addRole() {
    state.roles.push({ id: uid(), name: "", desc: "" });
    renderRoles();
    refreshAllRoleSelects();
    // Focus the new role's name field.
    const inputs = document.querySelectorAll("#roles-list .role-name");
    if (inputs.length) inputs[inputs.length - 1].focus();
    save();
  }

  /* ---------- Templates ---------- */
  function renderTemplates() {
    const list = $("#templates-list");
    list.innerHTML = "";
    $("#templates-empty").hidden = state.templates.length > 0;

    state.templates.forEach((tpl) => {
      const filled = tpl.roleIds.filter(Boolean).length;
      const card = document.createElement("div");
      card.className = "template-card";
      card.innerHTML = `
        <div class="t-info">
          <div class="t-name">${escapeHtml(tpl.name)}</div>
          <div class="t-meta">${filled}/${ROW_COUNT} roles set · saved ${formatDate(tpl.createdAt)}</div>
        </div>
        <div class="t-actions">
          <button class="btn btn-sm t-load">Load to sheet</button>
          <button class="btn btn-danger btn-sm t-del">Delete</button>
        </div>`;

      card.querySelector(".t-load").addEventListener("click", () => {
        loadTemplate(tpl);
      });
      card.querySelector(".t-del").addEventListener("click", () => {
        if (!confirm(`Delete template "${tpl.name}"?`)) return;
        state.templates = state.templates.filter((t) => t.id !== tpl.id);
        renderTemplates();
        refreshTemplateLoader();
        save();
      });

      list.appendChild(card);
    });
  }

  function saveTemplate() {
    const input = $("#template-name");
    const name = input.value.trim();
    if (!name) {
      alert("Give the template a name first.");
      input.focus();
      return;
    }
    state.templates.push({
      id: uid(),
      name: name,
      roleIds: state.sheet.map((r) => r.roleId),
      createdAt: Date.now(),
    });
    input.value = "";
    renderTemplates();
    refreshTemplateLoader();
    save();
  }

  function loadTemplate(tpl) {
    // Apply the saved lineup to the sheet's role selects; notes untouched.
    tpl.roleIds.forEach((roleId, i) => {
      if (i < ROW_COUNT) state.sheet[i].roleId = roleId || "";
    });
    refreshAllRoleSelects();
    save();
    // Jump to the sheet so the change is visible.
    document.querySelector('.tab[data-tab="sheet"]').click();
  }

  function refreshTemplateLoader() {
    const sel = $("#template-loader");
    const current = sel.value;
    sel.innerHTML = '<option value="">— select —</option>';
    state.templates.forEach((tpl) => {
      sel.innerHTML += `<option value="${tpl.id}">${escapeHtml(tpl.name)}</option>`;
    });
    sel.value = current;
  }

  /* ---------- Import / Export ---------- */
  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `deception-game-data-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!confirm("Importing will replace all current data. Continue?")) return;
        state = normalize(data);
        renderAll();
        save();
      } catch (e) {
        alert("That file could not be read as valid JSON.");
        console.error(e);
      }
    };
    reader.readAsText(file);
  }

  /* ---------- misc ---------- */
  function clearSheet() {
    if (!confirm("Clear all roles and notes on the sheet?")) return;
    state.sheet = state.sheet.map(() => emptyRow());
    renderSheet();
    save();
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDate(ts) {
    if (!ts) return "unknown";
    try {
      return new Date(ts).toLocaleDateString();
    } catch (e) {
      return "unknown";
    }
  }

  /* ---------- render everything ---------- */
  function renderAll() {
    renderSheet();
    renderRoles();
    renderTemplates();
    refreshTemplateLoader();
  }

  /* ---------- wire up ---------- */
  function init() {
    load();
    initTabs();
    renderAll();

    $("#btn-add-role").addEventListener("click", addRole);
    $("#btn-save-template").addEventListener("click", saveTemplate);
    $("#btn-clear-sheet").addEventListener("click", clearSheet);
    $("#btn-export").addEventListener("click", exportData);
    $("#btn-import").addEventListener("click", () => $("#file-import").click());
    $("#file-import").addEventListener("change", (e) => {
      if (e.target.files[0]) importData(e.target.files[0]);
      e.target.value = ""; // allow re-importing the same file
    });
    $("#template-loader").addEventListener("change", (e) => {
      const tpl = state.templates.find((t) => t.id === e.target.value);
      if (tpl) loadTemplate(tpl);
      e.target.value = "";
    });

    setStatus("saved");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
