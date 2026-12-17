# Nightstaff

Nightstaff is a beginner music course that runs in the browser. It is for someone starting from zero: short lessons, plain words, and a chance to hear or play each idea immediately.

There is no account, no backend, and no analytics. Sound is synthesized in the browser. Progress stays in `localStorage` on this device.

## Features

- **Theory path.** Fourteen lessons, in order: the keyboard and letter names, octaves, half steps and whole steps, sharps and flats, the treble staff, the bass staff, reading notes, note values, time signatures, major scales, key signatures, intervals, major and minor triads, and common progressions with minor scales. Each lesson has a short explanation, something you can hear or see, and four questions with an explanation after every answer.
- **Ear training.** Four exercises, each with three levels, a score, and a streak: name a note against middle C, name an interval, tell major from minor, and tap a rhythm back.
- **Keyboard.** Two octaves you can shift up or down. Play with a pointer, with the letter row (the label is printed on the key), or with a MIDI keyboard when the browser allows it. Highlight a scale or a chord while you play.
- **Progress.** The home page is the course path. Finished lessons and ear scores are saved in this browser. Reset clears scores and keeps the color theme.
- **Dark by default.** A control in the header switches to a light theme.

## Run it locally

The pages are ES modules, so open them through a local server rather than as a file on disk.

```bash
python3 -m http.server 8080
```

Then open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). Routes live in the hash, for example `http://127.0.0.1:8080/#/lesson/1`.

## Deploy to GitHub Pages

The site is static files at the repository root. No build step and no Actions workflow.

1. Merge this branch into `main`.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose branch `main` and folder **`/ (root)`**.
5. Save.

A project site is served from a subpath. For this repository that address is `https://az9713.github.io/learn-music-basics/`. Hash links keep working there, for example `https://az9713.github.io/learn-music-basics/#/keyboard`. A `.nojekyll` file is included so Pages serves every file as-is.

## Checks

`tests/check.mjs` checks the theory against itself, then loads every route in headless Chromium at the site root and under `/learn-music-basics/`. It checks that the keyboard plays and highlights, that a quiz scores and saves, that an ear streak survives reload, and that the console stays quiet.

Playwright is not part of the site. Point `NODE_PATH` at a folder that contains the `playwright` package, then:

```bash
NODE_PATH=/tmp/pw/node_modules node tests/check.mjs
```

Screenshots and logs go to `test-artifacts/` in this folder. Set `NIGHTSTAFF_ARTIFACTS` to write them somewhere else.

`node tests/check.mjs --unit-only` runs the theory checks without a browser.

## Project structure

```
index.html          page shell and theme bootstrap
css/styles.css      layout, both themes
js/app.js           hash router and pages
js/lessons.js       the fourteen lessons
js/theory.js        notes, scales, chords, quiz checks
js/demos.js         the "try it" panels
js/quiz.js          questions and scoring
js/ear.js           the four listening exercises
js/keyboard.js      on-screen piano, computer keys, MIDI
js/audio.js         synthesized piano and rhythm clicks
js/staff.js         staff drawing and the path graphic
js/storage.js       local progress
js/challenges.js    ear-training questions
fonts/              Literata, Atkinson Hyperlegible, Noto Music (SIL Open Font License)
tests/check.mjs     automated checks
```
