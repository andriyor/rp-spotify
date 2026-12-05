// Shown ready but not playing; if started it's muted, since Spotify is already playing the sound.
export function YouTubeVideo({ id }: { id: string }) {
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
