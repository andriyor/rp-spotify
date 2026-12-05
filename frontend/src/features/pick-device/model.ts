export type Device = { id: string; name: string; type: string; is_restricted: boolean };
// The device playing now, as the game state and the now-playing state both report it.
export type CurrentDevice = { id: string; name: string; type?: string } | null;
