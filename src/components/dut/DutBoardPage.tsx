import AimagGuard from "@/components/AimagGuard";
import PostFeed from "@/components/posts/PostFeed";
import type { PostBoard } from "@/data/postOptions";

/**
 * Д.У.Т-ийн дэд цэс бүр — эрх олгосон хүнд л нээгдэх нийтлэлийн самбар.
 * API нь мөн `requireAimag("dut")`-аар шалгана (@see data/postOptions.ts RESTRICTED_BOARDS).
 */
export default function DutBoardPage({ title, board }: { title: string; board: PostBoard }) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">Д.У.Т — {title}</h1>

      <AimagGuard aimag="dut">
        <PostFeed board={board} />
      </AimagGuard>
    </div>
  );
}
