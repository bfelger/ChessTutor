# Spec: Opening authoring format

**Audience:** people (and agents) adding openings. **Validated by:** `npm run validate`.
**Decision record:** ADR-0003.

## Files

```
openings/
  manifest.json        list of files to load, in display order
  italian-game.pgn     one opening tree per file; the file name should equal the Id
```

`manifest.json`:
```json
{
  "version": 1,
  "openings": [
    { "file": "italian-game.pgn" },
    { "file": "sicilian-najdorf.pgn" }
  ]
}
```

## Headers

| Header | Required | Example | Meaning |
|---|---|---|---|
| `Id` | ✔ | `italian-game` | Unique kebab-case id. Progress is stored under it, so **never rename it**. |
| `Opening` | ✔ | `Italian Game` | Display name. It's also the line name wherever no `[%name]` applies. |
| `Side` | ✔ | `white` | The side **you** play: `white` or `black`. |
| `ECO` | | `C50` | ECO code. Shown in lists and used to pick plausible quiz distractors. |

Any other headers are kept but ignored.

## Movetext

This is standard PGN import format:
- Moves in SAN: `e4`, `Nf3`, `exd5`, `O-O`, `e8=Q+`. The check suffix `+`/`#` is optional.
- Move numbers (`1.`, `1...`) are optional and **not validated**.
- `{ comment }` goes **after** the move it describes. A comment before the first move
  of the file describes the opening as a whole.
- Annotation suffixes `!` `?` `!!` `??` `!?` `?!` or NAGs `$1`…`$255`.
- `( variation )` comes **after** a move and gives alternatives **to that move**.
  Variations can be nested.
- `;` starts a comment that runs to the end of the line.
- End with a result token (`*` is recommended) or simply nothing.

## Directives (inside comments)

| Directive | Example | Effect |
|---|---|---|
| `[%name "…"]` | `[%name "Two Knights Defense"]` | Names the line from this move on, for this move and all moves below it. Used by Identify and shown in Learn and Practice. |
| `[%level core]` / `[%level advanced]` | `[%level core]` | Overrides the level from this move down. Default: main line = `core`, variations = `advanced`. |
| `[%cal Ge2e4,Rd8d1]` | | *(Future)* Arrows. Parsed and stored; not drawn yet. |
| `[%csl Gd5]` | | *(Future)* Highlighted squares. Parsed and stored. |
| `[%claim …]`, `[%accept "…"]` | `[%claim white-better]` | Checked by `npm run analyze` (from T-032). See `specs/analysis.md#tags`. |

Directives are removed from the comment text before it's shown.

## How the modes use the file

- **Learn** walks the main line, and the branches when Advanced is on.
- **Practice (core)**: you must play `core` moves for your side. The opponent only
  plays `core` replies.
- **Practice (advanced)**: the opponent may pick any reply, including advanced
  sidelines, and you must answer correctly. A known move of yours that isn't the drilled
  move gets the verdict *alternative* rather than *wrong*.
- **Identify** uses the `[%name]` line names, so name every branch you want to be quizzed on.

## Openings that share moves

Two files often start with the same moves. For example, a Najdorf file and a
main-line Sicilian file both begin `1.e4 c5`. A position gets **one** name in Identify,
chosen by the tie-break in `specs/identifier.md` (core over advanced, then a `[%name]` over
the file's `Opening` name, then the manifest order). So name the shared moves the same
way in every file that contains them, and name the point where the line becomes its own
thing:

```pgn
[Opening "Sicilian Defense: Najdorf Variation"]
1. e4 c5 { [%name "Sicilian Defense"] } 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3
5... a6 { [%name "Sicilian Defense: Najdorf Variation"] } …
```

`npm run validate` prints a warning wherever two files give the same position
different names.

Names already used for shared moves (reuse these in new files):

| Moves | Name |
|---|---|
| `1.e4` | King's Pawn Opening |
| `1.e4 e5` (through `2.Nf3 Nc6`, which the Ruy Lopez, Italian, Scotch and Four Knights all share) | Open Game |
| `1.e4 c5` | Sicilian Defense |
| `1.e4 e5 2.Nf3 Nc6 3.Bc4` | Italian Game |
| `… 3.Bc4 Nf6` | Two Knights Defense |
| `… 3…Nf6 4.Ng5` (through `5.exd5`) | Two Knights Defense: Knight Attack |
| `… 5.exd5 Na5` | Two Knights Defense: Polerio Defense |
| `1.d4` (and `1.d4 d5`) | Queen's Pawn Opening |
| `1.d4 d5 2.c4` | Queen's Gambit |
| `1.d4 Nf6` (through `2.c4`, shared by the King's Indian, Nimzo-Indian and Grünfeld) | Indian Defense |
| `1.d4 Nf6 2.c4 g6` | King's Indian Defense |

## Example

This is also the content of the test fixture `tests/fixtures/italian-sample.pgn` (T-004).
`openings/italian-game.pgn` (T-012) is the same apart from three names for moves it
shares with other openings (see *Openings that share moves*):
`[%name "King's Pawn Opening"]` on `1. e4`, `[%name "Open Game"]` on `1... e5`, and
`[%name "Italian Game"]` on `3. Bc4`.

```pgn
[Id "italian-game"]
[Opening "Italian Game"]
[ECO "C50"]
[Side "white"]

{ White develops quickly and aims the bishop at f7, Black's weakest point. }
1. e4 { Grab the center and open lines for the queen and bishop. } 1... e5
2. Nf3 { Develop with tempo: e5 is attacked. } 2... Nc6
3. Bc4 { The Italian bishop eyes f7. }
3... Bc5 { [%name "Giuoco Piano"] The "quiet game": Black mirrors White's development. }
  ( 3... Nf6 { [%name "Two Knights Defense"] Black counterattacks e4 instead. }
    4. d3 { Calm and solid; e4 is protected. } 4... Be7 5. O-O O-O )
4. c3 { Prepare d4 to build a big pawn center. } 4... Nf6
5. d4 exd4 6. cxd4 Bb4+
7. Bd2 { The safe main line. }
  ( 7. Nc3 { A sharp gambit: White gives up e4 for rapid development. }
    7... Nxe4 8. O-O Bxc3 9. d5 { [%name "Møller Attack"] } )
7... Bxd2+ 8. Nbxd2 d5! { Black must strike back in the center at once. }
9. exd5 Nxd5 10. Qb3 { Pressure on d5 and b7. } 10... Nce7 11. O-O O-O 12. Rfe1 c6 *
```

## Checklist for new content
1. Pick the `Id`, then create `openings/<id>.pgn`.
2. Add it to `manifest.json`.
3. Run `npm run validate` and fix anything it reports at `file:line:col`, including
   name-conflict warnings (see *Openings that share moves*).
4. Name every branch you want quizzed on with `[%name]`.
5. Get a human to review the opening theory. The validator checks legality, not quality.
