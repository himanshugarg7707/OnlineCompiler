import { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { apiFetch, apiUrl } from '../services/apiClient';
import { Play, Square, Send, Terminal } from 'lucide-react';

export default function InteractiveRunnerPanel() {
  const { state, dispatch } = useApp();
  const activeFile = state.files?.find((f) => f.id === state.activeFileId) || state.files?.[0];
  const code = activeFile?.content ?? state.code ?? '';
  const languageId = state.detectedLanguage?.id || activeFile?.language?.id || 71;

  const [sessionId, setSessionId] = useState(null);
  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState([]);
  const [stdinLine, setStdinLine] = useState('');
  const sourceRef = useRef(null);
  const inputRef = useRef(null);
  const sessionIdRef = useRef(null);

  useEffect(() => {
    return () => {
      sourceRef.current?.close();
    };
  }, []);

  const appendLine = (type, text) => {
    setLines((prev) => [...prev, { type, text }]);
  };

  const handleStart = useCallback(async () => {
    sourceRef.current?.close();
    setLines([]);
    setRunning(true);
    dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'running' });

    try {
      const res = await apiFetch('/api/execute/interactive/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, languageId, files: state.files, filename: activeFile?.name || '' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        appendLine('stderr', data.error || 'Could not start interactive session.');
        setRunning(false);
        dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'idle' });
        return;
      }

      sessionIdRef.current = data.sessionId;
      setSessionId(data.sessionId);
      setTimeout(() => inputRef.current?.focus(), 60);

      const es = new EventSource(apiUrl(`/api/execute/interactive/stream/${data.sessionId}`));
      sourceRef.current = es;
      es.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          appendLine(msg.type, msg.data);
          if (msg.type === 'exit') {
            setRunning(false);
            dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'idle' });
            es.close();
          }
        } catch {}
      };
      es.onerror = () => {
        setRunning(false);
        dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'idle' });
        es.close();
      };
    } catch (err) {
      appendLine('stderr', err.message || 'Interactive runner error.');
      setRunning(false);
      dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'idle' });
    }
  }, [code, languageId, state.files, activeFile?.name, dispatch]);

  const handleStop = useCallback(async () => {
    const activeId = sessionIdRef.current || sessionId;
    if (activeId) {
      await apiFetch(`/api/execute/interactive/stop/${activeId}`, { method: 'POST' }).catch(() => {});
    }
    sourceRef.current?.close();
    setRunning(false);
    dispatch({ type: 'SET_EXECUTION_STATUS', payload: 'idle' });
  }, [sessionId, dispatch]);

  useEffect(() => {
    const onAutoStart = () => handleStart();
    const onForceStop = () => handleStop();
    window.addEventListener('fullcode-start-interactive-run', onAutoStart);
    window.addEventListener('fullcode-stop-execution', onForceStop);
    return () => {
      window.removeEventListener('fullcode-start-interactive-run', onAutoStart);
      window.removeEventListener('fullcode-stop-execution', onForceStop);
    };
  }, [handleStart, handleStop]);

  const handleSendInput = async (e) => {
    e.preventDefault();
    if (!sessionId || !running) return;
    const val = stdinLine;
    setStdinLine('');
    appendLine('stdin', `> ${val}\n`);
    await apiFetch(`/api/execute/interactive/input/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: val }),
    });
  };

  return (
    <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px', height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Terminal size={15} color="var(--accent-cyan, #4cd7f6)" />
          <strong style={{ fontSize: '13px', color: 'var(--text-primary)' }}>Live Interactive Stdin Console</strong>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Real-time streaming stdout & live input() / Scanner prompts
          </span>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            onClick={handleStart}
            disabled={running}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 12px', borderRadius: '6px', border: 'none', background: 'var(--accent-green, #4edea3)', color: '#06131c', fontWeight: 700, fontSize: '11.5px', cursor: 'pointer', opacity: running ? 0.6 : 1 }}
          >
            <Play size={12} fill="currentColor" /> {running ? 'Running…' : 'Start Interactive'}
          </button>
          {running && (
            <button
              type="button"
              onClick={handleStop}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '6px', border: '1px solid rgba(248,81,73,0.5)', background: 'rgba(248,81,73,0.16)', color: '#ffb4ab', fontWeight: 600, fontSize: '11.5px', cursor: 'pointer' }}
            >
              <Square size={11} /> Stop
            </button>
          )}
        </div>
      </div>

      <div style={{ flex: 1, minHeight: '110px', padding: '10px', borderRadius: '8px', background: 'var(--bg-primary)', border: '1px solid var(--border-primary)', fontFamily: 'var(--font-mono)', fontSize: '12px', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
        {lines.length === 0 ? (
          <span style={{ color: 'var(--text-muted)' }}>Click &quot;Start Interactive&quot; to stream output live and type stdin responses as prompts appear.</span>
        ) : (
          lines.map((l, i) => (
            <span
              key={i}
              style={{
                color:
                  l.type === 'stderr' ? '#ffb4ab' : l.type === 'stdin' ? '#4cd7f6' : l.type === 'exit' ? '#8c909f' : '#e6edf3',
              }}
            >
              {l.text}
            </span>
          ))
        )}
      </div>

      <form onSubmit={handleSendInput} style={{ display: 'flex', gap: '6px' }}>
        <input
          ref={inputRef}
          type="text"
          value={stdinLine}
          onChange={(e) => setStdinLine(e.target.value)}
          disabled={!running}
          placeholder={running ? 'Type input and press Enter…' : 'Start interactive session to send stdin…'}
          style={{ flex: 1, padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-primary)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontSize: '12px' }}
        />
        <button
          type="submit"
          disabled={!running}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--border-primary)', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '12px', cursor: 'pointer' }}
        >
          <Send size={12} /> Send
        </button>
      </form>
    </div>
  );
}
