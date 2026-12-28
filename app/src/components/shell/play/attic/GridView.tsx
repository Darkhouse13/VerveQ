/**
 * VerveGrid in 3D: a cabinet with nine holes; every right name puts a figure
 * in one. The search is a plain page over the scene: typing a name wants all
 * the room a phone has left above its keyboard.
 *
 * As on the flat board, nothing here hints at an answer: a hole says what it
 * is worth only once it is filled, and the search shows results as served.
 */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import { countryName } from "@/lib/countryName";
import { positionName } from "@/lib/positionName";
import type { VerveGridViewModel } from "@/hooks/useVerveGrid";
import { clubKit } from "./clubKit";
import { Keys } from "../keyboard/Keys";
import { addKey, dropKey, useOwnKeys } from "../keyboard/useOwnKeys";
import { breakable, fitPlate, inkOn, useStage } from "./stage";
import { Line } from "./Typing";

const PLAIN = "#c9a66b";
const WOOD = { p: "plain", a: PLAIN, b: PLAIN, s: PLAIN, k: PLAIN };
const TIER_KEY = { rare: "grid.tierRare", uncommon: "grid.tierUncommon", common: "grid.tierCommon" } as const;

/** The name a crowd would shout: the last word, unless that is too short to tell. */
const shirtName = (name: string) => {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1];
  return last.length > 3 || parts.length === 1 ? last : parts.slice(-2).join(" ");
};

