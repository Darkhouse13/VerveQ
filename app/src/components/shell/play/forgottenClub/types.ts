import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../../../convex/_generated/api";

export type SessionView = FunctionReturnType<typeof api.forgottenClub.startDaily>["session"];
export type Question = NonNullable<SessionView["question"]>;
/** Who is on the ticket. */
export type Player = Pick<Question, "first" | "last" | "no" | "look">;
/** A question that is over: how it went and every club with its points. */
export type Reveal = SessionView["history"][number];
export type Club = NonNullable<Reveal["club"]>;
export type Kit = Club["kit"];
export type GuessReply = FunctionReturnType<typeof api.forgottenClub.guess>;
