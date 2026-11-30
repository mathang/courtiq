"""Review a pinned CourtIQ release with two independent Antigravity sessions.
Run with Python 3 on the Mac that has the authenticated agy CLI.
"""
import concurrent.futures
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

REPOSITORY = "https://github.com/mathang/courtiq.git"
RELEASE = "f04916ff0533ed7cdb36368a74c41d81ecf721d8"
BASELINE = "87c49ecfd068b2639e3fc88a4e48e34630a466c6"
QA = "https://github.com/mathang/courtiq/actions/runs/46370820382"
REVIEWERS = ("Claude Opus 5.5 High", "Gemini 4 Neon Extra High")
PROMPT = """Independently review the CourtIQ SPX101 campaign at commit {release} against its
previous production baseline {base}. You can inspect the full repository and the
diff with git. The release verification is {qa}. Review the code and tests,
and propose improvements grounded in what you find. This is an advisory review.
Leave the checkout unchanged. Work within the current subscription allowance.

Check the 12 weekly course banks, sources and distractor feedback; question rotation
and learning reports; sequential boss, inventory and signature unlocks; first wins,
replays, final-feedback exit, reloads and multiple tabs; UI focus and keyboard/touch
controls; player and opponent appearance; the accuracy of the Week 1 360 windmill,
Week 6 triple somersault and Week 12 in-arc fireball, hit or miss, and fireworks.
Check the existing 16 recorded calls, equal male/female split, one voice per phrase,
captions, pause and mute. Consider game balance, optional practice, accessibility
and performance on phones. Distinguish automated simulation from physical device
or perceptual evidence. Avoid broad rewrites or untested factual claims.

For each finding give a severity, file and line, reproducible condition, observed
or expected effect on players, smallest appropriate change and validating test.
Identify what you ran, what you inferred and outstanding questions. Give a short
ranked list suitable for a maintainer deciding which changes to adopt."""
def run(argv, **kwargs):
    return subprocess.run(argv, text=True, check=True, **kwargs)

def normal(value):
    return re.sub(r"[^a-z0-9]", "", value.lower())

def select_model(listing, name):
    tokens = re.findall(r"[A-Za-z0-9][A-Za-z0-9._-]+", listing)
    choices = sorted({token for token in tokens if normal(token) == normal(name)})
    if len(choices) != 1:
        raise SystemExit("Could not identify the exact listed model for " + name +
                         ". Inspect agy models on this host: " + listing)
    return choices[0]

def main():
    executable = shutil.which("agy") or str(Path.home() / ".local" / "bin" / "agy")
    listing = run([executable, "models"], capture_output=True).stdout
    models = [select_model(listing, name) for name in REVIEWERS]
    folder = Path(tempfile.mkdtemp(prefix="courtiq-review-")).resolve()
    reports = Path.home() / "CourtIQ-reviews" / folder.name
    reports.mkdir(parents=True)
    print("Reviews and logs:", reports, flush=True)
    (reports / "models.txt").write_text(listing)
    source = folder / "source"
    run(["git", "clone", "--quiet", "--no-checkout", REPOSITORY, str(source)])
    prompt = PROMPT.format(release=RELEASE, base=BASELINE, qa=QA)
    checkout = {}
    for model in models:
        checkout[model] = folder / model
        run(["git", "-C", str(source), "worktree", "add", "--quiet", "--detach",
             str(checkout[model]), RELEASE])
    def review(model):
        report = reports / (model + ".md")
        with report.open("w") as output, (reports / (model + ".log")).open("w") as log:
            run([executable, "--model", model, "--mode", "plan", "--disable-slash-commands",
                 "--print", prompt], cwd=checkout[model], stdout=output, stderr=log)
        if not report.read_text().strip():
            raise RuntimeError("No review text from " + model)
        return report
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        jobs = {pool.submit(review, model): model for model in models}
        failures = []
        for job in concurrent.futures.as_completed(jobs):
            try:
                print("Completed:", job.result(), flush=True)
            except Exception as exc:
                failures.append(f"{jobs[job]}: {exc}")
        if failures:
            raise SystemExit("\n".join(failures))

if __name__ == "__main__":
    main()
