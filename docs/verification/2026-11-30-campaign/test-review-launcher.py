"""Exercise the pinned release review launcher with two local CLI stand-ins."""
import importlib.util
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from unittest.mock import patch

RUNNER = Path(__file__).with_name("review-campaign.py")
MODELS = ("claude-opus-5-5-high", "gemini-4-neon-xhigh")
STAND_IN = r'''
import os
from pathlib import Path
import subprocess
import sys

args = sys.argv[1:]
root = Path(os.environ["COURTIQ_FIXTURE_ROOT"])
models = ("claude-opus-5-5-high", "gemini-4-neon-xhigh")
reports = Path(os.environ["COURTIQ_FIXTURE_REPORTS"])
if Path(sys.argv[0]).name == "agy":
    if args == ["models"]:
        print("claude-opus-5-5-high  Claude Opus 5.5 (High)")
        print("gemini-4-neon-high  Gemini 4 Neon (High)")
        if os.environ["COURTIQ_FIXTURE_LEVEL"] == "exact":
            print("gemini-4-neon-xhigh  Gemini 4 Neon (Extra High)")
        sys.exit(0)
    chosen = args[args.index("--model") + 1]
    assert chosen in models, chosen
    actual = subprocess.check_output(["git","rev-parse","HEAD"], text=True).strip()
    assert actual == os.environ["COURTIQ_FIXTURE_RELEASE"], actual
    event = chosen
    answer = ("COURTIQ-REVIEW " + actual + "\n\nFixture evidence from " + chosen + ".")
else:
    assert "exec" in args, args
    prompt = sys.stdin.read()
    assert prompt.strip(), "Maintainer requires its prompt on stdin"
    for model in models:
        assert "Fixture evidence from "+model in (reports/(model+".md")).read_text(), model
    assert all("Fixture evidence from " + model in prompt for model in models), prompt
    event = "codex"
    answer = "# Review decisions\n\nNo application changes warranted in the fixture.\nCOURTIQ-ASSESSMENT-COMPLETE"
    for flag in ("-o","--output-last-message"):
        if flag in args:
            Path(args[args.index(flag)+1]).write_text(answer)
with (root/"events").open("a") as stream:
    stream.write(event+"\n")
print(answer)
'''

def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args], text=True).strip()

def main():
    with tempfile.TemporaryDirectory(prefix="courtiq-review-fixture-") as tmp:
        root = Path(tmp)
        fake_bin = root / "bin"
        fake_bin.mkdir()
        for name in ("agy", "codex"):
            cmd = fake_bin / name
            cmd.write_text("#!" + sys.executable + "\n" + STAND_IN)
            cmd.chmod(0o755)
        repo = root / "fixture-repo"
        repo.mkdir()
        git(repo, "init", "--quiet", "-b", "main")
        git(repo, "config", "user.name", "CourtIQ fixture")
        git(repo, "config", "user.email", "fixture@example.invalid")
        git(repo, "commit", "--quiet", "--allow-empty", "-m", "Baseline")
        baseline = git(repo, "rev-parse", "HEAD")
        git(repo, "commit", "--quiet", "--allow-empty", "-m", "Release")
        release = git(repo, "rev-parse", "HEAD")
        report_dir = root / "CourtIQ-reviews" / release[:12]
        env = {
            "PATH": str(fake_bin) + os.pathsep + os.environ["PATH"],
            "COURTIQ_FIXTURE_ROOT": str(root),
            "COURTIQ_FIXTURE_REPORTS": str(report_dir),
            "COURTIQ_FIXTURE_RELEASE": release,
            "COURTIQ_FIXTURE_LEVEL": "lower",
            "GIT_CONFIG_COUNT": "1",
            "GIT_CONFIG_KEY_0": "url." + repo.as_uri() + ".insteadOf",
            "GIT_CONFIG_VALUE_0": "https://github.com/mathang/courtiq.git",
            "GIT_ALLOW_PROTOCOL": "file",
        }
        with patch.dict(os.environ, env), patch.object(Path, "home", return_value=root):
            spec = importlib.util.spec_from_file_location("courtiq_review", RUNNER)
            runner = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(runner)
            runner.RELEASE, runner.BASELINE = release, baseline
            try:
                runner.main()
            except (SystemExit, ValueError, RuntimeError):
                pass
            else:
                raise AssertionError("Gemini High was accepted for Extra High")
            assert not (root / "events").exists(), "A review ran with an incomplete model pair"
            os.environ["COURTIQ_FIXTURE_LEVEL"] = "exact"
            runner.main()
            events = (root / "events").read_text().splitlines()
            assert sorted(events[:-1]) == sorted(MODELS) and events[-1] == "codex", events
            assert "Review decisions" in (report_dir / "REVIEW-DECISIONS.md").read_text()
            runner.main()
            later = (root / "events").read_text().splitlines()
            assert later == events, later
    print("Lower tier rejected, exact models reviewed pinned checkout, both reports preceded maintainer, rerun reused reviews.")

if __name__ == "__main__":
    main()
