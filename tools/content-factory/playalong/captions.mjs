const captions = {
  "playalong-survival": `Six rounds. Three lives. No Googling.\n\nWhat did you score out of 6? 👇\n\n#footballquiz #footballtrivia #soccerquiz #verveq`,
  "playalong-higher-lower": `One wrong answer ends the run.\n\nDrop your streak from 0–6 👇\n\n2022/23 Premier League goals.\n\n#premierleague #footballquiz #higherorlower #verveq`,
  "playalong-grid-cell": `Manchester United × AC Milan.\n\nOne valid player. No Googling. Drop the name 👇\n\n#footballquiz #footballgrid #footballtrivia #verveq`,
};

export const captionFor = (slug) => {
  if (!captions[slug]) throw new Error(`No caption for ${slug}`);
  return captions[slug];
};
