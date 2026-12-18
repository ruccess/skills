# Code-smell baseline for the standards review

Apply these to design concerns in the diff that the repository's documented standards do not cover. Each is a heuristic: report it as "possible <smell>" with the hunk, as a judgment call, never as a hard violation or a Blocker on its own. A documented repository rule always wins; where it endorses the pattern, drop the smell. Skip anything tooling already enforces.

Each entry gives what to look for, then the usual fix.

- **Mysterious name**: a function, variable or type whose name hides what it does or holds. → Rename; if no honest name comes, the design is unclear.
- **Duplicated code**: the same logic shape in more than one hunk or file of the change. → Extract the shared shape and call it from both.
- **Feature envy**: a function that works mostly on another object's data. → Move it next to that data.
- **Data clump**: the same few fields or parameters travelling together through several signatures. → Bundle them into one type.
- **Primitive obsession**: a string or number standing in for a domain concept. → Give the concept its own small type.
- **Repeated switch**: the same `switch` or `if` cascade on the same type in several places. → One shared map or polymorphism.
- **Shotgun surgery**: one logical change forcing scattered edits across many files. → Gather what changes together.
- **Divergent change**: one module edited for several unrelated reasons. → Split it so each part changes for one reason.
- **Speculative generality**: abstractions, parameters or hooks the requirement does not need, such as a factory with one implementation. → Inline until a real need appears.
- **Message chain**: long `a.b().c().d()` navigation the caller should not depend on. → Hide the walk behind one method.
- **Middle man**: a class or function that only delegates. → Call the real target directly.
- **Refused bequest**: a subtype that ignores or overrides most of what it inherits. → Prefer composition.

---
List after Martin Fowler, *Refactoring*, chapter 3, as selected in Matt Pocock's [`code-review`](https://github.com/mattpocock/skills/blob/e9fcdf95b402d360f90f1db8d776d5dd450f9234/skills/engineering/code-review/SKILL.md) (MIT).
