#!/usr/bin/env python3
"""One-screen table of Claude Code sessions on this machine.

Wraps `claude agents --json --all` and adds where each session lives:
  bg      owned by the claude daemon (attach with `claude attach <id>`)
  panel   a Claude panel tab inside VS Code
  term    a `claude` typed in a terminal; the terminal app is shown after ':'

Also lists parked sessions: interactive processes still alive after their
conversation moved to a background job. `claude agents` hides these; they are
read from ~/.claude/sessions/*.json, an internal format, so they are skipped
if it changes. IDE is the VS Code workspace a session holds a connection to,
from the ports in ~/.claude/ide/*.lock.
"""

import glob
import json
import os
import subprocess
import sys
import time

HOME = os.path.expanduser("~")


def where(s):
    if s["kind"] == "background":
        return "bg"
    pid = s.get("pid")
    try:
        exe = os.readlink(f"/proc/{pid}/exe")
    except OSError:
        exe = ""
    if "/.vscode/extensions/" in exe or "/.vscode-server/extensions/" in exe:
        return "panel"
    try:
        with open(f"/proc/{pid}/environ", "rb") as f:
            env = dict(
                kv.split(b"=", 1) for kv in f.read().split(b"\0") if b"=" in kv
            )
        app = env.get(b"TERM_PROGRAM", b"").decode() or "gnome"
    except OSError:
        app = "?"
    return f"term:{app}"


def ide_ports():
    """Map listening IDE port -> workspace name, from ~/.claude/ide/*.lock."""
    ports = {}
    for lock in glob.glob(f"{HOME}/.claude/ide/*.lock"):
        try:
            with open(lock) as f:
                folders = json.load(f).get("workspaceFolders") or ["?"]
        except (OSError, ValueError):
            continue
        port = os.path.basename(lock)[: -len(".lock")]
        ports[port] = os.path.basename(folders[0].rstrip("/"))
    return ports


def ide_links():
    """Map pid -> IDE workspace for processes connected to a lock port."""
    ports = ide_ports()
    out = subprocess.run(["ss", "-tnpH"], capture_output=True, text=True).stdout
    links = {}
    for line in out.splitlines():
        cols = line.split()
        if len(cols) < 6 or not cols[4].startswith("127.0.0.1:"):
            continue
        port = cols[4].rsplit(":", 1)[1]
        if port in ports and "pid=" in cols[5]:
            pid = int(cols[5].split("pid=", 1)[1].split(",", 1)[0])
            links[pid] = ports[port]
    return links


def parked(listed):
    """Interactive processes parked behind a background job, still running."""
    found = []
    for path in glob.glob(f"{HOME}/.claude/sessions/*.json"):
        try:
            with open(path) as f:
                s = json.load(f)
            pid = s["pid"]
            if not s.get("parkedJobId") or pid in listed:
                continue
            os.kill(pid, 0)
        except (OSError, ValueError, KeyError, TypeError):
            continue
        found.append({
            "pid": pid, "kind": "interactive", "status": "parked",
            "startedAt": s["startedAt"], "name": s.get("name", "?"),
            "cwd": s["cwd"], "sessionId": s["sessionId"],
            "parkedJobId": s["parkedJobId"],
        })
    return found


def age(ms):
    m = int(time.time() - ms / 1000) // 60
    if m < 60:
        return f"{m}m"
    if m < 48 * 60:
        return f"{m // 60}h"
    return f"{m // 1440}d"


def main():
    out = subprocess.run(
        ["claude", "agents", "--json", "--all"], capture_output=True, text=True
    )
    if out.returncode != 0:
        sys.exit(f"claude agents failed: {out.stderr.strip()}")
    sessions = json.loads(out.stdout or "[]")
    live = [s for s in sessions if s.get("pid")]
    done = [s for s in sessions if not s.get("pid")]
    live += parked({s["pid"] for s in live})
    links = ide_links()

    rows = []
    for s in sorted(live, key=lambda s: s["startedAt"], reverse=True):
        state = s.get("state") or s.get("status", "-")
        handle = s.get("id") or s["sessionId"][:8]
        if s.get("parkedJobId"):
            handle += f" (job {s['parkedJobId']})"
        loc = where(s)
        ide = "panel" if loc == "panel" else links.get(s["pid"], "-")
        rows.append(
            (loc, s["kind"], state, age(s["startedAt"]), ide,
             s["name"][:38], s["cwd"].replace(HOME, "~"), handle)
        )

    head = ("WHERE", "KIND", "STATE", "AGE", "IDE", "NAME", "DIR", "ID")
    widths = [max(len(r[i]) for r in rows + [head]) for i in range(len(head))]
    for r in [head] + rows:
        print("  ".join(c.ljust(w) for c, w in zip(r, widths)).rstrip())

    counts = {}
    for r in rows:
        k = r[0].split(":")[0]
        counts[k] = counts.get(k, 0) + 1
    summary = ", ".join(f"{n} {k}" for k, n in sorted(counts.items()))
    print(f"\n{len(rows)} running ({summary or 'none'})", end="")
    if done:
        names = ", ".join(f"{s['name'][:30]} [{s['id']}]" for s in done)
        print(f"; {len(done)} finished background: {names}")
    else:
        print()


if __name__ == "__main__":
    main()
