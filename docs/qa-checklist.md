# Manual QA checklist (real phones)

Run once per release on **iOS Safari** and **Android Chrome**. Serve the app over your
LAN (`npm run serve`, then open `http://<computer-ip>:8080`) or from a deployed copy.
Record the device, OS and browser version with each pass.

| Device | OS / browser | Date | Tester | Result |
|---|---|---|---|---|
| iPhone ___ | iOS ___ Safari | | | |
| Android ___ | Android ___ Chrome | | | |

## Layout and touch (US-6)
- [ ] Portrait: no horizontal page scroll on Home, Learn, Practice, Identify, Progress.
- [ ] The board fits the viewport width and stays square; the controls are reachable without scrolling the board off screen.
- [ ] Learn: the sticky control bar stays at the bottom; the move list collapses and expands.
- [ ] Learn: swiping left and right on the board steps forward and back.
- [ ] Tap-tap moves work (tap a piece, then its destination).
- [ ] Touch drag moves work: the piece follows the finger and snaps to the square.
- [ ] Dragging a piece does not scroll the page or trigger pull-to-refresh.
- [ ] An illegal drop snaps the piece back; a wrong move shows "Try again".
- [ ] Tap targets (buttons, choices, branch buttons) are comfortably large and don't misfire.
- [ ] Double-tap does not zoom the page; pinch-zoom still works for accessibility.

## Rotation
- [ ] Rotate portrait to landscape during Learn, Practice and Identify: the board resizes, the position and progress are kept, and nothing is cut off.
- [ ] Rotate back to portrait: the layout recovers with no horizontal scroll.
- [ ] Rotate in the middle of a drag: the piece snaps back or completes cleanly, with no stuck state.

## Dark mode
- [ ] With the OS in dark mode, every view is readable (text, board squares, pieces, highlights, buttons).
- [ ] Switch the OS between light and dark while the app is open: the theme follows without a reload.
- [ ] Correct, wrong and hint highlights are distinguishable in both themes.
- [ ] The Advanced switch shows its on and off states clearly in both themes.

## Journeys (US-1 to US-7)
- [ ] Learn an opening to the end, then Practice its core line to the summary; Progress shows Seen > 0.
- [ ] Turn Advanced on, Practice a Black opening, and eventually meet a sideline.
- [ ] Identify quiz: answer a question, see the result and streak; Explorer names the opening.
- [ ] Progress: Export downloads `chess-tutor-progress.json` (iOS: Share/Files sheet or Downloads), Reset clears it, Import restores it.
- [ ] Reload the page: settings (Advanced) and progress are kept.

## Resilience
- [ ] Leave Practice or Identify while the opponent is "thinking": no stray move or error afterwards.
- [ ] Background the browser and return: the app still responds.
- [ ] Offline after load: the loaded views still work (no PWA caching is planned, so a reload may fail).

## Notes / bugs found
_(Write the repro steps, device and version.)_
