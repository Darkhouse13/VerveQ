/**
 * How long a login lasts without a visit; every visit starts it over
 * (funnel.sessionHeartbeat).
 *
 * The library's own rule is 30 days from the day it was made, played or not. A
 * guest has nothing else to be known by, so whoever came every day was a
 * stranger on day 31, streak and results gone (found 28 December 2026).
 */
export const LOGIN_LASTS_MS = 365 * 24 * 60 * 60 * 1000;
