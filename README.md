# GVA Prime World

## Local play

Install Node.js 24, Git and Git LFS. Keep the root GLBs beside the PrimeCity directory.

    git lfs install
    git clone https://github.com/xfahadofficial/gvaprimeworld.git
    cd gvaprimeworld
    git lfs pull
    cd PrimeCity
    npm ci
    node tools/verify-pack.mjs
    npm start

Open http://127.0.0.1:5050/ in a WebGL 2 browser. Press L on foot and choose Burj Khalifa, Eiffel Tower or Tokyo Tower. Use Enter to visit the lobby, Enter to ride up, WASD and mouse or arrows to explore, Enter to descend and Backspace to leave. The same prompts work near each building. The glass elevator is an accelerated game simulation. Far buildings use simplified survey geometry.

Run npm run check for the simulation suite. With the default server and Chrome running, create the analysis folder and run node tests/galleries.mjs high to capture each round trip.

## Public HTTPS deployment

Use a Linux VPS with Git LFS, Docker Engine and the Compose plugin. Point your hostname's DNS A record at the server IPv4 address. Only add AAAA if the server also accepts IPv6. Open inbound TCP ports 80 and 443. Clone as above and run the following from the repository root, replacing play.example.com with your own hostname.

    git lfs pull
    echo GAME_DOMAIN=play.example.com > .env
    docker compose up -d --build
    docker compose logs --tail=50

Open https://play.example.com with your chosen hostname. Caddy manages certificates. The game runs at the domain root and needs the Node server for asset and music discovery. For updates use git pull --ff-only, git lfs pull, then docker compose up -d --build. Keep .env and credentials off GitHub. Verify model, map and music distribution rights before making the service public.

The repository includes runtime models, source, cached assets, map tiles, tests and build scripts. Local screenshots, installed dependencies and downloaded toolchains are excluded. See [game notes](PrimeCity/README.md) for controls and other systems.
