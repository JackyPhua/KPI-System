const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { getDefaultBootstrap } = require('./defaults');

let db;

function getDbPath() {
  return process.env.SERVICE_KPI_DB_PATH || path.join(__dirname, '..', 'data', 'service_kpi.db');
}

function initSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS branding (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL,
      admin_name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS org_list_items (
      list_type TEXT NOT NULL,
      value TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (list_type, value)
    );

    CREATE TABLE IF NOT EXISTS kpi_packages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      department TEXT,
      departments_json TEXT,
      roles_json TEXT NOT NULL,
      metrics_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS kpi_targets (
      id TEXT PRIMARY KEY,
      package_id TEXT NOT NULL,
      metric_id TEXT NOT NULL,
      period TEXT NOT NULL,
      target_value REAL NOT NULL,
      ref_month TEXT
    );

    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      dept TEXT,
      role TEXT,
      zone TEXT,
      contact TEXT,
      join_date TEXT,
      end_date TEXT,
      status TEXT NOT NULL DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS score_entries (
      id TEXT PRIMARY KEY,
      emp_id TEXT NOT NULL,
      metric_id TEXT NOT NULL,
      score REAL NOT NULL,
      entry_date TEXT NOT NULL,
      remark TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  try { database.exec('ALTER TABLE kpi_packages ADD COLUMN departments_json TEXT'); } catch (e) { /* already exists */ }
}

function packageDepartments(pkg) {
  if (Array.isArray(pkg.departments) && pkg.departments.length) return pkg.departments;
  if (pkg.department) return [pkg.department];
  return [];
}

function parsePackageRow(row) {
  let departments = [];
  if (row.departments_json) {
    try { departments = JSON.parse(row.departments_json); } catch (e) { /* ignore */ }
  }
  if (!departments.length && row.department) departments = [row.department];
  return {
    id: row.id,
    name: row.name,
    departments,
    roles: JSON.parse(row.roles_json || '[]'),
    metrics: JSON.parse(row.metrics_json || '[]'),
  };
}

function isEmpty(database) {
  const branding = database.prepare('SELECT 1 FROM branding WHERE id = 1').get();
  return !branding;
}

function saveBootstrap(database, payload) {
  const tx = database.transaction(() => {
    database.prepare('DELETE FROM org_list_items').run();
    database.prepare('DELETE FROM kpi_packages').run();
    database.prepare('DELETE FROM kpi_targets').run();
    database.prepare('DELETE FROM employees').run();
    database.prepare('DELETE FROM score_entries').run();

    const branding = payload.branding || getDefaultBootstrap().branding;
    database.prepare(`
      INSERT INTO branding (id, company_name, admin_name) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET company_name = excluded.company_name, admin_name = excluded.admin_name
    `).run(branding.companyName || '', branding.adminName || '');

    const org = payload.orgSettings || {};
    const lists = [
      ['departments', org.departments || []],
      ['roles', org.roles || []],
      ['zones', org.zones || []],
    ];
    const insertList = database.prepare('INSERT INTO org_list_items (list_type, value, sort_order) VALUES (?, ?, ?)');
    lists.forEach(([type, values]) => {
      values.forEach((value, index) => insertList.run(type, value, index));
    });

    const insertPkg = database.prepare(`
      INSERT INTO kpi_packages (id, name, department, departments_json, roles_json, metrics_json, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    (org.kpiPackages || []).forEach((pkg, index) => {
      const departments = packageDepartments(pkg);
      insertPkg.run(
        pkg.id,
        pkg.name,
        departments[0] || '',
        JSON.stringify(departments),
        JSON.stringify(pkg.roles || []),
        JSON.stringify(pkg.metrics || []),
        index
      );
    });

    const insertTarget = database.prepare(`
      INSERT INTO kpi_targets (id, package_id, metric_id, period, target_value, ref_month)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    (org.kpiTargets || []).filter(t => t.packageId && !t.empId).forEach(t => {
      insertTarget.run(t.id, t.packageId, t.metricId, t.period, t.targetValue, t.refMonth || null);
    });

    const insertEmp = database.prepare(`
      INSERT INTO employees (id, name, dept, role, zone, contact, join_date, end_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    (payload.employees || []).forEach(e => {
      insertEmp.run(
        e.id, e.name, e.dept || '', e.role || '', e.zone || '',
        e.contact || '', e.date || '', e.endDate || '', e.status || 'active'
      );
    });

    const insertScore = database.prepare(`
      INSERT INTO score_entries (id, emp_id, metric_id, score, entry_date, remark)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    (payload.scoreEntries || []).forEach(s => {
      insertScore.run(s.id, s.empId, s.metricId, s.score, s.date, s.remark || '');
    });

    database.prepare(`
      INSERT INTO app_meta (key, value) VALUES ('idCounter', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(String(payload.idCounter ?? 100));
  });

  tx();
}

function loadBootstrap(database) {
  const brandingRow = database.prepare('SELECT company_name, admin_name FROM branding WHERE id = 1').get();
  const branding = brandingRow
    ? { companyName: brandingRow.company_name, adminName: brandingRow.admin_name }
    : getDefaultBootstrap().branding;

  const listRows = database.prepare('SELECT list_type, value FROM org_list_items ORDER BY sort_order, value').all();
  const orgSettings = { departments: [], roles: [], zones: [], kpiPackages: [], kpiTargets: [] };
  listRows.forEach(row => {
    if (orgSettings[row.list_type]) orgSettings[row.list_type].push(row.value);
  });

  orgSettings.kpiPackages = database.prepare(`
    SELECT id, name, department, departments_json, roles_json, metrics_json
    FROM kpi_packages ORDER BY sort_order, name
  `).all().map(parsePackageRow);

  orgSettings.kpiTargets = database.prepare(`
    SELECT id, package_id AS packageId, metric_id AS metricId, period, target_value AS targetValue, ref_month AS refMonth
    FROM kpi_targets ORDER BY package_id, metric_id
  `).all();

  const employees = database.prepare(`
    SELECT id, name, dept, role, zone, contact, join_date AS date, end_date AS endDate, status
    FROM employees ORDER BY name
  `).all();

  const scoreEntries = database.prepare(`
    SELECT id, emp_id AS empId, metric_id AS metricId, score, entry_date AS date, remark
    FROM score_entries ORDER BY entry_date DESC
  `).all();

  const idMeta = database.prepare("SELECT value FROM app_meta WHERE key = 'idCounter'").get();
  const idCounter = idMeta ? parseInt(idMeta.value, 10) : 100;

  return { branding, orgSettings, employees, scoreEntries, idCounter };
}

function openDatabase(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  initSchema(db);
  if (isEmpty(db)) {
    saveBootstrap(db, getDefaultBootstrap());
  }
  return db;
}

function getDatabase() {
  if (!db) openDatabase(getDbPath());
  return db;
}

module.exports = {
  getDbPath,
  openDatabase,
  getDatabase,
  loadBootstrap,
  saveBootstrap,
};
