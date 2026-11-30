#!/usr/bin/env bash
set -euo pipefail

readonly repo=miniExtensions/sdk
readonly repo_id=1396673399
readonly ref=refs/heads/codex/eight-8668-same-kit-ubuntu-socket
readonly zero=0000000000000000000000000000000000000000
readonly producer=63dec05aa23c2b0e0445645a6f618441e45740f7
readonly producer_tree=ece56be6fdf30ab2e8e18cc7002ee8e3f4a5f08e
readonly producer_run=46506052094
readonly cutoff=2026-11-28T20:26:09.672Z
readonly scripts=.github/diagnostics/sdk-8668
readonly workflow=.github/workflows/sdk-8668-same-kit-ubuntu.yml
readonly reader=scripts/package-checks.mjs
readonly chrome=/opt/google/chrome/chrome
readonly kit_digest=d956ebf25bc9216d270849cb473c7640c459c6e0fd6cfb6213f5f3178777c8fc
readonly proof_digest=7bdf8643dd84108bf15423a76b60e23d65bd50376aeb5bfea3597677de310393
readonly patch_digest=12147d3285410e84512bd40430181ceb92a3690870ce23f5489e29bbba9abb03
readonly baseline_digest=c59ba14ae12a0ad69bbe7b6a72079e57b365f4197b6d4e236c0df189a625680b
readonly candidate_digest=04c62e80a52c70d364664d2b54cb32fa319f01257669b4345e2ccd93a62e477d

fail() {
    printf 'SDK 8668: %s\n' "$*" >&2
    exit 1
}

check_event() {
    [[ "$GITHUB_REPOSITORY" == "$repo" && "$GITHUB_REPOSITORY_ID" == "$repo_id" &&
        "$GITHUB_EVENT_NAME" == push && "$GITHUB_REF" == "$ref" &&
        "$GITHUB_RUN_ATTEMPT" == 1 && "$GITHUB_RUN_ID" =~ ^[1-9][0-9]*$ &&
        "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]] || fail 'Expected the first creation push on the owned branch'
    node --input-type=module - "$GITHUB_EVENT_PATH" "$GITHUB_SHA" "$ref" "$zero" "$repo_id" <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const [eventFile, sha, ref, zero, repoId] = process.argv.slice(2);
const event = JSON.parse(readFileSync(eventFile, 'utf8'));
assert.equal(event.repository.id, Number(repoId));
assert.equal(event.ref, ref);
assert.equal(event.created, true);
assert.equal(event.deleted, false);
assert.equal(event.forced, false);
assert.equal(event.before, zero);
assert.equal(event.after, sha);
JS
}

digest() {
    local sum
    sum=$(sha256sum -- "$2") || fail "Could not hash $2"
    [[ "${sum%% *}" == "$1" ]] || fail "SHA-256 mismatch for $2"
}

reader_variant() {
    local variant=$1 expected actual
    case "$variant" in
        baseline) expected=$baseline_digest ;;
        candidate) expected=$candidate_digest ;;
        *) fail "Unknown variant $variant" ;;
    esac
    digest "$expected" "$reader"
    actual=$(git status --porcelain --untracked-files=no)
    if [[ "$variant" == baseline ]]; then
        [[ -z "$actual" ]] || fail 'Baseline checkout is dirty'
    else
        [[ "$actual" == " M $reader" ]] || fail 'Candidate differs by more than the reader'
    fi
}

arm_scratch() {
    case "$1" in
        baseline) printf '%s/b' "$root" ;;
        candidate) printf '%s/c' "$root" ;;
        *) fail "Unknown variant $1" ;;
    esac
}

