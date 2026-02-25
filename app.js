const STORAGE_KEY = "piecework_supabase_config_v1";
const ENTRY_CONTEXT_KEY = "piecework_entry_context_v1";

let sb = null;
let employees = [];
let styles = [];
let lastQueryRows = [];
let lastQueryMeta = null;

const messageEl = document.getElementById("message");
const configCardEl = document.getElementById("config-card");

const configUrlEl = document.getElementById("supabase-url");
const configKeyEl = document.getElementById("supabase-anon-key");
const saveConfigBtn = document.getElementById("save-config-btn");
const testConfigBtn = document.getElementById("test-config-btn");

const employeeForm = document.getElementById("employee-form");
const employeeNameEl = document.getElementById("employee-name");
const employeeListEl = document.getElementById("employee-list");

const styleForm = document.getElementById("style-form");
const styleNameEl = document.getElementById("style-name");
const stylePriceEl = document.getElementById("style-price");
const styleListEl = document.getElementById("style-list");

const entryForm = document.getElementById("entry-form");
const entryEmployeeEl = document.getElementById("entry-employee");
const entryStyleEl = document.getElementById("entry-style");
const entryQuantityEl = document.getElementById("entry-quantity");
const entryDateEl = document.getElementById("entry-date");

const queryForm = document.getElementById("query-form");
const queryEmployeeEl = document.getElementById("query-employee");
const queryModeEl = document.getElementById("query-mode");
const queryStartEl = document.getElementById("query-start");
const queryEndEl = document.getElementById("query-end");
const queryYearWrapEl = document.getElementById("query-year-wrap");
const queryMonthWrapEl = document.getElementById("query-month-wrap");
const queryYearEl = document.getElementById("query-year");
const queryMonthEl = document.getElementById("query-month");
const exportBtn = document.getElementById("export-btn");
const exportAllBtn = document.getElementById("export-all-btn");
const summaryBoxEl = document.getElementById("summary-box");
const queryResultEl = document.getElementById("query-result");

function showMessage(text, isError = false) {
  messageEl.textContent = text;
  messageEl.style.background = isError ? "#a64037" : "#1f6e5d";
  messageEl.classList.remove("hidden");
  setTimeout(() => messageEl.classList.add("hidden"), 2500);
}

function getSavedConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

function getPresetConfig() {
  const cfg = window.APP_CONFIG || {};
  const url = (cfg.supabaseUrl || "").trim();
  const key = (cfg.supabaseAnonKey || "").trim();
  if (!url || !key) return null;
  return { url, key };
}

function getSavedEntryContext() {
  try {
    const raw = localStorage.getItem(ENTRY_CONTEXT_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

function saveEntryContext() {
  localStorage.setItem(
    ENTRY_CONTEXT_KEY,
    JSON.stringify({
      employee_id: entryEmployeeEl.value || "",
      work_date: entryDateEl.value || ""
    })
  );
}

function setFormEnabled(enabled) {
  [
    employeeNameEl,
    styleNameEl,
    stylePriceEl,
    entryEmployeeEl,
    entryStyleEl,
    entryQuantityEl,
    entryDateEl,
    queryEmployeeEl,
    queryModeEl,
    queryStartEl,
    queryEndEl,
    queryYearEl,
    queryMonthEl,
    exportBtn,
    exportAllBtn
  ].forEach((el) => {
    el.disabled = !enabled;
  });

  employeeForm.querySelector("button").disabled = !enabled;
  styleForm.querySelector("button").disabled = !enabled;
  entryForm.querySelector("button").disabled = !enabled;
  queryForm.querySelector("button[type='submit']").disabled = !enabled;
}

function createClientFromInputs() {
  const url = configUrlEl.value.trim();
  const key = configKeyEl.value.trim();

  if (!url || !key) {
    showMessage("请先填写 Supabase URL 和 ANON KEY", true);
    return false;
  }

  sb = window.supabase.createClient(url, key);
  return true;
}

function fillConfigFromStorage() {
  const saved = getSavedConfig();
  if (!saved) return;
  configUrlEl.value = saved.url || "";
  configKeyEl.value = saved.key || "";
}

function applyConfigToInputs(config) {
  if (!config) return;
  configUrlEl.value = config.url || "";
  configKeyEl.value = config.key || "";
}

async function testConnection() {
  if (!createClientFromInputs()) return;
  const { error } = await sb.from("employees").select("id").limit(1);
  if (error) {
    showMessage(`连接失败: ${error.message}`, true);
    return;
  }
  showMessage("连接成功");
}

async function connectAndInit() {
  if (!createClientFromInputs()) return;

  const { error } = await sb.from("employees").select("id").limit(1);
  if (error) {
    showMessage(`连接失败: ${error.message}`, true);
    return;
  }

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ url: configUrlEl.value.trim(), key: configKeyEl.value.trim() })
  );

  setFormEnabled(true);
  await refreshBaseData();
  showMessage("已连接云端并加载数据");
}

