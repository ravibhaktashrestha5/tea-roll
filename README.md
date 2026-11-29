# Tea Roll: The Hill Garden Harvest

A browser platformer set across Nepal. Play as Habrey, a red panda tea picker in a Dhaka topi, and win back the tea harvest from the Crowbar Gang, from the tea gardens of Ilam to the summit of Everest.

## Play

Play online at https://ravibhaktashrestha5.github.io/tea-roll/

To run it locally, open `index.html` through any static web server, for example:

```
python -m http.server 5180
```

then visit http://localhost:5180. It also installs as an app (PWA) and plays offline.

**Controls:** arrows or A/D to move, Space or W to jump, Shift or S to roll, P or Esc to pause, M to mute. On phones, use the on-screen buttons.

## Levels

1. Ilam Tea Gardens
2. Prayer Flag Pass
3. Durbar Square (boss: Thulo Kaag)
4. Moonlit Monastery
5. Lantern Steps
6. Summit Shrine (boss: Hiumanche)
7. Phewa Lake
8. Chitwan Jungle
9. Khumbu Icefall
10. Everest Summit (bosses: Thulo Kaag, Hiumanche, Kaag Raja)

## Tech

Plain HTML5 canvas and JavaScript with no dependencies or build step. All art is drawn in code and all sound is synthesized with the Web Audio API.

- `index.html`: page shell and touch controls
- `game.js`: engine, levels, art and audio
- `sw.js`: offline cache (bump `VERSION` and the `game.js?v=` number when files change)
- `manifest.webmanifest`, `icons/`: app install metadata