socket_budget() {
    local LC_ALL=C scratch lane variant socket bytes
    [[ "$RUNNER_TEMP" == /* ]] || fail "Expected an absolute Linux runner temp path"
    # The pinned Chrome uses this branded mkdtemp pattern under lane TMPDIR.
    # Linux sun_path has 108 bytes including the terminating NUL.
    for variant in baseline candidate; do
        scratch=$(arm_scratch "$variant")
        for lane in react19 react18; do
            socket="$scratch/$lane/com.google.Chrome.XXXXXX/SingletonSocket"
            bytes=${#socket}
            printf 'Chrome SingletonSocket %s/%s: %s/107 bytes (%s)\n' "$variant" "$lane" "$bytes" "$socket"
            (( bytes <= 107 )) || fail "Chrome SingletonSocket path exceeds the 107-byte Linux limit"
        done
    done
}

preflight() {
    [[ "$(uname -s)" == Linux && "$RUNNER_OS" == Linux &&
        "$RUNNER_TEMP" == /* && ! -L "$RUNNER_TEMP" &&
        "$(realpath -e -- "$RUNNER_TEMP")" == "$RUNNER_TEMP" ]] || fail 'Expected the hosted Linux runner temp area'
    [[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" &&
        "$(git rev-parse HEAD^)" == "$producer" &&
        "$(git rev-list --parents -n 1 HEAD)" == "$GITHUB_SHA $producer" &&
        "$(git rev-parse "$producer^{tree}")" == "$producer_tree" ]] || fail 'Diagnostic commit does not parent the exact producer'
    local expected
    expected=$(printf 'A\t%s\n' "$scripts/reader.patch" "$scripts/run.sh" "$scripts/verify.mjs" "$workflow" | LC_ALL=C sort)
    [[ "$(git diff --name-status --no-renames "$producer" HEAD | LC_ALL=C sort)" == "$expected" ]] ||
        fail 'Diagnostic commit must add only its four files'
    reader_variant baseline
    digest "$patch_digest" "$scripts/reader.patch"
    git apply --check "$scripts/reader.patch"
    [[ "$(node --version)" == v24.22.3 ]] || fail 'Expected Node 24.22.3'
    [[ -x "$chrome" ]] || fail "Chrome absent at $chrome"
    "$chrome" --version | grep -Eq '^Google Chrome 158\.0\.8127\.36[[:space:]]*$' || fail 'Expected Chrome 158.0.8127.36'
    socket_budget
    mkdir -m 700 -- "$root"
    mkdir -- "$results" "$root/inputs"
    sha256sum -- "$chrome" > "$results/chrome.sha256"
    node --input-type=module - "$chrome" > "$results/execution.json" <<'JS'
import { availableParallelism, release, totalmem } from 'node:os';
import { execFileSync } from 'node:child_process';

const [chrome] = process.argv.slice(2);
const env = process.env;
console.log(JSON.stringify({
    repository: env.GITHUB_REPOSITORY,
    event: env.GITHUB_EVENT_NAME,
    ref: env.GITHUB_REF,
    sha: env.GITHUB_SHA,
    run: env.GITHUB_RUN_ID,
    attempt: env.GITHUB_RUN_ATTEMPT,
    runner: env.RUNNER_NAME,
    imageOS: env.ImageOS,
    imageVersion: env.ImageVersion,
    kernel: release(),
    availableParallelism: availableParallelism(),
    memoryBytes: totalmem(),
    node: process.version,
    chromium: execFileSync(chrome, ['--version'], { encoding: 'utf8' }).trim(),
    startedUtc: new Date().toISOString(),
}, null, 2));
JS
}

artifact() {
    local id=$1 name=$2 zip_sha=$3 target="$root/inputs/$1.zip"
    gh api "repos/$repo/actions/artifacts/$id" |
        jq -e --argjson id "$id" --arg name "$name" --arg sha "sha256:$zip_sha" \
            --argjson run "$producer_run" --argjson repo "$repo_id" --arg head "$producer" '
        .id == $id and .name == $name and .digest == $sha and .expired == false
        and .workflow_run.id == $run and .workflow_run.repository_id == $repo
        and .workflow_run.head_repository_id == $repo and .workflow_run.head_branch == "main"
        and .workflow_run.head_sha == $head' >/dev/null
    gh api "repos/$repo/actions/artifacts/$id/zip" > "$target"
    digest "$zip_sha" "$target"
}

input_inventory() {
    find "$root/inputs" -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum --
}

check_inputs() {
    [[ -z "$(find "$root/inputs" -type l -print -quit)" ]] || fail 'Input symlink found'
    input_inventory | diff -u -- "$results/inputs.sha256" -
}

inputs() {
    gh api "repos/$repo/actions/runs/$producer_run/attempts/1" |
        jq -e --argjson run "$producer_run" --arg source "$producer" --argjson repo "$repo_id" '
        .id == $run and .run_attempt == 1 and .status == "completed" and .conclusion == "success"
        and .event == "push" and .head_branch == "main" and .head_sha == $source and .repository.id == $repo' >/dev/null
    artifact 15425055228 sdk-tested-customer-kit-node-24-attempt-1 \
        884058b7b0f6011b08cb8cb8f422242fc623cafb6e01fd019c9a2fa45808945c
    artifact 15423194863 sdk-synthetic-browser-proof-node-24-attempt-1 \
        bf5d049a139156fb2db96824c8cb8ab9f0ff2f3c0d465c280d8c1c474f4cf3f2
    artifact 15425340163 sdk-native-browser-results-attempt-1 \
        45044187561b97ac79795f7d088da7bdafc54c45f59f45c83ee3c6572ceeb2da
    unzip -q "$root/inputs/15425055228.zip" -d "$root/inputs/kit"
    unzip -q "$root/inputs/15423194863.zip" -d "$root/inputs/proof"
    unzip -q "$root/inputs/15425340163.zip" 'sdk-native-browser-results/react18/*' \
        'sdk-native-browser-results/react19/*' -d "$root/inputs"
    mv -- "$root/inputs/sdk-native-browser-results" "$results/reference"
    [[ -z "$(find "$root/inputs" "$results/reference" -type l -print -quit)" ]] || fail 'Retained archive contains a symlink'
    digest "$kit_digest" "$root/inputs/kit/miniextensions-sdk-0.1.0-alpha.0.tgz"
    digest "$proof_digest" "$root/inputs/proof/manifest.json"
    chmod -R a-w -- "$root/inputs" "$results/reference"
    input_inventory > "$results/inputs.sha256"
}

stores() {
    local installed variant arm_store
    installed=$(pnpm store path)
    [[ "$installed" == /* && -d "$installed" && ! -L "$installed" ]] || fail "Frozen tooling store missing"
    for variant in baseline candidate; do
        [[ ! -e "$root/$variant-store" && ! -L "$root/$variant-store" ]] || fail "Arm store already exists"
        arm_store=$(env npm_config_store_dir="$root/$variant-store" pnpm store path)
        [[ "$arm_store" == "$root/$variant-store/"* && ! -e "$arm_store" ]] || fail "pnpm did not select the arm store"
        mkdir -p -- "$arm_store"
        cp -a --reflink=auto -- "$installed/." "$arm_store/"
    done
    diff -qr -- "$root/baseline-store" "$root/candidate-store"
}

controls() {
    local variant=$1
    case "$variant" in
        baseline) ;;
        candidate)
            reader_variant baseline
            digest "$patch_digest" "$scripts/reader.patch"
            git apply --check "$scripts/reader.patch"
            git apply "$scripts/reader.patch"
            ;;
        *) fail "Unknown variant $variant" ;;
    esac
    reader_variant "$variant"
    check_inputs
    node --test --test-name-pattern='^(archive reader|warm archive reads|indexes regular USTAR files|keeps tar behavior for unsupported archives)' \
        scripts/package-checks.test.mjs scripts/check-native-browser-pair.test.mjs \
        2>&1 | tee "$results/$variant-controls.log"
}

token() {
    printf '%s' "sdk-8668:$GITHUB_RUN_ID:$GITHUB_RUN_ATTEMPT:$1"
}

pair() {
    local variant=$1 scratch
    scratch=$(arm_scratch "$variant")
    reader_variant "$variant"
    sha256sum --status -c "$results/chrome.sha256"
    [[ "$(pnpm --version)" == 10.28.2 &&
        "$(node -p 'require("playwright/package.json").version')" == 1.64.0 ]] ||
        fail 'Unexpected frozen tool versions'
    [[ ! -e "$scratch" && ! -L "$scratch" && ! -e "$results/$variant" &&
        ! -e "$results/$variant.log" ]] || fail 'Arm paths must be new'
    printf 'Started %s at %s\n' "$variant" "$(date -u +%FT%TZ)" | tee "$results/$variant-status.log"
    env npm_config_store_dir="$root/$variant-store" \
        SDK_8668_ARM_TOKEN="$(token "$variant")" npm_config_before="$cutoff" \
        SDK_NATIVE_PACKAGE_DIR="$root/inputs/kit" SDK_NATIVE_PROOF_DIR="$root/inputs/proof" \
        SDK_NATIVE_RESULT_DIR="$results/$variant" SDK_NATIVE_SCRATCH_DIR="$scratch" \
        SDK_NATIVE_CHROMIUM="$chrome" \
        /usr/bin/time -o "$results/$variant-time.txt" -f '%e' \
        node --input-type=module - "$producer" "$producer_run" 2>&1 <<'JS' | tee "$results/$variant.log"
import { checkNativeBrowserPair } from './scripts/check-native-browser-pair.mjs';

const [source, run] = process.argv.slice(2);
const env = { ...process.env };
// Input verification reads these fields. The lane launch spreads only enumerable keys.
Object.defineProperties(env, {
    GITHUB_SHA: { value: source, enumerable: false },
    GITHUB_RUN_ID: { value: run, enumerable: false },
    GITHUB_RUN_ATTEMPT: { value: '1', enumerable: false },
});
await checkNativeBrowserPair({ env });
JS
    printf 'Completed %s at %s\n' "$variant" "$(date -u +%FT%TZ)" >> "$results/$variant-status.log"
}

owned() {
    local path=$1 marker=$2
    [[ -O "$path" && -r "$path" ]] && grep -zFxq -- "$marker" "$path" 2>/dev/null
}

signal_arm() {
    local marker=$1 signal=$2 path pid
    for path in /proc/[0-9]*/environ; do
        if owned "$path" "$marker"; then
            pid=${path#/proc/}
            pid=${pid%/environ}
            printf '%s\n' "$pid"
            if [[ "$signal" != scan ]]; then
                if owned "$path" "$marker"; then
                    kill -s "$signal" "$pid" 2>/dev/null || true
                fi
            fi
        fi
    done
}

cleanup() {
    local variant=$1 marker="SDK_8668_ARM_TOKEN=$(token "$1")"
    local scratch store="$root/$variant-store" pids status=normal
    scratch=$(arm_scratch "$variant")
    [[ "$root" == "$RUNNER_TEMP/sdk-8668-$GITHUB_RUN_ID-1" &&
        -d "$root" && ! -L "$root" && "$(realpath -e -- "$root")" == "$root" ]] || fail 'Refuse cleanup outside this run'
    pids=$(signal_arm "$marker" TERM)
    if [[ -n "$pids" ]]; then
        status=recovered
        sleep 2
        signal_arm "$marker" KILL >/dev/null
        sleep 1
    fi
    [[ -z "$(signal_arm "$marker" scan)" ]] || fail "Owned processes remain for $variant"
    if [[ -e "$scratch" || -L "$scratch" ]]; then
        status=recovered
        [[ -d "$scratch" && ! -L "$scratch" && "$(realpath -e -- "$scratch")" == "$scratch" ]] ||
            fail "Unsafe scratch path: $scratch"
        rm -rf -- "$scratch"
    fi
    if [[ -e "$store" || -L "$store" ]]; then
        [[ -d "$store" && ! -L "$store" && "$(realpath -e -- "$store")" == "$store" ]] ||
            fail "Unsafe store path: $store"
        rm -rf -- "$store"
    fi
    [[ ! -e "$scratch" && ! -L "$scratch" && ! -e "$store" && ! -L "$store" ]] ||
        fail "Scratch or store remains for $variant"
    printf '%s\n' "$status" > "$results/$variant-cleanup.txt"
}

compare() {
    check_inputs
    sha256sum --status -c "$results/chrome.sha256"
    printf '%s\n' "baseline=$BASELINE_OUTCOME baseline_cleanup=$BASELINE_CLEANUP" \
        "candidate=$CANDIDATE_OUTCOME candidate_cleanup=$CANDIDATE_CLEANUP" > "$results/outcomes.txt"
    [[ "$BASELINE_OUTCOME" == success && "$BASELINE_CLEANUP" == success &&
        "$CANDIDATE_OUTCOME" == success && "$CANDIDATE_CLEANUP" == success ]] ||
        fail 'Paired workflow steps did not all succeed'
    [[ "$(< "$results/baseline-cleanup.txt")" == normal &&
        "$(< "$results/candidate-cleanup.txt")" == normal ]] || fail 'An arm required cleanup intervention'
    reader_variant candidate
    node "$scripts/verify.mjs" "$results" > "$results/.comparison.json"
    mv -- "$results/.comparison.json" "$results/comparison.json"
    cat -- "$results/comparison.json"
}

check_event
if [[ "${1:-}" == gate ]]; then
    exit 0
fi
readonly root="$RUNNER_TEMP/sdk-8668-$GITHUB_RUN_ID-1"
readonly results="$root/results"

case "${1:-}" in
    preflight) preflight ;;
    socket-budget) socket_budget ;;
    inputs) inputs ;;
    stores) stores ;;
    controls|pair|cleanup)
        [[ "${2:-}" == baseline || "${2:-}" == candidate ]] || fail 'Expected baseline or candidate'
        "$1" "$2"
        ;;
    compare) compare ;;
    *) fail 'Unknown diagnostic step' ;;
esac
