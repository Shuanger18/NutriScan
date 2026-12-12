"""Recompute the report's paired calorie comparisons and DFood-TJ subgroups."""

import argparse
from collections import defaultdict
import csv
from datetime import datetime
import json
from pathlib import Path
from statistics import fmean
import sys
from zoneinfo import ZoneInfo

import numpy as np


VLM = Path(__file__).resolve().parents[2] / "NutriScan_VLM"
sys.path.insert(0, str(VLM))
from rgbd_chinese.score import participant_groups
from rgbd_qwen35.score import bootstrap_by_day
from scripts.evaluate import indexed


def read(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def summarize_foods(rows):
    def average_error(field):
        return fmean(abs(float(r["pred_" + field]) - float(r["true_" + field])) for r in rows)

    return {
        "images": len(rows),
        "mean_true_kcal": fmean(float(r["true_calories"]) for r in rows),
        "mean_true_mass_g": fmean(float(r["true_mass"]) for r in rows),
        "calorie_mae": average_error("calories"),
        "mass_mae_g": average_error("mass"),
        "exact_mass_count": sum(float(r["pred_mass"]) == float(r["true_mass"]) for r in rows),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--vlm", type=Path, default=VLM, help="Root of the reproduced VLM runs")
    args = parser.parse_args()
    comparison = args.vlm / "three_domain_study/comparison"
    chinese = args.vlm / "chinese_external"
    cohorts = json.loads((comparison / "common_ids.json").read_text())
    people = participant_groups(chinese / "source/DFoodTJ-F-Nutr.zip")
    foods = indexed(read(chinese / "food_counts_verified.csv"))
    forecasts = defaultdict(dict)
    for row in read(comparison / "predictions.csv"):
        model, dish = row["model"], row["dish_id"]
        if dish in forecasts[model]:
            raise ValueError(f"Duplicate prediction for {model} on {dish}")
        forecasts[model][dish] = row

    estimates = {}
    pacific = ZoneInfo("America/Los_Angeles")
    for cohort, scopes in cohorts.items():
        ids = scopes["all_six"]
        if len(ids) != len(set(ids)):
            raise ValueError(f"Duplicate IDs in {cohort}")
        if cohort.startswith("dfood"):
            groups = [people[d] for d in ids]
            comparator = "resnet_dfood"
        else:
            groups = [datetime.fromtimestamp(int(d.split("_")[1]), pacific).date() for d in ids]
            comparator = "released"
        errors = {}
        for model in ("joint", comparator, "n5k"):
            rows = [forecasts[model][d] for d in ids]
            errors[model] = np.array([
                abs(float(r["pred_calories"]) - float(r["true_calories"])) for r in rows
            ])
        # Resample whole capture days or participants, with each image equally weighted.
        estimates[cohort] = {"images": len(ids), "clusters": len(set(groups))}
        for reference in (comparator, "n5k"):
            differences = errors["joint"] - errors[reference]
            low, high = bootstrap_by_day(differences[:, None], groups)
            estimates[cohort]["joint_minus_" + reference] = {
                "delta_kcal": float(differences.mean()),
                "lower95": float(low[0]),
                "upper95": float(high[0]),
            }

    by_count = {"one_food": [], "multiple_foods": []}
    for dish in cohorts["dfood_clean"]["all_six"]:
        count = int(foods[dish]["num_food_types"])
        if count < 1:
            raise ValueError(f"Missing food types for {dish}")
        label = "one_food" if count == 1 else "multiple_foods"
        by_count[label].append(forecasts["joint"][dish])
    report = {
        "scope": "all_six",
        "paired_calorie_mae": estimates,
        "dfood_clean_joint": {k: summarize_foods(v) for k, v in by_count.items()},
    }
    print(json.dumps(report, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
