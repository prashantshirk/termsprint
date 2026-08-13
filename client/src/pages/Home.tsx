import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ChevronRight, Clock3, Lightbulb, LogOut, Play, RotateCcw, Trophy, UserRound, X } from "lucide-react";
import { useLocalAuth } from "@/hooks/useLocalAuth";
import { trpc } from "@/lib/trpc";
import { MISSIONS, chapterOptions, type Mission } from "@/game/missions";
import { VirtualMachine } from "@/game/vfs";
import { calculateScore, formatSeconds } from "@/game/scoring";

type TranscriptLine = { id: number; command?: string; output?: string; error?: boolean; system?: boolean };
type RunStatus = "ready" | "active" | "success" | "failed";

function LoginScreen() {
  const utils = trpc.useUtils();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const login = trpc.auth.login.useMutation({ onSuccess: () => void utils.auth.me.invalidate(), onError: (issue) => setError(issue.message) });
  const register = trpc.auth.register.useMutation({ onSuccess: () => void utils.auth.me.invalidate(), onError: (issue) => setError(issue.message) });
  const submit = (event: React.FormEvent) => { event.preventDefault(); setError(""); if (mode === "register" && password !== confirmPassword) { setError("Passwords do not match"); return; } if (mode === "login") login.mutate({ username, password }); else register.mutate({ username, password, confirmPassword }); };
  const pending = login.isPending || register.isPending;
  return <main className="login-screen"><form className="login-card" onSubmit={submit}><div className="wordmark">TERMSPRINT</div><p className="login-eyebrow">LINUX TRAINING ARENA</p><h1>{mode === "login" ? "Welcome back." : "Create your account."}</h1><p>{mode === "login" ? "Log in to continue your mission record and leaderboard position." : "Pick a username and password to start saving your points."}</p><label>USERNAME<input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={32} autoComplete="username" required /></label><label>PASSWORD<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} required /></label>{mode === "register" && <label>CONFIRM PASSWORD<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} maxLength={72} autoComplete="new-password" required /></label>}{error && <div className="form-error">{error}</div>}<button className="button-primary" disabled={pending}>{pending ? "PLEASE WAIT" : mode === "login" ? "LOG IN" : "CREATE ACCOUNT"} <ArrowRight size={16} /></button><button className="auth-switch" type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "New here? Create an account" : "Already have an account? Log in"}</button><small>Only your username and password are needed.</small></form></main>;
}

