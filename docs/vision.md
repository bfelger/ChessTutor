# Vision

Chess Tutor is a personal trainer for chess openings. It runs fully in the browser on
desktop and phone, with no account and no server.

## User stories

Tasks and specs refer to these by ID.

| ID | Story | Acceptance (high level) |
|---|---|---|
| **US-1 Identify** | When an opponent plays an opening against me, I want to recognize it by name. | *Quiz*: the app plays N plies from a random line and I pick the name from 4 choices. *Explorer*: I play moves freely and the app shows the current opening name live, or says "out of book". |
| **US-2 Learn** | I want to step through an opening's main line with comments, so I know the ideas behind it. | Board is oriented to my side. Forward/back/jump work. Comments and annotation symbols (`!`, `?!`…) are shown. I can enter branches. |
| **US-3 Practice** | I want to find the correct move at each of my turns. | The app plays the opponent's moves. My move is judged *correct*, *alternative* (a known move, but not the one being drilled) or *wrong*. Hints are available. I get a summary at the end of the line. |
| **US-4 Advanced** | I want to learn the key continuations and variations, not just the main line. | An "Advanced" toggle adds variations: the opponent sometimes picks a sideline and I have to answer it correctly. Coverage stats show which branches I've seen. |
| **US-5 Author** | I want to add openings as SAN lines with annotations and comments. | Write a `.pgn` file and add it to `openings/manifest.json`. `npm run validate` reports illegal moves with line numbers. |
| **US-6 Devices** | I want it to work well on my phone and my desktop. | Tap-tap and drag both work. Portrait phone layout with no horizontal scroll. Board fits the viewport. |
| **US-7 Progress** | I want the app to remember what I know and focus on what I don't. | Accuracy is stored per move. Spaced repetition picks the moves that are due. Progress can be exported and imported as JSON. |
| **US-8 Famous games** | I want to explore famous historical games with commentary, so I can see how great players used the ideas I'm learning. | A Games list shows each game's title, players, year and result. I can step through a game with notes and side variations. Games link to the matching opening and back. The notes are original or credited public-domain work. |
| **US-9 Guess the move** | I want to play through a famous game and guess the great player's moves, so I practice finding them myself. | From move 6 on, I guess each move of the featured player. Moves that are just as good are accepted too. Where the player missed something significantly better, I'm asked "Can you beat the Grandmaster's move?" instead. Hints are available, and I get a summary at the end. |

## Non-goals

- No engine analysis or evaluation in the app (authors may check content with one, ADR-0007; "Guess the move" looks up answers prepared in advance, ADR-0009)
- No online play, accounts or backend
- No build tooling, framework or npm runtime dependencies
- No full PGN game databases, search or bulk import. Famous games (US-8) are a small, hand-picked set, one per file

## Future ideas (not planned)

Board arrows and highlights from `[%cal]`/`[%csl]` comments, sound, and
importing a repertoire from Lichess or Chess.com.
