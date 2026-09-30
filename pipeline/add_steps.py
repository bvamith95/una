"""Add new steps to every already-published guide, and optionally
regenerate specific existing steps in specific guides, as one reviewed
publish per guide.

Two stages, so nothing reaches users before a person has read it
(docs/decisions.md, "Review-gate rejection behavior"):

  python add_steps.py generate --step-id open-bank-account --step-id ... \\
      [--fix CACHE_KEY:STEP_ID ...]
      -> writes data/pending_steps.json for review. Nothing is published.

  python add_steps.py publish [--reject STEP_ID ...] [--reject CACHE_KEY:STEP_ID ...]
      -> inserts/replaces the reviewed steps in each guide, bumps that
         guide's content_version, and writes it. A rejected new step is
         left out; a rejected fix keeps the published version.

A new step whose claim prompt is identical across every guide it applies
to (true for steps that don't depend on the bucket or level) is generated
once and shared, instead of once per guide — same retrieved sources, so
the same content, at a fraction of the API cost.
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys
import time

from landfall_pipeline.config import DATA_DIR, GUIDE_OUTPUT_DIR
from landfall_pipeline.generation.embeddings import EmbeddingClient
from landfall_pipeline.generation.generator import StepGenerator
from landfall_pipeline.generation.retrieval_index import RetrievalIndex
from landfall_pipeline.generation.step_plans import build_step_plan
from landfall_pipeline.review.diff import diff_guides
from landfall_pipeline.store.publish import apply_review, load_previous_guide, next_content_version, write_guide
from landfall_pipeline.store.schema import BucketSignature, Step

PENDING_PATH = os.path.join(DATA_DIR, "pending_steps.json")
DIMENSIONS = ["entry_document", "biometrics", "medical_exam", "funds_evidence", "currency_corridor"]


def published_cache_keys() -> list[str]:
    return sorted(os.path.basename(p)[: -len(".json")] for p in glob.glob(os.path.join(GUIDE_OUTPUT_DIR, "*.json")))


def plan_for(cache_key: str) -> dict[str, tuple[str, str, int, str]]:
    signature_str, level = cache_key.rsplit("__", 1)
    bucket = BucketSignature(**dict(zip(DIMENSIONS, signature_str.split("-"))))
    return {entry[0]: entry for entry in build_step_plan(bucket, level)}


def generate(step_ids: list[str], fixes: list[str]) -> int:
    index = RetrievalIndex.load()
    if not index._items:
        print("No cached retrieval index found.")
        return 1
    generator = StepGenerator(index=index, embeddings=EmbeddingClient())
    keys = published_cache_keys()

    # Group guides by the exact (phase, offset, claim prompt) each new step
    # would be generated from; one generation per distinct group.
    jobs: dict[tuple[str, str, int, str], list[str]] = {}
    for step_id in step_ids:
        for key in keys:
            entry = plan_for(key).get(step_id)
            if entry is not None:
                jobs.setdefault(entry, []).append(key)
    for fix in fixes:
        key, step_id = fix.split(":", 1)
        entry = plan_for(key).get(step_id)
        if entry is None:
            print(f"  {fix}: step not in this guide's plan, skipping")
            continue
        jobs.setdefault(entry, []).append(key)

    pending = []
    for i, ((step_id, phase, offset_days, claim_prompt), job_keys) in enumerate(jobs.items()):
        if i > 0:
            time.sleep(21)  # Voyage free-tier rate limit (3 req/min), as elsewhere in the pipeline
        step = generator.generate_step(step_id, phase, offset_days, claim_prompt)
        print(f"  {step_id} x{len(job_keys)}: [{step.state}] {step.title!r} (confidence={step.confidence:.2f})")
        pending.append({"cache_keys": job_keys, "step": step.model_dump(mode="json")})

    with open(PENDING_PATH, "w") as f:
        json.dump(pending, f, indent=2)
    print(f"\nWrote {len(pending)} step(s) for review -> {PENDING_PATH}")
    return 0


def publish(rejections: list[str]) -> int:
    with open(PENDING_PATH) as f:
        pending = json.load(f)

    by_key: dict[str, list[Step]] = {}
    for item in pending:
        step = Step.model_validate(item["step"])
        for key in item["cache_keys"]:
            if step.id in rejections or f"{key}:{step.id}" in rejections:
                continue
            by_key.setdefault(key, []).append(step)

    for key, new_steps in sorted(by_key.items()):
        previous = load_previous_guide(key)
        if previous is None:
            print(f"  {key}: no published guide, skipping")
            continue
        steps = {s.id: s for s in previous.steps}
        for step in new_steps:
            steps[step.id] = step
        # Keep the plan's order, so the JSON reads in the same order the
        # pipeline would generate it from scratch.
        order = list(plan_for(key))
        ordered = sorted(steps.values(), key=lambda s: order.index(s.id) if s.id in order else len(order))
        current = previous.model_copy(update={"steps": ordered})

        diffs = diff_guides(previous, current)
        published = apply_review(current, diffs, {d.step_id: "approved" for d in diffs}, reviewed_by="product-owner")
        published = published.model_copy(update={"content_version": next_content_version(previous)})
        write_guide(published)
        changed = ", ".join(f"{d.step_id}({d.kind})" for d in diffs if d.kind != "unchanged")
        print(f"  {key}: v{previous.content_version} -> v{published.content_version}  {changed}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    gen = sub.add_parser("generate")
    gen.add_argument("--step-id", action="append", default=[], dest="step_ids")
    gen.add_argument("--fix", action="append", default=[], help="CACHE_KEY:STEP_ID to regenerate")
    pub = sub.add_parser("publish")
    pub.add_argument("--reject", action="append", default=[], help="STEP_ID or CACHE_KEY:STEP_ID to leave out")
    args = parser.parse_args()
    if args.command == "generate":
        return generate(args.step_ids, args.fix)
    return publish(args.reject)


if __name__ == "__main__":
    sys.exit(main())
