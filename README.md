# spotify-guess

Two things in one web app, both on your own Spotify:

- **Now playing**: follow whatever your Spotify plays, with synced lyrics, what the lines mean, credits, the artist,
  the original release and the video, for listening closely to a song.
- **A guessing game** for a room of friends: songs play on any Spotify Connect device (a speaker, a computer, or
  librespot on a Raspberry Pi), and everyone buzzes in from any phone or computer.

Hosts log in with Spotify; players only need the room link. Here it runs at https://spotify.oreh.uk.

## The goal of Now playing

Meaningful listening, not discovery. Spotify's own app is built to keep you moving to the next thing: home feeds,
recommendations, autoplay, podcasts and promotions around every song. Now playing does the opposite. It stays on the
one song you're hearing and shows what helps you understand it (the lyrics as they're sung, what the lines mean, who
wrote and played it, where it came from) and nothing else. You pick what to play, from your own playlists and
albums; it doesn't suggest what to play next. New features for the tab are judged by that: do they help you hear
this song better, or are they one more thing to look at?

## Hosts and players

- **Hosts** log in with Spotify on the home page. While the Spotify app is in development mode, only accounts added
  in the Spotify dashboard (User Management) can log in, which makes that list the allow-list: to let someone host,
  the app's owner adds their name and their Spotify account's email there (see Setup for the limits). Each host plays
  on their own account and speakers, and stays logged in for 30 days. The account bar at the top shows who is logged in.
- **Rooms**: a host creates a room and shares its link (`#/r/<code>`). One room per host: **New room** ends the old
  one, and its link stops working.
- **Players** open the link and join with a name. No Spotify account, no login, nothing to add in the dashboard.
- Only the host sees the room's settings (playlist and speaker, since they use the host's Spotify) and the
  **Now playing** tab. Starting the next song, buzzing and judging are open to everyone in the room.

## How to play

1. Everyone opens the room link and joins with a name. Joining again with the same name keeps that score.
2. The host pastes a playlist link; anyone presses **Play a song**. The title stays hidden.
3. Points start at 12 and drop by 1 every 5 seconds. After 60 seconds the song is revealed and nobody scores.
4. Buzz with **Title**, **Artist** or **Both**, whichever you know. **Both** is worth the points on the timer;
   the title or the artist alone is worth half, rounded up. The first player to press wins the buzz, the music
   pauses, and that player says the answer out loud. The other players see the song and what was claimed, and mark
   **Correct** (the buzzer gets the points) or **Wrong** (−1). Claiming Both and getting only one right counts as
   wrong. If you're the only player, you judge yourself.
5. Press **I don't know** to give up for the round, after which you can't buzz. Once every player has
   given up, the song is revealed with no points.

**New game** (shown between rounds) resets every score to 0 and keeps the players and playlist.
**Speaker** (shown to the host between rounds) lists the Spotify Connect devices on the host's account and plays the
game on the one picked. Until someone picks one, the game uses the device that is active in Spotify (the one playing most
recently); if none is, Play asks you to pick a speaker. Phones and computers only appear while their Spotify app
is open, and their Spotify app shows the song title, so a speaker keeps the answer hidden.
Rooms and games live in memory, so restarting the container ends every room: hosts stay logged in, but create a new
room and share the new link.

**Now playing** (hosts only) follows whatever the host's Spotify plays, on any device: play/pause, skip, seek,
moving playback to another Connect device, and starting a song from the host's playlists or saved albums (the
library button beside the speaker's; it opens on the last playlist or album picked, with the song playing marked).
Starting music from the Spotify app works just as well; the tab follows it either way. When playback has been paused
long enough for Spotify to drop it, the last song stays on screen and play resumes it. It shows synced lyrics from [LRCLIB](https://lrclib.net) and, with a
Genius token, the Genius explanations of each line next to it as the line plays. While the host's room has a round on,
the tab hides the song so it can't give the answer away. Open it directly at `#now`.

Around the lyrics it explains the song, each piece from an open source:

- **Genres**: the artist's top three from [MusicBrainz](https://musicbrainz.org) (Spotify no longer gives genres to
  apps like this one). Tap one for a short description from Wikipedia.
- **The song** (Genius): all credits (writers, producers, players, engineers), the first release date when it's
  earlier than the edition playing, what it samples or covers and who sampled or covered it, and the Genius
  description.
- **The artist** (labelled Artist or Band): where they're from, active years and band members (MusicBrainz), and a
  bio (Genius).
