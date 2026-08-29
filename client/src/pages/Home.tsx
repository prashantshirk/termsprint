import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ChevronRight, Lightbulb, LogOut, RotateCcw, Terminal, Trophy, UserRound, X } from "lucide-react";
import { CHAPTERS, LESSONS, chapterOf, lessonsInChapter, nextLesson } from "@/game/content";
import type { Lesson } from "@/game/lesson";
import { Grader, blankResults, isComplete, type CheckResult } from "@/game/grade";
import { loadCompleted, saveCompleted } from "@/game/progress";
import { formatSeconds, scoreLesson } from "@/game/scoring";
import { useVm, vmLikelySupported } from "@/hooks/useVm";
import { VmTerminal } from "@/components/VmTerminal";
import { api } from "@/lib/api";

type User = { id: number; username: string; name?: string };
type PlayerStats = { totalScore: number; completedMissions: number; bestScore: number };
type LeaderboardEntry = { userId: string; name: string; totalScore: number };
type LessonStatus = "preparing" | "active" | "solved" | "expired";

function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUser = async () => {
    try {
      setUser(await api.get("/api/auth/me"));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchUser();
  }, []);

  const logout = async () => {
    await api.post("/api/auth/logout");
    setUser(null);
  };

  return { user, loading, isAuthenticated: !!user, logout, fetchUser };
}

function Wordmark() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <Terminal size={16} strokeWidth={2.5} />
      </span>
      <strong className="wordmark">
        TERM<i>SPRINT</i>
      </strong>
    </div>
  );
}

/* Shown only while /api/auth/me is in flight, so the login wall does not flash
   up for a fraction of a second in front of someone who is already signed in. */
function BootGate() {
  return (
    <div className="login-screen">
      <div className="login-card">
        <Wordmark />
        <p className="login-eyebrow">CHECKING YOUR SESSION</p>
      </div>
    </div>
  );
}

/* The wall in front of the game. A page rather than a dialog: a dialog needs
   something behind it, and there is nothing behind it until you are signed in. */
function LoginScreen({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      await api.post(mode === "login" ? "/api/auth/login" : "/api/auth/register", { username, password });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to authenticate");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <Wordmark />
        <p className="login-eyebrow">{mode === "login" ? "SIGN IN TO CONTINUE" : "CREATE YOUR ACCOUNT"}</p>
        <h1>{mode === "login" ? "Welcome back." : "Learn Linux on real Linux."}</h1>
        <p>A real Linux machine runs in your browser and grades what you actually do to it. Sign in first — your points, streak and place on the leaderboard are tied to your account.</p>
        <label>
          USERNAME
          <input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={32} autoComplete="username" required />
        </label>
        <label>
          PASSWORD
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} required />
        </label>
        {error && <div className="form-error">{error}</div>}
        <button className="button-primary" disabled={pending}>
          {pending ? "PLEASE WAIT" : mode === "login" ? "LOG IN" : "CREATE ACCOUNT"} <ArrowRight size={16} />
        </button>
        <button className="auth-switch" type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
          {mode === "login" ? "New here? Create an account" : "Already have an account? Log in"}
        </button>
      </form>
    </div>
  );
}

/* The board used to live in the right rail, where it competed with the checklist
   for the space beside the terminal. It is reference material, not something you
   watch while typing, so it moved behind a header button. */
function LeaderboardDialog({ rows, mine, onClose }: { rows: LeaderboardEntry[]; mine: PlayerStats | null; onClose: () => void }) {
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="board-card" onClick={(event) => event.stopPropagation()}>
        <div className="leader-heading">
          <span className="section-label">
            <Trophy size={14} /> LEADERBOARD
          </span>
          <span>POINTS</span>
        </div>
        <div className="leaderboard">
          {rows.length ? (
            rows.map((entry, index) => (
              <div className="leader-row" key={entry.userId}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <b>{entry.name || "Operator"}</b>
                <strong>{entry.totalScore}</strong>
              </div>
            ))
          ) : (
            <p>Be the first player on the board.</p>
          )}
        </div>
        {mine && (
          <div className="stat-grid">
            <div>
              <span>YOUR TOTAL</span>
              <b>{mine.totalScore}</b>
            </div>
            <div>
              <span>LESSONS DONE</span>
              <b>{mine.completedMissions}</b>
            </div>
          </div>
        )}
        <button className="button-primary" onClick={onClose}>
          CLOSE
        </button>
      </div>
    </div>
  );
}

