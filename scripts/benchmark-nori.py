"""Compare Nori-6M with on-court forecasts using Advanced simulation film.

Generate JSONL with scripts/playtest-defence.ts and 96 trials per route at 60 Hz.
In a separate Python 3.12 environment install synthefy-nori==0.13.0.
Run: python scripts/benchmark-nori.py TRACE.jsonl /path/to/Synthefy/Nori/nori.pt
This offline research check does not add dependencies to the web game.
"""
import argparse
import json
import time
import struct
from collections import defaultdict

import numpy as np
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler


def xy(point):
    return np.array([point["x"], point["z"]], dtype=np.float64)


def samples(path):
    episodes = defaultdict(list)
    with open(path, encoding="utf-8") as trace:
        for line in trace:
            row = json.loads(line)
            episodes[row["episode"]].append(row)
    for rows in episodes.values():
        for read_index, row in enumerate(rows):
            c = row["check"]
            a, b, pos = map(xy, c["trail"])
            if np.linalg.norm(pos - a) < 0.08:
                continue
            v_old, v = (b - a) / 0.1, (pos - b) / 0.1
            actual = xy(c["actual"])
            velocity_end = np.clip(pos + c["horizonSec"] * v, [-7.2, -6.2], [7.2, 7.2])
            yield {
                "episode": row["episode"], "seed": row["seed"], "read_index": read_index, "horizon": c["horizonSec"],
                "x": np.concatenate((pos, v_old, v, xy(c["guard"]) - pos)),
                "y": actual - pos, "origin": pos, "actual": actual,
                "hold": c["baselineErrorM"], "velocity": np.linalg.norm(velocity_end - actual),
                "game": c["errorM"],
            }


def arrays(rows):
    return np.stack([r["x"] for r in rows]), np.stack([r["y"] for r in rows])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace")
    parser.add_argument("checkpoint", nargs="?", help="Nori-6M weights. Omit to run the four basic comparisons and the game model only.")
    parser.add_argument("--export-table", help="Write the browser neighbour model using only the training partition")
    parser.add_argument("--parity-cases", help="Write held-out reference queries to a local verification file")
    args = parser.parse_args()
    np.random.seed(101)
    rows = list(samples(args.trace))
    seeds = sorted(set(r["seed"] for r in rows))
    # Sample within each attack side (seed parity), grouping all routes of a seed.
    rng = np.random.default_rng(101)
    held = set()
    for side in [0, 1]:
        side_seeds = [s for s in seeds if s % 2 == side]
        held.update(rng.permutation(side_seeds)[:max(1, len(side_seeds) // 4)])
    # Vary context sampling across possessions to avoid always selecting a scripted
    # cut at the same time. Keep at most one context row per four 8-Hz observations.
    context = defaultdict(list)
    for row in rows:
        if row["seed"] not in held:
            context[row["episode"]].append(row)
    train = []
    for episode in sorted(context):
        reads = context[episode]
        i = rng.integers(min(4, len(reads)))
        next_read = reads[i]["read_index"]
        for row in reads[i:]:
            if row["read_index"] >= next_read:
                train.append(row)
                next_read = row["read_index"] + 4
    train_features = {tuple(np.round(r["x"], 6)) for r in train}
    # Identical openings are possible from CourtIQ's common tip-off. Exclude these
    # from evaluation even when the source possessions have different IDs.
    held_rows = [r for r in rows if r["seed"] in held]
    test = [r for r in held_rows if tuple(np.round(r["x"], 6)) not in train_features]
    # Evaluate every surviving moving read. Report per-possession averages so a
    # long possession with many overlapping horizons has the same weight as a short one.
    x_train, y_train = arrays(train)
    x_test, _ = arrays(test)
    start = np.stack([r["origin"] for r in test])
    end = np.stack([r["actual"] for r in test])

    def endpoint_errors(offsets):
        predicted = np.clip(start + offsets, [-7.2, -6.2], [7.2, 7.2])
        return np.linalg.norm(predicted - end, axis=1)

    errors = {key: [r[key] for r in test] for key in ("hold", "velocity", "game")}
    # Fit scaling using context features only. Fixed defaults; no test-set tuning.
    ridge = make_pipeline(StandardScaler(), Ridge(alpha=1.0)).fit(x_train, y_train)
    errors["ridge"] = endpoint_errors(ridge.predict(x_test))
    scaler = StandardScaler().fit(x_train)
    # Match the precision of the distributed table. Scripted starts can tie at the
    # fifth-neighbour boundary, so original row order explicitly breaks equal distances.
    packed = np.column_stack((scaler.transform(x_train), y_train)).astype("<f4")
    context = packed[:, :8].astype(np.float64)
    estimates = []
    for query in scaler.transform(x_test):
        distances = sum((context[:, axis] - query[axis]) ** 2 for axis in range(8))
        near = np.argsort(distances, kind="stable")[:5]
        d = distances[near]
        weights = (d == 0).astype(float) if d[0] == 0 else 1 / np.sqrt(d)
        estimates.append(np.average(packed[near, 8:].astype(np.float64), axis=0, weights=weights))
    estimates = np.stack(estimates)
    errors["nearest_5"] = endpoint_errors(estimates)
    if args.export_table:
        with open(args.export_table, "wb") as target:
            target.write(struct.pack("<4sIf", b"CIQ1", len(train), train[0]["horizon"]))
            np.concatenate((scaler.mean_, scaler.scale_)).astype("<f8").tofile(target)
            packed.tofile(target)
    if args.parity_cases:
        with open(args.parity_cases, "w", encoding="utf-8") as target:
            json.dump([{"features": features.tolist(), "offset": offset.tolist()}
                       for features, offset in zip(x_test, estimates)], target)

    latency = {}
    if args.checkpoint:
        import torch
        from synthefy_nori import NoriRegressor
        torch.set_num_threads(2)
        torch.manual_seed(101)
        models = []
        offsets = []
        for axis in (0, 1):
            m = NoriRegressor(model_path=args.checkpoint, device="cpu")
            m.fit(x_train, y_train[:, axis])
            offsets.append(m.predict(x_test))
            models.append(m)
        errors["nori_6m"] = endpoint_errors(np.stack(offsets, axis=1))
        # Time full two-axis single-row calls after a warm-up batch.
        latencies = []
        for idx in range(min(5, len(test))):
            t0 = time.perf_counter()
            for m in models:
                m.predict(x_test[idx:idx + 1])
            latencies.append(1000 * (time.perf_counter() - t0))
        latency = {"median_warm_two_axis_cpu_ms": round(float(np.median(latencies)), 2),
                   "timed_queries": len(latencies)}

    def possession_mean(values):
        by_episode = defaultdict(list)
        for row, value in zip(test, values):
            by_episode[row["episode"]].append(value)
        return round(float(np.mean([np.mean(v) for v in by_episode.values()])), 4)

    print(json.dumps({
        "context_reads": len(train), "context_episodes": len({r["episode"] for r in train}),
        "test_reads": len(test), "test_episodes": len({r["episode"] for r in test}),
        "test_seeds": len(held), "duplicated_opening_reads_removed": len(held_rows)-len(test),
        "mean_endpoint_error_m_equal_weight_per_possession": {key: possession_mean(values) for key, values in errors.items()},
        **latency,
    }, indent=2))


if __name__ == "__main__":
    main()
