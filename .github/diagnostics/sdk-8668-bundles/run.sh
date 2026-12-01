#!/usr/bin/env bash
set -euo pipefail
umask 077
repo=miniExtensions/sdk
rid=1396673399
branch=codex/eight-8668-same-kit-ubuntu-bundles
producer=63dec05aa23c2b0e0445645a6f618441e45740f7
tree=ece56be6fdf30ab2e8e18cc7002ee8e3f4a5f08e
old=3fd48a72a44eafefe3ea7f482a5b6c2bc9511ef4
dir="$GITHUB_WORKSPACE/.github/diagnostics/sdk-8668-bundles"
root="$RUNNER_TEMP/sdk-8668-bundles-$GITHUB_RUN_ID-1"
zero=0000000000000000000000000000000000000000
kit=d956ebf25bc9216d270849cb473c7640c459c6e0fd6cfb6213f5f3178777c8fc
fail() { echo "SDK 8668: $*" >&2; exit 1; }
digest() { printf '%s  %s\n' "$1" "$2" | sha256sum --check --status; }

[[ "$GITHUB_REPOSITORY" == "$repo" && "$GITHUB_REPOSITORY_ID" == "$rid" && "$RUNNER_OS" == Linux &&
   "$GITHUB_EVENT_NAME" == push && "$GITHUB_REF" == "refs/heads/$branch" &&
   "$GITHUB_RUN_ATTEMPT" == 1 && "$GITHUB_RUN_ID" =~ ^[1-9][0-9]*$ &&
   "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ && "$(realpath -e "$RUNNER_TEMP")" == "$RUNNER_TEMP" ]] || fail 'Unexpected runner or event'
jq -e --arg sha "$GITHUB_SHA" --arg ref "$GITHUB_REF" --arg zero "$zero" --argjson repo "$rid" '
  .repository.id==$repo and .ref==$ref and .after==$sha and .before==$zero and
  .created==true and .deleted==false and .forced==false' "$GITHUB_EVENT_PATH" >/dev/null
[[ "$(git rev-list --parents -n 1 HEAD)" == "$GITHUB_SHA $producer" &&
   "$(git rev-parse "$producer^{tree}")" == "$tree" ]] || fail 'Unexpected parent or tree'

owner() { [[ -d "$root" && ! -L "$root" && "$(realpath -e "$root")" == "$root" && "$(<"$root/owner")" == "$GITHUB_SHA $GITHUB_RUN_ID" ]]; }
preflight() {
    local prefix=.github/diagnostics/sdk-8668-bundles expected
    expected=$( { for f in build.mjs common.mjs recipes.json reader.patch react18-lock.json react19-lock.json run.sh pack.mjs verify.mjs; do printf 'A\t%s/%s\n' "$prefix" "$f"; done
                  printf 'A\t.github/workflows/sdk-8668-same-kit-ubuntu.yml\n'; } | LC_ALL=C sort )
    [[ "$(git diff --name-status --no-renames "$producer" HEAD | LC_ALL=C sort)" == "$expected" ]] || fail 'Unapproved diagnostic paths'
    digest 12147d3285410e84512bd40430181ceb92a3690870ce23f5489e29bbba9abb03 "$dir/reader.patch"
    [[ "$(node --version)" == v24.22.3 && "$(npm --version)" == 11.19.1 && "$(uname -m)" == x86_64 ]] || fail 'Expected Linux x86_64, Node 24.22.3 and npm 11.19.1'
    mkdir -- "$root"
    printf '%s %s\n' "$GITHUB_SHA" "$GITHUB_RUN_ID" > "$root/owner"
    mkdir -- "$root/admitted" "$root/downloads"
}
run_admission() {
    gh api "repos/$repo/actions/runs/$1/attempts/1" |
      jq -e --argjson id "$1" --arg head "$2" --arg branch "$3" --arg conclusion "$4" --argjson repo "$rid" '
        .id==$id and .repository.id==$repo and .head_repository.id==$repo and .run_attempt==1 and
        .event=="push" and .head_branch==$branch and .head_sha==$head and .status=="completed" and .conclusion==$conclusion' >/dev/null
}
artifact() {
    local id=$1 name=$2 sha=$3 size=$4 run=$5 head=$6 branch=$7 zip="$root/downloads/$1.zip"
    gh api "repos/$repo/actions/artifacts/$id" | jq -e --argjson id "$id" --arg name "$name" --arg digest "sha256:$sha" \
        --argjson size "$size" --argjson run "$run" --arg head "$head" --arg branch "$branch" --argjson repo "$rid" '
        .id==$id and .name==$name and .expired==false and .size_in_bytes==$size and .digest==$digest and
        .workflow_run.id==$run and .workflow_run.head_sha==$head and .workflow_run.head_branch==$branch and
        .workflow_run.repository_id==$repo and .workflow_run.head_repository_id==$repo' >/dev/null
    gh api "repos/$repo/actions/artifacts/$id/zip" > "$zip"
    [[ "$(stat -c%s "$zip")" == "$size" ]]
    digest "$sha" "$zip"
    jq -nc --arg id "$id" --arg run "$run" --arg head "$head" --arg branch "$branch" --arg name "$name" --argjson size "$size" --arg digest "$sha" \
      '{id:$id,run:$run,attempt:1,head:$head,branch:$branch,name:$name,bytes:$size,zipSha256:$digest}' >> "$root/admitted/artifacts.jsonl"
}
member() {
    local zip="$root/downloads/$1.zip" name=$2
    [[ "$(unzip -Z1 "$zip" | grep -Fxc "$name")" == 1 ]]
    unzip -p "$zip" "$name" > "$root/admitted/$3"
}
inputs() {
    owner
    run_admission 46506052094 "$producer" main success
    run_admission 46539685522 "$old" codex/eight-8668-same-kit-ubuntu-socket failure
    artifact 15425055228 sdk-tested-customer-kit-node-24-attempt-1 884058b7b0f6011b08cb8cb8f422242fc623cafb6e01fd019c9a2fa45808945c 6388050 46506052094 "$producer" main
    artifact 15423194863 sdk-synthetic-browser-proof-node-24-attempt-1 bf5d049a139156fb2db96824c8cb8ab9f0ff2f3c0d465c280d8c1c474f4cf3f2 6266595 46506052094 "$producer" main
    artifact 15425340163 sdk-native-browser-results-attempt-1 45044187561b97ac79795f7d088da7bdafc54c45f59f45c83ee3c6572ceeb2da 71559121 46506052094 "$producer" main
    artifact 15436742688 sdk-8668-same-kit-46539685522-attempt-1 b8c4b5daf6de42765a874b6564dc60a0f0ea93eb825dbe5c23ef22db4d1f8d9f 32910550 46539685522 "$old" codex/eight-8668-same-kit-ubuntu-socket
    member 15425055228 miniextensions-sdk-0.1.0-alpha.0.tgz sdk.tgz
    member 15425055228 artifact-receipt.json kit.json
    member 15423194863 manifest.json proof.json
    digest "$kit" "$root/admitted/sdk.tgz"
    digest 7bdf8643dd84108bf15423a76b60e23d65bd50376aeb5bfea3597677de310393 "$root/admitted/proof.json"
    jq -e --arg source "$producer" --arg tree "$tree" --arg kit "$kit" '
      .package.sha256==$kit and .source.commit==$source and .source.tree==$tree and .ci.runId=="46506052094"
      and .ci.runAttempt=="1" and .ci.repository=="miniExtensions/sdk" and .verification.outcome=="passed"' "$root/admitted/kit.json" >/dev/null
    for lane in react18 react19; do
        member 15425340163 "sdk-native-browser-results/$lane/native-receipt.json" "reference-$lane.json"
        for arm in baseline candidate; do
            member 15436742688 "$arm/$lane/native-receipt.json" "$arm-$lane.json"
        done
    done
    chmod -R a-w "$root/admitted"
}
tool_archive() {
    local url=$1 sri=$2 name=$3 dest="$root/tools/node_modules/$3"
    local tar="$root/downloads/$4.tgz"
    curl --fail --silent --show-error --proto '=https' "$url" -o "$tar"
    [[ "sha512-$(openssl dgst -sha512 -binary "$tar" | openssl base64 -A)" == "$sri" ]]
    grep -Fq "$sri" "$GITHUB_WORKSPACE/pnpm-lock.yaml"
    mkdir -p "$dest"
    tar -xzf "$tar" --strip-components=1 -C "$dest"
}
setup() {
    owner
    # Only esbuild and its Linux binary. No full development install or install lifecycle.
    tool_archive https://registry.npmjs.org/esbuild/-/esbuild-0.25.10.tgz sha512-9RiGKvCwaqxO2owP61uQ4BgNborAQskMR6QusfWzQqv7AZOg5oGehdY2pRJMTKuwxd1IDBP4rSbI5lHzU7SMsQ== esbuild js
    tool_archive https://registry.npmjs.org/@esbuild/linux-x64/-/linux-x64-0.25.10.tgz sha512-QSX81KhFoZGwenVyPoberggdW1nrQZSvfVDAIUXr3WqLRZGZqWk/P4T8p2SP+de2Sr5HPcvjhcJzEiulKgnxtA== @esbuild/linux-x64 linux
    local exe="$root/tools/node_modules/@esbuild/linux-x64/bin/esbuild"
    [[ "$("$exe" --version)" == 0.25.10 ]]
    local binsha nodesha
    binsha=$(sha256sum "$exe" | cut -d' ' -f1)
    nodesha=$(sha256sum "$(command -v node)" | cut -d' ' -f1)
    jq -n --slurpfile artifacts "$root/admitted/artifacts.jsonl" --arg sha "$GITHUB_SHA" --arg run "$GITHUB_RUN_ID" --arg image "$ImageVersion" \
      --arg os "$ImageOS" --arg arch "$(uname -m)" --arg kernel "$(uname -r)" --arg node "$(node -v)" \
      --arg nodesha "$nodesha" --arg npm "$(npm --version)" --arg es "$binsha" \
      '{admittedArtifacts:$artifacts,sha:$sha,run:$run,attempt:1,image:$image,os:$os,architecture:$arch,kernel:$kernel,node:$node,nodeBinarySha256:$nodesha,npm:$npm,esbuild:"0.25.10",esbuildBinarySha256:$es,
      kitArtifact:15425055228,proofArtifact:15423194863,referenceArtifact:15425340163,previousDiagnosticArtifact:15436742688}' > "$root/execution.json"
    for arm in baseline candidate; do
        mkdir -p "$root/source/$arm"
        git archive "$producer" scripts | tar -x -C "$root/source/$arm"
    done
    (cd "$root/source/candidate"; git apply --check "$dir/reader.patch"; git apply "$dir/reader.patch")
    digest c59ba14ae12a0ad69bbe7b6a72079e57b365f4197b6d4e236c0df189a625680b "$root/source/baseline/scripts/package-checks.mjs"
    digest 04c62e80a52c70d364664d2b54cb32fa319f01257669b4345e2ccd93a62e477d "$root/source/candidate/scripts/package-checks.mjs"
}
build() {
    owner
    local arm=$1 lane=$2
    [[ "$arm" == baseline || "$arm" == candidate ]]
    [[ "$lane" == react18 || "$lane" == react19 ]]
    local c="$root/consumers/$arm/$lane"
    mkdir -p "$(dirname "$c")"
    mkdir "$c"
    cp "$dir/$lane-lock.json" "$c/package-lock.json"
    jq '.packages[""] + {private:true,type:"module"}' "$c/package-lock.json" > "$c/package.json"
    # Both SDK locator entries point to the admitted local tarball. All other entries
    # must be integrity-pinned public npm tarballs, even before npm is allowed to resolve them.
    node --input-type=module - "$dir/recipes.json" "$lane" "$c/package-lock.json" <<'JS'
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [spec,lane,lock]=process.argv.slice(2),bytes=readFileSync(lock),data=JSON.parse(bytes);
assert.equal(createHash('sha256').update(bytes).digest('hex'),JSON.parse(readFileSync(spec)).lanes[lane].lock);
for(const [key,pkg] of Object.entries(data.packages)){
    if(!key) { assert.equal(pkg.dependencies['@miniextensions/sdk'],'file:./sdk.tgz');continue; }
    assert.match(pkg.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/);
    if(key==='node_modules/@miniextensions/sdk') {assert.equal(pkg.resolved,'file:./sdk.tgz');continue;}
    const url=new URL(pkg.resolved);
    assert(url.origin==='https://registry.npmjs.org' && !url.search && !url.hash && !url.username && !url.password);
    assert(!/playwright|puppeteer|chromium|chrome-headless/i.test(key));
}
JS
    cp "$root/admitted/sdk.tgz" "$c/sdk.tgz"
    (cd "$c"; npm ci --ignore-scripts --strict-peer-deps --no-audit --no-fund --registry=https://registry.npmjs.org --cache "$root/npm-cache")
    cmp "$dir/$lane-lock.json" "$c/package-lock.json"
    ESBUILD_BINARY_PATH="$root/tools/node_modules/@esbuild/linux-x64/bin/esbuild" node "$dir/build.mjs" "$root" "$arm" "$lane"
}
cleanup() {
    if [[ ! -e "$root" ]]; then return; fi
    owner
    for f in downloads admitted source consumers captures tools npm-cache payload; do
        local item="$root/$f"
        if [[ -d "$item" ]]; then
            [[ ! -L "$item" && "$(realpath -e "$item")" == "$item" ]]
            chmod -R u+w -- "$item"
            rm -rf -- "$item"
        fi
        [[ ! -e "$item" && ! -L "$item" ]]
    done
}
case "$1" in
    preflight|inputs|setup|cleanup) "$1" ;;
    build) build "$2" "$3" ;;
    verify) owner; node "$dir/verify.mjs" "$root" ;;
    pack) owner; node "$dir/pack.mjs" "$root" ;;
    *) fail 'Unknown command' ;;
esac
