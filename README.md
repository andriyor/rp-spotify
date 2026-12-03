# rp-spotify

Local multiplayer music guessing game. Songs play on the Raspberry Pi (librespot / raspotify); everyone
plays from their phone at http://raspberrypi:8765.

## How to play

1. Everyone opens the page and joins with a name. Joining again with the same name keeps that score.
2. Anyone pastes a playlist link and presses **Play a song**. The title stays hidden.
3. Points start at 6 and drop by 1 every 5 seconds. After 30 seconds the song is revealed and nobody scores.
4. Press **I know it!** to buzz. The first player to press wins the buzz, the music pauses, and that player says
   the answer out loud. The other players see the title and mark **Correct** (the buzzer gets the points) or
   **Wrong** (−1). If you're the only player, you judge yourself.

**New game** (shown between rounds) resets every score to 0 and keeps the players and playlist.
Game state lives in memory, so restarting the container also starts over, and players have to join again.

## Setup

1. Create an app at https://developer.spotify.com/dashboard (Web API). Add redirect URI
   `http://127.0.0.1:5173/api/callback`. The app owner needs Spotify Premium.
2. `cp backend/.env.example backend/.env` and fill in the client ID and secret.

## Run

```sh
cd backend && uv run uvicorn main:app --port 8000
cd frontend && npm install && npm run dev   # http://127.0.0.1:5173
```

Open http://127.0.0.1:5173 (not `localhost`), log in, paste a playlist link.

## Docker (on the Pi)

```sh
rsync -a --exclude node_modules --exclude .venv ./ rp:~/rp-spotify/
ssh rp 'cd ~/rp-spotify && docker compose up -d --build'
```

The app runs on port 8765 by default; set `PORT` to change it. In the Spotify dashboard, add the redirect URI
`http://127.0.0.1:8765/api/callback`. Spotify only allows plain-http redirects to `127.0.0.1`, so do the
first login through a tunnel:

```sh
ssh -L 8765:localhost:8765 rp   # then open http://127.0.0.1:8765 on your Mac and log in
```

The token is kept in the `spotify-data` volume and refreshes itself, so after logging in once you can use
http://raspberrypi:8765 from any device on the network.

## Notes

- For playlists you own or collaborate on, the backend reads every track and picks one at random.
  Spotify doesn't let other apps read the tracks of anyone else's playlist, so for those it turns
  shuffle on and starts the playlist on the Pi, and Spotify chooses the track.
- The Pi only appears in the Web API device list after it has been used once (pick it from a Spotify app).
