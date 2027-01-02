import type { Spot } from "./spot";

export type QuestionType = "choice" | "boolean" | "text" | "poll" | "estimate" | "order" | "cloud" | "pin" | "slide";

/** With a picture the text may be empty: under a flag it would give the answer away. */
export type Option = { id: string; text: string; image?: string };

export type Question = {
  id: string;
  type: QuestionType;
  prompt: string;
  /** Data URL, or a Convex storage URL once saved there. */
  image?: string;
  /** The picture starts blurred and gets sharp while the time runs. */
  slow?: boolean;
  /** A sound the big screen plays, stored like the picture. */
  clip?: string;
  seconds: number;
  double: boolean;
  /** For "order" these are in the right order; screens show them mixed, see `shownOptions`. */
  options: Option[];
  /** Ids of the right options (choice / boolean). */
  correct: string[];
  /** Accepted spellings (text). */
  accepted: string[];
  /** The true value and its unit (estimate). */
  target?: number;
  unit?: string;
  /** The right place on the picture (pin). */
  spot?: Spot;
  /** Shown after the answer is revealed. On a slide, which asks nothing, the text under its title. */
  note?: string;
  /** Only for whoever hosts: on the remote control and the printed answers, never on another screen. */
  cue?: string;
  /** A slide with a clock on it, for a break. It only tells the time: the host moves on, or autopilot does. */
  minutes?: number;
  /** Only in a game: the host found something wrong with it, so it does not count. */
  off?: boolean;
  /** Only in a game: a tie-breaker between these names. The others watch. */
  among?: string[];
};

export type Quiz = {
  id: string;
  title: string;
  description: string;
  emoji: string;
  questions: Question[];
  updatedAt: number;
};

export type Look = { body: number; eyes: number; hat: number };

export type Phase =
  | "lobby"
  | "ready"
  | "question"
  | "reveal"
  | "standings"
  | "finished";

export type Player = {
  id: string;
  name: string;
  look: Look;
  bot: boolean;
  /** Index into TOKENS while playing in teams. */
  team?: number;
  score: number;
  streak: number;
  bestStreak: number;
  /** The streak before the latest question, for when an answer turns out to be right after all. */
  streakBefore?: number;
  /** The best streak before it, for when the host takes the question out. */
  bestBefore?: number;
  correctCount: number;
  /** Total response time over correct answers, for the "quickest" award. */
  correctMs: number;
  /** Question on which the one-per-game Big Splash was played. */
  bigHootOn: string | null;
  /** Rank before the latest question was scored. */
  previousRank: number | null;
  joinedAt: number;
};

export type Answer = {
  choices: string[];
  text: string;
  bigHoot: boolean;
  ms: number;
  /** Both stay null until the question closes, so nothing leaks early. */
  correct: boolean | null;
  points: number | null;
  /** What changed when the host counted it as right after all, to be able to undo that. */
  before?: { points: number; bestStreak: number };
};

export type Game = {
  pin: string;
  quiz: Quiz;
  phase: Phase;
  index: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  locked: boolean;
  /** The game moves on by itself, so the host can play along. */
  auto?: boolean;
  /** Someone practising alone: no clock, and an estimate is judged by itself. Never stored. */
  solo?: boolean;
  /** Play only this many questions, picked when the game starts. */
  length?: number;
  /** Questions and options were put in a random order. */
  shuffled?: boolean;
  /** Secret of the host's phone that may move the game on. */
  remote?: string;
  /** Open invitation to become that phone. */
  remoteCode?: string;
  /** When that invitation was made. */
  remoteCodeAt?: number;
  /** A right answer earns the same however long it took. */
  calm?: boolean;
  /** Every question stays open twice as long. */
  roomy?: boolean;
  /** How the quiz was before shuffling: its questions, each with its options. */
  unshuffled?: { id: string; options: string[] }[];
  /** The game that *Play again* made after this one. The big screen goes there, also when a phone asked for it. */
  again?: string;
  /** Only names from the dice, so nobody makes up a rude one. */
  dice?: boolean;
  /** Phones show pictures and play sounds too, for people who do not see the big screen. */
  apart?: boolean;
  /** Everyone against the quiz: one score for the whole room, and no ranking. */
  together?: boolean;
  /** When each question closed, in order: tells who was there for it. Absent in older games. */
  closedAt?: number[];
  /** How many were closest to each estimate, in the same order, and 0 for other questions. Absent in older games. */
  closestAt?: number[];
  /** The game this host started afterwards, so phones can move along. */
  nextPin?: string;
  /** Number of teams; absent when everyone plays for themselves. */
  teams?: number;
  players: Record<string, Player>;
  /** questionId -> playerId -> answer */
  answers: Record<string, Record<string, Answer>>;
  createdAt: number;
};

/** One line in the list of games a host has run. */
export type GameSummary = {
  pin: string;
  title: string;
  emoji: string;
  phase: Phase;
  createdAt: number;
  players: number;
  together?: boolean;
  /** Everyone in first place; empty until the end, for team games, and when nobody has a shell. */
  winners: string[];
  winningTeams: number[];
};

