import { handleChatRequest } from "@darsh/backend/chat/gemini";
import { templates } from "@/lib/site/templates.generated";

export function POST(request: Request) {
  return handleChatRequest(request, templates["about.html"]);
}