function currency(value) {
  if (value === null || value === undefined) return "";
  return Number(value).toFixed(2);
}

function populateSelect(el, rows, placeholder) {
  el.innerHTML = "";
  const first = document.createElement("option");
  first.value = "";
  first.textContent = placeholder;
  el.appendChild(first);

  rows.forEach((r) => {
    const option = document.createElement("option");
    option.value = r.id;
    option.textContent = r.name;
    el.appendChild(option);
  });
}

function restoreEntryContext() {
  const ctx = getSavedEntryContext();
  if (!ctx) return;

  if (ctx.employee_id) {
    const hasEmployee = employees.some((x) => x.id === ctx.employee_id && x.is_active);
    if (hasEmployee) entryEmployeeEl.value = ctx.employee_id;
  }
  if (ctx.work_date) {
    entryDateEl.value = ctx.work_date;
  }
}

function updateQueryModeUI() {
  const mode = queryModeEl.value;
  const isRange = mode === "range";
  const isYear = mode === "year";
  const isMonth = mode === "month";

  queryStartEl.parentElement.classList.toggle("hidden", !isRange);
  queryEndEl.parentElement.classList.toggle("hidden", !isRange);
  queryYearWrapEl.classList.toggle("hidden", !isYear);
  queryMonthWrapEl.classList.toggle("hidden", !isMonth);

  queryStartEl.required = isRange;
  queryEndEl.required = isRange;
  queryYearEl.required = isYear;
  queryMonthEl.required = isMonth;
}

function getLastDayOfMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function buildQueryRange() {
  const mode = queryModeEl.value;

  if (mode === "range") {
    const startDate = queryStartEl.value;
    const endDate = queryEndEl.value;
    if (!startDate || !endDate) return null;
    return { startDate, endDate, periodLabel: `${startDate} ~ ${endDate}` };
  }

  if (mode === "year") {
    const year = Number(queryYearEl.value);
    if (!year || Number.isNaN(year) || year < 2000 || year > 2100) return null;
    return {
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      periodLabel: `${year}年`
    };
  }

  if (mode === "month") {
    const raw = queryMonthEl.value;
    if (!raw || !/^\d{4}-\d{2}$/.test(raw)) return null;
    const [yearStr, monthStr] = raw.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const endDay = getLastDayOfMonth(year, month);
    return {
      startDate: `${raw}-01`,
      endDate: `${raw}-${String(endDay).padStart(2, "0")}`,
      periodLabel: `${year}年${month}月`
    };
  }

  return null;
}

function renderEmployeeList() {
  if (!employees.length) {
    employeeListEl.innerHTML = "<small>还没有员工</small>";
    return;
  }

  employeeListEl.innerHTML = employees
    .map(
      (r) => `
      <div class="item">
        <div>
          <strong>${r.name}</strong>
          <div><small>${r.is_active ? "启用中" : "已停用"}</small></div>
        </div>
        <div class="meta">
          <button class="secondary" data-action="rename-employee" data-id="${r.id}">改名</button>
          <button class="${r.is_active ? "danger" : "secondary"}" data-action="toggle-employee" data-id="${r.id}">
            ${r.is_active ? "停用" : "启用"}
          </button>
          <button class="danger" data-action="delete-employee" data-id="${r.id}">删除</button>
        </div>
      </div>
    `
    )
    .join("");
}