/* The gate. Nothing below it mounts until there is a session, which also means an
   anonymous visitor never starts the multi-megabyte VM download. */
export default function Home() {
  const { user, loading, logout, fetchUser } = useAuth();
  if (loading) return <BootGate />;
  if (!user) return <LoginScreen onDone={fetchUser} />;
  return <Game user={user} logout={logout} />;
}

function Game({ user, logout }: { user: User; logout: () => Promise<void> }) {
  const { vm, phase, progress, error, retry } = useVm();

  const [lesson, setLesson] = useState<Lesson>(LESSONS[0]);
  const [status, setStatus] = useState<LessonStatus>("preparing");
  const [results, setResults] = useState<CheckResult[]>(() => blankResults(LESSONS[0]));
  const [hints, setHints] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(LESSONS[0].timeBudget);
  const [score, setScore] = useState(0);
  const [completed, setCompleted] = useState<string[]>(() => loadCompleted());
  const [chapter, setChapter] = useState(CHAPTERS[0].id);
  const [showBoard, setShowBoard] = useState(false);
  const [checking, setChecking] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myStats, setMyStats] = useState<PlayerStats | null>(null);

  const support = useMemo(() => vmLikelySupported(), []);
  const visible = useMemo(() => lessonsInChapter(chapter), [chapter]);

  /* Everything the grader callback needs, held in refs: the Grader is built once
     per VM and would otherwise close over the first render's state forever. */
  const onResults = useRef<(results: CheckResult[], lessonId: string) => void>(() => {});
  const lessonRef = useRef(lesson);
  const statusRef = useRef(status);
  const hintsRef = useRef(hints);
  const remainingRef = useRef(remaining);
  lessonRef.current = lesson;
  statusRef.current = status;
  hintsRef.current = hints;
  remainingRef.current = remaining;

  const graderRef = useRef<Grader | null>(null);

  const fetchLeaderboard = async () => {
    try {
      setLeaderboard(await api.get("/api/leaderboard"));
    } catch {
      /* The board is decoration; a lesson still works without it. */
    }
  };

  const fetchMyStats = async () => {
    try {
      setMyStats(await api.get("/api/leaderboard/me"));
    } catch {
      setMyStats(null);
    }
  };

  useEffect(() => {
    void fetchLeaderboard();
    void fetchMyStats();
  }, []);

  const solve = async () => {
    setStatus("solved");
    const result = scoreLesson(lessonRef.current.difficulty, lessonRef.current.timeBudget, remainingRef.current ?? 0, hintsRef.current);
    setScore(result.score);
    setCompleted((current) => {
      const next = [...new Set([...current, lessonRef.current.id])];
      saveCompleted(next);
      return next;
    });
    try {
      await api.post("/api/leaderboard/record", {
        missionId: lessonRef.current.id,
        score: result.score,
        durationSeconds: (lessonRef.current.timeBudget ?? 0) - (remainingRef.current ?? 0),
      });
      void fetchLeaderboard();
      void fetchMyStats();
    } catch {
      /* Recording is best-effort; the lesson is still finished. */
    }
  };

  onResults.current = (incoming, lessonId) => {
    if (lessonId !== lessonRef.current.id) return;
    setResults(incoming);
    if (isComplete(incoming) && statusRef.current === "active") void solve();
  };

  /* One grader per VM, built once. */
  useEffect(() => {
    if (!vm) return;
    const grader = new Grader(vm, (incoming, lessonId) => onResults.current(incoming, lessonId));
    graderRef.current = grader;
    const detach = grader.attach();
    return () => {
      detach();
      graderRef.current = null;
    };
  }, [vm]);

  /* Clean slate, then the lesson's own setup, then hand the lesson to the grader.
     `reset()` restores the post-boot snapshot — no network, about a fifth of a
     second — so this runs on every lesson change without a second thought. */
  useEffect(() => {
    if (!vm) return;
    let live = true;
    setStatus("preparing");
    setResults(blankResults(lesson));
    setScore(0);
    setHints(0);
    setRemaining(lesson.timeBudget);
    (async () => {
      await vm.reset();
      if (!live) return;
      if (lesson.setup) await vm.setup(lesson.setup);
      if (!live) return;
      graderRef.current?.begin(lesson);
      setStatus("active");
    })().catch(() => {
      if (live) setStatus("active");
    });
    return () => {
      live = false;
    };
  }, [vm, lesson]);

  /* Only timed lessons run a clock. The beginner chapters are untimed on purpose. */
  useEffect(() => {
    if (status !== "active" || lesson.timeBudget === null) return;
    const timer = window.setInterval(() => {
      setRemaining((current) => {
        if (current === null) return current;
        const next = Math.max(0, current - 1);
        if (next === 0) setStatus("expired");
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, lesson.id, lesson.timeBudget]);

  const checkNow = async () => {
    setChecking(true);
    try {
      await graderRef.current?.checkNow();
    } finally {
      setChecking(false);
    }
  };

  const revealHint = () => {
    if (hints >= lesson.hints.length) return;
    setHints(hints + 1);
  };

  const passed = results.filter((result) => result.passed).length;
  const upcoming = nextLesson(lesson.id);

  return (
    <div className="minimal-app">
      <header className="minimal-header">
        <div className="brand-block">
          <Wordmark />
          <span>Learn Linux on real Linux, in your browser</span>
        </div>
        <nav>
          <span className="section-label">
            {completed.length}/{LESSONS.length} DONE
          </span>
          <button
            className="nav-link"
            onClick={() => {
              setShowBoard(true);
              void fetchLeaderboard();
              void fetchMyStats();
            }}
          >
            <Trophy size={14} /> Leaderboard
          </button>
          <div className="account">
            <UserRound size={15} />
            <span>{user.username || "Operator"}</span>
            <button aria-label="Log out" onClick={() => void logout()}>
              <LogOut size={15} />
            </button>
          </div>
        </nav>
      </header>
      <main className="game-layout">
        <nav className="chapter-strip" aria-label="Chapters">
          {CHAPTERS.map((entry) => (
            <button key={entry.id} className={chapter === entry.id ? "active" : ""} onClick={() => setChapter(entry.id)}>
              {entry.number} {entry.label}
              <b>{lessonsInChapter(entry.id).filter((item) => completed.includes(item.id)).length}/{lessonsInChapter(entry.id).length}</b>
            </button>
          ))}
        </nav>
        <div className="game-grid">
        {/* Two boxes, one beside the other once there is room: the problem
            statement on the left, the machine you solve it on to the right. */}
        <section className="brief-column">
          <div className="mission-tabs">
            {visible.map((item, index) => (
              <button key={item.id} className={item.id === lesson.id ? "active" : ""} onClick={() => setLesson(item)}>
                {completed.includes(item.id) ? <Check size={12} /> : String(index + 1).padStart(2, "0")}
              </button>
            ))}
          </div>
          <article className="brief-card">
            <div className="brief-top">
              <span>
                {chapterOf(lesson).number} {chapterOf(lesson).label}
              </span>
              <i>{lesson.difficulty}</i>
            </div>
            <h1>{lesson.title}</h1>
            <p className="concept">{lesson.concept}</p>
            {lesson.newCommands.length > 0 && (
              <dl className="command-gloss">
                {lesson.newCommands.map((command) => (
                  <div key={command.name}>
                    <dt>{command.name}</dt>
                    <dd>{command.gloss}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="task">
              <b>Your turn.</b> {lesson.task}
            </p>
            {lesson.hints.slice(0, hints).map((hint, index) => (
              <p className="hint-text" key={hint}>
                <Lightbulb size={13} /> Hint {index + 1}: {hint}
              </p>
            ))}
            <button className="hint-link" disabled={hints >= lesson.hints.length || status === "solved"} onClick={revealHint}>
              <Lightbulb size={14} />
              {hints >= lesson.hints.length ? "No hints left" : `Reveal hint ${hints + 1} of ${lesson.hints.length} (−15%)`}
            </button>
          </article>
        </section>
        <section className="work-column">
          {!support.ok ? (
            <div className="vm-state">
              <b>The terminal cannot run on this device</b>
              <p>{support.reason} You can still read the lesson and its hints — the last hint is a worked answer.</p>
            </div>
          ) : phase === "failed" ? (
            <div className="vm-state">
              <b>The Linux machine failed to start</b>
              <p>{error}</p>
              <button className="button-primary" onClick={retry}>
                <RotateCcw size={15} /> TRY AGAIN
              </button>
            </div>
          ) : !vm ? (
            <div className="vm-state">
              <b>Starting a real Linux machine…</b>
              <p>
                {phase === "loading"
                  ? `Downloading ${progress?.file ?? "the system image"}${progress?.total ? ` — ${Math.round(((progress.loaded ?? 0) / progress.total) * 100)}%` : ""}`
                  : phase === "booting"
                    ? "Booting the kernel."
                    : phase === "starting-agent"
                      ? "Bringing up the shell."
                      : "Taking a snapshot so lessons reset instantly."}
              </p>
            </div>
          ) : (
            <>
              <VmTerminal vm={vm} onReset={() => setLesson({ ...lesson })} />
              <div className="check-row">
                <button className="button-primary" disabled={checking || status === "preparing"} onClick={() => void checkNow()}>
                  {checking ? "CHECKING…" : "CHECK MY WORK"}
                </button>
                <span>
                  {status === "preparing" ? "Preparing the machine…" : `${passed} of ${results.length} checks passing`}
                </span>
              </div>
            </>
          )}
          {status === "solved" && (
            <div className="outcome success">
              <span>
                <Check size={18} />
              </span>
              <div>
                <b>Solved — {score} points</b>
                <p>{lesson.debrief}</p>
              </div>
              {upcoming && (
                <button onClick={() => { setChapter(upcoming.chapter); setLesson(upcoming); }}>
                  NEXT <ChevronRight size={15} />
                </button>
              )}
            </div>
          )}
        <aside className="score-panel">
          <div className="checklist">
            <span className="section-label">WHAT COUNTS AS DONE</span>
            {results.map((result) => (
              <div className={result.passed ? "check done" : "check"} key={result.label}>
                <i>{result.passed ? <Check size={13} /> : <X size={13} />}</i>
                <span>{result.label}</span>
              </div>
            ))}
          </div>
          {lesson.timeBudget !== null && remaining !== null && (
            <div className="timer">
              <span className="section-label">TIME LEFT</span>
              <strong>{formatSeconds(remaining)}</strong>
              <div>
                <i style={{ width: `${(remaining / lesson.timeBudget) * 100}%` }} />
              </div>
            </div>
          )}
          <div className="stat-grid">
            <div>
              <span>RUN SCORE</span>
              <b>{score}</b>
            </div>
            <div>
              <span>YOUR TOTAL</span>
              <b>{myStats?.totalScore ?? 0}</b>
            </div>
          </div>
        </aside>
        </section>
        </div>
      </main>
      {showBoard && <LeaderboardDialog rows={leaderboard} mine={myStats} onClose={() => setShowBoard(false)} />}
    </div>
  );
}
