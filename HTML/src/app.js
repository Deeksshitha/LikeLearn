// src/app.js
// Modern threaded Todo app (vanilla JS + localStorage)

const STORAGE_KEY = "modern_todo_v1";

// Utilities
const $ = sel => document.querySelector(sel);
const createEl = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k,v] of Object.entries(attrs)){
    if (k === "class") el.className = v;
    else if (k.startsWith("aria")) el.setAttribute(k, v);
    else el[k] = v;
  }
  for (const c of children) if (c != null) el.append(typeof c === "string" ? document.createTextNode(c) : c);
  return el;
};

let state = { tasks: [] };

/* Task model:
  { id, text, completed:bool, parentId: id|null, collapsed:bool, createdAt }
*/

// Persistence
function loadState(){
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    state = raw ? JSON.parse(raw) : { tasks: [] };
  } catch(e){ state = { tasks: [] } }
}
function saveState(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

// Helpers
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

function addTask(text, parentId = null){
  const task = { id: uid(), text: text.trim(), completed:false, parentId, collapsed:false, createdAt: Date.now() };
  state.tasks.push(task);
  saveState();
  render();
  return task;
}

function updateTask(id, patch){
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  Object.assign(t, patch);
  saveState();
  render();
}

function deleteTaskAndChildren(id){
  // Recursively delete
  const toDelete = new Set();
  const collect = (xid) => {
    toDelete.add(xid);
    state.tasks.filter(t => t.parentId === xid).forEach(child => collect(child.id));
  };
  collect(id);
  state.tasks = state.tasks.filter(t => !toDelete.has(t.id));
  saveState();
  render();
}

function toggleComplete(id){
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  // Optionally, mark children same as parent — here we DO NOT auto-propagate to children.
  t.completed = !t.completed;
  saveState();
  render();
}

function getTree(filterText = "", filterType = "all"){
  const all = state.tasks;
  // filter text & type
  const matches = (t) => {
    if (filterType === "active" && t.completed) return false;
    if (filterType === "completed" && !t.completed) return false;
    if (filterText && !t.text.toLowerCase().includes(filterText.toLowerCase())) return false;
    return true;
  };
  // Build tree nodes recursively but keep all nodes (so children remain under parents)
  const byId = new Map(all.map(t => [t.id, {...t, children: []}]));
  const roots = [];
  for (const t of byId.values()){
    if (t.parentId && byId.has(t.parentId)) byId.get(t.parentId).children.push(t);
    else roots.push(t);
  }
  // Optionally filter out nodes that don't match and have no matching descendants
  function prune(nodes){
    return nodes
      .map(n => ({...n, children: prune(n.children)}))
      .filter(n => matches(n) || n.children.length > 0);
  }
  return prune(roots).sort((a,b)=> b.createdAt - a.createdAt);
}

/* ---------- RENDER ---------- */

const root = $("#treeRoot");
const inputNew = $("#newText");
const addBtn = $("#addBtn");
const searchInput = $("#search");
const filterSelect = $("#filter");
const clearAllBtn = $("#clearAll");

function render(){
  root.innerHTML = "";
  const filterText = searchInput.value.trim();
  const filterType = filterSelect.value;
  const tree = getTree(filterText, filterType);

  if (!tree.length){
    root.appendChild(createEl("div",{class:"empty"},"No tasks yet. Add one above."));
    return;
  }

  for (const node of tree){
    root.appendChild(renderTask(node));
  }
}

function renderTask(node, level = 0){
  const card = createEl("div",{class:"task-card", style:`margin-left:${level?level*8+"px":0}`});
  const row = createEl("div",{class:"task-row"});

  const left = createEl("div",{class:"task-left"});
  const checkbox = createEl("button",{class: `checkbox ${node.completed? "checked": ""}`, title:"Toggle complete", ariaLabel:"Toggle complete"});
  checkbox.innerHTML = node.completed ? "✓" : "";
  checkbox.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleComplete(node.id);
  });

  const textSpan = createEl("div",{class:`task-text ${node.completed? "completed": ""}`}, node.text);

  left.appendChild(checkbox);
  left.appendChild(textSpan);

  const actions = createEl("div",{class:"task-actions"});
  const addChildBtn = createEl("button",{class:"icon-btn", title:"Add subtask"}, "+");
  addChildBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const inp = prompt("Subtask text:");
    if (inp && inp.trim()) addTask(inp, node.id);
  });

  const editBtn = createEl("button",{class:"icon-btn", title:"Edit task"}, "✎");
  editBtn.addEventListener("click",(e)=>{
    e.stopPropagation();
    const val = prompt("Edit task:", node.text);
    if (val!=null) updateTask(node.id, { text: val.trim() });
  });

  const collapseBtn = createEl("button",{class:"icon-btn", title:"Toggle children"}, node.collapsed ? "▸":"▾");
  collapseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    updateTask(node.id, { collapsed: !node.collapsed });
  });

  const delBtn = createEl("button",{class:"icon-btn", title:"Delete task"}, "🗑");
  delBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (confirm("Delete this task and all its subtasks?")) deleteTaskAndChildren(node.id);
  });

  actions.append(addChildBtn, editBtn, collapseBtn, delBtn);

  row.append(left, actions);
  card.appendChild(row);

  // subtask add area (small)
  const subAdd = createEl("div",{class:"add-sub"});
  const subInput = createEl("input",{placeholder:"Quick add subtask"});
  const subBtn = createEl("button",{}, "+");
  subBtn.addEventListener("click", ()=>{
    if (subInput.value.trim()) {
      addTask(subInput.value, node.id);
      subInput.value = "";
    }
  });
  subInput.addEventListener("keydown",(ev)=>{
    if (ev.key === "Enter" && subInput.value.trim()){
      addTask(subInput.value, node.id);
      subInput.value = "";
    }
  });
  subAdd.append(subInput, subBtn);
  card.appendChild(subAdd);

  // children
  if (node.children && node.children.length && !node.collapsed){
    const container = createEl("div",{class:"children"});
    for (const c of node.children.sort((a,b)=> b.createdAt - a.createdAt)) container.appendChild(renderTask(c, level+1));
    card.appendChild(container);
  } else if (node.children && node.children.length && node.collapsed){
    card.appendChild(createEl("div",{class:"small"}, `${node.children.length} subtasks (collapsed)`));
  }

  return card;
}

/* ---------- EVENTS ---------- */

addBtn.addEventListener("click", ()=> {
  if (inputNew.value.trim()) {
    addTask(inputNew.value);
    inputNew.value = "";
    inputNew.focus();
  }
});
inputNew.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && inputNew.value.trim()){
    addTask(inputNew.value);
    inputNew.value = "";
  }
});

searchInput.addEventListener("input", () => render());
filterSelect.addEventListener("change", () => render());
clearAllBtn.addEventListener("click", ()=>{
  if (!confirm("Clear ALL tasks? This cannot be undone.")) return;
  state.tasks = [];
  saveState();
  render();
});

/* ---------- Init ---------- */
function boot(){
  loadState();
  // seed sample if empty
  if (!state.tasks.length){
    addTask("Welcome — click a task to toggle complete");
    const seed = addTask("Plan weekend", null);
    addTask("Buy groceries", seed.id);
    addTask("Book tickets", seed.id);
  } else {
    render();
  }
}
boot();
