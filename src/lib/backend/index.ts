"use client";
/**
 * Where the data lives: Convex when NEXT_PUBLIC_CONVEX_URL is set, otherwise
 * this browser. The choice is fixed at build time, so hook order never changes.
 * Queries return undefined while loading and null when there is nothing.
 */
import { client } from "./client";
import * as local from "./local";
import * as remote from "./remote";

const backend: typeof local = client ? remote : local;

export const {
  useQuizzes,
  useQuiz,
  saveQuiz,
  deleteQuiz,
  shareQuiz,
  unshareQuiz,
  useSharedQuiz,
  useSharedIds,
  adoptQuiz,
  saveScore,
  useScores,
  setCloses,
  useCloses,
  useHostGame,
  useRecentGames,
  useEvening,
  createGame,
  advanceGame,
  tickGame,
  endGame,
  setLocked,
  shuffleGame,
  setAuto,
  acceptAnswer,
  extendQuestion,
  setTeams,
  setApart,
  setCalm,
  pickTeam,
  removePlayer,
  usePlayerGame,
  useReview,
  useGameExists,
  joinGame,
  answerQuestion,
  sendCheer,
  useCheers,
  inviteRemote,
  withdrawRemote,
  dropRemote,
  claimRemote,
  useRemoteGame,
  serverNow,
  libraryLink,
  offeredLibrary,
  previousLibraries,
  openLibrary,
} = backend;
