import { Router } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  listDatabases,
  createDatabase,
  deleteDatabase,
  executeSqlQuery,
  getDatabaseSchema,
  getTableData,
} from '../dbManager.js';
import { checkLocalMySql, configureLocalMySql, executeLocalMySqlScript, getLocalMySqlSchema } from '../mysqlService.js';

const router = Router();
const JDBC_DIR = path.join(os.homedir(), '.fullcode', 'jdbc');
const JDBC_DRIVERS = {
  mysql: {
    filename: 'mysql-connector-j-8.4.0.jar',
    url: 'https://repo1.maven.org/maven2/com/mysql/mysql-connector-j/8.4.0/mysql-connector-j-8.4.0.jar',
  },
  sqlite: {
    filename: 'sqlite-jdbc-3.46.1.0.jar',
    url: 'https://repo1.maven.org/maven2/org/xerial/sqlite-jdbc/3.46.1.0/sqlite-jdbc-3.46.1.0.jar',
  },
  postgres: {
    filename: 'postgresql-42.7.4.jar',
    url: 'https://repo1.maven.org/maven2/org/postgresql/postgresql/42.7.4/postgresql-42.7.4.jar',
  },
};

router.post('/connect-external', async (req, res) => {
  const { type = 'mysql', host = '127.0.0.1', port = 3306, user = 'root', password = '', database = '' } = req.body || {};
  try {
    if (type === 'mysql') {
      configureLocalMySql({ host, port, user, password, database });
      const health = await checkLocalMySql();
      return res.json({
        success: true,
        type: 'mysql',
        jdbcUrl: `jdbc:mysql://${host}:${port}/${database}`,
        ...health,
      });
    }
    return res.status(400).json({ success: false, error: 'Unsupported external DB type.' });
  } catch (err) {
    return res.status(502).json({ success: false, error: err.message || 'Could not connect to database.' });
  }
});

router.get('/jdbc-status', (_req, res) => {
  try {
    const jars = fs.existsSync(JDBC_DIR)
      ? fs.readdirSync(JDBC_DIR).filter((f) => f.toLowerCase().endsWith('.jar'))
      : [];
    return res.json({ success: true, jdbcDir: JDBC_DIR, jars });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/install-jdbc-driver', async (req, res) => {
  const driverKey = String(req.body?.driver || 'mysql').toLowerCase();
  const driver = JDBC_DRIVERS[driverKey];
  if (!driver) return res.status(400).json({ success: false, error: 'Choose mysql, sqlite, or postgres.' });

  try {
    fs.mkdirSync(JDBC_DIR, { recursive: true });
    const dest = path.join(JDBC_DIR, driver.filename);
    const response = await fetch(driver.url);
    if (!response.ok) throw new Error(`Maven Central returned HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(dest, buffer);
    return res.json({ success: true, filename: driver.filename, path: dest, bytes: buffer.length });
  } catch (err) {
    return res.status(502).json({ success: false, error: err.message || 'Failed to download JDBC driver.' });
  }
});

// This API is mounted behind localMachineOnly in server/index.js. Database
// credentials are read only by the local Node process and never returned.
router.get('/mysql/health', async (_req, res) => {
  try {
    res.json({ success: true, ...await checkLocalMySql() });
  } catch (error) {
    const status = error.code === 'MYSQL_NOT_CONFIGURED' ? 503 : 502;
    res.status(status).json({ success: false, connected: false, error: error.message });
  }
});

router.get('/mysql/schema', async (_req, res) => {
  try {
    res.json({ schema: await getLocalMySqlSchema() });
  } catch (error) {
    const status = error.code === 'MYSQL_NOT_CONFIGURED' ? 503 : 502;
    res.status(status).json({ error: error.message });
  }
});

router.post('/mysql/query', async (req, res) => {
  const { query = '' } = req.body || {};
  if (typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ success: false, error: 'Enter a SQL script to run.' });
  }
  if (query.length > 500_000) {
    return res.status(413).json({ success: false, error: 'SQL script exceeds the 500 KB limit.' });
  }
  try {
    return res.json(await executeLocalMySqlScript(query));
  } catch (error) {
    const status = error.status || (error.code === 'MYSQL_NOT_CONFIGURED' ? 503 : 502);
    return res.status(status).json({ success: false, error: error.message || 'Local MySQL query failed.' });
  }
});

// GET /api/db/list - List all databases
router.get('/list', async (req, res) => {
  try {
    const databases = await listDatabases();
    res.json({ success: true, databases });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/db/create - Create a new database
router.post('/create', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Database name is required' });
    }
    const result = await createDatabase(name.trim());
    res.json({ success: true, database: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/db/:name - Delete a database
router.delete('/:name', async (req, res) => {
  try {
    const { name } = req.params;
    if (!name || name === 'main_db') {
      return res.status(400).json({ success: false, error: 'Cannot delete default database' });
    }
    const result = await deleteDatabase(name);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/db/query - Execute SQL query
router.post('/query', async (req, res) => {
  try {
    const { database = 'main_db', query = '' } = req.body;
    const result = await executeSqlQuery(database, query);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/db/schema/:database - Get schema for database
router.get('/schema/:database', async (req, res) => {
  try {
    const { database } = req.params;
    const schema = await getDatabaseSchema(database);
    res.json({ success: true, schema });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/db/table-data/:database/:table - Get paginated table rows
router.get('/table-data/:database/:table', async (req, res) => {
  try {
    const { database, table } = req.params;
    const { limit = 50, offset = 0 } = req.query;
    const data = await getTableData(database, table, limit, offset);
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
