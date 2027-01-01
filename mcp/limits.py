#!/usr/bin/env python3
"""Plan limits of the AI clients installed on this computer, as JSON.

Each client is asked through its own usage command, with the sign-in it already
has. This script reads no token and sends no prompt to a model. Grok and Vibe are left closed when
they are signed out, because they would open a sign-in page. A client that is missing or signed out says so; a number is never guessed.

  python3 limits.py [--fresh] [--only grok,mistral]
"""
import concurrent.futures, datetime as dt, fcntl, hashlib, json, os, pty, queue, re, select, shutil
import signal, struct, subprocess, sys, termios, threading, time

HOME = os.path.expanduser("~")
CACHE = os.path.join(os.environ.get("XDG_CACHE_HOME") or HOME + "/.cache", "pelote")
EMPTY = CACHE + "/empty"
# Never a program of the folder where this starts, nor of its "node_modules/.bin": it may be the project of a stranger.
PATH = os.pathsep.join([p for p in os.environ.get("PATH", "").split(os.pathsep) if p.startswith("/") and not os.path.normpath(p).endswith("/node_modules/.bin")]
                       + [HOME + "/.local/bin", HOME + "/.grok/bin", "/opt/homebrew/bin", "/usr/local/bin"])
KEEP = 600
LAST = 6 * 3600  # how long the last good measure still stands in when a client does not answer
MONTHS = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}


class SignIn(Exception):
    pass


class Late(Exception):  # no answer in time, which says nothing about the account
    pass


def when(month, day, year=None, hour=0, minute=0, half=None, zone=None):
    try: tz = __import__("zoneinfo").ZoneInfo(zone) if zone else None
    except (ImportError, KeyError, ValueError): tz = None  # then the zone of this computer
    hour, now = int(hour), dt.datetime.now(tz)
    if half: hour = hour % 12 + (12 if half == "pm" else 0)
    d = dt.datetime(int(year or now.year), MONTHS[month[:3].lower()], int(day), hour, int(minute or 0), tzinfo=tz)
    if not year and d < now - dt.timedelta(days=1): d = d.replace(year=d.year + 1)
    return iso(d.timestamp())


