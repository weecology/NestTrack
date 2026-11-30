import { useCallback } from "react";
import { useSearchParams } from "react-router";

// The open sequence and date live in the link, like
//   /annotate?sequence=6thBridge_2023_10&date=2023-02-17
// so a refresh, the Back button, or a pasted link lands on the same photo.
// The annotator's name is never in the link: a link opens as whoever opens it.
export function usePlaceInUrl() {
  const [params, setParams] = useSearchParams();

  // Opening a sequence adds a step to the browser's history, so Back returns
  // to the one before it. It starts on its first date.
  const goToSequence = useCallback(
    (sequenceId: string) => {
      setParams((current) => {
        const next = new URLSearchParams(current);
        next.set("sequence", sequenceId);
        next.delete("date");
        return next;
      });
    },
    [setParams]
  );

  // A date change rewrites the current step instead of adding one, so Back
  // never walks through every date you flipped past. The date is the flight
  // date, not a frame number, because a re-import can renumber frames.
  const setDay = useCallback(
    (sequenceId: string, day: string) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("sequence", sequenceId);
          next.set("date", day);
          return next;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  return { sequenceId: params.get("sequence"), day: params.get("date"), goToSequence, setDay };
}
