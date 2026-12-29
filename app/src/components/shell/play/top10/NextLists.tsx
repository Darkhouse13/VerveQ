/**
 * The lists to choose from after a Top 10: one of each kind, and three others
 * for the asking. They used to be dealt unseen, and people gave up list after
 * list, looking for one they would like. One left half-way stands first.
 */
import { useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { useTranslation } from "react-i18next";
import { ChevronRight, ListOrdered, Shuffle, Target, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { track } from "@/lib/analytics";
import { top10Kind, top10Tag, type Top10ListName } from "@/lib/top10Words";
import { api } from "../../../../../convex/_generated/api";

const ICON: Record<string, typeof Trophy> = { table: ListOrdered, winners: Trophy, award: Trophy };

export function NextLists({ onPick, busy, intoView = false }: { onPick: (listId: string) => void; busy: boolean; /** Opened by a tap further up: brought to where it can be seen. */ intoView?: boolean }) {
  const { t } = useTranslation("play");
  const [shown, setShown] = useState<string[]>([]);
  const fresh = useQuery(api.top10.getChoice, { shown });
  // The last three stay up while others are fetched: nothing jumps.
  const last = useRef(fresh);
  if (fresh) last.current = fresh;
  const choice = fresh ?? last.current;

  const box = useRef<HTMLElement>(null);
  const ready = !!choice;
  useEffect(() => {
    if (intoView && ready) box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [intoView, ready]);

  const row = (list: Top10ListName & { id: string }, place: number, line: string) => {
    const Icon = ICON[list.type] ?? Target;
    return (
      <li key={list.id}>
        <Card
          interactive
          elevation="lifted"
          disabled={busy || !fresh}
          onClick={() => {
            track("top_10_list_chosen", { type: list.type, comp: list.comp, place, passed_over: shown.length });
            onPick(list.id);
          }}
          data-testid="top-10-choice"
          data-list={list.id}
          padding="none"
          className="flex min-h-14 items-center gap-3 p-3"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-yellow text-ink neo-border" aria-hidden="true">
            <Icon size={22} strokeWidth={2.5} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-heading font-bold text-body">{top10Tag(t, list)}</span>
            <span className="block text-meta text-muted-foreground">{line}</span>
          </span>
          <ChevronRight size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        </Card>
      </li>
    );
  };

  return (
    <section ref={box} aria-labelledby="top-10-next-lists" className="scroll-mb-4" data-testid="top-10-next-lists">
      <h2 id="top-10-next-lists" className="mb-3 font-heading font-bold text-title-sm">
        {t("top10.choose")}
      </h2>
      {/* Room for three from the start: the buttons below do not move when they arrive. */}
      <ul className="flex min-h-[15rem] flex-col gap-3">
        {choice?.open && row(choice.open, 0, t("top10.halfway", { n: choice.open.score }))}
        {choice?.lists.map((l, i) => row(l, i + 1, top10Kind(t, l)))}
      </ul>
      <Button
        variant="ghost"
        size="md"
        block
        className="mt-1"
        disabled={busy || !fresh}
        onClick={() => {
          track("top_10_lists_passed_over", { passed_over: shown.length });
          setShown((s) => [...s, ...(choice?.lists ?? []).map((l) => l.id)]);
        }}
        data-testid="top-10-other-lists"
      >
        <Shuffle size={18} aria-hidden="true" />
        {t("top10.others")}
      </Button>
    </section>
  );
}
