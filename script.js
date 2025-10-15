/* ================================
   Expense Tracker — script.js
   All features + responsive chart resize
   ================================= */

/* 1) HELPERS, CONSTANTS, STORAGE */
const STORAGE_KEY = 'expense_tracker_transactions_v1';
const DEFAULT_CATEGORIES = ["Food","Transport","Entertainment","Utilities","Health","Other"];
const COLOR_PALETTE = [
  '#FF6384','#36A2EB','#FFCE56','#4BC0C0','#9966FF','#FF9F40',
  '#8BC34A','#E91E63','#00BCD4','#9C27B0'
];
const $ = id => document.getElementById(id);

function loadTransactions(){ const raw = localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) : []; }
function saveTransactions(txns){ localStorage.setItem(STORAGE_KEY, JSON.stringify(txns)); }
function formatCurrency(val){ return Number(val).toFixed(2); }
function getColorForIndex(idx){ return COLOR_PALETTE[idx % COLOR_PALETTE.length]; }
function darkenHex(hex, amt){ let col = hex.replace('#',''); let num = parseInt(col,16); let r = (num >> 16) + amt; let g = ((num >> 8) & 0x00FF) + amt; let b = (num & 0x0000FF) + amt; r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b)); return '#' + ( (1<<24) + (r<<16) + (g<<8) + b ).toString(16).slice(1); }

/* Responsive helper: debounce */
function debounce(fn, wait = 150){
  let t;
  return function(...args){
    clearTimeout(t);
    t = setTimeout(()=> fn.apply(this, args), wait);
  };
}

/* 2) STATE & DOM REFERENCES */
let transactions = loadTransactions();
let filteredCategory = 'ALL';
let editingId = null;
let chart = null;
let chartType = 'pie';
let chartMode = 'category'; // 'category' or 'monthly'

// Undo stack (LIFO)
let undoStack = [];
const UNDO_DURATION_MS = 8000; // 8s

// DOM
const form = $('transaction-form');
const dateIn = $('date');
const descIn = $('desc');
const catIn = $('category');
const typeIn = $('type');
const amountIn = $('amount');
const addBtn = $('addBtn');
const cancelEditBtn = $('cancelEdit');

const listEl = $('transaction-list');
const incomeTotalEl = $('income-total');
const expenseTotalEl = $('expense-total');
const balanceEl = $('balance');
const errorEl = $('error');

const filterSelect = $('filterSelect');
const clearFilterBtn = $('clearFilter');

const exportJsonBtn = $('exportJson');
const exportCsvBtn = $('exportCsv');
const importFileIn = $('importFile');

const resetBtn = $('resetData');

const toggleChartBtn = $('toggleChart');
const groupByMonthBtn = $('groupByMonth');
const canvas = $('expenseChart');
const legendEl = $('chart-legend');

/* Chart container for resize observer */
const chartContainer = canvas ? canvas.parentElement : null;
const handleResize = debounce(()=> {
  if(chart && typeof chart.resize === 'function'){
    chart.resize();
    updateChart();
  }
}, 160);

/* Observe container changes to make chart responsive */
if (window.ResizeObserver && chartContainer){
  const ro = new ResizeObserver(handleResize);
  ro.observe(chartContainer);
  ro.observe(document.body);
} else {
  window.addEventListener('resize', handleResize);
}

/* 3) RENDER / UTIL FUNCTIONS */
function getVisibleTransactions(){
  if(filteredCategory === 'ALL') return [...transactions];
  return transactions.filter(t => t.category === filteredCategory);
}

function calcTotals(){
  const visible = getVisibleTransactions();
  let income = 0, expense = 0;
  for(const t of visible){
    if(t.type === 'income') income += Number(t.amount);
    else expense += Number(t.amount);
  }
  incomeTotalEl.textContent = `₹ ${formatCurrency(income)}`;
  expenseTotalEl.textContent = `₹ ${formatCurrency(expense)}`;
  balanceEl.textContent = `₹ ${formatCurrency(income - expense)}`;
}

