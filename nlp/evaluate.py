"""Scores every model and writes docs/results.md, docs/results.xlsx and docs/figures/.
Run from the repo root: python nlp/evaluate.py"""
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")  # save files, no window
import matplotlib.pyplot as plt
import numpy as np
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from seqeval.metrics import classification_report
from tqdm import tqdm

from models.bilstm import BiLSTMCRF
from models.crf import CRF
from models.gazetteer import Gazetteer
from models.hmm import HMM

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "nlp" / "data"
DOCS = ROOT / "docs"
TYPES = ["DISH", "REST", "QTY", "PRICE", "DIET"]
AVERAGES = ["micro avg", "macro avg", "weighted avg"]
METRICS = ["precision", "recall", "f1-score"]


def read(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def evaluate():
    train = read(DATA / "train.jsonl")
    builders = {
        "0 gazetteer + regex": Gazetteer,
        "1 HMM + Viterbi": lambda: HMM().fit(train),
        "2 CRF": lambda: CRF().fit(train),
        "2 CRF without gazetteer": lambda: CRF(use_gazetteer=False).fit(train),
        "3 BiLSTM-CRF": lambda: BiLSTMCRF().fit(train),
        "3 without CRF": lambda: BiLSTMCRF(use_crf=False).fit(train),
        "3 without BPE": lambda: BiLSTMCRF(use_bpe=False).fit(train),
        "3 without word2vec": lambda: BiLSTMCRF(use_word2vec=False).fit(train),
    }
    models = {}
    bar = tqdm(builders.items(), desc="Training models", unit="model")
    for name, build_model in bar:
        bar.set_postfix_str(name)
        models[name] = build_model()
    models["3 BiLSTM-CRF"].save(ROOT / "nlp" / "models" / "saved" / "bilstm_crf.pt")
    results, md = {}, ["# Tagging results (entity level, seqeval)", ""]
    for split in ("dev", "gold"):
        path = DATA / f"{split}.jsonl"
        rows = read(path) if path.exists() else []
        if not rows:
            md += [f"## {split}: no data yet", ""]
            continue
        gold = [r["tags"] for r in rows]
        for name, model in models.items():
            pred = [model.predict(r["tokens"]) for r in tqdm(rows, desc=f"Scoring {split}: {name}", leave=False)]
            report = classification_report(gold, pred, digits=3, zero_division=0)
            md += [f"## {split} ({len(rows)} queries): model {name}", "```", report.rstrip(), "```", ""]
            results.setdefault(split, {})[name] = classification_report(
                gold, pred, output_dict=True, zero_division=0)
    return results, "\n".join(md)


def style(ws, widths):
    for row in ws.iter_rows():
        for cell in row:
            cell.font = Font(name="Arial", bold=cell.row == 1)
            if cell.row == 1:
                cell.fill = PatternFill("solid", fgColor="D9E1F2")
                cell.alignment = Alignment(horizontal="center")
            elif isinstance(cell.value, float):
                cell.number_format = "0.000"
    for i, width in enumerate(widths):
        ws.column_dimensions[chr(65 + i)].width = width
    ws.freeze_panes = "A2"


def write_xlsx(results, path):
    wb = Workbook()
    summary = wb.active
    summary.title = "Summary"
    summary.append(["Split", "Model", "Precision", "Recall", "F1"])
    detail = wb.create_sheet("All scores")
    detail.append(["Split", "Model", "Type", "Precision", "Recall", "F1", "Support"])
    for split, models in results.items():
        for name, report in models.items():
            summary.append([split, name] + [float(report["micro avg"][m]) for m in METRICS])
            for kind in TYPES + AVERAGES:
                if kind in report:
                    r = report[kind]
                    detail.append([split, name, kind] + [float(r[m]) for m in METRICS] + [int(r["support"])])
    style(summary, [8, 28, 12, 12, 12])
    style(detail, [8, 28, 14, 12, 12, 12, 10])
    detail.auto_filter.ref = detail.dimensions
    note = wb.create_sheet("Notes")
    for line in ["Notes", "Scores are entity level (seqeval). Summary shows the micro average.",
                 "dev is synthetic data; gold is real hand-labelled queries (only when gold.jsonl exists).",
                 "Written by nlp/evaluate.py and replaced on every run."]:
        note.append([line])
    style(note, [90])
    wb.save(path)


def save_figures(results, folder):
    folder.mkdir(parents=True, exist_ok=True)
    for split, models in results.items():
        names = list(models)
        x = np.arange(len(names))

        fig, ax = plt.subplots(figsize=(14, 5.5))
        for i, (metric, label) in enumerate(zip(METRICS, ["Precision", "Recall", "F1"])):
            bars = ax.bar(x + (i - 1) * 0.26, [models[n]["micro avg"][metric] for n in names], 0.26, label=label)
            ax.bar_label(bars, fmt="%.2f", fontsize=7)
        ax.set_xticks(x, [n.replace(" without ", "\nwithout ").replace(" + ", " +\n") for n in names], fontsize=9)
        ax.set_ylim(0, 1.1)
        ax.set_title(f"Overall scores (micro average), {split} set")
        ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.17), ncol=3, frameon=False)
        fig.tight_layout()
        fig.savefig(folder / f"{split}_overall.png", dpi=200)
        plt.close(fig)

        grid = np.array([[models[n].get(t, {}).get("f1-score", np.nan) for t in TYPES] for n in names], float)
        fig, ax = plt.subplots(figsize=(9, 6))
        image = ax.imshow(grid, vmin=0, vmax=1, cmap="Blues", aspect="auto")
        ax.set_xticks(range(len(TYPES)), TYPES)
        ax.set_yticks(x, names)
        for (i, j), v in np.ndenumerate(grid):
            if not np.isnan(v):
                ax.text(j, i, f"{v:.3f}", ha="center", va="center", color="white" if v > 0.6 else "black")
        ax.set_title(f"F1 by entity type, {split} set")
        fig.colorbar(image, ax=ax)
        fig.tight_layout()
        fig.savefig(folder / f"{split}_f1_by_type.png", dpi=200)
        plt.close(fig)


def main():
    results, md = evaluate()
    DOCS.mkdir(exist_ok=True)
    (DOCS / "results.md").write_text(md, encoding="utf-8")
    print(md)
    write_xlsx(results, DOCS / "results.xlsx")
    save_figures(results, DOCS / "figures")
    print("Saved docs/results.md, docs/results.xlsx and docs/figures/")


if __name__ == "__main__":
    main()
