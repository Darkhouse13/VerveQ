/** One tap: would this player use an app version (lib/appQuestion)? */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { answerAppQuestion, appQuestionShown } from "@/lib/appQuestion";

export function AppQuestion() {
  const { t } = useTranslation("shell");
  const [answered, setAnswered] = useState(false);
  const counted = useRef(false);
  const card = useRef<HTMLDivElement>(null);
  // Counted when it is on screen, not when it is somewhere below it.
  useEffect(() => {
    if (!card.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || counted.current) return;
        counted.current = true;
        appQuestionShown();
      },
      { threshold: 0.6 },
    );
    io.observe(card.current);
    return () => io.disconnect();
  }, []);
  const say = (answer: "yes" | "no") => {
    answerAppQuestion(answer);
    setAnswered(true);
  };
  return (
    <div ref={card} className="rounded-lg bg-card neo-border p-3 text-center" data-testid="app-question">
      <p className="font-heading text-body-sm font-bold" role={answered ? "status" : undefined}>
        {t(answered ? "app.question.thanks" : "app.question.ask")}
      </p>
      {!answered && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={() => say("yes")} data-testid="app-question-yes">
            {t("app.question.yes")}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => say("no")} data-testid="app-question-no">
            {t("app.question.no")}
          </Button>
        </div>
      )}
    </div>
  );
}
