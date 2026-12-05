// YouTube's embedded player refuses pages opened at an IP address (local development at 127.0.0.1).
const OPENED_AT_IP = /^[\d.]+$|^\[/.test(location.hostname);

// Shown ready but not playing; if started it's muted, since Spotify is already playing the sound.
export function YouTubeVideo({ id }: { id: string }) {
  if (OPENED_AT_IP) {
    return (
      <a
        href={`https://www.youtube.com/watch?v=${id}`}
        target="_blank"
        rel="noreferrer"
        className="relative block aspect-video w-full overflow-hidden rounded-2xl bg-black"
      >
        <img
          src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
          alt="Music video on YouTube"
          loading="lazy"
          className="size-full object-cover opacity-80"
        />
        <span className="absolute inset-0 grid place-items-center">
          <span className="rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white">
            Watch on YouTube
          </span>
        </span>
      </a>
    );
  }
  return (
    <iframe
      title="Music video"
      src={`https://www.youtube-nocookie.com/embed/${id}?mute=1&playsinline=1`}
      allow="encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      loading="lazy"
      className="aspect-video w-full rounded-2xl bg-black"
    />
  );
}
