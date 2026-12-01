/**
 * /coach — the Coach tab. Opens the training assistant (AI coach) directly. People with human coaching (a coach now,
 * a pending request or past coaching, coaches and applicants, admins, or everyone — guests too — when the coach
 * marketplace is on) also get a channel selector (the title opens a sheet) to the Coaching hub (/coaching): My coach,
 * messages, the coach workspace and admin. If that can't be checked yet, the sheet keeps a Retry row.
 */
import { EmbeddedAiChat } from './AiChatPage';
import { useHumanCoaching } from './coachChannels';

export default function CoachTabPage() {
  const human = useHumanCoaching();
  return <EmbeddedAiChat channels={human.show ? { unread: human.unread, onRetry: human.uncertain ? human.retry : undefined } : undefined} />;
}
