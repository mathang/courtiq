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
import json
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
    if "read-only" in args:
        assert "Assess whether" in prompt
        if "SUBSTANTIVE EXISTING FINDING" in prompt:
            verdict = {"status":"complete","source":0,"evidence":"SUBSTANTIVE EXISTING FINDING","reason":"grounded review"}
        elif "LINKED REPORT EVIDENCE" in prompt:
            verdict = {"status":"complete","source":1,"evidence":"LINKED REPORT EVIDENCE","reason":"linked report"}
        else:
            status = "blocked" if "quota exceeded" in prompt else "incomplete"
            verdict = {"status":status,"reason":"review unavailable"}
        Path(args[args.index("-o")+1]).write_text(json.dumps(verdict))
        sys.exit(0)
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

            claude, gemini = [report_dir / (model + ".md") for model in MODELS]
            preserved_claude = claude.read_bytes()
            partial, log = gemini.with_suffix(".partial"), gemini.with_suffix(".log")
            # The failing legacy launcher produced this pair before exiting with no decision.
            for old in report_dir.glob(MODELS[1] + ".attempt-*.partial"):
                old.unlink()
            decision = report_dir / "REVIEW-DECISIONS.md"
            decision.unlink()
            gemini.unlink()
            original = ("# **CourtIQ review**\nSUBSTANTIVE EXISTING FINDING\n" +
                        "Fixture evidence from " + MODELS[1] + ".").encode()
            partial.write_bytes(original)
            log.write_text("original log")
            runner.main()
            assert claude.read_bytes() == preserved_claude
            assert gemini.read_bytes() == partial.read_bytes() == original
            assert log.read_text() == "original log"
            after_recovery = (root / "events").read_text().splitlines()
            assert after_recovery == events + ["codex"]

            decision.unlink()
            gemini.unlink()
            partial.write_text("COURTIQ-REVIEW " + release + "\nquota exceeded")
            try:
                runner.main()
            except SystemExit as exc:
                assert "blocked" in str(exc).lower(), exc
            else:
                raise AssertionError("A quota notice was used as a review")
            assert not decision.exists() and not gemini.exists()
            assert (root / "events").read_text().splitlines() == after_recovery

            artifact = report_dir / ("checkout-" + MODELS[1]) / "actual-review.md"
            artifact.write_text("LINKED REPORT EVIDENCE. Fixture evidence from " + MODELS[1])
            partial.write_text("Saved to [my report](actual-review.md)")
            runner.main()
            assert gemini.read_bytes() == artifact.read_bytes()
            assert partial.read_text() == "Saved to [my report](actual-review.md)"
            assert log.read_text() == "original log"
            artifact.unlink()
            decision.unlink()
            gemini.unlink()
            partial.write_text("I will inspect the source.")
            runner.main()
            final_events = (root / "events").read_text().splitlines()
            assert final_events == after_recovery + ["codex", MODELS[1], "codex"], final_events
            assert partial.read_text() == "I will inspect the source."
            assert claude.read_bytes() == preserved_claude and log.read_text() == "original log"
            assert len(list(report_dir.glob(MODELS[1] + ".attempt-*.partial"))) == 1
    print("Lower tier rejected, exact models reviewed pinned checkout, both reports preceded maintainer, rerun reused reviews.")

if __name__ == "__main__":
    main()