function renderStyleList() {
  if (!styles.length) {
    styleListEl.innerHTML = "<small>还没有款式</small>";
    return;
  }

  styleListEl.innerHTML = styles
    .map(
      (r) => `
      <div class="item">
        <div>
          <strong>${r.name}</strong>
          <div><small>工价: ${r.unit_price === null ? "待定" : `${currency(r.unit_price)} 元/件`}</small></div>
          <div><small>${r.is_active ? "启用中" : "已停用"}</small></div>
        </div>
        <div class="meta">
          <button class="secondary" data-action="price-style" data-id="${r.id}">改工价</button>
          <button class="secondary" data-action="rename-style" data-id="${r.id}">改名</button>
          <button class="${r.is_active ? "danger" : "secondary"}" data-action="toggle-style" data-id="${r.id}">
            ${r.is_active ? "停用" : "启用"}
          </button>
          <button class="danger" data-action="delete-style" data-id="${r.id}">删除</button>
        </div>
      </div>
    `
    )
    .join("");
}

function bindSelects() {
  const selectedEntryEmployee = entryEmployeeEl.value;
  const selectedEntryStyle = entryStyleEl.value;
  const selectedQueryEmployee = queryEmployeeEl.value;

  const activeEmployees = employees.filter((x) => x.is_active);
  const activeStyles = styles.filter((x) => x.is_active);

  populateSelect(entryEmployeeEl, activeEmployees, "请选择员工");
  populateSelect(entryStyleEl, activeStyles, "请选择款式");
  populateSelect(queryEmployeeEl, employees, "请选择员工");

  if (selectedEntryEmployee && activeEmployees.some((x) => x.id === selectedEntryEmployee)) {
    entryEmployeeEl.value = selectedEntryEmployee;
  }
  if (selectedEntryStyle && activeStyles.some((x) => x.id === selectedEntryStyle)) {
    entryStyleEl.value = selectedEntryStyle;
  }
  if (selectedQueryEmployee && employees.some((x) => x.id === selectedQueryEmployee)) {
    queryEmployeeEl.value = selectedQueryEmployee;
  }

  restoreEntryContext();
}

async function refreshBaseData() {
  const [employeeResp, styleResp] = await Promise.all([
    sb.from("employees").select("id,name,is_active").order("name"),
    sb.from("styles").select("id,name,unit_price,is_active").order("name")
  ]);

  if (employeeResp.error) {
    showMessage(`读取员工失败: ${employeeResp.error.message}`, true);
    return;
  }
  if (styleResp.error) {
    showMessage(`读取款式失败: ${styleResp.error.message}`, true);
    return;
  }

  employees = employeeResp.data || [];
  styles = styleResp.data || [];

  renderEmployeeList();
  renderStyleList();
  bindSelects();
}

async function addEmployee(event) {
  event.preventDefault();
  const name = employeeNameEl.value.trim();
  if (!name) return;

  const { error } = await sb.from("employees").insert([{ name }]);
  if (error) {
    showMessage(`新增员工失败: ${error.message}`, true);
    return;
  }

  employeeForm.reset();
  await refreshBaseData();
  showMessage("员工已新增");
}

async function addStyle(event) {
  event.preventDefault();
  const name = styleNameEl.value.trim();
  const priceRaw = stylePriceEl.value.trim();
  if (!name) return;

  const unit_price = priceRaw === "" ? null : Number(priceRaw);

  if (unit_price !== null && (Number.isNaN(unit_price) || unit_price < 0)) {
    showMessage("工价格式不正确", true);
    return;
  }

  const { error } = await sb.from("styles").insert([{ name, unit_price }]);
  if (error) {
    showMessage(`新增款式失败: ${error.message}`, true);
    return;
  }

  styleForm.reset();
  await refreshBaseData();
  showMessage("款式已新增");
}

