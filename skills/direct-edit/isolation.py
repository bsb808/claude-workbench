#!/usr/bin/env python3
"""Turn Claude Code's background-job worktree isolation off or on for a directory.

Writes the "worktree": {"bgIsolation": ...} key of <dir>/.claude/settings.local.json,
merging into whatever else is in that file. Usage:

    isolation.py status DIR [DIR ...]
    isolation.py off    DIR [DIR ...]   # background jobs may edit the checkout directly
    isolation.py on     DIR [DIR ...]   # restore the default guard
"""
import json
import subprocess
import sys
from pathlib import Path


def settings_path(d: Path) -> Path:
    return d / ".claude" / "settings.local.json"


def load(p: Path) -> dict:
    if not p.exists() or not p.read_text().strip():
        return {}
    return json.loads(p.read_text())


def ignored(p: Path) -> str:
    """Report whether git would ignore the settings file (it should)."""
    r = subprocess.run(["git", "-C", str(p.parent.parent), "check-ignore", "-q", str(p)],
                       capture_output=True)
    return {0: "git-ignored", 1: "NOT git-ignored", 128: "not in a git repo"}.get(r.returncode, "?")


def main() -> int:
    if len(sys.argv) < 3 or sys.argv[1] not in ("status", "off", "on"):
        print(__doc__)
        return 2
    cmd = sys.argv[1]
    for arg in sys.argv[2:]:
        d = Path(arg).expanduser().resolve()
        if not d.is_dir():
            print(f"{d}: not a directory")
            continue
        p = settings_path(d)
        data = load(p)
        if cmd == "off":
            data.setdefault("worktree", {})["bgIsolation"] = "none"
        elif cmd == "on":
            wt = data.get("worktree", {})
            wt.pop("bgIsolation", None)
            if wt:
                data["worktree"] = wt
            else:
                data.pop("worktree", None)
        if cmd != "status":
            p.parent.mkdir(exist_ok=True)
            p.write_text(json.dumps(data, indent=2) + "\n")
        state = data.get("worktree", {}).get("bgIsolation", "default (isolated)")
        print(f"{d}: bgIsolation={state}  [{ignored(p)}]")
    if cmd != "status":
        print("Takes effect in sessions started after this change; restart running ones.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