def iso(seconds):
    return dt.datetime.fromtimestamp(seconds, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if seconds else None


def limit(name, used, resets=None):
    if not 0 <= used <= 100: raise ValueError("Not a percentage.")
    # Down, so that 99.5% never looks used up. The rest of a computed share is not a digit.
    return {"name": name, "used": int(used + 1e-6), "resets": resets}


def run(argv, timeout=30):
    p = subprocess.Popen(argv, cwd=EMPTY, env=dict(os.environ, PATH=PATH), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL, text=True, start_new_session=True)
    try: return p.communicate(timeout=timeout)[0]
    except subprocess.TimeoutExpired: raise Late()
    finally:
        try: os.killpg(p.pid, signal.SIGKILL)
        except OSError: pass


def programs():
    """Every program that runs: its number, then its parent and its start time."""
    rows = {}
    if os.path.exists("/proc/self/stat"):  # Linux, where the start time of "ps" can move by a second
        for p in filter(str.isdigit, os.listdir("/proc")):
            try: part = open("/proc/" + p + "/stat", errors="replace").read().rpartition(")")[2].split()
            except OSError: continue
            if len(part) > 19: rows[int(p)] = int(part[1]), part[19]
        return rows
    try: text = subprocess.run(["ps", "-A", "-o", "pid=,ppid=,lstart="], env=dict(os.environ, PATH=PATH, LC_ALL="C"), stdin=subprocess.DEVNULL,
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, timeout=5).stdout
    except (OSError, subprocess.SubprocessError): return rows
    for line in text.splitlines():
        part = line.split(None, 2)
        if len(part) == 3 and part[0].isdigit() and part[1].isdigit(): rows[int(part[0])] = int(part[1]), part[2].strip()
    return rows


def below(pid):
    """What a program started, and what those started in turn."""
    rows, found, new = programs(), {}, {pid}
    while new:
        new = {p for p, (parent, _) in rows.items() if parent in new and p not in found}
        found.update((p, rows[p][1]) for p in new)
    return found


def close(left):
    """Close what a client left behind, once it had time to finish by itself: an update cut short could stay half done.
    The start time tells each program from another one that took its number."""
    for s, seconds in (None, 3), (signal.SIGTERM, 2), (signal.SIGKILL, .5):
        end, told = time.time() + seconds, False
        while time.time() < end:
            rows = programs()
            still = [p for p, start in left.items() if p in rows and rows[p][1] == start]
            if not still: return
            for p in still if s and not told else []:
                # Read again each time: another program may have taken this number since.
                if programs().get(p, (0, None))[1] != left[p]: continue
                try: os.kill(p, s)
                except OSError: pass
            told = True; time.sleep(.2)


def screen(argv, command, pattern, **more):
    """Open a client, type one command, and return the first match on its screen."""
    pid, fd = pty.fork()
    if pid == 0:
        try:
            os.chdir(EMPTY)
            os.execve(argv[0], argv, dict(os.environ, PATH=PATH, TERM="xterm-256color", **more))
        finally:
            os._exit(127)
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", 50, 140, 0, 0))
    raw, last, gone = b"", time.time(), False

    def read(seconds, wanted=None, quiet=None):
        nonlocal raw, last, gone
        end = time.time() + seconds
        while time.time() < end:
            if select.select([fd], [], [], .2)[0]:
                try: more = os.read(fd, 65536)
                except OSError: more = b""
                if not more: gone = True; return None
                raw += more; last = time.time()
            text = re.sub(r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;?<>=]*[ -/]*[@-~]", " ", raw.decode("utf-8", "replace"))
            found = wanted and re.search(wanted, text, re.S)
            if found: return found
            if quiet and len(text.strip()) > 400 and time.time() - last > quiet: return None
    try:
        read(30, quiet=2); raw = b""
        for c in command:
            os.write(fd, c.encode()); read(.15)
        # Press Enter only once the client shows the command: never into another dialog.
        found = read(10, r"\s*".join(command))
        if found:
            read(.8); raw = b""; os.write(fd, b"\r")
            found = read(18, pattern)
        if not found and not gone: raise Late()
        return found
    finally:
        started = below(pid)  # before it closes: a server in a group of its own would stay, with no parent to find it by
        for s in (signal.SIGTERM, signal.SIGKILL):
            try: os.killpg(pid, s)
            except OSError: pass
            time.sleep(.3)
        os.close(fd)  # first: on macOS an exiting client waits for its terminal to close
        for _ in range(20):
            try:
                if os.waitpid(pid, os.WNOHANG)[0]: break
            except OSError: break
            time.sleep(.1)
        close(started)


def claude(path):
    if not json.loads(run([path, "auth", "status", "--json"]) or "{}").get("loggedIn"): raise SignIn()
    text, out = run([path, "--safe-mode", "--no-session-persistence", "-p", "/usage"]), []
    names = {"session": "5 hours", "week (all models)": "Week"}
    for m in re.finditer(r"Current ([^:\n]+): (\d+(?:\.\d+)?)% used([^\n]*)", text):
        t = re.search(r"resets (\w{3}) (\d+)(?:, (\d{4}))?(?: at|,)? (\d+)(?::(\d\d))?(am|pm)(?: \(([\w/+-]+)\))?", m[3])
        out.append(limit(names.get(m[1], m[1][0].upper() + m[1][1:]), float(m[2]), when(*t.groups()) if t else None))
    # A line this script cannot read makes the whole answer unknown: a missing limit would look like free room.
    if len(out) != len(re.findall(r"(?m)^\s*Current [^:\n]+:", text)): raise ValueError("A line changed.")
    return out


def codex(path):
    p = subprocess.Popen([path, "app-server"], cwd=EMPTY, env=dict(os.environ, PATH=PATH), text=True,
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    lines = queue.Queue()
    threading.Thread(target=lambda: [lines.put(x) for x in p.stdout], daemon=True).start()

    def ask(**message):
        p.stdin.write(json.dumps({"jsonrpc": "2.0", **message}) + "\n"); p.stdin.flush()
        end = time.time() + 15
        while "id" in message and time.time() < end:
            try: answer = json.loads(lines.get(timeout=1))
            except (queue.Empty, ValueError): continue
            if answer.get("id") == message["id"]: return answer
        if "id" in message: raise Late()
    try:
        ask(id=1, method="initialize", params={"clientInfo": {"name": "pelote", "version": "1"}})
        ask(method="initialized", params={})
        limits = (ask(id=2, method="account/rateLimits/read", params=None).get("result") or {}).get("rateLimits") or {}
    finally:
        p.kill(); p.wait()
    names = {300: "5 hours", 10080: "Week"}
    # A window without its figure makes the whole answer unknown, as for Claude.
    rows = [w for w in (limits.get("primary"), limits.get("secondary")) if w]
    return [limit(names.get(w.get("windowDurationMins"), "Limit"), w["usedPercent"], iso(w.get("resetsAt"))) for w in rows]


def gemini(path):
    groups = json.loads(run([path, "usage", "--json"]))["command"]["data"]["groups"]
    names = {"weekly": "Week", "5h": "5 hours"}
    return [limit(names.get(b.get("window"), b["name"]), 100 * (1 - b["remaining_fraction"]), b.get("reset_time"))
            for g in groups if g["name"].startswith("Gemini") for b in g["buckets"]]


def grok(path):
    if not os.path.exists(HOME + "/.grok/auth.json"): raise SignIn()
    # Grok also starts the MCP servers set up for Claude Code and Cursor: this reading needs none of them.
    m = screen([path, "--minimal"], "/usage", r"(Weekly|Monthly) limit.*?[█░]\s*(\d{1,3})%\s*│.*?Resets:\s*([A-Z][a-z]+)\s+(\d+),\s*(\d+):(\d\d)",
               GROK_CLAUDE_MCPS_ENABLED="false", GROK_CURSOR_MCPS_ENABLED="false")
    return [limit("Week" if m[1] == "Weekly" else "Month", int(m[2]), when(m[3], m[4], None, m[5], m[6]))] if m else []


def mistral(path):
    # With an API key, /usage opens a sign-in page: only ask when the account is already connected.
    try: ready = json.load(open(HOME + "/.vibe/auth_mechanism.json")).get("mechanism") == "oidc"
    except (OSError, ValueError): ready = False
    if not ready: raise SignIn()
    # Vibe hides the plan while a model from another provider is selected.
    try: config = open(HOME + "/.vibe/config.toml", encoding="utf-8").read()
    except OSError: config = ""
    models = [m[1] for block in re.split(r"(?m)^\[", config) if block.startswith("[models]]") and re.search(r'(?m)^provider\s*=\s*"mistral"', block)
              for m in [re.search(r'(?m)^alias\s*=\s*"([^"]+)"', block)] if m]
    m = screen([path, *(["--model", models[0]] if models else [])], "/usage", r"Vibe plan.*?(\d{1,3})\s*%\s+used.*?Resets on\s+(\d+)\s+([A-Z][a-z]+)\s+(\d{4})")
    return [limit("Month", int(m[1]), when(m[3], m[2], m[4]))] if m else []


CLIENTS = {"claude": ("Claude", "claude", claude), "openai": ("OpenAI", "codex", codex), "google": ("Google", "agy", gemini),
           "grok": ("Grok", "grok", grok), "mistral": ("Mistral", "vibe", mistral)}


def read_one(key):
    name, binary, reader = CLIENTS[key]
    row = {"provider": name, "client": binary, "state": "missing", "limits": [], "at": iso(time.time())}
    path = shutil.which(binary, path=PATH)
    if not path: return row
    try:
        row["limits"] = reader(path); row["state"] = "measured" if row["limits"] else "unknown"
    except SignIn: row["state"] = "sign_in"
    except Late: row.update(state="unknown", late=True)
    except Exception: row["state"] = "unknown"
    return row


def main(argv):
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))  # still closes the clients it opened
    keys = list(CLIENTS)
    if "-h" in argv or "--help" in argv: return print(__doc__.strip())
    rest = [a for a in argv if a != "--fresh"]
    if rest:
        keys = rest[1].split(",") if len(rest) == 2 and rest[0] == "--only" else []
        if not keys or not set(keys) <= set(CLIENTS): sys.exit("Usage: python3 limits.py [--fresh] [--only " + ",".join(CLIENTS) + "]")
    os.makedirs(EMPTY, mode=0o700, exist_ok=True); os.chmod(CACHE, 0o700)
    # One file for each client and settings folder, so that two accounts never share a measure.
    def place(k):
        folder = os.environ.get({"claude": "CLAUDE_CONFIG_DIR", "openai": "CODEX_HOME"}.get(k, ""), "")
        return f"{CACHE}/limits-{k}-{hashlib.sha256((folder and os.path.realpath(folder)).encode()).hexdigest()[:12]}.json"
    kept, now = {}, time.time()
    for k in keys:
        try: kept[k] = json.load(open(place(k)))
        except (OSError, ValueError): pass
    # A failed read is kept for a shorter time; a measure past its reset is never reused.
    past = lambda row: any(l["resets"] and l["resets"] <= iso(now) for l in row["limits"])
    def fresh(row):
        return 0 <= now - row["t"] < (KEEP if row["row"]["state"] == "measured" and not row.get("missed") else 60) and not past(row["row"])
    def keep(k, row):
        # A busy computer can make a client too slow to answer: its last measure stands in, still dated by its own "at".
        # Any other failure may mean another account or another plan: then the old number is not shown.
        old, late = kept.get(k) or {}, row.pop("late", False)
        read = old.get("read", old.get("t", 0))
        if late and "--fresh" not in argv and (old.get("row") or {}).get("state") == "measured" and 0 <= now - read < LAST and not past(old["row"]):
            return {"t": time.time(), "row": old["row"], "read": read, "missed": True}
        return {"t": time.time(), "row": row, "read": time.time()}
    todo = [k for k in keys if "--fresh" in argv or k not in kept or not fresh(kept[k])]
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for k, row in zip(todo, pool.map(read_one, todo)):
            kept[k] = keep(k, row)
            temporary = f"{place(k)}.{os.getpid()}"
            with open(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w") as f: json.dump(kept[k], f)
            os.replace(temporary, place(k))
    print(json.dumps({"schema": "pelote.limits.v1", "providers": [kept[k]["row"] for k in keys]}))


if __name__ == "__main__":
    main(sys.argv[1:])
