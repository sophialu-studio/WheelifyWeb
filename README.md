# Wheelify — CARED Scoring Algorithm

**An interactive research portfolio by Sophia Lu exploring wheelchair accessibility through room scanning and spatial simulation.**

[View the website](https://sophialu-studio.github.io/WheelifyWeb/)

## Project

Wheelify connects scanned room geometry with a simulation-based description of wheelchair movement. The website presents the CARED scoring algorithm through 3D demonstrations, floor-plan diagrams, equations, and recordings of the Wheelify app. It follows the process from room capture and floor-plan generation to movement analysis, furniture reassessment, map integration, and community sharing.

## CARED components

- **C — Collision Avoidance:** how movement proposals interact with obstacles.
- **A — Area Coverage:** the proportion of free floor area covered during exploration.
- **R — Rotation Success:** the success of proposed changes in wheelchair heading.
- **E — Entrance Reachability:** whether sampled destinations can be reached from the entrance.
- **D — Distance Completion:** completed movement distance relative to intended distance.

Two complementary simulations contribute these measurements. Exploratory random walks provide Collision Avoidance, Area Coverage, Rotation Success, and Distance Completion; independent entrance trials examine Entrance Reachability. Teleportation, inspired by PageRank's random-surfer model, allows exploration to sample disconnected free regions. It represents a computational restart, not a physically accessible route.

The bedroom is a compact demonstration. Larger-room screenshots and application examples show the broader context for evaluating indoor layouts. The displayed score is a model-based estimate, not accessibility certification.

## Viewing the website

Use a current desktop browser with WebGL enabled. The presentation is designed for a computer screen.

- The website opens on the title page and waits for input.
- Click **Autoplay** for the guided sequence. Use **Pause / Play** beside the bottom progress bar to control it.
- Scroll deliberately, or use keyboard navigation, to explore manually. Scrolling does not enable autoplay.
- Interactive score and furniture controls appear within the presentation.
- The phone contains recorded app demonstrations; it is not a live connection to the iOS app.

The first visit downloads the 3D model and media. Loading time depends on the network and browser. Private location information is concealed in the published cover image.

## Repository contents

- `index.html` — website entry point and scene content.
- `src/` — JavaScript modules, simulation demonstrations, presentation controls, and styles.
- `model/` — room geometry specification, 3D model, and preview.
- `media/` — prepared app recordings, screenshots, and media manifest.
- `public/` — fonts, illustrations, reference images, materials, and browser libraries.
- `.nojekyll` — serves this static website without Jekyll processing.

This repository contains the publishable website. The native Xcode application and private source recordings are not included.

## Run locally

No build step or npm installation is required. From the repository directory, run:

```sh
python3 -m http.server 4186
```

Then open <http://localhost:4186/>. Use an HTTP server rather than opening `index.html` as a local file, because the site loads JavaScript modules and model data.

## Publishing and updates

The website is hosted on **GitHub Pages**, from the **`main` branch / root directory**.

1. Update the relevant website files, keeping their folder paths intact.
2. Commit and push the changes to `main`.
3. Check **Actions → pages build and deployment** for a successful run.
4. Open the public website and verify the updated content.

Upload the complete runtime folders when publishing a release. `index.html` alone cannot display the model, videos, or interactive presentation. Keep private recordings, local backups, credentials, and development-only notes out of this public repository.

## References and credits

- Apple [RoomPlan](https://developer.apple.com/augmented-reality/roomplan/) provides context for the room-scanning workflow shown in the app.
- Page, L., Brin, S., Motwani, R., and Winograd, T. (1999). [The PageRank Citation Ranking: Bringing Order to the Web](https://ilpubs.stanford.edu:8090/422/). Referenced as inspiration for nonphysical teleportation during exploration.
- The presentation uses [Three.js](https://threejs.org/) for 3D rendering and [Lenis](https://lenis.darkroom.engineering/) for scrolling behavior. Third-party assets and libraries retain their respective rights and license terms.

**Author:** Sophia Lu  
**Website:** <https://sophialu-studio.github.io/WheelifyWeb/>
