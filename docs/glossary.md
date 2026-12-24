# Glossary

| Term | Meaning in this project |
|---|---|
| **Ply** | One move by one side. 1.e4 is ply 1 and 1...e5 is ply 2. Odd plies are White's. The root (start position) is ply 0. |
| **SAN** | Standard Algebraic Notation, e.g. `Nf3`, `exd5`, `O-O`, `e8=Q+`. This is how openings are written. |
| **UCI move** | A move as squares: `e2e4`, `e7e8q`. Used internally and in progress keys. |
| **FEN** | A text encoding of a full position. |
| **Position key** | The first 4 FEN fields (placement, side to move, castling, en-passant). The ep field is kept only if an ep capture is actually legal. Equal keys mean the same position, so **transpositions** match. See `specs/chess-adapter.md`. |
| **NAG** | Numeric Annotation Glyph, e.g. `$1` = `!`. Suffixes like `!?` are turned into NAGs when parsed. |
| **Comment** | `{ text }` in PGN. Directives like `[%name "…"]` inside a comment are pulled out as metadata. |
| **Directive** | A `[%key value]` command inside a comment: `name`, `level`, `cal`, `csl`. See `specs/opening-format.md`. |
| **Move tree** | An opening is a tree. Each node is one move. `children[0]` is the main continuation and `children[1..]` are variations. |
| **Mainline** | The path that always follows `children[0]` from the root. |
| **Variation / sideline / branch** | Any child other than `children[0]`, plus everything below it. |
| **Level** | `core` or `advanced`. The main line is core by default and variations are advanced by default. `[%level]` overrides this, and the setting is inherited down the branch. |
| **Line name** | The name shown for a node: the closest `[%name]` on the path from the root, or the opening name if there is none. |
| **Learner side** | The color the user plays in a given opening (`Side` header). Moves by this side are **learner moves**; the rest are **opponent moves**. |
| **Session** | One run through an opening in Learn or Practice mode (`specs/trainer.md`). |
| **Verdict** | The result of a learner move in Practice: `correct`, `alternative`, `wrong` or `illegal`. |
| **Move key** | `openingId|positionKeyBefore|uci`. Identifies a learner move for progress tracking, and still works if the PGN is edited. |
| **Out of book** | The position isn't in any loaded opening. |
| **Famous game** | A complete historical game with notes, stored in `games/`. Never used by Identify, Practice or Progress. See `specs/game-format.md`. |
| **Annotator** | Whoever wrote a famous game's notes. `Chess Tutor` means original prose for this app. |
| **Core / ui** | The two code layers: `src/core` is pure logic and testable in Node; `src/ui` is DOM code. |
