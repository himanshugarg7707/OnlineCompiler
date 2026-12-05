import { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Play, Pause, SkipForward, ArrowDownToLine, Square, Plus, Bug } from 'lucide-react';

/**
 * Extract statement-level execution trace for live stepping & variable inspection
 */
function buildExecutableDebugFrames(code = '', langName = '') {
  const lines = String(code).split('\n');
  const frames = [];
  const vars = {};

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed === '{' || trimmed === '}') {
      return;
    }

    // Track variable assignments heuristically or evaluate simple expressions
    const assignMatch = trimmed.match(/^(?:(?:int|long|double|float|String|boolean|var|let|const)\s+)?([A-Za-z_]\w*)\s*=\s*(.+?);?$/);
    if (assignMatch) {
      const [, name, expr] = assignMatch;
      let val = expr;
      try {
        // Safe literal/arithmetic preview
        if (/^[\d\s+\-*/().]+$/.test(expr)) {
          val = Function(`"use strict"; return (${expr});`)();
        }
      } catch {}
      vars[name] = val;
    }

    frames.push({
      line: idx + 1,
      statement: trimmed,
      variables: { ...vars },
      callStack: [`main (${langName || 'Source'}:${idx + 1})`],
    });
  });

  return frames;
}

export default function DebuggerPanel() {
  const { state } = useApp();
  const activeFile = state.files?.find((f) => f.id === state.activeFileId) || state.files?.[0];
  const code = activeFile?.content ?? state.code ?? '';
  const langName = state.detectedLanguage?.name || activeFile?.language?.name || 'Code';

  const [breakpoints, setBreakpoints] = useState([]);
  const [frames, setFrames] = useState([]);
  const [frameIdx, setFrameIdx] = useState(-1);
  const [isRunning, setIsRunning] = useState(false);
  const [watchExprs, setWatchExprs] = useState([]);
  const [watchInput, setWatchInput] = useState('');
  const timerRef = useRef(null);

  useEffect(() => {
    const onBpChange = (e) => {
      if (Array.isArray(e.detail?.lines)) {
        setBreakpoints(e.detail.lines);
      }
    };
    window.addEventListener('fullcode-breakpoints-changed', onBpChange);
    return () => window.removeEventListener('fullcode-breakpoints-changed', onBpChange);
  }, []);

  const highlightLine = (line) => {
    window.dispatchEvent(new CustomEvent('fullcode-debug-paused-line', { detail: { line } }));
  };

  const handleStartOrContinue = () => {
    let activeFrames = frames;
    let startIdx = frameIdx + 1;
    if (frames.length === 0 || frameIdx < 0 || frameIdx >= frames.length - 1) {
      activeFrames = buildExecutableDebugFrames(code, langName);
      setFrames(activeFrames);
      startIdx = 0;
    }
    if (activeFrames.length === 0) return;

    // Run until next breakpoint or end
    setIsRunning(true);
    clearInterval(timerRef.current);

    const nextBpIdx = activeFrames.findIndex((f, i) => i >= startIdx && breakpoints.includes(f.line));
    const targetIdx = nextBpIdx >= 0 ? nextBpIdx : activeFrames.length - 1;
    setFrameIdx(targetIdx);
    highlightLine(activeFrames[targetIdx].line);
    setIsRunning(false);
  };

  const handleStepOver = () => {
    let activeFrames = frames;
    if (activeFrames.length === 0) {
      activeFrames = buildExecutableDebugFrames(code, langName);
      setFrames(activeFrames);
    }
    const next = Math.min(activeFrames.length - 1, frameIdx + 1);
    if (next >= 0 && activeFrames[next]) {
      setFrameIdx(next);
      highlightLine(activeFrames[next].line);
    }
  };

  const handleStop = () => {
    clearInterval(timerRef.current);
    setIsRunning(false);
    setFrameIdx(-1);
    setFrames([]);
    highlightLine(0);
  };

  const currentFrame = frameIdx >= 0 ? frames[frameIdx] : null;
  const currentVars = currentFrame?.variables || {};

  const handleAddWatch = (e) => {
    e.preventDefault();
    const expr = watchInput.trim();
    if (!expr || watchExprs.includes(expr)) return;
    setWatchExprs([...watchExprs, expr]);
    setWatchInput('');
  };

  return (
    <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '12px', color: 'var(--text-primary)' }}>
      {/* Debugger Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Bug size={15} color="#eab308" />
          <strong style={{ fontSize: '13px' }}>Interactive Debugger</strong>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Click line gutter to toggle breakpoints ({breakpoints.length} set)
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={handleStartOrContinue}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(78,222,163,0.45)', background: 'rgba(78,222,163,0.16)', color: '#4edea3', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            {isRunning ? <Pause size={12} /> : <Play size={12} />}
            <span>{frameIdx >= 0 ? 'Continue' : 'Start Debug'}</span>
          </button>
          <button
            type="button"
            onClick={handleStepOver}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border-primary)', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            <SkipForward size={12} /> Step Over
          </button>
          <button
            type="button"
            onClick={handleStepOver}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border-primary)', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            <ArrowDownToLine size={12} /> Step Into
          </button>
          <button
            type="button"
            onClick={handleStop}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(248,81,73,0.4)', background: 'rgba(248,81,73,0.14)', color: '#ffb4ab', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
          >
            <Square size={11} /> Stop
          </button>
        </div>
      </div>

      {/* 3-Column Debugger State: Variables, Watch, Call Stack & Breakpoints */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-primary)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)', marginBottom: '6px' }}>VARIABLES</div>
          {Object.keys(currentVars).length === 0 ? (
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {currentFrame ? 'No local variables assigned yet.' : 'Press Start Debug or Step Over to inspect variables.'}
            </div>
          ) : (
            Object.entries(currentVars).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontFamily: 'var(--font-mono)', padding: '2px 0' }}>
                <span style={{ color: '#adc6ff' }}>{k}</span>
                <span style={{ color: '#4edea3' }}>{String(v)}</span>
              </div>
            ))
          )}
        </div>

        <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-primary)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)', marginBottom: '6px' }}>WATCH EXPRESSIONS</div>
          <form onSubmit={handleAddWatch} style={{ display: 'flex', gap: '4px', marginBottom: '6px' }}>
            <input
              type="text"
              value={watchInput}
              onChange={(e) => setWatchInput(e.target.value)}
              placeholder="Add variable name..."
              style={{ flex: 1, padding: '3px 6px', fontSize: '11px', borderRadius: '4px', border: '1px solid var(--border-primary)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}
            />
            <button type="submit" style={{ padding: '3px 6px', borderRadius: '4px', border: '1px solid var(--border-primary)', background: 'transparent', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <Plus size={11} />
            </button>
          </form>
          {watchExprs.map((expr) => (
            <div key={expr} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontFamily: 'var(--font-mono)', padding: '2px 0' }}>
              <span>{expr}</span>
              <span style={{ color: '#fbbf24' }}>{currentVars[expr] !== undefined ? String(currentVars[expr]) : '<not in scope>'}</span>
            </div>
          ))}
        </div>

        <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-primary)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent-cyan)', marginBottom: '6px' }}>CALL STACK & BREAKPOINTS</div>
          {currentFrame ? (
            <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: '#eab308', marginBottom: '6px' }}>
              Paused at Line {currentFrame.line}: {currentFrame.statement}
            </div>
          ) : (
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px' }}>Not paused</div>
          )}
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            Breakpoints: {breakpoints.length > 0 ? breakpoints.map((b) => `L${b}`).join(', ') : 'None (click gutter)'}
          </div>
        </div>
      </div>
    </div>
  );
}