function renderTransactions(){
  const visible = getVisibleTransactions().sort((a,b)=> b.id - a.id);
  listEl.innerHTML = '';
  if(visible.length === 0){
    listEl.innerHTML = `<li class="py-4 text-sm text-slate-500">No transactions.</li>`;
    return;
  }
  for(const tx of visible){
    const li = document.createElement('li');
    li.className = 'flex items-center justify-between py-3';

    const left = document.createElement('div');
    left.className = 'flex flex-col';
    const title = document.createElement('span');
    title.className = 'font-medium';
    title.textContent = tx.desc;
    const meta = document.createElement('span');
    meta.className = 'text-sm text-slate-500';
    meta.textContent = `${tx.date} • ${tx.category} • ${tx.type}`;

    left.appendChild(title);
    left.appendChild(meta);

    const right = document.createElement('div');
    right.className = 'flex items-center gap-3';
    const amountDiv = document.createElement('div');
    amountDiv.className = 'text-right font-semibold';
    amountDiv.textContent = `${tx.type === 'income' ? '+' : '-'} ₹${formatCurrency(tx.amount)}`;

    const editBtn = document.createElement('button');
    editBtn.className = 'text-sm text-white bg-blue-500 px-3 py-1 rounded-md';
    editBtn.textContent = 'Edit';
    editBtn.onclick = ()=> loadTransactionToForm(tx.id);

    const delBtn = document.createElement('button');
    delBtn.className = 'text-sm text-white bg-red-500 px-3 py-1 rounded-md';
    delBtn.textContent = 'Delete';
    delBtn.onclick = ()=> { if(confirm('Delete this transaction?')) deleteTransaction(tx.id); };

    right.appendChild(amountDiv);
    right.appendChild(editBtn);
    right.appendChild(delBtn);

    li.appendChild(left);
    li.appendChild(right);
    listEl.appendChild(li);
  }
}

function populateFilterOptions(){
  const categories = new Set(DEFAULT_CATEGORIES);
  for(const t of transactions) categories.add(t.category);
  filterSelect.innerHTML = `<option value="ALL">All Categories</option>`;
  for(const c of categories){
    const opt = document.createElement('option');
    opt.value = c; opt.textContent = c;
    filterSelect.appendChild(opt);
  }
  if([...filterSelect.options].some(o=>o.value === filteredCategory)) filterSelect.value = filteredCategory;
  else { filteredCategory = 'ALL'; filterSelect.value = 'ALL'; }
}

function renderLegend(pairs){
  legendEl.innerHTML = '';
  if(!pairs || pairs.length === 0){
    legendEl.innerHTML = '<div class="text-sm text-slate-500">No expense categories yet.</div>';
    return;
  }
  for(const p of pairs){
    const item = document.createElement('div');
    item.className = 'flex items-center gap-2 text-sm mr-3 mb-2';
    const sw = document.createElement('span');
    sw.style.backgroundColor = p.color;
    sw.className = 'w-3 h-3 inline-block rounded-sm';
    const label = document.createElement('span');
    label.textContent = p.label;
    item.appendChild(sw);
    item.appendChild(label);
    legendEl.appendChild(item);
  }
}

/* 4) CRUD & Edit */
function addTransaction(tx){
  transactions.push(tx);
  saveTransactions(transactions);
  refreshAll();
}

function deleteTransaction(id){
  const idx = transactions.findIndex(t => t.id === id);
  if(idx === -1) return;
  const [deleted] = transactions.splice(idx, 1);
  saveTransactions(transactions);
  const expiresAt = Date.now() + UNDO_DURATION_MS;
  undoStack.push({ tx: deleted, expiresAt });
  showUndoSnackbar();
  refreshAll();
}

function updateTransaction(updated){
  const idx = transactions.findIndex(t => t.id === updated.id);
  if(idx === -1) return;
  transactions[idx] = updated;
  saveTransactions(transactions);
  refreshAll();
}

function loadTransactionToForm(id){
  const tx = transactions.find(t => t.id === id);
  if(!tx) return;
  editingId = id;
  dateIn.value = tx.date;
  descIn.value = tx.desc;
  catIn.value = tx.category;
  typeIn.value = tx.type;
  amountIn.value = tx.amount;
  addBtn.textContent = 'Update';
  cancelEditBtn.classList.remove('hidden');
}