async function createEntry(event) {
  event.preventDefault();

  const employee_id = entryEmployeeEl.value;
  const style_id = entryStyleEl.value;
  const quantity = Number(entryQuantityEl.value);
  const work_date = entryDateEl.value;

  if (!employee_id || !style_id || !quantity || !work_date) {
    showMessage("请填写完整记账信息", true);
    return;
  }

  if (quantity <= 0) {
    showMessage("件数必须大于0", true);
    return;
  }

  const { data: matchedRows, error: findError } = await sb
    .from("piecework_entries")
    .select("id,quantity,created_at")
    .eq("employee_id", employee_id)
    .eq("style_id", style_id)
    .eq("work_date", work_date)
    .order("created_at", { ascending: true });

  if (findError) {
    showMessage(`保存记账失败: ${findError.message}`, true);
    return;
  }

  if (!matchedRows || matchedRows.length === 0) {
    const { error } = await sb.from("piecework_entries").insert([
      { employee_id, style_id, quantity, work_date }
    ]);
    if (error) {
      showMessage(`保存记账失败: ${error.message}`, true);
      return;
    }
  } else if (matchedRows.length === 1) {
    const existing = matchedRows[0];
    const { error } = await sb
      .from("piecework_entries")
      .update({ quantity: Number(existing.quantity) + quantity })
      .eq("id", existing.id);
    if (error) {
      showMessage(`保存记账失败: ${error.message}`, true);
      return;
    }
  } else {
    const [keeper, ...duplicates] = matchedRows;
    const existingTotal = matchedRows.reduce((sum, row) => sum + Number(row.quantity), 0);
    const { error: updateError } = await sb
      .from("piecework_entries")
      .update({ quantity: existingTotal + quantity })
      .eq("id", keeper.id);
    if (updateError) {
      showMessage(`保存记账失败: ${updateError.message}`, true);
      return;
    }
    const duplicateIds = duplicates.map((x) => x.id);
    const { error: deleteError } = await sb.from("piecework_entries").delete().in("id", duplicateIds);
    if (deleteError) {
      showMessage(`保存成功，但去重失败: ${deleteError.message}`, true);
      return;
    }
  }

  saveEntryContext();
  entryStyleEl.value = "";
  entryQuantityEl.value = "";
  entryStyleEl.focus();
  showMessage("记账已保存（同款已自动合并）");
}

