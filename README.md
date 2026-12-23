# Leather Run

A Pac-Man-style maze chase set in a warehouse store. You are a small man with dark hair, a leather jacket and a shopping cart, and you need every other leather jacket in the building. Four female spies would like a word.

**Play it: https://jsherman999.github.io/jensen_costco_pacman/**

![The tilted 3D view](docs/view-3d.jpg)

## How it plays

- Every item on the floor is a leather jacket, and no two are the same. Each one goes on the moment you grab it, and the one you were wearing goes in the cart. The heap grows as you shop.
- Your score is the number of jackets you bought. When the game ends you get an itemized receipt.
- Eat a **hot dog combo** and the spies panic. Ram them with the cart for the jackets they are hiding: 2, then 4, 6 and 8.
- A shrink-wrapped **6-pack** shows up below the tire center twice per store. It is worth six jackets.
- You start with three membership cards. Each capture costs one, and you earn an extra at 200 jackets.
- Clear the store and it restocks with faster spies.
- The loading docks on the left and right connect. Spies slow down in there and you don't.

| Spy | Habit |
| --- | --- |
| Agent Rouge | Follows you, and speeds up when the racks are nearly empty |
| Agent Rosa | Heads for where you are about to be |
| Agent Teal | Flanks you from the side opposite Rouge |
| Agent Amber | Charges, then loses her nerve up close |

## 2D and 3D

Switch at any time, even mid-chase, with the 2D/3D buttons or the `V` key. It is the same game either way. 3D tilts the store and follows the cart down the aisles, with a small store map in the corner so you can see who is coming.

![The 2D view](docs/view-2d.jpg)

## Controls

| Action | Keys | Touch |
| --- | --- | --- |
| Steer | Arrow keys or WASD | Swipe the store, or use the arrow pad |
| Switch 2D/3D | `V` | 2D/3D buttons |
| Pause | `P` or `Esc` | Pause button |
| Sound on/off | `M` | Sound button |

Your best score, view and sound setting are saved in your browser.

## Run it locally

There is no build step and there are no dependencies. It uses JavaScript modules, so it needs a web server rather than opening the file directly:

```bash
python3 -m http.server 8443
```

Then open http://localhost:8443.

Run the tests (Node 20 or later). They check the store layout, the jacket catalog and the rules, and have a bot play 25 full games:

```bash
node --test
```

## How it is put together

| File | What it does |
| --- | --- |
| `js/maze.js` | The store floor plan |
| `js/game.js` | Rules, movement and spy behavior, with no drawing or sound |
| `js/jackets.js` | The 1,440-jacket catalog and how a jacket is drawn |
| `js/render.js` | 2D view and all the characters |
| `js/render3d.js` | Tilted view, in plain WebGL2 |
| `js/audio.js` | Every sound, synthesized with Web Audio |
| `js/main.js` | Controls, panels and the game loop |

GitHub Pages serves the `main` branch from the root, so pushing to `main` deploys.

## Credits

The arcade-style sounds are synthesized imitations rather than recordings, and the opening tune is original. This is a fan-made parody. It is not affiliated with or endorsed by Costco, Bandai Namco, or anyone who owns a lot of leather jackets.
