# Require Claude Code 2.1.337

add-to-chat now requires Claude Code 2.1.337 or later; [ADR 0009](0009-require-claude-code-2-1-300.md)'s floor was 2.1.300. The mod API is early access, 2.1.300 is tens of builds behind, and the desktop app's right-click row (`ContextMenu`, from 2.1.325 or so, [ADR 0014](0014-the-desktop-adds-from-its-menu.md)) is then always there. 2.1.337 is also the build from which the types document what the mod may take up next: `$.ui.toast`'s `place: "bar"`, `$.state.set`'s `lasts: "transcript"`, and the `ui.key` event.

## Considered Options

- **Keep 2.1.300**: two support lines, the desktop's 2.1.325 requirement named separately, and the next features would each need a fallback for old builds (`ui.key` cannot be hooked on a build that does not know the event: it refuses the whole module).
- **Raise to the build CI pins (2.1.355)**: every supported build is the tested one, but a build just out leaves no margin, and users on 2.1.337–2.1.354 would be cut off for nothing the mod uses.
- **Require 2.1.337** (chosen): the first build whose types hold what the mod may use next; `ContextMenu` is already there since 2.1.325.

## Consequences

- CI validates on 2.1.337 (`CLAUDE_CODE_FLOOR`) and runs the tests and the end-to-end suite on 2.1.355 (`CLAUDE_CODE_VERSION`).
- README, CONTRIBUTING and the changelog name 2.1.337; 0.5.6 stays for 2.1.300–2.1.336.
- The desktop app needs no version line of its own.
- A scenario that checks something newer than the floor says so with `since` (the shell-mode count, 2.1.355); the `/model` dialog scenario no longer needs its `since`.