function TerminalPanel({ vm, transcript, onCommand, disabled, onReset }: { vm: VirtualMachine; transcript: TranscriptLine[]; onCommand: (command: string) => void; disabled: boolean; onReset: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  useEffect(() => { inputRef.current?.focus(); }, [disabled]);
  const submit = () => { const command = value.trim(); if (!command || disabled) return; onCommand(command); setHistory((items) => [...items, command]); setHistoryIndex(-1); setValue(""); };
  return <section className="terminal-card" onClick={() => inputRef.current?.focus()}><div className="terminal-bar"><span>TERMINAL</span><button onClick={(event) => { event.stopPropagation(); onReset(); }}><RotateCcw size={14} /> RESET</button></div><div className="terminal-scroll">{transcript.map((line) => <div className="transcript-line" key={`transcript-${line.id}`}>{line.system ? <span className="terminal-system">{line.output}</span> : <>{line.command && <div><b>operator</b><span className="terminal-path">:{vm.cwd.replace("/home/operator", "~")}$</span> {line.command}</div>}{line.output && <pre className={line.error ? "terminal-error" : "terminal-output"}>{line.output}</pre>}</>}</div>)}<div className="input-line"><b>operator</b><span className="terminal-path">:{vm.cwd.replace("/home/operator", "~")}$</span><input ref={inputRef} value={value} onChange={(event) => setValue(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") submit(); if (event.key === "ArrowUp") { event.preventDefault(); const next = historyIndex < 0 ? history.length - 1 : Math.max(0, historyIndex - 1); setHistoryIndex(next); setValue(history[next] || ""); } if (event.key === "ArrowDown") { event.preventDefault(); const next = Math.min(history.length, historyIndex + 1); setHistoryIndex(next); setValue(history[next] || ""); } }} disabled={disabled} placeholder={disabled ? "MISSION CLOSED" : "enter command"} autoComplete="off" spellCheck={false} /></div></div></section>;
}

export default function Home() {
  const { user, loading, isAuthenticated, logout } = useLocalAuth();
  const leaderboard = trpc.leaderboard.list.useQuery({ limit: 10 });
  const mine = trpc.leaderboard.mine.useQuery(undefined, { enabled: isAuthenticated, retry: false });
  const utils = trpc.useUtils();
  const record = trpc.leaderboard.record.useMutation({ onSuccess: () => { void utils.leaderboard.list.invalidate(); void utils.leaderboard.mine.invalidate(); } });
  const [chapter, setChapter] = useState("all");
  const [mission, setMission] = useState<Mission>(MISSIONS[0]);
  const [vm, setVm] = useState(() => new VirtualMachine());
  const [status, setStatus] = useState<RunStatus>("ready");
  const [remaining, setRemaining] = useState(mission.timeBudget);
  const [score, setScore] = useState(0);
  const [hints, setHints] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [showGuide, setShowGuide] = useState(false);
  const transcriptId = useRef(0);
  const nextTranscriptId = () => ++transcriptId.current;
  const filtered = useMemo(() => chapter === "all" ? MISSIONS : MISSIONS.filter((item) => item.chapter === chapter), [chapter]);
  const chooseMission = (next: Mission) => { setMission(next); setVm(new VirtualMachine()); setStatus("ready"); setRemaining(next.timeBudget); setScore(0); setHints(0); setTranscript([]); };
  const startMission = () => { setVm(new VirtualMachine()); setStatus("active"); setRemaining(mission.timeBudget); setScore(0); setHints(0); setTranscript([{ id: nextTranscriptId(), system: true, output: `MISSION ${mission.id} READY` }]); };
  const resetShell = () => { setVm(new VirtualMachine()); setTranscript([{ id: nextTranscriptId(), system: true, output: "Shell reset." }]); };
  const finish = (outcome: RunStatus) => { setStatus(outcome); if (outcome === "success") { const result = calculateScore(mission.difficulty, mission.timeBudget, remaining, hints); setScore(result.score); setTranscript((items) => [...items, { id: nextTranscriptId(), system: true, output: `VERIFIED — ${result.score} POINTS` }]); record.mutate({ missionId: mission.id, score: result.score, durationSeconds: mission.timeBudget - remaining }); } else setTranscript((items) => [...items, { id: nextTranscriptId(), system: true, output: "TIME WINDOW CLOSED" }]); };
  const runCommand = (command: string) => { if (status !== "active") return; const result = vm.execute(command); setVm(vm); setTranscript((items) => [...items, { id: nextTranscriptId(), command, output: result.output, error: result.error }]); if (mission.validator(vm)) finish("success"); };
  useEffect(() => { if (status !== "active") return; const timer = window.setInterval(() => setRemaining((current) => { const next = Math.max(0, current - 1); if (next === 0) finish("failed"); return next; }), 1000); return () => window.clearInterval(timer); }, [status, mission.id]);
  if (loading) return <main className="loading-screen">Loading TermSprint…</main>;
  if (!isAuthenticated) return <LoginScreen />;
  return <div className="minimal-app"><header className="minimal-header"><div><strong>TERMSPRINT</strong><span>Linux task sprints</span></div><nav><button onClick={() => setShowGuide(true)}>How it works</button><div className="account"><UserRound size={15} /><span>{user?.name || "Operator"}</span><button aria-label="Log out" onClick={() => void logout()}><LogOut size={15} /></button></div></nav></header><main className="game-layout"><aside className="mission-nav"><span className="section-label">MISSIONS</span>{chapterOptions.map((option) => <button key={option.id} className={chapter === option.id ? "active" : ""} onClick={() => { setChapter(option.id); chooseMission(option.id === "all" ? MISSIONS[0] : MISSIONS.find((item) => item.chapter === option.id) || MISSIONS[0]); }}>{option.label}<b>{option.count}</b></button>)}</aside><section className="mission-main"><div className="mission-tabs">{filtered.map((item) => <button key={item.id} className={item.id === mission.id ? "active" : ""} onClick={() => chooseMission(item)}>{item.id}</button>)}</div><article className="brief-card"><div className="brief-top"><span>{mission.chapterLabel}</span><i>{mission.difficulty}</i></div><h1>{mission.title}</h1><p>{mission.briefing}</p><ol>{mission.steps.map((step) => <li key={step}>{step}</li>)}</ol><button className="hint-link" disabled={hints > 0 || status !== "active"} onClick={() => { setHints(1); setTranscript((items) => [...items, { id: nextTranscriptId(), system: true, output: `HINT — ${mission.hint}` }]); }}><Lightbulb size={14} />{hints ? "Hint used" : "Reveal hint (−15%)"}</button></article>{status === "ready" ? <button className="button-primary launch" onClick={startMission}><Play size={15} fill="currentColor" /> START MISSION</button> : <TerminalPanel vm={vm} transcript={transcript} onCommand={runCommand} disabled={status !== "active"} onReset={resetShell} />}{(status === "success" || status === "failed") && <div className={`outcome ${status}`}><span>{status === "success" ? <Check size={18} /> : <X size={18} />}</span><div><b>{status === "success" ? "Mission complete" : "Time expired"}</b><p>{status === "success" ? `${score} points added to your account.` : "Try again with a sharper command sequence."}</p></div><button onClick={() => chooseMission(filtered[(filtered.findIndex((item) => item.id === mission.id) + 1) % filtered.length])}>NEXT <ChevronRight size={15} /></button></div>}</section><aside className="score-panel"><div className="timer"><span className="section-label">TIME LEFT</span><strong>{formatSeconds(remaining)}</strong><div><i style={{ width: `${(remaining / mission.timeBudget) * 100}%` }} /></div></div><div className="stat-grid"><div><span>RUN SCORE</span><b>{score}</b></div><div><span>YOUR TOTAL</span><b>{mine.data?.totalScore ?? 0}</b></div></div><div className="leaderboard"><div className="leader-heading"><span className="section-label"><Trophy size={14} /> LEADERBOARD</span><span>POINTS</span></div>{leaderboard.data?.length ? leaderboard.data.map((entry, index) => <div className="leader-row" key={entry.userId}><span>{String(index + 1).padStart(2, "0")}</span><b>{entry.name || "Operator"}</b><strong>{entry.totalScore}</strong></div>) : <p>Be the first player on the board.</p>}</div></aside></main>{showGuide && <div className="dialog-backdrop" onClick={() => setShowGuide(false)}><div className="guide-dialog" onClick={(event) => event.stopPropagation()}><button onClick={() => setShowGuide(false)}><X size={17} /></button><span className="section-label">HOW TO PLAY</span><h2>Read. Execute. Clear.</h2><p>Choose a mission, complete its requested state in the browser terminal, and bank more points by finishing with time left.</p></div></div>}</div>;
}
