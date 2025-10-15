# Expense Tracker — README

**Expense Tracker** is a single-page web application that helps you track income and expenses, visualize spending, and manage transactions.  
Built with **HTML + Tailwind CSS (CDN)** and **Chart.js**, with all data persisted locally in your browser using **LocalStorage**.

---

## 🚀 Features

- Add income & expense transactions (date, description, category, amount)  
- Edit and update existing transactions  
- Delete transactions with **Undo** (8-second snackbar)  
- **Filter** transactions by category (affects list, totals, and chart)  
- **Chart views**:
  - Category-based (pie) — distribution of expenses by category  
  - Monthly grouping (bar) — expenses grouped per month  
  - Toggle between pie/bar chart  
- Live totals: Total Income, Total Expense, Net Balance (reflects filter)  
- **Export** transactions to JSON or CSV  
- **Import** transactions from JSON or CSV (merge or replace)  
- All UI styled with Tailwind (no build step required)  
- Everything runs locally — no backend required

---

## 🗂 Project files

```
ExpenseTracker/
├── index.html    # main UI (uses Tailwind CDN + Chart.js)
└── script.js     # app logic (localStorage, chart, import/export, undo, grouping)
```

---

## 💻 How to run

1. Download both `index.html` and `script.js` into the same folder.  
2. Open `index.html` in your browser (double-click or `File → Open`).  
   No server or build step required.

> For the best experience, use a modern browser (Chrome, Firefox, Edge, Safari).

---

## 🧭 Quick usage

- Fill the form: Date, Description, Category, Type (expense/income), Amount → **Add**  
- Click **Edit** on a transaction to update it (form switches to Update mode)  
- Click **Delete** to remove a transaction — a snackbar appears with **Undo** for 8s  
- Use **Filter** dropdown to show only a specific category (totals & chart update)  
- **Toggle Pie / Bar** switches chart style; **Group by Month** toggles category ↔ monthly grouping  
- **Export JSON / Export CSV** downloads the data file  
- **Import**: choose `.json` or `.csv`. On import you'll be asked to **merge** (append) or **replace** current data

---

## 📦 Import/Export format notes

### JSON
- Expects an array of transaction objects:
```json
[
  { "id": 1697059200000, "date": "2023-10-12", "desc": "Groceries", "category": "Food", "type": "expense", "amount": 250.50 },
  ...
]
```
- `id` is numeric (timestamp recommended but not required).

### CSV
- Expects header: `id,date,desc,category,type,amount`  
- Descriptions containing commas should be quoted:
```
id,date,desc,category,type,amount
1697059200000,2023-10-12,"Grocery, local market",Food,expense,250.50
```

---

## 🧩 Implementation details & decisions

- Data persistence via `localStorage` key: `expense_tracker_transactions_v1`  
- Chart uses Chart.js; chart data reflects the **current filter** so list, totals and chart are consistent  
- Undo: single/multiple recent deletions are stored in a simple `undoStack` and can be undone within 8 seconds  
- Monthly grouping expects `date` in a parseable format (`YYYY-MM-DD` recommended). Missing dates default to current month.  
- Import CSV parser is lightweight (suitable for typical exports). For complex CSVs, consider PapaParse.

---

## ⚠️ Limitations / Security

- This is a client-only app — **data is stored locally** and not encrypted. Do not use for sensitive financial data you don't want on the device.  
- No authentication or multi-user support.  
- CSV parsing is basic; very complicated CSV edge-cases may fail.  
- Tailwind CDN is used for convenience (suitable for demos/hackathons). For production, build Tailwind to reduce CSS size.

---

## ♻️ Suggested improvements

- Persist data to a server or encrypted backend (with user accounts)  
- Use IndexedDB for larger datasets and better performance  
- Replace basic CSV parser with PapaParse for robust import handling  
- Add charts for monthly trends vs. budgets and per-category budgets with alerts  
- Add recurring transactions, tags, and search/filter by date range  
- Add unit tests and CI for reliability

---

## 🧪 Demo script (30–60s)

1. Open the app, add a few transactions (income + expenses across categories).  
2. Show totals updating in real time.  
3. Filter by a category — show how the list, totals and chart update.  
4. Click **Group by Month** — show monthly bar chart.  
5. Edit a transaction and show it updates immediately.  
6. Delete one, click **Undo** within 8s to restore.  
7. Export JSON, clear data, then Import to restore (choose merge/replace to demonstrate both).

---

## 📜 License

MIT — feel free to use and modify for hackathons, demos, or learning.
