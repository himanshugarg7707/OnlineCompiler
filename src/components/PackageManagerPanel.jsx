import { useState } from 'react';
import { isLocalEnvironment } from '../services/judge0Service';
import { apiFetch } from '../services/apiClient';
import { Package, Plus, Trash2, Search, CheckCircle2, ExternalLink } from 'lucide-react';

const PYODIDE_STORAGE_KEY = 'fullcode_pyodide_packages';

function loadSavedPyodidePackages() {
  try {
    const raw = localStorage.getItem(PYODIDE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function PackageManagerPanel() {
  const isLocal = isLocalEnvironment();
  const [manager, setManager] = useState('pip');
  const [pkgInput, setPkgInput] = useState('');
  const [pyodidePackages, setPyodidePackages] = useState(() => loadSavedPyodidePackages());
  const [mavenResults, setMavenResults] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const savePyodidePackages = (next) => {
    setPyodidePackages(next);
    try {
      localStorage.setItem(PYODIDE_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const handleInstall = async (e) => {
    e?.preventDefault();
    const pkg = pkgInput.trim();
    if (!pkg) return;
    setBusy(true);
    setStatusMsg('');

    try {
      if (manager === 'pip') {
        if (!pyodidePackages.includes(pkg)) {
          savePyodidePackages([...pyodidePackages, pkg]);
        }
        if (isLocal) {
          const res = await apiFetch('/api/packages/install', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ manager: 'pip', packageName: pkg }),
          });
          const data = await res.json();
          setStatusMsg(data.success ? `✅ Installed ${pkg} locally & registered for Pyodide.` : `⚠️ Pyodide queued (${pkg}); local pip: ${data.error}`);
        } else {
          setStatusMsg(`✅ Added "${pkg}" to Pyodide micropip auto-load list. It will load automatically on next Python Run.`);
        }
        setPkgInput('');
      } else if (manager === 'npm') {
        if (isLocal) {
          const res = await apiFetch('/api/packages/install', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ manager: 'npm', packageName: pkg }),
          });
          const data = await res.json();
          setStatusMsg(data.success ? `✅ Installed ${pkg} via npm.` : `❌ ${data.error}`);
        } else {
          setStatusMsg(`💡 Cloud JS ESM import: import pkg from 'https://esm.sh/${pkg}';`);
        }
        setPkgInput('');
      } else if (manager === 'maven') {
        const res = await fetch(`https://search.maven.org/solrsearch/select?q=${encodeURIComponent(pkg)}&rows=8&wt=json`);
        const data = await res.json();
        const docs = data?.response?.docs || [];
        setMavenResults(docs);
        setStatusMsg(docs.length ? `Found ${docs.length} Maven artifacts.` : 'No Maven artifacts matched.');
      }
    } catch (err) {
      setStatusMsg(`❌ ${err.message || 'Operation failed'}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', color: 'var(--text-primary)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Package size={16} color="var(--accent-cyan, #4cd7f6)" />
          <strong style={{ fontSize: '13px' }}>Package & Dependency Manager</strong>
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          {[
            { id: 'pip', label: 'Python (pip)' },
            { id: 'npm', label: 'Node (npm)' },
            { id: 'maven', label: 'Java (Maven)' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => { setManager(m.id); setStatusMsg(''); }}
              style={{
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                border: `1px solid ${manager === m.id ? 'var(--accent-cyan, #4cd7f6)' : 'var(--border-primary)'}`,
                background: manager === m.id ? 'rgba(76,215,246,0.16)' : 'transparent',
                color: manager === m.id ? 'var(--accent-cyan, #4cd7f6)' : 'var(--text-secondary)',
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleInstall} style={{ display: 'flex', gap: '8px' }}>
        <input
          type="text"
          value={pkgInput}
          onChange={(e) => setPkgInput(e.target.value)}
          placeholder={
            manager === 'pip'
              ? 'e.g. requests, beautifulsoup4, networkx'
              : manager === 'npm'
              ? 'e.g. lodash, dayjs, zod'
              : 'Search Maven Central (e.g. gson, guava, jackson)'
          }
          style={{
            flex: 1,
            padding: '7px 10px',
            borderRadius: '6px',
            border: '1px solid var(--border-primary)',
            background: 'var(--bg-primary)',
            color: 'var(--text-primary)',
            fontSize: '12px',
          }}
        />
        <button
          type="submit"
          disabled={busy || !pkgInput.trim()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '7px 12px',
            borderRadius: '6px',
            border: 'none',
            background: 'var(--accent-cyan, #4cd7f6)',
            color: '#06101f',
            fontWeight: 700,
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          {manager === 'maven' ? <Search size={13} /> : <Plus size={13} />}
          <span>{busy ? 'Working…' : manager === 'maven' ? 'Search Maven' : 'Install'}</span>
        </button>
      </form>

      {statusMsg && (
        <div style={{ fontSize: '11.5px', padding: '8px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-primary)' }}>
          {statusMsg}
        </div>
      )}

      {manager === 'pip' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
            Auto-loaded Pyodide / micropip Packages ({pyodidePackages.length})
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {pyodidePackages.length === 0 ? (
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Built-in scientific stack (numpy, pandas, matplotlib, scipy, sympy) loads automatically on import.
              </span>
            ) : (
              pyodidePackages.map((pkg) => (
                <span
                  key={pkg}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    background: 'rgba(78, 222, 163, 0.12)',
                    border: '1px solid rgba(78, 222, 163, 0.35)',
                    fontSize: '11.5px',
                    color: '#4edea3',
                  }}
                >
                  <CheckCircle2 size={11} />
                  <span>{pkg}</span>
                  <button
                    type="button"
                    onClick={() => savePyodidePackages(pyodidePackages.filter((p) => p !== pkg))}
                    style={{ border: 'none', background: 'transparent', color: '#ffb4ab', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                    title="Remove"
                  >
                    <Trash2 size={11} />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>
      )}

      {manager === 'maven' && mavenResults.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '220px', overflowY: 'auto' }}>
          {mavenResults.map((doc) => (
            <div
              key={doc.id}
              style={{
                padding: '8px 10px',
                borderRadius: '6px',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                fontSize: '11.5px',
              }}
            >
              <div>
                <strong>{doc.g}:{doc.a}</strong>{' '}
                <span style={{ color: 'var(--accent-cyan)' }}>v{doc.latestVersion}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const xml = `<dependency>\n  <groupId>${doc.g}</groupId>\n  <artifactId>${doc.a}</artifactId>\n  <version>${doc.latestVersion}</version>\n</dependency>`;
                  navigator.clipboard?.writeText(xml);
                  setStatusMsg(`📋 Copied Maven <dependency> for ${doc.a} v${doc.latestVersion}`);
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '4px', border: '1px solid var(--border-primary)', background: 'transparent', color: 'var(--text-secondary)', fontSize: '11px', cursor: 'pointer' }}
              >
                <ExternalLink size={11} /> Copy XML
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
