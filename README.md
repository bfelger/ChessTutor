# Chess Tutor

**Try it: <https://bfelger.github.io/ChessTutor/>**. On a phone, add it to your home screen to use it offline.

An app for teaching yourself chess openings interactively:

- **Identify**: the app plays an opening against you and you name it. There's also a
  free-play explorer that names each position as you go.
- **Learn**: step through an opening's main line, with comments and annotations.
- **Practice**: find the right move at each of your turns while the app plays the
  opponent's replies.
- **Advanced**: practice also covers the variations, so you learn the key continuations.

It's built with plain HTML, CSS and JavaScript: no framework and no build step. Openings
are ordinary PGN files (SAN moves, `{comments}`, `!?` annotations and `( variations )`),
so adding one just means writing a text file.

## Quick start

```powershell
npm install        # dev tools only (Playwright)
npm run serve      # open http://localhost:8080
npm test
```

You need Node 20 or newer.

## Adding an opening

See [docs/specs/opening-format.md](docs/specs/opening-format.md).

## Project docs

Everything starts at [docs/INDEX.md](docs/INDEX.md).
