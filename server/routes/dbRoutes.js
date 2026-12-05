import { Router } from 'express';
import {
  listDatabases,
  createDatabase,
  deleteDatabase,
  executeSqlQuery,
  getDatabaseSchema,
  getTableData,
} from '../dbManager.js';
import { checkLocalMySql, executeLocalMySqlScript, getLocalMySqlSchema } from '../mysqlService.js';

const router = Router();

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