function cancelEdit(){
  editingId = null;
  form.reset();
  addBtn.textContent = 'Add';
  cancelEditBtn.classList.add('hidden');
  errorEl.textContent = '';
}

function resetAll(){
  if(!confirm('Clear all transactions and chart data?')) return;
  transactions = [];
  saveTransactions(transactions);
  refreshAll();
}

/* 5) FILTER */
function setFilter(category){
  filteredCategory = category || 'ALL';
  calcTotals();
  renderTransactions();
  updateChart();
}
function clearFilter(){
  filteredCategory = 'ALL';
  filterSelect.value = 'ALL';
  refreshAll();
}

/* 6) CHART: category & monthly grouping */
function buildExpenseCategoryData(){
  const visibleTx = getVisibleTransactions();
  const expenses = visibleTx.filter(t => t.type === 'expense');

  if(chartMode === 'monthly'){
    const map = {};
    for(const e of expenses){
      const d = e.date ? new Date(e.date) : new Date();
      const monthKey = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
      map[monthKey] = (map[monthKey] || 0) + Number(e.amount);
    }
    const keys = Object.keys(map).sort();
    const labels = keys.map(k => {
      const [y,m] = k.split('-').map(Number);
      const dt = new Date(y, m-1, 1);
      return dt.toLocaleString(undefined, { month: 'short', year: 'numeric' });
    });
    const data = keys.map(k => map[k]);
    const colors = keys.map((_,i)=> getColorForIndex(i));
    const legendPairs = labels.map((lbl, idx)=> ({label: lbl, color: colors[idx]}));
    return { labels, data, colors, legendPairs };
  }

  // category grouping (default)
  const map = {};
  for(const e of expenses){ map[e.category] = (map[e.category] || 0) + Number(e.amount); }
  const categories = Object.keys(map).length ? Object.keys(map) : DEFAULT_CATEGORIES;
  const values = categories.map(c => map[c] ? Number(map[c]) : 0);
  const labels = [], data = [], colors = [];
  categories.forEach((c, i) => { const v = values[i]; if(v > 0){ labels.push(c); data.push(v); colors.push(getColorForIndex(i)); } });
  if(labels.length === 0){
    return { labels: DEFAULT_CATEGORIES, data: DEFAULT_CATEGORIES.map(_=>0), colors: DEFAULT_CATEGORIES.map((_,i)=> getColorForIndex(i)), legendPairs: DEFAULT_CATEGORIES.map((c,i)=> ({label:c, color:getColorForIndex(i)})) };
  }
  const legendPairs = labels.map((lbl, idx)=> ({label: lbl, color: colors[idx]}));
  return {labels, data, colors, legendPairs};
}

function getChartConfig(type, labels, data, colors){
  if(type === 'bar'){
    return { type: 'bar', data: { labels, datasets: [{ label: 'Expenses (₹)', data, backgroundColor: colors, borderColor: colors.map(c=>darkenHex(c,-20)), borderWidth:1 }] }, options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{ y:{ beginAtZero:true } } } };
  } else {
    return { type: 'pie', data: { labels, datasets: [{ data, backgroundColor: colors, borderColor:'#fff', borderWidth:1 }] }, options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}, tooltip:{callbacks:{ label: ctx => `${ctx.label}: ₹${formatCurrency(ctx.raw ?? 0)}` }}} } };
  }
}

function initChart(){
  const ctx = canvas.getContext('2d');
  const d = buildExpenseCategoryData();
  const cfg = getChartConfig(chartType, d.labels, d.data, d.colors);
  if(chart) chart.destroy();
  chart = new Chart(ctx, cfg);
  renderLegend(d.legendPairs);
  // initial resize to fit container
  setTimeout(()=> { if(chart && chart.resize) chart.resize(); }, 150);
}