- The song and the artist each fold to one row with a summary ("Sam Hardaker, Sia +2 · first released 2001";
  "London, United Kingdom · 1997–now"), so the lyrics start near the top; tap to open the whole card. Each stays
  open or closed for the next songs, remembered in the browser.
- **The original**: when a compilation, reissue or deluxe edition is playing, the player shows the song's first studio
  album or single on Spotify, and plays it within that album when tapped. Found with Spotify search (live versions,
  takes, mixes and edits don't count); development-mode apps get only 10 results, so a song released very often can
  miss its original.
- **The video**: the YouTube video Genius lists for the song, under the lyrics, if YouTube still has it and allows
  embedding (checked with oEmbed); otherwise a YouTube search link. It doesn't play by itself, and starts muted,
  since Spotify plays the sound. Opened at an IP address (local development) it shows the thumbnail linking to
  YouTube, since YouTube's player refuses those pages.
- Links to the song on Genius, its lyrics on LRCLIB, the video on YouTube, and the artist on Genius and MusicBrainz.

Lines with a Genius explanation are underlined: on a wide screen the explanation shows in a side panel as the line
plays, and tapping a line pins it (on a phone it opens under the line). Only explanations Genius has reviewed are
shown, and only when the Genius song has the same title and artist, so a cover's notes don't show up. Notes that
don't match a line, such as ones about a whole "[Intro]", are listed under **More notes** below the lyrics.

## Setup

1. Create an app at https://developer.spotify.com/dashboard (Web API). Add redirect URI
   `http://127.0.0.1:5173/api/callback`. The app owner needs Spotify Premium. If login comes back with
   `error=server_error`, the redirect URI you're using is most likely missing from the app's list.
   Add every host's Spotify account under **User Management** (the app's Settings, then **Add new user**: their name
   and the email of their Spotify account). Spotify still lets anyone else through its login page, but refuses their
   API requests (403), so the app stops there with "Spotify didn't accept this account". Playback control needs
   Premium on the host's account too. Development mode's limits
   ([quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes)):
   - At most 5 users per app. Apps that had more before Spotify's February 2026 changes keep them, but can't add
     beyond 5.
   - The app stops working if its owner's account loses Premium.
   - A request quota shared by all of the owner's development-mode apps, separate from the rate limit; past it Spotify
     answers 429 `QUOTA_EXCEEDED`. Spotify doesn't publish the numbers and says they may change.
   - There's no way out of these limits for a personal app: since May 2025 **extended quota mode** (no allowlist, any
     number of users) is open only to organizations, applying from a company email, with a launched service and at
     least 250k monthly active users. This app is for private use anyway (see below).

   A scope added later (like `user-library-read` for saved albums) needs no approval from the owner: a host who logs
   in again sees it on Spotify's consent screen and accepts it.
2. `cp backend/.env.example backend/.env` and fill in the client ID and secret.
3. Optional: for Genius explanations in the Now playing tab, create a client at https://genius.com/api-clients
   and put its client access token in `GENIUS_TOKEN`. Without it the tab shows lyrics only.

## Run

```sh
cd backend && uv run uvicorn app.main:app --port 8000 --reload   # restarts when a .py file changes
cd frontend && pnpm install && pnpm dev   # http://127.0.0.1:5173
```

Open http://127.0.0.1:5173 (not `localhost`), log in with Spotify, create a room, paste a playlist link. To try
it as a player, open the room link in a private window. Host tokens are saved in `backend/.tokens/`, one file
per account (`TOKEN_DIR`).

Checks (the backend is formatted and linted with ruff, the frontend with oxfmt and oxlint):

```sh
cd backend && uv run ruff format --check && uv run ruff check && uv run pytest
cd frontend && pnpm fmt:check && pnpm exec tsc -b && pnpm lint
```

Format: `uv run ruff format` in `backend`, `pnpm fmt` in `frontend`.

## Deploy (on the Pi)