export function GridView({ vm, before, after }: { vm: VerveGridViewModel; before?: ReactNode; after?: ReactNode }) {
  const { t, i18n } = useTranslation("play");
  const own = useOwnKeys();
  const cab = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const opened = useRef<number | null>(null);
  const stood = useRef<Array<string | undefined>>([]);
  const stage = useStage({ lift: () => 0 });
  const s = () => stage.current;
  const { rows, cols, cells, lastVerdict, searchOpen, activeCriteria, sending } = vm;

  useEffect(() => {
    s()?.tell("deal", { i: 0 });
    stood.current = [];
    for (let i = 0; i < cells.length; i++) s()?.world()?.pads.picture(i, null);
    s()?.fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new grid, nothing else, deals
  }, [rows]);
  // Every right name stands in its hole, in the shirt of the club beside it.
  useEffect(() => {
    const world = s()?.world();
    if (!world) return;
    cells.forEach((cell, i) => {
      if (!cell.correct || stood.current[i] === cell.guessedPlayerName) return;
      stood.current[i] = cell.guessedPlayerName;
      const kit = clubKit(rows[cell.rowIdx]?.label ?? "") ?? clubKit(cols[cell.colIdx]?.label ?? "") ?? WOOD;
      world.pads.picture(i, world.icon(i, kit, 7 + i, { skin: 0, hair: 0, h: [], wood: 1 }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells, rows]);
  const said = useRef(lastVerdict);
  useEffect(() => {
    if (lastVerdict && lastVerdict !== said.current) s()?.tell("reveal", { correct: lastVerdict.correct });
    said.current = lastVerdict;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastVerdict]);
  // Names as large as their plates allow, on this phone and in this language.
  useLayoutEffect(() => {
    const fit = () => cab.current?.querySelectorAll<HTMLElement>(".at-ax[data-pad]").forEach((e) => fitPlate(e, 17, 11, 9));
    if (searchOpen || !cab.current) return;
    fit();
    // The cabinet changes size with the phone, and when the tier control leaves.
    const watch = new ResizeObserver(fit);
    watch.observe(cab.current);
    return () => watch.disconnect();
  }, [rows, searchOpen]);
  // The line takes the focus in the same tap, or a phone will not raise its keyboard.
  useLayoutEffect(() => {
    if (searchOpen) {
      opened.current = vm.activeCellIndex;
      input.current?.focus({ preventScroll: true });
    } else if (opened.current !== null) {
      cab.current?.querySelector<HTMLElement>(`[data-i="${opened.current}"]`)?.focus({ preventScroll: true });
      opened.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchOpen]);

  const plate = (label: string, axis: "row" | "col", i: number) => {
    const kit = clubKit(label);
    return (
      <div key={`${axis}${i}`} className="at-ax" data-axis={axis} data-pad="plate" data-c={kit?.a ?? "cream"} data-ink={kit ? inkOn(kit.a) : "dark"} style={kit ? ({ "--own": kit.a } as React.CSSProperties) : undefined}>
        <span>{breakable(label)}</span>
      </div>
    );
  };
  const hole = (i: number) => {
    const cell = cells[i];
    const done = cell?.correct !== undefined;
    const sent = sending?.cellIndex === i;
    const name = sent ? sending.name : cell?.guessedPlayerName;
    const what = `${cols[i % 3]?.label ?? ""} × ${rows[(i / 3) | 0]?.label ?? ""}`;
    const state = !done && vm.gameOver ? t("grid.missed") : name;
    return (
      <button
        key={i}
        type="button"
        className={vm.shakeCellIndex === i ? "at-cell at-shake" : "at-cell"}
        data-i={i}
        data-pad="hole"
        data-c="wood"
        data-pic={cell?.correct ? i : undefined}
        data-lit={done ? (cell.correct ? "right" : "wrong") : sent ? "on" : undefined}
        data-cell={done ? (cell.correct ? "right" : "wrong") : vm.gameOver ? "missed" : "empty"}
        aria-label={state ? `${what}: ${state}` : `${what}: ${t("grid.tapToPick")}`}
        aria-disabled={done || vm.gameOver || !!sending || undefined}
        aria-busy={sent || undefined}
        onClick={() => vm.openCell(i)}
      >
        <span>{(done || sent) && name ? shirtName(name) : vm.gameOver ? "—" : ""}</span>
      </button>
    );
  };

  const query = vm.searchQuery.trim();
  const asked = query.length >= vm.minChars;
  if (searchOpen && activeCriteria) {
    return (
      <div
        className="at-find"
        role="dialog"
        aria-modal="true"
        aria-label={`${activeCriteria.colLabel} × ${activeCriteria.rowLabel}`}
        onKeyDown={(e) => e.key === "Escape" && vm.closeSheet()}
      >
        <p className="at-fw">
          <b>{activeCriteria.colLabel}</b> × <b>{activeCriteria.rowLabel}</b> <em>{t("grid.guessesLeft", { count: vm.remainingGuesses })}</em>
        </p>
        <Line
          value={vm.searchQuery}
          onChange={vm.setSearchQuery}
          label={t("grid.searchPlaceholder")}
          own={own}
          inputRef={input}
          testId="grid-search-input"
          enterKeyHint="search"
        />
        <ul className="at-fl" aria-live="polite">
          {!asked ? (
            <li className="at-none">{t("grid.minCharsHint", { count: vm.minChars })}</li>
          ) : vm.searchResults === undefined ? (
            <li className="at-none">{t("grid.searching")}</li>
          ) : vm.searchResults.length === 0 ? (
            <li className="at-none">{t("grid.noPlayersFound")}</li>
          ) : (
            vm.searchResults.map((player) => (
              <li key={player.externalId}>
                <button
                  type="button"
                  className="at-paper"
                  disabled={vm.submitting || player.used}
                  onClick={() => vm.selectPlayer({ externalId: player.externalId, name: player.name })}
                >
                  {player.name}
                  {player.used ? (
                    <small>{t("grid.usedAlready")}</small>
                  ) : (player.position || player.nationality) && <small>{[player.position && positionName(player.position, t), player.nationality && countryName(player.nationality, i18n?.language)].filter(Boolean).join(" · ")}</small>}
                </button>
              </li>
            ))
          )}
        </ul>
        {own ? (
          <Keys
            testId="grid-search"
            disabled={vm.submitting}
            onLetter={(k) => vm.setSearchQuery(addKey(vm.searchQuery, k))}
            onSpace={() => vm.setSearchQuery(addKey(vm.searchQuery, " "))}
            onDelete={() => vm.setSearchQuery(dropKey(vm.searchQuery))}
          />
        ) : (
        <p className="at-lock">
          <Trans i18nKey="grid.lockInReassurance" ns="play" components={{ strong: <b /> }} />
        </p>
        )}
        <button type="button" className="at-go at-s" data-pad="key" data-c="slate" onClick={vm.closeSheet} data-testid="grid-search-close">
          {t("grid.close")}
        </button>
      </div>
    );
  }
  const worth = lastVerdict && cells[lastVerdict.cellIndex];
  return (
    <div className="at-fill" data-foot={before || after ? "" : undefined}>
      <p className="at-ask at-gq" aria-live="polite" data-testid="grid-verdict" data-ok={sending ? undefined : lastVerdict?.correct}>
        {sending ? (
          <span>{t("careerPath.checking")}</span>
        ) : lastVerdict ? (
          <>
            <span>{t(lastVerdict.correct ? "grid.verdictRight" : "grid.verdictWrong", { name: lastVerdict.name })}</span>
            {lastVerdict.correct && lastVerdict.points != null && (
              <em>
                {worth?.rarityTier ? `${t(TIER_KEY[worth.rarityTier])} ` : ""}+{lastVerdict.points}
              </em>
            )}
          </>
        ) : (
          <span>{t("grid.ask")}</span>
        )}
      </p>
      <div ref={cab} className="at-cab" data-testid="grid-board">
        <div className="at-ax" />
        {cols.map((c, i) => plate(c.label, "col", i))}
        {rows.flatMap((r, ri) => [plate(r.label, "row", ri), ...cols.map((_, ci) => hole(ri * 3 + ci))])}
      </div>
      {(before || after) && <div className="at-foot">{after ?? before}</div>}
    </div>
  );
}
