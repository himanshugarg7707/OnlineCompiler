import { useMemo, useState } from 'react';
import { ArrowRight, KeyRound } from 'lucide-react';

const cardWidth = 220;
const cardHeight = 182;
const columnPitch = 320;
const rowPitch = 270;
const padding = 32;

function buildRelations(schema, tables) {
  return tables.flatMap((table) => {
    const groups = new Map();
    for (const key of table.foreignKeys || []) {
      if (!groups.has(key.id)) groups.set(key.id, []);
      groups.get(key.id).push(key);
    }
    return [...groups].map(([id, keys]) => {
      const [first] = keys;
      const target = (!first.database || first.database === schema.database)
        ? tables.find((item) => item.tableName.toLowerCase() === first.table.toLowerCase()) : null;
      const primaryKeys = target?.columns.filter((column) => column.isPrimaryKey)
        .sort((a, b) => (a.primaryKeyOrder || 0) - (b.primaryKeyOrder || 0));
      const pairs = keys.sort((a, b) => a.seq - b.seq).map((key) => ({
        from: key.from,
        to: key.to || primaryKeys?.[key.seq]?.name,
      }));
      return {
        id: JSON.stringify([table.tableName, id]),
        source: table,
        target,
        targetName: target?.tableName || first.table,
        database: first.database || schema.database,
        pairs,
      };
    });
  });
}

function joinSql(relation, schema, dialect) {
  const delimiter = dialect === 'mysql' ? String.fromCharCode(96) : '"';
  const identifier = (name) => /^[a-z_][a-z0-9_]*$/i.test(name) && dialect === 'sqlite'
    ? name : `${delimiter}${name.replaceAll(delimiter, delimiter.repeat(2))}${delimiter}`;
  const table = (database, name) => dialect === 'mysql'
    ? `${identifier(database)}.${identifier(name)}` : identifier(name);
  const conditions = relation.pairs.map(({ from, to }) => `child.${identifier(from)} = parent.${identifier(to)}`);
  return `SELECT *\nFROM ${table(schema.database, relation.source.tableName)} AS child\nJOIN ${table(relation.database, relation.targetName)} AS parent\n  ON ${conditions.join('\n AND ')};`;
}

export default function SqlSchemaDiagram({ schema, dialect, onJoin }) {
  const [selectedId, setSelectedId] = useState(null);
  const tables = useMemo(() => (schema?.tables || []).filter((table) => table.type !== 'view'), [schema]);
  const relations = useMemo(() => buildRelations(schema, tables), [schema, tables]);
  const positions = useMemo(() => new Map(tables.map((table, index) => [table.tableName, {
    x: padding + (index % 3) * columnPitch,
    y: padding + Math.floor(index / 3) * rowPitch,
  }])), [tables]);
  const selected = relations.find((relation) => relation.id === selectedId);
  const createJoin = (relation) => onJoin(joinSql(relation, schema, dialect));

  if (!tables.length) return <div className="sql-empty-result">This database has no tables to show.</div>;

  return (
    <section className="sql-schema-diagram" aria-label="Schema diagram">
      <div className="schema-diagram-header">
        <div>
          <strong>{schema.database}</strong>
          <span>{tables.length} tables · {relations.length} foreign keys</span>
        </div>
        {selected && (
          <button type="button" className="btn-schema-shortcut"
            disabled={selected.pairs.some((pair) => !pair.to)} onClick={() => createJoin(selected)}>
            Insert JOIN in new tab
          </button>
        )}
      </div>
      <div className="schema-diagram-scroll">
        <div className="schema-diagram-board" style={{
          width: Math.min(3, tables.length) * columnPitch - columnPitch + cardWidth + padding * 2,
          height: (Math.ceil(tables.length / 3) - 1) * rowPitch + cardHeight + padding * 2,
        }}>
          {relations.filter((relation) => relation.target).map((relation) => {
            const start = positions.get(relation.source.tableName);
            const end = positions.get(relation.targetName);
            const isSelf = start === end;
            if (isSelf) return <button type="button" key={relation.id}
              className={`schema-diagram-loop ${selectedId === relation.id ? 'selected' : ''}`}
              style={{ left: start.x + cardWidth - 5, top: start.y + 20 }}
              title={`${relation.source.tableName} self-reference`}
              aria-label={`${relation.source.tableName} self-reference`}
              onClick={() => setSelectedId(relation.id)} />;
            const horizontal = start.x !== end.x;
            const x1 = start.x + (horizontal ? (end.x > start.x ? cardWidth : 0) : cardWidth / 2);
            const x2 = end.x + (horizontal ? (end.x > start.x ? 0 : cardWidth) : cardWidth / 2);
            const y1 = start.y + (horizontal ? cardHeight / 2 : (end.y > start.y ? cardHeight : 0));
            const y2 = end.y + (horizontal ? cardHeight / 2 : (end.y > start.y ? 0 : cardHeight));
            return <button type="button" key={relation.id}
              className={`schema-diagram-edge ${selectedId === relation.id ? 'selected' : ''}`}
              style={{ left: x1, top: y1, width: Math.hypot(x2 - x1, y2 - y1),
                transform: `translateY(-50%) rotate(${Math.atan2(y2 - y1, x2 - x1)}rad)` }}
              title={`${relation.source.tableName} → ${relation.targetName}`}
              aria-label={`${relation.source.tableName} references ${relation.targetName}`}
              onClick={() => setSelectedId(relation.id)} />;
          })}
          {tables.map((table) => {
            const { x, y } = positions.get(table.tableName);
            const highlighted = selected?.source === table || selected?.target === table;
            return (
              <article className={`schema-diagram-node ${highlighted ? 'selected' : ''}`} key={table.tableName}
                style={{ left: x, top: y, width: cardWidth, height: cardHeight }}>
                <h4 title={table.tableName}>{table.tableName}</h4>
                <ul>
                  {table.columns.map((column) => (
                    <li key={column.name} title={`${column.name} · ${column.type}`}>
                      {column.isPrimaryKey && <KeyRound size={12} aria-label="Primary key" />}
                      <span>{column.name}</span><small>{column.type}</small>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
      <div className="schema-diagram-relations">
        {relations.length ? relations.map((relation) => (
          <button type="button" key={relation.id} aria-pressed={selectedId === relation.id}
            title="Select foreign key" onClick={() => setSelectedId(relation.id)}>
            <span>{relation.source.tableName} ({relation.pairs.map((pair) => pair.from).join(', ')})</span>
            <ArrowRight size={13} />
            <span>{relation.targetName} ({relation.pairs.map((pair) => pair.to || 'primary key').join(', ')})</span>
          </button>
        )) : <span>No declared foreign keys in this database.</span>}
      </div>
    </section>
  );
}