The Pi runs the game as the `spotify-guess` service in the `raspbery` compose stack of
[andriyor/environment](https://github.com/andriyor/environment/tree/master/raspbery) (`stacks/apps.yml`).
That repo's README section "spotify-guess" covers the one-time setup. Docker builds the image straight
from this repo's `main` branch on GitHub. Credentials are in `~/apps/environment/raspbery/spotify-guess/.env`;
host tokens (`/data/tokens`), login sessions and looked-up songs (`/data/cache.db`) are in `spotify-guess/data`
next to it. For Genius explanations, add `GENIUS_TOKEN=...` to that `.env` and run the update command below.

To update after pushing to `main`, run this on the Pi from `~/apps/environment/raspbery`:

```sh
docker compose up -d --build spotify-guess
```

Rooms are in memory, so an update ends every room; hosts stay logged in.

The service listens on port 8765. A Cloudflare tunnel (cloudflared on the Pi) serves it at
https://spotify.oreh.uk; the hostname's service is `http://localhost:8765` (plain HTTP to the container).
The compose file sets `SPOTIPY_REDIRECT_URI=https://spotify.oreh.uk/api/callback`, and that URI must be in the
Spotify dashboard. Over https the login cookies are marked `Secure`.

Why it's public although only allowlisted hosts can log in: players join a room from their own phones with just the
link and no login, so without a public address the game would work only on the home Wi-Fi; and Spotify accepts a
login redirect only over https or to plain-http `127.0.0.1`, so without the domain a host could log in only on the Pi
or through an SSH tunnel. Being public exposes little: strangers see the home page but can't log in or open Now
playing, and they can't guess their way into a room (codes are 64 random bits). To lock it down further, put
Cloudflare Access in front of `/api/login` only, so just your email can start a login while rooms stay open to anyone
with the link; Spotify's allowlist already does much the same, so this is optional.

To run the image anywhere else, `compose.yaml` here is a standalone setup: `docker compose up -d --build`,
with credentials in `backend/.env`, tokens and cache in the `spotify-data` volume, and the port set by `PORT`
(default 8765). Without a domain, Spotify only allows plain-http redirects to `127.0.0.1`, so log in through a
tunnel (`ssh -L 8765:localhost:8765 <host>`, then open http://127.0.0.1:8765).

## Notes

- The library lists the songs only of playlists you own or collaborate on (the same Spotify rule as above); any
  other playlist shows a message and its **Play** button starts it from the top. Saved albums need the
  `user-library-read` scope, asked for at login since the library was added: a host who logged in before sees only
  playlists until they log out and in again. Earlier logins keep working because saved tokens are checked against
  the older scope list only (spotipy drops a token missing a scope it expects, then prompts on stdin).
- **Previous** on the first song of an album or playlist restarts it: Spotify refuses "previous" there (403), where
  its own app restarts the song.
- For playlists you own or collaborate on, the backend reads every track and picks one at random.
  Spotify doesn't let other apps read the tracks of anyone else's playlist, so for those it turns
  shuffle on and starts the playlist on the chosen speaker, and Spotify chooses the track.
- Now playing asks for the position every 3.5 seconds (and once when the song should end) and counts forward in
  between. The server asks Spotify at most every 2 seconds however many pages are open, so a pause or skip from
  another app can take a few seconds to show; the tab's own controls show at once (play/pause, skip and seek
  change the screen straight away and ask Spotify again a second later, since Spotify reports the old state for a moment). The first look-up of a song takes a few seconds
  (Genius is the slow part); results are saved in a SQLite file (`/data/cache.db` in
  Docker, `backend/.cache.db` locally, or `CACHE_PATH`), so restarts and deploys keep them, and looked up again after
  30 days, since Genius notes and credits grow over time. Delete the file to start fresh. Lyrics are
  matched to the Spotify track by artist, title, album and length (within 2 seconds).
- A librespot device only appears in the Web API device list after it has been used once (pick it from a
  Spotify app).

## Technical decisions

- **Hosts log in with Spotify; players don't.** The backend (FastAPI and spotipy) keeps a token file per host
  (`TOKEN_DIR/<spotify id>.json`, refreshed by spotipy) and plays on that host's Connect devices. Spotify's
  development-mode user list is the allow-list, so there's no separate access control (Cloudflare Access was the
  alternative, but would have made players log in too). The frontend is React, Vite and Tailwind, served by the
  backend in Docker.
