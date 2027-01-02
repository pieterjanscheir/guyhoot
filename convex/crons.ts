import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.daily("remove old games", { hourUTC: 4, minuteUTC: 17 }, internal.games.cleanUp, {});
crons.daily("remove old scores", { hourUTC: 4, minuteUTC: 27 }, internal.quizzes.cleanUp, {});
export default crons;
