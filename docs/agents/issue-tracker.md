# Issue tracker: GitHub Issues

Issues and specs for this repo live in GitHub Issues on `jiricmi/car-battery-pricing`. Use the `gh` CLI for all operations. Write everything in English.

## Conventions

- One issue per ticket, never a single combined tickets issue.
- A spec is an issue labelled `spec`; its implementation tickets are sub-issues of it (`gh issue create --parent <N>`).
- Triage state is a label (see `triage-labels.md` for the label strings).
- Conversation history goes in issue comments (`gh issue comment <N>`).
- Dependencies use GitHub's native relationships: `gh issue edit <N> --add-blocked-by <M>`.

## When a skill says "publish to the issue tracker"

`gh issue create --title "..." --body-file <file> --label <label>`. Add `--parent <N>` when the ticket belongs to a spec or map.

## When a skill says "fetch the relevant ticket"

`gh issue view <N> --comments`. The user will normally pass the issue number or URL.

## Wayfinding operations

Used by `/wayfinder`. The **map** is an issue with one **child** sub-issue per ticket.

- **Map**: an issue labelled `wayfinder:map`; its body holds Destination / Notes / Decisions so far / Not yet specified / Out of scope.
- **Child ticket**: a sub-issue of the map, with the question in the body. A `type:research` / `type:prototype` / `type:grilling` / `type:task` label records the ticket type.
- **Blocking**: native "blocked by" relationships. A ticket is unblocked when every issue it is blocked by is closed.
- **Frontier**: open sub-issues of the map that are unblocked and not labelled `claimed`; lowest number wins.
  `gh issue view <map> --json subIssues` then `gh issue view <N> --json state,labels,blockedBy`.
- **Claim**: add the `claimed` label before any work.
- **Resolve**: post the answer as a comment starting with `## Answer`, remove `claimed`, close the issue (`gh issue close <N> --reason completed`), then append a context pointer (gist + `#N`) to the map's Decisions so far (`gh issue edit <map> --body-file ...`).
