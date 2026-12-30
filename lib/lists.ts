// Lists that only ever grow (a client's projects, decided requests) show a few and say how many more there are.

/** The ones to show and the ones to fold away. One over the limit still shows: "1 more" takes the room of the one it hides. */
export function cutOff<T>(items: T[], limit: number): { shown: T[]; rest: T[] } {
  const at = items.length <= limit + 1 ? items.length : limit;
  return { shown: items.slice(0, at), rest: items.slice(at) };
}
