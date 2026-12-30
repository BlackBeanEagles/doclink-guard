# Verification

## Controlled comparison

The fixture publishes links to the Features sections for v2.2 and v2.1. A later commit inserts a v2.3 section that also uses the heading Features. The repair changes that newly inserted heading to Features in v2.3.

| Case | Lychee 0.25.0 | DocLink Guard |
| --- | --- | --- |
| Two existing fragments reach the wrong releases | Exit 0, two links OK | Exit 1, two retargeted fragments |
| Negative control with one missing fragment | Exit 2, cannot find fragment | Lychee-only control |
| v2.3 heading made distinct | Exit 0, two links OK | Exit 0, zero anchor regressions |

Lychee ran offline with `--include-fragments=anchor-only`. The negative control verifies that it was checking fragments. See [Lychee’s fragment-checking documentation](https://lychee.cli.rs/recipes/anchors/).

```sh
node scripts/prove.mjs --lychee /path/to/lychee
```

## Public repository replay

The release-please [17.13.0 release PR](https://github.com/googleapis/release-please/pull/3002) prepended sections titled Features and Bug Fixes. In GitHub’s table of contents at the two immutable revisions, both fragments are present and their parent release headings change.

| Fragment | Before | After |
| --- | --- | --- |
| `#features` | [17.12.0 Features](https://github.com/googleapis/release-please/blob/7743716e0629c068b31da10b258ba50efa038cb9/CHANGELOG.md#features) | [17.13.0 Features](https://github.com/googleapis/release-please/blob/68c66bcecbfc583ce1106d40d74ea09960b1d764/CHANGELOG.md#features) |
| `#bug-fixes` | [17.12.1 Bug Fixes](https://github.com/googleapis/release-please/blob/7743716e0629c068b31da10b258ba50efa038cb9/CHANGELOG.md#bug-fixes) | [17.13.0 Bug Fixes](https://github.com/googleapis/release-please/blob/68c66bcecbfc583ce1106d40d74ea09960b1d764/CHANGELOG.md#bug-fixes) |

**Two new headings shifted 435 distinct anchor destinations** in this replay. DocLink Guard flagged 175 Features fragments and 260 Bug Fixes fragments, including their numbered variants. The count measures destinations. The number of people using these bookmarks is unknown.

### How the numbers were checked

The [release commit](https://github.com/googleapis/release-please/commit/68c66bcecbfc583ce1106d40d74ea09960b1d764) inserted 13 lines after line 6. The rest of the changelog was identical. All 435 of the original headings that the Check identified survived exactly 13 lines below their previous positions.

- **363** fragments changed their heading paths in GitHub’s table of contents. Comparing each fragment’s hierarchy across the two revisions independently confirmed those changes.
- **72** fragments kept the same heading path but reached a different section under it. For example, the old [Bug Fixes section at line 1314](https://github.com/googleapis/release-please/blob/7743716e0629c068b31da10b258ba50efa038cb9/CHANGELOG.md?plain=1#L1314) survives at [line 1327](https://github.com/googleapis/release-please/blob/68c66bcecbfc583ce1106d40d74ea09960b1d764/CHANGELOG.md?plain=1#L1327). The same `#bug-fixes-113` bookmark now reaches [line 1320](https://github.com/googleapis/release-please/blob/68c66bcecbfc583ce1106d40d74ea09960b1d764/CHANGELOG.md?plain=1#L1320). The intervening version heading also uses level 3, so the two Bug Fixes sections share the same level 2 parent. Their body text distinguishes them.

The replay checked each section's immediate text and hierarchy for a unique surviving match. The CLI caps visible annotations at 40 and reports the full count. Changing only the newly inserted headings to `### Features in 17.13.0` and `### Bug Fixes in 17.13.0` reduced the total to zero.

To reproduce from the DocLink Guard project, set `guard` to the full path of `doclink-guard/check.mjs`. This example uses a POSIX shell and creates a temporary local Git repository.

```sh
guard="$PWD/doclink-guard/check.mjs"
replay="$(mktemp -d)"
git -C "$replay" init -q
git -C "$replay" fetch --no-tags --depth=2 \
  https://github.com/googleapis/release-please.git 68c66bcecbfc583ce1106d40d74ea09960b1d764
cd "$replay"
node "$guard" --base 'FETCH_HEAD^' --head FETCH_HEAD
```

Expect exit 1 and 435 findings. To verify the repair in the same temporary repository, run the following commands. They create one local commit using your configured Git identity.

```sh
git checkout --detach FETCH_HEAD
node --input-type=module <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs';
const path = 'CHANGELOG.md';
const revised = readFileSync(path, 'utf8')
  .replace(/^### Features$/m, '### Features in 17.13.0')
  .replace(/^### Bug Fixes$/m, '### Bug Fixes in 17.13.0');
writeFileSync(path, revised);
NODE
git diff -- CHANGELOG.md
git commit -m 'Give the two new headings distinct names' -- CHANGELOG.md
node "$guard" --base 'FETCH_HEAD^' --head HEAD
```

The replay also passed the installation check. Copying only `.chainguard/` and `doclink-guard/` into the release-please checkout was enough for Chainguard validation and for the original commit to fail and the repaired commit to pass. The replay ran locally without upstream changes.

## Chainguard validation

`chainctl` 0.2.435 accepted the configuration. `chainctl checks explain` identified one presubmit Check that runs `node doclink-guard/check.mjs` with Git and Node.js 22. The local tests cover the platform’s base-revision environment variable. A hosted microVM run on an owned GitHub pull request is a separate verification step.
