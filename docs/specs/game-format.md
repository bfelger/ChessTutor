# Spec: Famous game authoring format

**Audience:** people (and agents) adding games. **Validated by:** `npm run validate` (after T-026).
**Decision record:** ADR-0006 · **Story:** US-8

## Files

```
games/
  manifest.json        list of files to load, in display order
  opera-game.pgn       one game per file; the file name should equal the Id
```

`manifest.json`:
```json
{
  "version": 1,
  "games": [
    { "file": "opera-game.pgn" }
  ]
}
```

## Headers

| Header | Required | Example | Meaning |
|---|---|---|---|
| `Id` | ✔ | `opera-game` | Unique kebab-case id, used in the URL. Don't rename it. |
| `Title` | ✔ | `The Opera Game` | Display name. |
| `White`, `Black` | ✔ | `Paul Morphy` | Players, written in **display order** (not `Morphy, Paul`). |
| `Event` | ✔ | `Casual game` | Tournament, match or occasion. |
| `Site` | ✔ | `Paris` | City or venue. |
| `Date` | ✔ | `1858.??.??` | `YYYY.MM.DD`. Use `??` or `????` for unknown parts. |
| `Result` | ✔ | `1-0` | `1-0`, `0-1` or `1/2-1/2`. Must match the result token that ends the moves. |
| `Annotator` | ✔ | `Chess Tutor` | Who wrote the notes. `Chess Tutor` = original prose for this app. |
| `ECO` | | `C41` | ECO code. |
| `Opening` | | `Philidor Defense` | Opening name, shown as text. |
| `OpeningId` | | `italian-game` | The `Id` of the closest opening in `openings/`. Links the game and the opening together. Leave it out if there's no good match. |
| `Orientation` | | `black` | Side at the bottom of the board. Default `white`. Use the winner's or main character's side. "Guess the move" asks for this side's moves. |
| `GuessFrom` | | `8` | The move number where "Guess the move" starts asking (from T-034). A whole number from 1. Default 6. |

Any other headers are kept but ignored.

## Movetext
The same syntax as `specs/opening-format.md#movetext`, with these differences:
- The main line is the **game as played**, and must be complete.
- `( variation )` shows what could have happened instead. Keep them short.
- End with the real result token, not `*`.
- The comment before the first move is the introduction: who, where, and why it's famous.
- `[%name]` and `[%level]` are accepted but do nothing here. All variations are always shown.
- `[%claim …]` and `[%accept "…"]` tags let `npm run analyze` check the notes (from T-032). See `specs/analysis.md#tags`.

## Content rules {#content-rules}
1. **Write original notes.** Never copy or closely paraphrase notes from books, websites,
   videos, databases, or user-made studies.
2. Public-domain notes are allowed only if a human has confirmed their status. Credit them
   in `Annotator` with author, work and year.
3. **Check the score** against at least two independent sources and name them in the task
   report. If they disagree, use the best-documented version and mention it in the introduction.
4. **Check the claims.** "Wins", "loses" and "forced" need a line that proves it. A human
   reviews every game, ideally with an engine. The validator checks legality, not quality.
5. Explain **ideas** for a club-level learner. Comment on the turning points, not every move.
6. Tell anecdotes as fact only if they're well documented. Otherwise say "the story goes".

## Example

This is also the content of `games/opera-game.pgn` (T-026).

```pgn
[Id "opera-game"]
[Title "The Opera Game"]
[White "Paul Morphy"]
[Black "Duke of Brunswick and Count Isouard"]
[Event "Casual game"]
[Site "Paris"]
[Date "1858.??.??"]
[Result "1-0"]
[Annotator "Chess Tutor"]
[ECO "C41"]
[Opening "Philidor Defense"]
[OpeningId "philidor-defense"]
[Orientation "white"]

{ Morphy played this game at the Paris opera against two opponents who chose their moves together. It is a model of rapid development: every white piece joins the attack while half of Black's army stays at home. }
1. e4 e5 2. Nf3 d6 { The Philidor Defense: solid, but it shuts in the dark-squared bishop. }
3. d4 { White opens the center at once. }
3... Bg4?! { The pin looks active, but Black will have to give up this bishop to avoid losing a pawn. }
4. dxe5 Bxf3
  ( 4... dxe5? { Recapturing first costs a pawn, because the queens come off and the pin is gone. }
    5. Qxd8+ Kxd8 6. Nxe5 { [%claim white-better] } )
5. Qxf3 dxe5 6. Bc4 { Threatens mate on f7. [%claim threatens-Qxf7#] } 6... Nf6
7. Qb3 { One move, two targets: f7 and b7. [%claim threatens-Bxf7+, threatens-Qxb7] }
7... Qe7 { Covers f7, but now the queen blocks the bishop on f8. }
8. Nc3 { Morphy keeps developing instead of grabbing a pawn. }
  ( 8. Qxb7 { This wins a pawn, }
    8... Qb4+ { but Black forces the queens off and the attack is over. White is still winning, only more slowly. [%claim white-wins] } )
8... c6 9. Bg5 { Pins the knight on f6 to the queen. White is almost fully developed; Black is not. }
9... b5? { Black tries to win time by chasing the bishop, but opens lines toward an uncastled king. }
10. Nxb5! { A knight for two pawns and an open road to the king. }
10... cxb5 11. Bxb5+ Nbd7
12. O-O-O { Castling brings the rook to the d-file with a second attacker on d7. }
12... Rd8 13. Rxd7! { Captures the knight so that the other rook can renew the attack on d7 at once. }
13... Rxd7 14. Rd1 { The rook on d7 is pinned to the king, and White is attacking it again. [%claim threatens-Rxd7] }
14... Qe6 { Unpins the knight and offers a queen trade, but it is too late. [%claim white-wins] }
15. Bxd7+ Nxd7
16. Qb8+!! { The queen is given up to drag the knight off d7 and open the d-file. [%claim white-mates-1] }
16... Nxb8 17. Rd8# { Checkmate with a rook and a bishop, the only two pieces White has left. } 1-0
```

## Checklist for a new game
1. Check the score (rule 3), pick the `Id`, then create `games/<id>.pgn`.
2. Add it to `games/manifest.json`.
3. Run `npm run validate` and fix anything it reports.
4. Get a human to review the notes (rule 4).
5. Run `npm run guess-data <id>` (from T-035) and follow `specs/guess.md#content-rules-for-challenges`.
