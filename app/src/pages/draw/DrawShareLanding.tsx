/**
 * A friend's result, /s/r/:slug: what they made of today's players and one
 * button to do better, on the page every game ends on. Your own link shows
 * your own result, not a dare to beat yourself.
 *
 * getSharedRun counts the visit on the server (a mutation); the payload holds
 * no player names, so nothing about the day's game is given away.
 */
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { RunOutcome } from "@/lib/drawEngine";
import { StageFrame } from "@/components/shell/play/PlayStage";
import { HeroPill, ResultHero } from "@/components/shell/play/result/ResultHero";
import { Button } from "@/components/ui/button";
import { useDrawT } from "@/components/draw/drawI18n";
import { outcomeLabel } from "@/components/draw/share";
import "@/components/draw/draw.css";

/** The getSharedRun found-payload, as the landing renders it. */
export interface SharedRunPayload {
  boardNumber: number;
  dateKey: string;
  outcome: RunOutcome;
  trail: string;
  identity: string | null;
  score: number;
  isToday: boolean;
  /** The visitor's own run; absent from a server that does not say yet. */
  mine?: boolean;
}

function Landing({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const t = useDrawT();
  return (
    <div className="notranslate" translate="no">
      <StageFrame mode="draw" title={t("title")} onExit={() => navigate("/")} exitLabel={t("home")}>
        {children}
      </StageFrame>
    </div>
  );
}

/** Pure render half, exported for the contract test (words + routing). */
export function DrawShareLandingView({ payload, onConvert }: { payload: SharedRunPayload; onConvert: () => void }) {
  const navigate = useNavigate();
  const t = useDrawT();
  const score = Math.round(payload.score).toLocaleString("en-US");
  const beat = payload.isToday && !payload.mine;
  return (
    <Landing>
      <div className="flex flex-col gap-4 text-center" data-testid="draw-share-landing">
        <ResultHero
          eyebrow={`${t(payload.mine ? "landing.yours" : "landing.friend")} · #${payload.boardNumber}`}
          score={score}
          caption={t("result.points")}
          testId="draw-share-score"
        >
          <p className="mt-3 text-title" aria-hidden="true">
            {payload.trail}
          </p>
          <p className="mt-1 text-body font-bold">{outcomeLabel(payload.outcome, t)}</p>
          {payload.identity && <HeroPill>{payload.identity}</HeroPill>}
        </ResultHero>
        {!payload.mine && <p className="text-body-sm">{t(payload.isToday ? "landing.same" : "landing.old")}</p>}
        <Button
          variant="primary"
          size="lg"
          block
          data-testid="draw-share-landing-cta"
          onClick={() => {
            if (!payload.mine) onConvert();
            navigate("/draw");
          }}
        >
          {beat ? t("landing.beat", { n: score }) : payload.isToday ? t("round.result") : t("landing.play")}
        </Button>
      </div>
    </Landing>
  );
}

function NotFound() {
  const navigate = useNavigate();
  const t = useDrawT();
  return (
    <Landing>
      <div className="dr-rules text-center" data-testid="draw-share-landing-missing">
        <h2>{t("landing.missing")}</h2>
        <p>{t("landing.missingBody")}</p>
        <Button variant="primary" size="lg" block onClick={() => navigate("/draw")}>
          {t("landing.play")}
        </Button>
      </div>
    </Landing>
  );
}

export default function DrawShareLanding() {
  const { slug = "" } = useParams<{ slug: string }>();
  const t = useDrawT();
  const getSharedRun = useMutation(api.drawShare.getSharedRun);
  const recordShareConvert = useMutation(api.drawShare.recordShareConvert);
  const [state, setState] = useState<"loading" | "missing" | SharedRunPayload>("loading");

  useEffect(() => {
    let cancelled = false;
    getSharedRun({ slug })
      .then((result) => !cancelled && setState(result.found ? result : "missing"))
      // No dead spinner: the way into the game stays open.
      .catch(() => !cancelled && setState("missing"));
    return () => {
      cancelled = true;
    };
  }, [getSharedRun, slug]);

  if (state === "loading") {
    return (
      <Landing>
        <p className="py-8 text-center font-bold" role="status">
          {t("loading")}
        </p>
      </Landing>
    );
  }
  if (state === "missing") return <NotFound />;
  return (
    <DrawShareLandingView
      payload={state}
      // Fire-and-forget: an analytics write must never block or break routing.
      onConvert={() => void recordShareConvert({ slug }).catch(() => {})}
    />
  );
}