function renderQueryResult(rows, employeeName, startDate, endDate, periodLabel) {
  if (!rows.length) {
    lastQueryRows = [];
    lastQueryMeta = null;
    summaryBoxEl.classList.add("hidden");
    queryResultEl.innerHTML = "<small>该条件暂无记录</small>";
    return;
  }

  const grouped = new Map();
  rows.forEach((r) => {
    const key = `${r.work_date}__${r.employee?.id || ""}__${r.style?.id || ""}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.quantity += Number(r.quantity);
    } else {
      grouped.set(key, {
        work_date: r.work_date,
        employee_id: r.employee?.id || "",
        employee_name: r.employee?.name || "",
        style_id: r.style?.id || "",
        style_name: r.style?.name || "",
        unit_price: r.style?.unit_price ?? null,
        quantity: Number(r.quantity)
      });
    }
  });

  const groupedRows = Array.from(grouped.values()).sort((a, b) => {
    if (a.work_date === b.work_date) return a.style_name.localeCompare(b.style_name, "zh-CN");
    return a.work_date.localeCompare(b.work_date);
  });

  let totalQty = 0;
  let totalWage = 0;
  let pendingQty = 0;

  const displayRows = groupedRows.map((r) => {
    const unitPrice = r.unit_price;
    const rowWage = unitPrice === null ? null : Number(r.quantity) * Number(unitPrice);

    totalQty += Number(r.quantity);
    if (rowWage === null) {
      pendingQty += Number(r.quantity);
    } else {
      totalWage += rowWage;
    }

    return {
      work_date: r.work_date,
      employee_id: r.employee_id,
      employee_name: r.employee_name,
      style_id: r.style_id,
      style_name: r.style_name,
      unit_price: unitPrice,
      quantity: r.quantity,
      total_wage: rowWage
    };
  });

  lastQueryRows = displayRows;
  lastQueryMeta = {
    employeeName,
    startDate,
    endDate,
    periodLabel,
    totalQty,
    totalWage,
    pendingQty
  };

  summaryBoxEl.classList.remove("hidden");
  summaryBoxEl.innerHTML = `
    <div><strong>员工：</strong>${employeeName}</div>
    <div><strong>查询条件：</strong>${periodLabel || `${startDate} ~ ${endDate}`}</div>
    <div><strong>总件数：</strong>${totalQty}</div>
    <div><strong>总工钱：</strong>${currency(totalWage)} 元</div>
    <div><strong>未定工价件数：</strong>${pendingQty}</div>
  `;

  const html = displayRows
    .map(
      (r) => `
    <tr>
      <td>${r.work_date}</td>
      <td>${r.employee_name}</td>
      <td>${r.style_name}</td>
      <td>${r.unit_price === null ? "待定" : currency(r.unit_price)}</td>
      <td>${r.quantity}</td>
      <td>${r.total_wage === null ? "待定" : currency(r.total_wage)}</td>
      <td><button class="danger mini-btn" data-action="delete-entry" data-date="${r.work_date}" data-employee-id="${r.employee_id}" data-style-id="${r.style_id}">删除</button></td>
    </tr>
  `
    )
    .join("");

  queryResultEl.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>日期</th>
          <th>员工</th>
          <th>款式</th>
          <th>工价(元/件)</th>
          <th>件数</th>
          <th>总工钱(元)</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>${html}</tbody>
    </table>
  `;
}

async function queryRows(event) {
  event.preventDefault();

  const employee_id = queryEmployeeEl.value;
  const range = buildQueryRange();

  if (!employee_id || !range) {
    showMessage("请完整填写查询条件", true);
    return;
  }

  const { startDate, endDate, periodLabel } = range;

  if (startDate > endDate) {
    showMessage("开始日期不能大于结束日期", true);
    return;
  }

  const selectedEmployee = employees.find((x) => x.id === employee_id);
  const { data, error } = await fetchEntries({ employee_id, startDate, endDate });

  if (error) {
    showMessage(`查询失败: ${error.message}`, true);
    return;
  }

  renderQueryResult(data || [], selectedEmployee?.name || "", startDate, endDate, periodLabel);
  showMessage("查询完成");
}

async function fetchEntries({ employee_id, startDate, endDate }) {
  let query = sb
    .from("piecework_entries")
    .select("id,work_date,quantity,employee:employees(id,name),style:styles(id,name,unit_price)")
    .gte("work_date", startDate)
    .lte("work_date", endDate)
    .order("work_date", { ascending: true })
    .order("created_at", { ascending: true });

  if (employee_id) {
    query = query.eq("employee_id", employee_id);
  }

  return query;
}

async function queryAndExportAllEmployees() {
  const range = buildQueryRange();
  if (!range) {
    showMessage("请完整填写查询条件", true);
    return;
  }
  const { startDate, endDate, periodLabel } = range;
  if (startDate > endDate) {
    showMessage("开始日期不能大于结束日期", true);
    return;
  }

  const { data, error } = await fetchEntries({ startDate, endDate });
  if (error) {
    showMessage(`查询失败: ${error.message}`, true);
    return;
  }

  renderQueryResult(data || [], "全部员工", startDate, endDate, periodLabel);
  if (!lastQueryRows.length) {
    showMessage("该条件暂无记录，未导出", true);
    return;
  }
  exportExcel();
}

function exportExcel() {
  if (!lastQueryRows.length || !lastQueryMeta) {
    showMessage("请先查询，再导出", true);
    return;
  }

  const detailSheetRows = lastQueryRows.map((r) => ({
    日期: r.work_date,
    员工姓名: r.employee_name,
    款式名: r.style_name,
    "工价(元/件)": r.unit_price === null ? "待定" : currency(r.unit_price),
    件数: r.quantity,
    "总工钱(元)": r.total_wage === null ? "待定" : currency(r.total_wage)
  }));

  const summarySheetRows = [
    {
      员工姓名: lastQueryMeta.employeeName,
      查询条件: lastQueryMeta.periodLabel || `${lastQueryMeta.startDate} ~ ${lastQueryMeta.endDate}`,
      总件数: lastQueryMeta.totalQty,
      "总工钱(元)": currency(lastQueryMeta.totalWage),
      未定工价件数: lastQueryMeta.pendingQty
    }
  ];

  const wb = XLSX.utils.book_new();
  const wsDetail = XLSX.utils.json_to_sheet(detailSheetRows);
  const wsSummary = XLSX.utils.json_to_sheet(summarySheetRows);
  XLSX.utils.book_append_sheet(wb, wsDetail, "记账明细");
  XLSX.utils.book_append_sheet(wb, wsSummary, "员工汇总");

  const fileName = `${lastQueryMeta.employeeName || "员工"}_${lastQueryMeta.startDate}_${lastQueryMeta.endDate}_计件账.xlsx`;
  XLSX.writeFile(wb, fileName);
  showMessage("Excel 导出成功");
}

async function onEmployeeListClick(event) {
  const btn = event.target.closest("button");
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;
  const row = employees.find((x) => x.id === id);
  if (!row) return;

  if (action === "toggle-employee") {
    const { error } = await sb.from("employees").update({ is_active: !row.is_active }).eq("id", id);
    if (error) {
      showMessage(`更新员工失败: ${error.message}`, true);
      return;
    }
    await refreshBaseData();
    showMessage("员工状态已更新");
  }

  if (action === "rename-employee") {
    const name = window.prompt("输入新的员工姓名", row.name);
    if (!name) return;
    const { error } = await sb.from("employees").update({ name: name.trim() }).eq("id", id);
    if (error) {
      showMessage(`改名失败: ${error.message}`, true);
      return;
    }
    await refreshBaseData();
    showMessage("员工姓名已更新");
  }

  if (action === "delete-employee") {
    const ok = window.confirm(
      `确认删除员工“${row.name}”？\\n会同时删除该员工的全部记账记录，且不可恢复。`
    );
    if (!ok) return;
    const { error: deleteEntryError } = await sb.from("piecework_entries").delete().eq("employee_id", id);
    if (deleteEntryError) {
      showMessage(`删除员工失败: ${deleteEntryError.message}`, true);
      return;
    }
    const { error: deleteEmployeeError } = await sb.from("employees").delete().eq("id", id);
    if (deleteEmployeeError) {
      showMessage(`删除员工失败: ${deleteEmployeeError.message}`, true);
      return;
    }
    await refreshBaseData();
    await refreshCurrentQueryResult();
    showMessage("员工已删除");
  }
}

async function onStyleListClick(event) {
  const btn = event.target.closest("button");
  if (!btn) return;

  const id = btn.dataset.id;
  const action = btn.dataset.action;
  const row = styles.find((x) => x.id === id);
  if (!row) return;

  if (action === "toggle-style") {
    const { error } = await sb.from("styles").update({ is_active: !row.is_active }).eq("id", id);
    if (error) {
      showMessage(`更新款式失败: ${error.message}`, true);
      return;
    }
    await refreshBaseData();
    showMessage("款式状态已更新");
  }

  if (action === "rename-style") {
    const name = window.prompt("输入新的款式名", row.name);
    if (!name) return;
    const { error } = await sb.from("styles").update({ name: name.trim() }).eq("id", id);
    if (error) {
      showMessage(`改名失败: ${error.message}`, true);
      return;
    }
    await refreshBaseData();
    showMessage("款式名已更新");
  }

  if (action === "price-style") {
    const next = window.prompt("输入工价，留空表示待定", row.unit_price ?? "");
    if (next === null) return;
    const trimmed = next.trim();
    const unit_price = trimmed === "" ? null : Number(trimmed);

    if (unit_price !== null && (Number.isNaN(unit_price) || unit_price < 0)) {
      showMessage("工价格式不正确", true);
      return;
    }

    const { error } = await sb.from("styles").update({ unit_price }).eq("id", id);
    if (error) {
      showMessage(`改工价失败: ${error.message}`, true);
      return;
    }
    await refreshBaseData();
    showMessage("工价已更新，历史会自动重算");
  }

  if (action === "delete-style") {
    const ok = window.confirm(
      `确认删除款式“${row.name}”？\\n会同时删除该款式的全部记账记录，且不可恢复。`
    );
    if (!ok) return;
    const { error: deleteEntryError } = await sb.from("piecework_entries").delete().eq("style_id", id);
    if (deleteEntryError) {
      showMessage(`删除款式失败: ${deleteEntryError.message}`, true);
      return;
    }
    const { error: deleteStyleError } = await sb.from("styles").delete().eq("id", id);
    if (deleteStyleError) {
      showMessage(`删除款式失败: ${deleteStyleError.message}`, true);
      return;
    }
    await refreshBaseData();
    await refreshCurrentQueryResult();
    showMessage("款式已删除");
  }
}

async function refreshCurrentQueryResult() {
  if (!lastQueryMeta) return;

  const { startDate, endDate, periodLabel, employeeName } = lastQueryMeta;
  if (employeeName === "全部员工") {
    const { data, error } = await fetchEntries({ startDate, endDate });
    if (!error) {
      renderQueryResult(data || [], "全部员工", startDate, endDate, periodLabel);
    }
    return;
  }

  const employee_id = queryEmployeeEl.value;
  if (!employee_id) return;
  const selectedEmployee = employees.find((x) => x.id === employee_id);
  const { data, error } = await fetchEntries({ employee_id, startDate, endDate });
  if (!error) {
    renderQueryResult(data || [], selectedEmployee?.name || "", startDate, endDate, periodLabel);
  }
}

async function onQueryResultClick(event) {
  const btn = event.target.closest("button");
  if (!btn) return;
  const action = btn.dataset.action;
  if (action !== "delete-entry") return;

  const work_date = btn.dataset.date;
  const employee_id = btn.dataset.employeeId;
  const style_id = btn.dataset.styleId;
  if (!work_date || !employee_id || !style_id) return;

  const ok = window.confirm("确认删除这条记账记录？\\n（同日期同员工同款式会一起删除）");
  if (!ok) return;

  const { error } = await sb
    .from("piecework_entries")
    .delete()
    .eq("work_date", work_date)
    .eq("employee_id", employee_id)
    .eq("style_id", style_id);

  if (error) {
    showMessage(`删除记账失败: ${error.message}`, true);
    return;
  }

  await refreshCurrentQueryResult();
  showMessage("记账记录已删除");
}

function bindEvents() {
  saveConfigBtn.addEventListener("click", connectAndInit);
  testConfigBtn.addEventListener("click", testConnection);

  employeeForm.addEventListener("submit", addEmployee);
  styleForm.addEventListener("submit", addStyle);
  entryForm.addEventListener("submit", createEntry);
  queryForm.addEventListener("submit", queryRows);
  exportBtn.addEventListener("click", exportExcel);
  exportAllBtn.addEventListener("click", queryAndExportAllEmployees);

  employeeListEl.addEventListener("click", onEmployeeListClick);
  styleListEl.addEventListener("click", onStyleListClick);
  queryResultEl.addEventListener("click", onQueryResultClick);
  entryEmployeeEl.addEventListener("change", saveEntryContext);
  entryDateEl.addEventListener("change", saveEntryContext);
  queryModeEl.addEventListener("change", updateQueryModeUI);
}

async function tryAutoConnect() {
  const preset = getPresetConfig();
  const saved = getSavedConfig();
  const source = preset || saved;
  if (!source?.url || !source?.key) return;

  applyConfigToInputs(source);
  sb = window.supabase.createClient(source.url, source.key);
  const { error } = await sb.from("employees").select("id").limit(1);

  if (error) {
    setFormEnabled(false);
    showMessage("历史配置失效，请重新配置", true);
    return;
  }

  if (preset) {
    configCardEl.classList.add("hidden");
  }

  setFormEnabled(true);
  await refreshBaseData();
}

function init() {
  const now = new Date();
  queryYearEl.value = String(now.getFullYear());
  queryMonthEl.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  setFormEnabled(false);
  fillConfigFromStorage();
  restoreEntryContext();
  updateQueryModeUI();
  bindEvents();
  tryAutoConnect();
}

init();
