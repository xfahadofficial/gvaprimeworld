# GVA Prime City | Gameplay research and build notes

The useful design question for this build was what the player can do after getting out of a car. A short job should change the destination, how the player moves, how people react, and what the player can afford next.

## Public observations and playable scope

| Area | Publicly described gameplay | What is playable here |
| --- | --- | --- |
| Exploration and story | A large setting links a pair of leads and an ongoing crime story. [Rockstar](https://www.rockstargames.com/VI/trailer-2) | Rafi and Dani switch on foot across three connected Night Shift chapters. The custom grid has 20 intersections, a marina and western blocks. |
| Side activities | Separate activities and encounters coexist with story missions. [Australian classification report, p. 9](https://www.infrastructure.gov.au/sites/default/files/documents/cb27-265-documents-released-dl.pdf#page=9) | Three original, repeatable street jobs with different conditions, a map preview, checkpoints and cash. |
| Street interactions | Social reactions can escalate and encounters vary with participation. [Destructoid developer interview and review](https://www.destructoid.com/reviews/grand-theft-auto-6-review/) | Greet, taunt, wave, repeat a greeting, or frighten a nearby civilian. Actors can wave, shrug, flinch, raise their hands and flee. Mood lasts for that actor's current placement. |
| Police | Reviewers describe identification using appearance, vehicles and surveillance, alongside an escalating pursuit. [GamesRadar+ review](https://www.gamesradar.com/games/grand-theft-auto/gta-6-review/) | A simpler five-star system accepts delayed civilian reports, direct police observations and mission alarms. Patrols follow the street grid, search a last-known position and lose contact. Eight camera cones track visible incidents. There is no persistent clothing or plate database. |
| Equipment and vehicles | Carry limits and vehicle storage influence preparation. [GamesRadar+ review](https://www.gamesradar.com/games/grand-theft-auto/gta-6-review/) | Six selectable weapons, holstering and ammunition purchases. Vehicle selection and driving remain separate from inventory. No trunk inventory or loot selling. |
| Movement and animation | Character performances and context-sensitive physical interactions are prominent. [GamesRadar+ review](https://www.gamesradar.com/games/grand-theft-auto/gta-6-review/) | Joint-based poses on the supplied models, two-arm targeting, gestures, cover, jumps, rolls, melee and first-person aiming. No performance capture or synchronized two-person clips. |
| Accessibility | Pause, control reminders and configurable assists are listed. [PlayStation](https://www.playstation.com/en-us/games/grand-theft-auto-vi/?country-selector=true) | F1 pauses with bindings. The phone supports mouse and keyboard. Input rebinding and additional difficulty assists remain open. |

The references describe visible behavior. They do not specify proprietary algorithms, tuning numbers, source code or animation data. All job routes, timers, payouts, controls and response rules below are GVA design choices.

## Try the build

1. Press **P**, then **2** and **Enter**. Press **Enter** beside the red car and drive straight ahead. The Westside Circuit timer begins when you cross the first ring. Follow the mint line for five more gates. Open the phone and confirm cancellation to change jobs.
2. Choose **Neon Express** for a calmer route. Walk to the diamond on the east sidewalk, take a car to Marina Bay, and slow to 5 km/h or less in the ring. The reward is $650.
3. Choose **After Hours** for a pursuit. The first gate raises an alarm. Break line of sight, let the search expire and park at West Point to earn $1,800. Stealth and cover reduce detection range on foot.
4. Walk close to a civilian. Press **H** twice with a pause for a second greeting, or **N** to provoke a reaction. Aiming a weapon toward someone at close range can cause a report.
5. Visits to the phone pause simulation. After reloading a used weapon, choose option **4** to refill the reserve for $100. Cash, cleared story chapters and completed job counts persist in this browser profile. Reloading starts a fresh world.

## Engineering notes

- **dispatch.js** owns the grid, waypoint routing, job definitions and incident timers. The grid route uses the nearest streets. It does not model lanes, traffic jams or temporary road closures.
- **activities.js** handles the phone, persistent progress, objective markers and route drawing. Goals support a pedestrian pickup, driving gates, alarms and a slow parked finish. The contract timer uses simulation time.
- **response.js** samples sight at 8 Hz against fixed Rapier collision shapes. Witnesses have a 2.25 second delay. A five-second cooldown groups burst fire, while serious hits can immediately raise severity. Patrols refresh their routes at 5 Hz. Dynamic cars and pedestrians do not block detection.
- **city.js** reuses out-of-view civilians on new blocks. Patrols use kinematic movement. Congestion and complex obstacle avoidance are limitations. Close contact with police drains health, and X surrenders at close range. Detention ends the job and deducts up to $250.
- **dispatch.test.mjs** checks timers, five-star cap, evasion, routing and payout conditions. **analysis/jobs.mjs** checks the local build in Chrome Lite. The browser test drives through the first gate, injects an alarm and zero health for deterministic transitions, and places a nearby civilian for interaction checks. Full circuit and delivery payout logic are covered by simulation tests.

