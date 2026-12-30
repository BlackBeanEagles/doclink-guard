# DocLink Guard

**Keep old documentation links pointing at the same section.** A new `### Features` heading at the top of a changelog can send an existing `#features` bookmark to a different release. Both links still resolve. DocLink Guard compares the published anchor targets with the proposed merge and flags the changed destinations.

[Try the offline demo](https://github.com/BlackBeanEagles/doclink-guard/releases/download/v0.1.0/DocLink-Guard.html) by downloading and opening the HTML file. Select **New release**, compare the two destinations, then choose **Apply repair**. Try your own Markdown locally. The browser uses the same comparison code as the Check.

![Two bookmarks landing on the wrong release](demo/preview.png)

## Install on Chainguard Checks

1. Copy the `doclink-guard/` directory, including its bundled parser and licenses, into your repo root.
2. For a repo without Checks, copy `.chainguard/ci.yaml` into the same location. If you already use `.chainguard/ci.yaml`, add `git` and `nodejs-22` to its environment packages and merge in the `doclink-guard` check. If you use the `.chainguard/ci/` layout, add the check to a workflow with an environment that declares those packages.
3. Run `chainctl checks validate .`. Push to a GitHub repo connected to Chainguard Checks and open a pull request. The Check reads `CHAINGUARD_BASE_REVISION` and compares it with the proposed merge at `HEAD`.

The Check runs with Git, Node.js, and the committed parser bundle. The Check declares no network egress and needs no token, npm install, or docs build. See the [Chainguard configuration reference](https://www.chainguard.dev/docs/chainguard/checks/configuration).

## Run locally

```sh
node doclink-guard/check.mjs --base HEAD~1
node doclink-guard/check.mjs --base BASE_COMMIT --head PROPOSED_COMMIT
```

Run from the target repo. Use the absolute path to `check.mjs` if comparing a separate checkout. Exit codes are **0** for pass, **1** for anchor findings, and **2** for setup or Git errors. Checks receives file-and-line annotations. The first 40 findings appear as annotations, followed by the full count.

## What it checks

- A known anchor goes missing from a modified file. Keep the heading or add a standalone `<a name="old-fragment"></a>` at the replacement section.
- A fragment still resolves somewhere else. The Check requires a unique surviving match for the original section by heading hierarchy and unchanged immediate Markdown body. The annotation names the old and new locations and gives the current line of the original section.
- A formerly unambiguous anchor acquires a second definition.

The current release checks modified `.md` files at the same path, top-level GitHub-style Markdown headings, and standalone custom anchors. File moves and deletions, MDX, site-generator redirects, and custom IDs embedded in other HTML are outside this version. A retarget can escape detection if the original section is rewritten or if the surviving match is ambiguous. The Check uses Markdown-it and GitHub Slugger locally, so uncommon GitHub renderer extensions may differ.

## Tests and evidence

```sh
npm test
node scripts/prove.mjs --lychee /path/to/lychee
npm ci
node scripts/build-demo.mjs
```

The test suite uses the bundled parser. To rebuild it, run `npm ci` and `npm run build` from the project root. Third-party license text ships alongside the bundle.

[Read the Lychee comparison and public commit replay](EVIDENCE.md).

The rehearsal deliberately prepends a release to [the example changelog](demo/CHANGELOG.md). Both [saved bookmarks](demo/bookmarks.md) survive but change destinations until the newly added heading includes its release version.