/** Several games in a row, added up. */
export type Evening = { rounds: number; standings: { name: string; look: Look; score: number; rounds: number; rank: number }[] };

/** One question of a finished game, as one player answered it. */
export type ReviewLine = { type: QuestionType; prompt: string; given: string | null; answers: string[]; correct: boolean; /** Of the right options, or where to tap. */ pictures?: string[]; place?: { image: string; spot: Spot }; /** Where this player tapped. */ tapped?: string };

/** What the host's phone shows. It knows the answers all the time. */
export type RemoteView = {
  pin: string;
  title: string;
  phase: Phase;
  index: number;
  total: number;
  /** What people call it, without slides. Null on a slide. */
  number: Numbering | null;
  phaseEndsAt: number | null;
  /** When the break on the screen is over. */
  breakEndsAt?: number;
  players: number;
  answered: number;
  question: { id: string; type: QuestionType; prompt: string; answers: string[]; note?: string; cue?: string; off?: boolean; /** Whether there are shells to win. */ scored: boolean; /** Where to tap, when that is the answer. */ place?: { image: string; spot: Spot } } | null;
  auto?: boolean;
  /** Who share first place, to settle it. Absent from an older server. */
  tied?: string[];
  /** The last one or two who have not answered. */
  waitingFor: string[];
  /** Typed answers that were wrong, so the host can still count one as right. */
  others: { key: string; text: string; count: number }[];
  /** The ones the host did count as right. */
  accepted: { key: string; text: string; count: number }[];
  /** What a cloud holds, to vote on. */
  words: { key: string; text: string; count: number }[];
  /** The question after this one. */
  upNext?: string;
  nextPin?: string;
};

/** `stars` go from 0 to 3. */
/** Question n of total. */
export type Numbering = { n: number; total: number };

export type TogetherScore = { right: number; asked: number; stars: number };

export type TeamStanding = { team: number; score: number; players: number; rank: number };

/** What a PIN leads to, for someone who is not in yet. */
export type Door = { closed?: "over" | "locked"; dice?: boolean; nextPin?: string };

/** What is the same on every phone. No secrets of others, and no answers before the reveal. */
export type Stage = Omit<PlayerView, "me" | "myAnswer" | "result" | "ahead" | "late"> & {
  solution: ({ scored: boolean } & Omit<NonNullable<PlayerView["result"]>, "correct" | "points">) | null;
  /** When the question that is now revealed was over. */
  closedAt?: number;
  /** Best first, from the reveal on. */
  scores: { name: string; score: number }[];
};

/** What a phone gets to know about its own player. */
export type Seat = Pick<Player, "name" | "look" | "score" | "streak" | "correctCount" | "bigHootOn" | "team" | "joinedAt">;

/** What a phone is allowed to know. Never contains answers before the reveal. */
export type PlayerView = {
  pin: string;
  title: string;
  phase: Phase;
  index: number;
  total: number;
  number: Numbering | null;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  /** This and `rank` only count everyone from the reveal on; before that a phone may know just itself. */
  playerCount: number;
  me: {
    name: string;
    look: Look;
    score: number;
    rank: number;
    streak: number;
    correctCount: number;
    bigHootAvailable: boolean;
    team?: number;
  };
  question: {
    id: string;
    type: QuestionType;
    prompt: string;
    seconds: number;
    double: boolean;
    multiple: boolean;
    unit?: string;
    /** Only when it takes the picture to answer, or when people play apart. */
    image?: string;
    slow?: boolean;
    clip?: string;
    /** Only on a slide. */
    note?: string;
    minutes?: number;
    /** A tie-breaker between these names. */
    among?: string[];
    options: Option[];
  } | null;
  myAnswer: { choices: string[]; text: string; bigHoot: boolean } | null;
  result: {
    /** The host took this question out: it gives nobody anything. */
    off?: boolean;
    correct: boolean | null;
    points: number;
    answers: string[];
    note?: string;
    /** Of the right options, those that have one. */
    pictures: string[];
    /** The picture of the question, sharp by now. Also for who does not see the big screen. */
    picture?: string;
    /** The right spot on the picture, for who does not see the big screen. */
    place?: { image: string; spot: Spot };
  } | null;
  /** Came in after this question was over, so it is not to blame. The result is still there for a page from before this was. */
  late?: boolean;
  /** Everything is on the phone, so it need not point to the big screen. */
  apart?: boolean;
  /** The next player above this one, while results are on screen. */
  ahead: { name: string; gap: number } | null;
  /** In the lobby, the standings and at the end, when playing in teams. */
  teams: TeamStanding[];
  teamCount: number;
  /** The score of the whole room, when everyone plays together. */
  together?: TogetherScore;
  /** When the host opened another game, after this one ended or instead of starting it. */
  nextPin?: string;
};
