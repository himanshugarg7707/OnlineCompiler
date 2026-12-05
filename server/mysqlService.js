import mysql from 'mysql2/promise';
import fs from 'fs';
import os from 'os';
import path from 'path';

const MYSQL_CONFIG_FILE = path.join(os.homedir(), '.fullcode', 'mysql-config.json');

let pool;
let runtimeMySqlConfig = (() => {
  try {
    if (fs.existsSync(MYSQL_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MYSQL_CONFIG_FILE, 'utf8'));
      if (parsed && parsed.user) return parsed;
    }
  } catch {}
  return null;
})();

export function isLocalMySqlConfigured() {
  return Boolean(runtimeMySqlConfig?.user || process.env.MYSQL_USER);
}

export function configureLocalMySql(cfg = {}) {
  runtimeMySqlConfig = {
    host: cfg.host || process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(cfg.port || process.env.MYSQL_PORT || 3306),
    user: cfg.user || process.env.MYSQL_USER,
    password: cfg.password !== undefined ? cfg.password : (process.env.MYSQL_PASSWORD || ''),
    database: cfg.database || process.env.MYSQL_DATABASE || 'hr',
  };
  try {
    fs.mkdirSync(path.dirname(MYSQL_CONFIG_FILE), { recursive: true });
    fs.writeFileSync(MYSQL_CONFIG_FILE, JSON.stringify(runtimeMySqlConfig, null, 2), 'utf8');
  } catch {}
  if (pool) {
    pool.end().catch(() => {});
    pool = null;
  }
  return runtimeMySqlConfig;
}

function getPool() {
  if (pool) return pool;
  const activeCfg = runtimeMySqlConfig || {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE || 'hr',
  };
  if (!activeCfg.user) {
    const error = new Error('Local MySQL is not configured. Connect your existing MySQL database in the Database panel or set MYSQL_USER.');
    error.code = 'MYSQL_NOT_CONFIGURED';
    throw error;
  }
  pool = mysql.createPool({
    host: activeCfg.host,
    port: activeCfg.port,
    user: activeCfg.user,
    password: activeCfg.password,
    database: activeCfg.database,
    waitForConnections: true,
    connectionLimit: 3,
    queueLimit: 10,
    connectTimeout: 5000,
    multipleStatements: false,
  });
  return pool;
}

// DELIMITER is a mysql client command, not SQL. Respect its selected terminator
// so procedure bodies can be sent as one server statement with internal semicolons.
export function splitMySqlScript(script) {
  const lines = String(script || '').split(/\r?\n/);
  const statements = [];
  let delimiter = ';';
  let buffer = '';
  for (const line of lines) {
    const directive = line.match(/^\s*DELIMITER\s+(\S+)\s*$/i);
    if (directive && !buffer.trim()) {
      delimiter = directive[1];
      continue;
    }
    buffer += `${line}\n`;
    let start = 0;
    let quote = '';
    let escaped = false;
    let lineComment = false;
    let blockComment = false;
    for (let i = 0; i < buffer.length; i += 1) {
      const char = buffer[i];
      const next = buffer[i + 1];
      if (lineComment) { if (char === '\n') lineComment = false; continue; }
      if (blockComment) { if (char === '*' && next === '/') { blockComment = false; i += 1; } continue; }
      if (quote) {
        if (escaped) { escaped = false; continue; }
        if (char === '\\') { escaped = true; continue; }
        if (char === quote) {
          if (next === quote && quote !== '`') { i += 1; continue; }
          quote = '';
        }
        continue;
      }
      if (char === '/' && next === '*') { blockComment = true; i += 1; continue; }
      if (char === '#' || (char === '-' && next === '-' && /\s/.test(buffer[i + 2] || ' '))) { lineComment = true; continue; }
      if (char === "'" || char === '"' || char === '`') { quote = char; continue; }
      if (buffer.startsWith(delimiter, i)) {
        const statement = buffer.slice(start, i).trim();
        if (statement) statements.push(statement);
        i += delimiter.length - 1;
        start = i + 1;
      }
    }
    buffer = buffer.slice(start);
  }
  if (buffer.trim()) statements.push(buffer.trim());
  return statements;
}