- **Sessions in the SQLite cache.** A login sets an HttpOnly, SameSite=Lax session cookie (a random token, stored
  with the host's id in the same `cache.db`, expiring after its 30 days). The OAuth `state` is checked against a
  short-lived cookie, so nobody can log your browser into their account. Hosts are reloaded from the token files at
  startup.
- **Rooms in memory, found by an unguessable code.** One room per host, each with its own game; the room code
  (`secrets.token_urlsafe(8)`) is the only key players need. Nothing to set up, at the cost of ending rooms on
  restart.
- **Host-only routes by dependency.** FastAPI dependencies check the session (401), the room (404) and, for the
  playlist and speaker, that the caller is the room's host (403). Now playing and the artist and genre look-ups need
  a login, so the public site shows nothing without a login or a room link.
- **Polling, shared on the server.** Pages ask every 3.5 seconds; the server keeps Spotify's answer for 2 seconds
  behind a lock and drops it after any control, so the tab stays far below Spotify's rate limit however many pages
  are open. Between polls the page counts the position forward itself. Pushing updates (SSE) would be faster but is
  more code than the delay is worth so far.
- **No spoilers.** While the host's room has a round on, the host's Now playing routes answer `423` (now-playing
  answers `hidden`), so the tab can't be used to cheat.
- **The original found with Spotify search.** For a compilation, reissue or remaster, search the title and artist and
  keep the earliest album or single with the same title, leaving out live versions, demos and other mixes (unless
  the playing track is that mix) and anything more than 20 seconds longer or shorter. Results are cached per track.
- **Open sources instead of Spotify metadata.** Development-mode Spotify apps get no genres, key or tempo, so:
  LRCLIB for lyrics, Genius for explanations, credits, samples, release date and video, MusicBrainz for genres
  and artist facts, Wikidata and Wikipedia for genre descriptions. None need a key except Genius (a free token,
  optional).
- **Exact matches only.** Genius results count only if artist and title match, MusicBrainz only on an exact name
  with a high score, LRCLIB only within 2 seconds of the track's length, so a cover or a namesake never shows
  someone else's facts. Missing data is better than wrong data.
- **Fuzzy line matching.** Genius notes are tied to lyric fragments, which rarely match LRCLIB's lines exactly;
  they're matched word by word (`difflib`, 80% similar) and retried without bracketed ad-libs. Only reviewed
  (accepted or verified) Genius notes are shown.
- **Caches that don't hide outages.** Results are cached in memory (100 songs, 500 artists and genres) and in one
  SQLite file next to the Spotify token (Python's built-in `sqlite3`, no database server), including "not found",
  but a network error is never cached, so the next look-up retries. MusicBrainz is called at most once
  a second with the User-Agent it requires, and retried when it answers 503.
- **YouTube without the YouTube API.** The video id comes from Genius's media list, so there's no key or quota;
  the id is checked to be 11 safe characters, embedded from youtube-nocookie.com, never autoplayed and muted.
- **Icons from Lucide, brands copied.** Interface icons come from `lucide-react` (ISC, tree-shaken, one consistent
  set instead of emoji). Lucide has no brand marks, so the Genius, MusicBrainz and YouTube marks are copied from
  Simple Icons (CC0) into `brandIcons.ts`; LRCLIB's is drawn as text like its favicon. The favicon uses Spotify's
  colours but not its logo, so the site isn't taken for an official Spotify app.
- **TanStack Query for server data.** Polling (every second for the game, 3.5 seconds for Now playing, paused in a
  background tab), retrying MusicBrainz, and keeping each song's lyrics, artist and genre look-ups for the session
  are its options rather than hand-written timers and flags. Every control is an optimistic update
  (`usePlayerControl` in `entities/song`): cancel the poll in flight, show the expected state (paused, the new
  position, a skip from 0:00 until the next song is known), put the old answer back if Spotify refuses, and refresh
  once a second after the last tap. Counting the position forward and the
  song-end check stay custom.
- **Phones first.** On a narrow screen Now playing puts larger controls under the slider and adds a mini player at
  the bottom (song, progress, play/pause) instead of a sticky card over the lyrics; the page uses the whole iPhone
  screen (`viewport-fit=cover`) with safe-area padding. The song and artist cards fold to one row each
  (`FoldCard`, a styled `<details>`, so keyboard and screen readers work), keeping the lyrics near the top.
- **Frontend in Feature-Sliced layers.** `frontend/src` is split by layer, and each layer only imports from
  the ones below it, file by file (no `index.ts` barrels, which add files and slow Vite's dev reloads):
  - `app/`: entry point, hash routes (home, `#/r/<code>`, `#now`) and the host's header.
  - `pages/`: `home`, `game`, `now-playing` (data loading and layout).
  - `widgets/`: page blocks such as `account-bar`, `round`, `scoreboard`, `player-bar`, `lyrics`, `song-info`,
    `artist-info`.
  - `features/`: user actions: `join-game`, `share-room`, `pick-device`, `pick-from-library`, `explain-genre`,
    `play-original`.
  - `entities/`: `host` (`useMe`), `game` (state, points, `useGame`), `song` and `artist` (types and their
    queries).
  - `shared/`: the API client, `useStoredState` (state kept in the browser: folded cards, lyrics offset, Lines /
    Words, the library's last playlist or album), `clock` (m:ss) and UI pieces (`Button`, `Card`, `IconTile`, `FoldCard`, `LongText`, `SourceLink`, `YouTubeVideo`).
- **Backend in FastAPI's own layout.** `main.py` only builds the app; services are created once in its `lifespan`
  and kept on `app.state`, so importing the app opens no database:
  - `routers/`: `auth`, `rooms`, `now_playing`, one `APIRouter` each.
  - `dependencies.py`: what routes ask for, as typed `Annotated` aliases: the services, `CurrentHost`,
    `HostBetweenRounds` (423 during a round), `RoomDep`, `OwnRoom` (403 for anyone but the host).
  - `services/`: the domain and its sources: `game`, `hosts`, `music` (Spotify), `lyrics` (LRCLIB and Genius),
    `artists` (MusicBrainz and Wikipedia), `cache`, `text`.
  - `errors.py` (`AppError`, an error with its HTTP status, raised from anywhere), `schemas.py` (request bodies),
    `config.py` (settings from the environment).
- **Few dependencies, on purpose.** Libraries were weighed against the code they'd replace and left out when the
  saving was small:
  - `diskcache` instead of `cache.py`: unmaintained (last release 2023), pickles values, and keeps a folder in
    its own format, so switching would empty the cache and log every host out once.
  - `musicbrainzngs` instead of the MusicBrainz client: it returns its own XML-derived shapes, so the genre and
    member parsing would be rewritten to save about 25 lines.
  - `requests-cache`: it caches raw responses, while the app caches processed answers (lyrics with matched notes)
    and keeps sessions in the same store.
  - `pydantic-settings`: four environment values don't need it.
- **A domain for the login.** Spotify allows plain-http redirects only to `127.0.0.1`; the Cloudflare tunnel gives
  the Pi an https address, so hosts log in from any device.

## Tech debt

Known shortcuts, roughly worst first:

- **Rooms end on restart.** Rooms and games are in memory: a deploy ends every room and its link. Hosts stay logged in.
- **All hosts share one Spotify app.** Its rate limit covers every host together, and development mode caps how many
  users can be added; going past that needs Spotify's extended quota review, which also forbids games (see below).
- **Sessions can't be listed or revoked per host,** only by logging out on that browser, or by deleting the token
  file (which ends the host until they log in again).

- **A Spotify 429 could stall the tab.** spotipy retries a rate-limited call itself and sleeps for `Retry-After`,
  while the now-playing cache holds its lock, so every page's poll would wait behind it. Untested; failing fast and
  showing the last answer would be better.
- **Stale state right after a control.** A poll landing just after a tap can still get Spotify's old state, flip the
  screen back for a moment, and fill the server's 2-second cache with it. Better: the server caches the expected state
  after a control and returns it from the control endpoint, which would also replace the client's 1-second wait.
- **MusicBrainz calls are serialized under one lock, including the HTTP request.** That keeps the one-per-second
  rule simple, but a slow or retried request (up to 3 tries, 8 seconds each) holds up every other artist look-up.
- **Genre descriptions are found by name.** Wikidata's first hit whose description mentions genre, music or style
  wins, so an ambiguous genre name can show the wrong article. There's no rate limit or retry on Wikidata and
  Wikipedia calls.
- **Facts are per artist, first artist only.** Genres and artist info come from the track's first artist, so a
  feature or a side project shows the main artist's genres, not the song's.
- **The disk cache never shrinks:** old rows are refreshed on use, never deleted (expired sessions included).
- **The video doesn't follow Spotify.** Once started it runs on its own; pausing, skipping or seeking in the app
  doesn't reach it.
- **The frontend has no tests,** only type checks and lint. The layer rules (below) are kept by hand; no linter
  such as Steiger checks them.
- **Retry logic is ad hoc.** The page retries the artist look-up 3 times every 5 seconds; the backend retries
  MusicBrainz on 503; nothing else retries. A shared approach would make failures behave the same everywhere.
- **Not checked by hand:** a full room with a guest on another device, the song-end check (one extra poll when the
  song should finish), band members and samples on screen for more songs, the phone layout on a real iPhone (safe
  areas, a live round) rather than a narrow desktop window, and real controls with the optimistic state.
- **Icons are pinned copies** of Simple Icons 16.39.0; if a brand changes its mark, `brandIcons.ts` must be
  updated by hand.

## Similar apps

### Open source

| App | Kind | Music | Players use | Spotify Premium | Self-hosted | License | Answers checked by | Stars | Last update |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [Beatify](https://github.com/mholzi/beatify) | Home Assistant integration | Full tracks via Music Assistant, Sonos or Alexa; Spotify, Apple Music, Tidal, Plex and more | Own phone (QR join): year on a slider, or type the title and artist; optional multiple-choice artist bonus | A paid plan for streaming services | Yes (Home Assistant) | MIT | Automatic; players vote on close title answers | 241 | Dec 2026 |
| [Music Quiz](https://github.com/music-assistant/server/tree/dev/music_assistant/providers/music_quiz) | Music Assistant plugin (beta, in 2.10.15) | Full tracks from the Music Assistant library (Spotify, Jellyfin, local files…) on any of its speakers, or on every guest's phone | Own phone (QR join): multiple-choice song, timeline, title reveal, AI-worded trivia | Only if Spotify is the source | Yes (Music Assistant) | Apache-2.0 | Automatic | part of Music Assistant | Dec 2026 |
| [Quizify](https://github.com/anton-g/quizify) | Web app, local | Spotify | Any browser as a buzzer | Not stated | Yes (Vue, NestJS, MongoDB) | GPL-3.0 | Out loud, after the buzz | 18 | Jan 2022 |
| [Sonq](https://github.com/yanniz0r/sonq) | Web app, online | 30 s Deezer previews (dropped Spotify) | Own browser, first correct guess scores most | No | Partly (Bun, Docker) | None stated | Automatic | 3 | Nov 2026 |
| **spotify-guess** | Web app, room link | Full tracks on the host's Spotify Connect devices | Own phone: buzz Title / Artist / Both, others judge | Required (host only) | Yes (Docker) | None yet | The other players, Correct or Wrong | 0 | Dec 2026 |
| [TuneQuest](https://github.com/jpxd/tunequest) | Web app, Hitster-style | Spotify | Scan song cards, guess year and artist | Required | Yes (Next.js, Docker) | None stated | Players, against the card | 0 | Apr 2025 |

### Commercial apps

| App | Kind | Music | Players use | Spotify Premium | Answers checked by | Cost | Last update |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [BuzzerQuiz](https://apps.apple.com/app/id6757232157) | Phone app, local | Your Spotify playlists on a speaker | Own phone as a buzzer, fastest answers out loud to the host | Required for music | The host, out loud | Free | Jun 2026 |
| [Buzzer Connect](https://apps.apple.com/app/id6483760381) | Phone app, local | Spotify, controlled from the app | Own phone as a buzzer | Required | Out loud, after the buzz | Free | Apr 2026 |
| [Tapzz](https://apps.apple.com/app/id6754511325) (was Spotiguess) | Phone app, online and local | Short clips; Spotify optional for your own playlists | Pick the title from choices, or shout it out in the same room | Not stated | Automatic, or out loud in the same room | Free, subscription for unlimited quizzes | Nov 2026 |
| [Song Trivia](https://songtrivia.io/) | Web app and phone app, online | 10 s clips from its own catalogue | Own browser, join by code: pick the title from 4 choices, or type it | No, no account needed | Automatic | Free; Premium subscription in the app | 2026 (site) |
| [SongPop Party](https://apps.apple.com/app/id1551639567) | Game, online and local (Gameloft) | Its own licensed catalogue | Up to 8 players, multiple choice | No | Automatic | Not stated | Oct 2026 |
| [Music Roulette](https://apps.apple.com/app/id1086459730) | Phone app | Spotify | Guess which friend added each song to a shared playlist | Required | Automatic | Free | Jul 2021 |

Stars and last update are as of December 2026. Last update is the latest commit for open-source projects
and the latest App Store release for commercial apps (the site's copyright year for Song Trivia). The
commercial rows come from the apps' store listings and websites.

Beatify and Music Quiz are the closest: both are QR-join party games for a smart-home setup. Beatify runs in
Home Assistant and is the more polished party game, built around guessing the year, with 80 curated playlists
and many twists (steal, Triple-or-Nothing, Crowd Court votes on close answers); it fetches previews and release
years from outside services. Music Quiz is built into Music Assistant, needs no Home Assistant, plays from your
own library, and has a silent-disco mode where every guest hears the song on their own phone; it's still beta,
and only its optional AI features reach outside services. Both can play on the Pi speaker here, through Music
Assistant. Music Quiz is the one where you tap the song from a list of choices; in Beatify you slide to a year or
type the title and artist, and only its optional Artist Challenge and Movie Quiz bonuses are tap-to-choose.

What sets spotify-guess apart: players need no account, just the room link and a name, points drop every
5 seconds, you can claim just the title or just the artist for half the points, and the same site is a close-listening
companion for the host's Spotify.

Spotify's [Developer Policy](https://developer.spotify.com/policy) (section III) says not to build games,
including trivia quizzes, with the Spotify Platform. Quizify and TuneQuest carry the same warning, and
[SonGuess](https://github.com/ike-gg/songuess) dropped Spotify import because of it. This project is meant
for private use with your own account; don't run it publicly or for a business.

## TODO

### Game

- [ ] Drop players who closed the page (heartbeat), so "Everyone gave up" doesn't wait for them and they
  leave the scoreboard.
- [ ] Decide whether the buzzer should see the song while others judge (now hidden from the buzzer unless
  they play alone).
- [ ] Keep rooms across restarts (scores, players, playlist), so a deploy doesn't end them.
- [ ] Rename the game's title "Music guesser" (join screen and header) to match the project name.
- [x] Multiple rooms: separate games, each with its own players, playlist and speaker, joined by a room link.
- [x] Log in with Spotify for hosts, so a room plays on its host's account and devices.
- [ ] Let the host remove a player, or hand the room's settings to another host.
- [ ] Idea: a remote mode for players in different places. Everyone logs in and the server plays the same song on
  each player's own speaker. Open problems: each player's Spotify app shows the title (honor system only), every
  player needs Premium and a place in the dashboard's user list, out-loud judging needs typed answers checked
  automatically instead, and each player's timer has to start when their own playback does. Until then, a voice
  call sharing the host's audio does the job with the room link as it is.

### Now playing

- [x] Seek: tap a lyric line or the progress bar to jump there.
- [ ] Volume, shuffle and repeat controls, and a view of the queue.
- [x] Start something from the tab: pick a song from one of your playlists or saved albums.
- [ ] Search Spotify from the tab, to start a song that isn't in your library.
- [ ] A timing offset per song, for LRCLIB lyrics that run early or late.
- [ ] Word-by-word highlighting where LRCLIB has enhanced (per-word) timings.
- [ ] A fallback when LRCLIB has no lyrics: Genius's API has no lyrics text, so this needs another source.
- [x] Keep looked-up lyrics, artists and genres in `/data` so restarts and deploys don't make every song slow again.
- [ ] Push updates to open pages instead of each page polling every 3.5 seconds, so a change made in another
  Spotify app shows at once.
- [ ] A full-screen lyrics view for a TV or tablet.

Understanding the music, best value first. 1–3 are already in the Genius song data the tab fetches:

- [x] Credits: writers, producers and, for some songs, instruments or mix engineer (Genius `writer_artists`,
  `producer_artists`, `custom_performances`).
- [x] The original release date (Genius `release_date`), instead of the year of the edition Spotify plays (a
  remaster or reissue shows its own year).
- [x] Samples and covers: what the song samples or covers, and what later sampled or covered it (Genius
  `song_relationships`), each linking to that song.
- [x] What each genre means: a short description when you tap a genre pill (Wikidata finds the genre by name,
  its English Wikipedia article gives the summary).
- [x] About the artist: a short bio (Genius), where they're from, active years and band members (MusicBrainz).
- [x] The music video (YouTube, from the Genius song's media list).
- [ ] Key, tempo and time signature. Spotify stopped giving these to new apps in November 2024 and
  AcousticBrainz froze in 2022; GetSongBPM has them, with a key and a credit link.
- [ ] Song structure: mark the chorus by finding repeated blocks of lines in the synced lyrics (neither LRCLIB
  nor Genius's API has section labels).
- [ ] Translations for songs not in English, and explanations for lines Genius has none for (needs an AI model
  and its API cost).
- [ ] Your own notes on a song or a line, kept in `/data`.
