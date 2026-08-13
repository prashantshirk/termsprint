/* Carbon Console style: an asymmetric operations room with mission paper, live terminal, and honest telemetry. */

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowUpRight, BookOpen, Check, ChevronRight, CircleHelp, Clock3, Command, Cpu, FileCode2, Gauge, KeyRound, Lightbulb, ListChecks, Play, RotateCcw, ShieldCheck, Terminal, Trophy, UserRound, X } from "lucide-react";
import { MISSIONS, chapterOptions, type Mission } from "@/game/missions";
import { VirtualMachine } from "@/game/vfs";
import { calculateScore, formatSeconds, getScores, saveScore, type ScoreEntry } from "@/game/scoring";

type TranscriptLine = { id: number; command?: string; output?: string; error?: boolean; system?: boolean };
type RunStatus = "ready" | "active" | "success" | "failed";

const demo = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");

function ProgressBar({ value }: { value: number }) {
  return <div className="progress-track" aria-hidden="true"><div className="progress-value" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>;
}

function AppMark() {
  return <div className="brand-mark" aria-hidden="true"><span>&gt;</span><i /></div>;
}

function Docket({ mission, status, hintUsed, onHint }: { mission: Mission; status: RunStatus; hintUsed: boolean; onHint: () => void }) {
  return <section className="docket panel-shadow">
    <div className="docket-tab"><span>FIELD ORDER</span><strong>{mission.id}</strong></div>
    <div className="docket-header"><div><span className="eyebrow">{mission.chapterLabel}</span><h1>{mission.title}</h1></div><div className={`difficulty difficulty-${mission.difficulty.toLowerCase()}`}>{mission.difficulty}</div></div>
    <p className="briefing">{mission.briefing}</p>
    <div className="docket-rule" />
    <div className="docket-footer"><div className="step-list">{mission.steps.map((step, index) => <span key={step}><b>{String(index + 1).padStart(2, "0")}</b>{step}</span>)}</div><button className={`hint-button ${hintUsed ? "used" : ""}`} onClick={onHint} disabled={hintUsed || status !== "active"}><Lightbulb size={14} />{hintUsed ? "HINT DEPLOYED" : "REVEAL HINT"}<span>−15%</span></button></div>
  </section>;
}

function TerminalPanel({ vm, transcript, onCommand, disabled, onReset }: { vm: VirtualMachine; transcript: TranscriptLine[]; onCommand: (command: string) => void; disabled: boolean; onReset: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  useEffect(() => { inputRef.current?.focus(); }, [disabled]);
  const submit = () => { const command = value.trim(); if (!command || disabled) return; onCommand(command); setHistory((previous) => [...previous, command]); setHistoryIndex(-1); setValue(""); };
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") submit();
    if (event.key === "ArrowUp") { event.preventDefault(); const next = historyIndex < 0 ? history.length - 1 : Math.max(0, historyIndex - 1); setHistoryIndex(next); setValue(history[next] || ""); }
    if (event.key === "ArrowDown") { event.preventDefault(); const next = Math.min(history.length, historyIndex + 1); setHistoryIndex(next); setValue(history[next] || ""); }
    if (event.key === "Tab") { event.preventDefault(); setValue(value); }
  };
  return <section className="terminal-wrap panel-shadow">
    <div className="terminal-topline"><div className="terminal-title"><span className="status-dot" />TERM / OPERATOR SHELL</div><div className="terminal-actions"><span>SIMULATED LINUX · NO ROOT ACCESS</span><button onClick={onReset} title="Reset shell"><RotateCcw size={13} /> RESET</button></div></div>
    <div className="terminal-window" onClick={() => inputRef.current?.focus()}>
      <div className="terminal-scroll" aria-live="polite">
        <div className="terminal-welcome"><span className="terminal-green">TermSprint shell 1.0</span><span> — in-memory environment</span><br /><span className="terminal-muted">Type commands from the field order. Every filesystem change is simulated in this browser.</span></div>
        {transcript.map((line) => <div className="transcript-line" key={`transcript-${line.id}`}>{line.system ? <span className="terminal-system">{line.output}</span> : <>{line.command && <div><span className="prompt">operator@termsprint</span><span className="path">:{vm.cwd.replace("/home/operator", "~")}$</span> <span className="typed-command">{line.command}</span></div>}{line.output && <pre className={line.error ? "terminal-error" : "terminal-output"}>{line.output}</pre>}</>}</div>)}
        <div className="input-line"><span className="prompt">operator@termsprint</span><span className="path">:{vm.cwd.replace("/home/operator", "~")}$</span><input ref={inputRef} value={value} onChange={(event) => setValue(event.target.value)} onKeyDown={onKeyDown} disabled={disabled} aria-label="Terminal command input" autoComplete="off" spellCheck={false} placeholder={disabled ? "MISSION LOCKED" : "type a command…"} /></div>
      </div>
    </div>
  </section>;
}

