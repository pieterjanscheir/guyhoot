"use client";
import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Practice } from "@/components/Practice";
import { Notice } from "@/components/ui";
import { useQuiz } from "@/lib/backend";
import { quizProblems } from "@/lib/engine";

export default function PracticePage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const quiz = useQuiz(id);
  if (quiz === undefined) return null;
  if (quiz === null || quizProblems(quiz).length > 0)
    return <Notice title={quiz ? t("This quiz is not finished yet") : t("This quiz is gone")}><Link className="btn btn-main" href="/library">{t("Back to your quizzes")}</Link></Notice>;
  return <Practice quiz={quiz} />;
}