export async function checkLocalMySql() {
  const [rows] = await getPool().query('SELECT VERSION() AS version, DATABASE() AS databaseName');
  return { connected: true, version: rows[0]?.version, database: rows[0]?.databaseName };
}

export async function executeLocalMySqlScript(script) {
  const statements = splitMySqlScript(script);
  if (!statements.length) return { success: true, results: [], sqlData: { columns: [], rows: [], rowCount: 0 }, output: 'No SQL statements to run.' };
  const connection = await getPool().getConnection();
  const results = [];
  try {
    for (let index = 0; index < statements.length; index += 1) {
      try {
        const [result] = await connection.query({ sql: statements[index], timeout: 30000 });
        const resultSets = Array.isArray(result) && result.length && Array.isArray(result[0]) ? result : [result];
        for (const set of resultSets) {
          if (Array.isArray(set)) {
            const rows = set.map((row) => ({ ...row }));
            results.push({ type: 'rows', columns: rows.length ? Object.keys(rows[0]) : [], rows, rowCount: rows.length });
          } else {
            results.push({ type: 'command', command: set?.constructor?.name || 'OK', affectedRows: set?.affectedRows || 0, insertId: set?.insertId || 0, warningStatus: set?.warningStatus || 0 });
          }
        }
      } catch (error) {
        const failure = new Error(`Statement ${index + 1} failed: ${error.sqlMessage || error.message}`);
        failure.code = error.code || 'MYSQL_QUERY_FAILED';
        failure.status = 400;
        throw failure;
      }
    }
  } finally {
    connection.release();
  }
  const lastRows = [...results].reverse().find((result) => result.type === 'rows');
  return {
    success: true,
    results,
    sqlData: lastRows || { columns: ['status'], rows: [{ status: 'Query completed' }], rowCount: 1 },
    output: results.map((result, index) => result.type === 'rows'
      ? `Result ${index + 1}: ${result.rowCount} row(s)`
      : `Statement ${index + 1}: ${result.affectedRows} row(s) affected`).join('\n'),
  };
}

export async function getLocalMySqlSchema() {
  const database = runtimeMySqlConfig?.database || process.env.MYSQL_DATABASE || 'hr';
  const [[columns], [keys]] = await Promise.all([
    getPool().execute(
      `SELECT t.TABLE_NAME AS tableName, t.TABLE_TYPE AS tableType, c.COLUMN_NAME AS name,
              c.COLUMN_TYPE AS type, c.COLUMN_KEY AS columnKey
       FROM information_schema.TABLES t JOIN information_schema.COLUMNS c
       ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
       WHERE t.TABLE_SCHEMA = ? ORDER BY t.TABLE_NAME, c.ORDINAL_POSITION`, [database]
    ),
    getPool().execute(
      `SELECT TABLE_NAME AS sourceTable, CONSTRAINT_NAME AS id, ORDINAL_POSITION AS seq,
              COLUMN_NAME AS sourceColumn, REFERENCED_TABLE_SCHEMA AS targetDatabase,
              REFERENCED_TABLE_NAME AS targetTable, REFERENCED_COLUMN_NAME AS targetColumn
       FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL
       ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION`, [database]
    ),
  ]);
  const tables = new Map();
  for (const column of columns) {
    if (!tables.has(column.tableName)) {
      tables.set(column.tableName, {
        tableName: column.tableName,
        type: column.tableType === 'VIEW' ? 'view' : 'table',
        columns: [],
        foreignKeys: [],
      });
    }
    tables.get(column.tableName).columns.push({
      name: column.name,
      type: column.type,
      isPrimaryKey: column.columnKey === 'PRI',
    });
  }
  for (const key of keys) {
    tables.get(key.sourceTable)?.foreignKeys.push({
      id: key.id, seq: key.seq - 1, table: key.targetTable, database: key.targetDatabase,
      from: key.sourceColumn, to: key.targetColumn,
    });
  }
  return { database, tables: [...tables.values()] };
}
