#!/usr/bin/env python3
"""Run one local browser QA command at a time across the game suite."""

import fcntl
import os
from pathlib import Path
import sys


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("Usage: one-browser.py <command> [args...]")

    lock = Path(__file__).resolve().with_name(".one-browser.lock")
    fd = os.open(lock, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    fcntl.flock(fd, fcntl.LOCK_EX)
    # Keep the lock on exec so the command receives signals and exits directly.
    os.set_inheritable(fd, True)
    try:
        os.execvp(sys.argv[1], sys.argv[1:])
    except OSError as error:
        print(error, file=sys.stderr)
        sys.exit(127 if isinstance(error, FileNotFoundError) else 126)
