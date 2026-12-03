import catalog from "./levels.generated.json";
import { validateLevel, type Level } from "./engine";

export const LEVELS = catalog as unknown as Level[];
export const CHAPTERS = ["Beginner", "Easy", "Medium", "Hard", "Expert"];
export const validationReport = LEVELS.map((level) => ({ id: level.id, errors: validateLevel(level), solution: level.optimal }));
