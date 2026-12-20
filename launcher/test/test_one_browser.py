import os
from pathlib import Path
import signal
import shutil
import subprocess
import sys
import tempfile
import time
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "one-browser.py"


class BrowserLockTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.cwd = Path(temp.name)
        # Exercise real lock contention without competing with a running game
        # test for the suite's global lock and its unpredictable queue time.
        self.script = shutil.copy2(SCRIPT, self.cwd)

    def launch(self, code, *args):
        proc = subprocess.Popen(
            [sys.executable, str(self.script), sys.executable, "-c", code, *args],
            env={**os.environ, "QA_MARKER": "preserved"},
            cwd=self.cwd,
            stdout=subprocess.PIPE,
            text=True,
        )
        self.addCleanup(proc.communicate)
        self.addCleanup(proc.kill)
        return proc

    def test_competing_commands_and_signal_release(self):
        first = self.launch('import time; print("locked", flush=True); time.sleep(20)')
        self.assertEqual(first.stdout.readline(), "locked\n")
        other = self.launch('open("acquired", "w").close(); print("finished")')
        time.sleep(0.25)
        self.assertIsNone(other.poll())
        self.assertFalse((self.cwd / "acquired").exists())
        first.terminate()
        self.assertEqual(first.wait(timeout=3), -signal.SIGTERM)
        self.assertEqual(other.communicate(timeout=3)[0], "finished\n")
        self.assertEqual(other.returncode, 0)
        self.assertTrue((self.cwd / "acquired").exists())

    def test_preserves_command_context_and_releases_after_failure(self):
        literal = "two words; $(never_executed)"
        proc = self.launch(
            'import sys, os; print(os.getcwd(), os.environ["QA_MARKER"], sys.argv[1]); sys.exit(17)',
            literal,
        )
        self.assertEqual(proc.communicate(timeout=3)[0], f"{self.cwd.resolve()} preserved {literal}\n")
        self.assertEqual(proc.returncode, 17)
        self.assertEqual(self.launch("pass").wait(timeout=3), 0)


if __name__ == "__main__":
    unittest.main()
