---
name: code-review
description: Review uncommitted changes or the current branch against this project's rules. Use when the user asks for a review or before committing.
argument-hint: "[base branch]"
disable-model-invocation: true
---

# Code review

1. Get the diff: `git diff` for uncommitted work, or `git diff <base>...HEAD` if a base branch was given.
2. Delegate the review to the `code-reviewer` subagent if available; otherwise review it yourself.
3. Check, in priority order: correctness bugs, security (see the security rules), broken contracts, missing tests, then project conventions.
4. Report findings as a list: `file:line — problem — why it matters — suggested fix`. Most severe first.
5. Do not modify code during review unless the user asks you to apply fixes.
