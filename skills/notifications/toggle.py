#!/usr/bin/env python3
"""Turn Claude Code desktop/sound notifications on and off.

Edits the `hooks` key of a Claude Code settings file in place, leaving every
other key — permissions, statusLine, env, model — exactly as it found it.

    python3 toggle.py status
    python3 toggle.py off | turn-end | away | both
    python3 toggle.py away --settings /path/to/settings.json --dry-run

Only hooks this script wrote are ever removed; hand-written hooks on the same
events are left alone.  A hook is recognised as ours by its command string,
which is matched against COMMANDS below for every platform, so switching
machines or modes still cleans up correctly.
"""

import argparse
import json
import os
import platform
import shutil
import sys

DEFAULT_SETTINGS = os.path.expanduser("~/.claude/settings.json")

# Per-platform commands.  Keep every command string that has ever shipped here:
# removal matches against all of them, so a stale entry is what lets an old
# install be cleaned up.
COMMANDS = {
    "linux": {
        "turn_end_sound": "paplay /usr/share/sounds/freedesktop/stereo/complete.oga",
        "away_sound": "paplay /usr/share/sounds/freedesktop/stereo/message.oga",
        "away_popup": "notify-send -u normal 'Claude Code' 'needs your attention'",
    },
    "darwin": {
        "turn_end_sound": "afplay /System/Library/Sounds/Glass.aiff",
        "away_sound": "afplay /System/Library/Sounds/Ping.aiff",
        "away_popup": "osascript -e 'display notification \"needs your attention\" with title \"Claude Code\"'",
    },
}

# Notification types worth waking up for.  permission_prompt fires ~6s after a
# permission prompt goes unanswered; idle_prompt ~60s after Claude finishes.
AWAY_MATCHER = "permission_prompt|idle_prompt"

MODES = ("off", "turn-end", "away", "both")


def detect_platform():
    system = platform.system().lower()
    if system == "darwin":
        return "darwin"
    if system == "linux":
        return "linux"
    sys.exit(f"unsupported platform: {platform.system()} (expected Linux or macOS)")


def cmd(plat, key):
    return {"type": "command", "command": COMMANDS[plat][key], "async": True}


def build(plat, mode):
    """The hooks this mode installs, as {event: [group, ...]}."""
    hooks = {}
    if mode in ("turn-end", "both"):
        hooks["Stop"] = [{"hooks": [cmd(plat, "turn_end_sound")]}]
    if mode in ("away", "both"):
        hooks["Notification"] = [
            {
                "matcher": AWAY_MATCHER,
                "hooks": [cmd(plat, "away_popup"), cmd(plat, "away_sound")],
            }
        ]
    return hooks


def our_commands():
    return {c for p in COMMANDS.values() for c in p.values()}


def strip_ours(settings):
    """Remove only the handlers this script installs; prune what that empties."""
    hooks = settings.get("hooks")
    if not isinstance(hooks, dict):
        return settings
    mine = our_commands()
    for event in ("Stop", "Notification"):
        groups = hooks.get(event)
        if not isinstance(groups, list):
            continue
        kept_groups = []
        for group in groups:
            handlers = group.get("hooks", []) if isinstance(group, dict) else []
            kept = [h for h in handlers
                    if not (isinstance(h, dict) and h.get("command") in mine)]
            if kept:
                group["hooks"] = kept
                kept_groups.append(group)
        if kept_groups:
            hooks[event] = kept_groups
        else:
            hooks.pop(event, None)
    if not hooks:
        settings.pop("hooks", None)
    return settings


def current_mode(settings, plat):
    hooks = settings.get("hooks", {})
    mine = our_commands()

    def present(event):
        for group in hooks.get(event, []) or []:
            if not isinstance(group, dict):
                continue
            for h in group.get("hooks", []) or []:
                if isinstance(h, dict) and h.get("command") in mine:
                    return True
        return False

    stop, notif = present("Stop"), present("Notification")
    if stop and notif:
        return "both"
    if stop:
        return "turn-end"
    if notif:
        return "away"
    return "off"


def load(path):
    if not os.path.exists(path):
        return {}
    with open(path) as f:
        text = f.read().strip()
    if not text:
        return {}
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        sys.exit(f"{path} is not valid JSON ({e}) — fix it by hand before toggling")


def save(path, settings):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path):
        shutil.copy2(path, path + ".bak")
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(settings, f, indent=2)
        f.write("\n")
    os.replace(tmp, path)


def describe(plat, mode):
    if mode == "off":
        return "no notification hooks installed"
    parts = []
    if mode in ("turn-end", "both"):
        parts.append(f"Stop -> {COMMANDS[plat]['turn_end_sound']}")
    if mode in ("away", "both"):
        parts.append(f"Notification[{AWAY_MATCHER}] -> "
                     f"{COMMANDS[plat]['away_popup']} + {COMMANDS[plat]['away_sound']}")
    return "; ".join(parts)


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("mode", choices=("status",) + MODES)
    ap.add_argument("--settings", default=DEFAULT_SETTINGS,
                    help=f"settings file to edit (default: {DEFAULT_SETTINGS})")
    ap.add_argument("--platform", choices=sorted(COMMANDS),
                    help="override platform detection")
    ap.add_argument("--dry-run", action="store_true",
                    help="print the resulting hooks block without writing")
    args = ap.parse_args()

    plat = args.platform or detect_platform()
    settings = load(args.settings)

    if args.mode == "status":
        mode = current_mode(settings, plat)
        print(f"file:     {args.settings}")
        print(f"platform: {plat}")
        print(f"mode:     {mode}")
        print(f"          {describe(plat, mode)}")
        return

    settings = strip_ours(settings)
    new_hooks = build(plat, args.mode)
    if new_hooks:
        hooks = settings.setdefault("hooks", {})
        for event, groups in new_hooks.items():
            hooks.setdefault(event, []).extend(groups)

    if args.dry_run:
        print(json.dumps(settings.get("hooks", {}), indent=2))
        return

    save(args.settings, settings)
    print(f"notifications: {args.mode}")
    print(f"  {describe(plat, args.mode)}")
    print(f"  wrote {args.settings} (previous version at {args.settings}.bak)")
    print("  if nothing fires, open /hooks once to reload config, or restart the session")


if __name__ == "__main__":
    main()
