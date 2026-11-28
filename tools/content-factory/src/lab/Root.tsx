import React from "react";
import { Composition } from "remotion";
import GRID from "./grid.json";
import { GuessWho, GUESSWHO_TOTAL } from "./guesswho/GuessWho";
import { WhosOlder, OLDER_TOTAL } from "./older/WhosOlder";
import { TheXI, XI_TOTAL } from "./xi/TheXI";
import { ClubOlder, CLUBOLDER_TOTAL } from "./clubolder/ClubOlder";
import { MissingLetters, LETTERS_TOTAL, OneClub, ONECLUB_TOTAL } from "./letters/MissingLetters";
import { MissingClub, MISSINGCLUB_TOTAL } from "./missingclub/MissingClub";
import { CareerPath, CAREERPATH_TOTAL } from "./careerpath/CareerPath";
import { DidHe, DIDHE_TOTAL } from "./didhe/DidHe";

const base = { fps: GRID.fps, width: 1080, height: 1920 } as const;

export const LabRoot: React.FC = () => (
  <>
    <Composition id="LabGuessWho" component={GuessWho} durationInFrames={GUESSWHO_TOTAL} {...base} />
    <Composition id="LabWhosOlder" component={WhosOlder} durationInFrames={OLDER_TOTAL} {...base} />
    <Composition id="LabClubOlder" component={ClubOlder} durationInFrames={CLUBOLDER_TOTAL} {...base} />
    <Composition id="LabMissingLetters" component={MissingLetters} durationInFrames={LETTERS_TOTAL} {...base} />
    <Composition id="LabOneClub" component={OneClub} durationInFrames={ONECLUB_TOTAL} {...base} />
    <Composition id="LabMissingClub" component={MissingClub} durationInFrames={MISSINGCLUB_TOTAL} {...base} />
    <Composition id="LabCareerPath" component={CareerPath} durationInFrames={CAREERPATH_TOTAL} {...base} />
    <Composition id="LabDidHe" component={DidHe} durationInFrames={DIDHE_TOTAL} {...base} />
    <Composition id="LabTheXI" component={TheXI} durationInFrames={XI_TOTAL} {...base} />
  </>
);