function updateChart(){
  const d = buildExpenseCategoryData();
  if(!chart){ initChart(); return; }
  chart.data.labels = d.labels;
  chart.data.datasets = [];
  if(chartType === 'bar'){
    chart.data.datasets.push({ label:'Expenses (₹)', data: d.data, backgroundColor: d.colors, borderColor: d.colors.map(c=>darkenHex(c,-20)), borderWidth:1 });
  } else {
    chart.data.datasets.push({ data: d.data, backgroundColor: d.colors, borderColor: '#fff', borderWidth:1 });
  }
  chart.update();
  renderLegend(d.legendPairs);
}

/* 7) EXPORT / IMPORT */
function exportJSON(){
  const dataStr = JSON.stringify(transactions, null, 2);
  const blob = new Blob([dataStr], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'transactions.json'; a.click(); URL.revokeObjectURL(url);
}

function exportCSV(){
  if(!transactions.length){ alert('No transactions to export.'); return; }
  const header = ['id','date','desc','category','type','amount'];
  const rows = [header.join(',')];
  for(const t of transactions){
    const desc = `"${(t.desc || '').replace(/"/g,'""')}"`;
    rows.push([t.id,t.date,desc,t.category,t.type,t.amount].join(','));
  }
  const csv = rows.join('\n');
  const blob = new Blob([csv], {type: 'text/csv'}); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'transactions.csv'; a.click(); URL.revokeObjectURL(url);
}

function handleImportFile(file){
  if(!file) return;
  const name = file.name.toLowerCase();
  const reader = new FileReader();
  reader.onload = (ev) => {
    const text = ev.target.result;
    if(name.endsWith('.json')){
      try { const imported = JSON.parse(text); if(!Array.isArray(imported)) throw new Error('JSON must be an array'); processImportedTransactions(imported); } catch(err){ alert('Invalid JSON: ' + err.message); }
    } else if(name.endsWith('.csv')){
      try { const parsed = parseCSV(text); processImportedTransactions(parsed); } catch(err){ alert('Invalid CSV: ' + err.message); }
    } else { alert('Unsupported file type. Choose .json or .csv'); }
  };
  reader.readAsText(file);
}

function parseCSV(text){
  const lines = text.trim().split(/\r?\n/);
  if(lines.length <= 1) return [];
  const header = lines[0].split(',').map(h=>h.trim().replace(/^"|"$/g,''));
  const idx = {}; header.forEach((h,i)=> idx[h] = i);
  const out = [];
  for(let i=1;i<lines.length;i++){
    const row = splitCSVLine(lines[i]);
    const obj = { id: row[idx['id']] ? Number(row[idx['id']]) : Date.now() + i, date: row[idx['date']] || '', desc: (row[idx['desc']] || '').replace(/^"|"$/g,''), category: row[idx['category']] || 'Other', type: row[idx['type']] || 'expense', amount: Number(row[idx['amount']] || 0) };
    out.push(obj);
  }
  return out;
}
function splitCSVLine(line){
  const out = []; let cur = ''; let inQuotes = false;
  for(let i=0;i<line.length;i++){ const ch = line[i]; if(ch === '"'){ inQuotes = !inQuotes; cur += ch; } else if(ch === ',' && !inQuotes){ out.push(cur.trim()); cur = ''; } else { cur += ch; } }
  out.push(cur.trim()); return out;
}
function processImportedTransactions(imported){
  if(!confirm('Merge imported transactions into current data? (Cancel to replace current data)')){
    transactions = imported.map(normalizeImportedTransaction);
  } else {
    const existingIds = new Set(transactions.map(t=>t.id));
    for(const it of imported){
      const obj = normalizeImportedTransaction(it);
      if(!existingIds.has(obj.id)) transactions.push(obj);
      else { obj.id = Date.now() + Math.floor(Math.random()*1000); transactions.push(obj); }
    }
  }
  saveTransactions(transactions);
  refreshAll();
}
function normalizeImportedTransaction(it){ return { id: Number(it.id) || Date.now() + Math.floor(Math.random()*1000), date: it.date || '', desc: it.desc || '', category: it.category || 'Other', type: (it.type === 'income') ? 'income' : 'expense', amount: Number(it.amount) || 0 }; }

/* 8) UNDO snackbar */
function showUndoSnackbar(){
  const existing = document.getElementById('undo-snackbar'); if(existing) existing.remove();
  const sb = document.createElement('div'); sb.id = 'undo-snackbar'; sb.className = 'fixed right-4 bottom-6 bg-white shadow-lg rounded-md px-4 py-3 flex items-center gap-3 z-50'; sb.style.minWidth = '220px';
  const text = document.createElement('div'); text.className = 'text-sm text-slate-700'; text.textContent = 'Transaction deleted';
  const undoBtn = document.createElement('button'); undoBtn.className = 'text-sm text-white bg-accent px-3 py-1 rounded-md'; undoBtn.textContent = 'Undo';
  undoBtn.onclick = () => { performUndo(); const el = document.getElementById('undo-snackbar'); if(el) el.remove(); };
  const dismissBtn = document.createElement('button'); dismissBtn.className = 'text-sm text-slate-500 px-2'; dismissBtn.textContent = '✕'; dismissBtn.onclick = ()=> { sb.remove(); };
  sb.appendChild(text); sb.appendChild(undoBtn); sb.appendChild(dismissBtn); document.body.appendChild(sb);
  setTimeout(()=> { const now = Date.now(); undoStack = undoStack.filter(i => i.expiresAt > now); const el = document.getElementById('undo-snackbar'); if(el) el.remove(); }, UNDO_DURATION_MS + 300);
}
function performUndo(){
  if(undoStack.length === 0){ alert('Nothing to undo.'); return; }
  const now = Date.now();
  while(undoStack.length && undoStack[undoStack.length -1].expiresAt <= now) undoStack.pop();
  if(undoStack.length === 0){ alert('Undo window expired.'); return; }
  const { tx } = undoStack.pop();
  transactions.push(tx);
  saveTransactions(transactions);
  refreshAll();
}

/* 9) UI refresh & init */
function refreshAll(){
  populateFilterOptions();
  calcTotals();
  renderTransactions();
  updateChart();
}

form.addEventListener('submit', (e)=>{
  e.preventDefault(); errorEl.textContent = '';
  const date = dateIn.value; const desc = descIn.value.trim(); const category = catIn.value || 'Other'; const type = typeIn.value; const amount = Number(amountIn.value);
  if(!date || !desc || !category || !type || !amount || amount <= 0){ errorEl.textContent = 'Please enter all fields with a valid amount (>0).'; return; }
  if(editingId){
    const updated = { id: editingId, date, desc, category, type, amount: Number(amount.toFixed(2)) };
    updateTransaction(updated); cancelEdit();
  } else {
    const tx = { id: Date.now(), date, desc, category, type, amount: Number(amount.toFixed(2)) };
    addTransaction(tx); descIn.value = ''; amountIn.value = '';
  }
});

cancelEditBtn.addEventListener('click', cancelEdit);
filterSelect.addEventListener('change', (e)=> setFilter(e.target.value));
clearFilterBtn.addEventListener('click', clearFilter);
exportJsonBtn.addEventListener('click', exportJSON);
exportCsvBtn.addEventListener('click', exportCSV);
importFileIn.addEventListener('change', (e)=>{ const f = e.target.files[0]; if(f) handleImportFile(f); importFileIn.value = ''; });
resetBtn.addEventListener('click', resetAll);
toggleChartBtn.addEventListener('click', ()=>{ chartType = chartType === 'pie' ? 'bar' : 'pie'; initChart(); });
groupByMonthBtn.addEventListener('click', ()=>{ chartMode = (chartMode === 'category') ? 'monthly' : 'category'; groupByMonthBtn.textContent = chartMode === 'monthly' ? 'Show by Category' : 'Group by Month'; chartType = chartMode === 'monthly' ? 'bar' : 'pie'; initChart(); });

window.addEventListener('load', ()=>{
  const existing = Array.from(catIn.options).map(o => o.value).filter(v=>v);
  for(const c of DEFAULT_CATEGORIES){ if(!existing.includes(c)){ const opt = document.createElement('option'); opt.value = c; opt.textContent = c; catIn.appendChild(opt); } }
  populateFilterOptions();
  if(groupByMonthBtn) groupByMonthBtn.textContent = 'Group by Month';
  initChart();
  calcTotals();
  renderTransactions();
});
