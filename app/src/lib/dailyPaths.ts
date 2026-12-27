/** Routes behind SessionRoute (App.tsx): a guest is signed in on arrival. */
export const DAILY =
  /^\/(older|whos-older|letters|missing-letters|forgotten|forgotten-club|top10|top-10|daily|daily-quiz|daily-survival|blitz|higher-lower|higherlower|verve-grid|vervegrid)\/?$/;

export const isDailyPath = (pathname: string): boolean => DAILY.test(pathname);