function ScoreRail({ mission, status, remaining, score, entries, streak }: { mission: Mission; status: RunStatus; remaining: number; score: number; entries: ScoreEntry[]; streak: number }) {
  return <aside className="right-rail">
    <div className="rail-block timer-block"><div className="rail-label"><Clock3 size={14} />TIME REMAINING</div><div className={`timer-value ${remaining < 10 && status === "active" ? "critical" : ""}`}>{formatSeconds(remaining)}</div><ProgressBar value={(remaining / mission.timeBudget) * 100} /><div className="timer-sub">BUDGET <b>{formatSeconds(mission.timeBudget)}</b></div></div>
    <div className="rail-block score-block"><div className="rail-label"><Gauge size={14} />LIVE SCORE</div><div className="score-value">{score.toString().padStart(3, "0")}</div><div className="score-note">POINTS AT CLEAR</div></div>
    <div className="rail-block run-block"><div className="rail-label"><Activity size={14} />RUN TELEMETRY</div><div className="telemetry-row"><span>STATUS</span><b className={`status-${status}`}>{status === "active" ? "IN FLIGHT" : status === "success" ? "VERIFIED" : status === "failed" ? "TIMED OUT" : "STANDBY"}</b></div><div className="telemetry-row"><span>STREAK</span><b>{String(streak).padStart(2, "0")}</b></div><div className="telemetry-row"><span>MODE</span><b>SOLO / LOCAL</b></div></div>
    <div className="rail-block leaderboard"><div className="rail-label"><Trophy size={14} />LOCAL LEADERBOARD</div>{entries.length ? entries.slice(0, 5).map((entry, index) => <div className="leader-row" key={`${entry.date}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><b>{entry.name}</b><strong>{entry.score}</strong></div>) : <div className="leader-empty">No clears yet.<br />Your first run sets the board.</div>}</div>
  </aside>;
}

export default function Home() {
  const [chapter, setChapter] = useState("all");
  const [mission, setMission] = useState<Mission>(MISSIONS[demo ? 0 : Math.floor(Math.random() * MISSIONS.length)]);
  const [vm, setVm] = useState(() => new VirtualMachine());
  const [status, setStatus] = useState<RunStatus>(demo ? "active" : "ready");
  const [remaining, setRemaining] = useState(mission.timeBudget);
  const [score, setScore] = useState(0);
  const [hints, setHints] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [entries, setEntries] = useState<ScoreEntry[]>(() => getScores());
  const [name, setName] = useState(() => localStorage.getItem("termsprint-name") || "OPERATOR");
  const [streak, setStreak] = useState(0);
  const [showGuide, setShowGuide] = useState(false);
  const transcriptId = useRef(0);
  const nextTranscriptId = () => { transcriptId.current += 1; return transcriptId.current; };

  const filtered = useMemo(() => chapter === "all" ? MISSIONS : MISSIONS.filter((item) => item.chapter === chapter), [chapter]);
  const chooseMission = (next: Mission) => { setMission(next); setVm(new VirtualMachine()); setStatus("ready"); setRemaining(next.timeBudget); setScore(0); setHints(0); setTranscript([]); };
  const startMission = () => { setVm(new VirtualMachine()); setStatus("active"); setRemaining(mission.timeBudget); setScore(0); setHints(0); setTranscript([{ id: nextTranscriptId(), system: true, output: `MISSION ${mission.id} LOADED — execute the field order.` }]); };
  const resetShell = () => { setVm(new VirtualMachine()); setTranscript([{ id: nextTranscriptId(), system: true, output: "Shell reset. Mission state cleared; timer continues." }]); };
  const finish = (nextStatus: RunStatus) => {
    setStatus(nextStatus);
    if (nextStatus === "success") {
      const result = calculateScore(mission.difficulty, mission.timeBudget, remaining, hints);
      setScore(result.score);
      const nextEntries = saveScore({ name: name.trim().toUpperCase().slice(0, 12) || "OPERATOR", score: result.score, mission: mission.id, time: formatSeconds(mission.timeBudget - remaining), date: new Date().toISOString() });
      setEntries(nextEntries);
      setStreak((previous) => previous + 1);
      setTranscript((previous) => [...previous, { id: nextTranscriptId(), system: true, output: `MISSION VERIFIED — ${result.score} points banked.`, }]);
    } else {
      setStreak(0);
      setTranscript((previous) => [...previous, { id: nextTranscriptId(), system: true, output: "TIMEOUT — the field order was not completed inside the window." }]);
    }
  };
  const runCommand = (command: string) => {
    if (status !== "active") return;
    const result = vm.execute(command);
    setVm(vm);
    setTranscript((previous) => [...previous, { id: nextTranscriptId(), command, output: result.output, error: result.error }]);
    if (mission.validator(vm)) finish("success");
  };
  useEffect(() => {
    if (status !== "active") return;
    const interval = window.setInterval(() => setRemaining((previous: number) => { const next = Math.max(0, previous - 1); if (next === 0) finish("failed"); return next; }), 1000);
    return () => window.clearInterval(interval);
  }, [status, mission.id]);
  useEffect(() => { localStorage.setItem("termsprint-name", name); }, [name]);
  useEffect(() => { if (demo && status === "active" && transcript.length === 0) startMission(); }, []);

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><AppMark /><div><strong>TERMSPRINT</strong><span>LINUX MISSION ARENA</span></div></div><div className="topbar-center"><span className="topbar-live"><i />LOCAL SESSION</span><span className="topbar-divider" /> <span>JOURNAL-BASED TRAINING / BUILD 01</span></div><div className="topbar-actions"><button className="icon-button" onClick={() => setShowGuide(true)} title="How it works"><CircleHelp size={17} /></button><label className="operator-input"><UserRound size={14} /><input value={name} onChange={(event) => setName(event.target.value)} aria-label="Operator name" /></label></div></header>
    <div className="workspace">
      <aside className="left-rail"><div className="rail-kicker"><Command size={15} />RUNBOOK</div><div className="chapter-nav">{chapterOptions.map((option: { id: string; label: string; count: number }) => <button key={option.id} className={chapter === option.id ? "chapter-active" : ""} onClick={() => { setChapter(option.id); const next = option.id === "all" ? MISSIONS[Math.floor(Math.random() * MISSIONS.length)] : MISSIONS.find((item: Mission) => item.chapter === option.id) || MISSIONS[0]; chooseMission(next); }}><span>{option.label}</span><b>{String(option.count).padStart(2, "0")}</b></button>)}</div><div className="left-spacer" /><div className="journal-note"><BookOpen size={15} /><div><b>SOURCE JOURNAL</b><span>Linux Administration<br />Practicals 01–04</span></div></div><div className="safe-note"><ShieldCheck size={14} /><span>Frontend simulation<br />No root access</span></div></aside>
      <main className="main-column"><div className="mission-toolbar"><div><span className="eyebrow">{status === "active" ? "LIVE MISSION" : status === "success" ? "MISSION REPORT" : status === "failed" ? "RUN ABORTED" : "NEXT MISSION"}</span><span className="toolbar-note">{filtered.length} OPS IN THIS CHANNEL</span></div><div className="mission-picker">{filtered.map((item: Mission) => <button key={item.id} className={mission.id === item.id ? "picker-active" : ""} onClick={() => chooseMission(item)}><span>{item.id}</span><i /></button>)}</div></div><Docket mission={mission} status={status} hintUsed={hints > 0} onHint={() => { if (status === "active" && hints === 0) { setHints(1); setTranscript((previous: TranscriptLine[]) => [...previous, { id: nextTranscriptId(), system: true, output: `HINT / ${mission.hint}` }]); } }} />{status === "ready" && <div className="launch-strip"><div><span className="launch-label"><FileCode2 size={15} />SIMULATION READY</span><p>Everything happens inside this browser. Nothing touches your real Linux machine.</p></div><button className="primary-button" onClick={startMission}><Play size={15} fill="currentColor" />RUN MISSION <ArrowUpRight size={15} /></button></div>}{status !== "ready" && <TerminalPanel vm={vm} transcript={transcript} onCommand={runCommand} disabled={status !== "active"} onReset={resetShell} />}{(status === "success" || status === "failed") && <div className={`result-strip ${status}`}><div className="result-icon">{status === "success" ? <Check size={18} /> : <X size={18} />}</div><div><span>{status === "success" ? "FIELD ORDER VERIFIED" : "WINDOW CLOSED"}</span><p>{status === "success" ? `You cleared ${mission.id} in ${formatSeconds(mission.timeBudget - remaining)}. Score is now on the local board.` : "Reset the shell and launch the mission again when you are ready."}</p></div><button className="secondary-button" onClick={status === "success" ? () => chooseMission(filtered[Math.floor(Math.random() * filtered.length)]) : startMission}>{status === "success" ? "NEXT MISSION" : "RETRY RUN"}<ChevronRight size={15} /></button></div>}</main>
      <ScoreRail mission={mission} status={status} remaining={remaining} score={score} entries={entries} streak={streak} />
    </div>
    <footer className="footer-bar"><span><Cpu size={13} /> VM STATUS <b>READY</b></span><span className="footer-center">COMMANDS ARE SIMULATED · LEARN THE PATTERN, THEN REPEAT IT ON LINUX</span><span>© 2026 TERM<span className="footer-amber">SPRINT</span></span></footer>
    {showGuide && <div className="modal-backdrop" onClick={() => setShowGuide(false)}><div className="guide-modal" onClick={(event) => event.stopPropagation()}><button className="modal-close" onClick={() => setShowGuide(false)}><X size={17} /></button><span className="eyebrow">FIELD MANUAL / 00</span><h2>How TermSprint works</h2><p>Each mission is pulled from your Linux Administration practical journal. Type the commands into the simulated shell, complete the hidden state check, and bank more points by finishing with time left.</p><div className="guide-grid"><div><ListChecks size={17} /><b>1 / Read the docket</b><span>Mission conditions are explicit. The validator checks the final filesystem state.</span></div><div><Terminal size={17} /><b>2 / Execute commands</b><span>Use familiar commands. The shell supports history, pipes, grep, redirection, links, and permissions.</span></div><div><Clock3 size={17} /><b>3 / Beat the clock</b><span>Remaining time drives the score. Hints help, but each hint costs 15%.</span></div><div><KeyRound size={17} /><b>4 / Practice safely</b><span>This is a frontend simulation. It cannot access sudo, passwords, or your real computer.</span></div></div><button className="primary-button modal-button" onClick={() => setShowGuide(false)}>BACK TO RUNBOOK <ChevronRight size={15} /></button></div></div>}
  </div>;
}
