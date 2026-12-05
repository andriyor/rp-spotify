import { Headphones } from "lucide-react";
import type { FormEvent } from "react";
import { Button, Card, ErrorBox, HeroIcon, Input, Title } from "../../shared/ui/ui";

export function JoinScreen({
  savedName,
  error,
  onJoin,
}: {
  savedName: string;
  error: string;
  onJoin: (name: string) => void;
}) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onJoin(String(new FormData(e.currentTarget).get("name")));
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-5 py-10">
      <div className="text-center">
        <HeroIcon icon={Headphones} />
        <Title />
        <p className="mt-2 text-zinc-400">
          Guess the song before everyone else. Join from any phone or computer.
        </p>
      </div>
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="name" className="text-sm font-medium text-zinc-300">
            Your name
          </label>
          <Input
            id="name"
            name="name"
            maxLength={20}
            required
            autoFocus
            autoComplete="nickname"
            defaultValue={savedName}
          />
          <Button type="submit" className="text-lg">
            Join the game
          </Button>
        </form>
        {error && <ErrorBox message={error} />}
      </Card>
    </main>
  );
}
